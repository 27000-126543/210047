import React, { useState, useEffect } from 'react';
import { Form, Select, InputNumber, Button, Card, Typography, Input, message, Tag, Descriptions, Space, Divider } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import { departmentApi, subjectApi, expenseClaimApi, budgetAllocationApi } from '../services/api';

const { Title } = Typography;

const ExpenseClaim: React.FC = () => {
  const [form] = Form.useForm();
  const [departments, setDepartments] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [budgetInfo, setBudgetInfo] = useState<any>(null);
  const [claims, setClaims] = useState<any[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [depts, subjs, existing] = await Promise.all([
      departmentApi.getAll(),
      subjectApi.getAll(),
      expenseClaimApi.getAll(),
    ]);
    setDepartments(depts);
    setSubjects(subjs);
    setClaims(existing.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
  };

  const checkBudget = async () => {
    const deptId = form.getFieldValue('department_id');
    const subjectCode = form.getFieldValue('subject_code');
    const amount = form.getFieldValue('amount');

    if (!deptId || !subjectCode || !amount) return;

    try {
      const summary = await budgetAllocationApi.getSummary({
        department_id: deptId,
        year: new Date().getFullYear(),
      });

      const match = summary.find((s: any) => s.subject_code === subjectCode);
      if (match) {
        setBudgetInfo({
          ...match,
          over_rate: match.total_amount > 0 ? ((match.total_used + amount) / match.total_amount * 100).toFixed(1) : '0',
        });
      } else {
        setBudgetInfo(null);
      }
    } catch {}
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const subject = subjects.find((s: any) => s.code === values.subject_code);
      const result = await expenseClaimApi.submit({
        department_id: values.department_id,
        subject_code: values.subject_code,
        subject_name: subject?.name || values.subject_code,
        amount: values.amount,
        description: values.description,
        claimant: values.claimant || '申请人',
        claim_date: new Date().toISOString().split('T')[0],
      });

      if (result.status === 'pending_approval') {
        const levelText = result.approval_level === 'cfo' ? 'CFO' : '总监';
        message.warning(`报销超额${result.over_rate?.toFixed(1)}%，需${levelText}审批`);
      } else {
        message.success('报销已自动审批通过，预算额度已扣减');
      }

      form.resetFields();
      setBudgetInfo(null);
      loadData();
    } catch (e) {
      console.error(e);
    } finally {
      setSubmitting(false);
    }
  };

  const statusMap: any = {
    pending_approval: { color: 'orange', text: '待审批' },
    approved: { color: 'green', text: '已通过' },
    rejected: { color: 'red', text: '已驳回' },
  };

  return (
    <div>
      <Title level={4}>费用报销</Title>

      <Card title="提交费用报销" style={{ marginBottom: 24 }}>
        <Form form={form} layout="vertical">
          <Space style={{ width: '100%' }} size="large" wrap>
            <Form.Item name="department_id" label="部门" rules={[{ required: true, message: '请选择部门' }]}>
              <Select style={{ width: 180 }} placeholder="选择部门" onChange={checkBudget}>
                {departments.map((d: any) => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
              </Select>
            </Form.Item>
            <Form.Item name="subject_code" label="费用科目" rules={[{ required: true, message: '请选择科目' }]}>
              <Select style={{ width: 180 }} placeholder="选择科目" onChange={checkBudget}>
                {subjects.map((s: any) => <Select.Option key={s.code} value={s.code}>{s.name}</Select.Option>)}
              </Select>
            </Form.Item>
            <Form.Item name="amount" label="报销金额(元)" rules={[{ required: true, message: '请输入金额' }]}>
              <InputNumber style={{ width: 180 }} min={0} placeholder="金额" onChange={checkBudget} formatter={val => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} />
            </Form.Item>
            <Form.Item name="claimant" label="申请人">
              <Input style={{ width: 150 }} placeholder="姓名" />
            </Form.Item>
          </Space>
          <Form.Item name="description" label="报销说明">
            <Input.TextArea rows={2} placeholder="简要描述费用用途" />
          </Form.Item>
        </Form>

        {budgetInfo && (
          <Card size="small" style={{ marginBottom: 16, background: budgetInfo.total_remaining - (form.getFieldValue('amount') || 0) < 0 ? '#fff2f0' : '#f6ffed' }}>
            <Descriptions column={4} size="small">
              <Descriptions.Item label="年度预算">{budgetInfo.total_amount?.toLocaleString()} 元</Descriptions.Item>
              <Descriptions.Item label="已使用">{budgetInfo.total_used?.toLocaleString()} 元</Descriptions.Item>
              <Descriptions.Item label="剩余">{budgetInfo.total_remaining?.toLocaleString()} 元</Descriptions.Item>
              <Descriptions.Item label="报销后执行率">
                <Tag color={parseFloat(budgetInfo.over_rate) > 110 ? 'red' : parseFloat(budgetInfo.over_rate) > 100 ? 'orange' : 'green'}>
                  {budgetInfo.over_rate}%
                </Tag>
              </Descriptions.Item>
            </Descriptions>
          </Card>
        )}

        <Button type="primary" icon={<SendOutlined />} onClick={handleSubmit} loading={submitting} size="large">
          提交报销
        </Button>
      </Card>

      <Card title="报销记录">
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#fafafa', textAlign: 'left' }}>
              <th style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>ID</th>
              <th style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>部门</th>
              <th style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>科目</th>
              <th style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>金额</th>
              <th style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>状态</th>
              <th style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>超额</th>
              <th style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>审批级别</th>
              <th style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>时间</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((c: any) => (
              <tr key={c.id}>
                <td style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>{c.id}</td>
                <td style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>{c.department_name}</td>
                <td style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>{c.subject_name}</td>
                <td style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>{c.amount?.toLocaleString()}</td>
                <td style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}><Tag color={statusMap[c.status]?.color}>{statusMap[c.status]?.text || c.status}</Tag></td>
                <td style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>{c.over_rate ? `${c.over_rate.toFixed(1)}%` : '-'}</td>
                <td style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>{c.approval_level === 'cfo' ? 'CFO' : c.approval_level === 'director' ? '总监' : '自动'}</td>
                <td style={{ padding: 8, borderBottom: '1px solid #f0f0f0' }}>{c.claim_date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

export default ExpenseClaim;
