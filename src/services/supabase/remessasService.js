import { supabase, ensureAuthSession } from './client';
import { apiFetchEquipamentosParaInstalacao } from './equipamentosService';
import {
  isActiveContractItem,
  fetchAllPages,
  runWithStatusFallback,
  closeContractItemRow,
  fetchSharedCatalog
} from './shared';

export const normalizeRemessaStatusGroup = (rawStatus) => {
  const s = String(rawStatus || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  if (s.includes('cancel') || s.includes('estorn') || s.includes('recus')) {
    return 'cancelada';
  }
  if (
    s.includes('conclu') ||
    s.includes('finaliz') ||
    s.includes('entreg') ||
    s.includes('efetiv') ||
    s.includes('instalad') ||
    s.includes('fechad')
  ) {
    return 'concluida';
  }
  return 'ativa';
};

function generateRemessaCode() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `REM-${y}${m}${d}-${rand}`;
}

export const apiFetchRemessas = async (existingParceiros = null, sharedCatalog = null) => {
  await ensureAuthSession();

  const needParceiros = !Array.isArray(existingParceiros);
  const [remRes, itensRes, catalog, parcRes, locRes] = await Promise.all([
    fetchAllPages(() =>
      supabase.from('equipamentos_remessas').select('*').order('created_at', { ascending: false })
    ),
    fetchAllPages(() =>
      supabase.from('equipamentos_remessas_itens').select('*').order('created_at', { ascending: true })
    ),
    sharedCatalog ? Promise.resolve(sharedCatalog) : fetchSharedCatalog(),
    needParceiros
      ? fetchAllPages(() => supabase.from('parceiros').select('*').order('id_parceiros', { ascending: true }))
      : Promise.resolve(null),
    needParceiros
      ? fetchAllPages(() =>
          supabase.from('parceiros_localizacao').select('*').order('id_parceiros_localizacao', { ascending: true })
        )
      : Promise.resolve(null)
  ]);

  if (remRes.error) {
    throw new Error(remRes.error.message || 'Erro ao carregar remessas e reservas.');
  }
  if (itensRes.error) {
    console.warn('Aviso ao carregar itens de remessas:', itensRes.error.message);
  }

  const eqMap = {};
  Object.values(catalog.maps.eqMapById || {}).forEach((eq) => {
    eqMap[String(eq.id_equipamentos)] = {
      id: eq.id_equipamentos,
      patrimonio: eq.patrimonio || '',
      numeroSerie: eq.numero_serie || '',
      status: eq.status || '',
      localizacaoId: eq.localizacao_id || null,
      marca: eq.marca || '',
      modelo: eq.modelo || '',
      contadorInicial: Number(eq.contador_inicial) || 0,
      nome: eq.nome,
      fullLabel: eq.fullLabel
    };
  });

  const contratosMap = {};
  (catalog.contratos || []).forEach((c) => {
    if (c.id_contratos != null) contratosMap[String(c.id_contratos)] = c;
  });

  const parceirosMap = {};
  const locsMap = {};

  if (needParceiros) {
    (parcRes?.data || []).forEach((p) => {
      const pId = p.id_parceiros ?? p.id;
      if (pId != null) parceirosMap[String(pId)] = p;
    });
    (locRes?.data || []).forEach((l) => {
      const lId = l.id_parceiros_localizacao ?? l.id;
      if (lId != null) locsMap[String(lId)] = l;
    });
  } else {
    existingParceiros.forEach((p) => {
      const pId = p.id_parceiros ?? p.id;
      if (pId != null) parceirosMap[String(pId)] = p;
      (p.localizacoes || []).forEach((l) => {
        const lId = l.id_parceiros_localizacao ?? l.id;
        if (lId != null) locsMap[String(lId)] = l;
      });
    });
  }

  const itensByRemessa = {};
  (itensRes.data || []).forEach((item) => {
    const rId = item.remessa_id;
    if (rId == null) return;
    const key = String(rId);
    if (!itensByRemessa[key]) itensByRemessa[key] = [];
    itensByRemessa[key].push({
      ...item,
      statusGroup: normalizeRemessaStatusGroup(item.status),
      equipamentoNovo: item.equipamento_novo_id != null ? eqMap[String(item.equipamento_novo_id)] || null : null,
      equipamentoAntigo: item.equipamento_antigo_id != null ? eqMap[String(item.equipamento_antigo_id)] || null : null,
      localizacao: item.parceiros_localizacao_id != null ? locsMap[String(item.parceiros_localizacao_id)] || null : null
    });
  });

  return (remRes.data || []).map((rem) => {
    const itens = itensByRemessa[String(rem.id_remessa)] || [];
    const parceiro = rem.parceiro_id != null ? parceirosMap[String(rem.parceiro_id)] || null : null;
    const localizacao = rem.localizacao_id != null ? locsMap[String(rem.localizacao_id)] || null : null;
    const contrato = rem.contrato_id != null ? contratosMap[String(rem.contrato_id)] || null : null;

    return {
      ...rem,
      statusGroup: normalizeRemessaStatusGroup(rem.status),
      parceiro,
      localizacao,
      contrato,
      itens,
      isTroca: itens.some((it) => Boolean(it.equipamento_antigo_id))
    };
  });
};

export const apiFetchClientSwapContext = async (parceiroId) => {
  await ensureAuthSession();
  if (!parceiroId) {
    return { contratos: [], contratoItensAtivos: [], clientEquipamentos: [] };
  }

  const [contratosRes, locsRes, marcasRes, modelosRes] = await Promise.all([
    supabase
      .from('contratos')
      .select('id_contratos, numero_contrato, status')
      .eq('parceiros_id', parceiroId)
      .order('created_at', { ascending: false }),
    supabase
      .from('parceiros_localizacao')
      .select('id_parceiros_localizacao, nome_site')
      .eq('parceiros_id', parceiroId),
    supabase.from('equipamentos_marcas').select('id_marca, nome_marca'),
    supabase.from('equipamentos_modelos').select('id_modelo, nome_modelo')
  ]);

  const contratosList = contratosRes.data || [];
  const locsList = locsRes.data || [];
  const contratoIds = contratosList.map((c) => c.id_contratos).filter(Boolean);
  const locIds = locsList.map((l) => l.id_parceiros_localizacao).filter(Boolean);

  const marcasMap = {};
  (marcasRes.data || []).forEach((m) => {
    if (m.id_marca) marcasMap[String(m.id_marca)] = m.nome_marca || '';
  });

  const modelosMap = {};
  (modelosRes.data || []).forEach((m) => {
    if (m.id_modelo) modelosMap[String(m.id_modelo)] = m.nome_modelo || '';
  });

  const locNameMap = {};
  locsList.forEach((l) => {
    if (l.id_parceiros_localizacao != null) {
      locNameMap[String(l.id_parceiros_localizacao)] = l.nome_site || '';
    }
  });

  const subQueries = [];
  if (contratoIds.length > 0) {
    subQueries.push(
      supabase
        .from('contratos_itens')
        .select('id_contratos_itens, contratos_id, equipamentos_id, parceiros_localizacao_id, status, departamento, endereco_ip, data_retirada')
        .in('contratos_id', contratoIds)
    );
  } else {
    subQueries.push(Promise.resolve({ data: [] }));
  }

  if (locIds.length > 0) {
    subQueries.push(
      supabase
        .from('contratos_itens')
        .select('id_contratos_itens, contratos_id, equipamentos_id, parceiros_localizacao_id, status, departamento, endereco_ip, data_retirada')
        .in('parceiros_localizacao_id', locIds)
    );
    subQueries.push(
      supabase
        .from('equipamentos')
        .select('id_equipamentos, patrimonio, numero_serie, status, localizacao_id, marca_id, modelo_id, detalhes_equipamento')
        .in('localizacao_id', locIds)
        .is('deleted_at', null)
    );
  } else {
    subQueries.push(Promise.resolve({ data: [] }));
    subQueries.push(Promise.resolve({ data: [] }));
  }

  const [ciByContratoRes, ciByLocRes, eqByLocRes] = await Promise.all(subQueries);

  // Deduplica contratos_itens ativos do cliente
  const ciMap = new Map();
  [...(ciByContratoRes.data || []), ...(ciByLocRes.data || [])].forEach((ci) => {
    if (ci?.id_contratos_itens != null && isActiveContractItem(ci)) {
      ciMap.set(String(ci.id_contratos_itens), ci);
    }
  });
  const contratoItensAtivos = Array.from(ciMap.values());

  // Busca dados completos de equipamentos referenciados nos contratos_itens que não vieram em eqByLocRes
  const eqById = new Map();
  (eqByLocRes.data || []).forEach((eq) => {
    if (eq?.id_equipamentos != null) eqById.set(String(eq.id_equipamentos), eq);
  });

  const missingEqIds = Array.from(
    new Set(
      contratoItensAtivos
        .map((ci) => ci.equipamentos_id)
        .filter((id) => id != null && !eqById.has(String(id)))
    )
  );

  if (missingEqIds.length > 0) {
    const { data: extraEqs } = await supabase
      .from('equipamentos')
      .select('id_equipamentos, patrimonio, numero_serie, status, localizacao_id, marca_id, modelo_id, detalhes_equipamento')
      .in('id_equipamentos', missingEqIds)
      .is('deleted_at', null);

    (extraEqs || []).forEach((eq) => {
      if (eq?.id_equipamentos != null) eqById.set(String(eq.id_equipamentos), eq);
    });
  }

  const formatEq = (eq, ci = null) => {
    const marca = eq.marca_id ? marcasMap[String(eq.marca_id)] || '' : '';
    const modelo = eq.modelo_id ? modelosMap[String(eq.modelo_id)] || '' : '';
    const nome = [marca, modelo].filter(Boolean).join(' ').trim() || eq.detalhes_equipamento || 'Equipamento';
    const locId = ci?.parceiros_localizacao_id ?? eq.localizacao_id ?? null;

    return {
      id_equipamentos: eq.id_equipamentos,
      nome,
      patrimonio: eq.patrimonio || '',
      numero_serie: eq.numero_serie || '',
      status: eq.status || 'Locado',
      departamento: ci?.departamento || '',
      endereco_ip: ci?.endereco_ip || '',
      localizacaoNome: locId != null ? locNameMap[String(locId)] || '' : '',
      contrato_item_id: ci?.id_contratos_itens || null,
      contratos_id: ci?.contratos_id || null
    };
  };

  const mergedEqMap = new Map();
  contratoItensAtivos.forEach((ci) => {
    const eq = ci.equipamentos_id != null ? eqById.get(String(ci.equipamentos_id)) : null;
    if (eq) {
      mergedEqMap.set(String(eq.id_equipamentos), formatEq(eq, ci));
    }
  });

  (eqByLocRes.data || []).forEach((eq) => {
    const st = String(eq.status || '').trim().toLowerCase();
    if (st === 'disponível' || st === 'disponivel') return;
    const key = String(eq.id_equipamentos);
    if (!mergedEqMap.has(key)) {
      mergedEqMap.set(key, formatEq(eq, null));
    }
  });

  const clientEquipamentos = Array.from(mergedEqMap.values()).sort((a, b) =>
    a.nome.localeCompare(b.nome)
  );

  return {
    contratos: contratosList,
    contratoItensAtivos,
    clientEquipamentos
  };
};

export const apiFetchAvailableEquipmentsForRemessa = () =>
  apiFetchEquipamentosParaInstalacao({ includeManutencao: true });

export const apiCriarRemessa = async ({
  parceiroId,
  localizacaoId = null,
  contratoId = null,
  equipamentoNovoId,
  equipamentoAntigoId = null,
  contratoItemId = null,
  destinoAntigo = 'Em Manutenção',
  enderecoIp = '',
  contadorInicialNovo = 0,
  observacoes = '',
  tecnicoNome = ''
}) => {
  if (!parceiroId) {
    throw new Error('Selecione o cliente para a remessa/reserva.');
  }
  if (!equipamentoNovoId) {
    throw new Error('Selecione o equipamento disponível para reservar.');
  }

  await ensureAuthSession();
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);
  const codigo = generateRemessaCode();
  const cleanObs = String(observacoes || '').trim();
  const obsComTecnico = tecnicoNome
    ? `${cleanObs ? `${cleanObs} ` : ''}[Criado por: ${tecnicoNome}]`.trim()
    : cleanObs || null;

  // 1. Cria o cabeçalho em equipamentos_remessas
  const remInsertRes = await runWithStatusFallback(
    (statusVal) =>
      supabase
        .from('equipamentos_remessas')
        .insert({
          codigo,
          status: statusVal,
          parceiro_id: parceiroId,
          localizacao_id: localizacaoId || null,
          contrato_id: contratoId || null,
          data_envio: todayDate,
          observacoes: obsComTecnico,
          updated_at: nowIso
        })
        .select('id_remessa, codigo, status')
        .single(),
    ['Reservada', 'Em Trânsito', 'Aberta', 'Pendente', 'Enviada', 'pendente', 'aberta']
  );

  if (remInsertRes.error || !remInsertRes.data?.id_remessa) {
    throw new Error(remInsertRes.error?.message || 'Não foi possível criar a remessa/reserva no Supabase.');
  }

  const remessaCriada = remInsertRes.data;

  // 2. Cria o item da remessa em equipamentos_remessas_itens
  const itemInsertRes = await runWithStatusFallback(
    (statusVal) =>
      supabase
        .from('equipamentos_remessas_itens')
        .insert({
          remessa_id: remessaCriada.id_remessa,
          equipamento_novo_id: equipamentoNovoId,
          equipamento_antigo_id: equipamentoAntigoId || null,
          destino_antigo: equipamentoAntigoId
            ? (destinoAntigo === 'Disponível' ? 'Disponível' : 'Em Manutenção')
            : null,
          parceiros_localizacao_id: localizacaoId || null,
          contrato_item_id: contratoItemId || null,
          status: statusVal,
          endereco_ip: String(enderecoIp || '').trim() || null,
          contador_inicial_novo: Math.max(0, parseInt(contadorInicialNovo, 10) || 0),
          observacoes: cleanObs || null,
          updated_at: nowIso
        })
        .select('id_remessa_item')
        .single(),
    ['Reservado', 'Pendente', 'Em Trânsito', 'Aguardando', 'pendente', 'reservado']
  );

  if (itemInsertRes.error) {
    // Reverte o cabeçalho se o item falhar para não deixar remessa vazia
    await supabase.from('equipamentos_remessas').delete().eq('id_remessa', remessaCriada.id_remessa);
    throw new Error(itemInsertRes.error.message || 'Erro ao adicionar equipamento na remessa.');
  }

  // 3. Reserva o equipamento no estoque (status Reservado -> fallback Em Trânsito)
  const reserveEqRes = await runWithStatusFallback(
    (statusVal) =>
      supabase
        .from('equipamentos')
        .update({
          status: statusVal,
          updated_at: nowIso
        })
        .eq('id_equipamentos', equipamentoNovoId),
    ['Reservado', 'Em Trânsito']
  );

  if (reserveEqRes.error) {
    console.warn('Aviso ao atualizar status do equipamento reservado:', reserveEqRes.error.message);
  }

  return {
    success: true,
    id_remessa: remessaCriada.id_remessa,
    codigo: remessaCriada.codigo,
    statusEquipamento: reserveEqRes.statusUsed
  };
};

export const apiEfetivarRemessaItem = async ({
  remessa,
  item,
  contadorFinalAntigo = 0,
  contadorInicialNovo = 0,
  destinoAntigo = 'Em Manutenção',
  enderecoIp = '',
  setor = '',
  observacoes = '',
  tecnicoNome = '',
  usuarioId = null
}) => {
  if (!remessa?.id_remessa || !item?.id_remessa_item || !item?.equipamento_novo_id) {
    throw new Error('Dados da remessa incompletos para efetivação.');
  }

  const session = await ensureAuthSession();
  const resolvedUserId = usuarioId || session?.user?.id || null;
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);

  const destinoValido = destinoAntigo === 'Disponível' ? 'Disponível' : 'Em Manutenção';
  const cleanIp = String(enderecoIp || item.endereco_ip || '').trim() || null;
  const cleanSetor = String(setor || '').trim();
  const cleanObs = String(observacoes || '').trim();
  const techTag = tecnicoNome ? ` [Técnico: ${tecnicoNome}]` : '';
  const remTag = remessa.codigo ? `Remessa ${remessa.codigo}` : `Remessa #${remessa.id_remessa}`;

  // Resolve item de contrato atual se houver troca
  let contratoItemAtual = null;
  if (item.contrato_item_id) {
    const { data } = await supabase
      .from('contratos_itens')
      .select('*')
      .eq('id_contratos_itens', item.contrato_item_id)
      .maybeSingle();
    if (data) contratoItemAtual = data;
  }

  if (!contratoItemAtual && item.equipamento_antigo_id) {
    const { data } = await supabase
      .from('contratos_itens')
      .select('*')
      .eq('equipamentos_id', item.equipamento_antigo_id)
      .order('created_at', { ascending: false });
    const ativos = (data || []).filter(isActiveContractItem);
    if (ativos.length > 0) {
      contratoItemAtual =
        ativos.find((r) => remessa.contrato_id && String(r.contratos_id) === String(remessa.contrato_id)) ||
        ativos[0];
    }
  }

  let localizacaoDestinoId =
    item.parceiros_localizacao_id ||
    remessa.localizacao_id ||
    contratoItemAtual?.parceiros_localizacao_id ||
    remessa.parceiro?.localizacoes?.[0]?.id_parceiros_localizacao ||
    null;

  if (!localizacaoDestinoId && remessa.parceiro_id) {
    const { data: locRows } = await supabase
      .from('parceiros_localizacao')
      .select('id_parceiros_localizacao')
      .eq('parceiros_id', remessa.parceiro_id)
      .limit(1);
    if (locRows?.length) localizacaoDestinoId = locRows[0].id_parceiros_localizacao;
  }

  let contratoId = contratoItemAtual?.contratos_id || remessa.contrato_id || null;
  if (!contratoId && remessa.parceiro_id) {
    const { data: contRows } = await supabase
      .from('contratos')
      .select('id_contratos, status')
      .eq('parceiros_id', remessa.parceiro_id)
      .order('created_at', { ascending: false });
    if (contRows?.length) {
      const ativo = contRows.find((c) => {
        const st = String(c.status || '').toLowerCase();
        return !st || st.includes('ativ') || st.includes('vig');
      });
      contratoId = (ativo || contRows[0]).id_contratos;
    }
  }

  const falhas = [];

  // 1. Se houver máquina antiga para retirar, atualiza status e registra movimentação
  if (item.equipamento_antigo_id && String(item.equipamento_antigo_id) !== String(item.equipamento_novo_id)) {
    const { error: errOldUpd } = await supabase
      .from('equipamentos')
      .update({
        status: destinoValido,
        localizacao_id: null,
        updated_at: nowIso
      })
      .eq('id_equipamentos', item.equipamento_antigo_id);

    if (errOldUpd) falhas.push(`Máquina retirada: ${errOldUpd.message}`);

    const novoLabel = item.equipamentoNovo?.fullLabel || `ID ${item.equipamento_novo_id}`;
    const tipoMovRet = destinoValido === 'Em Manutenção' ? 'Envio para Manutenção' : 'Retirada';
    const { error: errOldMov } = await supabase.from('equipamentos_movimentacao').insert({
      equipamento_id: item.equipamento_antigo_id,
      localizacao_origem_id: localizacaoDestinoId,
      localizacao_destino_id: null,
      ordem_servico_id: null,
      tipo_movimentacao: tipoMovRet,
      contador_leitura: Math.max(0, parseInt(contadorFinalAntigo, 10) || 0),
      endereco_ip: null,
      descricao_motivo: `${remTag}: substituído por ${novoLabel}${cleanObs ? ` | ${cleanObs}` : ''}${techTag}`.trim(),
      usuario_id: resolvedUserId,
      data_movimentacao: nowIso
    });
    if (errOldMov) falhas.push(`Movimentação retirada: ${errOldMov.message}`);
  }

  // 2. Instala a máquina nova no cliente (Locado) + movimentação
  const { error: errNewUpd } = await supabase
    .from('equipamentos')
    .update({
      status: 'Locado',
      localizacao_id: localizacaoDestinoId,
      updated_at: nowIso
    })
    .eq('id_equipamentos', item.equipamento_novo_id);

  if (errNewUpd) falhas.push(`Máquina nova: ${errNewUpd.message}`);

  const antigoLabel = item.equipamentoAntigo?.fullLabel || '';
  const motivoInst = antigoLabel
    ? `${remTag}: instalado substituindo ${antigoLabel}${cleanSetor ? ` (${cleanSetor})` : ''}${cleanObs ? ` | ${cleanObs}` : ''}${techTag}`
    : `${remTag}: instalação no cliente${cleanSetor ? ` (${cleanSetor})` : ''}${cleanObs ? ` | ${cleanObs}` : ''}${techTag}`;

  const { error: errNewMov } = await supabase.from('equipamentos_movimentacao').insert({
    equipamento_id: item.equipamento_novo_id,
    localizacao_origem_id: null,
    localizacao_destino_id: localizacaoDestinoId,
    ordem_servico_id: null,
    tipo_movimentacao: 'Instalação',
    contador_leitura: Math.max(0, parseInt(contadorInicialNovo, 10) || 0),
    endereco_ip: cleanIp,
    descricao_motivo: motivoInst.trim(),
    usuario_id: resolvedUserId,
    data_movimentacao: nowIso
  });

  if (errNewMov) falhas.push(`Movimentação instalação: ${errNewMov.message}`);

  // 3. Atualiza contratos_itens (preservando valores e franquias)
  if (contratoItemAtual?.id_contratos_itens) {
    const cloned = { ...contratoItemAtual };
    delete cloned.id_contratos_itens;
    delete cloned.created_at;
    delete cloned.updated_at;

    const { error: insertCiErr } = await supabase.from('contratos_itens').insert({
      ...cloned,
      equipamentos_id: item.equipamento_novo_id,
      parceiros_localizacao_id: localizacaoDestinoId ?? contratoItemAtual.parceiros_localizacao_id ?? null,
      status: contratoItemAtual.status || 'Ativo',
      data_instalacao: todayDate,
      data_retirada: null,
      departamento: cleanSetor || contratoItemAtual.departamento || null,
      endereco_ip: cleanIp || contratoItemAtual.endereco_ip || null,
      updated_at: nowIso
    });

    if (!insertCiErr) {
      const closeRes = await closeContractItemRow(contratoItemAtual.id_contratos_itens, todayDate, nowIso);
      if (!closeRes.ok) falhas.push(`Contrato anterior: ${closeRes.error}`);
    } else {
      const { error: updCiErr } = await supabase
        .from('contratos_itens')
        .update({
          equipamentos_id: item.equipamento_novo_id,
          parceiros_localizacao_id: localizacaoDestinoId ?? contratoItemAtual.parceiros_localizacao_id ?? null,
          data_instalacao: todayDate,
          data_retirada: null,
          departamento: cleanSetor || contratoItemAtual.departamento || null,
          endereco_ip: cleanIp || contratoItemAtual.endereco_ip || null,
          updated_at: nowIso
        })
        .eq('id_contratos_itens', contratoItemAtual.id_contratos_itens);

      if (updCiErr) falhas.push(`Contrato do cliente: ${updCiErr.message}`);
    }
  } else if (contratoId) {
    const { error: newCiErr } = await supabase.from('contratos_itens').insert({
      contratos_id: contratoId,
      equipamentos_id: item.equipamento_novo_id,
      parceiros_localizacao_id: localizacaoDestinoId,
      status: 'Ativo',
      data_instalacao: todayDate,
      data_retirada: null,
      departamento: cleanSetor || null,
      endereco_ip: cleanIp,
      updated_at: nowIso
    });
    if (newCiErr) falhas.push(`Vínculo no contrato: ${newCiErr.message}`);
  }

  // 4. Atualiza o item da remessa como concluído/efetivado
  const updItemRes = await runWithStatusFallback(
    (statusVal) =>
      supabase
        .from('equipamentos_remessas_itens')
        .update({
          status: statusVal,
          destino_antigo: item.equipamento_antigo_id ? destinoValido : null,
          endereco_ip: cleanIp,
          contador_inicial_novo: Math.max(0, parseInt(contadorInicialNovo, 10) || 0),
          contador_final_antigo: item.equipamento_antigo_id
            ? Math.max(0, parseInt(contadorFinalAntigo, 10) || 0)
            : null,
          data_retirada: item.equipamento_antigo_id ? todayDate : null,
          observacoes: cleanObs || item.observacoes || null,
          updated_at: nowIso
        })
        .eq('id_remessa_item', item.id_remessa_item),
    ['Concluído', 'Instalado', 'Efetivado', 'Entregue', 'concluido']
  );

  if (updItemRes.error) falhas.push(`Status item remessa: ${updItemRes.error.message}`);

  // 5. Se todos os itens da remessa estão concluídos/cancelados, conclui a remessa
  const { data: allItems } = await supabase
    .from('equipamentos_remessas_itens')
    .select('id_remessa_item, status')
    .eq('remessa_id', remessa.id_remessa);

  const hasPendingItem = (allItems || []).some(
    (it) =>
      String(it.id_remessa_item) !== String(item.id_remessa_item) &&
      normalizeRemessaStatusGroup(it.status) === 'ativa'
  );

  if (!hasPendingItem) {
    const updRemRes = await runWithStatusFallback(
      (statusVal) =>
        supabase
          .from('equipamentos_remessas')
          .update({
            status: statusVal,
            updated_at: nowIso
          })
          .eq('id_remessa', remessa.id_remessa),
      ['Concluída', 'Concluído', 'Finalizada', 'Entregue', 'Efetivada', 'concluida']
    );
    if (updRemRes.error) falhas.push(`Status remessa: ${updRemRes.error.message}`);
  }

  if (falhas.length > 0) {
    throw new Error(`Efetivação registrada com avisos: ${falhas.join('; ')}`);
  }

  return { success: true };
};

export const apiCancelarRemessa = async ({ remessa, motivo = '', tecnicoNome = '' }) => {
  if (!remessa?.id_remessa) {
    throw new Error('Remessa inválida para cancelamento.');
  }

  await ensureAuthSession();
  const nowIso = new Date().toISOString();
  const cleanMotivo = String(motivo || '').trim();
  const cancelNote = `[Cancelada${tecnicoNome ? ` por ${tecnicoNome}` : ''}${cleanMotivo ? `: ${cleanMotivo}` : ''}]`;
  const nextObs = remessa.observacoes ? `${remessa.observacoes}\n${cancelNote}` : cancelNote;

  // 1. Cancela o cabeçalho da remessa
  const remRes = await runWithStatusFallback(
    (statusVal) =>
      supabase
        .from('equipamentos_remessas')
        .update({
          status: statusVal,
          observacoes: nextObs,
          updated_at: nowIso
        })
        .eq('id_remessa', remessa.id_remessa),
    ['Cancelada', 'Cancelado', 'cancelada']
  );

  if (remRes.error) {
    throw new Error(remRes.error.message || 'Erro ao cancelar a remessa.');
  }

  // 2. Cancela itens ainda pendentes e devolve suas máquinas reservadas para Disponível
  const pendingItems = (remessa.itens || []).filter((it) => it.statusGroup === 'ativa');
  for (const it of pendingItems) {
    await runWithStatusFallback(
      (statusVal) =>
        supabase
          .from('equipamentos_remessas_itens')
          .update({
            status: statusVal,
            updated_at: nowIso
          })
          .eq('id_remessa_item', it.id_remessa_item),
      ['Cancelado', 'Cancelada', 'cancelado']
    );

    if (it.equipamento_novo_id) {
      await supabase
        .from('equipamentos')
        .update({
          status: 'Disponível',
          localizacao_id: null,
          updated_at: nowIso
        })
        .eq('id_equipamentos', it.equipamento_novo_id);
    }
  }

  return {
    success: true,
    equipamentosLiberados: pendingItems.filter((it) => Boolean(it.equipamento_novo_id)).length
  };
};

export const apiConcluirRemessaVinculadaPorOs = async ({
  remessaId,
  remessaItemId,
  destinoAntigo = 'Em Manutenção',
  enderecoIp = '',
  contadorFinalAntigo = 0,
  contadorInicialNovo = 0,
  hasAntigo = true,
  numeroOs = ''
}) => {
  if (!remessaId || !remessaItemId) return { ok: true, skipped: true };

  await ensureAuthSession();
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);
  const destinoValido = destinoAntigo === 'Disponível' ? 'Disponível' : 'Em Manutenção';
  const cleanIp = String(enderecoIp || '').trim() || null;
  const osNote = numeroOs ? `Efetivado via OS #${numeroOs}` : 'Efetivado via fechamento de OS';

  const updItemRes = await runWithStatusFallback(
    (statusVal) =>
      supabase
        .from('equipamentos_remessas_itens')
        .update({
          status: statusVal,
          destino_antigo: hasAntigo ? destinoValido : null,
          endereco_ip: cleanIp,
          contador_inicial_novo: Math.max(0, parseInt(contadorInicialNovo, 10) || 0),
          contador_final_antigo: hasAntigo
            ? Math.max(0, parseInt(contadorFinalAntigo, 10) || 0)
            : null,
          data_retirada: hasAntigo ? todayDate : null,
          observacoes: osNote,
          updated_at: nowIso
        })
        .eq('id_remessa_item', remessaItemId),
    ['Concluído', 'Instalado', 'Efetivado', 'Entregue', 'concluido']
  );

  const { data: allItems } = await supabase
    .from('equipamentos_remessas_itens')
    .select('id_remessa_item, status')
    .eq('remessa_id', remessaId);

  const hasPendingItem = (allItems || []).some(
    (it) =>
      String(it.id_remessa_item) !== String(remessaItemId) &&
      normalizeRemessaStatusGroup(it.status) === 'ativa'
  );

  if (!hasPendingItem) {
    await runWithStatusFallback(
      (statusVal) =>
        supabase
          .from('equipamentos_remessas')
          .update({
            status: statusVal,
            updated_at: nowIso
          })
          .eq('id_remessa', remessaId),
      ['Concluída', 'Concluído', 'Finalizada', 'Entregue', 'Efetivada', 'concluida']
    );
  }

  return {
    ok: !updItemRes.error,
    error: updItemRes.error?.message || null
  };
};
