import { supabase, ensureAuthSession } from './client';

export const INACTIVE_CONTRACT_ITEM_STATUSES = [
  'retirado',
  'inativo',
  'cancelado',
  'substituido',
  'substituído',
  'encerrado'
];

export const isActiveContractItem = (item) => {
  if (!item || item.data_retirada) return false;
  const st = String(item.status || '').trim().toLowerCase();
  return !st || !INACTIVE_CONTRACT_ITEM_STATUSES.includes(st);
};

/**
 * Pagina consultas PostgREST para contornar o limite padrão de 1.000 linhas por requisição.
 */
export async function fetchAllPages(buildQuery, pageSize = 1000, maxPages = 15) {
  const all = [];
  for (let page = 0; page < maxPages; page += 1) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const { data, error } = await buildQuery().range(from, to);
    if (error) {
      return { data: all, error };
    }
    const chunk = data || [];
    all.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return { data: all, error: null };
}

/**
 * Tenta persistir uma lista ordenada de valores de status apenas quando o banco rejeita
 * por CHECK constraint (código PostgreSQL 23514).
 */
export async function runWithStatusFallback(executor, candidates) {
  let lastError = null;
  for (const statusVal of candidates) {
    const res = await executor(statusVal);
    if (!res?.error) {
      return { data: res?.data ?? null, statusUsed: statusVal, error: null };
    }
    lastError = res.error;
    const msg = String(res.error.message || '').toLowerCase();
    const isCheckError = String(res.error.code || '') === '23514' || msg.includes('check constraint');
    if (!isCheckError) {
      return { data: null, statusUsed: null, error: res.error };
    }
  }
  return { data: null, statusUsed: null, error: lastError };
}

export async function closeContractItemRow(itemId, todayDate, nowIso) {
  const res = await runWithStatusFallback(
    (statusVal) =>
      supabase
        .from('contratos_itens')
        .update({
          status: statusVal,
          data_retirada: todayDate,
          updated_at: nowIso
        })
        .eq('id_contratos_itens', itemId),
    ['Substituído', 'Retirado', 'Inativo']
  );

  if (!res.error) return { ok: true, usedStatus: res.statusUsed };

  const { error: fallbackErr } = await supabase
    .from('contratos_itens')
    .update({
      data_retirada: todayDate,
      updated_at: nowIso
    })
    .eq('id_contratos_itens', itemId);

  if (fallbackErr) return { ok: false, error: fallbackErr.message };
  return { ok: true, usedStatus: null };
}

export function buildCatalogMaps({ equipamentos = [], marcas = [], modelos = [] } = {}) {
  const marcasMap = {};
  (marcas || []).forEach((m) => {
    if (m.id_marca != null) marcasMap[String(m.id_marca)] = m.nome_marca || '';
  });

  const modelosMap = {};
  (modelos || []).forEach((m) => {
    if (m.id_modelo != null) modelosMap[String(m.id_modelo)] = m.nome_modelo || '';
  });

  const enrichEquipamento = (eq) => {
    if (!eq) return null;
    const nomeMarca =
      (eq.marca_id != null ? marcasMap[String(eq.marca_id)] : '') ||
      (typeof eq.marca === 'string' ? eq.marca : eq.marca?.nome_marca) ||
      '';
    const nomeModelo =
      (eq.modelo_id != null ? modelosMap[String(eq.modelo_id)] : '') ||
      (typeof eq.modelo === 'string' ? eq.modelo : eq.modelo?.nome_modelo) ||
      '';
    const nome = [nomeMarca, nomeModelo].filter(Boolean).join(' ').trim() || eq.detalhes_equipamento || 'Equipamento';
    const meta = [
      eq.patrimonio ? `Pat. ${eq.patrimonio}` : '',
      eq.numero_serie ? `Série ${eq.numero_serie}` : ''
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      ...eq,
      nome_marca: nomeMarca,
      marca_nome: nomeMarca,
      marca: nomeMarca || eq.marca || '',
      nome_modelo: nomeModelo,
      modelo_nome: nomeModelo,
      modelo: nomeModelo || eq.modelo || '',
      nome,
      fullLabel: meta ? `${nome} (${meta})` : nome
    };
  };

  const eqMapById = {};
  const eqMapBySerial = {};
  (equipamentos || []).forEach((eq) => {
    const enriched = enrichEquipamento(eq);
    if (!enriched) return;
    if (eq.id_equipamentos != null) eqMapById[String(eq.id_equipamentos)] = enriched;
    if (eq.numero_serie) eqMapBySerial[String(eq.numero_serie).trim().toUpperCase()] = enriched;
  });

  return {
    marcasMap,
    modelosMap,
    eqMapById,
    eqMapBySerial,
    enrichEquipamento
  };
}

/**
 * Carrega o catálogo base (equipamentos, marcas, modelos, contratos e contratos_itens)
 * em uma única passada paginada para ser reutilizado por Parceiros, Chamados e Remessas.
 */
export async function fetchSharedCatalog() {
  await ensureAuthSession();

  const [eqRes, marcasRes, modelosRes, contratosRes, itensRes] = await Promise.all([
    fetchAllPages(() =>
      supabase
        .from('equipamentos')
        .select('id_equipamentos, patrimonio, numero_serie, status, localizacao_id, marca_id, modelo_id, contador_inicial, detalhes_equipamento')
        .is('deleted_at', null)
        .order('id_equipamentos', { ascending: true })
    ),
    fetchAllPages(() =>
      supabase
        .from('equipamentos_marcas')
        .select('id_marca, nome_marca')
        .order('id_marca', { ascending: true })
    ),
    fetchAllPages(() =>
      supabase
        .from('equipamentos_modelos')
        .select('id_modelo, nome_modelo')
        .order('id_modelo', { ascending: true })
    ),
    fetchAllPages(() =>
      supabase
        .from('contratos')
        .select('id_contratos, numero_contrato, parceiros_id, status')
        .order('id_contratos', { ascending: true })
    ),
    fetchAllPages(() =>
      supabase
        .from('contratos_itens')
        .select('id_contratos_itens, contratos_id, equipamentos_id, parceiros_localizacao_id, status, departamento, endereco_ip, data_retirada')
        .order('id_contratos_itens', { ascending: true })
    )
  ]);

  if (eqRes.error) console.warn('Aviso ao carregar equipamentos (catálogo compartilhado):', eqRes.error.message);
  if (marcasRes.error) console.warn('Aviso ao carregar marcas (catálogo compartilhado):', marcasRes.error.message);
  if (modelosRes.error) console.warn('Aviso ao carregar modelos (catálogo compartilhado):', modelosRes.error.message);
  if (contratosRes.error) console.warn('Aviso ao carregar contratos (catálogo compartilhado):', contratosRes.error.message);
  if (itensRes.error) console.warn('Aviso ao carregar itens de contrato (catálogo compartilhado):', itensRes.error.message);

  const equipamentos = eqRes.error ? [] : (eqRes.data || []);
  const marcas = marcasRes.error ? [] : (marcasRes.data || []);
  const modelos = modelosRes.error ? [] : (modelosRes.data || []);
  const contratos = contratosRes.error ? [] : (contratosRes.data || []);
  const contratoItens = itensRes.error ? [] : (itensRes.data || []);

  return {
    equipamentos,
    marcas,
    modelos,
    contratos,
    contratoItens,
    maps: buildCatalogMaps({ equipamentos, marcas, modelos })
  };
}
