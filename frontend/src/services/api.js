import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL?.trim() || '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) config.headers.delete('Content-Type');
  const token = localStorage.getItem('ebook-token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const token = localStorage.getItem('ebook-token');
    if (error.response?.status === 401 && token && error.config?.headers?.get?.('Authorization') === `Bearer ${token}` && error.config.url !== '/auth/login') {
      localStorage.removeItem('ebook-token');
      window.dispatchEvent(new Event('ebook:session-expired'));
    }
    return Promise.reject(error);
  },
);

export function apiMessage(error, fallback = 'Something went wrong. Please try again.') {
  return error.response?.data?.message || error.message || fallback;
}
