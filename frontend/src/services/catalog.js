import { api } from './api.js';

export function coverImageUrl(value, updatedAt) {
  if (!value) return '';
  if (/^(?:https?:|blob:|data:)/i.test(value)) return value;
  const path = value.startsWith('/') ? value : `/${value}`;
  const base = api.defaults.baseURL || '';
  const origin = /^https?:\/\//i.test(base) ? new URL(base).origin : '';
  const version = updatedAt && path.startsWith('/api/') ? `?v=${encodeURIComponent(updatedAt)}` : '';
  return `${origin}${path}${version}`;
}

export async function downloadBookPdf(book) {
  const file = await bookService.downloadPdf(book._id);
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = book.title.replace(/[\\/:*?"<>|]/g, '_') + '.pdf';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const bookService = {
  async list(params = {}, options = {}) {
    const { data } = await api.get('/books', { params, signal: options.signal });
    return data;
  },
  async get(id, options = {}) {
    const { data } = await api.get(`/books/${id}`, { signal: options.signal });
    return data.book;
  },
  async create(payload) {
    const { data } = await api.post('/books', payload);
    return data.book;
  },
  async update(id, payload) {
    const { data } = await api.put(`/books/${id}`, payload);
    return data.book;
  },
  async remove(id) {
    const { data } = await api.delete(`/books/${id}`);
    return data;
  },
  async uploadPdf(id, file, downloadAllowed, onUploadProgress) {
    const form = new FormData();
    form.append('pdf', file);
    form.append('downloadAllowed', String(downloadAllowed));
    const { data } = await api.post(`/books/${id}/pdf`, form, { onUploadProgress, timeout: 0 });
    return data.pdfFile;
  },
  async deletePdf(id) {
    const { data } = await api.delete(`/books/${id}/pdf`);
    return data;
  },
  async updatePdfPermissions(id, downloadAllowed) {
    const { data } = await api.put(`/books/${id}/pdf`, { downloadAllowed });
    return data.pdfFile;
  },
  pdfUrl(id, download = false) {
    const base = api.defaults.baseURL.replace(/\/$/, '');
    return `${base}/books/${id}/pdf${download ? '?download=true' : ''}`;
  },
  async downloadPdf(id) {
    const { data } = await api.get(`/books/${id}/pdf?download=true`, { responseType: 'blob' });
    return data;
  },
};

export const categoryService = {
  async list(options = {}) {
    const { data } = await api.get('/categories', { signal: options.signal });
    return data.categories;
  },
  async get(id, options = {}) {
    const { data } = await api.get(`/categories/${id}`, { signal: options.signal });
    return data.category;
  },
  async create(payload) {
    const { data } = await api.post('/categories', payload);
    return data.category;
  },
  async update(id, payload) {
    const { data } = await api.put(`/categories/${id}`, payload);
    return data.category;
  },
  async remove(id) {
    const { data } = await api.delete(`/categories/${id}`);
    return data;
  },
};


