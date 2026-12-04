import React, { useEffect } from 'react';

export function Toast({ toastId = 0, message, type = 'info', onClose }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose();
    }, 4000);
    return () => clearTimeout(timer);
  }, [toastId, message, onClose]);

  if (!message) return null;

  const iconMap = {
    success: 'fa-solid fa-circle-check',
    error: 'fa-solid fa-circle-exclamation',
    warning: 'fa-solid fa-triangle-exclamation',
    info: 'fa-solid fa-circle-info'
  };

  return (
    <div className={`toast-floating toast-${type}`}>
      <i className={iconMap[type] || iconMap.info}></i>
      <span>{message}</span>
    </div>
  );
}
