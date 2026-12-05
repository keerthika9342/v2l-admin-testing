import api from './axios'

export const esevaiApi = {
  // Categories
  getCategories: (params?: object) => api.get('/esevai/categories/', { params }),
  createCategory: (data: object) => api.post('/esevai/categories/', data),
  updateCategory: (id: number, data: object) => api.patch(`/esevai/categories/${id}/`, data),
  deleteCategory: (id: number) => api.delete(`/esevai/categories/${id}/`),

  // Services
  getServices: (params?: object) => api.get('/esevai/services/', { params }),
  getService: (id: number) => api.get(`/esevai/services/${id}/`),
  createService: (data: FormData) =>
    api.post('/esevai/services/', data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  updateService: (id: number, data: FormData) =>
    api.patch(`/esevai/services/${id}/`, data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  deleteService: (id: number) => api.delete(`/esevai/services/${id}/`),

  // Application guide steps
  getSteps: (serviceId: number) => api.get(`/esevai/services/${serviceId}/steps/`),
  addStep: (serviceId: number, data: FormData) =>
    api.post(`/esevai/services/${serviceId}/steps/`, data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  updateStep: (id: number, data: FormData) =>
    api.patch(`/esevai/steps/${id}/`, data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  deleteStep: (id: number) => api.delete(`/esevai/steps/${id}/`),

  // Required documents
  getDocuments: (serviceId: number) => api.get(`/esevai/services/${serviceId}/documents/`),
  addDocument: (serviceId: number, data: object) => api.post(`/esevai/services/${serviceId}/documents/`, data),
  updateDocument: (docId: number, data: object) => api.patch(`/esevai/documents/${docId}/`, data),
  deleteDocument: (docId: number) => api.delete(`/esevai/documents/${docId}/`),

  // Applications
  getApplications: (params?: object) => api.get('/esevai/applications/', { params }),
  getApplication: (id: number) => api.get(`/esevai/applications/${id}/`),
  updateApplication: (id: number, data: object) => api.patch(`/esevai/applications/${id}/update/`, data),
  getTimeline: (id: number) => api.get(`/esevai/applications/${id}/timeline/`),
  assign: (id: number, member_id: number) => api.post(`/esevai/applications/${id}/assign/`, { member_id }),
  updateStatus: (id: number, data: { status: string; remarks?: string }) =>
    api.post(`/esevai/applications/${id}/status/`, data),
  requestDocuments: (id: number, note: string) =>
    api.post(`/esevai/applications/${id}/request-documents/`, { note }),
  reject: (id: number, rejection_reason: string) =>
    api.post(`/esevai/applications/${id}/reject/`, { rejection_reason }),
  approve: (id: number) => api.post(`/esevai/applications/${id}/approve/`),
  complete: (id: number, data: FormData) =>
    api.post(`/esevai/applications/${id}/complete/`, data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  verifyDocument: (appId: number, docId: number, data: object) =>
    api.post(`/esevai/applications/${appId}/documents/${docId}/verify/`, data),
  verifyPayment: (appId: number, data: object) =>
    api.post(`/esevai/applications/${appId}/payment/verify/`, data),
  download: (id: number) => api.get(`/esevai/applications/${id}/download/`, { responseType: 'blob' }),
  downloadFile: (
    kind: 'document' | 'payment' | 'signature' | 'final_document',
    id: number,
    opts: { downloadFormat: 'original' | 'pdf' | 'png' | 'jpg'; quality?: number; width?: number; height?: number },
  ) =>
    api.get(`/esevai/files/${kind}/${id}/`, {
      params: { download_format: opts.downloadFormat, quality: opts.quality, width: opts.width, height: opts.height },
      responseType: 'blob',
    }),
  previewFileSize: (
    kind: 'document' | 'payment' | 'signature' | 'final_document',
    id: number,
    opts: { downloadFormat: 'original' | 'pdf' | 'png' | 'jpg'; quality?: number; width?: number; height?: number },
  ) =>
    api.get<{ estimated_size_bytes: number | null }>(`/esevai/files/${kind}/${id}/`, {
      params: { download_format: opts.downloadFormat, quality: opts.quality, width: opts.width, height: opts.height, preview: 1 },
    }),

  // Dashboard
  getStats: () => api.get('/esevai/stats/'),
}
