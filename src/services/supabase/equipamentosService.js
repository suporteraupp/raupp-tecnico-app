import { supabase, ensureAuthSession } from './client';
import {
  fetchAllPages,
  isActiveContractItem,
  closeContractItemRow
} from './shared';

export const apiFetchEquipamentosDisponiveis = async () => {
  await ensureAuthSession();

  const [eqRes, marcasRes, modelosRes] = await Promise.all([
    fetchAllPages(() =>
      supabase
        .from('equipamentos')
        .select('id_equipamentos, patrimonio, numero_serie, status, localizacao_id, marca_id, modelo_id, contador_inicial, detalhes_equipamento')
        .eq('status', 'Disponível')
        .is('deleted_at', null)
        .order('patrimonio', { ascending: true })
    ),
    supabase.from('equipamentos_marcas').select('id_marca, nome_marca'),
    supabase.from('equipamentos_modelos').select('id_modelo, nome_modelo')
  ]);

  if (eqRes.error) {
    throw new Error(eqRes.error.message || 'Erro ao carregar equipamentos disponíveis no estoque.');
  }

  const marcasMap = {};
  (marcasRes.data || []).forEach((m) => {
    if (m.id_marca) marcasMap[String(m.id_marca)] = m.nome_marca || '';
  });

  const modelosMap = {};
  (modelosRes.data || []).forEach((m) => {
    if (m.id_modelo) modelosMap[String(m.id_modelo)] = m.nome_modelo || '';
  });

  return (eqRes.data || []).map((eq) => {
    const marca = eq.marca_id ? marcasMap[String(eq.marca_id)] || '' : '';
    const modelo = eq.modelo_id ? modelosMap[String(eq.modelo_id)] || '' : '';
    const baseName = [marca, modelo].filter(Boolean).join(' ').trim() || eq.detalhes_equipamento || 'Equipamento';
    const patTag = eq.patrimonio ? `Pat. ${eq.patrimonio}` : '';
    const serieTag = eq.numero_serie ? `Série ${eq.numero_serie}` : '';
    const meta = [patTag, serieTag].filter(Boolean).join(' · ');

    return {
      id: eq.id_equipamentos,
      patrimonio: eq.patrimonio || '',
      numeroSerie: eq.numero_serie || '',
      marca,
      modelo,
      nome: baseName,
      fullLabel: meta ? `${baseName} (${meta})` : baseName,
      contadorInicial: Number(eq.contador_inicial) || 0
    };
  });
};

async function findActiveContractItemForEquipment(equipamentoId, preferredContratoId = null) {
  if (!equipamentoId) return null;
  const { data, error } = await supabase
    .from('contratos_itens')
    .select('*')
    .eq('equipamentos_id', equipamentoId)
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(data) || data.length === 0) return null;

  const activeRows = data.filter(isActiveContractItem);
  if (activeRows.length === 0) return null;

  if (preferredContratoId) {
    const exact = activeRows.find((r) => String(r.contratos_id) === String(preferredContratoId));
    if (exact) return exact;
  }

  return activeRows[0];
}

async function resolveClientLocationAndContract({ os, itemContratoAtual }) {
  let localizacaoId =
    os?.parceiros_localizacao_id ||
    os?.parceiro_localizacao?.id_parceiros_localizacao ||
    os?.equipamento?.localizacao_id ||
    itemContratoAtual?.parceiros_localizacao_id ||
    os?.parceiro?.localizacoes?.[0]?.id_parceiros_localizacao ||
    null;

  const parceiroId = os?.parceiros_id ?? os?.parceiro_id ?? os?.parceiro?.id_parceiros ?? null;

  if (!localizacaoId && parceiroId) {
    const { data: locRows } = await supabase
      .from('parceiros_localizacao')
      .select('id_parceiros_localizacao')
      .eq('parceiros_id', parceiroId)
      .limit(1);
    if (locRows && locRows.length > 0) {
      localizacaoId = locRows[0].id_parceiros_localizacao;
    }
  }

  let contratoId = itemContratoAtual?.contratos_id || os?.contratos_id || null;

  if (!contratoId && parceiroId) {
    const { data: contratoRows } = await supabase
      .from('contratos')
      .select('id_contratos, status')
      .eq('parceiros_id', parceiroId)
      .order('created_at', { ascending: false });

    if (Array.isArray(contratoRows) && contratoRows.length > 0) {
      const ativo = contratoRows.find((c) => {
        const st = String(c.status || '').trim().toLowerCase();
        return !st || st.includes('ativ') || st.includes('vig');
      });
      contratoId = (ativo || contratoRows[0]).id_contratos;
    }
  }

  return { localizacaoId, contratoId };
}

async function swapEquipmentInContract({
  itemContratoAtual,
  contratoId,
  equipamentoNovo,
  localizacaoClienteId,
  cleanSetor,
  cleanIp,
  todayDate,
  nowIso
}) {
  if (itemContratoAtual?.id_contratos_itens) {
    // 1. Clona todos os campos financeiros/comerciais da linha atual para a nova impressora
    const clonedFields = { ...itemContratoAtual };
    delete clonedFields.id_contratos_itens;
    delete clonedFields.created_at;
    delete clonedFields.updated_at;

    const newItemPayload = {
      ...clonedFields,
      equipamentos_id: equipamentoNovo.id,
      parceiros_localizacao_id: localizacaoClienteId ?? itemContratoAtual.parceiros_localizacao_id ?? null,
      status: itemContratoAtual.status || 'Ativo',
      data_instalacao: todayDate,
      data_retirada: null,
      departamento: cleanSetor || itemContratoAtual.departamento || null,
      endereco_ip: cleanIp || itemContratoAtual.endereco_ip || null,
      updated_at: nowIso
    };

    const { error: insertErr } = await supabase
      .from('contratos_itens')
      .insert(newItemPayload);

    if (!insertErr) {
      // 2. Só encerra o item anterior após confirmar que a nova impressora entrou no contrato
      const closeRes = await closeContractItemRow(itemContratoAtual.id_contratos_itens, todayDate, nowIso);
      if (!closeRes.ok) {
        return { ok: false, error: `Nova impressora vinculada ao contrato, mas não foi possível encerrar a anterior: ${closeRes.error}` };
      }
      return { ok: true, mode: 'cloned_and_closed' };
    }

    // Fallback seguro: se o banco impedir inserção (ex.: trigger/unique), substitui diretamente o equipamento no item do contrato
    const { error: directUpdErr } = await supabase
      .from('contratos_itens')
      .update({
        equipamentos_id: equipamentoNovo.id,
        parceiros_localizacao_id: localizacaoClienteId ?? itemContratoAtual.parceiros_localizacao_id ?? null,
        data_instalacao: todayDate,
        data_retirada: null,
        departamento: cleanSetor || itemContratoAtual.departamento || null,
        endereco_ip: cleanIp || itemContratoAtual.endereco_ip || null,
        updated_at: nowIso
      })
      .eq('id_contratos_itens', itemContratoAtual.id_contratos_itens);

    if (directUpdErr) {
      return { ok: false, error: `Falha ao atualizar contrato do cliente: ${directUpdErr.message}` };
    }
    return { ok: true, mode: 'updated_in_place' };
  }

  if (contratoId) {
    const { error: insertNewErr } = await supabase
      .from('contratos_itens')
      .insert({
        contratos_id: contratoId,
        equipamentos_id: equipamentoNovo.id,
        parceiros_localizacao_id: localizacaoClienteId,
        status: 'Ativo',
        data_instalacao: todayDate,
        data_retirada: null,
        departamento: cleanSetor || null,
        endereco_ip: cleanIp || null,
        updated_at: nowIso
      });

    if (insertNewErr) {
      return { ok: false, error: `Falha ao vincular nova impressora ao contrato: ${insertNewErr.message}` };
    }
    return { ok: true, mode: 'inserted_new' };
  }

  return { ok: true, mode: 'no_contract' };
}

export const apiRegistrarTrocaEquipamento = async ({
  os,
  equipamentoNovo,
  destinoAntigo = 'Em Manutenção',
  tipoTroca = 'definitiva',
  contadorRetirada = 0,
  contadorInstalacao = 0,
  enderecoIp = '',
  setor = '',
  observacaoTroca = '',
  tecnicoNome = '',
  usuarioId = null
}) => {
  if (!equipamentoNovo?.id) {
    throw new Error('Selecione o equipamento substituto para registrar a troca.');
  }

  const session = await ensureAuthSession();
  const resolvedUserId = usuarioId || session?.user?.id || null;
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);

  const osId = os?.id_os_chamados || null;
  const numOs = os?.numero_os ? `#${os.numero_os}` : '';
  const equipamentoAntigoId = os?.equipamentos_id || os?.equipamento?.id_equipamentos || null;
  const serieAntiga = os?.equipamento?.numero_serie || os?.os_equipamento_serie || 'N/I';

  const itemContratoAtual = await findActiveContractItemForEquipment(
    equipamentoAntigoId,
    os?.contratos_id || null
  );

  const { localizacaoId: localizacaoClienteId, contratoId } = await resolveClientLocationAndContract({
    os,
    itemContratoAtual
  });

  const destinoValido = destinoAntigo === 'Disponível' ? 'Disponível' : 'Em Manutenção';
  const tipoTrocaLabel = tipoTroca === 'provisoria' ? 'Troca Provisória (Backup)' : 'Troca Definitiva';
  const cleanIp = String(enderecoIp || '').trim() || null;
  const cleanSetor = String(setor || '').trim();
  const cleanObs = String(observacaoTroca || '').trim();
  const techTag = tecnicoNome ? ` [Técnico: ${tecnicoNome}]` : '';
  const setorTag = cleanSetor ? ` no setor ${cleanSetor}` : '';
  const obsTag = cleanObs ? ` | Obs: ${cleanObs}` : '';

  const falhas = [];

  // 1. Movimenta máquina retirada (tira do cliente e envia p/ Manutenção ou Estoque)
  if (equipamentoAntigoId && String(equipamentoAntigoId) !== String(equipamentoNovo.id)) {
    const { error: errAntigoUpd } = await supabase
      .from('equipamentos')
      .update({
        status: destinoValido,
        localizacao_id: null,
        updated_at: nowIso
      })
      .eq('id_equipamentos', equipamentoAntigoId);

    if (errAntigoUpd) {
      falhas.push(`Status máquina retirada: ${errAntigoUpd.message}`);
    }

    const tipoMovRetirada = destinoValido === 'Em Manutenção' ? 'Envio para Manutenção' : 'Retirada';
    const motivoRetirada = `OS ${numOs} (${tipoTrocaLabel}): substituído por ${equipamentoNovo.nome} (Série ${equipamentoNovo.numeroSerie || 'N/I'})${setorTag}${techTag}${obsTag}`.trim();

    const { error: errAntigoMov } = await supabase
      .from('equipamentos_movimentacao')
      .insert({
        equipamento_id: equipamentoAntigoId,
        localizacao_origem_id: localizacaoClienteId,
        localizacao_destino_id: null,
        ordem_servico_id: osId,
        tipo_movimentacao: tipoMovRetirada,
        contador_leitura: Math.max(0, parseInt(contadorRetirada, 10) || 0),
        endereco_ip: null,
        descricao_motivo: motivoRetirada,
        usuario_id: resolvedUserId,
        data_movimentacao: nowIso
      });

    if (errAntigoMov) {
      falhas.push(`Histórico máquina retirada: ${errAntigoMov.message}`);
    }
  }

  // 2. Vincula máquina substituta ao local do cliente (Locado)
  const { error: errNovoUpd } = await supabase
    .from('equipamentos')
    .update({
      status: 'Locado',
      localizacao_id: localizacaoClienteId,
      updated_at: nowIso
    })
    .eq('id_equipamentos', equipamentoNovo.id);

  if (errNovoUpd) {
    falhas.push(`Status máquina nova: ${errNovoUpd.message}`);
  }

  const ipTag = cleanIp ? ` (IP ${cleanIp})` : '';
  const motivoInstalacao = `OS ${numOs} (${tipoTrocaLabel}): instalado${setorTag}${ipTag} substituindo série ${serieAntiga}${techTag}${obsTag}`.trim();

  const { error: errNovoMov } = await supabase
    .from('equipamentos_movimentacao')
    .insert({
      equipamento_id: equipamentoNovo.id,
      localizacao_origem_id: null,
      localizacao_destino_id: localizacaoClienteId,
      ordem_servico_id: osId,
      tipo_movimentacao: 'Instalação',
      contador_leitura: Math.max(0, parseInt(contadorInstalacao, 10) || 0),
      endereco_ip: cleanIp,
      descricao_motivo: motivoInstalacao,
      usuario_id: resolvedUserId,
      data_movimentacao: nowIso
    });

  if (errNovoMov) {
    falhas.push(`Histórico máquina nova: ${errNovoMov.message}`);
  }

  // 3. Atualiza a impressora ativa do cliente no contrato (contratos_itens), preservando valores/franquias
  const contractRes = await swapEquipmentInContract({
    itemContratoAtual,
    contratoId,
    equipamentoNovo,
    localizacaoClienteId,
    cleanSetor,
    cleanIp,
    todayDate,
    nowIso
  });

  if (!contractRes.ok) {
    falhas.push(contractRes.error);
  }

  if (falhas.length > 0) {
    throw new Error(`OS concluída, mas houve avisos na troca de equipamento: ${falhas.join('; ')}`);
  }

  return {
    success: true,
    equipamentoAntigoId,
    equipamentoNovoId: equipamentoNovo.id,
    localizacaoClienteId,
    contractMode: contractRes.mode
  };
};

export const apiFetchEquipamentosForaDeEstoque = async () => {
  await ensureAuthSession();

  const [eqRes, marcasRes, modelosRes] = await Promise.all([
    fetchAllPages(() =>
      supabase
        .from('equipamentos')
        .select('id_equipamentos, patrimonio, numero_serie, status, localizacao_id, marca_id, modelo_id, detalhes_equipamento')
        .neq('status', 'Disponível')
        .is('deleted_at', null)
        .order('patrimonio', { ascending: true })
    ),
    supabase.from('equipamentos_marcas').select('id_marca, nome_marca'),
    supabase.from('equipamentos_modelos').select('id_modelo, nome_modelo')
  ]);

  if (eqRes.error) {
    throw new Error(eqRes.error.message || 'Erro ao carregar equipamentos fora do estoque.');
  }

  const marcasMap = {};
  (marcasRes.data || []).forEach((m) => {
    if (m.id_marca) marcasMap[String(m.id_marca)] = m.nome_marca || '';
  });

  const modelosMap = {};
  (modelosRes.data || []).forEach((m) => {
    if (m.id_modelo) modelosMap[String(m.id_modelo)] = m.nome_modelo || '';
  });

  return (eqRes.data || []).map((eq) => {
    const marca = eq.marca_id ? marcasMap[String(eq.marca_id)] || '' : '';
    const modelo = eq.modelo_id ? modelosMap[String(eq.modelo_id)] || '' : '';
    const nome = [marca, modelo].filter(Boolean).join(' ').trim() || eq.detalhes_equipamento || 'Equipamento';
    const meta = [
      eq.patrimonio ? `Pat. ${eq.patrimonio}` : '',
      eq.numero_serie ? `Série ${eq.numero_serie}` : ''
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      id: eq.id_equipamentos,
      patrimonio: eq.patrimonio || '',
      numeroSerie: eq.numero_serie || '',
      status: eq.status || 'Locado',
      localizacaoId: eq.localizacao_id || null,
      nome,
      fullLabel: meta ? `${nome} (${meta})` : nome
    };
  });
};

export const apiDevolverEquipamentoEstoque = async ({
  equipamentoId,
  motivo = '',
  tecnicoNome = '',
  usuarioId = null,
  ordemServicoId = null
}) => {
  if (!equipamentoId) {
    throw new Error('Equipamento inválido para devolução ao estoque.');
  }

  const session = await ensureAuthSession();
  const resolvedUserId = usuarioId || session?.user?.id || null;
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);

  const { data: eqRow } = await supabase
    .from('equipamentos')
    .select('id_equipamentos, patrimonio, numero_serie, status, localizacao_id')
    .eq('id_equipamentos', equipamentoId)
    .maybeSingle();

  const localizacaoOrigemId = eqRow?.localizacao_id || null;

  // 1. Atualiza o equipamento para Disponível e remove vínculo de localização
  const { error: updErr } = await supabase
    .from('equipamentos')
    .update({
      status: 'Disponível',
      localizacao_id: null,
      updated_at: nowIso
    })
    .eq('id_equipamentos', equipamentoId);

  if (updErr) {
    throw new Error(updErr.message || 'Erro ao atualizar status do equipamento para Disponível.');
  }

  // 2. Encerra eventuais vínculos ativos deste equipamento em contratos_itens
  const { data: itensContrato } = await supabase
    .from('contratos_itens')
    .select('id_contratos_itens, status, data_retirada')
    .eq('equipamentos_id', equipamentoId);

  const ativos = (itensContrato || []).filter(isActiveContractItem);
  for (const item of ativos) {
    await closeContractItemRow(item.id_contratos_itens, todayDate, nowIso);
  }

  // 3. Registra a devolução em equipamentos_movimentacao
  const cleanMotivo = String(motivo || '').trim() || 'Devolução ao estoque via App do Técnico';
  const techTag = tecnicoNome ? ` [Técnico: ${tecnicoNome}]` : '';
  const { error: movErr } = await supabase
    .from('equipamentos_movimentacao')
    .insert({
      equipamento_id: equipamentoId,
      localizacao_origem_id: localizacaoOrigemId,
      localizacao_destino_id: null,
      ordem_servico_id: ordemServicoId,
      tipo_movimentacao: 'Retirada',
      contador_leitura: 0,
      endereco_ip: null,
      descricao_motivo: `${cleanMotivo}${techTag}`.trim(),
      usuario_id: resolvedUserId,
      data_movimentacao: nowIso
    });

  if (movErr) {
    console.warn('Equipamento voltou ao estoque, mas houve aviso ao gravar movimentação:', movErr.message);
  }

  return {
    success: true,
    equipamentoId,
    contratosEncerrados: ativos.length
  };
};

export const apiFetchEquipamentosParaInstalacao = async ({ includeManutencao = true } = {}) => {
  await ensureAuthSession();

  const [eqRes, marcasRes, modelosRes] = await Promise.all([
    fetchAllPages(() => {
      let q = supabase
        .from('equipamentos')
        .select('id_equipamentos, patrimonio, numero_serie, status, localizacao_id, marca_id, modelo_id, contador_inicial, detalhes_equipamento')
        .is('deleted_at', null)
        .order('patrimonio', { ascending: true });
      if (includeManutencao) {
        q = q.in('status', ['Disponível', 'Em Manutenção']);
      } else {
        q = q.eq('status', 'Disponível');
      }
      return q;
    }),
    supabase.from('equipamentos_marcas').select('id_marca, nome_marca'),
    supabase.from('equipamentos_modelos').select('id_modelo, nome_modelo')
  ]);

  if (eqRes.error) {
    throw new Error(eqRes.error.message || 'Erro ao carregar equipamentos disponíveis ou em manutenção.');
  }

  const marcasMap = {};
  (marcasRes.data || []).forEach((m) => {
    if (m.id_marca) marcasMap[String(m.id_marca)] = m.nome_marca || '';
  });

  const modelosMap = {};
  (modelosRes.data || []).forEach((m) => {
    if (m.id_modelo) modelosMap[String(m.id_modelo)] = m.nome_modelo || '';
  });

  return (eqRes.data || []).map((eq) => {
    const marca = eq.marca_id ? marcasMap[String(eq.marca_id)] || '' : '';
    const modelo = eq.modelo_id ? modelosMap[String(eq.modelo_id)] || '' : '';
    const nome = [marca, modelo].filter(Boolean).join(' ').trim() || eq.detalhes_equipamento || 'Equipamento';
    const meta = [
      eq.patrimonio ? `Pat. ${eq.patrimonio}` : '',
      eq.numero_serie ? `Série ${eq.numero_serie}` : ''
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      id: eq.id_equipamentos,
      patrimonio: eq.patrimonio || '',
      numeroSerie: eq.numero_serie || '',
      status: eq.status || 'Disponível',
      marca,
      modelo,
      nome,
      fullLabel: meta ? `${nome} (${meta})` : nome,
      contadorInicial: Number(eq.contador_inicial) || 0
    };
  });
};

export const apiVincularEquipamentoCliente = async ({
  parceiro,
  equipamento,
  localizacaoId = null,
  contratoId = null,
  enderecoIp = '',
  setor = '',
  contadorLeitura = 0,
  motivo = '',
  tecnicoNome = '',
  usuarioId = null
}) => {
  const parceiroId = parceiro?.id_parceiros ?? parceiro?.id ?? null;
  if (!parceiroId) {
    throw new Error('Cliente inválido para vinculação do equipamento.');
  }
  if (!equipamento?.id) {
    throw new Error('Selecione o equipamento para instalar ou retornar ao cliente.');
  }

  const session = await ensureAuthSession();
  const resolvedUserId = usuarioId || session?.user?.id || null;
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);

  let resolvedLocId =
    localizacaoId ||
    parceiro?.localizacoes?.[0]?.id_parceiros_localizacao ||
    null;

  if (!resolvedLocId) {
    const { data: locRows } = await supabase
      .from('parceiros_localizacao')
      .select('id_parceiros_localizacao')
      .eq('parceiros_id', parceiroId)
      .limit(1);
    if (locRows?.length) resolvedLocId = locRows[0].id_parceiros_localizacao;
  }

  let resolvedContratoId = contratoId || null;
  if (!resolvedContratoId) {
    const { data: contRows } = await supabase
      .from('contratos')
      .select('id_contratos, status')
      .eq('parceiros_id', parceiroId)
      .order('created_at', { ascending: false });

    if (contRows?.length) {
      const ativo = contRows.find((c) => {
        const st = String(c.status || '').trim().toLowerCase();
        return !st || st.includes('ativ') || st.includes('vig');
      });
      resolvedContratoId = (ativo || contRows[0]).id_contratos;
    }
  }

  const cleanIp = String(enderecoIp || '').trim() || null;
  const cleanSetor = String(setor || '').trim() || null;
  const cleanMotivo = String(motivo || '').trim();
  const techTag = tecnicoNome ? ` [Técnico: ${tecnicoNome}]` : '';
  const wasInMaintenance = String(equipamento.status || '').toLowerCase().includes('manuten');

  // 1. Atualiza o equipamento para Locado no cliente
  const { error: updErr } = await supabase
    .from('equipamentos')
    .update({
      status: 'Locado',
      localizacao_id: resolvedLocId,
      updated_at: nowIso
    })
    .eq('id_equipamentos', equipamento.id);

  if (updErr) {
    throw new Error(updErr.message || 'Erro ao vincular equipamento ao cliente.');
  }

  // 2. Reativa ou cria item em contratos_itens (se o cliente tiver contrato)
  if (resolvedContratoId) {
    const { data: existingRows } = await supabase
      .from('contratos_itens')
      .select('*')
      .eq('contratos_id', resolvedContratoId)
      .eq('equipamentos_id', equipamento.id)
      .order('updated_at', { ascending: false });

    const alreadyActive = (existingRows || []).find(isActiveContractItem);

    if (alreadyActive) {
      await supabase
        .from('contratos_itens')
        .update({
          parceiros_localizacao_id: resolvedLocId ?? alreadyActive.parceiros_localizacao_id ?? null,
          departamento: cleanSetor || alreadyActive.departamento || null,
          endereco_ip: cleanIp || alreadyActive.endereco_ip || null,
          updated_at: nowIso
        })
        .eq('id_contratos_itens', alreadyActive.id_contratos_itens);
    } else if (existingRows && existingRows.length > 0) {
      // Reativa a última linha desta mesma máquina no contrato, preservando valores/franquias
      const prevRow = existingRows[0];
      const { error: reactErr } = await supabase
        .from('contratos_itens')
        .update({
          status: 'Ativo',
          data_retirada: null,
          parceiros_localizacao_id: resolvedLocId ?? prevRow.parceiros_localizacao_id ?? null,
          departamento: cleanSetor || prevRow.departamento || null,
          endereco_ip: cleanIp || prevRow.endereco_ip || null,
          updated_at: nowIso
        })
        .eq('id_contratos_itens', prevRow.id_contratos_itens);

      if (reactErr) {
        await supabase.from('contratos_itens').insert({
          contratos_id: resolvedContratoId,
          equipamentos_id: equipamento.id,
          parceiros_localizacao_id: resolvedLocId,
          status: 'Ativo',
          data_instalacao: todayDate,
          data_retirada: null,
          departamento: cleanSetor || prevRow.departamento || null,
          endereco_ip: cleanIp || prevRow.endereco_ip || null,
          updated_at: nowIso
        });
      }
    } else {
      await supabase.from('contratos_itens').insert({
        contratos_id: resolvedContratoId,
        equipamentos_id: equipamento.id,
        parceiros_localizacao_id: resolvedLocId,
        status: 'Ativo',
        data_instalacao: todayDate,
        data_retirada: null,
        departamento: cleanSetor,
        endereco_ip: cleanIp,
        updated_at: nowIso
      });
    }
  }

  // 3. Registra movimentação oficial (Retorno de Manutenção ou Instalação)
  const tipoMov = wasInMaintenance ? 'Retorno de Manutenção' : 'Instalação';
  const defaultDesc = wasInMaintenance
    ? `Retorno de manutenção para ${parceiro.nome_principal || 'cliente'}`
    : `Instalação em ${parceiro.nome_principal || 'cliente'}`;

  const { error: movErr } = await supabase
    .from('equipamentos_movimentacao')
    .insert({
      equipamento_id: equipamento.id,
      localizacao_origem_id: null,
      localizacao_destino_id: resolvedLocId,
      ordem_servico_id: null,
      tipo_movimentacao: tipoMov,
      contador_leitura: Math.max(0, parseInt(contadorLeitura, 10) || 0),
      endereco_ip: cleanIp,
      descricao_motivo: `${cleanMotivo || defaultDesc}${techTag}`.trim(),
      usuario_id: resolvedUserId,
      data_movimentacao: nowIso
    });

  if (movErr) {
    console.warn('Equipamento vinculado ao cliente, mas houve aviso na movimentação:', movErr.message);
  }

  return {
    success: true,
    equipamentoId: equipamento.id,
    tipoMovimentacao: tipoMov
  };
};
