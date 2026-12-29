import React from 'react';

function formatShortTime(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function OfflineQueueModal({
  queue = [],
  isOnline = true,
  syncing = false,
  lastCacheSavedAt = null,
  onSyncNow,
  onDiscardItem,
  onClose
}) {
  return (
    <div className="modal-backdrop" onClick={() => !syncing && onClose()}>
      <div
        className="modal-card modal-sheet"
        style={{ maxWidth: '500px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-sheet-header">
          <div className="modal-sheet-handle" aria-hidden="true"></div>
          <div className="modal-title-row" style={{ marginBottom: '4px' }}>
            <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i
                className={`fa-solid ${isOnline ? 'fa-cloud-arrow-up' : 'fa-wifi'}`}
                style={{ color: isOnline ? 'var(--accent-text)' : 'var(--warn-text)' }}
              ></i>
              Fila de Envio Offline ({queue.length})
            </h3>
            <button
              type="button"
              className="modal-close-icon"
              onClick={onClose}
              disabled={syncing}
              aria-label="Fechar"
            >
              &times;
            </button>
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
            {isOnline
              ? 'Conexão restaurada. Você pode sincronizar agora ou aguardar o envio automático.'
              : 'Sem internet no momento. Suas ações ficam salvas com segurança neste aparelho e serão enviadas assim que o sinal voltar.'}
          </p>
        </div>

        <div className="modal-body-scroll">
          {lastCacheSavedAt && (
            <div
              style={{
                fontSize: '0.76rem',
                color: 'var(--text-secondary)',
                background: 'var(--bg-surface-sub)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '10px',
                padding: '8px 12px',
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <i className="fa-solid fa-database" style={{ color: 'var(--accent-text)' }}></i>
              <span>Última cópia local salva em {formatShortTime(lastCacheSavedAt)}</span>
            </div>
          )}

          {queue.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '28px 16px',
                color: 'var(--text-secondary)',
                background: 'var(--bg-surface-sub)',
                borderRadius: '12px',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <i className="fa-solid fa-circle-check fa-2x" style={{ color: 'var(--ok-text)', marginBottom: '8px' }}></i>
              <p style={{ margin: 0, fontWeight: 600 }}>Tudo sincronizado com o servidor.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {queue.map((item) => {
                const isComplete = item.type === 'complete_os';
                const numLabel = item.osNumero ? `OS #${item.osNumero}` : `OS #${String(item.osId || '').slice(0, 8).toUpperCase()}`;
                return (
                  <div
                    key={item.id}
                    style={{
                      background: 'var(--bg-surface-sub)',
                      border: `1px solid ${item.lastError ? 'var(--danger-border)' : 'var(--border-subtle)'}`,
                      borderRadius: '12px',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '8px',
                            background: isComplete ? 'var(--ok-bg)' : 'var(--accent-soft)',
                            color: isComplete ? 'var(--ok-text)' : 'var(--accent-text)',
                            border: `1px solid ${isComplete ? 'var(--ok-border)' : 'var(--accent-border)'}`
                          }}
                        >
                          {isComplete ? 'Concluir OS' : 'Iniciar OS'}
                        </span>
                        <strong style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>{numLabel}</strong>
                      </div>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {formatShortTime(item.createdAt)}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.84rem', color: 'var(--text-body)' }}>
                      {item.clienteNome || 'Cliente'}
                    </div>

                    {isComplete && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {item.pecasUtilizadas?.length > 0 && (
                          <span>
                            <i className="fa-solid fa-box-open" style={{ marginRight: '4px', color: 'var(--accent-text)' }}></i>
                            {item.pecasUtilizadas.length} peça(s)
                          </span>
                        )}
                        {item.trocaOptions?.enabled && (
                          <span>
                            <i className="fa-solid fa-right-left" style={{ marginRight: '4px', color: 'var(--warn-text)' }}></i>
                            Com troca de máquina
                          </span>
                        )}
                        {item.whatsappOptions?.enabled && (
                          <span>
                            <i className="fa-brands fa-whatsapp" style={{ marginRight: '4px', color: '#22c55e' }}></i>
                            Comprovante WhatsApp
                          </span>
                        )}
                      </div>
                    )}

                    {item.lastError && (
                      <div
                        style={{
                          fontSize: '0.76rem',
                          color: 'var(--danger-text)',
                          background: 'var(--danger-bg)',
                          border: '1px solid var(--danger-border)',
                          borderRadius: '8px',
                          padding: '6px 9px'
                        }}
                      >
                        <i className="fa-solid fa-circle-exclamation" style={{ marginRight: '5px' }}></i>
                        {item.lastError}
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => onDiscardItem(item.id)}
                        disabled={syncing}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--danger-text)',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          padding: '4px 6px'
                        }}
                      >
                        <i className="fa-solid fa-trash-can" style={{ marginRight: '4px' }}></i>
                        Descartar pendência
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-sticky-footer">
          <button
            type="button"
            className="btn-mobile btn-neutral"
            onClick={onClose}
            disabled={syncing}
            style={{ flex: 1 }}
          >
            Fechar
          </button>
          {queue.length > 0 && (
            <button
              type="button"
              className="btn-mobile btn-complete"
              onClick={onSyncNow}
              disabled={syncing || !isOnline}
              style={{ flex: 2, opacity: !isOnline ? 0.55 : 1 }}
            >
              {syncing ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Sincronizando...
                </>
              ) : isOnline ? (
                <>
                  <i className="fa-solid fa-cloud-arrow-up"></i> Sincronizar Agora
                </>
              ) : (
                <>
                  <i className="fa-solid fa-wifi"></i> Aguardando Internet
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
