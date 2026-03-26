import apiClient from './apiClient';

export const superAdminAPI = {
  getOnboardingRequests: (params) => apiClient.get('/superadmin/onboarding', { params }),
  approveOnboardingRequest: (id) => apiClient.post(`/superadmin/onboarding/${id}/approve`),
  rejectOnboardingRequest: (id) => apiClient.post(`/superadmin/onboarding/${id}/reject`),
  getTenants: (params) => apiClient.get('/superadmin/tenants', { params }),
  getTenant: (id) => apiClient.get(`/superadmin/tenants/${id}`),
  createTenant: (data) => apiClient.post('/superadmin/tenants', data),
  updateTenant: (id, data) => apiClient.put(`/superadmin/tenants/${id}`, data),
  deleteTenant: (id) => apiClient.delete(`/superadmin/tenants/${id}`),
  getTemplates: (params) => apiClient.get('/superadmin/templates', { params }),
  createTemplate: (data) => apiClient.post('/superadmin/templates', data),
  updateTemplate: (id, data) => apiClient.put(`/superadmin/templates/${id}`, data),
  deleteTemplate: (id) => apiClient.delete(`/superadmin/templates/${id}`),
};

export const applicationAPI = {
  getApplications: (params) => apiClient.get('/applications', { params }),
  getApplication: (id) => apiClient.get(`/applications/${id}`),
  createApplication: (data) => apiClient.post('/applications', data),
  updateApplication: (id, data) => apiClient.put(`/applications/${id}`, data),
  deleteApplication: (id) => apiClient.delete(`/applications/${id}`),
};

export const catalogAPI = {
  getCatalog: (params) => apiClient.get('/catalog', { params }),
  createCatalogItem: (data) => apiClient.post('/catalog', data),
  updateCatalogItem: (id, data) => apiClient.put(`/catalog/${id}`, data),
  deleteCatalogItem: (id) => apiClient.delete(`/catalog/${id}`),
};

export const leadAPI = {
  getLeads: (params) => apiClient.get('/leads', { params }),
  getLead: (id) => apiClient.get(`/leads/${id}`),
  createLead: (data) => apiClient.post('/leads', data),
  updateLead: (id, data) => apiClient.put(`/leads/${id}`, data),
  deleteLead: (id) => apiClient.delete(`/leads/${id}`),
  getLeadFunnel: () => apiClient.get('/leads/funnel'),
};

export const publicAPI = {
  getForm: (slug) => apiClient.get(`/public/forms/${slug}`),
  submitForm: (slug, data) => apiClient.post(`/public/forms/${slug}`, data),
  getQRCode: (id) => apiClient.get(`/public/qr/${id}`),
};

export const platformAPI = {
  getIntegrations: (params) => apiClient.get('/platform/integrations', { params }),
  createIntegration: (data) => apiClient.post('/platform/integrations', data),
  updateIntegration: (id, data) => apiClient.put(`/platform/integrations/${id}`, data),
  deleteIntegration: (id) => apiClient.delete(`/platform/integrations/${id}`),
  getPublicForms: (params) => apiClient.get('/platform/public-forms', { params }),
  createPublicForm: (data) => apiClient.post('/platform/public-forms', data),
  updatePublicForm: (id, data) => apiClient.put(`/platform/public-forms/${id}`, data),
  deletePublicForm: (id) => apiClient.delete(`/platform/public-forms/${id}`),
};

export const intelligenceAPI = {
  getIntelligenceReport: (id) => apiClient.get(`/intelligence/reports/${id}`),
  shareIntelligenceReport: (id) => apiClient.post(`/intelligence/reports/${id}/share`),
  getSharedIntelligenceReport: (token) => apiClient.get(`/intelligence/share/${token}`),
  getIntelligenceWorkspace: () => apiClient.get('/intelligence/workspace'),
  askIntelligence: (data) => apiClient.post('/intelligence/ask', data),
};

export const invoiceAPI = {
  getInvoices: (params) => apiClient.get('/invoices', { params }),
  getInvoice: (id) => apiClient.get(`/invoices/${id}`),
  createInvoice: (data) => apiClient.post('/invoices', data),
  updateInvoice: (id, data) => apiClient.put(`/invoices/${id}`, data),
  deleteInvoice: (id) => apiClient.delete(`/invoices/${id}`),
};

export const studentAPI = {
  getStudents: (params) => apiClient.get('/students', { params }),
};

export const branchAPI = {
  getBranches: (params) => apiClient.get('/branches', { params }),
  updateBranch: (id, data) => apiClient.put(`/branches/${id}`, data),
};

export const authAPI = {
  getUsers: (params) => apiClient.get('/users', { params }),
};

export const organizationAPI = {
  getOrganization: (config) => apiClient.get('/organization', config),
  updateOrganization: (data) => apiClient.put('/organization', data),
};

export const transferAPI = {
  getTransfers: (params) => apiClient.get('/transfers', { params }),
  createTransfer: (data) => apiClient.post('/transfers', data),
  getTransfer: (id) => apiClient.get(`/transfers/${id}`),
  updateTransfer: (id, data) => apiClient.put(`/transfers/${id}`, data),
  deleteTransfer: (id) => apiClient.delete(`/transfers/${id}`),
};

export const visaAPI = {
    getVisaApplications: (params) => apiClient.get('/visa', { params }),
};

export const chatAPI = {
    getUsers: () => apiClient.get('/chat/users'),
    getConversations: () => apiClient.get('/chat/conversations'),
    getConversationMessages: (conversationId) => apiClient.get(`/chat/conversations/${conversationId}/messages`),
    markConversationSeen: (conversationId) => apiClient.post(`/chat/conversations/${conversationId}/seen`),
    startConversation: (participantId) => apiClient.post('/chat/conversations', { participantId }),
    sendMessage: (data) => apiClient.post('/chat/messages', data),
};

export const reportAPI = {
    getReports: (params) => apiClient.get('/reports', { params }),
};

export const commissionAPI = {
    getCommissions: (params) => apiClient.get('/commissions', { params }),
    createCommission: (data) => apiClient.post('/commissions', data),
    updateCommission: (id, data) => apiClient.patch(`/commissions/${id}/status`, data),
};

export const agentAPI = {
    getAgents: (params) => apiClient.get('/agents', { params }),
};

export const notificationAPI = {
  markRead: (id) => apiClient.post(`/notifications/${id}/read`),
  markAllRead: () => apiClient.post('/notifications/read-all'),
};

