import React, { useState, useEffect } from 'react';
import { Table, Card, Tag, Button, Typography, Space, message } from 'antd';
import { AlertOutlined, CheckOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { alertApi } from '../services/api';

const { Title } = Typography;

const Alerts: React.FC = () => {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadAlerts();
  }, []);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const data = await alertApi.getAll();
      setAlerts(data.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    } finally {
      setLoading(false);
    }
  };

  const handleResolve = async (id: number) => {
    try {
      await alertApi.resolve(id);
      message.success('预警已标记处理');
      loadAlerts();
    } catch {
      message.error('操作失败');
    }
  };

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 60 },
    { title: '部门ID', dataIndex: 'department_id', key: 'dept', width: 80 },
    {
      title: '预警类型',
      dataIndex: 'type',
      key: 'type',
      width: 140,
      render: (v: string) => {
        if (v === 'consecutive_overrun') return <Tag color="red" icon={<AlertOutlined />}>连续超支</Tag>;
        return <Tag>{v}</Tag>;
      },
    },
    { title: '预警信息', dataIndex: 'message', key: 'message' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (v: string) => v === 'active'
        ? <Tag color="red">活跃</Tag>
        : <Tag color="green">已处理</Tag>,
    },
    { title: '生成时间', dataIndex: 'created_at', key: 'created_at', width: 180, render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm:ss') },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: any, r: any) => r.status === 'active'
        ? <Button type="primary" size="small" icon={<CheckOutlined />} onClick={() => handleResolve(r.id)}>处理</Button>
        : <Tag>已处理</Tag>,
    },
  ];

  return (
    <div>
      <Title level={4}>预警中心</Title>
      <Card>
        <Table columns={columns} dataSource={alerts} rowKey="id" loading={loading} size="small" />
      </Card>
    </div>
  );
};

export default Alerts;
