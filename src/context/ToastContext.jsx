import React, { useState, useCallback } from 'react';
import { ToastContext } from './toastContextValue';
import { Toast } from '../components/Toast';

export function ToastProvider({ children }) {
  const [toast, setToast] = useState({ id: 0, message: '', type: 'info' });

  const showToast = useCallback((message, type = 'info') => {
    setToast((prev) => ({ id: prev.id + 1, message, type }));
  }, []);

  const closeToast = useCallback(() => {
    setToast((prev) => ({ ...prev, message: '', type: 'info' }));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, closeToast }}>
      <Toast toastId={toast.id} message={toast.message} type={toast.type} onClose={closeToast} />
      {children}
    </ToastContext.Provider>
  );
}
