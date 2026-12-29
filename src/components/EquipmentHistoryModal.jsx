import React, { useState, useEffect } from 'react';
import { apiFetchHistoricoEquipamento } from '../services/supabase/chamadosService';
import { parseClosedOsLaudo } from '../domain/chamados/laudoParser';
import { matchesStatus, TAB_STATUS_CONCLUIDO, TAB_STATUS_EM_CURSO } from '../domain/chamados/statusRules';
import { OsChecklistSummary } from './OsChecklistSummary';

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
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '540px' }}
      >
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <div>
            <div className="modal-title">
              <i className="fa-solid fa-clock-rotate-left" style={{ color: 'var(--accent-text)' }}></i>
              Histórico do Equipamento
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              <strong style={{ color: 'var(--text-primary)' }}>{equipamentoLabel || 'Impressora'}</strong>
              {numeroSerie && <span> · Série: <strong style={{ color: 'var(--accent-text)' }}>{numeroSerie}</strong></span>}
            </div>
          </div>

          <button type="button" className="modal-close-icon" onClick={onClose} title="Fechar" aria-label="Fechar">
            &times;
          </button>
        </div>

        <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-secondary)' }}>
              <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: 'var(--primary)' }}></i>
              <p style={{ marginTop: '12px', fontWeight: 500 }}>Carregando histórico do equipamento...</p>
            </div>
          ) : history.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-secondary)' }}>
              <i className="fa-solid fa-clipboard-question fa-3x" style={{ opacity: 0.45 }}></i>
              <p style={{ marginTop: '12px', fontWeight: 500 }}>Nenhum atendimento anterior registrado para este equipamento.</p>
            </div>
          ) : (
            history.map((osItem) => {
              const numOs = osItem.numero_os ? `OS #${osItem.numero_os}` : `OS #${String(osItem.id_os_chamados || '').substring(0, 8).toUpperCase()}`;
              const rawDate = osItem.data_abertura || osItem.data_fechamento || osItem.updated_at || osItem.created_at;
              const parsedDate = rawDate ? new Date(rawDate) : null;
              const dateStr = parsedDate && !Number.isNaN(parsedDate.getTime())
                ? parsedDate.toLocaleDateString('pt-BR')
                : 'Data não informada';

              const {
                laudoPrincipal,
                pecas,
                contadores,
                assinaturaSrc: validSignatureSrc
              } = parseClosedOsLaudo(osItem.laudo_tecnico, osItem.medidor_atendimento);

              const isConcluido = matchesStatus(osItem.status_chamado, TAB_STATUS_CONCLUIDO);
              const isEmCurso = matchesStatus(osItem.status_chamado, TAB_STATUS_EM_CURSO);

              const statusTone = isConcluido
                ? { text: 'var(--ok-text)', bg: 'var(--ok-bg)', border: 'var(--ok-border)', stripe: 'var(--success)' }
                : isEmCurso
                  ? { text: 'var(--warn-text)', bg: 'var(--warn-bg)', border: 'var(--warn-border)', stripe: 'var(--warning)' }
                  : { text: 'var(--accent-text)', bg: 'var(--accent-soft)', border: 'var(--accent-border)', stripe: 'var(--primary)' };
              const statusLabel = isConcluido ? 'Concluído' : isEmCurso ? 'Em Atendimento' : 'Aberto';

              return (
                <div
                  key={osItem.id_os_chamados}
                  style={{
                    background: 'var(--bg-surface-sub)',
                    border: '1px solid var(--border-subtle)',
                    borderLeft: `4px solid ${statusTone.stripe}`,
                    borderRadius: '14px',
                    padding: '12px 14px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <span className="os-tag" style={{ fontSize: '0.78rem' }}>{numOs}</span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        <i className="fa-regular fa-calendar" style={{ marginRight: '4px' }}></i>
                        {dateStr}
                      </span>
                    </div>

                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '8px',
                        background: statusTone.bg,
                        color: statusTone.text,
                        border: `1px solid ${statusTone.border}`
                      }}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.84rem', color: 'var(--text-body)', marginBottom: '6px', lineHeight: 1.45 }}>
                    <strong style={{ color: 'var(--accent-text)' }}>Problema:</strong> {osItem.descricao_problema || 'Não informado'}
                  </div>

                  {osItem.tecnico_nome && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-user-gear" style={{ color: 'var(--accent-text)' }}></i>
                      <span>
                        {isConcluido ? 'Finalizado por:' : 'Técnico:'}{' '}
                        <strong style={{ color: 'var(--text-primary)' }}>{osItem.tecnico_nome}</strong>
                      </span>
                    </div>
                  )}

                  {(laudoPrincipal || pecas.length > 0 || contadores || validSignatureSrc) && (
                    <div
                      style={{
                        fontSize: '0.82rem',
                        background: 'var(--ok-bg)',
                        border: '1px solid var(--ok-border)',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        marginTop: '6px'
                      }}
                    >
                      <strong style={{ color: 'var(--ok-text)', fontSize: '0.72rem', display: 'block', textTransform: 'uppercase', marginBottom: '3px' }}>
                        Laudo Técnico Anterior:
                      </strong>
                      {laudoPrincipal && (
                        <span style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap', display: 'block' }}>{laudoPrincipal}</span>
                      )}
                      {pecas.length > 0 && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-body)', marginTop: '6px' }}>
                          <strong style={{ color: 'var(--accent-text)' }}>Peças:</strong> {pecas.join('; ')}
                        </div>
                      )}
                      {contadores && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--accent-text)', marginTop: '4px', fontWeight: 600 }}>
                          {contadores}
                        </div>
                      )}

                      {validSignatureSrc && (
                        <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed var(--ok-border)' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--accent-text)', display: 'block', marginBottom: '4px' }}>Assinatura Coletada:</span>
                          <div style={{ background: '#ffffff', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '4px 8px', display: 'inline-block' }}>
                            <img src={validSignatureSrc} alt="Assinatura" style={{ maxHeight: '45px', display: 'block' }} />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {osItem.checklist_atendimento && (
                    <OsChecklistSummary checklistData={osItem.checklist_atendimento} />
                  )}
                </div>
              );
            })
          )}
        </div>

        <div style={{ marginTop: '18px', textAlign: 'right' }}>
          <button
            type="button"
            className="btn-mobile btn-call"
            onClick={onClose}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Fechar Histórico
          </button>
        </div>
      </div>
    </div>
  );
}
