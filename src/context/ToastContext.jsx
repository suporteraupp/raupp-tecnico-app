import React, { useState, useCallback } from 'react';
import { ToastContext } from './toastContextValue';
import { Toast } from '../components/Toast';

export function ToastProvider({ children }) {
  const [toast, setToast] = useState({ message: '', type: 'info' });

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
  }, []);

  const closeToast = useCallback(() => {
    setToast({ message: '', type: 'info' });
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, closeToast }}>
      <Toast message={toast.message} type={toast.type} onClose={closeToast} />
      {children}
    </ToastContext.Provider>
  );
}
