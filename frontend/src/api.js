const TOKEN_KEY = 'carma_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

async function request(path, { method = 'GET', body, form, formData, auth = true, blob = false } = {}) {
  const headers = {}
  const opts = { method, headers }

  if (formData) {
    // Let the browser set multipart Content-Type (with boundary) itself.
    opts.body = formData
  } else if (form) {
    opts.body = new URLSearchParams(form)
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
  } else if (body !== undefined) {
    opts.body = JSON.stringify(body)
    headers['Content-Type'] = 'application/json'
  }

  if (auth) {
    const token = getToken()
    if (token) headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`/api${path}`, opts)
  if (res.status === 204) return null

  if (!res.ok) {
    const data = await res.json().catch(() => null)
    const detail = data?.detail
    const msg = Array.isArray(detail)
      ? detail.map((d) => d.msg).join(', ')
      : detail || `שגיאה ${res.status}`
    const err = new Error(msg)
    err.status = res.status
    throw err
  }

  return blob ? res.blob() : res.json().catch(() => null)
}

export const api = {
  register: (email, full_name, password) =>
    request('/auth/register', { method: 'POST', auth: false, body: { email, full_name, password } }),
  login: (email, password) =>
    request('/auth/login', { method: 'POST', auth: false, form: { username: email, password } }),
  me: () => request('/auth/me'),

  searchVehicle: (plate) => request(`/vehicles/${encodeURIComponent(plate)}`, { auth: false }),

  getReport: (id) => request(`/reports/${id}`),
  myReports: () => request('/reports/mine'),
  updateReport: (id, data) => request(`/reports/${id}`, { method: 'PUT', body: data }),
  getScore: (id) => request(`/reports/${id}/score`, { auth: false }),
  uploadReport: (formData) => request('/reports', { method: 'POST', formData }),
  getReportFile: (id) => request(`/reports/${id}/file`, { blob: true }),
  deleteReport: (id) => request(`/reports/${id}`, { method: 'DELETE' }),

  reportRepairs: (id) => request(`/reports/${id}/repairs`),
  submitRepair: (formData) => request('/repairs', { method: 'POST', formData }),
  getRepairFile: (id) => request(`/repairs/${id}/file`, { blob: true }),

  purchase: (reportId) => request(`/purchases?report_id=${reportId}`, { method: 'POST' }),
  purchaseHistory: () => request('/purchases/history'),

  adminReports: () => request('/admin/reports'),
  adminUpdateReport: (id, status) => request(`/admin/reports/${id}`, { method: 'PUT', body: { status } }),
  adminUsers: () => request('/admin/users'),
  adminRepairs: (status) => request(status ? `/admin/repairs?status=${status}` : '/admin/repairs'),
  adminReviewRepair: (id, status) => request(`/admin/repairs/${id}`, { method: 'PUT', body: { status } }),
}
