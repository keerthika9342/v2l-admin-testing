import api from './axios'

export const notificationsApi = {
  list: (unread?: boolean) =>
    api.get('/notifications/', { params: unread ? { unread: true } : {} }),
  unreadCount: () => api.get('/notifications/unread-count/'),
  markRead: (id: number) => api.post(`/notifications/${id}/read/`),
  markAllRead: () => api.post('/notifications/mark-all-read/'),
}
