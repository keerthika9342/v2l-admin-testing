import api from './axios'

export const ticketsApi = {
  list: (params?: object) => api.get('/tickets/', { params }),
  detail: (id: number) => api.get(`/tickets/${id}/`),
  create: (data: FormData) =>
    api.post('/tickets/create/', data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  publish: (id: number) => api.post(`/tickets/${id}/publish/`),
  reject: (id: number, rejection_reason: string) =>
    api.post(`/tickets/${id}/reject/`, { rejection_reason }),
  getMemberRequests: (ticketId: number) =>
    api.get(`/tickets/${ticketId}/member-requests/`),
  selectMember: (ticketId: number, member_request_id: number) =>
    api.post(`/tickets/${ticketId}/select-member/`, { member_request_id }),
  approveResolution: (id: number, data: object) =>
    api.post(`/tickets/${id}/approve-resolution/`, data),
  respondExtension: (extId: number, data: object) =>
    api.post(`/tickets/extension/${extId}/respond/`, data),
  respondWithdrawal: (wId: number, data: object) =>
    api.post(`/tickets/withdrawal/${wId}/respond/`, data),
}
