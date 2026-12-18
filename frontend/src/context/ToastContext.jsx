import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { FiCheckCircle, FiX, FiXCircle } from 'react-icons/fi';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback((id) => setToasts((items) => items.filter((item) => item.id !== id)), []);
  const notify = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((items) => [...items, { id, message, type }]);
    window.setTimeout(() => dismiss(id), 4200);
  }, [dismiss]);
  const value = useMemo(() => ({ notify }), [notify]);

  return <ToastContext.Provider value={value}>
    {children}
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => <div className={`toast toast-${toast.type}`} key={toast.id} role="status">
        {toast.type === 'success' ? <FiCheckCircle /> : <FiXCircle />}
        <span>{toast.message}</span>
        <button aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}><FiX /></button>
      </div>)}
    </div>
  </ToastContext.Provider>;
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context.notify;
}
