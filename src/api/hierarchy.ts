import api from './axios'

export const hierarchyApi = {
  // Leader levels
  getLevels: () => api.get('/hierarchy/levels/'),
  createLevel: (data: object) => api.post('/hierarchy/levels/', data),
  updateLevel: (id: number, data: object) => api.patch(`/hierarchy/levels/${id}/`, data),
  deleteLevel: (id: number) => api.delete(`/hierarchy/levels/${id}/`),
  updatePermissions: (levelId: number, permissions: object[]) =>
    api.post(`/hierarchy/levels/${levelId}/permissions/`, { permissions }),
  getApprovalChain: () => api.get('/hierarchy/approval-chain/'),

  // Leader profiles
  getLeaders: (levelId?: number) =>
    api.get('/hierarchy/leaders/', { params: levelId ? { level: levelId } : {} }),

  // Promotions
  getPromotions: () => api.get('/hierarchy/promotion/requests/'),
  approvePromotion: (id: number) => api.post(`/hierarchy/promotion/${id}/approve/`),
  rejectPromotion: (id: number, reason: string) =>
    api.post(`/hierarchy/promotion/${id}/reject/`, { rejection_reason: reason }),
}