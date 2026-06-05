import React, { useState, useEffect } from 'react';
import { Table, Card, Tag, Button, Modal, Input, Space, Typography, message, Descriptions } from 'antd';
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { expenseClaimApi } from '../services/api';

const { Title } = Typography;

const ExpenseApproval: React.FC = () => {
  const [claims, setClaims] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionModal, setActionModal] = useState(false);
  const [currentClaim, setCurrentClaim] = useState<any>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject'>('approve');
  const [comment, setComment] = useState('');

  useEffect(() => {
    loadClaims();
  }, []);

  const loadClaims = async () => {
    setLoading(true);
    try {
      const data = await expenseClaimApi.getAll({ status: 'pending_approval' });
      setClaims(data.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (claim: any, type: 'approve' | 'reject') => {
    setCurrentClaim(claim);
    setActionType(type);
    setComment('');
    setActionModal(true);
  };

  const submitAction = async () => {
    if (!currentClaim) return;
    if (actionType === 'reject' && !comment.trim()) {
      message.error('驳回时必须填写原因');
      return;
    }

    try {
      const approver = currentClaim.approval_level === 'cfo' ? '李财务(CFO)' : '总监';
      if (actionType === 'approve') {
        await expenseClaimApi.approve(currentClaim.id, approver, comment);
        message.success('审批通过，预算额度已自动扣减');
      } else {
        await expenseClaimApi.reject(currentClaim.id, approver, comment);
        message.success('已驳回');
      }
      setActionModal(false);
      loadClaims();
    } catch (e: any) {
      message.error(e.response?.data?.error || '操作失败');
    }
  };

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 60 },
    { title: '部门', dataIndex: 'department_name', key: 'dept' },
    { title: '科目', dataIndex: 'subject_name', key: 'subject' },
    { title: '金额', dataIndex: 'amount', key: 'amount', render: (v: number) => v?.toLocaleString() + ' 元' },
    { title: '申请人', dataIndex: 'claimant', key: 'claimant' },
    { title: '说明', dataIndex: 'description', key: 'desc', ellipsis: true },
    {
      title: '超额率',
      dataIndex: 'over_rate',
      key: 'over_rate',
      render: (v: number) => v ? <Tag color={v > 30 ? 'red' : 'orange'}>{v.toFixed(1)}%</Tag> : '-',
    },
    {
      title: '审批级别',
      dataIndex: 'approval_level',
      key: 'level',
      render: (v: string) => v === 'cfo' ? <Tag color="red">CFO审批</Tag> : <Tag color="orange">总监审批</Tag>,
    },
    { title: '月度预算', dataIndex: 'monthly_budget', key: 'budget', render: (v: number) => v?.toLocaleString() },
    { title: '月度已用', dataIndex: 'monthly_used', key: 'used', render: (v: number) => v?.toLocaleString() },
    { title: '申请日期', dataIndex: 'claim_date', key: 'date' },
    {
      title: '操作',
      key: 'action',
      render: (_: any, r: any) => (
        <Space>
          <Button type="primary" size="small" icon={<CheckOutlined />} onClick={() => handleAction(r, 'approve')}>通过</Button>
          <Button danger size="small" icon={<CloseOutlined />} onClick={() => handleAction(r, 'reject')}>驳回</Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={4}>报销审批</Title>
      <Card>
        <Table columns={columns} dataSource={claims} rowKey="id" loading={loading} size="small" />
      </Card>

      <Modal
        title={actionType === 'approve' ? '审批通过费用报销' : '驳回费用报销'}
        open={actionModal}
        onOk={submitAction}
        onCancel={() => setActionModal(false)}
        okText={actionType === 'approve' ? '确认通过' : '确认驳回'}
        okButtonProps={{ danger: actionType === 'reject' }}
      >
        {currentClaim && (
          <div>
            <Descriptions column={2} size="small">
              <Descriptions.Item label="部门">{currentClaim.department_name}</Descriptions.Item>
              <Descriptions.Item label="科目">{currentClaim.subject_name}</Descriptions.Item>
              <Descriptions.Item label="金额">{currentClaim.amount?.toLocaleString()} 元</Descriptions.Item>
              <Descriptions.Item label="申请人">{currentClaim.claimant}</Descriptions.Item>
              <Descriptions.Item label="月度预算">{currentClaim.monthly_budget?.toLocaleString()} 元</Descriptions.Item>
              <Descriptions.Item label="月度已用">{currentClaim.monthly_used?.toLocaleString()} 元</Descriptions.Item>
              <Descriptions.Item label="超额率">
                <Tag color={currentClaim.over_rate > 30 ? 'red' : 'orange'}>{currentClaim.over_rate?.toFixed(1)}%</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="审批级别">
                {currentClaim.approval_level === 'cfo' ? 'CFO审批' : '总监审批'}
              </Descriptions.Item>
            </Descriptions>
            <Input.TextArea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={actionType === 'approve' ? '审批意见(可选)' : '驳回原因(必填)'} style={{ marginTop: 12 }} />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ExpenseApproval;
