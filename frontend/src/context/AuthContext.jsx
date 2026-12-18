import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authErrorMessage, authService } from '../services/auth.js';
import { useToast } from './ToastContext.jsx';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const notify = useToast();

  const logout = useCallback(() => {
    localStorage.removeItem('ebook-token');
    setUser(null);
    setSessionError('');
  }, []);

  useEffect(() => {
    let controller;
    const handleExpired = () => {
      setUser(null);
      notify('Your session ended. Sign in again to continue.', 'error');
    };
    const restore = () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const token = localStorage.getItem('ebook-token');
      setSessionError('');
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      authService.me(signal)
        .then((account) => {
          if (!signal.aborted && localStorage.getItem('ebook-token') === token) setUser(account);
        })
        .catch((error) => {
          if (!signal.aborted && localStorage.getItem('ebook-token') === token) {
            setUser(null);
            setSessionError(authErrorMessage(error));
          }
        })
        .finally(() => { if (!signal.aborted) setLoading(false); });
    };
    const onStorage = (event) => {
      if (event.key === 'ebook-token' || event.key === null) restore();
    };
    window.addEventListener('ebook:session-expired', handleExpired);
    window.addEventListener('storage', onStorage);
    restore();
    return () => {
      controller?.abort();
      window.removeEventListener('ebook:session-expired', handleExpired);
      window.removeEventListener('storage', onStorage);
    };
  }, [notify]);

  const login = useCallback(async (credentials, librarian) => {
    const result = await authService.login(credentials, librarian);
    localStorage.setItem('ebook-token', result.token);
    setUser(result.user);
    setSessionError('');
    return result.user;
  }, []);

  const register = useCallback(async (details) => {
    const result = await authService.register(details);
    localStorage.setItem('ebook-token', result.token);
    setUser(result.user);
    setSessionError('');
    return result.user;
  }, []);

  const updateUser = useCallback((updatedUser) => {
    setUser((current) => current?.id === updatedUser.id ? { ...current, ...updatedUser } : current);
  }, []);

  const value = useMemo(() => ({ user, loading, sessionError, login, register, logout, updateUser }), [user, loading, sessionError, login, register, logout, updateUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}



