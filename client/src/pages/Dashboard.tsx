import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Statistic, Table, Tag, Progress, Typography, Spin } from 'antd';
import {
  DollarOutlined,
  AuditOutlined,
  AlertOutlined,
  RiseOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import { budgetAllocationApi, expenseClaimApi, alertApi, executionReportApi, budgetApplicationApi } from '../services/api';

const { Title } = Typography;

const Dashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalBudget: 0,
    totalUsed: 0,
    pendingClaims: 0,
    activeAlerts: 0,
    pendingApps: 0,
  });
  const [deptData, setDeptData] = useState<any[]>([]);
  const [reportData, setReportData] = useState<any[]>([]);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const year = new Date().getFullYear();
      const [summary, claims, alerts, apps, reports] = await Promise.all([
        budgetAllocationApi.getSummary({ year }),
        expenseClaimApi.getAll({ status: 'pending_approval' }),
        alertApi.getAll({ status: 'active' }),
        budgetApplicationApi.getAll({ status: 'pending' }),
        executionReportApi.getAll({ year }),
      ]);

      const totalBudget = summary.reduce((s: number, a: any) => s + a.total_amount, 0);
      const totalUsed = summary.reduce((s: number, a: any) => s + a.total_used, 0);

      setStats({
        totalBudget,
        totalUsed,
        pendingClaims: claims.length,
        activeAlerts: alerts.length,
        pendingApps: apps.length,
      });

      const deptMap: any = {};
      for (const s of summary) {
        if (!deptMap[s.department_name]) {
          deptMap[s.department_name] = { name: s.department_name, budget: 0, used: 0 };
        }
        deptMap[s.department_name].budget += s.total_amount;
        deptMap[s.department_name].used += s.total_used;
      }
      setDeptData(Object.values(deptMap));
      setReportData(reports.slice(0, 10));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const executionRate = stats.totalBudget > 0 ? ((stats.totalUsed / stats.totalBudget) * 100).toFixed(1) : '0';

  const barChartOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['预算额度', '已使用'] },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category' as const, data: deptData.map(d => d.name) },
    yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => (v / 10000).toFixed(0) + '万' } },
    series: [
      { name: '预算额度', type: 'bar', data: deptData.map(d => d.budget), itemStyle: { color: '#1890ff' } },
      { name: '已使用', type: 'bar', data: deptData.map(d => d.used), itemStyle: { color: '#52c41a' } },
    ],
  };

  const pieOption = {
    tooltip: { trigger: 'item' as const },
    legend: { orient: 'vertical' as const, left: 'left' },
    series: [{
      type: 'pie',
      radius: ['40%', '70%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
      label: { show: false, position: 'center' as const },
      emphasis: { label: { show: true, fontSize: 20, fontWeight: 'bold' } },
      data: deptData.map(d => ({ value: d.used, name: d.name })),
    }],
  };

  const reportColumns = [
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
      title: '状态',
      key: 'status',
      render: (_: any, r: any) => {
        const rate = r.execution_rate || 0;
        if (rate > 110) return <Tag color="red">超支</Tag>;
        if (rate > 90) return <Tag color="green">正常</Tag>;
        return <Tag color="blue">偏慢</Tag>;
      },
    },
  ];

  return (
    <Spin spinning={loading}>
      <Title level={4} style={{ marginBottom: 24 }}>工作台</Title>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic title="年度总预算" value={stats.totalBudget} prefix={<DollarOutlined />} precision={0} valueStyle={{ color: '#1890ff' }} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic title="已使用金额" value={stats.totalUsed} prefix={<RiseOutlined />} precision={0} valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic title="整体执行率" value={parseFloat(executionRate)} suffix="%" prefix={<TeamOutlined />} valueStyle={{ color: parseFloat(executionRate) > 110 ? '#ff4d4f' : '#1890ff' }} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic title="待审批" value={stats.pendingClaims + stats.pendingApps} prefix={<AuditOutlined />} valueStyle={{ color: '#faad14' }} />
          </Card>
        </Col>
      </Row>

      {stats.activeAlerts > 0 && (
        <Card style={{ marginTop: 16, borderColor: '#ff4d4f' }}>
          <Statistic title="活跃预警" value={stats.activeAlerts} prefix={<AlertOutlined />} valueStyle={{ color: '#ff4d4f' }} />
        </Card>
      )}

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={14}>
          <Card title="各部门预算执行概览">
            <ReactECharts option={barChartOption} style={{ height: 320 }} />
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="费用使用分布">
            <ReactECharts option={pieOption} style={{ height: 320 }} />
          </Card>
        </Col>
      </Row>

      <Card title="最新执行报告" style={{ marginTop: 16 }}>
        <Table columns={reportColumns} dataSource={reportData} rowKey="id" pagination={false} size="small" />
      </Card>
    </Spin>
  );
};

export default Dashboard;
