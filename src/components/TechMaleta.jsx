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
  extractSupplyFilters,
  getBrandAccent
} from '../domain/produtos/supplyOrganizer';
import { AddPecaModal } from './maleta/AddPecaModal';
import { SolicitarReposicaoModal } from './maleta/SolicitarReposicaoModal';
import { MaletaHistoryModal } from './maleta/MaletaHistoryModal';

export function TechMaleta({ showToast, onInventoryChange }) {
  const [estoque, setEstoque] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [brandFilter, setBrandFilter] = useState('todos');
  const [modelFilter, setModelFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('todos');
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [showAddModal, setShowAddModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showReposicaoModal, setShowReposicaoModal] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [submittingPeca, setSubmittingPeca] = useState(false);
  const [submittingReposicao, setSubmittingReposicao] = useState(false);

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
      if (showToast) {
        showToast(err.message || 'Erro ao carregar estoque da maleta.', 'error');
      }
    }
  }, [onInventoryChange, showToast]);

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
        if (onInventoryChange) {
          onInventoryChange(items);
        }
      } catch (err) {
        console.warn('Erro ao carregar dados da maleta:', err);
        if (active && showToast) {
          showToast(err.message || 'Erro ao carregar estoque da maleta.', 'error');
        }
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [onInventoryChange, showToast]);

  const handleUpdateQtd = async (id, delta, motivo) => {
    if (updatingId !== null) return;
    setUpdatingId(id);
    try {
      await atualizarQuantidadePeca(id, delta, motivo);
      await carregarDados();
      const acao = delta > 0 ? 'Entrada' : 'Baixa';
      showToast(`${acao} registrada com sucesso no estoque volante!`, 'success');
    } catch (err) {
      showToast(err.message || 'Erro ao atualizar estoque.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCreatePeca = async (e) => {
    e.preventDefault();
    if (submittingPeca) return;
    if (!newPeca.nome.trim()) {
      showToast('Por favor, informe a descrição da peça.', 'warning');
      return;
    }
    setSubmittingPeca(true);
    try {
      await cadastrarNovaPeca(newPeca);
      showToast('Nova peça adicionada à maleta do técnico!', 'success');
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
    } finally {
      setSubmittingPeca(false);
    }
  };

  const handleSendSolicitacao = async (e) => {
    e.preventDefault();
    if (submittingReposicao) return;
    if (!solicitarData.pecaId) {
      showToast('Selecione a peça para solicitar ao almoxarifado.', 'warning');
      return;
    }

    const peca = estoque.find(p => String(p.id) === String(solicitarData.pecaId));
    if (!peca) return;

    setSubmittingReposicao(true);
    try {
      await criarSolicitacaoReposicao(
        peca.id,
        peca.nome,
        solicitarData.quantidade,
        solicitarData.observacao
      );

      showToast(`Solicitação de ${solicitarData.quantidade}x ${peca.nome} enviada ao almoxarifado!`, 'success');
      setShowReposicaoModal(false);
      setSolicitarData({ pecaId: '', quantidade: '1', observacao: '' });
      await carregarDados();
    } catch (err) {
      showToast(err.message || 'Erro ao registrar solicitação.', 'error');
    } finally {
      setSubmittingReposicao(false);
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

  const { brands, availableModels, categoriasUnicas, allGrouped, filteredGroups, totalFilteredCount } = useMemo(() => {
    const { brands: extractedBrands, getModelsForBrand } = extractSupplyFilters(estoque);
    const models = getModelsForBrand(brandFilter);
    const cats = Array.from(new Set(estoque.map(i => i.categoria).filter(Boolean)));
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

      if (categoryFilter !== 'todos' && item.categoria.toLowerCase() !== categoryFilter.toLowerCase()) {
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
      categoriasUnicas: cats,
      allGrouped: allGroups,
      filteredGroups: grouped,
      totalFilteredCount: filteredItems.length
    };
  }, [estoque, brandFilter, modelFilter, categoryFilter, searchTerm]);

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

  return (
    <div className="maleta-wrapper">
      {/* Banner da Maleta */}
      <div className="maleta-banner">
        <div className="maleta-banner-header">
          <div>
            <h2 style={{ fontSize: '1.14rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-briefcase" style={{ color: 'var(--accent-text)' }}></i>
              Estoque Volante do Técnico
            </h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '3px 0 0 0' }}>
              Suprimentos e peças separados por marca e modelo compatível
            </p>
          </div>

          <div className="maleta-banner-actions">
            <button
              type="button"
              onClick={() => setShowReposicaoModal(true)}
              className="btn-mobile btn-warn-soft btn-mobile--compact"
            >
              <i className="fa-solid fa-paper-plane"></i> Pedir Reposição
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="btn-mobile btn-call btn-mobile--compact"
            >
              <i className="fa-solid fa-plus"></i> Nova Peça
            </button>
          </div>
        </div>

        {/* Grid de Métricas */}
        <div className="maleta-metrics-grid">
          <div className="maleta-metric-card">
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-text)' }}>{totalUnidades}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Unidades</div>
          </div>

          <div className="maleta-metric-card">
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#a855f7' }}>{totalModelos}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Grupos / Modelos</div>
          </div>

          <div className="maleta-metric-card">
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--raupp-orange)' }}>{solicitacoes.length}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Pedidos Central</div>
          </div>

          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            className="maleta-metric-card"
            style={{
              background: itensEmAlerta.length > 0 ? 'var(--danger-bg)' : 'var(--ok-bg)',
              borderColor: itensEmAlerta.length > 0 ? 'var(--danger-border)' : 'var(--ok-border)',
              cursor: 'pointer',
              fontFamily: 'inherit'
            }}
          >
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: itensEmAlerta.length > 0 ? 'var(--danger-text)' : 'var(--ok-text)' }}>
              {itensEmAlerta.length}
            </div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: itensEmAlerta.length > 0 ? 'var(--danger-text)' : 'var(--ok-text)' }}>
              {itensEmAlerta.length > 0 ? 'Alerta Reposição' : 'Nível Seguro'}
            </div>
          </button>
        </div>
      </div>

      {/* Busca e Filtros */}
      <div style={{ marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div className="search-input-box">
          <i className="fa-solid fa-magnifying-glass search-input-icon" aria-hidden="true"></i>
          <input
            type="text"
            className="input-styled search-input-field"
            placeholder="Buscar suprimento por código, nome, marca ou modelo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="search-clear-btn"
              aria-label="Limpar busca de suprimentos"
            >
              &times;
            </button>
          )}
        </div>

        {/* Filtros de Marca */}
        <div className="city-filter-scroll">
          <button
            type="button"
            onClick={() => handleSelectBrand('todos')}
            className={`city-chip-btn ${brandFilter === 'todos' ? 'active' : ''}`}
          >
            <span>Todas Marcas</span>
            <span className="city-chip-count">{estoque.length}</span>
          </button>

          {brands.map(b => {
            const isActive = brandFilter === b.name;
            return (
              <button
                key={b.name}
                type="button"
                onClick={() => handleSelectBrand(isActive ? 'todos' : b.name)}
                className={`city-chip-btn ${isActive ? 'active' : ''}`}
              >
                <span>{b.name}</span>
                <span className="city-chip-count">{b.count}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            className="city-chip-btn"
          >
            <i className="fa-solid fa-clock-rotate-left" style={{ color: 'var(--accent-text)' }}></i>
            <span>Kardex</span>
          </button>
        </div>

        {/* Select de Modelo + Categoria + Expandir/Recolher */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: '1 1 200px' }}>
            <select
              className="input-styled"
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              style={{ fontSize: '0.84rem' }}
            >
              <option value="">
                {brandFilter === 'todos'
                  ? `Todos os modelos (${availableModels.length})`
                  : `Todos os modelos ${brandFilter} (${availableModels.length})`}
              </option>
              {availableModels.map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {categoriasUnicas.length > 1 && (
            <select
              className="input-styled"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              style={{ flex: '0 1 160px', fontSize: '0.84rem' }}
            >
              <option value="todos">Todas categorias</option>
              {categoriasUnicas.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          )}

          {filteredGroups.length > 1 && (
            <button
              type="button"
              onClick={handleToggleAllGroups}
              className="btn-mobile btn-neutral btn-mobile--compact"
            >
              <i className={`fa-solid ${allCollapsed ? 'fa-angles-down' : 'fa-angles-up'}`} style={{ color: 'var(--accent-text)' }}></i>
              <span>{allCollapsed ? 'Expandir Todos' : 'Recolher Todos'}</span>
            </button>
          )}

          {(brandFilter !== 'todos' || modelFilter || searchTerm || categoryFilter !== 'todos') && (
            <button
              type="button"
              onClick={() => {
                setBrandFilter('todos');
                setModelFilter('');
                setCategoryFilter('todos');
                setSearchTerm('');
              }}
              className="btn-mobile btn-danger-soft btn-mobile--compact"
            >
              <i className="fa-solid fa-xmark"></i> Limpar
            </button>
          )}
        </div>

        <div className="tabular-nums" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', padding: '0 2px' }}>
          Exibindo <strong style={{ color: 'var(--text-primary)' }}>{totalFilteredCount}</strong> suprimentos em{' '}
          <strong style={{ color: 'var(--accent-text)' }}>{filteredGroups.length}</strong>{' '}
          {filteredGroups.length === 1 ? 'grupo de modelo' : 'grupos de modelos'}
        </div>
      </div>

      {/* Grupos por Marca e Modelo */}
      {filteredGroups.length === 0 ? (
        <div className="closed-os-empty">
          <i className="fa-solid fa-box-open" style={{ color: 'var(--text-muted)' }}></i>
          <p>Nenhum suprimento encontrado com este filtro.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filteredGroups.map(group => {
            const isCollapsed = Boolean(collapsedGroups[group.key]);
            const accent = getBrandAccent(group.marca);

            return (
              <section
                key={group.key}
                className={`maleta-group-section ${group.alertas > 0 ? 'maleta-group-section--alert' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  className="maleta-group-header"
                  style={{
                    borderBottom: isCollapsed ? 'none' : '1px solid var(--border-subtle)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
                    <span
                      style={{
                        background: accent.bg,
                        border: `1px solid ${accent.border}`,
                        color: accent.text,
                        padding: '3px 9px',
                        borderRadius: '7px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        letterSpacing: '0.03em',
                        textTransform: 'uppercase',
                        flexShrink: 0
                      }}
                    >
                      {group.marca}
                    </span>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                      {group.modelos.length > 0 ? (
                        group.modelos.map(mod => (
                          <span
                            key={mod}
                            style={{
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              color: 'var(--text-primary)',
                              background: 'var(--bg-surface-sub)',
                              border: '1px solid var(--border-subtle)',
                              padding: '2px 8px',
                              borderRadius: '6px'
                            }}
                          >
                            {mod}
                          </span>
                        ))
                      ) : (
                        <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-body)' }}>
                          Uso Geral
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="tabular-nums" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {group.items.length} {group.items.length === 1 ? 'item' : 'itens'} · {group.totalUnidades} un
                    </span>
                    {group.alertas > 0 && (
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--danger-text)' }}>
                        {group.alertas} alerta{group.alertas > 1 ? 's' : ''}
                      </span>
                    )}
                    <i
                      className={`fa-solid ${isCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'}`}
                      style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}
                    ></i>
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="maleta-cards-grid" style={{ padding: '12px' }}>
                    {group.items.map(item => {
                      const isZero = item.quantidade === 0;
                      const isLow = item.quantidade <= item.qtdMinima && !isZero;

                      const statusColor = isZero
                        ? 'var(--danger-text)'
                        : isLow
                        ? 'var(--warn-text)'
                        : 'var(--ok-text)';
                      const statusLabel = isZero
                        ? 'Sem estoque'
                        : isLow
                        ? `Baixo (${item.quantidade})`
                        : `${item.quantidade} ${item.unidade || 'un'}`;

                      return (
                        <div
                          key={item.id}
                          className={`maleta-item-card ${isZero ? 'maleta-item-card--zero' : isLow ? 'maleta-item-card--low' : ''}`}
                        >
                          <div>
                            <div className="meta-inline-row" style={{ justifyContent: 'space-between', marginBottom: '6px' }}>
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                                {item.codigo}
                              </span>
                              <span style={{ fontSize: '0.74rem', fontWeight: 800, color: statusColor }}>
                                {statusLabel}
                              </span>
                            </div>

                            <h3 style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 10px 0', lineHeight: 1.32 }}>
                              {item.nome}
                            </h3>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              paddingTop: '10px',
                              borderTop: '1px solid var(--border-subtle)',
                              gap: '8px'
                            }}
                          >
                            <div className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              Mínimo: {item.qtdMinima} {item.unidade}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() => handleUpdateQtd(item.id, -1, 'Baixa manual via app')}
                                disabled={item.quantidade === 0 || updatingId !== null}
                                title="Dar baixa em 1 unidade"
                                aria-label={`Dar baixa em 1 unidade de ${item.nome}`}
                                className="qty-step-btn qty-step-btn--minus"
                              >
                                <i className={`fa-solid ${updatingId === item.id ? 'fa-spinner fa-spin' : 'fa-minus'}`}></i>
                              </button>

                              <span className="tabular-nums" style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)', minWidth: '26px', textAlign: 'center' }}>
                                {item.quantidade}
                              </span>

                              <button
                                type="button"
                                onClick={() => handleUpdateQtd(item.id, 1, 'Entrada manual via app')}
                                disabled={updatingId !== null}
                                title="Adicionar 1 unidade"
                                aria-label={`Adicionar 1 unidade de ${item.nome}`}
                                className="qty-step-btn qty-step-btn--plus"
                              >
                                <i className={`fa-solid ${updatingId === item.id ? 'fa-spinner fa-spin' : 'fa-plus'}`}></i>
                              </button>
                            </div>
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

      {showAddModal && (
        <AddPecaModal
          newPeca={newPeca}
          onChangeNewPeca={setNewPeca}
          submitting={submittingPeca}
          onSubmit={handleCreatePeca}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {showReposicaoModal && (
        <SolicitarReposicaoModal
          solicitarData={solicitarData}
          onChangeSolicitarData={setSolicitarData}
          allGrouped={allGrouped}
          submitting={submittingReposicao}
          onSubmit={handleSendSolicitacao}
          onClose={() => setShowReposicaoModal(false)}
        />
      )}

      {showHistoryModal && (
        <MaletaHistoryModal
          historico={historico}
          onClose={() => setShowHistoryModal(false)}
        />
      )}
    </div>
  );
}
