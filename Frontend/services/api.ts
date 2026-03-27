import apiClient from './apiClient';

type Params = Record<string, unknown> | undefined;
type Data = Record<string, unknown>;

export const superAdminAPI = {
  getPlatformTeam: () => apiClient.get('/super-admin/team'),
  createPlatformTeamUser: (data: Data) => apiClient.post('/super-admin/team', data),
  updatePlatformTeamUser: (id: string, data: Data) =>
    apiClient.patch(`/super-admin/team/${id}`, data),
  getOverview: () => apiClient.get('/super-admin/overview'),
  getOnboardingRecommendation: (data: Data) =>
    apiClient.post('/super-admin/onboarding/recommendations', data),
  getOnboardingRequests: (params?: Params) => apiClient.get('/super-admin/onboarding', { params }),
  approveOnboardingRequest: (id: string) => apiClient.post(`/super-admin/onboarding/${id}/approve`),
  rejectOnboardingRequest: (id: string) => apiClient.post(`/super-admin/onboarding/${id}/reject`),
  getTenants: (params?: Params) => apiClient.get('/super-admin/tenants', { params }),
  getTenant: (id: string) => apiClient.get(`/super-admin/tenants/${id}`),
  createTenant: (data: Data) => apiClient.post('/super-admin/tenants', data),
  updateTenant: (id: string, data: Data) => apiClient.put(`/super-admin/tenants/${id}`, data),
  updateTenantStatus: (id: string, data: Data) =>
    apiClient.patch(`/super-admin/tenants/${id}/status`, data),
  updateTenantSubscription: (id: string, data: Data) =>
    apiClient.put(`/super-admin/tenants/${id}/subscription`, data),
  createTenantInvoice: (id: string, data: Data) =>
    apiClient.post(`/super-admin/tenants/${id}/invoices`, data),
  updateTenantInvoice: (id: string, invoiceId: string, data: Data) =>
    apiClient.patch(`/super-admin/tenants/${id}/invoices/${invoiceId}`, data),
  applyTemplate: (id: string, templateKey: string) =>
    apiClient.post(`/super-admin/tenants/${id}/apply-template`, { templateKey }),
  impersonateTenant: (id: string) => apiClient.post(`/super-admin/tenants/${id}/impersonate`),
  deleteTenant: (id: string) => apiClient.delete(`/super-admin/tenants/${id}`),
  getBillingPlans: () => apiClient.get('/super-admin/billing-plans'),
  saveTemplate: (data: Data) => apiClient.post('/super-admin/templates', data),
  getTemplates: (params?: Params) => apiClient.get('/super-admin/templates', { params }),
  createTemplate: (data: Data) => apiClient.post('/super-admin/templates', data),
  updateTemplate: (id: string, data: Data) => apiClient.put(`/super-admin/templates/${id}`, data),
  deleteTemplate: (id: string) => apiClient.delete(`/super-admin/templates/${id}`),
  saveBillingPlan: (data: Data) => apiClient.post('/super-admin/billing-plans', data),
  getAuditLogs: (params?: Params) => apiClient.get('/super-admin/audit-logs', { params }),
};

export const salesAPI = {
  getDashboard: () => apiClient.get('/super-admin/sales/dashboard'),
  getConfig: () => apiClient.get('/super-admin/sales/config'),
  updateConfig: (data: Data) => apiClient.put('/super-admin/sales/config', data),
  getPipeline: (params?: Params) => apiClient.get('/super-admin/sales/pipeline', { params }),
  listLeads: (params?: Params) => apiClient.get('/super-admin/sales/leads', { params }),
  createLead: (data: Data) => apiClient.post('/super-admin/sales/leads', data),
  getLead: (id: string) => apiClient.get(`/super-admin/sales/leads/${id}`),
  updateLead: (id: string, data: Data) => apiClient.patch(`/super-admin/sales/leads/${id}`, data),
  moveStage: (id: string, data: Data) => apiClient.post(`/super-admin/sales/leads/${id}/move`, data),
  addActivity: (id: string, data: Data) =>
    apiClient.post(`/super-admin/sales/leads/${id}/activities`, data),
  createTask: (id: string, data: Data) =>
    apiClient.post(`/super-admin/sales/leads/${id}/tasks`, data),
  completeTask: (id: string, data: Data) =>
    apiClient.post(`/super-admin/sales/tasks/${id}/complete`, data),
  scheduleDemo: (id: string, data: Data) =>
    apiClient.post(`/super-admin/sales/leads/${id}/demos`, data),
  updateDemo: (id: string, data: Data) => apiClient.patch(`/super-admin/sales/demos/${id}`, data),
  createProposal: (id: string, data: Data) =>
    apiClient.post(`/super-admin/sales/leads/${id}/proposals`, data),
  updateProposal: (id: string, data: Data) =>
    apiClient.patch(`/super-admin/sales/proposals/${id}`, data),
  getLookup: (params?: Params) => apiClient.get('/super-admin/sales/lookup', { params }),
  updateLookupRow: (id: string, data: Data) =>
    apiClient.patch(`/super-admin/sales/lookup/${id}`, data),
  bulkUpdateLookup: (data: Data) => apiClient.post('/super-admin/sales/lookup/bulk-update', data),
  getLookupViews: () => apiClient.get('/super-admin/sales/lookup/views'),
  saveLookupView: (data: Data) => apiClient.post('/super-admin/sales/lookup/views', data),
  exportLookup: (params?: Params) =>
    apiClient.get('/super-admin/sales/lookup/export', { params, responseType: 'blob' }),
  listAccounts: (params?: Params) => apiClient.get('/super-admin/sales/accounts', { params }),
  getAccount: (id: string) => apiClient.get(`/super-admin/sales/accounts/${id}`),
  getAccountPrefill: (id: string) => apiClient.get(`/super-admin/sales/accounts/${id}/prefill`),
  linkAccountToTenant: (id: string, data: Data) =>
    apiClient.post(`/super-admin/sales/accounts/${id}/link-tenant`, data),
  runReminderSweep: () => apiClient.post('/super-admin/sales/reminders/run'),
};

export const applicationAPI = {
  list: (params?: Params) => apiClient.get('/applicants', { params }),
  getLookup: (params?: Params) => apiClient.get('/applications/lookup', { params }),
  getApplications: (params?: Params) => apiClient.get('/applicants', { params }),
  getApplication: (id: string) => apiClient.get(`/applicants/${id}`),
  createApplication: (data: Data) => apiClient.post('/applicants', data),
  updateApplication: (id: string, data: Data) => apiClient.put(`/applicants/${id}`, data),
  changeStage: (id: string, status: string, notes?: string) =>
    apiClient.patch(`/applicants/${id}/status`, { status, ...(notes ? { notes } : {}) }),
  updateApplicationStatus: (id: string, status: string, notes?: string) =>
    apiClient.patch(`/applicants/${id}/status`, { status, ...(notes ? { notes } : {}) }),
  deleteApplication: (id: string) => apiClient.delete(`/applicants/${id}`),
};

export const applicationLookupAPI = {
  list: (params?: Params) => apiClient.get('/applications/lookup', { params }),
  updateRow: (id: string, data: Data) => apiClient.patch(`/applications/lookup/${id}`, data),
  bulkUpdate: (data: Data) => apiClient.post('/applications/lookup/bulk-update', data),
  getViews: () => apiClient.get('/applications/lookup/views'),
  saveView: (data: Data) => apiClient.post('/applications/lookup/views', data),
  exportCsv: (params?: Params) =>
    apiClient.get('/applications/lookup/export', { params, responseType: 'blob' }),
};

export const catalogAPI = {
  getCatalog: (params?: Params) => apiClient.get('/catalog', { params }),
  createCatalogItem: (data: Data) => apiClient.post('/catalog', data),
  updateCatalogItem: (id: string, data: Data) => apiClient.put(`/catalog/${id}`, data),
  deleteCatalogItem: (id: string) => apiClient.delete(`/catalog/${id}`),
  getUniversities: (params?: Params) => apiClient.get('/catalog/universities', { params }),
  createUniversity: (data: Data) => apiClient.post('/catalog/universities', data),
  updateUniversity: (id: string, data: Data) =>
    apiClient.put(`/catalog/universities/${id}`, data),
  getCourses: (params?: Params) => apiClient.get('/catalog/courses', { params }),
  createCourse: (data: Data) => apiClient.post('/catalog/courses', data),
  updateCourse: (id: string, data: Data) => apiClient.put(`/catalog/courses/${id}`, data),
  previewImport: (data: Data) => apiClient.post('/catalog/imports/preview', data),
  executeImport: (data: Data) => apiClient.post('/catalog/imports/execute', data),
  getImportLogs: (params?: Params) => apiClient.get('/catalog/imports/logs', { params }),
};

export const leadAPI = {
  getLeads: (params?: Params) => apiClient.get('/leads', { params }),
  getLead: (id: string) => apiClient.get(`/leads/${id}`),
  getLeadById: (id: string) => apiClient.get(`/leads/${id}`),
  createLead: (data: Data) => apiClient.post('/leads', data),
  updateLead: (id: string, data: Data) => apiClient.put(`/leads/${id}`, data),
  deleteLead: (id: string) => apiClient.delete(`/leads/${id}`),
  getPipeline: (params?: Params) => apiClient.get('/leads/pipeline', { params }),
  getLeadFunnel: (params?: Params) => apiClient.get('/leads/pipeline', { params }),
  getWorkflows: () => apiClient.get('/leads/workflows'),
  updateStatus: (id: string, status: string) => apiClient.post(`/leads/${id}/status`, { status }),
  assignCounsellor: (id: string, counsellorId: string, reason?: string) =>
    apiClient.post(`/leads/${id}/assign`, { counsellorId, ...(reason ? { reason } : {}) }),
  getAssignments: (id: string) => apiClient.get(`/leads/${id}/assignments`),
  saveAssignments: (id: string, data: Data) => apiClient.post(`/leads/${id}/assignments`, data),
  scheduleFollowUp: (id: string, data: Data) => apiClient.post(`/leads/${id}/followup`, data),
  getLeadFollowUps: (id: string) => apiClient.get(`/leads/${id}/followups`),
  getFollowUps: (params?: Params) => apiClient.get('/leads/followups', { params }),
  getDueFollowUps: (params?: Params) => apiClient.get('/leads/followups/due', { params }),
  getFollowUpSummary: (params?: Params) => apiClient.get('/leads/followups/summary', { params }),
  completeFollowUp: (leadId: string, followUpId: string, data?: Data) =>
    apiClient.post(`/leads/${leadId}/followups/${followUpId}/complete`, data),
  addNote: (id: string, content: string) => apiClient.post(`/leads/${id}/note`, { content }),
  convertToStudent: (id: string) => apiClient.post(`/leads/${id}/convert`),
  recalculateScore: (id: string) => apiClient.post(`/leads/${id}/score`),
  triggerReminderSweep: () => apiClient.post('/leads/followups/reminders/run'),
};

export const publicAPI = {
  getForm: (slug: string) => apiClient.get(`/public/forms/${slug}`),
  submitForm: (slug: string, data: Data) => apiClient.post(`/public/forms/${slug}/submit`, data),
  getQRCode: (id: string) => apiClient.get(`/public/qr/${id}`),
  getQRCodeLanding: (id: string) => apiClient.get(`/public/qr/${id}`),
};

export const platformAPI = {
  getIntegrations: (params?: Params) => apiClient.get('/platform/integrations', { params }),
  saveIntegration: (data: Data) => apiClient.post('/platform/integrations', data),
  createIntegration: (data: Data) => apiClient.post('/platform/integrations', data),
  updateIntegration: (id: string, data: Data) => apiClient.put(`/platform/integrations/${id}`, data),
  deleteIntegration: (id: string) => apiClient.delete(`/platform/integrations/${id}`),
  getAutomations: (params?: Params) => apiClient.get('/platform/automations', { params }),
  saveAutomation: (data: Data) => apiClient.post('/platform/automations', data),
  getForms: (params?: Params) => apiClient.get('/platform/forms', { params }),
  getPublicForms: (params?: Params) => apiClient.get('/platform/forms', { params }),
  saveForm: (data: Data) => apiClient.post('/platform/forms', data),
  createPublicForm: (data: Data) => apiClient.post('/platform/forms', data),
  updatePublicForm: (id: string, data: Data) =>
    apiClient.post('/platform/forms', { id, ...data }),
  getWebsiteIntegrations: (params?: Params) =>
    apiClient.get('/platform/website-integrations', { params }),
  saveWebsiteIntegration: (data: Data) =>
    apiClient.post('/platform/website-integrations', data),
  getQRCodes: (params?: Params) => apiClient.get('/platform/qr-codes', { params }),
  createQRCode: (data: Data) => apiClient.post('/platform/qr-codes', data),
  getBillingOverview: (params?: Params) => apiClient.get('/platform/billing', { params }),
};

export const intelligenceAPI = {
  getOverview: (params?: Params) => apiClient.get('/intelligence/overview', { params }),
  listDatasets: (params?: Params) => apiClient.get('/intelligence/datasets', { params }),
  uploadDataset: (data: FormData) => apiClient.post('/intelligence/datasets/upload', data),
  getDatasetById: (id: string) => apiClient.get(`/intelligence/datasets/${id}`),
  reanalyzeDataset: (id: string) => apiClient.post(`/intelligence/datasets/${id}/reanalyze`),
  createDatasetReport: (id: string) => apiClient.post(`/intelligence/datasets/${id}/report`),
  listReports: (params?: Params) => apiClient.get('/intelligence/reports', { params }),
  getReportById: (id: string) => apiClient.get(`/intelligence/reports/${id}`),
  updateReportSharing: (id: string, data: Data) =>
    apiClient.post(`/intelligence/reports/${id}/share`, data),
  downloadReportPdf: (id: string) =>
    apiClient.get(`/intelligence/reports/${id}/pdf`, { responseType: 'blob' }),
  getSharedReport: (token: string) => apiClient.get(`/intelligence/share/${token}`),
  getIntelligenceReport: (id: string) => apiClient.get(`/intelligence/reports/${id}`),
  shareIntelligenceReport: (id: string) => apiClient.post(`/intelligence/reports/${id}/share`),
  getSharedIntelligenceReport: (token: string) => apiClient.get(`/intelligence/share/${token}`),
  getIntelligenceWorkspace: () => apiClient.get('/intelligence/workspace'),
  askIntelligence: (data: Data) => apiClient.post('/intelligence/ask', data),
};

export const invoiceAPI = {
  getInvoices: (params?: Params) => apiClient.get('/invoices', { params }),
  getInvoice: (id: string) => apiClient.get(`/invoices/${id}`),
  createInvoice: (data: Data) => apiClient.post('/invoices', data),
  updateInvoice: (id: string, data: Data) => apiClient.put(`/invoices/${id}`, data),
  deleteInvoice: (id: string) => apiClient.delete(`/invoices/${id}`),
  updateStatus: (id: string, status: string, paymentMethod?: string) =>
    apiClient.patch(`/invoices/${id}/status`, {
      status,
      ...(paymentMethod ? { paymentMethod } : {}),
    }),
  sendEmail: (id: string) => apiClient.post(`/invoices/${id}/send-email`),
};

export const studentAPI = {
  getStudents: (params?: Params) => apiClient.get('/students', { params }),
  getAllStudents: (page = 1, limit = 10, search = '') =>
    apiClient.get('/students', {
      params: {
        page,
        limit,
        ...(search ? { search } : {}),
      },
    }),
  getStudent: (id: string) => apiClient.get(`/students/${id}`),
  createStudent: (data: Data) => apiClient.post('/students', data),
  updateStatus: (id: string, status: string) => apiClient.patch(`/students/${id}/status`, { status }),
};

export const branchAPI = {
  getBranches: (params?: Params) => apiClient.get('/branches', { params }),
  updateBranch: (id: string, data: Data) => apiClient.put(`/branches/${id}`, data),
};

export const authAPI = {
  login: (data: Data) => apiClient.post('/auth/login', data, { skipAuthHandling: true }),
  logout: () => apiClient.post('/auth/logout', {}, { skipAuthHandling: true, skipGlobalErrorEvent: true }),
  getMe: () => apiClient.get('/auth/me'),
  getUsers: (params?: Params) => apiClient.get('/auth/users', { params }),
};

export const organizationAPI = {
  getSummary: () => apiClient.get('/organization/summary'),
  updateSlaConfig: (data: Data) => apiClient.put('/organization/sla', data),
  getFollowUpRules: (params?: Params) => apiClient.get('/organization/followup-rules', { params }),
  updateFollowUpRules: (data: Data) => apiClient.put('/organization/followup-rules', data),
  saveCountryWorkflow: (data: Data) => apiClient.post('/organization/workflows', data),
  getSubscriptionSummary: () => apiClient.get('/organization/subscription'),
  updateSubscription: (data: Data) => apiClient.put('/organization/subscription', data),
  getOrganization: (config?: Params) => apiClient.get('/platform/branding', config),
  updateOrganization: (data: Data) => apiClient.put('/platform/branding', data),
};

export const funnelAPI = {
  getBoard: (params?: Params) => apiClient.get('/funnel/board', { params }),
  getAnalytics: (params?: Params) => apiClient.get('/funnel/analytics', { params }),
  getSettings: () => apiClient.get('/funnel/settings'),
  getStages: () => apiClient.get('/funnel/settings/stages'),
  saveStage: (data: Data) => apiClient.post('/funnel/settings/stages', data),
  updateStage: (id: string, data: Data) => apiClient.patch(`/funnel/settings/stages/${id}`, data),
  reorderStages: (stageIds: string[]) => apiClient.post('/funnel/settings/stages/reorder', { stageIds }),
  moveLead: (leadId: string, data: Data) => apiClient.post(`/funnel/leads/${leadId}/move`, data),
};

export const transferAPI = {
  getTransfers: (params?: Params) => apiClient.get('/transfers', { params }),
  createTransfer: (data: Data) => apiClient.post('/transfers', data),
  getTransfer: (id: string) => apiClient.get(`/transfers/${id}`),
  updateTransfer: (id: string, data: Data) => apiClient.put(`/transfers/${id}`, data),
  deleteTransfer: (id: string) => apiClient.delete(`/transfers/${id}`),
  approveTransfer: (id: string, data?: Data) => apiClient.post(`/transfers/${id}/approve`, data),
  rejectTransfer: (id: string, data?: Data) => apiClient.post(`/transfers/${id}/reject`, data),
  cancelTransfer: (id: string, data?: Data) => apiClient.post(`/transfers/${id}/cancel`, data),
};

export const visaAPI = {
  getVisaApplications: (params?: Params) => apiClient.get('/visa-applications', { params }),
};

export const chatAPI = {
  getUsers: () => apiClient.get('/chat/users'),
  getConversations: () => apiClient.get('/chat/conversations'),
  getConversationMessages: (conversationId: string) => apiClient.get(`/chat/conversations/${conversationId}/messages`),
  markConversationSeen: (conversationId: string) => apiClient.post(`/chat/conversations/${conversationId}/seen`),
  startConversation: (participantId: string) => apiClient.post('/chat/conversations', { participantId }),
  sendMessage: (data: Data) => apiClient.post('/chat/messages', data),
};

export const dashboardAPI = {
  getDashboardStats: (params?: Params) => apiClient.get('/dashboard/stats', { params }),
};

export const reportAPI = {
  getSummary: (params?: Params) => apiClient.get('/reports/summary', { params }),
  getReports: (params?: Params) => apiClient.get('/reports/summary', { params }),
};

export const commissionAPI = {
  getCommissions: (params?: Params) => apiClient.get('/commissions', { params }),
  createCommission: (data: Data) => apiClient.post('/commissions', data),
  updateCommission: (id: string, data: Data) => apiClient.patch(`/commissions/${id}/status`, data),
};

export const agentAPI = {
  getAgents: (params?: Params) => apiClient.get('/agents', { params }),
};

export const notificationAPI = {
  getNotifications: (params?: Params) => apiClient.get('/notifications', { params }),
  markRead: (id: string) => apiClient.post(`/notifications/${id}/read`),
  markAllRead: () => apiClient.post('/notifications/read-all'),
};
