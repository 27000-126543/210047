import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

export const departmentApi = {
  getAll: () => api.get('/departments').then(r => r.data),
};

export const subjectApi = {
  getAll: () => api.get('/subjects').then(r => r.data),
  getBenchmarks: () => api.get('/industry-benchmarks').then(r => r.data),
};

export const budgetApplicationApi = {
  getAll: (params?: any) => api.get('/budget-applications', { params }).then(r => r.data),
  getById: (id: number) => api.get(`/budget-applications/${id}`).then(r => r.data),
  submit: (data: any) => api.post('/budget-applications', data).then(r => r.data),
  addDeviationNotes: (id: number, notes: string) => api.put(`/budget-applications/${id}/deviation-notes`, { notes }).then(r => r.data),
  approve: (id: number, approver: string, comment?: string) => api.put(`/budget-applications/${id}/approve`, { approver, comment }).then(r => r.data),
  reject: (id: number, approver: string, comment: string) => api.put(`/budget-applications/${id}/reject`, { approver, comment }).then(r => r.data),
};

export const budgetAllocationApi = {
  getAll: (params?: any) => api.get('/budget-allocations', { params }).then(r => r.data),
  getSummary: (params?: any) => api.get('/budget-summary', { params }).then(r => r.data),
};

export const expenseClaimApi = {
  getAll: (params?: any) => api.get('/expense-claims', { params }).then(r => r.data),
  submit: (data: any) => api.post('/expense-claims', data).then(r => r.data),
  approve: (id: number, approver: string, comment?: string) => api.put(`/expense-claims/${id}/approve`, { approver, comment }).then(r => r.data),
  reject: (id: number, approver: string, comment: string) => api.put(`/expense-claims/${id}/reject`, { approver, comment }).then(r => r.data),
};

export const budgetAdjustmentApi = {
  getAll: (params?: any) => api.get('/budget-adjustments', { params }).then(r => r.data),
  submit: (data: any) => api.post('/budget-adjustments', data).then(r => r.data),
  approve: (id: number, approver: string, comment?: string) => api.put(`/budget-adjustments/${id}/approve`, { approver, comment }).then(r => r.data),
  reject: (id: number, approver: string, comment: string) => api.put(`/budget-adjustments/${id}/reject`, { approver, comment }).then(r => r.data),
};

export const executionReportApi = {
  getAll: (params?: any) => api.get('/execution-reports', { params }).then(r => r.data),
  generate: (year?: number, month?: number) => api.post('/execution-reports/generate', { year, month }).then(r => r.data),
  getTrend: (params?: any) => api.get('/execution-reports/trend', { params }).then(r => r.data),
};

export const alertApi = {
  getAll: (params?: any) => api.get('/alerts', { params }).then(r => r.data),
  resolve: (id: number) => api.put(`/alerts/${id}/resolve`).then(r => r.data),
};

export const notificationApi = {
  getAll: (params?: any) => api.get('/notifications', { params }).then(r => r.data),
  markRead: (id: number) => api.put(`/notifications/${id}/read`).then(r => r.data),
};

export const auditLogApi = {
  getAll: (params?: any) => api.get('/audit-logs', { params }).then(r => r.data),
};

export const queryApi = {
  getExecutionDetails: (params?: any) => api.get('/query/execution-details', { params }).then(r => r.data),
};

export const exportApi = {
  exportExcel: (type: string, params?: any) => {
    const query = new URLSearchParams({ type, ...params }).toString();
    window.open(`/api/export/excel?${query}`, '_blank');
  },
  exportPdf: (params?: any) => {
    const query = new URLSearchParams(params).toString();
    window.open(`/api/export/pdf?${query}`, '_blank');
  },
};

export const systemApi = {
  seedDemo: () => api.post('/seed-demo').then(r => r.data),
  resetData: () => api.post('/reset-data').then(r => r.data),
};
