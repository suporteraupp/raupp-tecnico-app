import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <i className="fa-solid fa-wifi" aria-hidden="true"></i>
      <span>Sem conexão — verifique sua internet para sincronizar os dados.</span>
    </div>
  );
}
