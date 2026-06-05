import React, { useState, useEffect } from 'react';
import { Table, Card, Tag, Button, Typography, Space } from 'antd';
import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { notificationApi } from '../services/api';

const { Title } = Typography;

const Notifications: React.FC = () => {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadNotifications();
  }, []);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const data = await notificationApi.getAll();
      setNotifications(data.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    } finally {
      setLoading(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      await notificationApi.markRead(id);
      loadNotifications();
    } catch {}
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter(n => n.status === 'unread');
    for (const n of unread) {
      await notificationApi.markRead(n.id);
    }
    loadNotifications();
  };

  const columns = [
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 80,
      render: (v: string) => v === 'unread'
        ? <Tag color="blue" icon={<BellOutlined />}>未读</Tag>
        : <Tag>已读</Tag>,
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 160,
      render: (v: string) => {
        const map: any = {
          budget_submit: '预算提交', budget_reject: '预算打回', budget_resubmit: '预算重提',
          budget_approved: '预算通过', budget_rejected: '预算驳回',
          expense_approval: '报销审批', expense_auto_approved: '报销自动通过',
          expense_approved: '报销通过', expense_rejected: '报销驳回',
          adjustment_submit: '调整提交', adjustment_approved: '调整通过',
          adjustment_rejected: '调整驳回', adjustment_transfer_in: '预算转入',
          audit_alert: '审计预警',
        };
        return <Tag>{map[v] || v}</Tag>;
      },
    },
    { title: '目标', dataIndex: 'target', key: 'target', width: 120 },
    { title: '消息内容', dataIndex: 'message', key: 'message' },
    { title: '时间', dataIndex: 'created_at', key: 'created_at', width: 180, render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm:ss') },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: any, r: any) => r.status === 'unread'
        ? <Button size="small" icon={<CheckOutlined />} onClick={() => handleMarkRead(r.id)}>已读</Button>
        : '-',
    },
  ];

  const unreadCount = notifications.filter(n => n.status === 'unread').length;

  return (
    <div>
      <Title level={4}>消息通知</Title>
      <Card>
        <Space style={{ marginBottom: 16 }}>
          <span>共 {notifications.length} 条通知，{unreadCount} 条未读</span>
          {unreadCount > 0 && (
            <Button size="small" onClick={handleMarkAllRead}>全部标为已读</Button>
          )}
        </Space>
        <Table columns={columns} dataSource={notifications} rowKey="id" loading={loading} size="small" pagination={{ pageSize: 20 }} />
      </Card>
    </div>
  );
};

export default Notifications;
