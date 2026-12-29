import React from 'react';

export function MaletaHistoryModal({ historico, onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '550px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title">
            <i className="fa-solid fa-clock-rotate-left" style={{ color: 'var(--accent-text)', marginRight: '8px' }}></i>
            Movimentações &amp; Kardex
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} aria-label="Fechar">&times;</button>
        </div>

        <div style={{ maxHeight: '380px', overflowY: 'auto', paddingRight: '4px' }}>
          {historico.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '20px' }}>Nenhuma movimentação registrada até o momento.</p>
          ) : (
            historico.map(h => {
              const parsedDt = h.data ? new Date(h.data) : null;
              const dataFmt = parsedDt && !Number.isNaN(parsedDt.getTime())
                ? parsedDt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                : 'Data não informada';
              const tipoLower = String(h.tipo || '').toLowerCase();
              const isBaixa = tipoLower.includes('saída') || tipoLower.includes('saida') || tipoLower.includes('(-)') || tipoLower.includes('baixa');
              const isSolicitacao = tipoLower.includes('solicitacao') || tipoLower.includes('solicitação');

              const icon = isBaixa ? 'fa-minus-circle' : isSolicitacao ? 'fa-paper-plane' : 'fa-plus-circle';
              const iconColor = isBaixa ? 'var(--danger-text)' : isSolicitacao ? 'var(--warn-text)' : 'var(--ok-text)';

              return (
                <div
                  key={h.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--bg-surface-sub)',
                    border: '1px solid var(--border-subtle)',
                    marginBottom: '8px',
                    fontSize: '0.82rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', flexWrap: 'wrap', gap: '4px' }}>
                    <span style={{ fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className={`fa-solid ${icon}`} style={{ color: iconColor }}></i>
                      {h.pecaNome}
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>{dataFmt}</span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                    <span>{h.detalhe}</span>
                    <span style={{ fontWeight: '700', color: iconColor }}>
                      {isBaixa ? '-' : isSolicitacao ? 'solic. ' : '+'}{h.quantidade} unid
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
