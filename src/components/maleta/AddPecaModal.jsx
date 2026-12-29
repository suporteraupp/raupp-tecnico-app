import React from 'react';

export function AddPecaModal({ newPeca, onChangeNewPeca, submitting, onSubmit, onClose }) {
  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title">
            <i className="fa-solid fa-box-archive" style={{ color: 'var(--accent-text)', marginRight: '8px' }}></i>
            Cadastrar Peça na Maleta
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting} aria-label="Fechar">&times;</button>
        </div>

        <form onSubmit={onSubmit}>
          <div className="form-group-field">
            <label className="form-label-styled">Descrição / Nome da Peça *</label>
            <input
              type="text"
              className="input-styled"
              placeholder="Ex: Toner HP CF258A (58A)"
              value={newPeca.nome}
              onChange={(e) => onChangeNewPeca({ ...newPeca, nome: e.target.value })}
              required
            />
          </div>

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled">Código Peça/SKU</label>
              <input
                type="text"
                className="input-styled"
                placeholder="Ex: TN-CF258A"
                value={newPeca.codigo}
                onChange={(e) => onChangeNewPeca({ ...newPeca, codigo: e.target.value })}
              />
            </div>

            <div className="form-group-field">
              <label className="form-label-styled">Categoria</label>
              <select
                className="input-styled"
                value={newPeca.categoria}
                onChange={(e) => onChangeNewPeca({ ...newPeca, categoria: e.target.value })}
              >
                <option value="Insumos">Insumos</option>
                <option value="Toner">Toner</option>
                <option value="Cilindro">Cilindro / Drum</option>
                <option value="Roletes">Roletes / Pickup</option>
                <option value="Peça Interna">Peça Interna / Fusor</option>
                <option value="Chip">Chip</option>
                <option value="Outros">Outros</option>
              </select>
            </div>
          </div>

          <div className="form-group-field">
            <label className="form-label-styled">Marca e Modelos Compatíveis (Padrão ERP)</label>
            <input
              type="text"
              className="input-styled"
              placeholder="Ex: HP - M408DN, MFP M432FDN"
              value={newPeca.compatibilidade}
              onChange={(e) => onChangeNewPeca({ ...newPeca, compatibilidade: e.target.value })}
            />
          </div>

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled">Qtd Inicial</label>
              <input
                type="number"
                className="input-styled"
                value={newPeca.quantidade}
                onChange={(e) => onChangeNewPeca({ ...newPeca, quantidade: e.target.value })}
                min="0"
              />
            </div>

            <div className="form-group-field">
              <label className="form-label-styled">Qtd Mínima Alerta</label>
              <input
                type="number"
                className="input-styled"
                value={newPeca.qtdMinima}
                onChange={(e) => onChangeNewPeca({ ...newPeca, qtdMinima: e.target.value })}
                min="1"
              />
            </div>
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
            <button type="submit" className="btn-mobile btn-complete" disabled={submitting} style={{ flex: 1 }}>
              <i className={`fa-solid ${submitting ? 'fa-spinner fa-spin' : 'fa-check'}`}></i>{' '}
              {submitting ? 'Salvando...' : 'Cadastrar Peça'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
