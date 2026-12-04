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

  // Estados dos Formulários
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

  // Estatísticas do Estoque Volante
  const totalModelos = allGrouped.length;
  const totalUnidades = estoque.reduce((acc, item) => acc + (item.quantidade || 0), 0);
  const itensEmAlerta = estoque.filter(item => item.quantidade <= item.qtdMinima);

  return (
    <div className="maleta-wrapper">
      {/* Banner Responsivo da Maleta */}
      <div className="maleta-banner">
        <div className="maleta-banner-header">
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: '#f8fafc', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-briefcase" style={{ color: '#00a2e8' }}></i>
              Estoque Volante do Técnico
            </h2>
            <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: '4px 0 0 0' }}>
              Suprimentos e peças separados por marca e modelo compatível
            </p>
          </div>

          <div className="maleta-banner-actions">
            <button
              onClick={() => setShowReposicaoModal(true)}
              className="btn-mobile"
              style={{
                background: 'rgba(249, 115, 22, 0.2)',
                color: '#fb923c',
                border: '1px solid rgba(249, 115, 22, 0.4)',
                fontSize: '0.8rem'
              }}
            >
              <i className="fa-solid fa-paper-plane"></i> Pedir Reposição
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="btn-mobile"
              style={{
                background: 'rgba(0, 162, 232, 0.2)',
                color: '#38bdf8',
                border: '1px solid rgba(0, 162, 232, 0.4)',
                fontSize: '0.8rem'
              }}
            >
              <i className="fa-solid fa-plus"></i> Nova Peça
            </button>
          </div>
        </div>

        {/* Grid de Métricas Responsivo */}
        <div className="maleta-metrics-grid">
          <div style={{ background: 'rgba(255, 255, 255, 0.04)', borderRadius: '10px', padding: '10px', border: '1px solid rgba(255, 255, 255, 0.05)', textAlign: 'center' }}>
            <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#38bdf8' }}>{totalUnidades}</div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Unidades</div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.04)', borderRadius: '10px', padding: '10px', border: '1px solid rgba(255, 255, 255, 0.05)', textAlign: 'center' }}>
            <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#a855f7' }}>{totalModelos}</div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Grupos / Modelos</div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.04)', borderRadius: '10px', padding: '10px', border: '1px solid rgba(255, 255, 255, 0.05)', textAlign: 'center' }}>
            <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#f97316' }}>{solicitacoes.length}</div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Pedidos Central</div>
          </div>

          <div
            onClick={() => setShowHistoryModal(true)}
            style={{
              background: itensEmAlerta.length > 0 ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.12)',
              borderRadius: '10px',
              padding: '10px',
              border: `1px solid ${itensEmAlerta.length > 0 ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
              textAlign: 'center',
              cursor: 'pointer'
            }}
          >
            <div style={{ fontSize: '1.2rem', fontWeight: '800', color: itensEmAlerta.length > 0 ? '#f87171' : '#34d399' }}>
              {itensEmAlerta.length}
            </div>
            <div style={{ fontSize: '0.7rem', color: itensEmAlerta.length > 0 ? '#fca5a5' : '#6ee7b7', textTransform: 'uppercase' }}>
              {itensEmAlerta.length > 0 ? '⚠️ Alerta Reposição' : '✅ Nível Seguro'}
            </div>
          </div>
        </div>
      </div>

      {/* Barra de Busca e Filtros por Marca / Modelo */}
      <div style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ position: 'relative' }}>
          <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}></i>
          <input
            type="text"
            className="input-styled"
            placeholder="Buscar suprimento por código, nome, marca ou modelo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingLeft: '40px' }}
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '1.2rem' }}
            >
              &times;
            </button>
          )}
        </div>

        {/* Chips de Marca (Brother, HP, Lexmark, Pantum, Samsung...) */}
        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
          <button
            onClick={() => handleSelectBrand('todos')}
            style={{
              padding: '6px 14px',
              borderRadius: '20px',
              border: brandFilter === 'todos' ? '1px solid rgba(56, 189, 248, 0.5)' : '1px solid rgba(255,255,255,0.08)',
              fontSize: '0.78rem',
              fontWeight: '600',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              background: brandFilter === 'todos' ? '#00a2e8' : 'rgba(255,255,255,0.06)',
              color: brandFilter === 'todos' ? '#ffffff' : '#94a3b8'
            }}
          >
            Todas Marcas ({estoque.length})
          </button>

          {brands.map(b => {
            const isActive = brandFilter === b.name;
            const accent = getBrandAccent(b.name);
            return (
              <button
                key={b.name}
                onClick={() => handleSelectBrand(isActive ? 'todos' : b.name)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '20px',
                  border: `1px solid ${isActive ? accent.border : 'rgba(255,255,255,0.08)'}`,
                  fontSize: '0.78rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  background: isActive ? accent.bg : 'rgba(255,255,255,0.05)',
                  color: isActive ? accent.text : '#cbd5e1'
                }}
              >
                {b.name} ({b.count})
              </button>
            );
          })}

          <button
            onClick={() => setShowHistoryModal(true)}
            style={{
              padding: '6px 14px',
              borderRadius: '20px',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              fontSize: '0.78rem',
              fontWeight: '600',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              background: 'rgba(30, 41, 59, 0.6)',
              color: '#cbd5e1',
              flexShrink: 0
            }}
          >
            <i className="fa-solid fa-clock-rotate-left" style={{ marginRight: '6px', color: '#38bdf8' }}></i>
            Kardex
          </button>
        </div>

        {/* Linha de Filtro por Modelo Específico + Controle dos Grupos */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: '1 1 200px', position: 'relative' }}>
            <select
              className="input-styled"
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              style={{ fontSize: '0.82rem', padding: '9px 12px' }}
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
              style={{ flex: '0 1 150px', fontSize: '0.82rem', padding: '9px 12px' }}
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
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.05)',
                color: '#cbd5e1',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <i className={`fa-solid ${allCollapsed ? 'fa-angles-down' : 'fa-angles-up'}`} style={{ marginRight: '6px', color: '#38bdf8' }}></i>
              {allCollapsed ? 'Expandir Todos' : 'Recolher Todos'}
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
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(244, 63, 94, 0.35)',
                background: 'rgba(244, 63, 94, 0.14)',
                color: '#fb7185',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-xmark" style={{ marginRight: '4px' }}></i>
              Limpar
            </button>
          )}
        </div>

        <div style={{ fontSize: '0.76rem', color: '#94a3b8', display: 'flex', justifyContent: 'space-between', padding: '0 2px' }}>
          <span>
            Exibindo <strong style={{ color: '#e2e8f0' }}>{totalFilteredCount}</strong> suprimentos em <strong style={{ color: '#38bdf8' }}>{filteredGroups.length}</strong> {filteredGroups.length === 1 ? 'grupo de modelo' : 'grupos de modelos'}
          </span>
        </div>
      </div>

      {/* Seções Agrupadas por Marca e Modelo Compatível */}
      {filteredGroups.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: '#94a3b8', background: 'rgba(15, 23, 42, 0.4)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.1)' }}>
          <i className="fa-solid fa-box-open fa-3x" style={{ opacity: 0.4 }}></i>
          <p style={{ marginTop: '12px', fontWeight: 500 }}>Nenhum suprimento encontrado com este filtro.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filteredGroups.map(group => {
            const isCollapsed = Boolean(collapsedGroups[group.key]);
            const accent = getBrandAccent(group.marca);

            return (
              <section
                key={group.key}
                style={{
                  background: 'rgba(13, 18, 30, 0.72)',
                  border: `1px solid ${group.alertas > 0 ? 'rgba(245, 158, 11, 0.32)' : 'rgba(255, 255, 255, 0.08)'}`,
                  borderRadius: '16px',
                  overflow: 'hidden'
                }}
              >
                {/* Cabeçalho do Grupo (Marca + Modelos Compatíveis) */}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '12px 14px',
                    background: 'rgba(255, 255, 255, 0.03)',
                    border: 'none',
                    borderBottom: isCollapsed ? 'none' : '1px solid rgba(255, 255, 255, 0.06)',
                    cursor: 'pointer',
                    textAlign: 'left'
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
                        letterSpacing: '0.4px',
                        textTransform: 'uppercase',
                        flexShrink: 0
                      }}
                    >
                      {group.marca}
                    </span>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                      {group.modelos.length > 0 ? (
                        group.modelos.map(mod => (
                          <span
                            key={mod}
                            style={{
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              color: '#f1f5f9',
                              background: 'rgba(255, 255, 255, 0.07)',
                              padding: '2px 8px',
                              borderRadius: '6px'
                            }}
                          >
                            {mod}
                          </span>
                        ))
                      ) : (
                        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#cbd5e1' }}>
                          Uso Geral
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94a3b8' }}>
                      {group.items.length} {group.items.length === 1 ? 'item' : 'itens'} • {group.totalUnidades} un
                    </span>
                    {group.alertas > 0 && (
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: 'rgba(239, 68, 68, 0.2)',
                          color: '#f87171',
                          padding: '2px 7px',
                          borderRadius: '10px'
                        }}
                      >
                        {group.alertas} alerta{group.alertas > 1 ? 's' : ''}
                      </span>
                    )}
                    <i
                      className={`fa-solid ${isCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'}`}
                      style={{ color: '#64748b', fontSize: '0.8rem' }}
                    ></i>
                  </div>
                </button>

                {/* Cards dos Suprimentos deste Modelo */}
                {!isCollapsed && (
                  <div className="maleta-cards-grid" style={{ padding: '12px' }}>
                    {group.items.map(item => {
                      const isZero = item.quantidade === 0;
                      const isLow = item.quantidade <= item.qtdMinima && !isZero;

                      let badgeBg = 'rgba(16, 185, 129, 0.15)';
                      let badgeColor = '#34d399';
                      let badgeText = `${item.quantidade} ${item.unidade || 'unid'}`;

                      if (isZero) {
                        badgeBg = 'rgba(239, 68, 68, 0.2)';
                        badgeColor = '#f87171';
                        badgeText = 'SEM ESTOQUE (0)';
                      } else if (isLow) {
                        badgeBg = 'rgba(245, 158, 11, 0.2)';
                        badgeColor = '#fbbf24';
                        badgeText = `BAIXO (${item.quantidade} ${item.unidade || 'unid'})`;
                      }

                      return (
                        <div
                          key={item.id}
                          style={{
                            background: 'rgba(15, 23, 42, 0.78)',
                            borderRadius: '12px',
                            border: isZero
                              ? '1px solid rgba(239, 68, 68, 0.4)'
                              : isLow
                              ? '1px solid rgba(245, 158, 11, 0.4)'
                              : '1px solid rgba(255, 255, 255, 0.08)',
                            padding: '12px 14px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.18)'
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.72rem', fontWeight: '700', padding: '2px 8px', borderRadius: '6px', background: 'rgba(255, 255, 255, 0.06)', color: '#94a3b8', letterSpacing: '0.5px' }}>
                                {item.codigo}
                              </span>
                              <span style={{ fontSize: '0.72rem', fontWeight: '700', padding: '3px 10px', borderRadius: '12px', background: badgeBg, color: badgeColor }}>
                                {badgeText}
                              </span>
                            </div>

                            <h3 style={{ fontSize: '0.94rem', fontWeight: '700', color: '#f8fafc', margin: '0 0 10px 0', lineHeight: 1.3 }}>
                              {item.nome}
                            </h3>
                          </div>

                          {/* Ações Rápidas de Ajuste (+ Entrada / - Baixa) */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.06)', gap: '8px' }}>
                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                              Mínimo: {item.qtdMinima} {item.unidade}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => handleUpdateQtd(item.id, -1, 'Baixa manual via app')}
                                disabled={item.quantidade === 0 || updatingId !== null}
                                title="Dar baixa em 1 unidade"
                                style={{
                                  width: '32px',
                                  height: '32px',
                                  borderRadius: '8px',
                                  border: '1px solid rgba(239, 68, 68, 0.3)',
                                  background: 'rgba(239, 68, 68, 0.15)',
                                  color: '#f87171',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: item.quantidade === 0 || updatingId !== null ? 'not-allowed' : 'pointer',
                                  opacity: item.quantidade === 0 || updatingId !== null ? 0.4 : 1
                                }}
                              >
                                <i className={`fa-solid ${updatingId === item.id ? 'fa-spinner fa-spin' : 'fa-minus'}`}></i>
                              </button>

                              <span style={{ fontSize: '0.9rem', fontWeight: '700', color: '#f8fafc', minWidth: '24px', textAlign: 'center' }}>
                                {item.quantidade}
                              </span>

                              <button
                                type="button"
                                onClick={() => handleUpdateQtd(item.id, 1, 'Entrada manual via app')}
                                disabled={updatingId !== null}
                                title="Adicionar 1 unidade"
                                style={{
                                  width: '32px',
                                  height: '32px',
                                  borderRadius: '8px',
                                  border: '1px solid rgba(16, 185, 129, 0.3)',
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: '#34d399',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: updatingId !== null ? 'not-allowed' : 'pointer',
                                  opacity: updatingId !== null ? 0.5 : 1
                                }}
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

      {/* Modal de Cadastro de Nova Peça */}
      {showAddModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-title-row">
              <h3 className="modal-title">
                <i className="fa-solid fa-box-archive" style={{ color: '#38bdf8', marginRight: '8px' }}></i>
                Cadastrar Peça na Maleta
              </h3>
              <button className="modal-close-icon" onClick={() => setShowAddModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleCreatePeca}>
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
                  <label className="form-label-styled">Código Peça/SKU</label>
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
                <div className="form-group-field">
                  <label className="form-label-styled">Qtd Inicial</label>
                  <input
                    type="number"
                    className="input-styled"
                    value={newPeca.quantidade}
                    onChange={(e) => setNewPeca({ ...newPeca, quantidade: e.target.value })}
                    min="0"
                  />
                </div>

                <div className="form-group-field">
                  <label className="form-label-styled">Qtd Mínima Alerta</label>
                  <input
                    type="number"
                    className="input-styled"
                    value={newPeca.qtdMinima}
                    onChange={(e) => setNewPeca({ ...newPeca, qtdMinima: e.target.value })}
                    min="1"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button
                  type="button"
                  className="btn-mobile"
                  onClick={() => setShowAddModal(false)}
                  disabled={submittingPeca}
                  style={{ flex: 1, background: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn-mobile btn-complete" disabled={submittingPeca} style={{ flex: 1 }}>
                  <i className={`fa-solid ${submittingPeca ? 'fa-spinner fa-spin' : 'fa-check'}`}></i>{' '}
                  {submittingPeca ? 'Salvando...' : 'Cadastrar Peça'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Solicitação de Reposição (Agrupado por Marca/Modelo) */}
      {showReposicaoModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-title-row">
              <h3 className="modal-title">
                <i className="fa-solid fa-paper-plane" style={{ color: '#f97316', marginRight: '8px' }}></i>
                Solicitar Reposição ao Almoxarifado
              </h3>
              <button className="modal-close-icon" onClick={() => setShowReposicaoModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleSendSolicitacao}>
              <div className="form-group-field">
                <label className="form-label-styled">Selecione o Suprimento (por Modelo) *</label>
                <select
                  className="input-styled"
                  value={solicitarData.pecaId}
                  onChange={(e) => setSolicitarData({ ...solicitarData, pecaId: e.target.value })}
                  required
                >
                  <option value="">-- Escolha uma peça --</option>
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
                  className="input-styled"
                  value={solicitarData.quantidade}
                  onChange={(e) => setSolicitarData({ ...solicitarData, quantidade: e.target.value })}
                  min="1"
                  required
                />
              </div>

              <div className="form-group-field">
                <label className="form-label-styled">Observação / Urgência</label>
                <textarea
                  className="input-styled"
                  rows="2"
                  placeholder="Ex: Preciso de urgência para o chamado do cliente X amanhã cedo..."
                  value={solicitarData.observacao}
                  onChange={(e) => setSolicitarData({ ...solicitarData, observacao: e.target.value })}
                ></textarea>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button
                  type="button"
                  className="btn-mobile"
                  onClick={() => setShowReposicaoModal(false)}
                  disabled={submittingReposicao}
                  style={{ flex: 1, background: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn-mobile" disabled={submittingReposicao} style={{ flex: 1, background: '#f97316', color: '#ffffff' }}>
                  <i className={`fa-solid ${submittingReposicao ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>{' '}
                  {submittingReposicao ? 'Enviando...' : 'Enviar Pedido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Histórico de Movimentações (Kardex) */}
      {showHistoryModal && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '550px' }}>
            <div className="modal-title-row">
              <h3 className="modal-title">
                <i className="fa-solid fa-clock-rotate-left" style={{ color: '#38bdf8', marginRight: '8px' }}></i>
                Movimentações & Kardex
              </h3>
              <button type="button" className="modal-close-icon" onClick={() => setShowHistoryModal(false)}>&times;</button>
            </div>

            <div style={{ maxHeight: '350px', overflowY: 'auto', paddingRight: '4px' }}>
              {historico.length === 0 ? (
                <p style={{ textAlign: 'center', color: '#94a3b8', padding: '20px' }}>Nenhuma movimentação registrada até o momento.</p>
              ) : (
                historico.map(h => {
                  const parsedDt = h.data ? new Date(h.data) : null;
                  const dataFmt = parsedDt && !Number.isNaN(parsedDt.getTime())
                    ? parsedDt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                    : 'Data não informada';
                  const tipoLower = String(h.tipo || '').toLowerCase();
                  const isBaixa = tipoLower.includes('saída') || tipoLower.includes('saida') || tipoLower.includes('(-)') || tipoLower.includes('baixa');
                  const isSolicitacao = tipoLower.includes('solicitacao') || tipoLower.includes('solicitação');

                  let icon = isBaixa ? 'fa-minus-circle' : isSolicitacao ? 'fa-paper-plane' : 'fa-plus-circle';
                  let iconColor = isBaixa ? '#f87171' : isSolicitacao ? '#fb923c' : '#34d399';

                  return (
                    <div
                      key={h.id}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                        marginBottom: '8px',
                        fontSize: '0.8rem'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', flexWrap: 'wrap', gap: '4px' }}>
                        <span style={{ fontWeight: '700', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <i className={`fa-solid ${icon}`} style={{ color: iconColor }}></i>
                          {h.pecaNome}
                        </span>
                        <span style={{ color: '#64748b', fontSize: '0.72rem' }}>{dataFmt}</span>
                      </div>
                      <div style={{ color: '#94a3b8', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                        <span>{h.detalhe}</span>
                        <span style={{ fontWeight: '700', color: iconColor }}>
                          {isBaixa ? '-' : isSolicitacao ? 'solic. ' : '+'}{h.quantidade} unid
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
