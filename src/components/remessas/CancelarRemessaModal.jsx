import React, { useState } from 'react';

export function CancelarRemessaModal({ remessa, tecnicoNome, onClose, onConfirm }) {
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pendingItems = (remessa.itens || []).filter((it) => it.statusGroup === 'ativa');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const ok = await onConfirm({ remessa, motivo: motivo.trim(), tecnicoNome });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '450px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-ban" style={{ color: 'var(--danger-text)' }}></i>
            Cancelar Reserva {remessa.codigo ? `(${remessa.codigo})` : ''}
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting} aria-label="Fechar">
            &times;
          </button>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--text-body)', marginBottom: '12px', lineHeight: 1.48 }}>
          Ao cancelar, a remessa de <strong style={{ color: 'var(--text-primary)' }}>{remessa.parceiro?.nome_principal || 'Cliente'}</strong> será encerrada e os equipamentos pendentes voltarão imediatamente para <strong style={{ color: 'var(--ok-text)' }}>Disponível</strong> no estoque.
        </p>

        {pendingItems.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
            {pendingItems.map((it) => (
              <div
                key={it.id_remessa_item}
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-body)',
                  background: 'var(--ok-bg)',
                  border: '1px solid var(--ok-border)',
                  borderRadius: '8px',
                  padding: '8px 10px'
                }}
              >
                <i className="fa-solid fa-warehouse" style={{ color: 'var(--ok-text)', marginRight: '6px' }}></i>
                Retorna ao estoque: <strong style={{ color: 'var(--text-primary)' }}>{it.equipamentoNovo?.fullLabel || `ID ${it.equipamento_novo_id}`}</strong>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group-field" style={{ marginBottom: '16px' }}>
            <label className="form-label-styled">Motivo do cancelamento (opcional)</label>
            <input
              type="text"
              className="input-styled"
              placeholder="Ex: Cliente desistiu / Máquina consertada no local..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn-mobile btn-neutral"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1 }}
            >
              Voltar
            </button>
            <button
              type="submit"
              className="btn-mobile"
              disabled={submitting}
              style={{
                flex: 2,
                background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                color: '#ffffff',
                fontWeight: 700
              }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Cancelando...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-ban"></i> Confirmar Cancelamento
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
