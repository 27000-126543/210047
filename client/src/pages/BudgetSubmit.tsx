import React, { useState, useEffect } from 'react';
import { Form, Select, InputNumber, Button, Table, Card, Space, Typography, Modal, Input, Tag, message, DatePicker, Divider } from 'antd';
import { PlusOutlined, DeleteOutlined, SendOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { departmentApi, subjectApi, budgetApplicationApi } from '../services/api';

const { Title } = Typography;

const BudgetSubmit: React.FC = () => {
  const [form] = Form.useForm();
  const [departments, setDepartments] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [benchmarks, setBenchmarks] = useState<any>({});
  const [items, setItems] = useState<any[]>([{ subject_code: '', subject_name: '', amount: 0, project: '' }]);
  const [submitting, setSubmitting] = useState(false);
  const [applications, setApplications] = useState<any[]>([]);
  const [deviationModal, setDeviationModal] = useState(false);
  const [currentApp, setCurrentApp] = useState<any>(null);
  const [deviationNotes, setDeviationNotes] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [depts, subjs, bench, apps] = await Promise.all([
      departmentApi.getAll(),
      subjectApi.getAll(),
      subjectApi.getBenchmarks(),
      budgetApplicationApi.getAll(),
    ]);
    setDepartments(depts);
    setSubjects(subjs);
    setBenchmarks(bench);
    setApplications(apps.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
  };

  const addItem = () => {
    setItems([...items, { subject_code: '', subject_name: '', amount: 0, project: '' }]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: string, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    if (field === 'subject_code') {
      const subj = subjects.find((s: any) => s.code === value);
      newItems[index].subject_name = subj?.name || value;
    }
    setItems(newItems);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const validItems = items.filter(item => item.subject_code && item.amount > 0);

      if (validItems.length === 0) {
        message.error('请至少填写一个预算科目');
        return;
      }

      setSubmitting(true);
      const result = await budgetApplicationApi.submit({
        department_id: values.department_id,
        year: values.year,
        items: validItems,
        submitter: values.submitter || '申请人',
      });

      if (result.status === 'rejected_deviation') {
        setCurrentApp(result);
        setDeviationModal(true);
        message.warning('预算申请因偏差超过20%已被系统自动打回，请补充说明');
      } else {
        message.success('预算申请已提交，等待审批');
      }

      form.resetFields();
      setItems([{ subject_code: '', subject_name: '', amount: 0, project: '' }]);
      loadData();
    } catch (e) {
      console.error(e);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmit = async () => {
    if (!currentApp || !deviationNotes.trim()) {
      message.error('请填写偏差说明');
      return;
    }
    try {
      await budgetApplicationApi.addDeviationNotes(currentApp.id, deviationNotes);
      message.success('偏差说明已提交，等待审批');
      setDeviationModal(false);
      setCurrentApp(null);
      setDeviationNotes('');
      loadData();
    } catch (e) {
      message.error('提交失败');
    }
  };

  const totalAmount = items.reduce((sum, item) => sum + (item.amount || 0), 0);

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 60 },
    { title: '部门', dataIndex: 'department_name', key: 'dept' },
    { title: '年度', dataIndex: 'year', key: 'year' },
    { title: '总金额', dataIndex: 'total_amount', key: 'amount', render: (v: number) => v?.toLocaleString() + ' 元' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        const map: any = {
          pending: { color: 'blue', text: '待审批' },
          pending_with_notes: { color: 'orange', text: '待审批(已补充说明)' },
          approved: { color: 'green', text: '已审批' },
          rejected: { color: 'red', text: '已驳回' },
          rejected_deviation: { color: 'volcano', text: '偏差打回' },
        };
        const s = map[status] || { color: 'default', text: status };
        return <Tag color={s.color}>{s.text}</Tag>;
      },
    },
    {
      title: '偏差项',
      dataIndex: 'deviation_items',
      key: 'deviation',
      render: (items: any[]) =>
        items?.length > 0 ? (
          <Space direction="vertical" size={2}>
            {items.map((item, i) => (
              <Tag key={i} color="orange">{item.subject_name} 偏差{item.deviation > 0 ? '+' : ''}{item.deviation}%</Tag>
            ))}
          </Space>
        ) : (
          <Tag color="green">无偏差</Tag>
        ),
    },
    { title: '提交时间', dataIndex: 'created_at', key: 'created_at', render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm') },
  ];

  return (
    <div>
      <Title level={4}>预算申请</Title>

      <Card title="提交年度预算申请" style={{ marginBottom: 24 }}>
        <Form form={form} layout="vertical">
          <Space style={{ width: '100%' }} size="large">
            <Form.Item name="department_id" label="申请部门" rules={[{ required: true, message: '请选择部门' }]}>
              <Select style={{ width: 200 }} placeholder="选择部门">
                {departments.map((d: any) => (
                  <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item name="year" label="预算年度" rules={[{ required: true, message: '请选择年度' }]}>
              <DatePicker picker="year" style={{ width: 150 }} />
            </Form.Item>
            <Form.Item name="submitter" label="申请人">
              <Input style={{ width: 150 }} placeholder="姓名" />
            </Form.Item>
          </Space>
        </Form>

        <Divider>预算科目明细</Divider>

        <Table
          dataSource={items}
          pagination={false}
          size="small"
          rowKey={(_, index) => String(index)}
          columns={[
            {
              title: '预算科目', dataIndex: 'subject_code', width: 200,
              render: (v: string, _: any, index: number) => (
                <Select style={{ width: '100%' }} value={v || undefined} placeholder="选择科目" onChange={(val) => updateItem(index, 'subject_code', val)}>
                  {subjects.map((s: any) => (
                    <Select.Option key={s.code} value={s.code}>
                      {s.name} {benchmarks[s.code] ? `(基准{(benchmarks[s.code].ratio * 100).toFixed(0)}%)` : ''}
                    </Select.Option>
                  ))}
                </Select>
              ),
            },
            {
              title: '申请金额(元)', dataIndex: 'amount', width: 200,
              render: (v: number, _: any, index: number) => (
                <InputNumber style={{ width: '100%' }} min={0} value={v} placeholder="金额" onChange={(val) => updateItem(index, 'amount', val)} formatter={val => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} />
              ),
            },
            {
              title: '关联项目', dataIndex: 'project', width: 200,
              render: (v: string, _: any, index: number) => (
                <Input value={v} placeholder="项目名称(可选)" onChange={(e) => updateItem(index, 'project', e.target.value)} />
              ),
            },
            {
              title: '操作', width: 80,
              render: (_: any, __: any, index: number) => (
                <Button danger icon={<DeleteOutlined />} size="small" onClick={() => removeItem(index)} disabled={items.length <= 1} />
              ),
            },
          ]}
          footer={() => (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button type="dashed" icon={<PlusOutlined />} onClick={addItem}>添加科目</Button>
              <span style={{ fontWeight: 600 }}>合计：{totalAmount.toLocaleString()} 元</span>
            </div>
          )}
        />

        <div style={{ marginTop: 16, textAlign: 'right' }}>
          <Button type="primary" icon={<SendOutlined />} onClick={handleSubmit} loading={submitting} size="large">
            提交预算申请
          </Button>
        </div>
      </Card>

      <Card title="历史申请记录">
        <Table columns={columns} dataSource={applications} rowKey="id" size="small" />
      </Card>

      <Modal
        title="偏差说明 - 预算偏差超过20%"
        open={deviationModal}
        onOk={handleResubmit}
        onCancel={() => setDeviationModal(false)}
        width={600}
        okText="提交说明"
      >
        {currentApp && (
          <div>
            <p style={{ marginBottom: 12 }}>以下科目与历史数据或行业基准偏差超过20%，请补充说明：</p>
            {currentApp.deviation_items?.map((item: any, i: number) => (
              <Card key={i} size="small" style={{ marginBottom: 8 }}>
                <Tag color="orange">{item.subject_name}</Tag>
                <span>申请金额：{item.amount?.toLocaleString()} 元 | </span>
                <span>偏差：{item.deviation > 0 ? '+' : ''}{item.deviation}% | </span>
                {item.historical_amount && <span>去年实际：{item.historical_amount?.toLocaleString()} 元</span>}
                {item.benchmark_ratio && <span>行业基准占比：{(item.benchmark_ratio * 100).toFixed(0)}%</span>}
              </Card>
            ))}
            <Input.TextArea
              rows={4}
              value={deviationNotes}
              onChange={(e) => setDeviationNotes(e.target.value)}
              placeholder="请详细说明偏差原因..."
              style={{ marginTop: 12 }}
            />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default BudgetSubmit;
