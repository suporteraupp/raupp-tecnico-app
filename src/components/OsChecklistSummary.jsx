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
        borderRadius: '12px',
        background: 'var(--accent-soft)',
        border: '1px solid var(--accent-border)'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div className="meta-inline-row">
          <strong style={{ color: 'var(--accent-text)', fontSize: '0.78rem' }}>
            <i className="fa-solid fa-list-check" style={{ marginRight: '5px' }}></i>
            Checklist
          </strong>
          <span className="meta-sep">·</span>
          <span style={{ fontWeight: 700, color: 'var(--ok-text)' }}>OK: {stats.ok}</span>
          {stats.atencao > 0 && (
            <>
              <span className="meta-sep">·</span>
              <span style={{ fontWeight: 700, color: 'var(--warn-text)' }}>Atenção: {stats.atencao}</span>
            </>
          )}
          {stats.na > 0 && (
            <>
              <span className="meta-sep">·</span>
              <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>N/A: {stats.na}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="btn-expand-toggle"
          aria-expanded={expanded}
          style={{ minHeight: '34px', padding: '4px 10px', fontSize: '0.74rem' }}
        >
          {expanded ? 'Ocultar' : 'Ver itens'}
        </button>
      </div>

      {expanded && (
        <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {checklistData.checklist.map((cat) => (
            <div key={cat.categoria} style={{ fontSize: '0.78rem' }}>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '3px' }}>{cat.categoria}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', paddingLeft: '6px' }}>
                {(cat.itens || []).map((item) => {
                  const statusColor =
                    item.status === 'ok'
                      ? 'var(--ok-text)'
                      : item.status === 'atencao'
                      ? 'var(--warn-text)'
                      : item.status === 'na'
                      ? 'var(--text-secondary)'
                      : 'var(--danger-text)';
                  const statusLabel = CHECKLIST_STATUS_LABELS[item.status] || item.status;

                  return (
                    <div key={item.descricao} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', color: 'var(--text-body)' }}>
                      <span>{item.descricao}</span>
                      <span style={{ color: statusColor, fontWeight: 700, whiteSpace: 'nowrap' }}>{statusLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {checklistData.observacoes && (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-body)', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
              <strong style={{ color: 'var(--text-secondary)' }}>Obs.:</strong> {checklistData.observacoes}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
