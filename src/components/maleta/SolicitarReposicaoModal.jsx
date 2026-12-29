import React from 'react';

export function SolicitarReposicaoModal({
  solicitarData,
  onChangeSolicitarData,
  allGrouped,
  submitting,
  onSubmit,
  onClose
}) {
  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title">
            <i className="fa-solid fa-paper-plane" style={{ color: 'var(--warn-text)', marginRight: '8px' }}></i>
            Solicitar Reposição ao Almoxarifado
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting} aria-label="Fechar">&times;</button>
        </div>

        <form onSubmit={onSubmit}>
          <div className="form-group-field">
            <label className="form-label-styled">Selecione o Suprimento (por Modelo) *</label>
            <select
              className="input-styled"
              value={solicitarData.pecaId}
              onChange={(e) => onChangeSolicitarData({ ...solicitarData, pecaId: e.target.value })}
              required
            >
              <option value="">-- Escolha uma peça --</option>
              {allGrouped.map(group => (
                <optgroup key={group.key} label={group.label}>
                  {group.items.map(p => (
                    <option key={p.id} value={String(p.id)}>
                      {p.nome} [{p.codigo}] (Disp: {p.quantidade})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="form-group-field">
            <label className="form-label-styled">Quantidade Desejada *</label>
            <input
              type="number"
              className="input-styled"
              value={solicitarData.quantidade}
              onChange={(e) => onChangeSolicitarData({ ...solicitarData, quantidade: e.target.value })}
              min="1"
              required
            />
          </div>

          <div className="form-group-field">
            <label className="form-label-styled">Observação / Urgência</label>
            <textarea
              className="input-styled"
              rows="2"
              placeholder="Ex: Preciso de urgência para o chamado do cliente X amanhã cedo..."
              value={solicitarData.observacao}
              onChange={(e) => onChangeSolicitarData({ ...solicitarData, observacao: e.target.value })}
            ></textarea>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
            <button
              type="button"
              className="btn-mobile btn-neutral"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1 }}
            >
              Cancelar
            </button>
            <button type="submit" className="btn-mobile" disabled={submitting} style={{ flex: 1, background: '#ea580c', color: '#ffffff' }}>
              <i className={`fa-solid ${submitting ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>{' '}
              {submitting ? 'Enviando...' : 'Enviar Pedido'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
