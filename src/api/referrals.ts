import api from './axios'

export const referralsApi = {
  getRequests: (params?: object) => api.get('/referrals/requests/', { params }),
  approveRequest: (id: number, intended_role: string) =>
    api.post(`/referrals/requests/${id}/approve/`, { intended_role }),
  rejectRequest: (id: number, rejection_reason: string) =>
    api.post(`/referrals/requests/${id}/reject/`, { rejection_reason }),
  getMyLink: () => api.get('/referrals/my-link/'),
  getTree: (userId?: number) =>
    userId ? api.get(`/referrals/tree/${userId}/`) : api.get('/referrals/tree/'),
  getNavbarPermissions: (role?: string) =>
    api.get('/referrals/navbar-permissions/', { params: role ? { role } : {} }),
  updateNavbarPermission: (id: number, data: object) =>
    api.patch(`/referrals/navbar-permissions/${id}/`, data),
  createNavbarPermission: (data: object) =>
    api.post('/referrals/navbar-permissions/', data),
}
