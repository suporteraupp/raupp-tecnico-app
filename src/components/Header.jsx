import React from 'react';
import { PWAInstallButton } from './PWAInstallButton';

export function Header({
  user,
  theme = 'dark',
  alertsEnabled = true,
  unreadAlertsCount = 0,
  onOpenAlerts,
  onToggleTheme,
  onRefresh,
  onLogout
}) {
  const isLight = theme === 'light';

  return (
    <header className="app-header">
      <div className="header-title-area">
        <div className="logo-wrapper">
          <img
            src="/assets/logo.png"
            alt="Raupp Soluções em Impressão"
            className="logo-img"
          />
        </div>
        <div className="header-brand-text">
          <h1 className="header-app-name">App do Técnico</h1>
          <span className="header-tech-name">
            {user?.nome || 'Técnico em Campo'}
          </span>
        </div>
      </div>

      <div className="header-actions">
        <PWAInstallButton variant="header" />

        {onOpenAlerts && (
          <button
            type="button"
            onClick={onOpenAlerts}
            className="header-icon-btn"
            style={{ position: 'relative' }}
            title={alertsEnabled ? 'Alertas no dispositivo' : 'Alertas desativados'}
            aria-label="Alertas no dispositivo"
          >
            <i className={`fa-solid ${alertsEnabled ? 'fa-bell' : 'fa-bell-slash'}`}></i>
            {unreadAlertsCount > 0 && (
              <span className="header-bell-badge">
                {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
              </span>
            )}
          </button>
        )}

        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="header-icon-btn"
            title={isLight ? 'Mudar para tema escuro' : 'Mudar para tema claro (modo sol)'}
            aria-label={isLight ? 'Mudar para tema escuro' : 'Mudar para tema claro'}
          >
            <i className={`fa-solid ${isLight ? 'fa-moon' : 'fa-sun'}`}></i>
          </button>
        )}

        <button
          type="button"
          onClick={onRefresh}
          className="header-icon-btn"
          title="Atualizar dados"
          aria-label="Atualizar dados"
        >
          <i className="fa-solid fa-rotate"></i>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="header-icon-btn header-icon-btn--danger"
          title="Sair"
          aria-label="Sair da conta"
        >
          <i className="fa-solid fa-right-from-bracket"></i>
        </button>
      </div>
    </header>
  );
}
