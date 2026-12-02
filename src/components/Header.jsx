import React from 'react';

export function Header({ user, onRefresh, onLogout }) {
  return (
    <header className="app-header">
      <div className="header-brand">
        <div className="logo-wrapper">
          <img
            src="/assets/logo.png"
            alt="Raupp Soluções em Impressão"
            className="logo-img"
          />
        </div>
        <div className="header-text">
          <h1 className="header-app-name">App do Técnico</h1>
          <span className="header-tech-name">
            {user?.nome || 'Técnico em Campo'}
          </span>
        </div>
      </div>

      <div className="header-actions">
        <button
          type="button"
          onClick={onRefresh}
          className="icon-btn"
          title="Atualizar Chamados"
          aria-label="Atualizar Chamados"
        >
          <i className="fa-solid fa-rotate"></i>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="icon-btn icon-btn-danger"
          title="Sair"
          aria-label="Sair"
        >
          <i className="fa-solid fa-right-from-bracket"></i>
        </button>
      </div>
    </header>
  );
}
