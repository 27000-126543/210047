import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Badge, Button, Avatar, Dropdown } from 'antd';
import {
  DashboardOutlined,
  FileAddOutlined,
  AuditOutlined,
  PieChartOutlined,
  DollarOutlined,
  SwapOutlined,
  BarChartOutlined,
  SearchOutlined,
  FileTextOutlined,
  AlertOutlined,
  BellOutlined,
  SettingOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { notificationApi, alertApi, systemApi } from '../services/api';

const { Header, Sider, Content } = Layout;

const MainLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [alertCount, setAlertCount] = useState(0);

  const fetchCounts = async () => {
    try {
      const [notifs, alerts] = await Promise.all([
        notificationApi.getAll({ status: 'unread' }),
        alertApi.getAll({ status: 'active' }),
      ]);
      setUnreadCount(notifs.length);
      setAlertCount(alerts.length);
    } catch {}
  };

  useEffect(() => {
    fetchCounts();
    const interval = setInterval(fetchCounts, 30000);
    return () => clearInterval(interval);
  }, []);

  const menuItems = [
    { key: '/dashboard', icon: <DashboardOutlined />, label: '工作台' },
    {
      key: 'budget-group',
      icon: <PieChartOutlined />,
      label: '预算编制',
      children: [
        { key: '/budget/submit', icon: <FileAddOutlined />, label: '预算申请' },
        { key: '/budget/approval', icon: <AuditOutlined />, label: '预算审批' },
        { key: '/budget/allocation', icon: <PieChartOutlined />, label: '额度管理' },
      ],
    },
    {
      key: 'expense-group',
      icon: <DollarOutlined />,
      label: '费用报销',
      children: [
        { key: '/expense/claim', icon: <DollarOutlined />, label: '报销申请' },
        { key: '/expense/approval', icon: <AuditOutlined />, label: '报销审批' },
      ],
    },
    { key: '/budget/adjustment', icon: <SwapOutlined />, label: '预算调整' },
    { key: '/report/execution', icon: <BarChartOutlined />, label: '执行报告' },
    { key: '/query/execution', icon: <SearchOutlined />, label: '执行查询' },
    { key: '/audit-log', icon: <FileTextOutlined />, label: '操作日志' },
    {
      key: '/alerts',
      icon: <AlertOutlined />,
      label: (
        <span>
          预警中心{' '}
          {alertCount > 0 && (
            <Badge count={alertCount} size="small" style={{ marginLeft: 4 }} />
          )}
        </span>
      ),
    },
  ];

  const getSelectedKey = () => location.pathname;

  const getOpenKeys = () => {
    const path = location.pathname;
    if (path.startsWith('/budget/submit') || path.startsWith('/budget/approval') || path.startsWith('/budget/allocation')) {
      return ['budget-group'];
    }
    if (path.startsWith('/expense/')) {
      return ['expense-group'];
    }
    return [];
  };

  const handleSeedDemo = async () => {
    try {
      await systemApi.seedDemo();
      fetchCounts();
      window.location.reload();
    } catch {}
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        theme="dark"
        width={220}
        style={{ overflow: 'auto', height: '100vh', position: 'fixed', left: 0, top: 0, bottom: 0 }}
      >
        <div
          style={{
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: collapsed ? 16 : 18,
            fontWeight: 700,
            borderBottom: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          {collapsed ? '预算' : '预算管控平台'}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[getSelectedKey()]}
          defaultOpenKeys={getOpenKeys()}
          items={menuItems}
          onClick={({ key }) => {
            if (key.startsWith('/')) navigate(key);
          }}
        />
      </Sider>
      <Layout style={{ marginLeft: collapsed ? 80 : 220, transition: 'margin-left 0.2s' }}>
        <Header
          style={{
            padding: '0 24px',
            background: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
            position: 'sticky',
            top: 0,
            zIndex: 10,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 600, color: '#1a1a1a' }}>
            企业级自动化预算编制与执行监控
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Button
              icon={<ReloadOutlined />}
              size="small"
              onClick={handleSeedDemo}
            >
              初始化演示数据
            </Button>
            <Badge count={unreadCount} size="small">
              <BellOutlined
                style={{ fontSize: 20, cursor: 'pointer' }}
                onClick={() => navigate('/notifications')}
              />
            </Badge>
            <Dropdown
              menu={{
                items: [
                  { key: 'notifications', icon: <BellOutlined />, label: '消息通知', onClick: () => navigate('/notifications') },
                  { key: 'alerts', icon: <AlertOutlined />, label: '预警中心', onClick: () => navigate('/alerts') },
                ],
              }}
            >
              <Avatar icon={<SettingOutlined />} style={{ cursor: 'pointer' }} />
            </Dropdown>
          </div>
        </Header>
        <Content style={{ margin: 16, padding: 24, background: '#fff', borderRadius: 8, minHeight: 'calc(100vh - 112px)' }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default MainLayout;
