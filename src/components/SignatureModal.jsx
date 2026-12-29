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
import { EquipmentSwapSection } from './EquipmentSwapSection';
import { apiFetchEquipamentosDisponiveis } from '../services/supabase/equipamentosService';
import { apiFetchWhatsappTemplate } from '../services/supabase/whatsappService';
import {
  DEFAULT_OS_STATUS_TEMPLATE,
  resolveOsWhatsappTarget,
  renderOsStatusMessage,
  sanitizePhoneDigits
} from '../domain/whatsapp/osSummaryBuilder';
import {
  loadOsDraft,
  clearOsDraft,
  useOsDraftAutoSave
} from '../hooks/useOsDraft';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function SignatureModal({
  os,
  tecnicoNome = '',
  clientRemessas = [],
  onClose,
  onSubmit,
  showToast
}) {
  const isOnline = useOnlineStatus();
  const osId = os?.id_os_chamados || null;
  const initialDraft = useMemo(() => loadOsDraft(osId), [osId]);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(() => Boolean(initialDraft));

  const canvasRef = useRef(null);
  const hasSignatureRef = useRef(false);
  const [laudo, setLaudo] = useState(() => initialDraft?.laudo || '');
  const [contadorPb, setContadorPb] = useState(() => initialDraft?.contadorPb ?? '');
  const [contadorCor, setContadorCor] = useState(() => initialDraft?.contadorCor ?? '');
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [loading, setLoading] = useState(false);

  // Estados para Peças da Maleta
  const [estoqueVolante, setEstoqueVolante] = useState([]);
  const [selectedPecaId, setSelectedPecaId] = useState('');
  const [qtdPecaUsada, setQtdPecaUsada] = useState('1');
  const [pecasUtilizadas, setPecasUtilizadas] = useState(() =>
    Array.isArray(initialDraft?.pecasUtilizadas) ? initialDraft.pecasUtilizadas : []
  );
  const [showAllModels, setShowAllModels] = useState(false);

  // Estado do Checklist Técnico
  const [checklistData, setChecklistData] = useState(() =>
    Array.isArray(initialDraft?.checklistData?.checklist)
      ? initialDraft.checklistData
      : createInitialChecklistData()
  );
  const [expandedCategories, setExpandedCategories] = useState({ 0: true });

  useOsDraftAutoSave(osId, {
    laudo,
    contadorPb,
    contadorCor,
    checklistData,
    pecasUtilizadas
  });

  const handleClearDraft = () => {
    clearOsDraft(osId);
    setLaudo('');
    setContadorPb('');
    setContadorCor('');
    setPecasUtilizadas([]);
    setChecklistData(createInitialChecklistData());
    setHasRestoredDraft(false);
    if (showToast) {
      showToast('Rascunho limpo. Formulário zerado.', 'info');
    }
  };

  // Estado do Comprovante Automático no WhatsApp
  const initialWhatsappTarget = useMemo(() => resolveOsWhatsappTarget(os), [os]);
  const [enviarWhatsapp, setEnviarWhatsapp] = useState(true);
  const [whatsappPhone, setWhatsappPhone] = useState(() => initialWhatsappTarget.rawPhone);
  const [whatsappTemplateContent, setWhatsappTemplateContent] = useState(DEFAULT_OS_STATUS_TEMPLATE);
  const [showWhatsappPreview, setShowWhatsappPreview] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadTemplate() {
      const tpl = await apiFetchWhatsappTemplate('os_status');
      if (active && tpl?.conteudo) {
        setWhatsappTemplateContent(tpl.conteudo);
      }
    }
    loadTemplate();
    return () => {
      active = false;
    };
  }, []);

  // Estado de Troca de Equipamento
  const [houveTrocaEquipamento, setHouveTrocaEquipamento] = useState(false);
  const [availableEquipments, setAvailableEquipments] = useState([]);
  const [loadingEquipments, setLoadingEquipments] = useState(false);
  const [equipmentsLoaded, setEquipmentsLoaded] = useState(false);
  const [swapData, setSwapData] = useState({
    novoEquipamentoId: '',
    destinoAntigo: 'Em Manutenção',
    tipoTroca: 'definitiva',
    contadorRetirada: '',
    contadorInstalacao: '',
    enderecoIp: '',
    setor: '',
    remessaId: null,
    remessaItemId: null,
    remessaCodigo: ''
  });

  const reservedRemessaItems = useMemo(() => {
    const osEquipId = String(os?.equipamentos_id || os?.equipamento?.id_equipamentos || '');
    const items = [];
    (clientRemessas || []).forEach((rem) => {
      if (rem.statusGroup !== 'ativa') return;
      (rem.itens || []).forEach((it) => {
        if (it.statusGroup !== 'ativa' || !it.equipamento_novo_id) return;
        const eq = it.equipamentoNovo || {
          id: it.equipamento_novo_id,
          nome: `Equipamento #${it.equipamento_novo_id}`,
          patrimonio: '',
          numeroSerie: '',
          marca: '',
          modelo: '',
          contadorInicial: 0,
          fullLabel: `Equipamento #${it.equipamento_novo_id}`
        };
        items.push({
          remessaId: rem.id_remessa,
          remessaItemId: it.id_remessa_item,
          remessaCodigo: rem.codigo || `REM #${rem.id_remessa}`,
          destinoAntigo: it.destino_antigo || 'Em Manutenção',
          enderecoIp: it.endereco_ip || '',
          contadorInicialNovo: it.contador_inicial_novo ?? eq.contadorInicial ?? 0,
          matchesOsEquip:
            Boolean(osEquipId) &&
            it.equipamento_antigo_id != null &&
            String(it.equipamento_antigo_id) === osEquipId,
          equip: eq
        });
      });
    });
    return items.sort((a, b) => Number(b.matchesOsEquip) - Number(a.matchesOsEquip));
  }, [clientRemessas, os]);

  const handleToggleTroca = async (nextEnabled) => {
    setHouveTrocaEquipamento(nextEnabled);
    if (!nextEnabled || equipmentsLoaded || loadingEquipments) return;

    try {
      setLoadingEquipments(true);
      const list = await apiFetchEquipamentosDisponiveis();
      setAvailableEquipments(list);
      setEquipmentsLoaded(true);
    } catch (err) {
      console.warn('Erro ao carregar equipamentos disponíveis:', err);
      if (showToast) {
        showToast(err.message || 'Não foi possível carregar equipamentos disponíveis.', 'warning');
      }
    } finally {
      setLoadingEquipments(false);
    }
  };

  const handleSelectReservedItem = (resItem) => {
    if (!resItem) return;
    if (!houveTrocaEquipamento) {
      handleToggleTroca(true);
    }
    setSwapData((prev) => ({
      ...prev,
      novoEquipamentoId: String(resItem.equip.id),
      destinoAntigo: resItem.destinoAntigo === 'Disponível' ? 'Disponível' : 'Em Manutenção',
      enderecoIp: resItem.enderecoIp || prev.enderecoIp,
      contadorInstalacao:
        resItem.contadorInicialNovo != null && resItem.contadorInicialNovo > 0
          ? String(resItem.contadorInicialNovo)
          : prev.contadorInstalacao,
      remessaId: resItem.remessaId,
      remessaItemId: resItem.remessaItemId,
      remessaCodigo: resItem.remessaCodigo
    }));
  };

  const selectedSwapEquip = useMemo(() => {
    const fromReserved = reservedRemessaItems.find(
      (r) => String(r.equip.id) === String(swapData.novoEquipamentoId)
    );
    if (fromReserved) return fromReserved.equip;
    return availableEquipments.find((eq) => String(eq.id) === String(swapData.novoEquipamentoId)) || null;
  }, [reservedRemessaItems, availableEquipments, swapData.novoEquipamentoId]);

  const swapSummaryForPreview = useMemo(() => {
    if (!houveTrocaEquipamento || !selectedSwapEquip) return null;
    return {
      equipamentoNovoNome: selectedSwapEquip.fullLabel,
      destinoAntigo: swapData.destinoAntigo,
      tipoTroca: swapData.tipoTroca,
      contadorRetirada: swapData.contadorRetirada !== '' ? swapData.contadorRetirada : contadorPb,
      contadorInstalacao: swapData.contadorInstalacao,
      enderecoIp: swapData.enderecoIp.trim(),
      setor: swapData.setor.trim()
    };
  }, [houveTrocaEquipamento, selectedSwapEquip, swapData, contadorPb]);

  const whatsappPreviewMessage = useMemo(() => {
    if (!showWhatsappPreview) return '';
    return renderOsStatusMessage({
      templateContent: whatsappTemplateContent,
      os,
      laudoPrincipal: laudo.trim() || '(Laudo técnico será inserido aqui)',
      pecasUtilizadas,
      contadorPb: contadorPb !== '' ? contadorPb : undefined,
      contadorCor: contadorCor !== '' ? contadorCor : undefined,
      checklistData,
      trocaEquipamento: swapSummaryForPreview,
      hasSignature: true,
      tecnicoNome
    });
  }, [
    showWhatsappPreview,
    whatsappTemplateContent,
    os,
    laudo,
    pecasUtilizadas,
    contadorPb,
    contadorCor,
    checklistData,
    swapSummaryForPreview,
    tecnicoNome
  ]);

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

  const printerInfo = useMemo(
    () => extractPrinterInfo(os?.equipamento || {}, os || {}),
    [os]
  );

  const checklistStats = useMemo(
    () => getChecklistStats(checklistData.checklist),
    [checklistData.checklist]
  );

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
    showToast(`Peça "${pecaObj.nome}" adicionada à Ordem de Serviço!`, 'info');
  };

  const handleRemovePecaOS = (id) => {
    setPecasUtilizadas(prev => prev.filter(p => String(p.id) !== String(id)));
  };

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const targetWidth = Math.max(1, Math.round(rect.width));

    if (canvas.width === targetWidth && canvas.height === 160) {
      return;
    }

    let tempImgData = null;
    if (canvas.width > 0 && canvas.height > 0 && hasSignatureRef.current) {
      try {
        tempImgData = canvas.toDataURL('image/png');
      } catch {
        tempImgData = null;
      }
    }

    canvas.width = targetWidth;
    canvas.height = 160;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tempImgData) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0);
      };
      img.src = tempImgData;
    }
  }, []);

  useEffect(() => {
    resizeCanvas();
    const handleResize = () => resizeCanvas();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [resizeCanvas]);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    const clientX = e.touches && e.touches.length > 0 ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches && e.touches.length > 0 ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const handleStart = (e) => {
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsDrawing(true);
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(pos.x + 0.01, pos.y + 0.01);
    ctx.stroke();
    if (!hasSignatureRef.current) {
      hasSignatureRef.current = true;
      setHasSignature(true);
    }
  };

  const handleMove = (e) => {
    if (!isDrawing) return;
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!hasSignatureRef.current) {
      hasSignatureRef.current = true;
      setHasSignature(true);
    }
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handleEnd = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    hasSignatureRef.current = false;
    setHasSignature(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (checklistStats.pendentes > 0) {
      const firstPendingIdx = checklistData.checklist.findIndex(cat =>
        cat.itens.some(item => item.status === 'pendente')
      );
      if (firstPendingIdx !== -1) {
        setExpandedCategories(prev => ({ ...prev, [firstPendingIdx]: true }));
        const catName = checklistData.checklist[firstPendingIdx].categoria;
        showToast(
          `Faltam ${checklistStats.pendentes} item(ns) no checklist (ex.: ${catName}).`,
          'warning'
        );
      } else {
        showToast('Preencha todos os itens do checklist técnico antes de concluir.', 'warning');
      }
      return;
    }

    if (!laudo.trim()) {
      showToast('Por favor, descreva o laudo técnico do atendimento.', 'warning');
      return;
    }
    if (!hasSignature) {
      showToast('Por favor, solicite a assinatura do cliente no celular.', 'warning');
      return;
    }

    if (enviarWhatsapp && sanitizePhoneDigits(whatsappPhone).length < 8) {
      showToast('Informe um WhatsApp válido do cliente ou desmarque o envio do resumo.', 'warning');
      return;
    }

    if (houveTrocaEquipamento && !selectedSwapEquip) {
      showToast('Selecione a impressora substituta disponível ou desmarque a opção de troca.', 'warning');
      return;
    }

    const canvas = canvasRef.current;
    const signatureBase64 = canvas.toDataURL('image/png');

    try {
      setLoading(true);

      const rawPb = contadorPb !== '' ? parseInt(contadorPb, 10) : undefined;
      const rawCor = contadorCor !== '' ? parseInt(contadorCor, 10) : undefined;
      if ((rawPb !== undefined && (isNaN(rawPb) || rawPb < 0)) || (rawCor !== undefined && (isNaN(rawCor) || rawCor < 0))) {
        showToast('Os contadores devem ser números inteiros maiores ou iguais a zero.', 'warning');
        setLoading(false);
        return;
      }

      const rawContRet = swapData.contadorRetirada !== '' ? parseInt(swapData.contadorRetirada, 10) : rawPb;
      const rawContInst = swapData.contadorInstalacao !== '' ? parseInt(swapData.contadorInstalacao, 10) : undefined;
      if (
        houveTrocaEquipamento &&
        ((rawContRet !== undefined && (isNaN(rawContRet) || rawContRet < 0)) ||
          (rawContInst !== undefined && (isNaN(rawContInst) || rawContInst < 0)))
      ) {
        showToast('Os contadores da troca de equipamento devem ser números maiores ou iguais a zero.', 'warning');
        setLoading(false);
        return;
      }

      const trocaPayload =
        houveTrocaEquipamento && selectedSwapEquip
          ? {
              enabled: true,
              equipamentoNovo: selectedSwapEquip,
              equipamentoNovoNome: selectedSwapEquip.fullLabel,
              destinoAntigo: swapData.destinoAntigo,
              tipoTroca: swapData.tipoTroca,
              contadorRetirada: rawContRet ?? 0,
              contadorInstalacao: rawContInst ?? 0,
              enderecoIp: swapData.enderecoIp.trim(),
              setor: swapData.setor.trim(),
              remessaId: swapData.remessaId || null,
              remessaItemId: swapData.remessaItemId || null,
              remessaCodigo: swapData.remessaCodigo || ''
            }
          : null;

      const checklistPayload = {
        checklist: checklistData.checklist,
        observacoes: (checklistData.observacoes || '').trim(),
        ...(tecnicoNome ? { tecnico_finalizacao_nome: tecnicoNome } : {}),
        ...(trocaPayload
          ? {
              troca_equipamento: {
                equipamento_novo_id: trocaPayload.equipamentoNovo.id,
                equipamento_novo_nome: trocaPayload.equipamentoNovoNome,
                destino_antigo: trocaPayload.destinoAntigo,
                tipo_troca: trocaPayload.tipoTroca,
                contador_retirada: trocaPayload.contadorRetirada,
                contador_instalacao: trocaPayload.contadorInstalacao,
                endereco_ip: trocaPayload.enderecoIp || null,
                setor: trocaPayload.setor || null,
                ...(trocaPayload.remessaCodigo ? { remessa_codigo: trocaPayload.remessaCodigo } : {})
              }
            }
          : {})
      };

      const checklistSummaryText = formatChecklistForLaudo(checklistPayload);

      let resumoPecasText = '';
      if (pecasUtilizadas.length > 0) {
        resumoPecasText = '\n--- PEÇAS UTILIZADAS (ESTOQUE VOLANTE) ---\n' +
          pecasUtilizadas.map(p => `- ${p.qtdUtilizada}x ${p.nome} [${p.codigo}]`).join('\n');
      }

      let resumoTrocaText = '';
      if (trocaPayload) {
        const tipoLabel = trocaPayload.tipoTroca === 'provisoria' ? 'Provisória (Backup)' : 'Definitiva';
        const linhasTroca = [
          `Tipo: ${tipoLabel}`,
          `Retirado: ${printerInfo.fullPrinterName || 'Equipamento da OS'}${printerInfo.numSerie ? ` (Série ${printerInfo.numSerie})` : ''} -> ${trocaPayload.destinoAntigo} (Cont.: ${trocaPayload.contadorRetirada})`,
          `Instalado: ${trocaPayload.equipamentoNovoNome} (Cont. inicial: ${trocaPayload.contadorInstalacao})`
        ];
        if (trocaPayload.remessaCodigo) linhasTroca.push(`Remessa: ${trocaPayload.remessaCodigo}`);
        if (trocaPayload.setor) linhasTroca.push(`Setor: ${trocaPayload.setor}`);
        if (trocaPayload.enderecoIp) linhasTroca.push(`IP: ${trocaPayload.enderecoIp}`);
        resumoTrocaText = `\n--- TROCA DE EQUIPAMENTO ---\n${linhasTroca.join('\n')}`;
      }

      const pbVal = rawPb;
      const corVal = rawCor;
      const contadoresParts = [];
      if (pbVal !== undefined) contadoresParts.push(`P&B: ${pbVal}`);
      if (corVal !== undefined) contadoresParts.push(`Color: ${corVal}`);
      const resumoContadoresText = contadoresParts.length > 0
        ? `\n--- CONTADORES ---\n${contadoresParts.join(' | ')}`
        : '';

      const laudoSanitizado = laudo.trim()
        .replace(/---ASSINATURA---/g, '[ASSINATURA]')
        .replace(/\[Assinatura Digital\]:/g, '[Assinatura Digital]')
        .replace(/---\s*(PEÇAS UTILIZADAS(?:\s*\([^)]*\))?|CONTADORES|CHECKLIST TÉCNICO|TROCA DE EQUIPAMENTO)\s*---/gi, '[$1]');

      const laudoCompleto = `${laudoSanitizado}${resumoTrocaText}${resumoPecasText}${resumoContadoresText}\n${checklistSummaryText}\n---ASSINATURA---\n${signatureBase64}`;

      await onSubmit(
        {
          status_chamado: 'concluido',
          laudo_tecnico: laudoCompleto,
          checklist_atendimento: checklistPayload,
          contador_pb_atendimento: pbVal,
          contador_cor_atendimento: corVal
        },
        pecasUtilizadas,
        {
          enabled: enviarWhatsapp,
          telefone: whatsappPhone.trim(),
          laudoPrincipal: laudoSanitizado,
          contadorPb: pbVal,
          contadorCor: corVal,
          checklistData: checklistPayload,
          trocaEquipamento: trocaPayload,
          hasSignature: true,
          cachedTemplateContent: whatsappTemplateContent
        },
        trocaPayload
      );
      clearOsDraft(osId);
    } catch (err) {
      showToast(err.message || 'Erro ao finalizar chamado.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const checklistDone = checklistStats.pendentes === 0;
  const laudoDone = laudo.trim().length > 0;

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-sheet" style={{ maxWidth: '580px' }}>
        {/* Cabeçalho Fixo do Painel */}
        <div className="modal-sheet-header">
          <div className="modal-sheet-handle" aria-hidden="true"></div>
          <div className="modal-title-row">
            <h3 className="modal-title">
              <i className="fa-solid fa-signature" style={{ color: 'var(--accent-text)' }}></i>
              Finalizar OS {os?.numero_os ? `#${os.numero_os}` : ''}
            </h3>
            <button type="button" className="modal-close-icon" onClick={onClose} disabled={loading} aria-label="Fechar">
              &times;
            </button>
          </div>

          {/* Indicador de requisitos obrigatórios */}
          <div className="os-close-status-bar">
            <span className={`os-close-step-item ${checklistDone ? 'done' : ''}`}>
              <i className={`fa-solid ${checklistDone ? 'fa-circle-check' : 'fa-circle-dot'}`}></i>
              Checklist {checklistStats.avaliados}/{checklistStats.total}
            </span>
            <span className="meta-sep" aria-hidden="true">·</span>
            <span className={`os-close-step-item ${laudoDone ? 'done' : ''}`}>
              <i className={`fa-solid ${laudoDone ? 'fa-circle-check' : 'fa-circle-dot'}`}></i>
              Laudo
            </span>
            <span className="meta-sep" aria-hidden="true">·</span>
            <span className={`os-close-step-item ${hasSignature ? 'done' : ''}`}>
              <i className={`fa-solid ${hasSignature ? 'fa-circle-check' : 'fa-circle-dot'}`}></i>
              Assinatura
            </span>
          </div>
        </div>

        {/* Corpo com Rolagem + Rodapé Fixo */}
        <form onSubmit={handleSubmit} noValidate className="modal-sheet-form">
          <div className="modal-body-scroll">
            {hasRestoredDraft && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent-border)',
                  borderRadius: '12px',
                  padding: '8px 12px',
                  marginBottom: '12px',
                  fontSize: '0.78rem',
                  color: 'var(--text-primary)'
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  <i className="fa-solid fa-floppy-disk" style={{ color: 'var(--accent-text)' }}></i>
                  Rascunho recuperado automaticamente
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={handleClearDraft}
                    className="btn-mobile btn-danger-soft"
                    style={{ minHeight: '34px', padding: '4px 10px', fontSize: '0.72rem' }}
                  >
                    Limpar rascunho
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasRestoredDraft(false)}
                    aria-label="Ocultar aviso de rascunho"
                    className="search-clear-btn"
                    style={{ position: 'static', transform: 'none' }}
                  >
                    &times;
                  </button>
                </div>
              </div>
            )}

            <OsChecklistSection
              checklistData={checklistData}
              expandedCategories={expandedCategories}
              onToggleCategory={handleToggleCategory}
              onSetItemStatus={handleSetItemStatus}
              onMarkCategoryOk={handleMarkCategoryOk}
              onChangeObservacoes={handleChangeChecklistObs}
            />

            <div className="form-group-field">
              <label className="form-label-styled">Laudo Técnico / Solução Aplicada *</label>
              <textarea
                className="input-styled"
                rows="3"
                placeholder="Descreva testes executados, causa do defeito e solução..."
                value={laudo}
                onChange={(e) => setLaudo(e.target.value)}
                required
              ></textarea>
            </div>

            {/* Suprimentos / Peças */}
            <div className="sheet-section-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                <label className="form-label-styled" style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                  <i className="fa-solid fa-briefcase" style={{ color: 'var(--accent-text)' }}></i>
                  Suprimentos / Peças Utilizadas
                </label>

                {hasExactMatches && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllModels(prev => !prev);
                      setSelectedPecaId('');
                    }}
                    className={`btn-mobile ${showingOnlyCompatible ? 'btn-wats' : 'btn-call'}`}
                    style={{ minHeight: '34px', padding: '4px 10px', fontSize: '0.72rem' }}
                  >
                    {showingOnlyCompatible
                      ? `Somente compatíveis (${compatibleItems.length}) · Ver todos`
                      : `Filtrar compatíveis (${compatibleItems.length})`}
                  </button>
                )}
              </div>

              {printerInfo.fullPrinterName && (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-print" style={{ color: 'var(--accent-text)' }}></i>
                  <span>Equipamento da OS: <strong style={{ color: 'var(--text-primary)' }}>{printerInfo.fullPrinterName}</strong></span>
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <select
                  className="input-styled"
                  style={{ flex: '3 1 180px', fontSize: '0.82rem' }}
                  value={selectedPecaId}
                  onChange={(e) => setSelectedPecaId(e.target.value)}
                >
                  <option value="">
                    {showingOnlyCompatible
                      ? `-- Selecionar suprimento compatível (${compatibleItems.length}) --`
                      : '-- Selecionar suprimento por modelo --'}
                  </option>

                  {compatibleItems.length > 0 && (
                    <optgroup label={`Compatíveis com ${printerInfo.fullPrinterName}`}>
                      {compatibleItems.map(p => (
                        <option key={p.id} value={String(p.id)}>
                          {p.nome} [{p.codigo}] (Disp: {p.quantidade} {p.unidade})
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {!showingOnlyCompatible && sameBrandGroups.map(group => (
                    <optgroup key={group.key} label={`${group.label} (mesma marca)`}>
                      {group.items.map(p => (
                        <option key={p.id} value={String(p.id)}>
                          {p.nome} [{p.codigo}] (Disp: {p.quantidade} {p.unidade})
                        </option>
                      ))}
                    </optgroup>
                  ))}

                  {!showingOnlyCompatible && otherGroups.map(group => (
                    <optgroup key={group.key} label={group.label}>
                      {group.items.map(p => (
                        <option key={p.id} value={String(p.id)}>
                          {p.nome} [{p.codigo}] (Disp: {p.quantidade} {p.unidade})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <div style={{ display: 'flex', gap: '6px', flex: '1 1 110px' }}>
                  <input
                    type="number"
                    className="input-styled"
                    style={{ flex: 1, textAlign: 'center', fontSize: '0.84rem' }}
                    value={qtdPecaUsada}
                    onChange={(e) => setQtdPecaUsada(e.target.value)}
                    min="1"
                  />

                  <button
                    type="button"
                    className="btn-mobile btn-start"
                    onClick={handleAddPecaOS}
                    style={{ minWidth: '44px', padding: '0 14px' }}
                    title="Adicionar à OS"
                    aria-label="Adicionar peça à OS"
                  >
                    <i className="fa-solid fa-plus"></i>
                  </button>
                </div>
              </div>

              {pecasUtilizadas.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
                  {pecasUtilizadas.map(p => (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'var(--accent-soft)',
                        border: '1px solid var(--accent-border)',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        fontSize: '0.8rem'
                      }}
                    >
                      <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                        {p.qtdUtilizada}x {p.nome}{' '}
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>[{p.codigo}]</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemovePecaOS(p.id)}
                        aria-label={`Remover ${p.nome}`}
                        style={{
                          width: '36px',
                          height: '36px',
                          background: 'none',
                          border: 'none',
                          color: 'var(--danger-text)',
                          cursor: 'pointer'
                        }}
                      >
                        <i className="fa-solid fa-trash-can"></i>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <EquipmentSwapSection
              enabled={houveTrocaEquipamento}
              onToggleEnabled={handleToggleTroca}
              printerInfo={printerInfo}
              availableEquipments={availableEquipments}
              reservedRemessaItems={reservedRemessaItems}
              onSelectReservedItem={handleSelectReservedItem}
              loadingEquipments={loadingEquipments}
              swapData={swapData}
              onChangeSwapData={setSwapData}
              disabled={loading}
            />

            <div className="form-row-responsive">
              <div className="form-group-field">
                <label className="form-label-styled">Contador P&amp;B Atual</label>
                <input
                  type="number"
                  className="input-styled"
                  placeholder="Ex: 15420"
                  value={contadorPb}
                  onChange={(e) => setContadorPb(e.target.value)}
                  min="0"
                />
              </div>
              <div className="form-group-field">
                <label className="form-label-styled">Contador Color Atual</label>
                <input
                  type="number"
                  className="input-styled"
                  placeholder="Ex: 3200"
                  value={contadorCor}
                  onChange={(e) => setContadorCor(e.target.value)}
                  min="0"
                />
              </div>
            </div>

            <div className="form-group-field">
              <label className="form-label-styled">
                <i className="fa-solid fa-pen-nib" style={{ marginRight: '6px' }}></i>
                Assinatura do Cliente no Celular *
              </label>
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
                ></canvas>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-mobile btn-danger-soft btn-mobile--compact"
                  onClick={clearCanvas}
                >
                  <i className="fa-solid fa-eraser"></i> Limpar Assinatura
                </button>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Desenhe com o dedo acima</span>
              </div>
            </div>

            {/* Comprovante Automático no WhatsApp */}
            <div
              className="sheet-section-box"
              style={{
                background: enviarWhatsapp ? 'var(--ok-bg)' : 'var(--bg-surface-sub)',
                borderColor: enviarWhatsapp ? 'var(--ok-border)' : 'var(--border-subtle)',
                marginBottom: 0
              }}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  cursor: 'pointer',
                  userSelect: 'none'
                }}
              >
                <input
                  type="checkbox"
                  checked={enviarWhatsapp}
                  onChange={(e) => setEnviarWhatsapp(e.target.checked)}
                  style={{
                    width: '20px',
                    height: '20px',
                    marginTop: '2px',
                    accentColor: '#16a34a',
                    cursor: 'pointer',
                    flexShrink: 0
                  }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    <i className="fa-brands fa-whatsapp" style={{ color: 'var(--ok-text)', fontSize: '1rem' }}></i>
                    Enviar resumo da OS no WhatsApp do cliente
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.35 }}>
                    Envia laudo, peças, contadores e confirmação da assinatura pelo template oficial.
                  </div>
                </div>
              </label>

              {enviarWhatsapp && (
                <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--ok-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 180px' }}>
                      <label className="form-label-styled" style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
                        WhatsApp do Destinatário {initialWhatsappTarget.contatoNome ? `(${initialWhatsappTarget.contatoNome})` : ''}
                      </label>
                      <input
                        type="tel"
                        className="input-styled"
                        placeholder="Ex: (13) 99728-8661"
                        value={whatsappPhone}
                        onChange={(e) => setWhatsappPhone(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowWhatsappPreview(prev => !prev)}
                      className="btn-mobile btn-wats"
                    >
                      <i className={`fa-solid ${showWhatsappPreview ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                      {showWhatsappPreview ? 'Ocultar prévia' : 'Ver prévia'}
                    </button>
                  </div>

                  {sanitizePhoneDigits(whatsappPhone).length < 8 && (
                    <div style={{ fontSize: '0.74rem', color: 'var(--warn-text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-triangle-exclamation"></i>
                      Nenhum telefone válido encontrado. Informe o WhatsApp acima ou desmarque a opção.
                    </div>
                  )}

                  {showWhatsappPreview && (
                    <div
                      style={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        fontSize: '0.78rem',
                        color: 'var(--text-body)',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.45,
                        maxHeight: '170px',
                        overflowY: 'auto'
                      }}
                    >
                      {whatsappPreviewMessage}
                    </div>
                  )}
                </div>
              )}
            </div>

            {!isOnline && (
              <div
                style={{
                  background: 'var(--warn-bg)',
                  border: '1px solid var(--warn-border)',
                  color: 'var(--warn-text)',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  fontSize: '0.8rem',
                  lineHeight: 1.45,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  marginTop: '12px'
                }}
              >
                <i className="fa-solid fa-wifi" style={{ marginTop: '2px', flexShrink: 0 }}></i>
                <span>
                  Você está <strong>sem internet</strong>. Pode preencher o laudo, checklist e colher a assinatura normalmente: tudo ficará salvo na <strong>fila offline</strong> do celular e será enviado automaticamente ao reconectar.
                </span>
              </div>
            )}
          </div>

          {/* Rodapé Fixo (sempre acessível no polegar) */}
          <div className="modal-sticky-footer">
            <button
              type="button"
              className="btn-mobile btn-neutral"
              onClick={onClose}
              disabled={loading}
              style={{ flex: 1 }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-mobile btn-complete"
              disabled={loading}
              style={{ flex: 2 }}
            >
              {loading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> {isOnline ? 'Concluindo...' : 'Salvando...'}
                </>
              ) : isOnline ? (
                <>
                  <i className="fa-solid fa-check"></i> Concluir OS
                </>
              ) : (
                <>
                  <i className="fa-solid fa-cloud-arrow-up"></i> Salvar Offline
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
