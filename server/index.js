const express = require('express');
const cors = require('cors');
const nodeCron = require('node-cron');
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { 
  loadData,
  getDepartments,
  getSubjects,
  getIndustryBenchmarks,
  getHistoricalData,
  getBudgetApplications,
  getBudgetApplicationById,
  createBudgetApplication,
  updateBudgetApplication,
  getBudgetAllocations,
  createBudgetAllocation,
  updateBudgetAllocation,
  getExpenseClaims,
  getExpenseClaimById,
  createExpenseClaim,
  updateExpenseClaim,
  getBudgetAdjustments,
  getBudgetAdjustmentById,
  createBudgetAdjustment,
  updateBudgetAdjustment,
  getExecutionReports,
  createExecutionReport,
  getAlerts,
  createAlert,
  updateAlert,
  getAuditLogs,
  addAuditLog,
  getNotifications,
  addNotification,
  markNotificationRead,
  clearAllData,
} = require('./db');

const app = express();
const PORT = process.env.PORT || 3001;
const CRASH_LOG_PATH = path.join(__dirname, 'crash.log');

function writeCrashLog(message) {
  try {
    const timestamp = new Date().toISOString();
    const logEntry = `\n[${timestamp}] ${message}\n`;
    fs.appendFileSync(CRASH_LOG_PATH, logEntry, 'utf-8');
  } catch (e) {
    console.error('写入崩溃日志失败:', e.message);
  }
}

function logFullError(context, err) {
  const msg = `\n========== ${context} ==========\n` +
    `时间: ${new Date().toISOString()}\n` +
    `错误消息: ${err?.message || err}\n` +
    `错误名称: ${err?.name || 'Unknown'}\n` +
    `错误代码: ${err?.code || 'N/A'}\n` +
    `堆栈跟踪:\n${err?.stack || '无堆栈信息'}\n` +
    `==============================\n`;
  console.error(msg);
  writeCrashLog(msg);
}

process.on('uncaughtException', (err) => {
  logFullError('未捕获异常', err);
  console.error('进程即将退出，代码: 1');
  setTimeout(() => {
    console.error('进程退出');
    process.exit(1);
  }, 2000);
});

process.on('unhandledRejection', (reason, promise) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  logFullError('未处理的Promise拒绝', err);
  console.error('Promise:', promise);
});

process.on('exit', (code) => {
  const msg = `进程退出，退出代码: ${code}`;
  console.log(msg);
  writeCrashLog(msg);
});

process.on('SIGTERM', () => {
  const msg = '收到SIGTERM信号，准备退出';
  console.log(msg);
  writeCrashLog(msg);
  process.exit(0);
});

process.on('SIGINT', () => {
  const msg = '收到SIGINT信号，准备退出';
  console.log(msg);
  writeCrashLog(msg);
  process.exit(0);
});

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  res.setTimeout(30000, () => {
    console.warn(`请求超时: ${req.method} ${req.url}`);
    if (!res.headersSent) {
      res.status(408).json({ error: '请求超时' });
    }
  });
  next();
});

app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  res.on('finish', () => {
    console.log(`${new Date().toISOString()} ${req.method} ${req.url} ${res.statusCode}`);
  });
  next();
});

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve()
      .then(() => fn(req, res, next))
      .catch((err) => {
        try {
          logFullError(`API处理错误 ${req.method} ${req.url}`, err);
          if (!res.headersSent) {
            const statusCode = err.statusCode || err.status || 500;
            res.status(statusCode).json({
              error: err.message || '服务器内部错误',
              status: statusCode,
              timestamp: new Date().toISOString(),
            });
          }
        } catch (e) {
          console.error('错误处理中发生异常:', e.message);
          if (!res.headersSent) {
            res.status(500).json({ error: '服务器内部错误' });
          }
        }
      });
  };
}

app.get('/api/health', asyncHandler(async (req, res) => {
  const depts = await getDepartments();
  const subjs = await getSubjects();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    data_loaded: true,
    departments: depts?.length || 0,
    subjects: subjs?.length || 0,
  });
}));

app.get('/api/departments', asyncHandler(async (req, res) => {
  const departments = await getDepartments();
  res.json(departments);
}));

app.get('/api/subjects', asyncHandler(async (req, res) => {
  const subjects = await getSubjects();
  res.json(subjects);
}));

app.get('/api/industry-benchmarks', asyncHandler(async (req, res) => {
  const benchmarks = await getIndustryBenchmarks();
  res.json(benchmarks);
}));

app.post('/api/budget-applications', asyncHandler(async (req, res) => {
  const { department_id, year, items, submitter } = req.body;

  if (!department_id || !year || !items || !items.length) {
    return res.status(400).json({ error: '缺少必要参数' });
  }

  const departments = await getDepartments();
  const dept = departments.find(dep => dep.id === department_id);
  if (!dept) {
    return res.status(400).json({ error: '部门不存在' });
  }

  const existingApps = await getBudgetApplications();
  const existingPending = existingApps.find(
    a => a.department_id === department_id && a.year === year && (a.status === 'pending' || a.status === 'pending_with_notes')
  );
  if (existingPending) {
    return res.status(400).json({ error: '该部门本年度已有待审批的预算申请' });
  }

  const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);
  const deviationItems = [];
  const benchmarks = await getIndustryBenchmarks();
  const historicalData = await getHistoricalData();

  for (const item of items) {
    const histYearData = historicalData[year - 1];
    const histData = histYearData?.[1]?.[item.subject_code];
    const benchmark = benchmarks[item.subject_code];
    let deviation = 0;
    let deviationType = null;

    if (histData) {
      deviation = ((item.amount - histData) / histData) * 100;
      if (Math.abs(deviation) > 20) {
        deviationType = 'historical';
      }
    }

    if (benchmark && totalAmount > 0) {
      const actualRatio = item.amount / totalAmount;
      const benchmarkDeviation = ((actualRatio - benchmark.ratio) / benchmark.ratio) * 100;
      if (Math.abs(benchmarkDeviation) > 20 && !deviationType) {
        deviationType = 'benchmark';
        deviation = benchmarkDeviation;
      }
    }

    if (deviationType) {
      deviationItems.push({
        subject_code: item.subject_code,
        subject_name: item.subject_name,
        amount: item.amount,
        deviation: Math.round(deviation * 100) / 100,
        deviation_type: deviationType,
        historical_amount: histData || null,
        benchmark_ratio: benchmark?.ratio || null,
      });
    }
  }

  const autoRejected = deviationItems.length > 0;

  const application = await createBudgetApplication({
    department_id,
    department_name: dept.name,
    year,
    items,
    total_amount: totalAmount,
    status: autoRejected ? 'rejected_deviation' : 'pending',
    deviation_items: deviationItems,
    deviation_notes: null,
    submitter: submitter || dept.director,
  });

  await addAuditLog('SUBMIT_BUDGET', department_id, submitter || dept.director,
    `提交${year}年预算申请，总金额${totalAmount.toLocaleString()}元`);

  if (autoRejected) {
    await addNotification('budget_reject', dept.director,
      `您提交的${year}年预算申请因偏差超过20%已被系统自动打回，请补充说明后重新提交`, application.id);
  } else {
    await addNotification('budget_submit', '李财务',
      `${dept.name}提交了${year}年预算申请，总金额${totalAmount.toLocaleString()}元，请审批`, application.id);
  }

  res.json(application);
}));

app.put('/api/budget-applications/:id/deviation-notes', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  const app = await getBudgetApplicationById(parseInt(id));
  if (!app) {
    return res.status(404).json({ error: '申请不存在' });
  }

  if (app.status !== 'rejected_deviation') {
    return res.status(400).json({ error: '该申请不需要补充说明' });
  }

  const updatedApp = await updateBudgetApplication(parseInt(id), {
    deviation_notes: notes,
    status: 'pending_with_notes',
  });

  await addAuditLog('RESUBMIT_BUDGET', app.department_id, app.submitter,
    `重新提交${app.year}年预算申请并补充偏差说明`);

  await addNotification('budget_resubmit', '李财务',
    `${app.department_name}重新提交了${app.year}年预算申请并附偏差说明，请审批`, app.id);

  res.json(updatedApp);
}));

app.put('/api/budget-applications/:id/approve', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { approver, comment } = req.body;

  const app = await getBudgetApplicationById(parseInt(id));
  if (!app) {
    return res.status(404).json({ error: '申请不存在' });
  }

  if (!['pending', 'pending_with_notes'].includes(app.status)) {
    return res.status(400).json({ error: '该申请状态不允许审批' });
  }

  const updatedApp = await updateBudgetApplication(parseInt(id), {
    status: 'approved',
    approver: approver || '李财务',
    approval_comment: comment,
  });

  const items = app.items || [];
  for (const item of items) {
    const quarterlyAmount = item.amount / 4;
    const monthlyAmount = item.amount / 12;

    for (let q = 1; q <= 4; q++) {
      await createBudgetAllocation({
        department_id: app.department_id,
        department_name: app.department_name,
        subject_code: item.subject_code,
        subject_name: item.subject_name,
        year: app.year,
        period_type: 'quarter',
        period: q,
        amount: quarterlyAmount,
        used_amount: 0,
        application_id: app.id,
      });
    }

    for (let m = 1; m <= 12; m++) {
      await createBudgetAllocation({
        department_id: app.department_id,
        department_name: app.department_name,
        subject_code: item.subject_code,
        subject_name: item.subject_name,
        year: app.year,
        period_type: 'month',
        period: m,
        amount: monthlyAmount,
        used_amount: 0,
        application_id: app.id,
      });
    }
  }

  await addAuditLog('APPROVE_BUDGET', app.department_id, approver || '李财务',
    `审批通过${app.year}年预算申请，总金额${app.total_amount?.toLocaleString()}元`);

  await addNotification('budget_approved', app.submitter,
    `您提交的${app.year}年预算申请已通过审批，额度已自动分解到季度和月度`, app.id);

  res.json({ ...updatedApp, items: items });
}));

app.put('/api/budget-applications/:id/reject', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { approver, comment } = req.body;

  const app = await getBudgetApplicationById(parseInt(id));
  if (!app) {
    return res.status(404).json({ error: '申请不存在' });
  }

  if (!['pending', 'pending_with_notes'].includes(app.status)) {
    return res.status(400).json({ error: '该申请状态不允许驳回' });
  }

  const updatedApp = await updateBudgetApplication(parseInt(id), {
    status: 'rejected',
    approver: approver || '李财务',
    approval_comment: comment,
  });

  await addAuditLog('REJECT_BUDGET', app.department_id, approver || '李财务',
    `驳回${app.year}年预算申请，原因：${comment}`);

  await addNotification('budget_rejected', app.submitter,
    `您提交的${app.year}年预算申请被驳回，原因：${comment}`, app.id);

  res.json(updatedApp);
}));

app.get('/api/budget-applications', asyncHandler(async (req, res) => {
  const { status, department_id, year } = req.query;
  const apps = await getBudgetApplications({ status });
  let result = apps;
  if (department_id) {
    result = result.filter(a => a.department_id === parseInt(department_id));
  }
  if (year) {
    result = result.filter(a => a.year === parseInt(year));
  }
  res.json(result);
}));

app.get('/api/budget-applications/:id', asyncHandler(async (req, res) => {
  const app = await getBudgetApplicationById(parseInt(req.params.id));
  if (!app) {
    return res.status(404).json({ error: '申请不存在' });
  }
  res.json(app);
}));

app.get('/api/budget-allocations', asyncHandler(async (req, res) => {
  const { department_id, year, period_type } = req.query;
  const params = {};
  if (department_id) params.department_id = parseInt(department_id);
  if (year) params.year = parseInt(year);
  if (period_type) params.period_type = period_type;
  const allocs = await getBudgetAllocations(params);
  res.json(allocs);
}));

app.get('/api/budget-summary', asyncHandler(async (req, res) => {
  const { year } = req.query;
  const targetYear = parseInt(year) || new Date().getFullYear();
  const allocs = await getBudgetAllocations({ year: targetYear, period_type: 'year' });
  
  const summary = {};
  for (const alloc of allocs) {
    if (!summary[alloc.department_id]) {
      summary[alloc.department_id] = {
        department_id: alloc.department_id,
        department_name: alloc.department_name,
        total_budget: 0,
        total_used: 0,
        by_subject: {},
      };
    }
    summary[alloc.department_id].total_budget += alloc.amount || 0;
    summary[alloc.department_id].total_used += alloc.used_amount || 0;
    if (!summary[alloc.department_id].by_subject[alloc.subject_code]) {
      summary[alloc.department_id].by_subject[alloc.subject_code] = {
        subject_name: alloc.subject_name,
        budget: 0,
        used: 0,
      };
    }
    summary[alloc.department_id].by_subject[alloc.subject_code].budget += alloc.amount || 0;
    summary[alloc.department_id].by_subject[alloc.subject_code].used += alloc.used_amount || 0;
  }
  
  res.json(Object.values(summary));
}));

app.post('/api/expense-claims', asyncHandler(async (req, res) => {
  const { department_id, subject_code, amount, applicant, description } = req.body;

  if (!department_id || !subject_code || !amount || !applicant) {
    return res.status(400).json({ error: '缺少必要参数' });
  }

  const departments = await getDepartments();
  const dept = departments.find(d => d.id === department_id);
  const subjects = await getSubjects();
  const subj = subjects.find(s => s.code === subject_code);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const allocs = await getBudgetAllocations({
    department_id,
    year,
    period_type: 'month',
  });
  const monthlyAlloc = allocs.find(a => a.subject_code === subject_code && a.period === month);

  let approvalLevel = 0;
  let status = 'pending_approval';

  if (monthlyAlloc && monthlyAlloc.amount > 0) {
    const remaining = (monthlyAlloc.amount || 0) - (monthlyAlloc.used_amount || 0);
    const overRate = remaining < 0 ? Math.abs(remaining) / monthlyAlloc.amount : 0;
    
    if (overRate > 0.3) {
      approvalLevel = 2;
    } else if (overRate > 0.1) {
      approvalLevel = 1;
    }
  }

  const claim = await createExpenseClaim({
    department_id,
    department_name: dept?.name,
    subject_code,
    subject_name: subj?.name,
    amount,
    applicant,
    description,
    status,
    approval_level: approvalLevel,
  });

  await addAuditLog('SUBMIT_EXPENSE', department_id, applicant,
    `提交${subj?.name}费用报销，金额${amount.toLocaleString()}元`);

  const approver = approvalLevel === 2 ? '李财务' : (approvalLevel === 1 ? (dept?.cfo || '李财务') : (dept?.director || '李财务'));
  await addNotification('expense_submit', approver,
    `${applicant}提交了${subj?.name}费用报销，金额${amount.toLocaleString()}元，请审批`, claim.id);

  res.json(claim);
}));

app.put('/api/expense-claims/:id/approve', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { approver, comment } = req.body;

  const claim = await getExpenseClaimById(parseInt(id));
  if (!claim) {
    return res.status(404).json({ error: '报销单不存在' });
  }

  if (claim.status !== 'pending_approval') {
    return res.status(400).json({ error: '该报销单状态不允许审批' });
  }

  const updatedClaim = await updateExpenseClaim(parseInt(id), {
    status: 'approved',
    approver: approver || '李财务',
    approval_comment: comment,
  });

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const allocs = await getBudgetAllocations({
    department_id: claim.department_id,
    year,
    period_type: 'month',
  });
  const monthlyAlloc = allocs.find(a => a.subject_code === claim.subject_code && a.period === month);
  
  if (monthlyAlloc) {
    await updateBudgetAllocation(monthlyAlloc.id, {
      used_amount: (monthlyAlloc.used_amount || 0) + (claim.amount || 0),
    });
  }

  await addAuditLog('APPROVE_EXPENSE', claim.department_id, approver || '李财务',
    `审批通过${claim.applicant}的${claim.subject_name}费用报销，金额${claim.amount?.toLocaleString()}元`);

  await addNotification('expense_approved', claim.applicant,
    `您的${claim.subject_name}费用报销已通过审批，金额${claim.amount?.toLocaleString()}元`, claim.id);

  res.json(updatedClaim);
}));

app.put('/api/expense-claims/:id/reject', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { approver, comment } = req.body;

  const claim = await getExpenseClaimById(parseInt(id));
  if (!claim) {
    return res.status(404).json({ error: '报销单不存在' });
  }

  if (claim.status !== 'pending_approval') {
    return res.status(400).json({ error: '该报销单状态不允许驳回' });
  }

  const updatedClaim = await updateExpenseClaim(parseInt(id), {
    status: 'rejected',
    approver: approver || '李财务',
    approval_comment: comment,
  });

  await addAuditLog('REJECT_EXPENSE', claim.department_id, approver || '李财务',
    `驳回${claim.applicant}的${claim.subject_name}费用报销，原因：${comment}`);

  await addNotification('expense_rejected', claim.applicant,
    `您的${claim.subject_name}费用报销被驳回，原因：${comment}`, claim.id);

  res.json(updatedClaim);
}));

app.get('/api/expense-claims', asyncHandler(async (req, res) => {
  const { status, department_id } = req.query;
  let claims = await getExpenseClaims({ status });
  if (department_id) {
    claims = claims.filter(c => c.department_id === parseInt(department_id));
  }
  res.json(claims);
}));

app.post('/api/budget-adjustments', asyncHandler(async (req, res) => {
  const { type, department_id, target_department_id, subject_code, amount, reason, operator } = req.body;

  if (!type || !department_id || !subject_code || !amount || !operator) {
    return res.status(400).json({ error: '缺少必要参数' });
  }

  const departments = await getDepartments();
  const dept = departments.find(d => d.id === department_id);
  const targetDept = target_department_id ? departments.find(d => d.id === target_department_id) : null;
  const subjects = await getSubjects();
  const subj = subjects.find(s => s.code === subject_code);

  const adjustment = await createBudgetAdjustment({
    type,
    department_id,
    department_name: dept?.name,
    target_department_id,
    target_department_name: targetDept?.name,
    subject_code,
    subject_name: subj?.name,
    amount,
    reason,
    status: 'pending',
    operator,
  });

  await addAuditLog('SUBMIT_ADJUSTMENT', department_id, operator,
    `提交预算${type === 'increase' ? '追加' : type === 'decrease' ? '调减' : '转移'}申请，${subj?.name}金额${amount.toLocaleString()}元`);

  await addNotification('adjustment_submit', '李财务',
    `${operator}提交了预算${type === 'increase' ? '追加' : type === 'decrease' ? '调减' : '转移'}申请，请审批`, adjustment.id);

  res.json(adjustment);
}));

app.put('/api/budget-adjustments/:id/approve', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { approver, comment } = req.body;

  const adj = await getBudgetAdjustmentById(parseInt(id));
  if (!adj) {
    return res.status(404).json({ error: '调整申请不存在' });
  }

  if (adj.status !== 'pending') {
    return res.status(400).json({ error: '该申请状态不允许审批' });
  }

  const updatedAdj = await updateBudgetAdjustment(parseInt(id), {
    status: 'approved',
    approver: approver || '李财务',
    approval_comment: comment,
  });

  const now = new Date();
  const year = now.getFullYear();
  
  if (adj.type === 'increase') {
    const allocs = await getBudgetAllocations({
      department_id: adj.department_id,
      year,
      period_type: 'month',
    });
    for (let m = now.getMonth() + 1; m <= 12; m++) {
      const alloc = allocs.find(a => a.subject_code === adj.subject_code && a.period === m);
      if (alloc) {
        const monthlyIncrease = adj.amount / (12 - now.getMonth());
        await updateBudgetAllocation(alloc.id, {
          amount: (alloc.amount || 0) + monthlyIncrease,
        });
      }
    }
  } else if (adj.type === 'decrease') {
    const allocs = await getBudgetAllocations({
      department_id: adj.department_id,
      year,
      period_type: 'month',
    });
    for (let m = now.getMonth() + 1; m <= 12; m++) {
      const alloc = allocs.find(a => a.subject_code === adj.subject_code && a.period === m);
      if (alloc) {
        const monthlyDecrease = adj.amount / (12 - now.getMonth());
        await updateBudgetAllocation(alloc.id, {
          amount: Math.max(0, (alloc.amount || 0) - monthlyDecrease),
        });
      }
    }
  } else if (adj.type === 'transfer' && adj.target_department_id) {
    const allocs = await getBudgetAllocations({
      department_id: adj.department_id,
      year,
      period_type: 'month',
    });
    const targetAllocs = await getBudgetAllocations({
      department_id: adj.target_department_id,
      year,
      period_type: 'month',
    });
    for (let m = now.getMonth() + 1; m <= 12; m++) {
      const alloc = allocs.find(a => a.subject_code === adj.subject_code && a.period === m);
      const targetAlloc = targetAllocs.find(a => a.subject_code === adj.subject_code && a.period === m);
      if (alloc && targetAlloc) {
        const monthlyTransfer = adj.amount / (12 - now.getMonth());
        await updateBudgetAllocation(alloc.id, {
          amount: Math.max(0, (alloc.amount || 0) - monthlyTransfer),
        });
        await updateBudgetAllocation(targetAlloc.id, {
          amount: (targetAlloc.amount || 0) + monthlyTransfer,
        });
      }
    }
  }

  await addAuditLog('APPROVE_ADJUSTMENT', adj.department_id, approver || '李财务',
    `审批通过预算${adj.type === 'increase' ? '追加' : adj.type === 'decrease' ? '调减' : '转移'}申请`);

  await addNotification('adjustment_approved', adj.operator,
    `您的预算${adj.type === 'increase' ? '追加' : adj.type === 'decrease' ? '调减' : '转移'}申请已通过审批`, adj.id);

  res.json(updatedAdj);
}));

app.put('/api/budget-adjustments/:id/reject', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { approver, comment } = req.body;

  const adj = await getBudgetAdjustmentById(parseInt(id));
  if (!adj) {
    return res.status(404).json({ error: '调整申请不存在' });
  }

  if (adj.status !== 'pending') {
    return res.status(400).json({ error: '该申请状态不允许驳回' });
  }

  const updatedAdj = await updateBudgetAdjustment(parseInt(id), {
    status: 'rejected',
    approver: approver || '李财务',
    approval_comment: comment,
  });

  await addAuditLog('REJECT_ADJUSTMENT', adj.department_id, approver || '李财务',
    `驳回预算${adj.type === 'increase' ? '追加' : adj.type === 'decrease' ? '调减' : '转移'}申请，原因：${comment}`);

  await addNotification('adjustment_rejected', adj.operator,
    `您的预算${adj.type === 'increase' ? '追加' : adj.type === 'decrease' ? '调减' : '转移'}申请被驳回，原因：${comment}`, adj.id);

  res.json(updatedAdj);
}));

app.get('/api/budget-adjustments', asyncHandler(async (req, res) => {
  const { status, department_id, type } = req.query;
  let adjustments = await getBudgetAdjustments({ status, department_id });
  if (type) {
    adjustments = adjustments.filter(a => a.type === type);
  }
  res.json(adjustments);
}));

app.get('/api/execution-reports', asyncHandler(async (req, res) => {
  const { year } = req.query;
  const params = year ? { year: parseInt(year) } : {};
  const reports = await getExecutionReports(params);
  res.json(reports);
}));

async function generateMonthlyReport(year, month) {
  const departments = await getDepartments();
  
  for (const dept of departments) {
    const allocs = await getBudgetAllocations({
      department_id: dept.id,
      year,
      period_type: 'month',
    });
    const monthlyAllocs = allocs.filter(a => a.period <= month);
    
    const totalBudget = monthlyAllocs.reduce((s, a) => s + (a.amount || 0), 0);
    const totalUsed = monthlyAllocs.reduce((s, a) => s + (a.used_amount || 0), 0);
    const executionRate = totalBudget > 0 ? (totalUsed / totalBudget) * 100 : 0;

    const subjectDetails = {};
    for (const alloc of monthlyAllocs) {
      if (!subjectDetails[alloc.subject_code]) {
        subjectDetails[alloc.subject_code] = {
          subject_code: alloc.subject_code,
          subject_name: alloc.subject_name,
          budget: 0,
          used: 0,
        };
      }
      subjectDetails[alloc.subject_code].budget += alloc.amount || 0;
      subjectDetails[alloc.subject_code].used += alloc.used_amount || 0;
    }

    const overItems = Object.values(subjectDetails).filter(s => s.budget > 0 && (s.used / s.budget) > 1);

    const prevMonthAllocs = allocs.filter(a => a.period <= Math.max(1, month - 1));
    const prevTotalBudget = prevMonthAllocs.reduce((s, a) => s + (a.amount || 0), 0);
    const prevTotalUsed = prevMonthAllocs.reduce((s, a) => s + (a.used_amount || 0), 0);
    const prevExecutionRate = prevTotalBudget > 0 ? (prevTotalUsed / prevTotalBudget) * 100 : 0;

    await createExecutionReport({
      department_id: dept.id,
      department_name: dept.name,
      year,
      month,
      total_budget: totalBudget,
      total_used: totalUsed,
      execution_rate: Math.round(executionRate * 100) / 100,
      deviation_rate: Math.round((executionRate - 100) * 100) / 100,
      prev_execution_rate: Math.round(prevExecutionRate * 100) / 100,
      over_items: overItems,
      subject_details: Object.values(subjectDetails),
    });

    if (executionRate > 110 && prevExecutionRate > 110) {
      await createAlert({
        department_id: dept.id,
        department_name: dept.name,
        type: 'consecutive_overrun',
        message: `${dept.name}连续两个月执行率超110%（上月${prevExecutionRate.toFixed(1)}%，本月${executionRate.toFixed(1)}%），建议启动专项审计`,
        status: 'active',
      });
      await addNotification('audit_alert', '李财务',
        `⚠️ ${dept.name}连续两个月预算执行率超110%，建议启动专项审计`, null);
    }
  }
}

app.post('/api/execution-reports/generate', asyncHandler(async (req, res) => {
  const { year, month } = req.body;
  const now = new Date();
  const targetYear = year || now.getFullYear();
  const targetMonth = month || (now.getMonth() + 1);
  
  await generateMonthlyReport(targetYear, targetMonth);
  res.json({ message: '报告生成成功' });
}));

app.get('/api/execution-reports/trend', asyncHandler(async (req, res) => {
  const { department_id, year } = req.query;
  const reports = await getExecutionReports({ year: parseInt(year) || new Date().getFullYear() });
  
  let filtered = reports;
  if (department_id) {
    filtered = filtered.filter(r => r.department_id === parseInt(department_id));
  }
  
  const trend = {};
  for (const r of filtered) {
    const key = `${r.department_name || '总计'}`;
    if (!trend[key]) {
      trend[key] = { name: key, data: [] };
    }
    trend[key].data.push([r.month, Math.round(r.execution_rate * 10) / 10]);
  }
  
  res.json(Object.values(trend));
}));

app.get('/api/export/excel', asyncHandler(async (req, res) => {
  const { type, department_id, subject_code, start_date, end_date } = req.query;
  
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('预算执行明细');
  
  worksheet.columns = [
    { header: '部门', key: 'department', width: 15 },
    { header: '科目', key: 'subject', width: 15 },
    { header: '预算额度', key: 'budget', width: 15 },
    { header: '已使用', key: 'used', width: 15 },
    { header: '剩余额度', key: 'remaining', width: 15 },
    { header: '执行率', key: 'rate', width: 10 },
  ];

  const allocs = await getBudgetAllocations({
    department_id: department_id ? parseInt(department_id) : undefined,
    year: new Date().getFullYear(),
    period_type: 'year',
  });

  for (const alloc of allocs) {
    if (subject_code && alloc.subject_code !== subject_code) continue;
    const budget = alloc.amount || 0;
    const used = alloc.used_amount || 0;
    worksheet.addRow({
      department: alloc.department_name,
      subject: alloc.subject_name,
      budget: budget,
      used: used,
      remaining: budget - used,
      rate: budget > 0 ? `${((used / budget) * 100).toFixed(1)}%` : '0%',
    });
  }

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=budget-execution.xlsx');
  
  await workbook.xlsx.write(res);
  res.end();
}));

app.get('/api/export/pdf', asyncHandler(async (req, res) => {
  const { department_id, year } = req.query;
  const targetYear = parseInt(year) || new Date().getFullYear();
  
  const doc = new PDFDocument();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=budget-report.pdf');
  
  doc.pipe(res);
  
  doc.fontSize(20).text('预算执行报告', { align: 'center' });
  doc.moveDown();
  doc.fontSize(14).text(`年度: ${targetYear}`, { align: 'center' });
  doc.moveDown();
  
  const allocs = await getBudgetAllocations({
    department_id: department_id ? parseInt(department_id) : undefined,
    year: targetYear,
    period_type: 'year',
  });

  doc.fontSize(12).text('部门\t科目\t预算额度\t已使用\t执行率');
  doc.moveDown();
  
  for (const alloc of allocs) {
    const budget = alloc.amount || 0;
    const used = alloc.used_amount || 0;
    const rate = budget > 0 ? ((used / budget) * 100).toFixed(1) : 0;
    doc.text(`${alloc.department_name}\t${alloc.subject_name}\t${budget.toLocaleString()}\t${used.toLocaleString()}\t${rate}%`);
  }
  
  doc.end();
}));

app.get('/api/alerts', asyncHandler(async (req, res) => {
  const { status } = req.query;
  const alerts = await getAlerts({ status });
  res.json(alerts);
}));

app.put('/api/alerts/:id/resolve', asyncHandler(async (req, res) => {
  const alert = await updateAlert(parseInt(req.params.id), { status: 'resolved' });
  res.json(alert);
}));

app.get('/api/notifications', asyncHandler(async (req, res) => {
  const { status } = req.query;
  const notifications = await getNotifications({ status });
  res.json(notifications);
}));

app.put('/api/notifications/:id/read', asyncHandler(async (req, res) => {
  const notification = await markNotificationRead(parseInt(req.params.id));
  res.json(notification);
}));

app.get('/api/audit-logs', asyncHandler(async (req, res) => {
  const logs = await getAuditLogs();
  res.json(logs);
}));

app.get('/api/query/execution-details', asyncHandler(async (req, res) => {
  const { department_id, subject_code, start_date, end_date } = req.query;
  
  const allocs = await getBudgetAllocations({
    department_id: department_id ? parseInt(department_id) : undefined,
    year: new Date().getFullYear(),
    period_type: 'month',
  });

  let details = allocs.map(a => ({
    ...a,
    remaining: (a.amount || 0) - (a.used_amount || 0),
    execution_rate: a.amount > 0 ? (((a.used_amount || 0) / a.amount) * 100).toFixed(2) : 0,
  }));

  if (subject_code) {
    details = details.filter(d => d.subject_code === subject_code);
  }

  res.json(details);
}));

app.post('/api/reset-data', asyncHandler(async (req, res) => {
  await clearAllData();
  res.json({ message: '数据已重置' });
}));

app.post('/api/seed-demo', asyncHandler(async (req, res) => {
  await clearAllData();
  
  const departments = await getDepartments();
  const subjects = await getSubjects();
  
  const demoDepts = departments.slice(0, 3);
  const now = new Date();
  const year = now.getFullYear();
  
  for (const dept of demoDepts) {
    const items = subjects.slice(0, 4).map(s => ({
      subject_code: s.code,
      subject_name: s.name,
      amount: Math.floor(Math.random() * 1000000) + 500000,
    }));
    
    await createBudgetApplication({
      department_id: dept.id,
      department_name: dept.name,
      year,
      items,
      total_amount: items.reduce((s, i) => s + i.amount, 0),
      status: 'approved',
      deviation_items: [],
      deviation_notes: null,
      submitter: dept.director,
      approver: '李财务',
    });

    for (const item of items) {
      for (let m = 1; m <= now.getMonth() + 1; m++) {
        const usedAmount = Math.floor(item.amount / 12 * (0.7 + Math.random() * 0.6));
        await createBudgetAllocation({
          department_id: dept.id,
          department_name: dept.name,
          subject_code: item.subject_code,
          subject_name: item.subject_name,
          year,
          period_type: 'month',
          period: m,
          amount: Math.floor(item.amount / 12),
          used_amount: usedAmount,
        });
      }
    }
  }
  
  res.json({ message: '演示数据已初始化', departments: demoDepts.length, months: now.getMonth() + 1 });
}));

app.post('/api/auth/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  res.json({
    success: true,
    user: {
      id: 1,
      username: username || 'admin',
      name: '李财务',
      role: 'cfo',
    },
    token: 'demo-token-' + Date.now(),
  });
}));

app.get('/api/dashboard/stats', asyncHandler(async (req, res) => {
  const allocs = await getBudgetAllocations({
    year: new Date().getFullYear(),
    period_type: 'year',
  });
  const claims = await getExpenseClaims({ status: 'pending_approval' });
  const alerts = await getAlerts({ status: 'active' });
  const apps = await getBudgetApplications({ status: 'pending' });
  
  const totalBudget = allocs.reduce((s, a) => s + (a.amount || 0), 0);
  const totalUsed = allocs.reduce((s, a) => s + (a.used_amount || 0), 0);
  
  res.json({
    totalBudget,
    totalUsed,
    executionRate: totalBudget > 0 ? Math.round((totalUsed / totalBudget) * 1000) / 10 : 0,
    pendingClaims: claims.length,
    activeAlerts: alerts.length,
    pendingApps: apps.length,
    totalDepartments: (await getDepartments()).length,
    totalSubjects: (await getSubjects()).length,
  });
}));

app.use((err, req, res, next) => {
  try {
    logFullError(`全局错误中间件 ${req.method} ${req.url}`, err);
    if (!res.headersSent) {
      const statusCode = err.statusCode || err.status || 500;
      res.status(statusCode).json({
        error: err.message || '服务器内部错误',
        status: statusCode,
        timestamp: new Date().toISOString(),
      });
    }
  } catch (e) {
    console.error('错误中间件异常:', e.message);
    if (!res.headersSent) {
      res.status(500).json({ error: '服务器内部错误' });
    }
  }
});

app.use((req, res) => {
  res.status(404).json({
    error: 'API端点不存在',
    path: req.url,
    method: req.method,
    timestamp: new Date().toISOString(),
  });
});

nodeCron.schedule('0 0 1 * *', () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  console.log(`自动生成${year}年${month}月预算执行率报告...`);
  generateMonthlyReport(year, month).catch(e => {
    console.error('自动生成报告失败:', e.message);
  });
});

setInterval(() => {
  const mem = process.memoryUsage();
  const heapUsed = Math.round(mem.heapUsed / 1024 / 1024);
  const heapTotal = Math.round(mem.heapTotal / 1024 / 1024);
  const rss = Math.round(mem.rss / 1024 / 1024);
  console.log(`[内存监控] Heap: ${heapUsed}MB/${heapTotal}MB, RSS: ${rss}MB`);
}, 60000);

async function startServer() {
  try {
    console.log('正在初始化数据库...');
    await loadData();
    console.log('数据库初始化完成');

    const server = app.listen(PORT, () => {
      console.log(`========================================`);
      console.log(`预算管理服务器运行在 http://localhost:${PORT}`);
      console.log(`健康检查: http://localhost:${PORT}/api/health`);
      console.log(`启动时间: ${new Date().toISOString()}`);
      console.log(`========================================`);
    });

    server.on('error', (err) => {
      logFullError('服务器启动错误', err);
      if (err.code === 'EADDRINUSE') {
        console.error(`端口 ${PORT} 已被占用，请先关闭占用端口的进程`);
      }
      process.exit(1);
    });

  } catch (e) {
    console.error('启动服务器失败:', e.message);
    console.error(e.stack);
    process.exit(1);
  }
}

startServer();
