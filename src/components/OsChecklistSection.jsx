import React from 'react';
import { getChecklistStats } from '../domain/chamados/checklistTemplate';

const STATUS_BUTTONS = [
  {
    value: 'ok',
    label: 'OK',
    icon: 'fa-check',
    activeBg: 'var(--ok-bg)',
    activeBorder: 'var(--ok-border)',
    activeColor: 'var(--ok-text)'
  },
  {
    value: 'atencao',
    label: 'Atenção',
    icon: 'fa-triangle-exclamation',
    activeBg: 'var(--warn-bg)',
    activeBorder: 'var(--warn-border)',
    activeColor: 'var(--warn-text)'
  },
  {
    value: 'na',
    label: 'N/A',
    icon: 'fa-minus',
    activeBg: 'var(--bg-surface-soft)',
    activeBorder: 'var(--border-strong)',
    activeColor: 'var(--text-primary)'
  }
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
    <div className="sheet-section-box">
      {/* Cabeçalho + Progresso */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
        <label className="form-label-styled" style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
          <i className="fa-solid fa-list-check" style={{ color: 'var(--accent-text)' }}></i>
          Checklist Técnico *
        </label>

        <span
          className="tabular-nums"
          style={{
            fontSize: '0.76rem',
            fontWeight: 800,
            color: stats.pendentes === 0 ? 'var(--ok-text)' : 'var(--accent-text)'
          }}
        >
          {stats.avaliados}/{stats.total} avaliados ({progressPct}%)
        </span>
      </div>

      {/* Barra de Progresso */}
      <div
        style={{
          width: '100%',
          height: '6px',
          background: 'var(--bg-surface-soft)',
          borderRadius: '4px',
          overflow: 'hidden',
          marginBottom: '10px'
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: '100%',
            background: stats.pendentes === 0 ? 'var(--prio-baixa)' : 'var(--raupp-blue-primary)',
            transition: 'width 0.2s ease'
          }}
        />
      </div>

      {/* Resumo inline de contadores */}
      <div className="meta-inline-row" style={{ marginBottom: '10px', fontSize: '0.74rem', fontWeight: 700 }}>
        <span style={{ color: 'var(--ok-text)' }}>OK: {stats.ok}</span>
        {stats.atencao > 0 && (
          <>
            <span className="meta-sep">·</span>
            <span style={{ color: 'var(--warn-text)' }}>Atenção: {stats.atencao}</span>
          </>
        )}
        {stats.na > 0 && (
          <>
            <span className="meta-sep">·</span>
            <span style={{ color: 'var(--text-secondary)' }}>N/A: {stats.na}</span>
          </>
        )}
        {stats.pendentes > 0 && (
          <>
            <span className="meta-sep">·</span>
            <span style={{ color: 'var(--danger-text)' }}>Pendentes: {stats.pendentes}</span>
          </>
        )}
      </div>

      {/* Acordeão das 7 Categorias */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {checklist.map((cat, catIdx) => {
          const isOpen = Boolean(expandedCategories[catIdx]);
          const catTotal = cat.itens.length;
          const catDone = cat.itens.filter((i) => i.status !== 'pendente').length;
          const catHasAttention = cat.itens.some((i) => i.status === 'atencao');
          const catComplete = catDone === catTotal;

          return (
            <div
              key={cat.categoria}
              style={{
                background: 'var(--bg-card)',
                border: `1px solid ${
                  catHasAttention
                    ? 'var(--warn-border)'
                    : catComplete
                    ? 'var(--ok-border)'
                    : 'var(--border-subtle)'
                }`,
                borderRadius: '12px',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '8px 10px',
                  minHeight: '46px'
                }}
              >
                <button
                  type="button"
                  onClick={() => onToggleCategory(catIdx)}
                  style={{
                    flex: 1,
                    minHeight: '36px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    fontFamily: 'inherit',
                    cursor: 'pointer',
                    textAlign: 'left',
                    padding: 0
                  }}
                >
                  <i
                    className={`fa-solid ${isOpen ? 'fa-chevron-down' : 'fa-chevron-right'}`}
                    style={{ color: 'var(--accent-text)', fontSize: '0.74rem', width: '12px' }}
                  ></i>
                  <span>{cat.categoria}</span>
                  <span
                    className="tabular-nums"
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      color: catComplete ? 'var(--ok-text)' : 'var(--text-secondary)'
                    }}
                  >
                    {catDone}/{catTotal}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onMarkCategoryOk(catIdx)}
                  title="Marcar todos os itens desta categoria como OK"
                  className="btn-mobile btn-wats"
                  style={{ minHeight: '36px', padding: '5px 10px', fontSize: '0.72rem' }}
                >
                  <i className="fa-solid fa-check-double"></i>
                  Tudo OK
                </button>
              </div>

              {isOpen && (
                <div
                  style={{
                    padding: '10px',
                    borderTop: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  {cat.itens.map((item, itemIdx) => (
                    <div
                      key={item.descricao}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        background: 'var(--bg-surface-sub)',
                        border: '1px solid var(--border-subtle)'
                      }}
                    >
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-body)', fontWeight: 600, lineHeight: 1.35 }}>
                        {item.descricao}
                      </span>

                      <div style={{ display: 'flex', gap: '6px' }}>
                        {STATUS_BUTTONS.map((btn) => {
                          const isActive = item.status === btn.value;
                          return (
                            <button
                              key={btn.value}
                              type="button"
                              onClick={() => onSetItemStatus(catIdx, itemIdx, isActive ? 'pendente' : btn.value)}
                              style={{
                                flex: 1,
                                minHeight: '38px',
                                padding: '6px 8px',
                                borderRadius: '8px',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                fontFamily: 'inherit',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                                background: isActive ? btn.activeBg : 'var(--bg-card)',
                                border: `1px solid ${isActive ? btn.activeBorder : 'var(--border-subtle)'}`,
                                color: isActive ? btn.activeColor : 'var(--text-secondary)',
                                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease'
                              }}
                            >
                              <i className={`fa-solid ${btn.icon}`}></i>
                              {btn.label}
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
      <div style={{ marginTop: '10px' }}>
        <label className="form-label-styled" style={{ fontSize: '0.76rem', marginBottom: '4px' }}>
          Observações do Checklist
        </label>
        <textarea
          className="input-styled"
          rows="2"
          placeholder="Observações adicionais sobre componentes, limpeza ou orientações..."
          value={observacoes}
          onChange={(e) => onChangeObservacoes(e.target.value)}
          style={{ fontSize: '0.84rem' }}
        />
      </div>
    </div>
  );
}
