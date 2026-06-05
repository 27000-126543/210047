import React, { useState, useEffect } from 'react';
import { Card, Select, Button, Table, Tag, Typography, Space, Descriptions, Row, Col, Statistic } from 'antd';
import { SearchOutlined, FileExcelOutlined } from '@ant-design/icons';
import { departmentApi, subjectApi, queryApi, exportApi } from '../services/api';

const { Title } = Typography;

const ExecutionQuery: React.FC = () => {
  const [departments, setDepartments] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<any>({});

  useEffect(() => {
    departmentApi.getAll().then(setDepartments);
    subjectApi.getAll().then(setSubjects);
  }, []);

  const handleQuery = async () => {
    setLoading(true);
    try {
      const data = await queryApi.getExecutionDetails({
        ...filters,
        year: new Date().getFullYear(),
      });
      setResult(data);
    } finally {
      setLoading(false);
    }
  };

  const claimColumns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 60 },
    { title: '部门', dataIndex: 'department_name', key: 'dept' },
    { title: '科目', dataIndex: 'subject_name', key: 'subject' },
    { title: '金额', dataIndex: 'amount', key: 'amount', render: (v: number) => v?.toLocaleString() + ' 元' },
    { title: '状态', dataIndex: 'status', key: 'status', render: (v: string) => {
      const map: any = { pending_approval: 'orange', approved: 'green', rejected: 'red' };
      const textMap: any = { pending_approval: '待审批', approved: '已通过', rejected: '已驳回' };
      return <Tag color={map[v]}>{textMap[v] || v}</Tag>;
    }},
    { title: '申请人', dataIndex: 'claimant', key: 'claimant' },
    { title: '日期', dataIndex: 'claim_date', key: 'date' },
  ];

  const allocationColumns = [
    { title: '部门', dataIndex: 'department_name', key: 'dept' },
    { title: '期间', key: 'period', render: (_: any, r: any) => r.period_type === 'quarter' ? `Q${r.period}` : `${r.period}月` },
    { title: '科目', dataIndex: 'subject_name', key: 'subject' },
    { title: '预算额度', dataIndex: 'amount', key: 'amount', render: (v: number) => v?.toLocaleString() },
    { title: '已使用', dataIndex: 'used_amount', key: 'used', render: (v: number) => v?.toLocaleString() },
    { title: '剩余', dataIndex: 'remaining_amount', key: 'remaining', render: (v: number) => <span style={{ color: v < 0 ? '#ff4d4f' : '#52c41a' }}>{v?.toLocaleString()}</span> },
    { title: '项目', dataIndex: 'project', key: 'project', render: (v: string) => v || '-' },
  ];

  return (
    <div>
      <Title level={4}>执行明细查询</Title>

      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Select style={{ width: 180 }} placeholder="选择部门" allowClear onChange={(v) => setFilters({ ...filters, department_id: v })}>
            {departments.map((d: any) => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
          </Select>
          <Select style={{ width: 180 }} placeholder="选择科目" allowClear onChange={(v) => setFilters({ ...filters, subject_code: v })}>
            {subjects.map((s: any) => <Select.Option key={s.code} value={s.code}>{s.name}</Select.Option>)}
          </Select>
          <Button type="primary" icon={<SearchOutlined />} onClick={handleQuery} loading={loading}>查询</Button>
          <Button icon={<FileExcelOutlined />} onClick={() => exportApi.exportExcel('expense', filters)}>导出报销Excel</Button>
          <Button icon={<FileExcelOutlined />} onClick={() => exportApi.exportExcel('allocation', filters)}>导出额度Excel</Button>
        </Space>
      </Card>

      {result && (
        <>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={8}>
              <Card><Statistic title="年度总预算" value={result.budget_summary.total_budget} valueStyle={{ color: '#1890ff' }} /></Card>
            </Col>
            <Col span={8}>
              <Card><Statistic title="已使用" value={result.budget_summary.total_used} valueStyle={{ color: '#52c41a' }} /></Card>
            </Col>
            <Col span={8}>
              <Card><Statistic title="执行率" value={result.budget_summary.execution_rate} suffix="%" valueStyle={{ color: result.budget_summary.execution_rate > 110 ? '#ff4d4f' : '#1890ff' }} /></Card>
            </Col>
          </Row>

          <Card title="报销记录" style={{ marginBottom: 16 }}>
            <Table columns={claimColumns} dataSource={result.claims} rowKey="id" size="small" pagination={{ pageSize: 10 }} />
          </Card>

          <Card title="预算额度明细">
            <Table columns={allocationColumns} dataSource={result.allocations} rowKey="id" size="small" pagination={{ pageSize: 15 }} />
          </Card>
        </>
      )}
    </div>
  );
};

export default ExecutionQuery;
