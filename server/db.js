const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'budget.db');

const DEFAULT_DEPARTMENTS = [
  { id: 1, name: '研发部', code: 'RD', director: '张伟', cfo: '李财务' },
  { id: 2, name: '市场部', code: 'MK', director: '王芳', cfo: '李财务' },
  { id: 3, name: '销售部', code: 'SL', director: '刘强', cfo: '李财务' },
  { id: 4, name: '人力资源部', code: 'HR', director: '陈静', cfo: '李财务' },
  { id: 5, name: '财务部', code: 'FN', director: '李财务', cfo: '李财务' },
  { id: 6, name: '运营部', code: 'OP', director: '赵明', cfo: '李财务' },
];

const DEFAULT_SUBJECTS = [
  { id: 1, name: '人员薪酬', code: 'SAL', category: '人力成本' },
  { id: 2, name: '办公费用', code: 'OFC', category: '行政费用' },
  { id: 3, name: '差旅费用', code: 'TRV', category: '行政费用' },
  { id: 4, name: '设备采购', code: 'EQP', category: '资本支出' },
  { id: 5, name: '市场推广', code: 'MKT', category: '营销费用' },
  { id: 6, name: '培训费用', code: 'TRN', category: '人力成本' },
  { id: 7, name: '研发投入', code: 'RND', category: '研发费用' },
  { id: 8, name: '招待费用', code: 'ENT', category: '行政费用' },
];

const DEFAULT_BENCHMARKS = {
  SAL: { ratio: 0.45, description: '人员薪酬占比不超过总预算45%' },
  OFC: { ratio: 0.08, description: '办公费用占比不超过总预算8%' },
  TRV: { ratio: 0.06, description: '差旅费用占比不超过总预算6%' },
  EQP: { ratio: 0.12, description: '设备采购占比不超过总预算12%' },
  MKT: { ratio: 0.15, description: '市场推广占比不超过总预算15%' },
  TRN: { ratio: 0.03, description: '培训费用占比不超过总预算3%' },
  RND: { ratio: 0.20, description: '研发投入占比不超过总预算20%' },
  ENT: { ratio: 0.02, description: '招待费用占比不超过总预算2%' },
};

let db = null;
let dbInitialized = false;

function runAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function allAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function getAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

async function initDatabase() {
  if (dbInitialized && db) return;

  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(DB_PATH, async (err) => {
      if (err) {
        console.error('打开数据库失败:', err.message);
        reject(err);
        return;
      }

      try {
        await createTables();
        await seedInitialData();
        dbInitialized = true;
        console.log('SQLite 数据库初始化完成');
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });
}

async function createTables() {
  await runAsync(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      director TEXT,
      cfo TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      category TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS industry_benchmarks (
      code TEXT PRIMARY KEY,
      ratio REAL NOT NULL,
      description TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS budget_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER NOT NULL,
      department_name TEXT,
      year INTEGER NOT NULL,
      items TEXT,
      total_amount REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      deviation_items TEXT,
      deviation_notes TEXT,
      submitter TEXT,
      approver TEXT,
      approval_comment TEXT,
      created_at TEXT,
      updated_at TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS budget_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER NOT NULL,
      department_name TEXT,
      subject_code TEXT,
      subject_name TEXT,
      year INTEGER NOT NULL,
      period_type TEXT NOT NULL,
      period INTEGER NOT NULL,
      amount REAL DEFAULT 0,
      used_amount REAL DEFAULT 0,
      application_id INTEGER,
      created_at TEXT,
      updated_at TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS expense_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER,
      department_name TEXT,
      subject_code TEXT,
      subject_name TEXT,
      amount REAL,
      applicant TEXT,
      description TEXT,
      status TEXT DEFAULT 'pending_approval',
      approval_level INTEGER DEFAULT 0,
      approver TEXT,
      approval_comment TEXT,
      allocation_id INTEGER,
      created_at TEXT,
      updated_at TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS budget_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      department_id INTEGER,
      department_name TEXT,
      target_department_id INTEGER,
      target_department_name TEXT,
      subject_code TEXT,
      subject_name TEXT,
      amount REAL,
      reason TEXT,
      status TEXT DEFAULT 'pending',
      operator TEXT,
      approver TEXT,
      approval_comment TEXT,
      created_at TEXT,
      updated_at TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS execution_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER,
      department_name TEXT,
      year INTEGER,
      month INTEGER,
      total_budget REAL,
      total_used REAL,
      execution_rate REAL,
      deviation_rate REAL,
      prev_execution_rate REAL,
      over_items TEXT,
      subject_details TEXT,
      generated_at TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER,
      department_name TEXT,
      type TEXT,
      message TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT,
      resolved_at TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT,
      department_id INTEGER,
      user TEXT,
      details TEXT,
      created_at TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT,
      recipient TEXT,
      message TEXT,
      status TEXT DEFAULT 'unread',
      related_id INTEGER,
      created_at TEXT
    )
  `);

  await runAsync(`
    CREATE TABLE IF NOT EXISTS historical_data (
      year INTEGER,
      month INTEGER,
      subject_code TEXT,
      amount REAL,
      PRIMARY KEY (year, month, subject_code)
    )
  `);
}

async function seedInitialData() {
  const deptCount = await getAsync('SELECT COUNT(*) as count FROM departments');
  if (deptCount.count === 0) {
    for (const dept of DEFAULT_DEPARTMENTS) {
      await runAsync(
        'INSERT INTO departments (id, name, code, director, cfo) VALUES (?, ?, ?, ?, ?)',
        [dept.id, dept.name, dept.code, dept.director, dept.cfo]
      );
    }
  }

  const subjCount = await getAsync('SELECT COUNT(*) as count FROM subjects');
  if (subjCount.count === 0) {
    for (const subj of DEFAULT_SUBJECTS) {
      await runAsync(
        'INSERT INTO subjects (id, name, code, category) VALUES (?, ?, ?, ?)',
        [subj.id, subj.name, subj.code, subj.category]
      );
    }
  }

  const benchCount = await getAsync('SELECT COUNT(*) as count FROM industry_benchmarks');
  if (benchCount.count === 0) {
    for (const [code, bench] of Object.entries(DEFAULT_BENCHMARKS)) {
      await runAsync(
        'INSERT INTO industry_benchmarks (code, ratio, description) VALUES (?, ?, ?)',
        [code, bench.ratio, bench.description]
      );
    }
  }

  const histCount = await getAsync('SELECT COUNT(*) as count FROM historical_data');
  if (histCount.count === 0) {
    const historicalData = {
      2024: {
        1: { SAL: 5400000, OFC: 960000, TRV: 680000, EQP: 1300000, MKT: 1700000, TRN: 320000, RND: 2200000, ENT: 200000 },
        2: { SAL: 5200000, OFC: 920000, TRV: 650000, EQP: 1200000, MKT: 1600000, TRN: 300000, RND: 2100000, ENT: 190000 },
        3: { SAL: 5100000, OFC: 900000, TRV: 600000, EQP: 1100000, MKT: 1500000, TRN: 290000, RND: 2000000, ENT: 180000 },
        4: { SAL: 5300000, OFC: 940000, TRV: 660000, EQP: 1250000, MKT: 1650000, TRN: 310000, RND: 2150000, ENT: 195000 },
        5: { SAL: 5500000, OFC: 980000, TRV: 700000, EQP: 1350000, MKT: 1750000, TRN: 330000, RND: 2250000, ENT: 210000 },
        6: { SAL: 5600000, OFC: 1000000, TRV: 720000, EQP: 1400000, MKT: 1800000, TRN: 340000, RND: 2300000, ENT: 220000 },
      }
    };
    for (const [year, months] of Object.entries(historicalData)) {
      for (const [month, subjects] of Object.entries(months)) {
        for (const [code, amount] of Object.entries(subjects)) {
          await runAsync(
            'INSERT INTO historical_data (year, month, subject_code, amount) VALUES (?, ?, ?, ?)',
            [parseInt(year), parseInt(month), code, amount]
          );
        }
      }
    }
  }
}

async function getDepartments() {
  await initDatabase();
  return allAsync('SELECT * FROM departments');
}

async function getSubjects() {
  await initDatabase();
  return allAsync('SELECT * FROM subjects');
}

async function getIndustryBenchmarks() {
  await initDatabase();
  const rows = await allAsync('SELECT * FROM industry_benchmarks');
  const result = {};
  rows.forEach(r => {
    result[r.code] = { ratio: r.ratio, description: r.description };
  });
  return result;
}

async function getHistoricalData() {
  await initDatabase();
  const rows = await allAsync('SELECT * FROM historical_data');
  const result = {};
  rows.forEach(r => {
    if (!result[r.year]) result[r.year] = {};
    if (!result[r.year][r.month]) result[r.year][r.month] = {};
    result[r.year][r.month][r.subject_code] = r.amount;
  });
  return result;
}

async function getBudgetApplications(params = {}) {
  await initDatabase();
  let sql = 'SELECT * FROM budget_applications';
  const queryParams = [];
  
  if (params.status) {
    sql += ' WHERE status = ?';
    queryParams.push(params.status);
  }
  
  sql += ' ORDER BY created_at DESC';
  const rows = await allAsync(sql, queryParams);
  return rows.map(r => ({
    ...r,
    items: r.items ? JSON.parse(r.items) : [],
    deviation_items: r.deviation_items ? JSON.parse(r.deviation_items) : [],
  }));
}

async function getBudgetApplicationById(id) {
  await initDatabase();
  const row = await getAsync('SELECT * FROM budget_applications WHERE id = ?', [id]);
  if (!row) return null;
  return {
    ...row,
    items: row.items ? JSON.parse(row.items) : [],
    deviation_items: row.deviation_items ? JSON.parse(row.deviation_items) : [],
  };
}

async function createBudgetApplication(data) {
  await initDatabase();
  const now = new Date().toISOString();
  const result = await runAsync(
    `INSERT INTO budget_applications 
     (department_id, department_name, year, items, total_amount, status, deviation_items, submitter, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.department_id,
      data.department_name,
      data.year,
      JSON.stringify(data.items || []),
      data.total_amount || 0,
      data.status || 'pending',
      JSON.stringify(data.deviation_items || []),
      data.submitter,
      now,
      now,
    ]
  );
  return getBudgetApplicationById(result.lastID);
}

async function updateBudgetApplication(id, data) {
  await initDatabase();
  const now = new Date().toISOString();
  const updates = [];
  const params = [];
  
  for (const [key, value] of Object.entries(data)) {
    if (key === 'items' || key === 'deviation_items') {
      updates.push(`${key} = ?`);
      params.push(JSON.stringify(value));
    } else {
      updates.push(`${key} = ?`);
      params.push(value);
    }
  }
  updates.push('updated_at = ?');
  params.push(now);
  params.push(id);
  
  await runAsync(`UPDATE budget_applications SET ${updates.join(', ')} WHERE id = ?`, params);
  return getBudgetApplicationById(id);
}

async function getBudgetAllocations(params = {}) {
  await initDatabase();
  let sql = 'SELECT * FROM budget_allocations';
  const queryParams = [];
  const conditions = [];
  
  if (params.department_id) {
    conditions.push('department_id = ?');
    queryParams.push(params.department_id);
  }
  if (params.year) {
    conditions.push('year = ?');
    queryParams.push(params.year);
  }
  if (params.period_type) {
    conditions.push('period_type = ?');
    queryParams.push(params.period_type);
  }
  
  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }
  
  return allAsync(sql, queryParams);
}

async function createBudgetAllocation(data) {
  await initDatabase();
  const now = new Date().toISOString();
  const result = await runAsync(
    `INSERT INTO budget_allocations 
     (department_id, department_name, subject_code, subject_name, year, period_type, period, amount, used_amount, application_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.department_id,
      data.department_name,
      data.subject_code,
      data.subject_name,
      data.year,
      data.period_type,
      data.period,
      data.amount || 0,
      data.used_amount || 0,
      data.application_id,
      now,
      now,
    ]
  );
  return getAsync('SELECT * FROM budget_allocations WHERE id = ?', [result.lastID]);
}

async function updateBudgetAllocation(id, data) {
  await initDatabase();
  const now = new Date().toISOString();
  const updates = [];
  const params = [];
  
  for (const [key, value] of Object.entries(data)) {
    updates.push(`${key} = ?`);
    params.push(value);
  }
  updates.push('updated_at = ?');
  params.push(now);
  params.push(id);
  
  await runAsync(`UPDATE budget_allocations SET ${updates.join(', ')} WHERE id = ?`, params);
  return getAsync('SELECT * FROM budget_allocations WHERE id = ?', [id]);
}

async function getExpenseClaims(params = {}) {
  await initDatabase();
  let sql = 'SELECT * FROM expense_claims';
  const queryParams = [];
  const conditions = [];
  
  if (params.status) {
    conditions.push('status = ?');
    queryParams.push(params.status);
  }
  
  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }
  
  sql += ' ORDER BY created_at DESC';
  return allAsync(sql, queryParams);
}

async function getExpenseClaimById(id) {
  await initDatabase();
  return getAsync('SELECT * FROM expense_claims WHERE id = ?', [id]);
}

async function createExpenseClaim(data) {
  await initDatabase();
  const now = new Date().toISOString();
  const result = await runAsync(
    `INSERT INTO expense_claims 
     (department_id, department_name, subject_code, subject_name, amount, applicant, description, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.department_id,
      data.department_name,
      data.subject_code,
      data.subject_name,
      data.amount,
      data.applicant,
      data.description,
      data.status || 'pending_approval',
      now,
      now,
    ]
  );
  return getExpenseClaimById(result.lastID);
}

async function updateExpenseClaim(id, data) {
  await initDatabase();
  const now = new Date().toISOString();
  const updates = [];
  const params = [];
  
  for (const [key, value] of Object.entries(data)) {
    updates.push(`${key} = ?`);
    params.push(value);
  }
  updates.push('updated_at = ?');
  params.push(now);
  params.push(id);
  
  await runAsync(`UPDATE expense_claims SET ${updates.join(', ')} WHERE id = ?`, params);
  return getExpenseClaimById(id);
}

async function getBudgetAdjustments(params = {}) {
  await initDatabase();
  let sql = 'SELECT * FROM budget_adjustments';
  const queryParams = [];
  const conditions = [];
  
  if (params.department_id) {
    conditions.push('department_id = ?');
    queryParams.push(params.department_id);
  }
  if (params.status) {
    conditions.push('status = ?');
    queryParams.push(params.status);
  }
  
  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }
  
  sql += ' ORDER BY created_at DESC';
  return allAsync(sql, queryParams);
}

async function getBudgetAdjustmentById(id) {
  await initDatabase();
  return getAsync('SELECT * FROM budget_adjustments WHERE id = ?', [id]);
}

async function createBudgetAdjustment(data) {
  await initDatabase();
  const now = new Date().toISOString();
  const result = await runAsync(
    `INSERT INTO budget_adjustments 
     (type, department_id, department_name, target_department_id, target_department_name, subject_code, subject_name, amount, reason, status, operator, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.type,
      data.department_id,
      data.department_name,
      data.target_department_id,
      data.target_department_name,
      data.subject_code,
      data.subject_name,
      data.amount,
      data.reason,
      data.status || 'pending',
      data.operator,
      now,
      now,
    ]
  );
  return getBudgetAdjustmentById(result.lastID);
}

async function updateBudgetAdjustment(id, data) {
  await initDatabase();
  const now = new Date().toISOString();
  const updates = [];
  const params = [];
  
  for (const [key, value] of Object.entries(data)) {
    updates.push(`${key} = ?`);
    params.push(value);
  }
  updates.push('updated_at = ?');
  params.push(now);
  params.push(id);
  
  await runAsync(`UPDATE budget_adjustments SET ${updates.join(', ')} WHERE id = ?`, params);
  return getBudgetAdjustmentById(id);
}

async function getExecutionReports(params = {}) {
  await initDatabase();
  let sql = 'SELECT * FROM execution_reports';
  const queryParams = [];
  const conditions = [];
  
  if (params.year) {
    conditions.push('year = ?');
    queryParams.push(params.year);
  }
  
  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }
  
  sql += ' ORDER BY year DESC, month DESC';
  const rows = await allAsync(sql, queryParams);
  return rows.map(r => ({
    ...r,
    over_items: r.over_items ? JSON.parse(r.over_items) : [],
    subject_details: r.subject_details ? JSON.parse(r.subject_details) : [],
  }));
}

async function createExecutionReport(data) {
  await initDatabase();
  const now = new Date().toISOString();
  const result = await runAsync(
    `INSERT INTO execution_reports 
     (department_id, department_name, year, month, total_budget, total_used, execution_rate, deviation_rate, prev_execution_rate, over_items, subject_details, generated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.department_id,
      data.department_name,
      data.year,
      data.month,
      data.total_budget,
      data.total_used,
      data.execution_rate,
      data.deviation_rate,
      data.prev_execution_rate,
      JSON.stringify(data.over_items || []),
      JSON.stringify(data.subject_details || []),
      now,
    ]
  );
  const row = await getAsync('SELECT * FROM execution_reports WHERE id = ?', [result.lastID]);
  return {
    ...row,
    over_items: row.over_items ? JSON.parse(row.over_items) : [],
    subject_details: row.subject_details ? JSON.parse(row.subject_details) : [],
  };
}

async function getAlerts(params = {}) {
  await initDatabase();
  let sql = 'SELECT * FROM alerts';
  const queryParams = [];
  const conditions = [];
  
  if (params.status) {
    conditions.push('status = ?');
    queryParams.push(params.status);
  }
  
  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }
  
  sql += ' ORDER BY created_at DESC';
  return allAsync(sql, queryParams);
}

async function createAlert(data) {
  await initDatabase();
  const now = new Date().toISOString();
  const result = await runAsync(
    'INSERT INTO alerts (department_id, department_name, type, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [data.department_id, data.department_name, data.type, data.message, data.status || 'active', now]
  );
  return getAsync('SELECT * FROM alerts WHERE id = ?', [result.lastID]);
}

async function updateAlert(id, data) {
  await initDatabase();
  const now = new Date().toISOString();
  const updates = [];
  const params = [];
  
  for (const [key, value] of Object.entries(data)) {
    updates.push(`${key} = ?`);
    params.push(value);
  }
  if (data.status === 'resolved') {
    updates.push('resolved_at = ?');
    params.push(now);
  }
  params.push(id);
  
  await runAsync(`UPDATE alerts SET ${updates.join(', ')} WHERE id = ?`, params);
  return getAsync('SELECT * FROM alerts WHERE id = ?', [id]);
}

async function getAuditLogs(params = {}) {
  await initDatabase();
  let sql = 'SELECT * FROM audit_logs ORDER BY created_at DESC';
  return allAsync(sql);
}

async function addAuditLog(action, departmentId, user, details) {
  await initDatabase();
  const now = new Date().toISOString();
  await runAsync(
    'INSERT INTO audit_logs (action, department_id, user, details, created_at) VALUES (?, ?, ?, ?, ?)',
    [action, departmentId, user, JSON.stringify(details), now]
  );
}

async function getNotifications(params = {}) {
  await initDatabase();
  let sql = 'SELECT * FROM notifications';
  const queryParams = [];
  const conditions = [];
  
  if (params.status) {
    conditions.push('status = ?');
    queryParams.push(params.status);
  }
  
  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }
  
  sql += ' ORDER BY created_at DESC';
  return allAsync(sql, queryParams);
}

async function addNotification(type, recipient, message, relatedId) {
  await initDatabase();
  const now = new Date().toISOString();
  await runAsync(
    'INSERT INTO notifications (type, recipient, message, status, related_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [type, recipient, message, 'unread', relatedId, now]
  );
}

async function markNotificationRead(id) {
  await initDatabase();
  await runAsync('UPDATE notifications SET status = ? WHERE id = ?', ['read', id]);
  return getAsync('SELECT * FROM notifications WHERE id = ?', [id]);
}

async function clearAllData() {
  await initDatabase();
  await runAsync('DELETE FROM budget_applications');
  await runAsync('DELETE FROM budget_allocations');
  await runAsync('DELETE FROM expense_claims');
  await runAsync('DELETE FROM budget_adjustments');
  await runAsync('DELETE FROM execution_reports');
  await runAsync('DELETE FROM alerts');
  await runAsync('DELETE FROM audit_logs');
  await runAsync('DELETE FROM notifications');
}

async function loadData() {
  await initDatabase();
}

module.exports = {
  initDatabase,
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
};
