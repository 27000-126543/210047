import React, { useState, useEffect } from 'react';
import { Table, Card, Select, Space, Tag, Typography, Row, Col, Statistic, Progress } from 'antd';
import { DollarOutlined } from '@ant-design/icons';
import { budgetAllocationApi, departmentApi, subjectApi } from '../services/api';

const { Title } = Typography;

const BudgetAllocation: React.FC = () => {
  const [allocations, setAllocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [departments, setDepartments] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [filters, setFilters] = useState<any>({});

  useEffect(() => {
    departmentApi.getAll().then(setDepartments);
    subjectApi.getAll().then(setSubjects);
  }, []);

  useEffect(() => {
    loadAllocations();
  }, [filters]);

  const loadAllocations = async () => {
    setLoading(true);
    try {
      const data = await budgetAllocationApi.getAll({ ...filters, year: new Date().getFullYear() });
      setAllocations(data);
    } finally {
      setLoading(false);
    }
  };

  const totalBudget = allocations.filter(a => a.period_type === 'month').reduce((s, a) => s + a.amount, 0);
  const totalUsed = allocations.filter(a => a.period_type === 'month').reduce((s, a) => s + a.used_amount, 0);
  const totalRemaining = totalBudget - totalUsed;

  const columns = [
    { title: '部门', dataIndex: 'department_name', key: 'dept', width: 100 },
    { title: '期间类型', dataIndex: 'period_type', key: 'period_type', width: 80, render: (v: string) => v === 'quarter' ? '季度' : '月度' },
    { title: '期间', dataIndex: 'period', key: 'period', width: 60, render: (v: number, r: any) => r.period_type === 'quarter' ? `Q${v}` : `${v}月` },
    { title: '科目', dataIndex: 'subject_name', key: 'subject', width: 100 },
    { title: '预算额度', dataIndex: 'amount', key: 'amount', width: 120, render: (v: number) => v?.toLocaleString() },
    { title: '已使用', dataIndex: 'used_amount', key: 'used', width: 120, render: (v: number) => v?.toLocaleString() },
    { title: '剩余额度', dataIndex: 'remaining_amount', key: 'remaining', width: 120, render: (v: number) => <span style={{ color: v < 0 ? '#ff4d4f' : '#52c41a' }}>{v?.toLocaleString()}</span> },
    {
      title: '使用率',
      key: 'usage',
      width: 150,
      render: (_: any, r: any) => {
        const rate = r.amount > 0 ? (r.used_amount / r.amount) * 100 : 0;
        return <Progress percent={Math.min(rate, 150)} size="small" status={rate > 100 ? 'exception' : rate > 80 ? 'active' : 'success'} format={() => `${rate.toFixed(1)}%`} />;
      },
    },
    { title: '项目', dataIndex: 'project', key: 'project', width: 100, render: (v: string) => v || '-' },
  ];

  return (
    <div>
      <Title level={4}>额度管理</Title>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <Card><Statistic title="年度总预算" value={totalBudget} prefix={<DollarOutlined />} valueStyle={{ color: '#1890ff' }} /></Card>
        </Col>
        <Col span={8}>
          <Card><Statistic title="已使用" value={totalUsed} prefix={<DollarOutlined />} valueStyle={{ color: '#52c41a' }} /></Card>
        </Col>
        <Col span={8}>
          <Card><Statistic title="剩余额度" value={totalRemaining} prefix={<DollarOutlined />} valueStyle={{ color: totalRemaining < 0 ? '#ff4d4f' : '#1890ff' }} /></Card>
        </Col>
      </Row>

      <Card>
        <Space style={{ marginBottom: 16 }}>
          <Select style={{ width: 160 }} placeholder="选择部门" allowClear onChange={(v) => setFilters({ ...filters, department_id: v })}>
            {departments.map((d: any) => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
          </Select>
          <Select style={{ width: 160 }} placeholder="选择科目" allowClear onChange={(v) => setFilters({ ...filters, subject_code: v })}>
            {subjects.map((s: any) => <Select.Option key={s.code} value={s.code}>{s.name}</Select.Option>)}
          </Select>
          <Select style={{ width: 120 }} placeholder="期间类型" allowClear onChange={(v) => setFilters({ ...filters, period_type: v })}>
            <Select.Option value="quarter">季度</Select.Option>
            <Select.Option value="month">月度</Select.Option>
          </Select>
        </Space>
        <Table columns={columns} dataSource={allocations} rowKey="id" loading={loading} size="small" pagination={{ pageSize: 20 }} />
      </Card>
    </div>
  );
};

export default BudgetAllocation;
