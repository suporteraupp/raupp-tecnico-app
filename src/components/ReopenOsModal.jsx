import React, { useState, useEffect } from 'react';
import { getPecasBaixadasNaOS } from '../services/supabase/produtosService';

export function ReopenOsModal({ os, onClose, onConfirm }) {
  const [targetStatus, setTargetStatus] = useState('em_atendimento');
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loadingPecas, setLoadingPecas] = useState(true);
  const [pecasBaixadas, setPecasBaixadas] = useState([]);
  const [estornarPecas, setEstornarPecas] = useState(false);

  const osId = os?.id_os_chamados || null;

  useEffect(() => {
    let active = true;
    async function loadPecasOs() {
      if (!osId) {
        setLoadingPecas(false);
        return;
      }
      try {
        const items = await getPecasBaixadasNaOS(osId);
        if (active) {
          setPecasBaixadas(items);
        }
      } catch (err) {
        console.warn('Erro ao consultar peças da OS para estorno:', err);
      } finally {
        if (active) setLoadingPecas(false);
      }
    }
    loadPecasOs();
    return () => {
      active = false;
    };
  }, [osId]);

  if (!os) return null;

  const numOsFormatted = os.numero_os
    ? `OS #${os.numero_os}`
    : `OS #${String(os.id_os_chamados || '').substring(0, 8).toUpperCase()}`;
  const clienteNome = os.parceiro?.nome_principal || os.solicitante_nome || 'Cliente';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const ok = await onConfirm(os, {
        targetStatus,
        motivo,
        estornarPecas: estornarPecas && pecasBaixadas.length > 0
      });
      if (ok) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '470px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title">
            <i className="fa-solid fa-rotate-left" style={{ color: 'var(--warn-text)' }}></i>
            Reabrir {numOsFormatted}
          </h3>
          <button
            type="button"
            className="modal-close-icon"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fechar"
          >
            &times;
          </button>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--text-body)', marginBottom: '14px', lineHeight: 1.45 }}>
          Você está reabrindo o chamado de <strong style={{ color: 'var(--text-primary)' }}>{clienteNome}</strong>. O histórico anterior permanece preservado.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-group-field">
            <label className="form-label-styled">Mover chamado para</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setTargetStatus('em_atendimento')}
                disabled={submitting}
                className={`btn-mobile ${targetStatus === 'em_atendimento' ? 'btn-warn-soft' : 'btn-neutral'}`}
                style={{ flex: 1 }}
              >
                <i className="fa-solid fa-wrench"></i> Em Curso
              </button>
              <button
                type="button"
                onClick={() => setTargetStatus('aberto')}
                disabled={submitting}
                className={`btn-mobile ${targetStatus === 'aberto' ? 'btn-call' : 'btn-neutral'}`}
                style={{ flex: 1 }}
              >
                <i className="fa-solid fa-folder-open"></i> Abertos
              </button>
            </div>
          </div>

          <div
            className="sheet-section-box"
            style={{
              background: estornarPecas ? 'var(--ok-bg)' : 'var(--bg-surface-sub)',
              borderColor: estornarPecas ? 'var(--ok-border)' : 'var(--border-subtle)'
            }}
          >
            {loadingPecas ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-spinner fa-spin" style={{ color: 'var(--accent-text)' }}></i>
                Verificando peças baixadas nesta OS no Kardex...
              </div>
            ) : pecasBaixadas.length > 0 ? (
              <>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    cursor: submitting ? 'default' : 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={estornarPecas}
                    onChange={(e) => setEstornarPecas(e.target.checked)}
                    disabled={submitting}
                    style={{
                      width: '20px',
                      height: '20px',
                      marginTop: '2px',
                      accentColor: '#10b981',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <i className="fa-solid fa-boxes-packing" style={{ color: 'var(--ok-text)', marginRight: '6px' }}></i>
                      Estornar peças desta OS de volta ao estoque
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.35 }}>
                      Marque apenas se fechou por engano ou retirou a peça. Se o item ficou no cliente, deixe desmarcado.
                    </div>
                  </div>
                </label>

                <div
                  style={{
                    marginTop: '8px',
                    paddingTop: '8px',
                    borderTop: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px'
                  }}
                >
                  {pecasBaixadas.map((p) => (
                    <div
                      key={String(p.produtoId)}
                      style={{
                        fontSize: '0.78rem',
                        color: 'var(--text-body)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: 'var(--bg-card)',
                        padding: '6px 10px',
                        borderRadius: '8px'
                      }}
                    >
                      <span>
                        <strong style={{ color: 'var(--ok-text)' }}>{p.quantidade}x</strong> {p.nome}{' '}
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>[{p.codigo}]</span>
                      </span>
                      <span style={{ fontSize: '0.72rem', color: estornarPecas ? 'var(--ok-text)' : 'var(--text-secondary)', fontWeight: 700 }}>
                        {estornarPecas ? `+${p.quantidade} no estoque` : 'Mantido'}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-box-open" style={{ color: 'var(--text-muted)' }}></i>
                Nenhuma peça com baixa pendente no estoque vinculada a esta OS.
              </div>
            )}
          </div>

          <div className="form-group-field">
            <label className="form-label-styled">Motivo da reabertura (opcional)</label>
            <textarea
              className="input-styled"
              rows="2"
              placeholder="Ex.: Defeito retornou, complementar laudo ou ajustar peça..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              disabled={submitting}
            ></textarea>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn-mobile btn-neutral"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1 }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-mobile btn-complete"
              disabled={submitting || loadingPecas}
              style={{ flex: 2 }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Reabrindo...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-rotate-left"></i>{' '}
                  {estornarPecas && pecasBaixadas.length > 0 ? 'Reabrir e Estornar Peças' : 'Confirmar Reabertura'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
