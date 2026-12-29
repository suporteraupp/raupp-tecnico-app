import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator({
  pendingCount = 0,
  syncing = false,
  onOpenQueue,
  onSyncNow
}) {
  const isOnline = useOnlineStatus();

  if (isOnline && pendingCount === 0 && !syncing) {
    return null;
  }

  return (
    <div
      className={`offline-banner ${isOnline ? 'offline-banner--sync' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="offline-banner-main">
        <i
          className={`fa-solid ${
            syncing
              ? 'fa-spinner fa-spin'
              : isOnline
                ? 'fa-cloud-arrow-up'
                : 'fa-wifi'
          }`}
          aria-hidden="true"
        ></i>
        <span>
          {syncing
            ? `Sincronizando ${pendingCount} pendência(s)...`
            : !isOnline && pendingCount > 0
              ? `Sem internet · ${pendingCount} pendência(s) salva(s) no aparelho`
              : !isOnline
                ? 'Sem internet — você pode iniciar e concluir OS; tudo será enviado ao reconectar.'
                : `${pendingCount} pendência(s) offline aguardando envio`}
        </span>
      </div>

      {pendingCount > 0 && !syncing && (
        <div className="offline-banner-actions">
          {isOnline && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              className="offline-banner-btn offline-banner-btn--primary"
            >
              Sincronizar
            </button>
          )}
          {onOpenQueue && (
            <button
              type="button"
              onClick={onOpenQueue}
              className="offline-banner-btn"
            >
              Ver fila
            </button>
          )}
        </div>
      )}
    </div>
  );
}
