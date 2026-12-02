import React, { useState } from 'react';
import { getChecklistStats, CHECKLIST_STATUS_LABELS } from '../domain/chamados/checklistTemplate';

export function OsChecklistSummary({ checklistData }) {
  const [expanded, setExpanded] = useState(false);

  if (!checklistData || !Array.isArray(checklistData.checklist) || checklistData.checklist.length === 0) {
    return null;
  }

  const stats = getChecklistStats(checklistData.checklist);

  return (
    <div
      style={{
        marginTop: '10px',
        padding: '10px 12px',
        borderRadius: '10px',
        background: 'rgba(56, 189, 248, 0.06)',
        border: '1px solid rgba(56, 189, 248, 0.22)'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <strong style={{ color: '#38bdf8', fontSize: '0.74rem', textTransform: 'uppercase' }}>
            <i className="fa-solid fa-list-check" style={{ marginRight: '5px' }}></i>
            Checklist Técnico
          </strong>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#34d399', background: 'rgba(16, 185, 129, 0.14)', padding: '1px 7px', borderRadius: '8px' }}>
            OK: {stats.ok}
          </span>
          {stats.atencao > 0 && (
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#fbbf24', background: 'rgba(245, 158, 11, 0.16)', padding: '1px 7px', borderRadius: '8px' }}>
              Atenção: {stats.atencao}
            </span>
          )}
          {stats.na > 0 && (
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#cbd5e1', background: 'rgba(148, 163, 184, 0.16)', padding: '1px 7px', borderRadius: '8px' }}>
              N/A: {stats.na}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          style={{
            background: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            color: '#38bdf8',
            padding: '2px 8px',
            borderRadius: '8px',
            fontSize: '0.7rem',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          {expanded ? 'Ocultar' : 'Ver itens'}
        </button>
      </div>

      {expanded && (
        <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {checklistData.checklist.map((cat) => (
            <div key={cat.categoria} style={{ fontSize: '0.76rem' }}>
              <div style={{ fontWeight: 700, color: '#e2e8f0', marginBottom: '3px' }}>{cat.categoria}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', paddingLeft: '6px' }}>
                {(cat.itens || []).map((item) => {
                  const statusColor =
                    item.status === 'ok'
                      ? '#34d399'
                      : item.status === 'atencao'
                      ? '#fbbf24'
                      : item.status === 'na'
                      ? '#94a3b8'
                      : '#f87171';
                  const statusLabel = CHECKLIST_STATUS_LABELS[item.status] || item.status;

                  return (
                    <div key={item.descricao} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', color: '#cbd5e1' }}>
                      <span>{item.descricao}</span>
                      <span style={{ color: statusColor, fontWeight: 700, whiteSpace: 'nowrap' }}>{statusLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {checklistData.observacoes && (
            <div style={{ fontSize: '0.76rem', color: '#e2e8f0', paddingTop: '6px', borderTop: '1px dashed rgba(255, 255, 255, 0.1)' }}>
              <strong style={{ color: '#94a3b8' }}>Obs.:</strong> {checklistData.observacoes}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
