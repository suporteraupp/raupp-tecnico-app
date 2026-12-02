import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';

export function Login({ showToast }) {
  const { login, signUp } = useAuth();
  const [isRegistering, setIsRegistering] = useState(false);
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (!usuario.trim() || !password.trim()) {
      if (showToast) showToast('Preencha usuário/e-mail e senha.', 'warning');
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
    <div className="login-shell">
      <div className="login-card">
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <img
            src="/assets/logo.png"
            alt="Raupp Soluções em Impressão"
            style={{
              maxWidth: '190px',
              height: 'auto',
              margin: '0 auto 14px',
              display: 'block'
            }}
          />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            App do Técnico
          </h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
            Raupp Soluções em Impressão
          </p>
        </div>

        <div className="login-segment">
          <button
            type="button"
            onClick={() => { setIsRegistering(false); setAuthError(''); }}
            className={`login-segment-btn ${!isRegistering ? 'active' : ''}`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => { setIsRegistering(true); setAuthError(''); }}
            className={`login-segment-btn ${isRegistering ? 'active' : ''}`}
          >
            Criar Conta
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {authError && (
            <div
              role="alert"
              style={{
                background: 'var(--status-danger-bg)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                color: '#fca5a5',
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.82rem',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <i className="fa-solid fa-circle-exclamation" style={{ color: 'var(--status-danger)' }}></i>
              <span>{authError}</span>
            </div>
          )}

          <div className="form-group-field">
            <label className="form-label-styled">Usuário ou E-mail *</label>
            <input
              type="text"
              className="input-styled"
              placeholder="Seu usuário ou e-mail"
              value={usuario}
              onChange={(e) => {
                setUsuario(e.target.value);
                if (authError) setAuthError('');
              }}
            />
          </div>

          <div className="form-group-field">
            <label className="form-label-styled">Senha *</label>
            <div className="search-field-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                className="input-styled"
                style={{ paddingRight: '42px' }}
                placeholder={isRegistering ? 'Mínimo 6 caracteres' : '••••••••'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (authError) setAuthError('');
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="search-field-clear"
                title={showPassword ? 'Ocultar senha' : 'Exibir senha'}
              >
                <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} style={{ fontSize: '0.85rem' }}></i>
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn-mobile btn-complete"
            disabled={loading}
            style={{ width: '100%', marginTop: '6px' }}
          >
            {loading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin"></i> Processando...
              </>
            ) : isRegistering ? (
              'Cadastrar e Entrar'
            ) : (
              'Acessar Painel Técnico'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
