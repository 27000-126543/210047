import React, { useState, useEffect } from 'react';
import { Table, Card, Select, Tag, Typography, Space, Input } from 'antd';
import dayjs from 'dayjs';
import { auditLogApi } from '../services/api';

const { Title } = Typography;

const AuditLog: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [operationFilter, setOperationFilter] = useState<string | undefined>();
  const [dateRange, setDateRange] = useState<any>({});

  useEffect(() => {
    loadLogs();
  }, [operationFilter, dateRange]);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await auditLogApi.getAll({
        operation: operationFilter,
        ...dateRange,
      });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  };

  const operationMap: any = {
    SUBMIT_BUDGET: { color: 'blue', text: '提交预算' },
    RESUBMIT_BUDGET: { color: 'orange', text: '重新提交预算' },
    APPROVE_BUDGET: { color: 'green', text: '审批预算' },
    REJECT_BUDGET: { color: 'red', text: '驳回预算' },
    EXPENSE_CLAIM: { color: 'blue', text: '费用报销' },
    APPROVE_EXPENSE: { color: 'green', text: '审批报销' },
    REJECT_EXPENSE: { color: 'red', text: '驳回报销' },
    BUDGET_ADJUSTMENT: { color: 'purple', text: '预算调整' },
    APPROVE_ADJUSTMENT: { color: 'green', text: '审批调整' },
    REJECT_ADJUSTMENT: { color: 'red', text: '驳回调整' },
    SEED_DEMO: { color: 'default', text: '初始化数据' },
  };

  const columns = [
    {
      title: '操作类型',
      dataIndex: 'operation',
      key: 'operation',
      width: 120,
      render: (v: string) => {
        const op = operationMap[v] || { color: 'default', text: v };
        return <Tag color={op.color}>{op.text}</Tag>;
      },
    },
    { title: '操作人', dataIndex: 'operator', key: 'operator', width: 100 },
    { title: '部门ID', dataIndex: 'department_id', key: 'dept', width: 80, render: (v: number) => v || '-' },
    { title: '详情', dataIndex: 'details', key: 'details', ellipsis: true },
    { title: '操作时间', dataIndex: 'created_at', key: 'created_at', width: 180, render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm:ss') },
  ];

  return (
    <div>
      <Title level={4}>操作日志</Title>
      <Card>
        <Space style={{ marginBottom: 16 }}>
          <Select style={{ width: 180 }} placeholder="筛选操作类型" allowClear value={operationFilter} onChange={setOperationFilter}>
            {Object.entries(operationMap).map(([key, val]: [string, any]) => (
              <Select.Option key={key} value={key}>{val.text}</Select.Option>
            ))}
          </Select>
        </Space>
        <Table columns={columns} dataSource={logs} rowKey="id" loading={loading} size="small" pagination={{ pageSize: 20 }} />
      </Card>
    </div>
  );
};

export default AuditLog;
