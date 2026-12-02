import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  getEstoqueVolante,
  atualizarQuantidadePeca,
  cadastrarNovaPeca,
  getHistoricoMovimentacoes,
  criarSolicitacaoReposicao,
  getSolicitacoesReposicao
} from '../services/supabase/produtosService';
import {
  parseSupplyCompatibility,
  groupSuppliesByModel,
  extractSupplyFilters
} from '../domain/produtos/supplyOrganizer';

export function TechMaleta({ showToast, onInventoryChange }) {
  const [estoque, setEstoque] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [brandFilter, setBrandFilter] = useState('todos');
  const [modelFilter, setModelFilter] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [showAddModal, setShowAddModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showReposicaoModal, setShowReposicaoModal] = useState(false);

  const [newPeca, setNewPeca] = useState({
    codigo: '',
    nome: '',
    categoria: 'Insumos',
    compatibilidade: '',
    quantidade: '2',
    qtdMinima: '1',
    unidade: 'UN'
  });

  const [solicitarData, setSolicitarData] = useState({
    pecaId: '',
    quantidade: '1',
    observacao: ''
  });

  const [historico, setHistorico] = useState([]);
  const [solicitacoes, setSolicitacoes] = useState([]);

  const carregarDados = useCallback(async () => {
    try {
      const [items, hist, solic] = await Promise.all([
        getEstoqueVolante(),
        getHistoricoMovimentacoes(),
        getSolicitacoesReposicao()
      ]);
      setEstoque(items);
      setHistorico(hist);
      setSolicitacoes(solic);
      if (onInventoryChange) {
        onInventoryChange(items);
      }
    } catch (err) {
      console.warn('Erro ao carregar dados da maleta:', err);
    }
  }, [onInventoryChange]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [items, hist, solic] = await Promise.all([
          getEstoqueVolante(),
          getHistoricoMovimentacoes(),
          getSolicitacoesReposicao()
        ]);
        if (!active) return;
        setEstoque(items);
        setHistorico(hist);
        setSolicitacoes(solic);
      } catch (err) {
        console.warn('Erro ao carregar dados da maleta:', err);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateQtd = async (id, delta, motivo) => {
    try {
      await atualizarQuantidadePeca(id, delta, motivo);
      await carregarDados();
      const acao = delta > 0 ? 'Entrada' : 'Baixa';
      showToast(`${acao} registrada no estoque volante.`, 'success');
    } catch (err) {
      showToast(err.message || 'Erro ao atualizar estoque.', 'error');
    }
  };

  const handleCreatePeca = async (e) => {
    e.preventDefault();
    if (!newPeca.nome.trim()) {
      showToast('Informe a descrição da peça.', 'warning');
      return;
    }
    try {
      await cadastrarNovaPeca(newPeca);
      showToast('Nova peça adicionada ao estoque volante.', 'success');
      setShowAddModal(false);
      setNewPeca({
        codigo: '',
        nome: '',
        categoria: 'Insumos',
        compatibilidade: '',
        quantidade: '2',
        qtdMinima: '1',
        unidade: 'UN'
      });
      await carregarDados();
    } catch (err) {
      showToast(err.message || 'Erro ao cadastrar peça.', 'error');
    }
  };

  const handleSendSolicitacao = async (e) => {
    e.preventDefault();
    if (!solicitarData.pecaId) {
      showToast('Selecione a peça para solicitar reposição.', 'warning');
      return;
    }

    const peca = estoque.find(p => String(p.id) === String(solicitarData.pecaId));
    if (!peca) return;

    try {
      await criarSolicitacaoReposicao(
        peca.id,
        peca.nome,
        solicitarData.quantidade,
        solicitarData.observacao
      );

      showToast(`Solicitação de ${solicitarData.quantidade}x ${peca.nome} enviada.`, 'success');
      setShowReposicaoModal(false);
      setSolicitarData({ pecaId: '', quantidade: '1', observacao: '' });
      await carregarDados();
    } catch (err) {
      showToast(err.message || 'Erro ao registrar solicitação.', 'error');
    }
  };

  const handleSelectBrand = (brand) => {
    setBrandFilter(brand);
    setModelFilter('');
  };

  const toggleGroup = (groupKey) => {
    setCollapsedGroups(prev => ({
      ...prev,
      [groupKey]: !prev[groupKey]
    }));
  };

  const { brands, availableModels, allGrouped, filteredGroups, totalFilteredCount } = useMemo(() => {
    const { brands: extractedBrands, getModelsForBrand } = extractSupplyFilters(estoque);
    const models = getModelsForBrand(brandFilter);
    const allGroups = groupSuppliesByModel(estoque);
    const term = searchTerm.trim().toLowerCase();

    const filteredItems = estoque.filter(item => {
      const parsed = parseSupplyCompatibility(item.compatibilidade, item.nome);

      if (brandFilter !== 'todos' && parsed.marca !== brandFilter) {
        return false;
      }

      if (modelFilter && !parsed.modelos.includes(modelFilter)) {
        return false;
      }

      if (onlyAlerts && item.quantidade > item.qtdMinima) {
        return false;
      }

      if (!term) return true;

      return (
        item.nome.toLowerCase().includes(term) ||
        item.codigo.toLowerCase().includes(term) ||
        item.compatibilidade.toLowerCase().includes(term) ||
        parsed.marca.toLowerCase().includes(term)
      );
    });

    const grouped = groupSuppliesByModel(filteredItems);

    return {
      brands: extractedBrands,
      availableModels: models,
      allGrouped: allGroups,
      filteredGroups: grouped,
      totalFilteredCount: filteredItems.length
    };
  }, [estoque, brandFilter, modelFilter, onlyAlerts, searchTerm]);

  const allCollapsed = filteredGroups.length > 0 && filteredGroups.every(g => collapsedGroups[g.key]);

  const handleToggleAllGroups = () => {
    if (allCollapsed) {
      setCollapsedGroups({});
    } else {
      const next = {};
      filteredGroups.forEach(g => {
        next[g.key] = true;
      });
      setCollapsedGroups(next);
    }
  };

  const totalModelos = allGrouped.length;
  const totalUnidades = estoque.reduce((acc, item) => acc + (item.quantidade || 0), 0);
  const itensEmAlerta = estoque.filter(item => item.quantidade <= item.qtdMinima);
  const hasActiveFilters = brandFilter !== 'todos' || modelFilter || searchTerm || onlyAlerts;

  return (
    <div className="maleta-wrapper">
      {/* Cabeçalho compacto com resumo em linha única */}
      <div className="maleta-top-bar">
        <div>
          <h2 className="maleta-top-title">Estoque Volante</h2>
          <div className="maleta-top-stats">
            <span><strong>{totalUnidades}</strong> unid</span>
            <span className="meta-sep">·</span>
            <span><strong>{totalModelos}</strong> modelos</span>
            <span className="meta-sep">·</span>
            <span style={{ color: itensEmAlerta.length > 0 ? 'var(--status-danger)' : 'var(--status-success)', fontWeight: 600 }}>
              {itensEmAlerta.length > 0 ? `${itensEmAlerta.length} em alerta` : 'Nível regular'}
            </span>
            {solicitacoes.length > 0 && (
              <>
                <span className="meta-sep">·</span>
                <span>{solicitacoes.length} pedido{solicitacoes.length > 1 ? 's' : ''}</span>
              </>
            )}
          </div>
        </div>

        <div className="maleta-top-actions">
          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            className="btn-mobile btn-sm btn-secondary"
          >
            <i className="fa-solid fa-clock-rotate-left"></i>
            Kardex
          </button>
          <button
            type="button"
            onClick={() => setShowReposicaoModal(true)}
            className="btn-mobile btn-sm btn-secondary"
          >
            <i className="fa-solid fa-paper-plane"></i>
            Reposição
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="btn-mobile btn-sm btn-primary"
          >
            <i className="fa-solid fa-plus"></i>
            Nova Peça
          </button>
        </div>
      </div>

      {/* Filtros limpos */}
      <div className="maleta-toolbar">
        <div className="search-field-wrap">
          <i className="fa-solid fa-magnifying-glass search-field-icon"></i>
          <input
            type="text"
            className="input-styled search-field-input"
            placeholder="Buscar por código, peça, marca ou modelo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="search-field-clear"
              aria-label="Limpar busca"
            >
              &times;
            </button>
          )}
        </div>

        {/* Faixa de marcas */}
        <div className="filter-strip" style={{ marginBottom: 0 }}>
          <button
            type="button"
            onClick={() => handleSelectBrand('todos')}
            className={`filter-btn ${brandFilter === 'todos' ? 'active' : ''}`}
          >
            <span>Todas</span>
            <span className="filter-btn-count">{estoque.length}</span>
          </button>

          {brands.map(b => {
            const isActive = brandFilter === b.name;
            return (
              <button
                type="button"
                key={b.name}
                onClick={() => handleSelectBrand(isActive ? 'todos' : b.name)}
                className={`filter-btn ${isActive ? 'active' : ''}`}
              >
                <span>{b.name}</span>
                <span className="filter-btn-count">{b.count}</span>
              </button>
            );
          })}
        </div>

        {/* Modelo + Somente alertas + Expandir/Recolher */}
        <div className="maleta-toolbar-row">
          <select
            className="input-styled"
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            style={{ flex: '1 1 200px', minHeight: '40px' }}
          >
            <option value="">
              {brandFilter === 'todos'
                ? `Todos os modelos (${availableModels.length})`
                : `Modelos ${brandFilter} (${availableModels.length})`}
            </option>
            {availableModels.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyAlerts(prev => !prev)}
            className={`filter-btn ${onlyAlerts ? 'active' : ''}`}
            style={{ minHeight: '40px' }}
          >
            <span>Em alerta</span>
            <span className="filter-btn-count">{itensEmAlerta.length}</span>
          </button>

          {filteredGroups.length > 1 && (
            <button
              type="button"
              onClick={handleToggleAllGroups}
              className="filter-btn"
              style={{ minHeight: '40px' }}
            >
              <i className={`fa-solid ${allCollapsed ? 'fa-angles-down' : 'fa-angles-up'}`}></i>
              <span>{allCollapsed ? 'Expandir' : 'Recolher'}</span>
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setBrandFilter('todos');
                setModelFilter('');
                setOnlyAlerts(false);
                setSearchTerm('');
              }}
              className="filter-btn filter-btn-clear"
              style={{ minHeight: '40px' }}
            >
              <i className="fa-solid fa-xmark"></i>
              Limpar
            </button>
          )}
        </div>

        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          {totalFilteredCount} {totalFilteredCount === 1 ? 'suprimento' : 'suprimentos'} em {filteredGroups.length} {filteredGroups.length === 1 ? 'grupo' : 'grupos'}
        </div>
      </div>

      {/* Grupos por Marca e Modelo (lista limpa sem cards aninhados) */}
      {filteredGroups.length === 0 ? (
        <div className="state-placeholder">
          <i className="fa-solid fa-box-open"></i>
          <p>Nenhum suprimento encontrado com este filtro.</p>
        </div>
      ) : (
        <div className="maleta-group-list">
          {filteredGroups.map(group => {
            const isCollapsed = Boolean(collapsedGroups[group.key]);

            return (
              <section
                key={group.key}
                className={`maleta-group ${group.alertas > 0 ? 'has-alert' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  className="maleta-group-header"
                >
                  <div className="maleta-group-title">
                    <span className="maleta-group-brand">{group.marca}</span>
                    <span className="maleta-group-models">
                      {group.modelos.length > 0 ? group.modelos.join(', ') : 'Uso Geral'}
                    </span>
                  </div>

                  <div className="maleta-group-meta">
                    <span>{group.totalUnidades} un</span>
                    {group.alertas > 0 && (
                      <span style={{ color: 'var(--status-danger)', fontWeight: 700 }}>
                        · {group.alertas} alerta{group.alertas > 1 ? 's' : ''}
                      </span>
                    )}
                    <i className={`fa-solid ${isCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'}`}></i>
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="maleta-items-list">
                    {group.items.map(item => {
                      const isZero = item.quantidade === 0;
                      const isLow = item.quantidade <= item.qtdMinima && !isZero;

                      const statusClass = isZero
                        ? 'stock-zero'
                        : isLow
                        ? 'stock-low'
                        : 'stock-ok';

                      const statusLabel = isZero
                        ? 'Sem estoque'
                        : isLow
                        ? 'Estoque baixo'
                        : 'Em estoque';

                      return (
                        <div key={item.id} className="maleta-item-row">
                          <div className="maleta-item-info">
                            <div className="maleta-item-name">{item.nome}</div>
                            <div className="maleta-item-meta">
                              <span>{item.codigo}</span>
                              <span className="meta-sep">·</span>
                              <span className={statusClass}>{statusLabel}</span>
                              <span className="meta-sep">·</span>
                              <span>Mín {item.qtdMinima} {item.unidade || 'UN'}</span>
                            </div>
                          </div>

                          <div className="qty-stepper">
                            <button
                              type="button"
                              onClick={() => handleUpdateQtd(item.id, -1, 'Baixa manual via app')}
                              disabled={item.quantidade === 0}
                              className="qty-btn"
                              title="Dar baixa em 1 unidade"
                              aria-label={`Remover 1 unidade de ${item.nome}`}
                            >
                              <i className="fa-solid fa-minus"></i>
                            </button>

                            <span className="qty-value">{item.quantidade}</span>

                            <button
                              type="button"
                              onClick={() => handleUpdateQtd(item.id, 1, 'Entrada manual via app')}
                              className="qty-btn"
                              title="Adicionar 1 unidade"
                              aria-label={`Adicionar 1 unidade de ${item.nome}`}
                            >
                              <i className="fa-solid fa-plus"></i>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Modal: Cadastrar Nova Peça */}
      {showAddModal && (
        <div className="modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Cadastrar Peça na Maleta</h3>
              <button type="button" className="modal-close-icon" onClick={() => setShowAddModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleCreatePeca} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <div className="modal-body">
                <div className="form-group-field">
                  <label className="form-label-styled">Descrição / Nome da Peça *</label>
                  <input
                    type="text"
                    className="input-styled"
                    placeholder="Ex: Toner HP CF258A (58A)"
                    value={newPeca.nome}
                    onChange={(e) => setNewPeca({ ...newPeca, nome: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row-responsive">
                  <div className="form-group-field">
                    <label className="form-label-styled">Código / SKU</label>
                    <input
                      type="text"
                      className="input-styled"
                      placeholder="Ex: TN-CF258A"
                      value={newPeca.codigo}
                      onChange={(e) => setNewPeca({ ...newPeca, codigo: e.target.value })}
                    />
                  </div>

                  <div className="form-group-field">
                    <label className="form-label-styled">Categoria</label>
                    <select
                      className="input-styled"
                      value={newPeca.categoria}
                      onChange={(e) => setNewPeca({ ...newPeca, categoria: e.target.value })}
                    >
                      <option value="Insumos">Insumos</option>
                      <option value="Toner">Toner</option>
                      <option value="Cilindro">Cilindro / Drum</option>
                      <option value="Roletes">Roletes / Pickup</option>
                      <option value="Peça Interna">Peça Interna / Fusor</option>
                      <option value="Chip">Chip</option>
                      <option value="Outros">Outros</option>
                    </select>
                  </div>
                </div>

                <div className="form-group-field">
                  <label className="form-label-styled">Marca e Modelos Compatíveis (Padrão ERP)</label>
                  <input
                    type="text"
                    className="input-styled"
                    placeholder="Ex: HP - M408DN, MFP M432FDN"
                    value={newPeca.compatibilidade}
                    onChange={(e) => setNewPeca({ ...newPeca, compatibilidade: e.target.value })}
                  />
                </div>

                <div className="form-row-responsive">
                  <div className="form-group-field" style={{ marginBottom: 0 }}>
                    <label className="form-label-styled">Quantidade Inicial</label>
                    <input
                      type="number"
                      className="input-styled tabular-nums"
                      value={newPeca.quantidade}
                      onChange={(e) => setNewPeca({ ...newPeca, quantidade: e.target.value })}
                      min="0"
                    />
                  </div>

                  <div className="form-group-field" style={{ marginBottom: 0 }}>
                    <label className="form-label-styled">Estoque Mínimo</label>
                    <input
                      type="number"
                      className="input-styled tabular-nums"
                      value={newPeca.qtdMinima}
                      onChange={(e) => setNewPeca({ ...newPeca, qtdMinima: e.target.value })}
                      min="1"
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-mobile btn-ghost" onClick={() => setShowAddModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn-mobile btn-complete">
                  Cadastrar Peça
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Solicitar Reposição */}
      {showReposicaoModal && (
        <div className="modal-backdrop" onClick={() => setShowReposicaoModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Solicitar Reposição</h3>
              <button type="button" className="modal-close-icon" onClick={() => setShowReposicaoModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleSendSolicitacao} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <div className="modal-body">
                <div className="form-group-field">
                  <label className="form-label-styled">Suprimento (por Modelo) *</label>
                  <select
                    className="input-styled"
                    value={solicitarData.pecaId}
                    onChange={(e) => setSolicitarData({ ...solicitarData, pecaId: e.target.value })}
                    required
                  >
                    <option value="">Escolha uma peça...</option>
                    {allGrouped.map(group => (
                      <optgroup key={group.key} label={group.label}>
                        {group.items.map(p => (
                          <option key={p.id} value={String(p.id)}>
                            {p.nome} [{p.codigo}] (Disp: {p.quantidade})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="form-group-field">
                  <label className="form-label-styled">Quantidade Desejada *</label>
                  <input
                    type="number"
                    className="input-styled tabular-nums"
                    value={solicitarData.quantidade}
                    onChange={(e) => setSolicitarData({ ...solicitarData, quantidade: e.target.value })}
                    min="1"
                    required
                  />
                </div>

                <div className="form-group-field" style={{ marginBottom: 0 }}>
                  <label className="form-label-styled">Observação / Urgência</label>
                  <textarea
                    className="input-styled"
                    rows="2"
                    placeholder="Ex: Urgência para chamado do cliente..."
                    value={solicitarData.observacao}
                    onChange={(e) => setSolicitarData({ ...solicitarData, observacao: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-mobile btn-ghost" onClick={() => setShowReposicaoModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn-mobile btn-complete">
                  Enviar Pedido
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Movimentações & Kardex */}
      {showHistoryModal && (
        <div className="modal-backdrop" onClick={() => setShowHistoryModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Movimentações & Kardex</h3>
              <button type="button" className="modal-close-icon" onClick={() => setShowHistoryModal(false)}>&times;</button>
            </div>

            <div className="modal-body">
              {historico.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '24px 0' }}>
                  Nenhuma movimentação registrada.
                </p>
              ) : (
                <div className="history-list">
                  {historico.map(h => {
                    const dataFmt = new Date(h.data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
                    const tipoLower = String(h.tipo || '').toLowerCase();
                    const isBaixa = tipoLower.includes('saída') || tipoLower.includes('saida') || tipoLower.includes('(-)') || tipoLower.includes('baixa');
                    const isSolicitacao = tipoLower.includes('solicitacao') || tipoLower.includes('solicitação');
                    const deltaColor = isBaixa
                      ? 'var(--status-danger)'
                      : isSolicitacao
                      ? 'var(--brand-orange)'
                      : 'var(--status-success)';

                    return (
                      <div key={h.id} className="history-item">
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                            {h.pecaNome}
                          </span>
                          <span className="tabular-nums" style={{ fontWeight: 700, fontSize: '0.82rem', color: deltaColor, whiteSpace: 'nowrap' }}>
                            {isBaixa ? '-' : isSolicitacao ? 'solic. ' : '+'}{h.quantidade} un
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          <span>{h.detalhe}</span>
                          <span className="tabular-nums" style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{dataFmt}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn-mobile btn-secondary" onClick={() => setShowHistoryModal(false)} style={{ width: '100%' }}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
