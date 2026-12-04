import { supabase, ensureAuthSession } from './client';

const VALID_OS_COLUMNS = [
  'id_os_chamados', 'numero_os', 'origem', 'parceiros_id', 'parceiros_localizacao_id',
  'equipamentos_id', 'tipo_chamado', 'status_chamado', 'medidor_atendimento',
  'os_equipamento_descricao', 'os_equipamento_serie', 'os_equipamento_acessorios',
  'tipo_os', 'status_os', 'prioridade', 'solicitante_nome', 'solicitante_telefone',
  'data_agendamento', 'descricao_problema', 'laudo_tecnico', 'tecnico_designado_id',
  'valor_servico', 'valor_pecas', 'data_abertura', 'data_fechamento', 'updated_at', 'contratos_id',
  'checklist_atendimento'
];

export const apiFetchChamados = async (existingParceiros = null) => {
  await ensureAuthSession();

  const queries = [
    supabase.from('os_chamados').select('*'),
    supabase.from('equipamentos').select('*'),
    supabase.from('equipamentos_marcas').select('*'),
    supabase.from('equipamentos_modelos').select('*')
  ];

  const needParceirosFetch = !Array.isArray(existingParceiros);
  if (needParceirosFetch) {
    queries.push(supabase.from('parceiros').select('*'));
    queries.push(supabase.from('parceiros_localizacao').select('*'));
  }

  const results = await Promise.all(queries);
  const [osRes, eqRes, marcasRes, modelosRes, parcRes, locRes] = results;

  if (osRes.error) {
    throw new Error(osRes.error.message || 'Erro ao carregar ordens de serviço no Supabase.');
  }
  if (eqRes.error) console.warn('Aviso ao carregar equipamentos:', eqRes.error.message);
  if (marcasRes.error) console.warn('Aviso ao carregar marcas:', marcasRes.error.message);
  if (modelosRes.error) console.warn('Aviso ao carregar modelos:', modelosRes.error.message);
  if (needParceirosFetch && parcRes?.error) console.warn('Aviso ao carregar parceiros:', parcRes.error.message);
  if (needParceirosFetch && locRes?.error) console.warn('Aviso ao carregar localizações:', locRes.error.message);

  const marcasMap = {};
  (marcasRes.data || []).forEach(m => {
    if (m.id_marca) marcasMap[m.id_marca] = m.nome_marca;
  });

  const modelosMap = {};
  (modelosRes.data || []).forEach(m => {
    if (m.id_modelo) modelosMap[m.id_modelo] = m.nome_modelo;
  });

  const enrichEquipamento = (eq) => {
    if (!eq) return null;
    const nomeMarca = marcasMap[eq.marca_id] || (typeof eq.marca === 'string' ? eq.marca : eq.marca?.nome_marca) || '';
    const nomeModelo = modelosMap[eq.modelo_id] || (typeof eq.modelo === 'string' ? eq.modelo : eq.modelo?.nome_modelo) || '';

    return {
      ...eq,
      nome_marca: nomeMarca,
      marca_nome: nomeMarca,
      marca: nomeMarca || eq.marca,
      nome_modelo: nomeModelo,
      modelo_nome: nomeModelo,
      modelo: nomeModelo || eq.modelo
    };
  };

  const parceirosMap = {};
  const locsMap = {};

  if (needParceirosFetch) {
    (parcRes?.data || []).forEach(p => {
      const pId = p.id_parceiros ?? p.id_parceiro ?? p.id;
      if (pId !== undefined && pId !== null) parceirosMap[String(pId)] = p;
    });

    (locRes?.data || []).forEach(l => {
      const lPk = l.id_parceiros_localizacao ?? l.id;
      if (lPk !== undefined && lPk !== null) locsMap[String(lPk)] = l;
    });
  } else {
    existingParceiros.forEach(p => {
      const pId = p.id_parceiros ?? p.id_parceiro ?? p.id;
      if (pId !== undefined && pId !== null) parceirosMap[String(pId)] = p;

      if (Array.isArray(p.localizacoes)) {
        p.localizacoes.forEach(l => {
          const lPk = l.id_parceiros_localizacao ?? l.id;
          if (lPk !== undefined && lPk !== null) locsMap[String(lPk)] = l;
        });
      }
    });
  }

  const eqMapById = {};
  const eqMapBySerial = {};
  (eqRes.data || []).forEach(e => {
    const enriched = enrichEquipamento(e);
    if (e.id_equipamentos) eqMapById[String(e.id_equipamentos)] = enriched;
    if (e.numero_serie) eqMapBySerial[String(e.numero_serie).trim().toUpperCase()] = enriched;
  });

  const osList = osRes.data || [];

  return osList
    .map(os => {
      const pId = os.parceiros_id ?? os.parceiro_id;
      const lId = os.parceiros_localizacao_id ?? os.parceiro_localizacao_id;
      const eId = os.equipamentos_id ?? os.equipamento_id;
      const eSerial = os.os_equipamento_serie ? String(os.os_equipamento_serie).trim().toUpperCase() : '';

      const matchedEq = (eId != null ? eqMapById[String(eId)] : null) || (eSerial ? eqMapBySerial[eSerial] : null);

      return {
        ...os,
        parceiro: os.parceiro || (pId != null ? parceirosMap[String(pId)] : null),
        parceiro_localizacao: os.parceiro_localizacao || (lId != null ? locsMap[String(lId)] : null),
        equipamento: enrichEquipamento(os.equipamento) || matchedEq
      };
    })
    .sort((a, b) => {
      const tsA = new Date(a.data_abertura || a.created_at || 0).getTime();
      const tsB = new Date(b.data_abertura || b.created_at || 0).getTime();
      const dateA = Number.isNaN(tsA) ? 0 : tsA;
      const dateB = Number.isNaN(tsB) ? 0 : tsB;
      return dateB - dateA;
    });
};

export const apiFetchHistoricoEquipamento = async (equipamentoId) => {
  if (!equipamentoId) return [];

  const sortByDateDesc = (rows = []) =>
    [...rows].sort((a, b) => {
      const tsA = new Date(a.data_abertura || a.data_fechamento || a.updated_at || a.created_at || 0).getTime();
      const tsB = new Date(b.data_abertura || b.data_fechamento || b.updated_at || b.created_at || 0).getTime();
      return (Number.isNaN(tsB) ? 0 : tsB) - (Number.isNaN(tsA) ? 0 : tsA);
    });

  try {
    await ensureAuthSession();
    const { data, error } = await supabase
      .from('os_chamados')
      .select('*, parceiro:parceiros!parceiros_id(*), parceiro_localizacao:parceiros_localizacao!parceiros_localizacao_id(*), equipamento:equipamentos!equipamentos_id(*)')
      .eq('equipamentos_id', equipamentoId)
      .order('data_abertura', { ascending: false })
      .limit(10);

    if (!error && Array.isArray(data)) {
      return sortByDateDesc(data);
    }

    const { data: plainData, error: plainError } = await supabase
      .from('os_chamados')
      .select('*')
      .eq('equipamentos_id', equipamentoId)
      .order('data_abertura', { ascending: false })
      .limit(10);

    if (!plainError && Array.isArray(plainData)) {
      return sortByDateDesc(plainData);
    }

    const { data: unorderedData, error: unorderedError } = await supabase
      .from('os_chamados')
      .select('*')
      .eq('equipamentos_id', equipamentoId)
      .limit(20);

    if (unorderedError) {
      console.warn('Erro ao buscar histórico do equipamento:', unorderedError);
      return [];
    }

    return sortByDateDesc(unorderedData || []).slice(0, 10);
  } catch (err) {
    console.warn('Erro ao buscar histórico do equipamento:', err);
    return [];
  }
};

export const apiAtualizarStatusChamado = async (id, payload) => {
  if (!id) {
    throw new Error('Identificador da Ordem de Serviço inválido.');
  }
  await ensureAuthSession();

  const cleanPayload = {};
  for (const k of Object.keys(payload)) {
    if (VALID_OS_COLUMNS.includes(k) && payload[k] !== undefined) {
      cleanPayload[k] = payload[k];
    }
  }

  cleanPayload.updated_at = cleanPayload.updated_at || new Date().toISOString();

  if (payload.status_chamado === 'concluido' && !cleanPayload.data_fechamento) {
    cleanPayload.data_fechamento = new Date().toISOString();
  }

  if (payload.contador_pb_atendimento !== undefined || payload.contador_cor_atendimento !== undefined) {
    cleanPayload.medidor_atendimento = payload.contador_pb_atendimento ?? payload.contador_cor_atendimento;
  }

  const { error } = await supabase
    .from('os_chamados')
    .update(cleanPayload)
    .eq('id_os_chamados', id);

  if (error) {
    const errMsg = String(error.message || '').toLowerCase();
    const isMissingChecklistCol =
      cleanPayload.checklist_atendimento !== undefined &&
      (String(error.code || '') === '42703' ||
        String(error.code || '') === 'PGRST204' ||
        errMsg.includes('checklist_atendimento'));

    if (isMissingChecklistCol) {
      console.warn('Coluna checklist_atendimento ainda não existe em os_chamados; salvando resumo no laudo_tecnico.');
      const fallbackPayload = { ...cleanPayload };
      delete fallbackPayload.checklist_atendimento;

      const { error: retryError } = await supabase
        .from('os_chamados')
        .update(fallbackPayload)
        .eq('id_os_chamados', id);

      if (retryError) {
        throw new Error(retryError.message || 'Erro ao salvar alteração no Supabase.');
      }

      return { success: true, checklistSavedInLaudoOnly: true };
    }

    throw new Error(error.message || 'Erro ao salvar alteração no Supabase.');
  }

  return { success: true };
};
