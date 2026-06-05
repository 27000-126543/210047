import React, { useState, useEffect } from 'react';
import { Form, Select, InputNumber, Button, Card, Typography, Input, message, Table, Tag, Space, Radio } from 'antd';
import { SwapOutlined, SendOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { departmentApi, subjectApi, budgetAdjustmentApi } from '../services/api';

const { Title } = Typography;

const BudgetAdjustment: React.FC = () => {
  const [form] = Form.useForm();
  const [departments, setDepartments] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [adjustments, setAdjustments] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [adjustType, setAdjustType] = useState<string>('add');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [depts, subjs, adjs] = await Promise.all([
      departmentApi.getAll(),
      subjectApi.getAll(),
      budgetAdjustmentApi.getAll(),
    ]);
    setDepartments(depts);
    setSubjects(subjs);
    setAdjustments(adjs.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const subject = subjects.find((s: any) => s.code === values.subject_code);
      const result = await budgetAdjustmentApi.submit({
        department_id: values.department_id,
        type: values.type,
        subject_code: values.subject_code,
        subject_name: subject?.name || values.subject_code,
        amount: values.amount,
        reason: values.reason,
        from_department_id: values.type === 'transfer' ? values.department_id : undefined,
        to_department_id: values.type === 'transfer' ? values.to_department_id : undefined,
        operator: values.operator || '操作人',
      });

      const typeText = { add: '追加', reduce: '调减', transfer: '跨部门转移' }[values.type];
      message.success(`预算调整申请已提交：${typeText} ${subject?.name || values.subject_code} ${values.amount.toLocaleString()}元`);

      form.resetFields();
      setAdjustType('add');
      loadData();
    } catch (e) {
      console.error(e);
    } finally {
      setSubmitting(false);
    }
  };

  const typeMap: any = {
    add: { color: 'green', text: '追加' },
    reduce: { color: 'orange', text: '调减' },
    transfer: { color: 'blue', text: '跨部门转移' },
  };

  const statusMap: any = {
    pending: { color: 'blue', text: '待审批' },
    approved: { color: 'green', text: '已审批' },
    rejected: { color: 'red', text: '已驳回' },
  };

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 60 },
    { title: '部门', dataIndex: 'department_name', key: 'dept' },
    { title: '类型', dataIndex: 'type', key: 'type', render: (v: string) => <Tag color={typeMap[v]?.color}>{typeMap[v]?.text}</Tag> },
    { title: '科目', dataIndex: 'subject_name', key: 'subject' },
    { title: '金额', dataIndex: 'amount', key: 'amount', render: (v: number) => v?.toLocaleString() + ' 元' },
    { title: '原因', dataIndex: 'reason', key: 'reason', ellipsis: true },
    {
      title: '转移目标',
      key: 'transfer',
      render: (_: any, r: any) => {
        if (r.type !== 'transfer' || !r.to_department_id) return '-';
        const target = departments.find((d: any) => d.id === r.to_department_id);
        return target?.name || r.to_department_id;
      },
    },
    { title: '状态', dataIndex: 'status', key: 'status', render: (v: string) => <Tag color={statusMap[v]?.color}>{statusMap[v]?.text}</Tag> },
    { title: '申请人', dataIndex: 'operator', key: 'operator' },
    { title: '申请时间', dataIndex: 'created_at', key: 'created_at', render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm') },
  ];

  return (
    <div>
      <Title level={4}>预算调整</Title>

      <Card title="提交预算调整申请" style={{ marginBottom: 24 }}>
        <Form form={form} layout="vertical">
          <Space style={{ width: '100%' }} size="large" wrap>
            <Form.Item name="department_id" label="部门" rules={[{ required: true }]}>
              <Select style={{ width: 180 }} placeholder="选择部门">
                {departments.map((d: any) => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
              </Select>
            </Form.Item>
            <Form.Item name="type" label="调整类型" rules={[{ required: true }]}>
              <Radio.Group onChange={(e) => setAdjustType(e.target.value)} value={adjustType}>
                <Radio.Button value="add">追加</Radio.Button>
                <Radio.Button value="reduce">调减</Radio.Button>
                <Radio.Button value="transfer">跨部门转移</Radio.Button>
              </Radio.Group>
            </Form.Item>
            <Form.Item name="subject_code" label="科目" rules={[{ required: true }]}>
              <Select style={{ width: 180 }} placeholder="选择科目">
                {subjects.map((s: any) => <Select.Option key={s.code} value={s.code}>{s.name}</Select.Option>)}
              </Select>
            </Form.Item>
          </Space>
          <Space style={{ width: '100%' }} size="large" wrap>
            <Form.Item name="amount" label="调整金额(元)" rules={[{ required: true }]}>
              <InputNumber style={{ width: 200 }} min={0} placeholder="金额" formatter={val => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} />
            </Form.Item>
            {adjustType === 'transfer' && (
              <Form.Item name="to_department_id" label="转入部门" rules={[{ required: adjustType === 'transfer' }]}>
                <Select style={{ width: 180 }} placeholder="转入部门">
                  {departments.map((d: any) => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
                </Select>
              </Form.Item>
            )}
            <Form.Item name="operator" label="申请人">
              <Input style={{ width: 150 }} placeholder="姓名" />
            </Form.Item>
          </Space>
          <Form.Item name="reason" label="调整原因" rules={[{ required: true, message: '请填写调整原因' }]}>
            <Input.TextArea rows={3} placeholder="详细说明调整原因..." />
          </Form.Item>
        </Form>
        <Button type="primary" icon={<SendOutlined />} onClick={handleSubmit} loading={submitting} size="large">
          提交调整申请
        </Button>
      </Card>

      <Card title="调整记录">
        <Table columns={columns} dataSource={adjustments} rowKey="id" size="small" />
      </Card>
    </div>
  );
};

export default BudgetAdjustment;
