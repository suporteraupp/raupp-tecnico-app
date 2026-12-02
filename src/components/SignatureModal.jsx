import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { getEstoqueVolante } from '../services/supabase/produtosService';
import { extractPrinterInfo } from '../domain/equipamentos/brandDetector';
import { classifySupplyForOs, groupSuppliesByModel } from '../domain/produtos/supplyOrganizer';
import {
  createInitialChecklistData,
  getChecklistStats,
  formatChecklistForLaudo
} from '../domain/chamados/checklistTemplate';
import { OsChecklistSection } from './OsChecklistSection';

export function SignatureModal({ os, onClose, onSubmit, showToast }) {
  const canvasRef = useRef(null);
  const signatureDataRef = useRef(null);

  const [step, setStep] = useState(1); // 1: Checklist, 2: Laudo & Peças, 3: Assinatura
  const [laudo, setLaudo] = useState('');
  const [contadorPb, setContadorPb] = useState('');
  const [contadorCor, setContadorCor] = useState('');
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [loading, setLoading] = useState(false);

  // Peças da Maleta
  const [estoqueVolante, setEstoqueVolante] = useState([]);
  const [selectedPecaId, setSelectedPecaId] = useState('');
  const [qtdPecaUsada, setQtdPecaUsada] = useState('1');
  const [pecasUtilizadas, setPecasUtilizadas] = useState([]);
  const [showAllModels, setShowAllModels] = useState(false);

  // Checklist Técnico (7 categorias, 20 itens + observações)
  const [checklistData, setChecklistData] = useState(() => createInitialChecklistData());
  const [expandedCategories, setExpandedCategories] = useState({ 0: true });

  const checklistStats = useMemo(
    () => getChecklistStats(checklistData.checklist),
    [checklistData.checklist]
  );

  const printerInfo = useMemo(
    () => extractPrinterInfo(os?.equipamento || {}, os || {}),
    [os]
  );

  const handleToggleCategory = (catIdx) => {
    setExpandedCategories(prev => ({ ...prev, [catIdx]: !prev[catIdx] }));
  };

  const handleSetItemStatus = (catIdx, itemIdx, nextStatus) => {
    setChecklistData(prev => ({
      ...prev,
      checklist: prev.checklist.map((cat, cIdx) =>
        cIdx !== catIdx
          ? cat
          : {
              ...cat,
              itens: cat.itens.map((item, iIdx) =>
                iIdx !== itemIdx ? item : { ...item, status: nextStatus }
              )
            }
      )
    }));
  };

  const handleMarkCategoryOk = (catIdx) => {
    setChecklistData(prev => ({
      ...prev,
      checklist: prev.checklist.map((cat, cIdx) =>
        cIdx !== catIdx
          ? cat
          : {
              ...cat,
              itens: cat.itens.map(item => ({ ...item, status: 'ok' }))
            }
      )
    }));
  };

  const handleChangeChecklistObs = (value) => {
    setChecklistData(prev => ({ ...prev, observacoes: value }));
  };

  useEffect(() => {
    let active = true;
    async function loadItems() {
      try {
        const items = await getEstoqueVolante();
        if (active) {
          setEstoqueVolante(items.filter(i => i.quantidade > 0));
        }
      } catch (err) {
        console.warn('Erro ao carregar peças da maleta:', err);
      }
    }
    loadItems();
    return () => {
      active = false;
    };
  }, []);

  const { compatibleItems, sameBrandGroups, otherGroups } = useMemo(() => {
    const exact = [];
    const sameBrand = [];
    const others = [];

    estoqueVolante.forEach(item => {
      const tier = classifySupplyForOs(item, os);
      if (tier === 'exact') exact.push(item);
      else if (tier === 'brand') sameBrand.push(item);
      else others.push(item);
    });

    exact.sort((a, b) => a.nome.localeCompare(b.nome));

    return {
      compatibleItems: exact,
      sameBrandGroups: groupSuppliesByModel(sameBrand),
      otherGroups: groupSuppliesByModel(others)
    };
  }, [estoqueVolante, os]);

  const hasExactMatches = compatibleItems.length > 0;
  const showingOnlyCompatible = hasExactMatches && !showAllModels;

  const handleAddPecaOS = () => {
    if (!selectedPecaId) {
      showToast('Selecione uma peça da maleta.', 'warning');
      return;
    }

    const pecaObj = estoqueVolante.find(p => String(p.id) === String(selectedPecaId));
    if (!pecaObj) return;

    const qtd = parseInt(qtdPecaUsada, 10);
    if (isNaN(qtd) || qtd < 1) {
      showToast('Informe uma quantidade válida (mínimo 1).', 'warning');
      return;
    }

    const existente = pecasUtilizadas.find(p => String(p.id) === String(pecaObj.id));
    const qtdAcumulada = (existente ? existente.qtdUtilizada : 0) + qtd;

    if (qtdAcumulada > pecaObj.quantidade) {
      showToast(`Você possui apenas ${pecaObj.quantidade} unidades de ${pecaObj.nome} na maleta.`, 'warning');
      return;
    }

    if (existente) {
      setPecasUtilizadas(prev =>
        prev.map(p =>
          String(p.id) === String(pecaObj.id)
            ? { ...p, qtdUtilizada: p.qtdUtilizada + qtd }
            : p
        )
      );
    } else {
      setPecasUtilizadas(prev => [
        ...prev,
        {
          id: pecaObj.id,
          nome: pecaObj.nome,
          codigo: pecaObj.codigo,
          qtdUtilizada: qtd
        }
      ]);
    }

    setSelectedPecaId('');
    setQtdPecaUsada('1');
    showToast(`Peça "${pecaObj.nome}" adicionada à OS.`, 'info');
  };

  const handleRemovePecaOS = (id) => {
    setPecasUtilizadas(prev => prev.filter(p => String(p.id) !== String(id)));
  };

  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width <= 0) return;

    canvas.width = rect.width;
    canvas.height = 170;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (signatureDataRef.current) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = signatureDataRef.current;
    }
  }, []);

  useEffect(() => {
    if (step !== 3) return;
    const rafId = requestAnimationFrame(() => initCanvas());

    const handleResize = () => {
      if (canvasRef.current && canvasRef.current.parentElement) {
        const rect = canvasRef.current.parentElement.getBoundingClientRect();
        if (rect.width > 0 && canvasRef.current.width !== rect.width) {
          initCanvas();
        }
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [step, initCanvas]);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    if (e.touches && e.touches.length > 0) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top
      };
    }
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  const handleStart = (e) => {
    e.preventDefault();
    setIsDrawing(true);
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const handleMove = (e) => {
    if (!isDrawing) return;
    e.preventDefault();
    if (!hasSignature) {
      setHasSignature(true);
    }
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handleEnd = () => {
    if (isDrawing && canvasRef.current && hasSignature) {
      try {
        signatureDataRef.current = canvasRef.current.toDataURL('image/png');
      } catch {
        // ignore canvas export failure
      }
    }
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    signatureDataRef.current = null;
    setHasSignature(false);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (checklistStats.pendentes > 0) {
        const firstPendingIdx = checklistData.checklist.findIndex(cat =>
          cat.itens.some(item => item.status === 'pendente')
        );
        if (firstPendingIdx !== -1) {
          setExpandedCategories(prev => ({ ...prev, [firstPendingIdx]: true }));
          const catName = checklistData.checklist[firstPendingIdx].categoria;
          showToast(
            `Faltam ${checklistStats.pendentes} item(ns) no checklist (${catName}).`,
            'warning'
          );
          return;
        }
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!laudo.trim()) {
        showToast('Descreva o laudo técnico antes de avançar.', 'warning');
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (checklistStats.pendentes > 0) {
      const firstPendingIdx = checklistData.checklist.findIndex(cat =>
        cat.itens.some(item => item.status === 'pendente')
      );
      setStep(1);
      if (firstPendingIdx !== -1) {
        setExpandedCategories(prev => ({ ...prev, [firstPendingIdx]: true }));
        const catName = checklistData.checklist[firstPendingIdx].categoria;
        showToast(
          `Faltam ${checklistStats.pendentes} item(ns) no checklist (${catName}).`,
          'warning'
        );
      } else {
        showToast('Preencha todos os itens do checklist técnico antes de concluir.', 'warning');
      }
      return;
    }

    if (!laudo.trim()) {
      setStep(2);
      showToast('Por favor, descreva o laudo técnico do atendimento.', 'warning');
      return;
    }

    const signatureBase64 = canvasRef.current && hasSignature
      ? canvasRef.current.toDataURL('image/png')
      : signatureDataRef.current;

    if (!hasSignature || !signatureBase64) {
      setStep(3);
      showToast('Solicite a assinatura do cliente antes de concluir.', 'warning');
      return;
    }

    try {
      setLoading(true);

      const checklistPayload = {
        checklist: checklistData.checklist,
        observacoes: (checklistData.observacoes || '').trim()
      };

      const checklistSummaryText = formatChecklistForLaudo(checklistPayload);

      let resumoPecasText = '';
      if (pecasUtilizadas.length > 0) {
        resumoPecasText = '\n--- PEÇAS UTILIZADAS (ESTOQUE VOLANTE) ---\n' +
          pecasUtilizadas.map(p => `- ${p.qtdUtilizada}x ${p.nome} [${p.codigo}]`).join('\n');
      }

      const pbVal = contadorPb !== '' ? parseInt(contadorPb, 10) : undefined;
      const corVal = contadorCor !== '' ? parseInt(contadorCor, 10) : undefined;
      const contadoresParts = [];
      if (pbVal !== undefined && !isNaN(pbVal)) contadoresParts.push(`P&B: ${pbVal}`);
      if (corVal !== undefined && !isNaN(corVal)) contadoresParts.push(`Color: ${corVal}`);
      const resumoContadoresText = contadoresParts.length > 0
        ? `\n--- CONTADORES ---\n${contadoresParts.join(' | ')}`
        : '';

      const laudoSanitizado = laudo.trim()
        .replace(/---ASSINATURA---/g, '[ASSINATURA]')
        .replace(/\[Assinatura Digital\]:/g, '[Assinatura Digital]');

      const laudoCompleto = `${laudoSanitizado}${resumoPecasText}${resumoContadoresText}\n${checklistSummaryText}\n---ASSINATURA---\n${signatureBase64}`;

      await onSubmit(
        {
          status_chamado: 'concluido',
          laudo_tecnico: laudoCompleto,
          checklist_atendimento: checklistPayload,
          contador_pb_atendimento: pbVal !== undefined && !isNaN(pbVal) ? pbVal : undefined,
          contador_cor_atendimento: corVal !== undefined && !isNaN(corVal) ? corVal : undefined
        },
        pecasUtilizadas
      );
    } catch (err) {
      showToast(err.message || 'Erro ao finalizar chamado.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const clienteNome = os?.parceiro?.nome_principal || os?.solicitante_nome || '';
  const step1Done = checklistStats.pendentes === 0;
  const step2Done = laudo.trim().length > 0;
  const step3Done = hasSignature;

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        {/* Cabeçalho fixo */}
        <div className="modal-header">
          <div>
            <h3 className="modal-title">
              Concluir OS {os?.numero_os ? `#${os.numero_os}` : ''}
            </h3>
            <p className="modal-subtitle">
              {[clienteNome, printerInfo.fullPrinterName].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button type="button" className="modal-close-icon" onClick={onClose} aria-label="Fechar">
            &times;
          </button>
        </div>

        {/* Navegação em 3 etapas limpas */}
        <div className="wizard-steps" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={step === 1}
            onClick={() => setStep(1)}
            className={`wizard-step-btn ${step === 1 ? 'active' : ''} ${step1Done ? 'done' : ''}`}
          >
            <span className="wizard-step-num">
              {step1Done ? <i className="fa-solid fa-check"></i> : '1'}
            </span>
            <span className="wizard-step-label">Checklist</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 2}
            onClick={() => setStep(2)}
            className={`wizard-step-btn ${step === 2 ? 'active' : ''} ${step2Done ? 'done' : ''}`}
          >
            <span className="wizard-step-num">
              {step2Done ? <i className="fa-solid fa-check"></i> : '2'}
            </span>
            <span className="wizard-step-label">Laudo & Peças</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 3}
            onClick={() => setStep(3)}
            className={`wizard-step-btn ${step === 3 ? 'active' : ''} ${step3Done ? 'done' : ''}`}
          >
            <span className="wizard-step-num">
              {step3Done ? <i className="fa-solid fa-check"></i> : '3'}
            </span>
            <span className="wizard-step-label">Assinatura</span>
          </button>
        </div>

        {/* Corpo rolável da etapa ativa */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="modal-body">
            {step === 1 && (
              <OsChecklistSection
                checklistData={checklistData}
                expandedCategories={expandedCategories}
                onToggleCategory={handleToggleCategory}
                onSetItemStatus={handleSetItemStatus}
                onMarkCategoryOk={handleMarkCategoryOk}
                onChangeObservacoes={handleChangeChecklistObs}
              />
            )}

            {step === 2 && (
              <div>
                <div className="form-group-field">
                  <label className="form-label-styled">Laudo Técnico / Solução Aplicada *</label>
                  <textarea
                    className="input-styled"
                    rows="4"
                    placeholder="Descreva os testes executados, a causa do problema e a solução aplicada..."
                    value={laudo}
                    onChange={(e) => setLaudo(e.target.value)}
                  />
                </div>

                {/* Peças / Suprimentos */}
                <div className="form-group-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                    <label className="form-label-styled" style={{ margin: 0 }}>
                      Suprimentos / Peças Utilizadas
                    </label>

                    {hasExactMatches && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAllModels(prev => !prev);
                          setSelectedPecaId('');
                        }}
                        className="btn-text-toggle"
                        style={{ minHeight: '30px', padding: '2px 9px', fontSize: '0.74rem' }}
                      >
                        {showingOnlyCompatible
                          ? `Compatíveis (${compatibleItems.length}) · Ver todos`
                          : `Filtrar compatíveis (${compatibleItems.length})`}
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <select
                      className="input-styled"
                      style={{ flex: '3 1 200px' }}
                      value={selectedPecaId}
                      onChange={(e) => setSelectedPecaId(e.target.value)}
                    >
                      <option value="">
                        {showingOnlyCompatible
                          ? `Selecionar compatível com ${printerInfo.fullPrinterName} (${compatibleItems.length})`
                          : 'Selecionar peça ou suprimento da maleta'}
                      </option>

                      {compatibleItems.length > 0 && (
                        <optgroup label={`Compatíveis com ${printerInfo.fullPrinterName}`}>
                          {compatibleItems.map(p => (
                            <option key={p.id} value={String(p.id)}>
                              {p.nome} [{p.codigo}] ({p.quantidade} {p.unidade})
                            </option>
                          ))}
                        </optgroup>
                      )}

                      {!showingOnlyCompatible && sameBrandGroups.map(group => (
                        <optgroup key={group.key} label={`${group.label} (mesma marca)`}>
                          {group.items.map(p => (
                            <option key={p.id} value={String(p.id)}>
                              {p.nome} [{p.codigo}] ({p.quantidade} {p.unidade})
                            </option>
                          ))}
                        </optgroup>
                      ))}

                      {!showingOnlyCompatible && otherGroups.map(group => (
                        <optgroup key={group.key} label={group.label}>
                          {group.items.map(p => (
                            <option key={p.id} value={String(p.id)}>
                              {p.nome} [{p.codigo}] ({p.quantidade} {p.unidade})
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>

                    <div style={{ display: 'flex', gap: '6px', flex: '1 1 110px' }}>
                      <input
                        type="number"
                        className="input-styled tabular-nums"
                        style={{ textAlign: 'center' }}
                        value={qtdPecaUsada}
                        onChange={(e) => setQtdPecaUsada(e.target.value)}
                        min="1"
                        aria-label="Quantidade"
                      />
                      <button
                        type="button"
                        className="btn-mobile btn-primary"
                        onClick={handleAddPecaOS}
                        style={{ padding: '0 14px' }}
                        title="Adicionar peça à OS"
                      >
                        <i className="fa-solid fa-plus"></i>
                      </button>
                    </div>
                  </div>

                  {pecasUtilizadas.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
                      {pecasUtilizadas.map(p => (
                        <div key={p.id} className="selected-part-row">
                          <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                            <strong className="tabular-nums">{p.qtdUtilizada}x</strong> {p.nome}{' '}
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>[{p.codigo}]</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePecaOS(p.id)}
                            className="icon-btn icon-btn-danger"
                            style={{ width: '32px', height: '32px' }}
                            title="Remover peça"
                          >
                            <i className="fa-solid fa-trash-can"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Contadores */}
                <div className="form-row-responsive">
                  <div className="form-group-field" style={{ marginBottom: 0 }}>
                    <label className="form-label-styled">Contador P&B Atual</label>
                    <input
                      type="number"
                      className="input-styled tabular-nums"
                      placeholder="Ex: 15420"
                      value={contadorPb}
                      onChange={(e) => setContadorPb(e.target.value)}
                      min="0"
                    />
                  </div>
                  <div className="form-group-field" style={{ marginBottom: 0 }}>
                    <label className="form-label-styled">Contador Color Atual</label>
                    <input
                      type="number"
                      className="input-styled tabular-nums"
                      placeholder="Ex: 3200"
                      value={contadorCor}
                      onChange={(e) => setContadorCor(e.target.value)}
                      min="0"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                {/* Resumo conciso antes da assinatura */}
                <div className="closing-summary-box">
                  <div className="closing-summary-row">
                    <span>Checklist técnico</span>
                    <strong style={{ color: step1Done ? 'var(--status-success)' : 'var(--status-warning)' }}>
                      {checklistStats.avaliados}/{checklistStats.total} avaliados
                      {checklistStats.atencao > 0 ? ` (${checklistStats.atencao} atenção)` : ''}
                    </strong>
                  </div>
                  <div className="closing-summary-row">
                    <span>Peças da maleta</span>
                    <strong>
                      {pecasUtilizadas.length === 0
                        ? 'Nenhuma'
                        : `${pecasUtilizadas.reduce((acc, p) => acc + p.qtdUtilizada, 0)} unid (${pecasUtilizadas.length} item)`}
                    </strong>
                  </div>
                  {(contadorPb || contadorCor) && (
                    <div className="closing-summary-row">
                      <span>Contadores</span>
                      <strong>
                        {[contadorPb ? `P&B ${contadorPb}` : '', contadorCor ? `Color ${contadorCor}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </strong>
                    </div>
                  )}
                </div>

                <div className="form-group-field" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label className="form-label-styled" style={{ margin: 0 }}>
                      Assinatura do Cliente *
                    </label>
                    <button
                      type="button"
                      className="btn-text-toggle"
                      onClick={clearCanvas}
                      style={{ minHeight: '30px', padding: '2px 9px', fontSize: '0.74rem' }}
                    >
                      <i className="fa-solid fa-eraser"></i>
                      Limpar
                    </button>
                  </div>

                  <div className="signature-box">
                    <canvas
                      ref={canvasRef}
                      className="signature-canvas-element"
                      onTouchStart={handleStart}
                      onTouchMove={handleMove}
                      onTouchEnd={handleEnd}
                      onMouseDown={handleStart}
                      onMouseMove={handleMove}
                      onMouseUp={handleEnd}
                      onMouseLeave={handleEnd}
                    />
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                    Peça ao responsável para assinar no espaço branco acima.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Rodapé fixo com navegação clara */}
          <div className="modal-footer">
            {step === 1 ? (
              <button type="button" className="btn-mobile btn-ghost" onClick={onClose}>
                Cancelar
              </button>
            ) : (
              <button type="button" className="btn-mobile btn-secondary" onClick={() => setStep(step - 1)}>
                <i className="fa-solid fa-arrow-left"></i>
                Voltar
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                className="btn-mobile btn-primary"
                onClick={handleNextStep}
                style={{ flex: 1, maxWidth: '240px' }}
              >
                <span>{step === 1 ? 'Avançar para Laudo' : 'Avançar para Assinatura'}</span>
                <i className="fa-solid fa-arrow-right"></i>
              </button>
            ) : (
              <button
                type="submit"
                className="btn-mobile btn-complete"
                disabled={loading}
                style={{ flex: 1, maxWidth: '240px' }}
              >
                {loading ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    Concluindo...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-check"></i>
                    Concluir OS
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
