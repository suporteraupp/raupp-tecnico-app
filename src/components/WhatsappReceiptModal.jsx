import React, { useState } from 'react';

export function WhatsappReceiptModal({ receipt, onClose, showToast }) {
  const [copied, setCopied] = useState(false);

  if (!receipt) return null;

  const isRemessa = receipt.tipo === 'remessa';
  const modalTitleText = isRemessa
    ? `Comprovante da Remessa ${receipt.numeroOs || ''}`
    : `Comprovante da OS ${receipt.numeroOs ? `#${receipt.numeroOs}` : ''}`;
  const successHeadline = isRemessa
    ? 'Entrega / troca efetivada com sucesso!'
    : 'Ordem de Serviço concluída com sucesso!';
  const previewLabel = isRemessa
    ? 'Comprovante de entrega pronto'
    : 'Resumo pronto (Template os_status)';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receipt.mensagem || '');
      setCopied(true);
      if (showToast) showToast('Mensagem copiada para a área de transferência!', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      if (showToast) showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-brands fa-whatsapp" style={{ color: '#22c55e', fontSize: '1.25rem' }}></i>
            {modalTitleText}
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} aria-label="Fechar">&times;</button>
        </div>

        <div
          style={{
            background: 'var(--ok-bg)',
            border: '1px solid var(--ok-border)',
            borderRadius: '12px',
            padding: '12px 14px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px'
          }}
        >
          <i className="fa-solid fa-circle-check" style={{ color: 'var(--ok-text)', fontSize: '1.1rem', marginTop: '2px' }}></i>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-body)', lineHeight: 1.45 }}>
            <strong style={{ color: 'var(--ok-text)', display: 'block', marginBottom: '2px' }}>
              {successHeadline}
            </strong>
            Destinatário:{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{receipt.contatoNome || receipt.clienteNome || 'Cliente'}</strong>{' '}
            <span style={{ color: 'var(--text-secondary)' }}>({receipt.telefone})</span>
            {receipt.logSaved && (
              <span
                style={{
                  display: 'inline-block',
                  marginLeft: '6px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: 'var(--ok-text)',
                  background: 'var(--ok-bg)',
                  border: '1px solid var(--ok-border)',
                  borderRadius: '6px',
                  padding: '1px 6px'
                }}
              >
                Log registrado
              </span>
            )}
          </div>
        </div>

        <div className="form-group-field" style={{ marginBottom: '16px' }}>
          <label className="form-label-styled" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{previewLabel}</span>
            <button
              type="button"
              onClick={handleCopy}
              style={{
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent-border)',
                color: 'var(--accent-text)',
                borderRadius: '8px',
                padding: '4px 10px',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <i className={`fa-solid ${copied ? 'fa-check' : 'fa-copy'}`} style={{ marginRight: '4px' }}></i>
              {copied ? 'Copiado!' : 'Copiar texto'}
            </button>
          </label>
          <div
            style={{
              background: 'var(--bg-surface-sub)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '12px',
              fontSize: '0.82rem',
              color: 'var(--text-body)',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.5,
              maxHeight: '240px',
              overflowY: 'auto'
            }}
          >
            {receipt.mensagem}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-mobile btn-neutral"
            onClick={onClose}
            style={{ flex: '1 1 110px' }}
          >
            Fechar
          </button>
          <a
            href={receipt.waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="btn-mobile"
            style={{
              flex: '2 1 200px',
              textDecoration: 'none',
              justifyContent: 'center',
              background: 'linear-gradient(135deg, #22c55e, #16a34a)',
              color: '#ffffff',
              fontWeight: 700
            }}
          >
            <i className="fa-brands fa-whatsapp" style={{ fontSize: '1.05rem' }}></i>
            Abrir WhatsApp e Enviar
          </a>
        </div>
      </div>
    </div>
  );
}
