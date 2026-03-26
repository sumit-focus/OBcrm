import apiClient from './apiClient';

type Params = Record<string, unknown> | undefined;
type Data = Record<string, unknown>;

export const superAdminAPI = {
  getOnboardingRequests: (params?: Params) => apiClient.get('/superadmin/onboarding', { params }),
  approveOnboardingRequest: (id: string) => apiClient.post(`/superadmin/onboarding/${id}/approve`),
  rejectOnboardingRequest: (id: string) => apiClient.post(`/superadmin/onboarding/${id}/reject`),
  getTenants: (params?: Params) => apiClient.get('/superadmin/tenants', { params }),
  getTenant: (id: string) => apiClient.get(`/superadmin/tenants/${id}`),
  createTenant: (data: Data) => apiClient.post('/superadmin/tenants', data),
  updateTenant: (id: string, data: Data) => apiClient.put(`/superadmin/tenants/${id}`, data),
  deleteTenant: (id: string) => apiClient.delete(`/superadmin/tenants/${id}`),
  getTemplates: (params?: Params) => apiClient.get('/superadmin/templates', { params }),
  createTemplate: (data: Data) => apiClient.post('/superadmin/templates', data),
  updateTemplate: (id: string, data: Data) => apiClient.put(`/superadmin/templates/${id}`, data),
  deleteTemplate: (id: string) => apiClient.delete(`/superadmin/templates/${id}`),
};

export const applicationAPI = {
  getApplications: (params?: Params) => apiClient.get('/applications', { params }),
  getApplication: (id: string) => apiClient.get(`/applications/${id}`),
  createApplication: (data: Data) => apiClient.post('/applications', data),
  updateApplication: (id: string, data: Data) => apiClient.put(`/applications/${id}`, data),
  deleteApplication: (id: string) => apiClient.delete(`/applications/${id}`),
};

export const catalogAPI = {
  getCatalog: (params?: Params) => apiClient.get('/catalog', { params }),
  createCatalogItem: (data: Data) => apiClient.post('/catalog', data),
  updateCatalogItem: (id: string, data: Data) => apiClient.put(`/catalog/${id}`, data),
  deleteCatalogItem: (id: string) => apiClient.delete(`/catalog/${id}`),
};

export const leadAPI = {
  getLeads: (params?: Params) => apiClient.get('/leads', { params }),
  getLead: (id: string) => apiClient.get(`/leads/${id}`),
  createLead: (data: Data) => apiClient.post('/leads', data),
  updateLead: (id: string, data: Data) => apiClient.put(`/leads/${id}`, data),
  deleteLead: (id: string) => apiClient.delete(`/leads/${id}`),
  getLeadFunnel: () => apiClient.get('/leads/funnel'),
};

export const publicAPI = {
  getForm: (slug: string) => apiClient.get(`/public/forms/${slug}`),
  submitForm: (slug: string, data: Data) => apiClient.post(`/public/forms/${slug}`, data),
  getQRCode: (id: string) => apiClient.get(`/public/qr/${id}`),
};

export const platformAPI = {
  getIntegrations: (params?: Params) => apiClient.get('/platform/integrations', { params }),
  createIntegration: (data: Data) => apiClient.post('/platform/integrations', data),
  updateIntegration: (id: string, data: Data) => apiClient.put(`/platform/integrations/${id}`, data),
  deleteIntegration: (id: string) => apiClient.delete(`/platform/integrations/${id}`),
  getPublicForms: (params?: Params) => apiClient.get('/platform/public-forms', { params }),
  createPublicForm: (data: Data) => apiClient.post('/platform/public-forms', data),
  updatePublicForm: (id: string, data: Data) => apiClient.put(`/platform/public-forms/${id}`, data),
  deletePublicForm: (id: string) => apiClient.delete(`/platform/public-forms/${id}`),
};

export const intelligenceAPI = {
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
};

export const studentAPI = {
  getStudents: (params?: Params) => apiClient.get('/students', { params }),
};

export const branchAPI = {
  getBranches: (params?: Params) => apiClient.get('/branches', { params }),
  updateBranch: (id: string, data: Data) => apiClient.put(`/branches/${id}`, data),
};

export const authAPI = {
  getUsers: (params?: Params) => apiClient.get('/users', { params }),
};

export const organizationAPI = {
  getOrganization: (config?: Params) => apiClient.get('/organization', config),
  updateOrganization: (data: Data) => apiClient.put('/organization', data),
};

export const transferAPI = {
  getTransfers: (params?: Params) => apiClient.get('/transfers', { params }),
  createTransfer: (data: Data) => apiClient.post('/transfers', data),
  getTransfer: (id: string) => apiClient.get(`/transfers/${id}`),
  updateTransfer: (id: string, data: Data) => apiClient.put(`/transfers/${id}`, data),
  deleteTransfer: (id: string) => apiClient.delete(`/transfers/${id}`),
};

export const visaAPI = {
  getVisaApplications: (params?: Params) => apiClient.get('/visa', { params }),
};

export const chatAPI = {
  getUsers: () => apiClient.get('/chat/users'),
  getConversations: () => apiClient.get('/chat/conversations'),
  getConversationMessages: (conversationId: string) => apiClient.get(`/chat/conversations/${conversationId}/messages`),
  markConversationSeen: (conversationId: string) => apiClient.post(`/chat/conversations/${conversationId}/seen`),
  startConversation: (participantId: string) => apiClient.post('/chat/conversations', { participantId }),
  sendMessage: (data: Data) => apiClient.post('/chat/messages', data),
};

export const reportAPI = {
  getReports: (params?: Params) => apiClient.get('/reports', { params }),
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
  markRead: (id: string) => apiClient.post(`/notifications/${id}/read`),
  markAllRead: () => apiClient.post('/notifications/read-all'),
};
