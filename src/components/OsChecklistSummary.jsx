import React, { useState } from 'react';
import { getChecklistStats, CHECKLIST_STATUS_LABELS } from '../domain/chamados/checklistTemplate';

export function OsChecklistSummary({ checklistData }) {
  const [expanded, setExpanded] = useState(false);

  if (!checklistData || !Array.isArray(checklistData.checklist) || checklistData.checklist.length === 0) {
    return null;
  }

  const stats = getChecklistStats(checklistData.checklist);

  return (
    <div className="checklist-summary-box">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div className="meta-line" style={{ fontSize: '0.78rem' }}>
          <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>Checklist Técnico</span>
          <span className="meta-sep">·</span>
          <span style={{ color: 'var(--status-success)' }}>OK: {stats.ok}</span>
          {stats.atencao > 0 && (
            <>
              <span className="meta-sep">·</span>
              <span style={{ color: 'var(--status-warning)' }}>Atenção: {stats.atencao}</span>
            </>
          )}
          {stats.na > 0 && (
            <>
              <span className="meta-sep">·</span>
              <span>N/A: {stats.na}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="btn-text-toggle"
          style={{ minHeight: '30px', padding: '3px 9px', fontSize: '0.74rem' }}
        >
          {expanded ? 'Ocultar' : 'Ver itens'}
        </button>
      </div>

      {expanded && (
        <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {checklistData.checklist.map((cat) => (
            <div key={cat.categoria} style={{ fontSize: '0.78rem' }}>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                {cat.categoria}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {(cat.itens || []).map((item) => {
                  const statusColor =
                    item.status === 'ok'
                      ? 'var(--status-success)'
                      : item.status === 'atencao'
                      ? 'var(--status-warning)'
                      : item.status === 'na'
                      ? 'var(--text-muted)'
                      : 'var(--status-danger)';
                  const statusLabel = CHECKLIST_STATUS_LABELS[item.status] || item.status;

                  return (
                    <div
                      key={item.descricao}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '12px',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      <span>{item.descricao}</span>
                      <span style={{ color: statusColor, fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {statusLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {checklistData.observacoes && (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
              <strong style={{ color: 'var(--text-secondary)' }}>Observações: </strong>
              {checklistData.observacoes}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
