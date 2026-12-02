import React from 'react';
import { getChecklistStats } from '../domain/chamados/checklistTemplate';

const STATUS_BUTTONS = [
  { value: 'ok', label: 'OK', icon: 'fa-check', activeClass: 'active-ok' },
  { value: 'atencao', label: 'Atenção', icon: 'fa-triangle-exclamation', activeClass: 'active-atencao' },
  { value: 'na', label: 'N/A', icon: 'fa-minus', activeClass: 'active-na' }
];

export function OsChecklistSection({
  checklistData,
  expandedCategories,
  onToggleCategory,
  onSetItemStatus,
  onMarkCategoryOk,
  onChangeObservacoes
}) {
  const { checklist, observacoes } = checklistData;
  const stats = getChecklistStats(checklist);
  const progressPct = stats.total > 0 ? Math.round((stats.avaliados / stats.total) * 100) : 0;

  return (
    <div>
      {/* Progresso limpo sem excesso de etiquetas */}
      <div className="checklist-progress-row">
        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
          Itens avaliados
        </span>
        <span className="tabular-nums" style={{ color: stats.pendentes === 0 ? 'var(--status-success)' : 'var(--text-secondary)', fontWeight: 600 }}>
          {stats.avaliados}/{stats.total} ({progressPct}%)
          {stats.atencao > 0 ? ` · ${stats.atencao} atenção` : ''}
        </span>
      </div>

      <div className="checklist-progress-bar">
        <div
          className={`checklist-progress-fill ${stats.pendentes === 0 ? 'is-complete' : ''}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Lista unificada das 7 categorias */}
      <div className="checklist-cat-list">
        {checklist.map((cat, catIdx) => {
          const isOpen = Boolean(expandedCategories[catIdx]);
          const catTotal = cat.itens.length;
          const catDone = cat.itens.filter((i) => i.status !== 'pendente').length;
          const catHasAttention = cat.itens.some((i) => i.status === 'atencao');
          const catComplete = catDone === catTotal;

          const countClass = catHasAttention
            ? 'checklist-cat-count warn'
            : catComplete
            ? 'checklist-cat-count done'
            : 'checklist-cat-count';

          return (
            <div key={cat.categoria} className="checklist-cat">
              <div className="checklist-cat-header">
                <button
                  type="button"
                  onClick={() => onToggleCategory(catIdx)}
                  className="checklist-cat-toggle"
                >
                  <i className={`fa-solid ${isOpen ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
                  <span>{cat.categoria}</span>
                  <span className={countClass}>{catDone}/{catTotal}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onMarkCategoryOk(catIdx)}
                  className="btn-cat-ok"
                  title="Marcar todos os itens desta categoria como OK"
                >
                  Tudo OK
                </button>
              </div>

              {isOpen && (
                <div className="checklist-items-body">
                  {cat.itens.map((item, itemIdx) => (
                    <div key={item.descricao} className="checklist-item-row">
                      <span className="checklist-item-desc">{item.descricao}</span>
                      <div className="checklist-status-group">
                        {STATUS_BUTTONS.map((btn) => {
                          const isActive = item.status === btn.value;
                          return (
                            <button
                              key={btn.value}
                              type="button"
                              onClick={() => onSetItemStatus(catIdx, itemIdx, isActive ? 'pendente' : btn.value)}
                              className={`checklist-status-btn ${isActive ? btn.activeClass : ''}`}
                            >
                              <i className={`fa-solid ${btn.icon}`}></i>
                              <span>{btn.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Observações do Checklist */}
      <div className="form-group-field" style={{ marginBottom: 0 }}>
        <label className="form-label-styled">Observações do Checklist (opcional)</label>
        <textarea
          className="input-styled"
          rows="2"
          placeholder="Observações sobre componentes, limpeza ou orientações ao cliente..."
          value={observacoes}
          onChange={(e) => onChangeObservacoes(e.target.value)}
        />
      </div>
    </div>
  );
}
