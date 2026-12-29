import { supabase, ensureAuthSession } from './client';
import {
  fetchAllPages,
  fetchSharedCatalog,
  isActiveContractItem
} from './shared';

function attachEquipmentsToParceiros(parceirosList, catalog) {
  const eqMap = catalog?.maps?.eqMapById || {};

  const locToParceiro = {};
  const locNameMap = {};
  parceirosList.forEach((p) => {
    const pId = p.id_parceiros ?? p.id;
    if (pId == null) return;
    (p.localizacoes || []).forEach((loc) => {
      const lId = loc.id_parceiros_localizacao ?? loc.id;
      if (lId != null) {
        locToParceiro[String(lId)] = String(pId);
        locNameMap[String(lId)] = loc.nome_site || '';
      }
    });
  });

  const contratoToParceiro = {};
  (catalog?.contratos || []).forEach((c) => {
    if (c.id_contratos != null && c.parceiros_id != null) {
      contratoToParceiro[String(c.id_contratos)] = String(c.parceiros_id);
    }
  });

  const parceiroEquipMap = {};
  const addEquipForParceiro = (parceiroKey, eqEntry) => {
    if (!parceiroKey || !eqEntry?.id_equipamentos) return;
    if (!parceiroEquipMap[parceiroKey]) parceiroEquipMap[parceiroKey] = new Map();
    const map = parceiroEquipMap[parceiroKey];
    const eqKey = String(eqEntry.id_equipamentos);
    if (!map.has(eqKey)) {
      map.set(eqKey, eqEntry);
    } else {
      const existing = map.get(eqKey);
      map.set(eqKey, {
        ...existing,
        departamento: existing.departamento || eqEntry.departamento || '',
        endereco_ip: existing.endereco_ip || eqEntry.endereco_ip || '',
        localizacaoNome: existing.localizacaoNome || eqEntry.localizacaoNome || '',
        contrato_item_id: existing.contrato_item_id || eqEntry.contrato_item_id || null,
        contratos_id: existing.contratos_id || eqEntry.contratos_id || null
      });
    }
  };

  // 1. Impressoras ativas vinculadas em contratos_itens
  (catalog?.contratoItens || []).forEach((item) => {
    if (!isActiveContractItem(item)) return;
    const eq = item.equipamentos_id != null ? eqMap[String(item.equipamentos_id)] : null;
    if (!eq) return;

    const pKey =
      (item.contratos_id != null ? contratoToParceiro[String(item.contratos_id)] : null) ||
      (item.parceiros_localizacao_id != null ? locToParceiro[String(item.parceiros_localizacao_id)] : null) ||
      (eq.localizacao_id != null ? locToParceiro[String(eq.localizacao_id)] : null);

    if (!pKey) return;

    const locId = item.parceiros_localizacao_id ?? eq.localizacao_id ?? null;
    addEquipForParceiro(pKey, {
      id_equipamentos: eq.id_equipamentos,
      nome: eq.nome,
      patrimonio: eq.patrimonio || '',
      numero_serie: eq.numero_serie || '',
      status: eq.status || 'Locado',
      departamento: item.departamento || '',
      endereco_ip: item.endereco_ip || '',
      localizacaoNome: locId != null ? locNameMap[String(locId)] || '' : '',
      contrato_item_id: item.id_contratos_itens || null,
      contratos_id: item.contratos_id || null
    });
  });

  // 2. Impressoras vinculadas diretamente via equipamentos.localizacao_id
  Object.values(eqMap).forEach((eq) => {
    if (eq.localizacao_id == null) return;
    const st = String(eq.status || '').trim().toLowerCase();
    if (st === 'disponível' || st === 'disponivel') {
      return;
    }
    const pKey = locToParceiro[String(eq.localizacao_id)];
    if (!pKey) return;

    addEquipForParceiro(pKey, {
      id_equipamentos: eq.id_equipamentos,
      nome: eq.nome,
      patrimonio: eq.patrimonio || '',
      numero_serie: eq.numero_serie || '',
      status: eq.status || 'Locado',
      departamento: '',
      endereco_ip: '',
      localizacaoNome: locNameMap[String(eq.localizacao_id)] || '',
      contrato_item_id: null,
      contratos_id: null
    });
  });

  return parceirosList.map((p) => {
    const pId = p.id_parceiros ?? p.id;
    const eqMapForPartner = pId != null ? parceiroEquipMap[String(pId)] : null;
    const equipamentos = eqMapForPartner
      ? Array.from(eqMapForPartner.values()).sort((a, b) => a.nome.localeCompare(b.nome))
      : [];
    return {
      ...p,
      equipamentos
    };
  });
}

export const apiFetchParceiros = async (sharedCatalog = null) => {
  await ensureAuthSession();

  let baseParceiros = null;

  // 1. Join primário paginado com parceiros_localizacao
  const primaryRes = await fetchAllPages(() =>
    supabase
      .from('parceiros')
      .select('*, localizacoes:parceiros_localizacao(*)')
      .order('nome_principal', { ascending: true })
  );

  if (!primaryRes.error && Array.isArray(primaryRes.data)) {
    baseParceiros = primaryRes.data;
  }

  // 2. Join secundário sem alias
  if (!baseParceiros) {
    const altRes = await fetchAllPages(() =>
      supabase
        .from('parceiros')
        .select('*, parceiros_localizacao(*)')
        .order('nome_principal', { ascending: true })
    );

    if (!altRes.error && Array.isArray(altRes.data)) {
      baseParceiros = altRes.data.map((p) => ({
        ...p,
        localizacoes: p.localizacoes || p.parceiros_localizacao || []
      }));
    }
  }

  // 3. Fallback manual paginado em memória seguro por ID do parceiro
  if (!baseParceiros) {
    const [parcRes, locRes] = await Promise.all([
      fetchAllPages(() =>
        supabase.from('parceiros').select('*').order('nome_principal', { ascending: true })
      ),
      fetchAllPages(() =>
        supabase.from('parceiros_localizacao').select('*').order('id_parceiros_localizacao', { ascending: true })
      )
    ]);

    if (parcRes.error) {
      throw new Error(parcRes.error.message || 'Erro ao carregar parceiros no Supabase.');
    }

    const parceirosList = parcRes.data || [];
    const locsGrouped = {};
    (locRes.data || []).forEach((l) => {
      const pId = l.parceiros_id ?? l.id_parceiros ?? l.parceiro_id;
      if (pId !== undefined && pId !== null) {
        const key = String(pId);
        if (!locsGrouped[key]) locsGrouped[key] = [];
        locsGrouped[key].push(l);
      }
    });

    baseParceiros = parceirosList.map((p) => {
      const pId = p.id_parceiros ?? p.id;
      return {
        ...p,
        localizacoes: p.localizacoes || locsGrouped[String(pId)] || []
      };
    });
  }

  const catalog = sharedCatalog || (await fetchSharedCatalog());
  return attachEquipmentsToParceiros(baseParceiros, catalog);
};
