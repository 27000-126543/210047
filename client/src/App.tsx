import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import Dashboard from './pages/Dashboard';
import BudgetSubmit from './pages/BudgetSubmit';
import BudgetApproval from './pages/BudgetApproval';
import BudgetAllocation from './pages/BudgetAllocation';
import ExpenseClaim from './pages/ExpenseClaim';
import ExpenseApproval from './pages/ExpenseApproval';
import BudgetAdjustment from './pages/BudgetAdjustment';
import ExecutionReport from './pages/ExecutionReport';
import ExecutionQuery from './pages/ExecutionQuery';
import AuditLog from './pages/AuditLog';
import Alerts from './pages/Alerts';
import Notifications from './pages/Notifications';

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="budget/submit" element={<BudgetSubmit />} />
          <Route path="budget/approval" element={<BudgetApproval />} />
          <Route path="budget/allocation" element={<BudgetAllocation />} />
          <Route path="expense/claim" element={<ExpenseClaim />} />
          <Route path="expense/approval" element={<ExpenseApproval />} />
          <Route path="budget/adjustment" element={<BudgetAdjustment />} />
          <Route path="report/execution" element={<ExecutionReport />} />
          <Route path="query/execution" element={<ExecutionQuery />} />
          <Route path="audit-log" element={<AuditLog />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="notifications" element={<Notifications />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
