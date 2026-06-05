import React, { useState, useEffect } from 'react';
import { Table, Card, Tag, Button, Modal, Input, Space, Typography, message } from 'antd';
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { budgetApplicationApi } from '../services/api';

const { Title } = Typography;

const BudgetApproval: React.FC = () => {
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionModal, setActionModal] = useState(false);
  const [currentApp, setCurrentApp] = useState<any>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject'>('approve');
  const [comment, setComment] = useState('');

  useEffect(() => {
    loadApplications();
  }, []);

  const loadApplications = async () => {
    setLoading(true);
    try {
      const data = await budgetApplicationApi.getAll({ status: 'pending' });
      setApplications(data.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (app: any, type: 'approve' | 'reject') => {
    setCurrentApp(app);
    setActionType(type);
    setComment('');
    setActionModal(true);
  };

  const submitAction = async () => {
    if (!currentApp) return;
    if (actionType === 'reject' && !comment.trim()) {
      message.error('驳回时必须填写原因');
      return;
    }

    try {
      if (actionType === 'approve') {
        await budgetApplicationApi.approve(currentApp.id, '李财务', comment);
        message.success('审批通过，预算已自动分解到季度/月度');
      } else {
        await budgetApplicationApi.reject(currentApp.id, '李财务', comment);
        message.success('已驳回');
      }
      setActionModal(false);
      loadApplications();
    } catch (e: any) {
      message.error(e.response?.data?.error || '操作失败');
    }
  };

  const statusMap: any = {
    pending: { color: 'blue', text: '待审批' },
    pending_with_notes: { color: 'orange', text: '待审批(已补充说明)' },
    approved: { color: 'green', text: '已审批' },
    rejected: { color: 'red', text: '已驳回' },
    rejected_deviation: { color: 'volcano', text: '偏差打回' },
  };

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 60 },
    { title: '部门', dataIndex: 'department_name', key: 'dept' },
    { title: '年度', dataIndex: 'year', key: 'year' },
    {
      title: '预算明细',
      key: 'items',
      render: (_: any, r: any) => (
        <Space direction="vertical" size={2}>
          {r.items?.map((item: any, i: number) => (
            <div key={i}>{item.subject_name}：{item.amount?.toLocaleString()}元 {item.project ? `(${item.project})` : ''}</div>
          ))}
        </Space>
      ),
    },
    { title: '总金额', dataIndex: 'total_amount', key: 'amount', render: (v: number) => v?.toLocaleString() + ' 元' },
    {
      title: '状态', dataIndex: 'status', key: 'status',
      render: (status: string) => {
        const s = statusMap[status] || { color: 'default', text: status };
        return <Tag color={s.color}>{s.text}</Tag>;
      },
    },
    {
      title: '偏差说明',
      dataIndex: 'deviation_notes',
      key: 'notes',
      render: (v: string) => v || '-',
    },
    { title: '提交时间', dataIndex: 'created_at', key: 'created_at', render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm') },
    {
      title: '操作',
      key: 'action',
      render: (_: any, r: any) => {
        if (!['pending', 'pending_with_notes'].includes(r.status)) return <Tag>已处理</Tag>;
        return (
          <Space>
            <Button type="primary" size="small" icon={<CheckOutlined />} onClick={() => handleAction(r, 'approve')}>通过</Button>
            <Button danger size="small" icon={<CloseOutlined />} onClick={() => handleAction(r, 'reject')}>驳回</Button>
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <Title level={4}>预算审批</Title>
      <Card>
        <Table columns={columns} dataSource={applications} rowKey="id" loading={loading} size="small" />
      </Card>

      <Modal
        title={actionType === 'approve' ? '审批通过' : '驳回预算申请'}
        open={actionModal}
        onOk={submitAction}
        onCancel={() => setActionModal(false)}
        okText={actionType === 'approve' ? '确认通过' : '确认驳回'}
        okButtonProps={{ danger: actionType === 'reject' }}
      >
        {currentApp && (
          <div>
            <p><strong>部门：</strong>{currentApp.department_name}</p>
            <p><strong>年度：</strong>{currentApp.year}</p>
            <p><strong>总金额：</strong>{currentApp.total_amount?.toLocaleString()} 元</p>
            {currentApp.deviation_items?.length > 0 && (
              <div style={{ margin: '12px 0' }}>
                <strong>偏差项：</strong>
                {currentApp.deviation_items.map((item: any, i: number) => (
                  <div key={i}><Tag color="orange">{item.subject_name} 偏差{item.deviation > 0 ? '+' : ''}{item.deviation}%</Tag></div>
                ))}
              </div>
            )}
            {currentApp.deviation_notes && (
              <div style={{ margin: '12px 0', padding: 12, background: '#fff7e6', borderRadius: 4 }}>
                <strong>申请人的偏差说明：</strong>{currentApp.deviation_notes}
              </div>
            )}
            <Input.TextArea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={actionType === 'approve' ? '审批意见(可选)' : '驳回原因(必填)'} />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default BudgetApproval;
