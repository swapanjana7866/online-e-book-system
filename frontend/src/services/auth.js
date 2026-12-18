import { api, apiMessage } from './api.js';

export function hasLibrarianAccess(role) {
  return role === 'librarian' || role === 'admin';
}

export function isLibrarianSession(user) {
  return (user?.loginMode === 'librarian' || user?.loginMode === 'admin') && hasLibrarianAccess(user.role);
}

function authResponse(data, withToken = false) {
  const account = data?.user;
  const validAccount = typeof account?.id === 'string' && typeof account.fullName === 'string'
    && (account.role === 'user' || hasLibrarianAccess(account.role))
    && (account.loginMode === 'user' || isLibrarianSession(account));
  const validToken = typeof data?.token === 'string' && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(data.token);
  if (data?.status !== 'success' || !validAccount || (withToken && !validToken)) {
    throw new Error('The server returned an invalid authentication response. Check that the frontend is connected to the library API.');
  }
  return data;
}

export function authErrorMessage(error) {
  if (!error.response && error.isAxiosError) return 'The library API could not be reached. Check your connection and try again.';
  if (error.response?.status >= 500) return 'The library server could not complete the request. Try again shortly.';
  return apiMessage(error);
}

export const authService = {
  async login(credentials, librarian) {
    const { data } = await api.post(librarian ? '/auth/librarian/login' : '/auth/login', credentials);
    return authResponse(data, true);
  },
  async register(details) {
    const { data } = await api.post('/auth/register', details);
    return authResponse(data, true);
  },
  async me(signal) {
    const { data } = await api.get('/auth/me', { signal });
    return authResponse(data).user;
  },
};

