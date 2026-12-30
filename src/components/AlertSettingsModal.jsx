import React, { useState } from 'react';

function formatTime(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function AlertSettingsModal({
  prefs,
  notifSupport,
  selectedCity = '',
  recentAlerts = [],
  onUpdatePrefs,
  onRequestPermission,
  onTestAlert,
  onGoToOpenCalls,
  onClose
}) {
  const [testing, setTesting] = useState(false);

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      await onTestAlert();
    } finally {
      setTesting(false);
    }
  };

  const perm = notifSupport?.permission || 'unsupported';
  const isGranted = perm === 'granted';
  const isDenied = perm === 'denied';
  const isIOSBrowser = Boolean(notifSupport?.isIOSBrowser);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-sheet"
        style={{ maxWidth: '480px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-sheet-header">
          <div className="modal-sheet-handle" aria-hidden="true"></div>
          <div className="modal-title-row" style={{ marginBottom: '4px' }}>
            <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-bell" style={{ color: 'var(--accent-text)' }}></i>
              Alertas no Dispositivo
            </h3>
            <button type="button" className="modal-close-icon" onClick={onClose} aria-label="Fechar">
              &times;
            </button>
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
            Receba aviso sonoro, vibração e notificação no celular sempre que entrar uma nova OS.
          </p>
        </div>

        <div className="modal-body-scroll">
          {/* Status da permissão no dispositivo */}
          <div
            style={{
              background: isGranted
                ? 'var(--ok-bg)'
                : isDenied || isIOSBrowser
                  ? 'var(--warn-bg)'
                  : 'var(--accent-soft)',
              border: `1px solid ${
                isGranted
                  ? 'var(--ok-border)'
                  : isDenied || isIOSBrowser
                    ? 'var(--warn-border)'
                    : 'var(--accent-border)'
              }`,
              borderRadius: '12px',
              padding: '12px 14px',
              marginBottom: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <i
                className={`fa-solid ${
                  isGranted
                    ? 'fa-circle-check'
                    : isDenied || isIOSBrowser
                      ? 'fa-triangle-exclamation'
                      : 'fa-bell'
                }`}
                style={{
                  color: isGranted
                    ? 'var(--ok-text)'
                    : isDenied || isIOSBrowser
                      ? 'var(--warn-text)'
                      : 'var(--accent-text)',
                  marginTop: '2px',
                  fontSize: '1rem'
                }}
              ></i>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {isGranted
                    ? 'Notificações ativadas neste dispositivo'
                    : isIOSBrowser
                      ? 'Instale na Tela de Início para alertas no iPhone'
                      : isDenied
                        ? 'Notificações bloqueadas no navegador'
                        : perm === 'unsupported'
                          ? 'Som e vibração ativos no app'
                          : 'Permissão pendente no dispositivo'}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.4 }}>
                  {isGranted
                    ? 'Quando entrar um novo chamado enquanto o app estiver aberto ou em segundo plano, o celular avisará automaticamente.'
                    : isIOSBrowser
                      ? 'No iPhone/iPad, o Safari só libera notificações depois que o app é adicionado à Tela de Início.'
                      : isDenied
                        ? 'Abra as configurações do navegador/site no celular e mude Notificações para "Permitir".'
                        : perm === 'unsupported'
                          ? 'Este navegador não suporta notificações do sistema, mas os alertas sonoros e visuais dentro do app funcionam normalmente.'
                          : 'Toque no botão abaixo para autorizar notificações na barra do celular.'}
                </div>

                {perm === 'default' && !isIOSBrowser && (
                  <button
                    type="button"
                    className="btn-mobile btn-start btn-mobile--compact"
                    onClick={onRequestPermission}
                    style={{ marginTop: '10px', width: '100%' }}
                  >
                    <i className="fa-solid fa-bell"></i> Ativar Notificações no Celular
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Preferências de alerta */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
            <label className="alert-toggle-row">
              <div>
                <div className="alert-toggle-title">Alertas de novos chamados</div>
                <div className="alert-toggle-desc">Monitorar novas OS automaticamente</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(prefs.enabled)}
                onChange={(e) => onUpdatePrefs({ enabled: e.target.checked })}
              />
            </label>

            <label className="alert-toggle-row">
              <div>
                <div className="alert-toggle-title">Som de alerta</div>
                <div className="alert-toggle-desc">Tocar aviso sonoro ao chegar OS</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(prefs.sound)}
                onChange={(e) => onUpdatePrefs({ sound: e.target.checked })}
                disabled={!prefs.enabled}
              />
            </label>

            <label className="alert-toggle-row">
              <div>
                <div className="alert-toggle-title">Vibração no celular</div>
                <div className="alert-toggle-desc">Vibrar o aparelho em novos chamados</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(prefs.vibrate)}
                onChange={(e) => onUpdatePrefs({ vibrate: e.target.checked })}
                disabled={!prefs.enabled}
              />
            </label>

            <label className="alert-toggle-row">
              <div>
                <div className="alert-toggle-title">Somente Urgente / Alta</div>
                <div className="alert-toggle-desc">Ignorar alertas de prioridade Normal ou Baixa</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(prefs.onlyHighPriority)}
                onChange={(e) => onUpdatePrefs({ onlyHighPriority: e.target.checked })}
                disabled={!prefs.enabled}
              />
            </label>

            <label className="alert-toggle-row">
              <div>
                <div className="alert-toggle-title">Somente cidade filtrada</div>
                <div className="alert-toggle-desc">
                  {selectedCity
                    ? `Avisar apenas chamados de ${selectedCity}`
                    : 'Aplica quando uma cidade estiver selecionada no filtro'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(prefs.onlySelectedCity)}
                onChange={(e) => onUpdatePrefs({ onlySelectedCity: e.target.checked })}
                disabled={!prefs.enabled}
              />
            </label>
          </div>

          {/* Histórico recente de alertas na sessão */}
          {recentAlerts.length > 0 && (
            <div style={{ marginTop: '6px' }}>
              <div
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  marginBottom: '8px'
                }}
              >
                Últimos alertas recebidos ({recentAlerts.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentAlerts.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (onGoToOpenCalls) onGoToOpenCalls();
                      onClose();
                    }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      background: 'var(--bg-surface-sub)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      cursor: 'pointer',
                      fontFamily: 'inherit'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                      <strong style={{ fontSize: '0.84rem', color: 'var(--accent-text)' }}>
                        {item.numLabel} · {item.clienteNome}
                      </strong>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {formatTime(item.receivedAt)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {item.cidade ? `${item.cidade} · ` : ''}
                      {item.problema || 'Novo chamado aberto'}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-sticky-footer">
          <button
            type="button"
            className="btn-mobile btn-neutral"
            onClick={onClose}
            style={{ flex: 1 }}
          >
            Fechar
          </button>
          <button
            type="button"
            className="btn-mobile btn-call"
            onClick={handleTest}
            disabled={testing}
            style={{ flex: 2 }}
          >
            <i className={`fa-solid ${testing ? 'fa-spinner fa-spin' : 'fa-bell'}`}></i>
            {testing ? 'Enviando...' : 'Testar Alerta Agora'}
          </button>
        </div>
      </div>
    </div>
  );
}
