import React, { useEffect, useMemo, useState } from 'react';
import { apiFetchEquipamentosParaInstalacao } from '../services/supabase/equipamentosService';
import { apiFetchClientSwapContext } from '../services/supabase/remessasService';

export function AssignEquipmentModal({
  parceiro,
  tecnicoNome = '',
  usuarioId = null,
  onClose,
  onConfirm,
  showToast
}) {
  const parceiroId = parceiro?.id_parceiros ?? parceiro?.id ?? null;

  const [equipments, setEquipments] = useState([]);
  const [loadingEquipments, setLoadingEquipments] = useState(true);
  const [contratos, setContratos] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedEqId, setSelectedEqId] = useState('');
  const [localizacaoId, setLocalizacaoId] = useState(
    parceiro?.localizacoes?.[0]?.id_parceiros_localizacao
      ? String(parceiro.localizacoes[0].id_parceiros_localizacao)
      : ''
  );
  const [contratoId, setContratoId] = useState('');
  const [contadorLeitura, setContadorLeitura] = useState('');
  const [enderecoIp, setEnderecoIp] = useState('');
  const [setor, setSetor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [eqList, clientCtx] = await Promise.all([
          apiFetchEquipamentosParaInstalacao({ includeManutencao: true }),
          apiFetchClientSwapContext(parceiroId)
        ]);
        if (!active) return;
        setEquipments(eqList);
        const conts = clientCtx.contratos || [];
        setContratos(conts);
        if (conts.length > 0) {
          const ativo = conts.find((c) => {
            const st = String(c.status || '').toLowerCase();
            return !st || st.includes('ativ') || st.includes('vig');
          });
          setContratoId(String((ativo || conts[0]).id_contratos));
        }
      } catch (err) {
        if (active && showToast) {
          showToast(err.message || 'Erro ao carregar máquinas disponíveis/em manutenção.', 'error');
        }
      } finally {
        if (active) setLoadingEquipments(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [parceiroId, showToast]);

  const filteredList = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return equipments;
    return equipments.filter((eq) => {
      const hay = `${eq.numeroSerie} ${eq.patrimonio} ${eq.nome} ${eq.status}`.toLowerCase();
      return hay.includes(term);
    });
  }, [equipments, search]);

  const selectedEquip = useMemo(
    () => equipments.find((eq) => String(eq.id) === String(selectedEqId)) || null,
    [equipments, selectedEqId]
  );

  const isMaintenanceReturn = String(selectedEquip?.status || '').toLowerCase().includes('manuten');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEquip || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onConfirm({
        parceiro,
        equipamento: selectedEquip,
        localizacaoId: localizacaoId || null,
        contratoId: contratoId || null,
        enderecoIp: enderecoIp.trim(),
        setor: setor.trim(),
        contadorLeitura: contadorLeitura !== '' ? parseInt(contadorLeitura, 10) : 0,
        motivo: motivo.trim(),
        tecnicoNome,
        usuarioId
      });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '490px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-print" style={{ color: 'var(--accent-text)' }}></i>
            Instalar / Retornar Máquina
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting} aria-label="Fechar">
            &times;
          </button>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--text-body)', marginBottom: '14px', lineHeight: 1.48 }}>
          Vincule uma impressora (<strong style={{ color: 'var(--ok-text)' }}>Disponível</strong> ou <strong style={{ color: 'var(--warn-text)' }}>Em Manutenção</strong>) de volta para <strong style={{ color: 'var(--text-primary)' }}>{parceiro?.nome_principal}</strong>, atualizando o contrato e o histórico automaticamente.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-group-field">
            <label className="form-label-styled">
              Buscar por série, patrimônio ou modelo ({equipments.length} disponível/manutenção) *
            </label>
            <input
              type="text"
              className="input-styled"
              placeholder="Ex: BRBSQCF02V, 534 ou HP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              disabled={loadingEquipments || submitting}
              style={{ marginBottom: '8px' }}
            />

            {loadingEquipments ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', padding: '10px 0', textAlign: 'center' }}>
                <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '6px', color: 'var(--accent-text)' }}></i>
                Carregando equipamentos...
              </div>
            ) : (
              <select
                className="input-styled"
                value={selectedEqId}
                onChange={(e) => setSelectedEqId(e.target.value)}
                disabled={submitting}
                required
              >
                <option value="">-- Selecionar impressora ({filteredList.length}) --</option>
                {filteredList.map((eq) => (
                  <option key={eq.id} value={String(eq.id)}>
                    {eq.fullLabel} [{eq.status}]
                  </option>
                ))}
              </select>
            )}

            {selectedEquip && (
              <div style={{ fontSize: '0.78rem', color: isMaintenanceReturn ? 'var(--warn-text)' : 'var(--ok-text)', marginTop: '6px' }}>
                <i className={`fa-solid ${isMaintenanceReturn ? 'fa-screwdriver-wrench' : 'fa-circle-check'}`} style={{ marginRight: '5px' }}></i>
                Tipo registrado: <strong>{isMaintenanceReturn ? 'Retorno de Manutenção' : 'Instalação'}</strong>
              </div>
            )}
          </div>

          <div className="form-row-responsive">
            {(parceiro?.localizacoes || []).length > 0 && (
              <div className="form-group-field">
                <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Unidade / Local</label>
                <select
                  className="input-styled"
                  style={{ fontSize: '0.84rem', padding: '9px 10px' }}
                  value={localizacaoId}
                  onChange={(e) => setLocalizacaoId(e.target.value)}
                  disabled={submitting}
                >
                  <option value="">Principal</option>
                  {parceiro.localizacoes.map((loc) => (
                    <option key={loc.id_parceiros_localizacao} value={String(loc.id_parceiros_localizacao)}>
                      {loc.nome_site || loc.end_bairro || loc.end_cidade || 'Unidade'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {contratos.length > 0 && (
              <div className="form-group-field">
                <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Contrato</label>
                <select
                  className="input-styled"
                  style={{ fontSize: '0.84rem', padding: '9px 10px' }}
                  value={contratoId}
                  onChange={(e) => setContratoId(e.target.value)}
                  disabled={submitting}
                >
                  <option value="">Sem vínculo</option>
                  {contratos.map((c) => (
                    <option key={c.id_contratos} value={String(c.id_contratos)}>
                      {c.numero_contrato ? `Contrato ${c.numero_contrato}` : `Contrato #${c.id_contratos}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Contador Atual (opcional)</label>
              <input
                type="number"
                className="input-styled"
                style={{ fontSize: '0.84rem', padding: '9px 10px' }}
                placeholder="Ex: 78836"
                value={contadorLeitura}
                onChange={(e) => setContadorLeitura(e.target.value)}
                min="0"
                disabled={submitting}
              />
            </div>
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>IP de Rede (opcional)</label>
              <input
                type="text"
                className="input-styled"
                style={{ fontSize: '0.84rem', padding: '9px 10px' }}
                placeholder="Ex: 10.100.12.123"
                value={enderecoIp}
                onChange={(e) => setEnderecoIp(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-row-responsive" style={{ marginBottom: '16px' }}>
            <div className="form-group-field" style={{ marginBottom: 0 }}>
              <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Setor (opcional)</label>
              <input
                type="text"
                className="input-styled"
                style={{ fontSize: '0.84rem', padding: '9px 10px' }}
                placeholder="Ex: Administrativo"
                value={setor}
                onChange={(e) => setSetor(e.target.value)}
                disabled={submitting}
              />
            </div>
            <div className="form-group-field" style={{ marginBottom: 0 }}>
              <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Observação (opcional)</label>
              <input
                type="text"
                className="input-styled"
                style={{ fontSize: '0.84rem', padding: '9px 10px' }}
                placeholder="Ex: Retorno ao cliente"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                disabled={submitting}
              />
            </div>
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
              disabled={submitting || !selectedEquip}
              style={{ flex: 2, opacity: !selectedEquip ? 0.55 : 1 }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Vinculando...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check"></i>{' '}
                  {isMaintenanceReturn ? 'Confirmar Retorno ao Cliente' : 'Confirmar Instalação'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
