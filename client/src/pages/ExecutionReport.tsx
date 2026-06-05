import React, { useState, useEffect } from 'react';
import { Card, Select, Button, Table, Tag, Typography, Space, Row, Col, Statistic, Progress, message } from 'antd';
import { BarChartOutlined, FileExcelOutlined, FilePdfOutlined, ReloadOutlined } from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import { executionReportApi, departmentApi, exportApi } from '../services/api';

const { Title } = Typography;

const ExecutionReport: React.FC = () => {
  const [reports, setReports] = useState<any[]>([]);
  const [trendData, setTrendData] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<any>({ year: new Date().getFullYear() });

  useEffect(() => {
    departmentApi.getAll().then(setDepartments);
  }, []);

  useEffect(() => {
    loadReports();
  }, [filters]);

  const loadReports = async () => {
    setLoading(true);
    try {
      const [data, trend] = await Promise.all([
        executionReportApi.getAll(filters),
        executionReportApi.getTrend(filters),
      ]);
      setReports(data.sort((a: any, b: any) => (b.year * 100 + b.month) - (a.year * 100 + a.month)));
      setTrendData(trend);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    try {
      const now = new Date();
      await executionReportApi.generate(now.getFullYear(), now.getMonth() || 12);
      message.success('报告已生成');
      loadReports();
    } catch {
      message.error('生成失败');
    }
  };

  const trendChartOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: trendData.map((d: any) => d.department_name) },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category' as const, data: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => `${m}月`) },
    yAxis: { type: 'value' as const, axisLabel: { formatter: '{value}%' }, max: 150 },
    series: trendData.map((dept: any) => ({
      name: dept.department_name,
      type: 'line',
      data: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => {
        const found = dept.monthly_data?.find((d: any) => d.month === m);
        return found?.execution_rate || null;
      }),
      smooth: true,
      markLine: {
        data: [{ yAxis: 110, name: '预警线', lineStyle: { color: '#ff4d4f', type: 'dashed' } }],
      },
    })),
  };

  const latestReports = reports.filter(r => r.month === Math.max(...reports.map((r: any) => r.month || 0)));

  const columns = [
    { title: '部门', dataIndex: 'department_name', key: 'dept' },
    { title: '年/月', key: 'period', render: (_: any, r: any) => `${r.year}/${r.month}` },
    { title: '总预算', dataIndex: 'total_budget', key: 'budget', render: (v: number) => v?.toLocaleString() },
    { title: '已使用', dataIndex: 'total_used', key: 'used', render: (v: number) => v?.toLocaleString() },
    {
      title: '执行率',
      dataIndex: 'execution_rate',
      key: 'rate',
      render: (v: number) => (
        <Progress
          percent={Math.min(v || 0, 150)}
          size="small"
          status={v > 110 ? 'exception' : v > 90 ? 'success' : 'active'}
          format={() => `${(v || 0).toFixed(1)}%`}
        />
      ),
    },
    {
      title: '偏差率',
      dataIndex: 'deviation_rate',
      key: 'deviation',
      render: (v: number) => <Tag color={Math.abs(v || 0) > 10 ? 'red' : 'green'}>{(v || 0).toFixed(1)}%</Tag>,
    },
    {
      title: '超支项',
      dataIndex: 'over_items',
      key: 'over',
      render: (items: any[]) => items?.length > 0
        ? items.map((item: any, i: number) => <Tag key={i} color="red">{item.subject_name}</Tag>)
        : <Tag color="green">无超支</Tag>,
    },
  ];

  const totalBudget = latestReports.reduce((s, r) => s + (r.total_budget || 0), 0);
  const totalUsed = latestReports.reduce((s, r) => s + (r.total_used || 0), 0);
  const avgRate = totalBudget > 0 ? ((totalUsed / totalBudget) * 100).toFixed(1) : '0';
  const overDeptCount = latestReports.filter(r => (r.execution_rate || 0) > 100).length;

  return (
    <div>
      <Title level={4}>预算执行报告</Title>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card><Statistic title="总预算额度" value={totalBudget} valueStyle={{ color: '#1890ff' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="总使用金额" value={totalUsed} valueStyle={{ color: '#52c41a' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="平均执行率" value={parseFloat(avgRate)} suffix="%" valueStyle={{ color: parseFloat(avgRate) > 110 ? '#ff4d4f' : '#1890ff' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="超支部门数" value={overDeptCount} valueStyle={{ color: overDeptCount > 0 ? '#ff4d4f' : '#52c41a' }} /></Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }}>
        <Space style={{ marginBottom: 16 }}>
          <Select style={{ width: 160 }} placeholder="选择部门" allowClear onChange={(v) => setFilters({ ...filters, department_id: v })}>
            {departments.map((d: any) => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
          </Select>
          <Select style={{ width: 120 }} placeholder="选择年度" value={filters.year} onChange={(v) => setFilters({ ...filters, year: v })}>
            {[2024, 2025, 2026].map(y => <Select.Option key={y} value={y}>{y}</Select.Option>)}
          </Select>
          <Button icon={<ReloadOutlined />} onClick={handleGenerate}>生成当月报告</Button>
          <Button icon={<FileExcelOutlined />} onClick={() => exportApi.exportExcel('execution', filters)}>导出Excel</Button>
          <Button icon={<FilePdfOutlined />} onClick={() => exportApi.exportPdf(filters)}>导出PDF</Button>
        </Space>
      </Card>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={24}>
          <Card title="各部门执行率趋势(同比)">
            <ReactECharts option={trendChartOption} style={{ height: 400 }} />
          </Card>
        </Col>
      </Row>

      <Card title="执行报告明细">
        <Table columns={columns} dataSource={reports} rowKey="id" loading={loading} size="small" pagination={{ pageSize: 15 }} />
      </Card>
    </div>
  );
};

export default ExecutionReport;
