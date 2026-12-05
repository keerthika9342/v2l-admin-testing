import api from './axios'

export const authApi = {
  login: (email: string, password: string) =>
    api.get('/auth/csrf/').then(() => api.post('/auth/login/', { email, password })),

  logout: () => api.post('/auth/logout/'),

  getProfile: () => api.get('/auth/profile/'),

  updateProfile: (data: FormData) =>
    api.patch('/auth/profile/', data, { headers: { 'Content-Type': 'multipart/form-data' } }),

  changePassword: (data: { old_password: string; new_password: string; confirm_password: string }) =>
    api.post('/auth/change-password/', data),

  // Admin
  getUsers: (params?: Record<string, string>) =>
    api.get('/auth/users/', { params }),

  getUserDetail: (id: number) => api.get(`/auth/users/${id}/`),

  toggleUserActive: (id: number, data: { is_active: boolean; reason?: string }) =>
    api.post(`/auth/users/${id}/toggle-active/`, data),
}

export const adminManagementApi = {
  createAdmin: (data: object) => api.post('/auth/admins/create/', data),
  ensureReferralCode: () => api.post('/auth/ensure-referral-code/'),
}

export const adminEditApi = {
  editUser: (id: number, data: object | FormData) =>
    api.patch(`/auth/users/${id}/`, data, data instanceof FormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined),
}
