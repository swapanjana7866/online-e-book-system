import { api } from './api.js';

export const userLibraryService = {
  async listFavourites() {
    const { data } = await api.get('/favourites');
    return data.favourites;
  },
  async addFavourite(bookId) {
    const { data } = await api.post('/favourites/', { bookId });
    return data.favourite;
  },
  async removeFavourite(bookId) {
    const { data } = await api.delete('/favourites/', { data: { bookId } });
    return data;
  },
  async listHistory() {
    const { data } = await api.get('/reading-history');
    return data.history;
  },
  async trackBookOpen(bookId) {
    const { data } = await api.post('/reading-history/', { bookId });
    return data.record;
  },
  async clearHistory() {
    const { data } = await api.delete('/reading-history');
    return data;
  },
  async removeHistoryItem(bookId) {
    const { data } = await api.delete('/reading-history/', { data: { bookId } });
    return data;
  },
  async listProgress() {
    const { data } = await api.get('/reading-progress');
    return data.progress;
  },
  async getProgress(bookId) {
    const { data } = await api.get(`/reading-progress/${bookId}`);
    return data.progress;
  },
  async saveProgress(payload) {
    const { data } = await api.put('/reading-progress/', payload);
    return data.progress;
  },
  async getDashboardStats() {
    const { data } = await api.get('/users/dashboard-stats');
    return data.stats;
  },
  async getProfile() {
    const { data } = await api.get('/users/profile');
    return data.user;
  },
  async updateProfile(payload) {
    const { data } = await api.put('/users/profile', payload);
    return data.user;
  },
  async changePassword(payload) {
    const { data } = await api.put('/users/change-password', payload);
    return data;
  },
};
