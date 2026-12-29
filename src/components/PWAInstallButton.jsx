import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ variant = 'header', onInstalled }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted && onInstalled) {
        onInstalled();
      }
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'login' ? (
        <button
          type="button"
          onClick={handleClick}
          className="btn-mobile btn-call"
          style={{ width: '100%', marginTop: '12px', minHeight: '44px' }}
        >
          <i className="fa-solid fa-mobile-screen-button"></i>
          {isIOS ? 'Instalar no iPhone / iPad' : 'Instalar App no Celular'}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="pwa-install-header-btn"
          title={isIOS ? 'Instalar no iPhone / iPad' : 'Instalar aplicativo no celular'}
          aria-label="Instalar aplicativo"
        >
          <i className="fa-solid fa-download"></i>
          <span className="pwa-install-label">Instalar</span>
        </button>
      )}

      {showIOSGuide && (
        <div className="modal-backdrop" onClick={() => setShowIOSGuide(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: '420px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-sheet-handle" aria-hidden="true"></div>
            <div className="modal-title-row">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-mobile-screen-button" style={{ color: 'var(--accent-text)' }}></i>
                Instalar no iPhone / iPad
              </h3>
              <button
                type="button"
                className="modal-close-icon"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Fechar"
              >
                &times;
              </button>
            </div>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-body)', lineHeight: 1.5, marginBottom: '14px' }}>
              Para usar o <strong style={{ color: 'var(--text-primary)' }}>Raupp OS</strong> como aplicativo em tela cheia no Safari:
            </p>

            <ol className="pwa-ios-steps">
              <li>
                <span className="pwa-ios-step-num">1</span>
                <span>
                  Toque no ícone <strong style={{ color: 'var(--text-primary)' }}>Compartilhar</strong>{' '}
                  <i className="fa-solid fa-arrow-up-from-bracket" style={{ color: 'var(--accent-text)' }}></i> na barra inferior do Safari.
                </span>
              </li>
              <li>
                <span className="pwa-ios-step-num">2</span>
                <span>
                  Role as opções e toque em <strong style={{ color: 'var(--text-primary)' }}>Adicionar à Tela de Início</strong>.
                </span>
              </li>
              <li>
                <span className="pwa-ios-step-num">3</span>
                <span>
                  Confirme tocando em <strong style={{ color: 'var(--text-primary)' }}>Adicionar</strong> no canto superior direito.
                </span>
              </li>
            </ol>

            <button
              type="button"
              className="btn-mobile btn-start"
              onClick={() => setShowIOSGuide(false)}
              style={{ width: '100%', marginTop: '16px' }}
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
