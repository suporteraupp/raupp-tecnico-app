import React, { useMemo, useState } from 'react';
import {
  apiFetchAvailableEquipmentsForRemessa,
  apiFetchClientSwapContext
} from '../../services/supabase/remessasService';
import { apiFetchEquipamentosForaDeEstoque } from '../../services/supabase/equipamentosService';

export function NovaRemessaModal({
  parceiros = [],
  tecnicoNome = '',
  onClose,
  onCreate,
  showToast
}) {
  const [clientSearch, setClientSearch] = useState('');
  const [parceiroId, setParceiroId] = useState('');
  const [localizacaoId, setLocalizacaoId] = useState('');
  const [contratoId, setContratoId] = useState('');
  const [modoOperacao, setModoOperacao] = useState('troca'); // 'troca' | 'instalacao'
  const [equipamentoAntigoId, setEquipamentoAntigoId] = useState('');
  const [destinoAntigo, setDestinoAntigo] = useState('Em Manutenção');

  const [equipSearch, setEquipSearch] = useState('');
  const [equipamentoNovoId, setEquipamentoNovoId] = useState('');
  const [contadorInicialNovo, setContadorInicialNovo] = useState('');
  const [enderecoIp, setEnderecoIp] = useState('');
  const [observacoes, setObservacoes] = useState('');

  const [availableEquipments, setAvailableEquipments] = useState([]);
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [availLoaded, setAvailLoaded] = useState(false);

  const [clientContratos, setClientContratos] = useState([]);
  const [clientContractItems, setClientContractItems] = useState([]);
  const [liveClientEquipamentos, setLiveClientEquipamentos] = useState([]);
  const [loadingClientCtx, setLoadingClientCtx] = useState(false);

  const [oldEquipSearch, setOldEquipSearch] = useState('');
  const [showAllOutOfStock, setShowAllOutOfStock] = useState(false);
  const [allOutOfStock, setAllOutOfStock] = useState([]);
  const [loadingOutOfStock, setLoadingOutOfStock] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const ensureAvailableLoaded = async () => {
    if (availLoaded || loadingAvail) return;
    try {
      setLoadingAvail(true);
      const list = await apiFetchAvailableEquipmentsForRemessa();
      setAvailableEquipments(list);
      setAvailLoaded(true);
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao buscar equipamentos disponíveis.', 'warning');
    } finally {
      setLoadingAvail(false);
    }
  };

  const handleToggleAllOutOfStock = async () => {
    const next = !showAllOutOfStock;
    setShowAllOutOfStock(next);
    if (!next || allOutOfStock.length > 0 || loadingOutOfStock) return;
    try {
      setLoadingOutOfStock(true);
      const list = await apiFetchEquipamentosForaDeEstoque();
      setAllOutOfStock(
        list.map((eq) => ({
          id_equipamentos: eq.id,
          nome: eq.nome,
          patrimonio: eq.patrimonio,
          numero_serie: eq.numeroSerie,
          status: eq.status,
          endereco_ip: ''
        }))
      );
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao listar todas as máquinas locadas.', 'warning');
    } finally {
      setLoadingOutOfStock(false);
    }
  };

  const filteredParceiros = useMemo(() => {
    const term = clientSearch.trim().toLowerCase();
    if (!term) return parceiros;
    return parceiros.filter((p) => {
      const hay = `${p.nome_principal || ''} ${p.nome_secundario || ''} ${p.end_cidade || ''} ${p.doc_principal || ''}`.toLowerCase();
      return hay.includes(term);
    });
  }, [parceiros, clientSearch]);

  const selectedParceiro = useMemo(
    () => parceiros.find((p) => String(p.id_parceiros ?? p.id) === String(parceiroId)) || null,
    [parceiros, parceiroId]
  );

  const clientEquipamentos = useMemo(() => {
    const merged = new Map();
    liveClientEquipamentos.forEach((eq) => {
      if (eq?.id_equipamentos != null) merged.set(String(eq.id_equipamentos), eq);
    });
    (selectedParceiro?.equipamentos || []).forEach((eq) => {
      if (eq?.id_equipamentos != null && !merged.has(String(eq.id_equipamentos))) {
        merged.set(String(eq.id_equipamentos), eq);
      }
    });
    return Array.from(merged.values()).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [liveClientEquipamentos, selectedParceiro]);

  const withdrawCandidateList = useMemo(() => {
    const base = showAllOutOfStock ? allOutOfStock : clientEquipamentos;
    const term = oldEquipSearch.trim().toLowerCase();
    if (!term) return base;
    return base.filter((eq) => {
      const hay = `${eq.nome || ''} ${eq.patrimonio || ''} ${eq.numero_serie || ''} ${eq.status || ''} ${eq.departamento || ''}`.toLowerCase();
      return hay.includes(term);
    });
  }, [showAllOutOfStock, allOutOfStock, clientEquipamentos, oldEquipSearch]);

  const filteredAvailable = useMemo(() => {
    const term = equipSearch.trim().toLowerCase();
    if (!term) return availableEquipments;
    return availableEquipments.filter((eq) => {
      const hay = `${eq.nome} ${eq.patrimonio} ${eq.numeroSerie} ${eq.marca} ${eq.modelo}`.toLowerCase();
      return hay.includes(term);
    });
  }, [availableEquipments, equipSearch]);

  const handleSelectParceiro = async (nextId) => {
    setParceiroId(nextId);
    setEquipamentoAntigoId('');
    setOldEquipSearch('');
    setShowAllOutOfStock(false);
    setClientContratos([]);
    setClientContractItems([]);
    setLiveClientEquipamentos([]);

    const partner = parceiros.find((p) => String(p.id_parceiros ?? p.id) === String(nextId));
    const firstLoc = partner?.localizacoes?.[0]?.id_parceiros_localizacao ?? '';
    setLocalizacaoId(firstLoc ? String(firstLoc) : '');
    setContratoId('');

    ensureAvailableLoaded();

    if (!nextId) return;
    try {
      setLoadingClientCtx(true);
      const ctx = await apiFetchClientSwapContext(nextId);
      setClientContratos(ctx.contratos || []);
      setClientContractItems(ctx.contratoItensAtivos || []);
      setLiveClientEquipamentos(ctx.clientEquipamentos || []);
      if (ctx.contratos?.length > 0) {
        const ativo = ctx.contratos.find((c) => {
          const st = String(c.status || '').toLowerCase();
          return !st || st.includes('ativ') || st.includes('vig');
        });
        setContratoId(String((ativo || ctx.contratos[0]).id_contratos));
      }
    } catch (err) {
      console.warn('Erro ao carregar contratos do cliente:', err);
    } finally {
      setLoadingClientCtx(false);
    }
  };

  const handleSelectEquipNovo = (nextId) => {
    setEquipamentoNovoId(nextId);
    const found = availableEquipments.find((eq) => String(eq.id) === String(nextId));
    if (found && contadorInicialNovo === '' && found.contadorInicial) {
      setContadorInicialNovo(String(found.contadorInicial));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!parceiroId) {
      if (showToast) showToast('Selecione o cliente da remessa.', 'warning');
      return;
    }
    if (!equipamentoNovoId) {
      if (showToast) showToast('Selecione o equipamento disponível para reservar.', 'warning');
      return;
    }
    if (modoOperacao === 'troca' && !equipamentoAntigoId) {
      if (showToast) showToast('Selecione qual impressora será retirada do cliente ou mude para Nova Instalação.', 'warning');
      return;
    }

    const matchedContractItem =
      modoOperacao === 'troca' && equipamentoAntigoId
        ? clientContractItems.find((ci) => String(ci.equipamentos_id) === String(equipamentoAntigoId))
        : null;

    setSubmitting(true);
    try {
      const ok = await onCreate({
        parceiroId,
        localizacaoId: localizacaoId || matchedContractItem?.parceiros_localizacao_id || null,
        contratoId: contratoId || matchedContractItem?.contratos_id || null,
        equipamentoNovoId,
        equipamentoAntigoId: modoOperacao === 'troca' && equipamentoAntigoId ? equipamentoAntigoId : null,
        contratoItemId: matchedContractItem?.id_contratos_itens || null,
        destinoAntigo,
        enderecoIp: enderecoIp.trim(),
        contadorInicialNovo: contadorInicialNovo !== '' ? parseInt(contadorInicialNovo, 10) : 0,
        observacoes: observacoes.trim(),
        tecnicoNome
      });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-truck-ramp-box" style={{ color: 'var(--accent-text)' }}></i>
            Nova Remessa / Reserva
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting} aria-label="Fechar">
            &times;
          </button>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '14px', lineHeight: 1.45 }}>
          Reserve uma máquina disponível no estoque para envio/instalação ou troca em um cliente. O equipamento fica reservado até a entrega ser confirmada em campo.
        </p>

        <form onSubmit={handleSubmit}>
          {/* 1. Cliente */}
          <div className="form-group-field">
            <label className="form-label-styled">1. Cliente Destino *</label>
            <input
              type="text"
              className="input-styled"
              style={{ fontSize: '0.84rem', padding: '9px 10px', marginBottom: '6px' }}
              placeholder="Filtrar cliente por nome, cidade ou CNPJ..."
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              disabled={submitting}
            />
            <select
              className="input-styled"
              value={parceiroId}
              onChange={(e) => handleSelectParceiro(e.target.value)}
              disabled={submitting}
              required
            >
              <option value="">-- Selecionar cliente ({filteredParceiros.length}) --</option>
              {filteredParceiros.map((p) => {
                const pId = p.id_parceiros ?? p.id;
                const city = p.end_cidade ? ` · ${p.end_cidade}` : '';
                return (
                  <option key={pId} value={String(pId)}>
                    {p.nome_principal}{city}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Unidade e Contrato (quando cliente selecionado) */}
          {selectedParceiro && (
            <div className="form-row-responsive" style={{ marginBottom: '12px' }}>
              {(selectedParceiro.localizacoes || []).length > 0 && (
                <div className="form-group-field" style={{ marginBottom: 0 }}>
                  <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Unidade / Local</label>
                  <select
                    className="input-styled"
                    style={{ fontSize: '0.82rem', padding: '9px 10px' }}
                    value={localizacaoId}
                    onChange={(e) => setLocalizacaoId(e.target.value)}
                    disabled={submitting}
                  >
                    <option value="">Principal / Não especificado</option>
                    {selectedParceiro.localizacoes.map((loc) => (
                      <option
                        key={loc.id_parceiros_localizacao}
                        value={String(loc.id_parceiros_localizacao)}
                      >
                        {loc.nome_site || loc.end_bairro || loc.end_cidade || 'Unidade'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {clientContratos.length > 0 && (
                <div className="form-group-field" style={{ marginBottom: 0 }}>
                  <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Contrato</label>
                  <select
                    className="input-styled"
                    style={{ fontSize: '0.82rem', padding: '9px 10px' }}
                    value={contratoId}
                    onChange={(e) => setContratoId(e.target.value)}
                    disabled={submitting || loadingClientCtx}
                  >
                    <option value="">Sem vínculo de contrato</option>
                    {clientContratos.map((c) => (
                      <option key={c.id_contratos} value={String(c.id_contratos)}>
                        {c.numero_contrato ? `Contrato ${c.numero_contrato}` : `Contrato #${c.id_contratos}`}
                        {c.status ? ` (${c.status})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* 2. Tipo de Operação */}
          <div className="form-group-field">
            <label className="form-label-styled">2. Tipo de Remessa</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[
                { id: 'troca', label: 'Troca de Máquina', icon: 'fa-right-left' },
                { id: 'instalacao', label: 'Nova Instalação / Backup', icon: 'fa-plus-circle' }
              ].map((opt) => {
                const active = modoOperacao === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => setModoOperacao(opt.id)}
                    style={{
                      flex: 1,
                      minHeight: '42px',
                      padding: '8px 10px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: `1px solid ${active ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                      background: active ? 'var(--accent-soft)' : 'var(--bg-surface-soft)',
                      color: active ? 'var(--accent-text)' : 'var(--text-secondary)'
                    }}
                  >
                    <i className={`fa-solid ${opt.icon}`} style={{ marginRight: '5px' }}></i>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Máquina a retirar (se troca) */}
          {modoOperacao === 'troca' && selectedParceiro && (
            <div
              className="form-group-field"
              style={{
                background: 'var(--warn-bg)',
                border: '1px solid var(--warn-border)',
                borderRadius: '10px',
                padding: '10px 12px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <label className="form-label-styled" style={{ color: 'var(--warn-text)', fontSize: '0.76rem', margin: 0 }}>
                  <i className="fa-solid fa-arrow-up-from-bracket" style={{ marginRight: '5px' }}></i>
                  Impressora a ser retirada do cliente
                </label>

                <button
                  type="button"
                  onClick={handleToggleAllOutOfStock}
                  disabled={submitting}
                  style={{
                    background: showAllOutOfStock ? 'var(--warn-bg)' : 'var(--bg-card-solid)',
                    border: `1px solid ${showAllOutOfStock ? 'var(--warn-border)' : 'var(--border-strong)'}`,
                    color: showAllOutOfStock ? 'var(--warn-text)' : 'var(--text-body)',
                    borderRadius: '8px',
                    padding: '4px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {showAllOutOfStock ? 'Somente do cliente' : 'Buscar em todas locadas'}
                </button>
              </div>

              {loadingClientCtx || loadingOutOfStock ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '8px 0' }}>
                  <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '6px', color: 'var(--warn-text)' }}></i>
                  Carregando impressoras do cliente...
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    className="input-styled"
                    style={{ fontSize: '0.82rem', padding: '8px 10px', marginBottom: '6px' }}
                    placeholder="Filtrar por série (ex: BRBSQCF02V), patrimônio ou modelo..."
                    value={oldEquipSearch}
                    onChange={(e) => setOldEquipSearch(e.target.value)}
                    disabled={submitting}
                  />

                  {withdrawCandidateList.length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '8px', lineHeight: 1.4 }}>
                      {showAllOutOfStock
                        ? 'Nenhuma máquina encontrada com este filtro.'
                        : 'Nenhuma impressora vinculada ao contrato/local deste cliente. Clique em "Buscar em todas locadas" acima para localizar por série ou patrimônio.'}
                    </div>
                  ) : (
                    <select
                      className="input-styled"
                      style={{ fontSize: '0.82rem', marginBottom: '8px' }}
                      value={equipamentoAntigoId}
                      onChange={(e) => {
                        const nextEqId = e.target.value;
                        setEquipamentoAntigoId(nextEqId);
                        const foundEq = withdrawCandidateList.find((eq) => String(eq.id_equipamentos) === String(nextEqId));
                        if (foundEq?.endereco_ip && !enderecoIp) {
                          setEnderecoIp(foundEq.endereco_ip);
                        }
                      }}
                      disabled={submitting}
                    >
                      <option value="">
                        -- Selecionar impressora a retirar ({withdrawCandidateList.length}) --
                      </option>
                      {withdrawCandidateList.map((eq) => (
                        <option key={eq.id_equipamentos} value={String(eq.id_equipamentos)}>
                          {eq.nome}
                          {eq.patrimonio ? ` (Pat. ${eq.patrimonio})` : ''}
                          {eq.numero_serie ? ` · Série ${eq.numero_serie}` : ''}
                          {eq.status && eq.status !== 'Locado' ? ` [${eq.status}]` : ''}
                        </option>
                      ))}
                    </select>
                  )}

                  <div style={{ display: 'flex', gap: '8px' }}>
                    {[
                      { id: 'Em Manutenção', label: 'Destino: Manutenção' },
                      { id: 'Disponível', label: 'Destino: Estoque' }
                    ].map((d) => {
                      const active = destinoAntigo === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDestinoAntigo(d.id)}
                          disabled={submitting}
                          style={{
                            flex: 1,
                            minHeight: '38px',
                            padding: '6px 8px',
                            borderRadius: '8px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: `1px solid ${active ? 'var(--warn-border)' : 'var(--border-subtle)'}`,
                            background: active ? 'var(--warn-bg)' : 'var(--bg-card-solid)',
                            color: active ? 'var(--warn-text)' : 'var(--text-secondary)'
                          }}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 3. Equipamento Disponível a Reservar */}
          <div
            className="form-group-field"
            style={{
              background: 'var(--ok-bg)',
              border: '1px solid var(--ok-border)',
              borderRadius: '10px',
              padding: '10px 12px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
              <label className="form-label-styled" style={{ color: 'var(--ok-text)', fontSize: '0.76rem', margin: 0 }}>
                <i className="fa-solid fa-box-open" style={{ marginRight: '5px' }}></i>
                3. Equipamento a Reservar (Disponível) *
              </label>
              {!availLoaded && !loadingAvail && (
                <button
                  type="button"
                  onClick={ensureAvailableLoaded}
                  style={{
                    background: 'var(--bg-card-solid)',
                    border: '1px solid var(--ok-border)',
                    color: 'var(--ok-text)',
                    borderRadius: '8px',
                    padding: '4px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Carregar estoque
                </button>
              )}
            </div>

            <input
              type="text"
              className="input-styled"
              style={{ fontSize: '0.82rem', padding: '8px 10px', marginBottom: '6px' }}
              placeholder="Filtrar por patrimônio, série ou modelo..."
              value={equipSearch}
              onFocus={ensureAvailableLoaded}
              onChange={(e) => setEquipSearch(e.target.value)}
              disabled={submitting}
            />

            <select
              className="input-styled"
              style={{ fontSize: '0.82rem' }}
              value={equipamentoNovoId}
              onFocus={ensureAvailableLoaded}
              onChange={(e) => handleSelectEquipNovo(e.target.value)}
              disabled={submitting || loadingAvail}
              required
            >
              <option value="">
                {loadingAvail
                  ? '-- Carregando máquinas disponíveis --'
                  : availLoaded
                  ? `-- Selecionar impressora disponível (${filteredAvailable.length}) --`
                  : '-- Clique para carregar máquinas disponíveis --'}
              </option>
              {filteredAvailable.map((eq) => (
                <option key={eq.id} value={String(eq.id)}>
                  {eq.fullLabel}{eq.status && eq.status !== 'Disponível' ? ` [${eq.status}]` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Contador Inicial</label>
              <input
                type="number"
                className="input-styled"
                style={{ fontSize: '0.84rem', padding: '9px 10px' }}
                placeholder="Ex: 1200"
                value={contadorInicialNovo}
                onChange={(e) => setContadorInicialNovo(e.target.value)}
                min="0"
                disabled={submitting}
              />
            </div>
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>IP Previsto (opcional)</label>
              <input
                type="text"
                className="input-styled"
                style={{ fontSize: '0.84rem', padding: '9px 10px' }}
                placeholder="Ex: 10.100.12.50"
                value={enderecoIp}
                onChange={(e) => setEnderecoIp(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-group-field" style={{ marginBottom: '16px' }}>
            <label className="form-label-styled" style={{ fontSize: '0.75rem' }}>Observações (opcional)</label>
            <textarea
              className="input-styled"
              rows="2"
              placeholder="Ex: Levar cabo USB, instalar na recepção, entrega combinada amanhã..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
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
              className="btn-mobile btn-start"
              disabled={submitting}
              style={{ flex: 2 }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Reservando...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-bookmark"></i> Criar Remessa / Reserva
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
