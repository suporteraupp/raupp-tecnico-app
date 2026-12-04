import React from 'react';
import { getChecklistStats } from '../domain/chamados/checklistTemplate';

const STATUS_BUTTONS = [
  {
    value: 'ok',
    label: 'OK',
    icon: 'fa-check',
    activeBg: 'rgba(16, 185, 129, 0.22)',
    activeBorder: 'rgba(16, 185, 129, 0.55)',
    activeColor: '#34d399'
  },
  {
    value: 'atencao',
    label: 'Atenção',
    icon: 'fa-triangle-exclamation',
    activeBg: 'rgba(245, 158, 11, 0.22)',
    activeBorder: 'rgba(245, 158, 11, 0.55)',
    activeColor: '#fbbf24'
  },
  {
    value: 'na',
    label: 'N/A',
    icon: 'fa-minus',
    activeBg: 'rgba(148, 163, 184, 0.22)',
    activeBorder: 'rgba(148, 163, 184, 0.5)',
    activeColor: '#cbd5e1'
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
    <div
      className="form-group-field"
      style={{
        background: 'rgba(255, 255, 255, 0.03)',
        padding: '12px',
        borderRadius: '12px',
        border: '1px solid rgba(255, 255, 255, 0.08)'
      }}
    >
      {/* Cabeçalho + Progresso */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
        <label className="form-label-styled" style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
          <i className="fa-solid fa-list-check" style={{ color: '#38bdf8' }}></i>
          Checklist Técnico *
        </label>

        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            padding: '2px 9px',
            borderRadius: '10px',
            background: stats.pendentes === 0 ? 'rgba(16, 185, 129, 0.18)' : 'rgba(56, 189, 248, 0.14)',
            color: stats.pendentes === 0 ? '#34d399' : '#38bdf8',
            border: `1px solid ${stats.pendentes === 0 ? 'rgba(16, 185, 129, 0.4)' : 'rgba(56, 189, 248, 0.3)'}`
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
          background: 'rgba(148, 163, 184, 0.15)',
          borderRadius: '4px',
          overflow: 'hidden',
          marginBottom: '10px'
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: '100%',
            background: stats.pendentes === 0
              ? 'linear-gradient(90deg, #10b981, #34d399)'
              : 'linear-gradient(90deg, #0284c7, #38bdf8)',
            transition: 'width 0.25s ease'
          }}
        />
      </div>

      {/* Resumo de contadores */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px', fontSize: '0.7rem', fontWeight: 700 }}>
        <span style={{ color: '#34d399', background: 'rgba(16, 185, 129, 0.12)', padding: '2px 7px', borderRadius: '6px' }}>
          OK: {stats.ok}
        </span>
        {stats.atencao > 0 && (
          <span style={{ color: '#fbbf24', background: 'rgba(245, 158, 11, 0.14)', padding: '2px 7px', borderRadius: '6px' }}>
            Atenção: {stats.atencao}
          </span>
        )}
        {stats.na > 0 && (
          <span style={{ color: '#cbd5e1', background: 'rgba(148, 163, 184, 0.14)', padding: '2px 7px', borderRadius: '6px' }}>
            N/A: {stats.na}
          </span>
        )}
        {stats.pendentes > 0 && (
          <span style={{ color: '#f87171', background: 'rgba(239, 68, 68, 0.14)', padding: '2px 7px', borderRadius: '6px' }}>
            Pendentes: {stats.pendentes}
          </span>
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
                background: 'rgba(15, 23, 42, 0.65)',
                border: `1px solid ${
                  catHasAttention
                    ? 'rgba(245, 158, 11, 0.35)'
                    : catComplete
                    ? 'rgba(16, 185, 129, 0.32)'
                    : 'rgba(255, 255, 255, 0.08)'
                }`,
                borderRadius: '10px',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  padding: '9px 10px',
                  background: 'rgba(255, 255, 255, 0.025)'
                }}
              >
                <button
                  type="button"
                  onClick={() => onToggleCategory(catIdx)}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'none',
                    border: 'none',
                    color: '#f8fafc',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textAlign: 'left',
                    padding: 0
                  }}
                >
                  <i
                    className={`fa-solid ${isOpen ? 'fa-chevron-down' : 'fa-chevron-right'}`}
                    style={{ color: '#38bdf8', fontSize: '0.72rem', width: '12px' }}
                  ></i>
                  <span>{cat.categoria}</span>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: '8px',
                      background: catComplete ? 'rgba(16, 185, 129, 0.18)' : 'rgba(255, 255, 255, 0.08)',
                      color: catComplete ? '#34d399' : '#94a3b8'
                    }}
                  >
                    {catDone}/{catTotal}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onMarkCategoryOk(catIdx)}
                  title="Marcar todos os itens desta categoria como OK"
                  style={{
                    background: 'rgba(16, 185, 129, 0.14)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    color: '#34d399',
                    padding: '3px 8px',
                    borderRadius: '8px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <i className="fa-solid fa-check-double" style={{ marginRight: '4px' }}></i>
                  Tudo OK
                </button>
              </div>

              {isOpen && (
                <div
                  style={{
                    padding: '8px 10px',
                    borderTop: '1px solid rgba(255, 255, 255, 0.06)',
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
                        padding: '8px',
                        borderRadius: '8px',
                        background: 'rgba(255, 255, 255, 0.025)',
                        border: '1px solid rgba(255, 255, 255, 0.05)'
                      }}
                    >
                      <span style={{ fontSize: '0.8rem', color: '#e2e8f0', fontWeight: 500, lineHeight: 1.3 }}>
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
                                padding: '5px 8px',
                                borderRadius: '7px',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                                background: isActive ? btn.activeBg : 'rgba(255, 255, 255, 0.04)',
                                border: `1px solid ${isActive ? btn.activeBorder : 'rgba(255, 255, 255, 0.08)'}`,
                                color: isActive ? btn.activeColor : '#94a3b8',
                                transition: 'all 0.15s ease'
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
        <label className="form-label-styled" style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
          Observações do Checklist
        </label>
        <textarea
          className="input-styled"
          rows="2"
          placeholder="Observações adicionais sobre componentes, limpeza ou orientações..."
          value={observacoes}
          onChange={(e) => onChangeObservacoes(e.target.value)}
          style={{ fontSize: '0.82rem' }}
        />
      </div>
    </div>
  );
}
