import { api } from './api.js';

export const adminService = {
  async getOverview() { const { data } = await api.get('/admin/overview'); return data; },
  async getAnalytics(params = {}) { const { data } = await api.get('/admin/analytics', { params }); return data.analytics; },
  async listActivities(limit = 20) { const { data } = await api.get('/admin/activities', { params: { limit } }); return data.activities; },
  async listBooks(params = {}, options = {}) { const { data } = await api.get('/admin/books', { params, signal: options.signal }); return data; },
  async getBook(id, options = {}) { const { data } = await api.get(`/admin/books/${id}`, { signal: options.signal }); return data.book; },
  async getBookCover(id, options = {}) { const { data } = await api.get(`/admin/books/${id}/cover`, { responseType: 'blob', signal: options.signal }); return data; },
  async uploadBookCover(id, file, onUploadProgress) { const form = new FormData(); form.append('cover', file); const { data } = await api.post(`/admin/books/${id}/cover`, form, { onUploadProgress, timeout: 0 }); return data.coverImage; },
  async deleteBookCover(id) { const { data } = await api.delete(`/admin/books/${id}/cover`); return data; },
  async listUsers(params = {}, options = {}) { const { data } = await api.get('/admin/users', { params, signal: options.signal }); return data; },
  async getUser(id) { const { data } = await api.get(`/admin/users/${id}`); return data; },
  async setUserActive(id, isActive) { const { data } = await api.patch(`/admin/users/${id}/status`, { isActive }); return data.user; },
  async listCategories(options = {}) { const { data } = await api.get('/admin/categories', { signal: options.signal }); return data.categories; },
};
