import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { PWAInstallButton } from './PWAInstallButton';

export function Login({ showToast, theme = 'dark', onToggleTheme }) {
  const { login, signUp } = useAuth();
  const [isRegistering, setIsRegistering] = useState(false);
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const isLight = theme === 'light';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (!usuario.trim() || !password.trim()) {
      const msg = 'Preencha usuário/e-mail e senha.';
      setAuthError(msg);
      if (showToast) showToast(msg, 'warning');
      return;
    }

    try {
      setLoading(true);
      if (isRegistering) {
        const res = await signUp(usuario.trim(), password.trim());
        if (res.isNew) {
          if (showToast) showToast(`Conta criada com sucesso! Bem-vindo, ${res.user.nome}!`, 'success');
        } else {
          if (showToast) showToast(res.message, 'info');
          setIsRegistering(false);
        }
      } else {
        const data = await login(usuario.trim(), password.trim());
        if (showToast) showToast(`Bem-vindo, ${data.user.nome}!`, 'success');
      }
    } catch (err) {
      const errorMsg = err.message || 'Erro ao processar autenticação.';
      setAuthError(errorMsg);
      if (showToast) showToast(errorMsg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        position: 'relative',
        zIndex: 10
      }}
    >
      {onToggleTheme && (
        <button
          type="button"
          onClick={onToggleTheme}
          className="header-icon-btn"
          style={{ position: 'fixed', top: '16px', right: '16px', zIndex: 20 }}
          title={isLight ? 'Mudar para tema escuro' : 'Mudar para tema claro (modo sol)'}
          aria-label={isLight ? 'Mudar para tema escuro' : 'Mudar para tema claro'}
        >
          <i className={`fa-solid ${isLight ? 'fa-moon' : 'fa-sun'}`}></i>
        </button>
      )}

      <div style={{ width: '100%', maxWidth: '420px' }}>
        <div className="os-card" style={{ padding: '32px 24px', margin: 0 }}>
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <div
              style={{
                display: 'inline-flex',
                padding: '10px 18px',
                borderRadius: '14px',
                background: 'var(--logo-bg)',
                marginBottom: '14px'
              }}
            >
              <img
                src="/assets/logo.png"
                alt="Raupp Soluções em Impressão"
                style={{ maxWidth: '185px', height: 'auto', display: 'block' }}
              />
            </div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
              App do Técnico
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Raupp Soluções em Impressão
            </p>
          </div>

          <div
            className="segmented-control"
            style={{ gridTemplateColumns: '1fr 1fr', marginBottom: '20px' }}
          >
            <button
              type="button"
              onClick={() => {
                setIsRegistering(false);
                setAuthError('');
              }}
              className={`segmented-btn ${!isRegistering ? 'active' : ''}`}
            >
              <i className="fa-solid fa-right-to-bracket"></i> Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegistering(true);
                setAuthError('');
              }}
              className={`segmented-btn ${isRegistering ? 'active' : ''}`}
            >
              <i className="fa-solid fa-user-plus"></i> Criar Conta
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {authError && (
              <div
                role="alert"
                style={{
                  background: 'var(--danger-bg)',
                  border: '1px solid var(--danger-border)',
                  color: 'var(--danger-text)',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  fontSize: '0.82rem',
                  lineHeight: 1.4,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <i className="fa-solid fa-circle-exclamation" style={{ flexShrink: 0 }}></i>
                <span>{authError}</span>
              </div>
            )}

            <div className="form-group-field" style={{ marginBottom: 0 }}>
              <label className="form-label-styled">
                Usuário ou e-mail <span style={{ color: 'var(--prio-urgente)' }}>*</span>
              </label>
              <div className="search-input-box">
                <i className="fa-solid fa-user search-input-icon"></i>
                <input
                  type="text"
                  className="input-styled search-input-field"
                  placeholder="Seu usuário ou e-mail"
                  autoComplete="username"
                  value={usuario}
                  onChange={(e) => {
                    setUsuario(e.target.value);
                    if (authError) setAuthError('');
                  }}
                />
              </div>
            </div>

            <div className="form-group-field" style={{ marginBottom: 0 }}>
              <label className="form-label-styled">
                Senha <span style={{ color: 'var(--prio-urgente)' }}>*</span>
              </label>
              <div className="search-input-box">
                <i className="fa-solid fa-lock search-input-icon"></i>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input-styled search-input-field"
                  placeholder={isRegistering ? 'Mínimo 6 caracteres' : '••••••••'}
                  autoComplete={isRegistering ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError) setAuthError('');
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="search-clear-btn"
                  title={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                  aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                  style={{ fontSize: '0.92rem' }}
                >
                  <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn-mobile btn-complete"
              disabled={loading}
              style={{ width: '100%', marginTop: '6px', minHeight: '48px', fontSize: '0.95rem' }}
            >
              {loading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Processando...
                </>
              ) : isRegistering ? (
                <>
                  <i className="fa-solid fa-user-plus"></i> Cadastrar e Entrar
                </>
              ) : (
                <>
                  <i className="fa-solid fa-right-to-bracket"></i> Acessar Painel Técnico
                </>
              )}
            </button>
          </form>

          <PWAInstallButton
            variant="login"
            onInstalled={() => {
              if (showToast) showToast('Aplicativo instalado na tela inicial!', 'success');
            }}
          />

          <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            <i className="fa-solid fa-shield-halved" style={{ marginRight: '6px', color: 'var(--accent-text)' }}></i>
            Conectado ao Raupp ERP
          </div>
        </div>
      </div>
    </div>
  );
}
