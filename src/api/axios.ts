import axios from 'axios'

const BASE_URL = '/api'

function csrfToken() {
  const item = document.cookie.split('; ').find(cookie => cookie.startsWith('csrftoken='))
  return item ? decodeURIComponent(item.slice('csrftoken='.length)) : null
}

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  localStorage.removeItem('access_token')
  localStorage.removeItem('refresh_token')
  const method = (config.method || 'get').toLowerCase()
  if (!['get', 'head', 'options', 'trace'].includes(method)) {
    const token = csrfToken()
    if (token) config.headers['X-CSRFToken'] = token
  }
  return config
})

let refreshPromise: Promise<void> | null = null

async function refreshAccessToken(): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const token = csrfToken()
      await axios.post(`${BASE_URL}/auth/token/refresh/`, {}, {
        withCredentials: true,
        headers: token ? { 'X-CSRFToken': token } : {},
      })
    })().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

api.interceptors.response.use(
  response => response,
  async (error) => {
    const original = error.config
    if (error.response?.status === 401 && original && !original._retry) {
      original._retry = true
      try {
        await refreshAccessToken()
        return api(original)
      } catch {
        localStorage.removeItem('v2l-auth')
        window.location.href = '/login'
        return Promise.reject(error)
      }
    }
    return Promise.reject(error)
  }
)

export default api
