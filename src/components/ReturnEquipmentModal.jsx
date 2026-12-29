import React, { useEffect, useMemo, useState } from 'react';
import { apiFetchEquipamentosForaDeEstoque } from '../services/supabase/equipamentosService';

export function ReturnEquipmentModal({
  initialEquipment = null,
  onClose,
  onConfirm,
  showToast
}) {
  const [equipments, setEquipments] = useState([]);
  const [loadingList, setLoadingList] = useState(!initialEquipment);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(
    initialEquipment?.id ? String(initialEquipment.id) : ''
  );
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialEquipment) return;
    let active = true;
    async function load() {
      try {
        const list = await apiFetchEquipamentosForaDeEstoque();
        if (active) setEquipments(list);
      } catch (err) {
        if (active && showToast) {
          showToast(err.message || 'Erro ao carregar equipamentos fora do estoque.', 'error');
        }
      } finally {
        if (active) setLoadingList(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [initialEquipment, showToast]);

  const filteredList = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return equipments;
    return equipments.filter((eq) => {
      const hay = `${eq.patrimonio} ${eq.numeroSerie} ${eq.nome} ${eq.status}`.toLowerCase();
      return hay.includes(term);
    });
  }, [equipments, search]);

  const activeEquip = useMemo(() => {
    if (initialEquipment) return initialEquipment;
    return equipments.find((eq) => String(eq.id) === String(selectedId)) || null;
  }, [initialEquipment, equipments, selectedId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeEquip?.id || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onConfirm({
        equipamentoId: activeEquip.id,
        equipamentoLabel: activeEquip.fullLabel || activeEquip.nome || `ID ${activeEquip.id}`,
        motivo: motivo.trim(),
        ordemServicoId: activeEquip.ordemServicoId || null
      });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '470px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-warehouse" style={{ color: 'var(--ok-text)' }}></i>
            Devolver Equipamento ao Estoque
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

        <p style={{ fontSize: '0.84rem', color: 'var(--text-body)', marginBottom: '14px', lineHeight: 1.48 }}>
          A máquina voltará para o status <strong style={{ color: 'var(--ok-text)' }}>Disponível</strong> no estoque, será desvinculada do local/contrato ativo e terá a retirada registrada no histórico.
        </p>

        <form onSubmit={handleSubmit}>
          {initialEquipment ? (
            <div
              style={{
                background: 'var(--ok-bg)',
                border: '1px solid var(--ok-border)',
                borderRadius: '10px',
                padding: '10px 12px',
                marginBottom: '14px',
                fontSize: '0.84rem',
                color: 'var(--text-primary)'
              }}
            >
              <div style={{ fontSize: '0.72rem', color: 'var(--ok-text)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '3px' }}>
                Equipamento selecionado
              </div>
              <strong>{initialEquipment.fullLabel || initialEquipment.nome}</strong>
            </div>
          ) : (
            <div className="form-group-field" style={{ marginBottom: '14px' }}>
              <label className="form-label-styled">
                Buscar por patrimônio, série ou modelo ({equipments.length} fora do estoque)
              </label>
              <input
                type="text"
                className="input-styled"
                placeholder="Ex: 534 ou Lexmark..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                disabled={loadingList || submitting}
                style={{ marginBottom: '8px' }}
              />

              {loadingList ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', padding: '12px 0', textAlign: 'center' }}>
                  <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '6px', color: 'var(--accent-text)' }}></i>
                  Carregando equipamentos...
                </div>
              ) : (
                <select
                  className="input-styled"
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  disabled={submitting}
                  required
                >
                  <option value="">
                    -- Selecionar equipamento ({filteredList.length}) --
                  </option>
                  {filteredList.map((eq) => (
                    <option key={eq.id} value={String(eq.id)}>
                      {eq.fullLabel} [{eq.status}]
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="form-group-field" style={{ marginBottom: '16px' }}>
            <label className="form-label-styled">Motivo / Observação (opcional)</label>
            <input
              type="text"
              className="input-styled"
              placeholder="Ex: Retorno de teste / Retirada de backup..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              disabled={submitting}
            />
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
              disabled={submitting || !activeEquip?.id}
              style={{
                flex: 2,
                opacity: !activeEquip?.id ? 0.55 : 1
              }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Devolvendo...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-warehouse"></i> Confirmar Devolução
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
