import api from './axios'

export const servicesApi = {
  getDepartments: () => api.get('/services/departments/'),
  createDepartment: (data: object) => api.post('/services/departments/', data),
  updateDepartment: (id: number, data: object) => api.patch(`/services/departments/${id}/`, data),
  deleteDepartment: (id: number) => api.delete(`/services/departments/${id}/`),

  getServices: (deptId?: number) =>
    api.get('/services/services/', { params: deptId ? { department: deptId } : {} }),
  createService: (data: object) => api.post('/services/services/', data),
  updateService: (id: number, data: object) => api.patch(`/services/services/${id}/`, data),
  deleteService: (id: number) => api.delete(`/services/services/${id}/`),
}
