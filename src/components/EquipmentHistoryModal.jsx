import React, { useState, useEffect } from 'react';
import { apiFetchHistoricoEquipamento } from '../services/supabase/chamadosService';
import { OsChecklistSummary } from './OsChecklistSummary';

const isSafeImageSrc = (src) => {
  if (!src || typeof src !== 'string') return false;
  return src.startsWith('data:image/') || src.startsWith('https://');
};

export function EquipmentHistoryModal({ equipamentoId, equipamentoLabel, numeroSerie, onClose }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        setLoading(true);
        const data = await apiFetchHistoricoEquipamento(equipamentoId);
        if (active) {
          setHistory(data);
        }
      } catch (err) {
        console.error('Erro ao carregar histórico do equipamento:', err);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadHistory();
    return () => {
      active = false;
    };
  }, [equipamentoId]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">Histórico do Equipamento</h3>
            <p className="modal-subtitle">
              {equipamentoLabel || 'Impressora'}
              {numeroSerie ? ` · Série ${numeroSerie}` : ''}
            </p>
          </div>
          <button type="button" className="modal-close-icon" onClick={onClose} aria-label="Fechar">
            &times;
          </button>
        </div>

        <div className="modal-body">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '36px 0', color: 'var(--text-secondary)' }}>
              <i className="fa-solid fa-spinner fa-spin fa-lg" style={{ color: 'var(--brand-blue)' }}></i>
              <p style={{ marginTop: '10px', fontSize: '0.86rem' }}>Carregando histórico...</p>
            </div>
          ) : history.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px 0', color: 'var(--text-secondary)' }}>
              <p style={{ fontSize: '0.88rem' }}>Nenhum atendimento anterior registrado para este equipamento.</p>
            </div>
          ) : (
            <div className="history-list">
              {history.map((osItem) => {
                const numOs = osItem.numero_os
                  ? `OS #${osItem.numero_os}`
                  : `OS #${String(osItem.id_os_chamados || '').substring(0, 8).toUpperCase()}`;
                const dateStr = osItem.created_at
                  ? new Date(osItem.created_at).toLocaleDateString('pt-BR')
                  : 'Data não informada';

                let laudoTexto = osItem.laudo_tecnico || '';
                let laudoAssinatura = null;
                if (laudoTexto.includes('---ASSINATURA---')) {
                  const parts = laudoTexto.split('---ASSINATURA---');
                  laudoTexto = parts[0].trim();
                  laudoAssinatura = parts[1] ? parts[1].trim() : null;
                }

                const validSignatureSrc = isSafeImageSrc(laudoAssinatura) ? laudoAssinatura : null;

                const statusColor =
                  osItem.status_chamado === 'concluido'
                    ? 'var(--status-success)'
                    : osItem.status_chamado === 'em_atendimento'
                    ? 'var(--status-warning)'
                    : 'var(--brand-blue)';

                const statusLabel =
                  osItem.status_chamado === 'concluido'
                    ? 'Concluído'
                    : osItem.status_chamado === 'em_atendimento'
                    ? 'Em Atendimento'
                    : 'Aberto';

                return (
                  <div key={osItem.id_os_chamados} className="history-item">
                    <div className="meta-line" style={{ marginBottom: '8px' }}>
                      <span className="meta-os-num">{numOs}</span>
                      <span className="meta-sep">·</span>
                      <span>{dateStr}</span>
                      <span className="meta-sep">·</span>
                      <span style={{ color: statusColor }}>{statusLabel}</span>
                    </div>

                    <p style={{ fontSize: '0.84rem', color: 'var(--text-primary)', marginBottom: laudoTexto ? '8px' : 0 }}>
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Problema: </span>
                      {osItem.descricao_problema}
                    </p>

                    {laudoTexto && (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--status-success)', textTransform: 'uppercase', marginBottom: '4px' }}>
                          Laudo Técnico
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{laudoTexto}</div>

                        {validSignatureSrc && (
                          <div className="signature-preview-wrap">
                            <span className="signature-preview-label">Assinatura Coletada</span>
                            <div className="signature-preview-img-box">
                              <img src={validSignatureSrc} alt="Assinatura" style={{ maxHeight: '45px' }} />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {osItem.checklist_atendimento && (
                      <div style={{ marginTop: '8px' }}>
                        <OsChecklistSummary checklistData={osItem.checklist_atendimento} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-mobile btn-secondary" onClick={onClose} style={{ width: '100%' }}>
            Fechar Histórico
          </button>
        </div>
      </div>
    </div>
  );
}
