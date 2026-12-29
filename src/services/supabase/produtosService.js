import { supabase, ensureAuthSession, formatAuthUser } from './client';
import { fetchAllPages } from './shared';

const isMissingTableError = (error) => {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return code === '42P01' || code === 'PGRST205' || msg.includes('does not exist') || msg.includes('could not find the table');
};

const produtoToPeca = (p) => ({
  id: p.id_produtos,
  codigo: p.codigo_sku || String(p.id_produtos).substring(0, 8).toUpperCase(),
  nome: p.nome_produto,
  categoria: p.categoria || 'Peças',
  compatibilidade: p.marca_modelo_compativel || 'Multimarca',
  quantidade: typeof p.qtd_estoque === 'number' ? p.qtd_estoque : parseInt(p.qtd_estoque, 10) || 0,
  qtdMinima: typeof p.qtd_estoque_minimo === 'number' ? p.qtd_estoque_minimo : parseInt(p.qtd_estoque_minimo, 10) || 1,
  unidade: p.unidade_medida || 'unid',
  precoUnitario: Number(p.preco_custo_efetivo ?? p.preco_custo ?? p.preco_venda ?? 0) || 0,
  cor: (p.categoria || '').toLowerCase().includes('insumo') || (p.categoria || '').toLowerCase().includes('toner') ? '#00a2e8' : '#a855f7'
});

const getCurrentUserInfo = async () => {
  const session = await ensureAuthSession();
  const formatted = formatAuthUser(session?.user);
  return {
    id: session?.user?.id || null,
    nome: formatted?.nome || 'Técnico'
  };
};

export const getEstoqueVolante = async () => {
  await ensureAuthSession();
  const { data, error } = await fetchAllPages(() =>
    supabase
      .from('produtos')
      .select('*')
      .order('nome_produto', { ascending: true })
  );

  if (error) {
    throw new Error(error.message || 'Erro ao carregar produtos no Supabase.');
  }

  return (data || []).map(produtoToPeca);
};

export const registrarMovimentacaoKardex = async ({
  produtoId,
  tipoMovimentacao,
  quantidade,
  valorUnitario = 0,
  observacao = '',
  osChamadoId = null
}) => {
  await ensureAuthSession();

  const payload = {
    produto_id: produtoId,
    tipo_movimentacao: tipoMovimentacao,
    quantidade: Math.max(1, parseInt(quantidade, 10) || 1),
    valor_unitario: Number(valorUnitario) || 0,
    observacao: observacao || null,
    os_chamado_id: osChamadoId || null
  };

  const { data, error } = await supabase
    .from('produtos_movimentacao')
    .insert(payload)
    .select()
    .single();

  if (error) {
    throw new Error(error.message || 'Erro ao registrar movimentação no Kardex (produtos_movimentacao).');
  }

  return data;
};

export const getHistoricoMovimentacoes = async () => {
  await ensureAuthSession();

  const [movRes, prodRes] = await Promise.all([
    supabase
      .from('produtos_movimentacao')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    fetchAllPages(() =>
      supabase
        .from('produtos')
        .select('id_produtos, nome_produto, codigo_sku')
        .order('id_produtos', { ascending: true })
    )
  ]);

  if (movRes.error) {
    throw new Error(movRes.error.message || 'Erro ao carregar movimentações do Kardex no Supabase.');
  }

  const produtosMap = {};
  (prodRes.data || []).forEach((p) => {
    if (p.id_produtos) {
      produtosMap[String(p.id_produtos)] = p.nome_produto || p.codigo_sku || 'Produto';
    }
  });

  return (movRes.data || []).map((row) => ({
    id: row.id_movimentacao,
    data: row.created_at,
    tipo: row.tipo_movimentacao || 'Movimentação',
    pecaNome: produtosMap[String(row.produto_id)] || 'Produto',
    quantidade: row.quantidade,
    detalhe: row.observacao || row.tipo_movimentacao || ''
  }));
};

export const atualizarQuantidadePeca = async (pecaId, delta, motivo = 'Ajuste manual via app') => {
  const userInfo = await getCurrentUserInfo();
  const pecas = await getEstoqueVolante();
  const index = pecas.findIndex(p => String(p.id) === String(pecaId) || p.codigo === pecaId);
  if (index === -1) throw new Error('Peça/Produto não encontrado no estoque.');

  const peca = pecas[index];
  const qtdAtual = peca.quantidade || 0;
  const novaQtd = Math.max(0, qtdAtual + delta);
  const qtdMov = Math.abs(novaQtd - qtdAtual);

  if (qtdMov === 0) {
    return peca;
  }

  const { error } = await supabase
    .from('produtos')
    .update({
      qtd_estoque: novaQtd,
      updated_at: new Date().toISOString()
    })
    .eq('id_produtos', peca.id);

  if (error) {
    throw new Error(error.message || 'Erro ao atualizar quantidade da peça no Supabase.');
  }

  const tipoMovimentacao = delta < 0
    ? 'Ajuste de Inventário (-)'
    : 'Devolução ao Estoque (+)';

  await registrarMovimentacaoKardex({
    produtoId: peca.id,
    tipoMovimentacao,
    quantidade: qtdMov,
    valorUnitario: peca.precoUnitario,
    observacao: `[App Técnico - ${userInfo.nome}] ${motivo}`
  });

  return { ...peca, quantidade: novaQtd };
};

export const cadastrarNovaPeca = async (dadosPeca) => {
  const userInfo = await getCurrentUserInfo();
  const nomeLimpo = String(dadosPeca?.nome || '').trim();
  if (!nomeLimpo) {
    throw new Error('Informe o nome/descrição da peça.');
  }
  const sku = dadosPeca.codigo?.trim().toUpperCase() || `PEC-${Date.now().toString(36).slice(-4).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;
  const qtd = Math.max(0, parseInt(dadosPeca.quantidade, 10) || 0);
  const qtdMin = Math.max(1, parseInt(dadosPeca.qtdMinima, 10) || 1);

  const payload = {
    codigo_sku: sku,
    nome_produto: nomeLimpo,
    categoria: dadosPeca.categoria || 'Peças',
    marca_modelo_compativel: dadosPeca.compatibilidade?.trim() || 'Multimarca',
    qtd_estoque: qtd,
    qtd_estoque_minimo: qtdMin,
    unidade_medida: dadosPeca.unidade || 'UN',
    status: 'Ativo'
  };

  const { data, error } = await supabase
    .from('produtos')
    .insert(payload)
    .select()
    .single();

  if (error) {
    throw new Error(error.message || 'Erro ao cadastrar nova peça no Supabase.');
  }

  const novaPeca = produtoToPeca(data);

  if (qtd > 0) {
    await registrarMovimentacaoKardex({
      produtoId: novaPeca.id,
      tipoMovimentacao: 'Entrada (Inicial)',
      quantidade: qtd,
      valorUnitario: novaPeca.precoUnitario,
      observacao: `[App Técnico - ${userInfo.nome}] Saldo inicial cadastrado na criação do produto`
    });
  }

  return novaPeca;
};

export const darBaixaPecasOS = async (osId, osNumero, clienteNome, pecasUtilizadas) => {
  if (!pecasUtilizadas || pecasUtilizadas.length === 0) return;

  const userInfo = await getCurrentUserInfo();
  const pecas = await getEstoqueVolante();
  const falhas = [];

  for (const pu of pecasUtilizadas) {
    const idx = pecas.findIndex(item => String(item.id) === String(pu.id) || (pu.codigo && item.codigo === pu.codigo));
    if (idx === -1) {
      falhas.push(`${pu.nome || pu.codigo || 'Peça'}: não encontrada no estoque`);
      continue;
    }

    const peca = pecas[idx];
    const qtdUsada = Math.max(1, parseInt(pu.qtdUtilizada, 10) || 1);
    const qtdAtual = peca.quantidade || 0;
    const novaQtd = Math.max(0, qtdAtual - qtdUsada);
    const qtdEfetiva = Math.max(0, qtdAtual - novaQtd);

    if (qtdEfetiva === 0) {
      falhas.push(`${peca.nome}: saldo insuficiente (0 em estoque)`);
      continue;
    }

    const { error } = await supabase
      .from('produtos')
      .update({
        qtd_estoque: novaQtd,
        updated_at: new Date().toISOString()
      })
      .eq('id_produtos', peca.id);

    if (error) {
      falhas.push(`${peca.nome}: ${error.message}`);
      continue;
    }

    pecas[idx] = { ...peca, quantidade: novaQtd };

    try {
      await registrarMovimentacaoKardex({
        produtoId: peca.id,
        osChamadoId: osId || null,
        tipoMovimentacao: 'Saída OS Técnico',
        quantidade: qtdEfetiva,
        valorUnitario: peca.precoUnitario,
        observacao: `[App Técnico - ${userInfo.nome}] Consumo na OS #${osNumero || 'S/N'} (${clienteNome || 'Cliente'})`
      });
    } catch (kardexErr) {
      falhas.push(`${peca.nome} (Kardex): ${kardexErr.message}`);
    }
  }

  if (falhas.length > 0) {
    throw new Error(`OS concluída, mas houve falha na baixa/Kardex: ${falhas.join('; ')}`);
  }
};

const isEstornoOuEntradaMov = (tipo = '') => {
  const norm = String(tipo)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return norm.includes('estorno') || norm.includes('devolu') || norm.includes('entrada') || norm.includes('(+)');
};

const isSaidaMov = (tipo = '') => {
  const norm = String(tipo)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return norm.includes('saida') || norm.includes('consumo') || norm.includes('(-)');
};

export const getPecasBaixadasNaOS = async (osId) => {
  if (!osId) return [];
  await ensureAuthSession();

  const { data: movs, error } = await supabase
    .from('produtos_movimentacao')
    .select('id_movimentacao, produto_id, tipo_movimentacao, quantidade, valor_unitario')
    .eq('os_chamado_id', osId);

  if (error) {
    console.warn('Aviso ao consultar peças baixadas da OS:', error.message);
    return [];
  }

  if (!Array.isArray(movs) || movs.length === 0) {
    return [];
  }

  // Calcula saldo líquido baixado por produto (saídas menos estornos anteriores) para impedir estorno duplicado
  const saldoPorProduto = {};
  movs.forEach((m) => {
    if (!m.produto_id) return;
    const key = String(m.produto_id);
    const qtd = Math.max(0, parseInt(m.quantidade, 10) || 0);
    if (qtd === 0) return;

    if (!saldoPorProduto[key]) {
      saldoPorProduto[key] = {
        produtoId: m.produto_id,
        quantidade: 0,
        valorUnitario: Number(m.valor_unitario) || 0
      };
    }

    if (isEstornoOuEntradaMov(m.tipo_movimentacao)) {
      saldoPorProduto[key].quantidade -= qtd;
    } else if (isSaidaMov(m.tipo_movimentacao)) {
      saldoPorProduto[key].quantidade += qtd;
    }
  });

  const pendentes = Object.values(saldoPorProduto).filter((item) => item.quantidade > 0);
  if (pendentes.length === 0) return [];

  const produtoIds = pendentes.map((item) => item.produtoId);
  const { data: prodRows } = await supabase
    .from('produtos')
    .select('id_produtos, nome_produto, codigo_sku, unidade_medida, qtd_estoque, preco_custo_efetivo, preco_custo, preco_venda')
    .in('id_produtos', produtoIds);

  const prodMap = {};
  (prodRows || []).forEach((p) => {
    if (p.id_produtos) prodMap[String(p.id_produtos)] = p;
  });

  return pendentes.map((item) => {
    const prod = prodMap[String(item.produtoId)];
    return {
      produtoId: item.produtoId,
      nome: prod?.nome_produto || 'Peça / Suprimento',
      codigo: prod?.codigo_sku || String(item.produtoId).substring(0, 8).toUpperCase(),
      unidade: prod?.unidade_medida || 'unid',
      quantidade: item.quantidade,
      precoUnitario:
        Number(prod?.preco_custo_efetivo ?? prod?.preco_custo ?? prod?.preco_venda ?? item.valorUnitario ?? 0) || 0
    };
  });
};

export const estornarPecasOS = async (osId, osNumero, clienteNome) => {
  if (!osId) return { estornadas: [], totalUnidades: 0 };

  const userInfo = await getCurrentUserInfo();
  const pecasReversiveis = await getPecasBaixadasNaOS(osId);
  if (pecasReversiveis.length === 0) {
    return { estornadas: [], totalUnidades: 0 };
  }

  const pecasEstoque = await getEstoqueVolante();
  const estornadas = [];
  const falhas = [];

  for (const item of pecasReversiveis) {
    const idx = pecasEstoque.findIndex((p) => String(p.id) === String(item.produtoId));
    if (idx === -1) {
      falhas.push(`${item.nome}: produto não encontrado no estoque`);
      continue;
    }

    const peca = pecasEstoque[idx];
    const qtdEstorno = Math.max(1, parseInt(item.quantidade, 10) || 1);
    const novaQtd = (peca.quantidade || 0) + qtdEstorno;

    const { error } = await supabase
      .from('produtos')
      .update({
        qtd_estoque: novaQtd,
        updated_at: new Date().toISOString()
      })
      .eq('id_produtos', peca.id);

    if (error) {
      falhas.push(`${peca.nome}: ${error.message}`);
      continue;
    }

    pecasEstoque[idx] = { ...peca, quantidade: novaQtd };

    try {
      await registrarMovimentacaoKardex({
        produtoId: peca.id,
        osChamadoId: osId,
        tipoMovimentacao: 'Estorno Reabertura OS (+)',
        quantidade: qtdEstorno,
        valorUnitario: peca.precoUnitario || item.precoUnitario || 0,
        observacao: `[App Técnico - ${userInfo.nome}] Estorno por reabertura da OS #${osNumero || 'S/N'} (${clienteNome || 'Cliente'})`
      });
    } catch (kardexErr) {
      falhas.push(`${peca.nome} (Kardex): ${kardexErr.message}`);
    }

    estornadas.push({
      produtoId: peca.id,
      nome: peca.nome,
      quantidade: qtdEstorno
    });
  }

  if (falhas.length > 0) {
    throw new Error(`OS reaberta, mas houve falha no estorno/Kardex: ${falhas.join('; ')}`);
  }

  const totalUnidades = estornadas.reduce((acc, item) => acc + item.quantidade, 0);
  return { estornadas, totalUnidades };
};

export const getSolicitacoesReposicao = async () => {
  await ensureAuthSession();
  const { data, error } = await supabase
    .from('maleta_solicitacoes_reposicao')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    if (isMissingTableError(error)) {
      console.warn('Tabela maleta_solicitacoes_reposicao ainda não criada no Supabase.');
      return [];
    }
    throw new Error(error.message || 'Erro ao carregar solicitações de reposição no Supabase.');
  }

  return (data || []).map((row) => ({
    id: row.id,
    data: row.created_at,
    pecaId: row.produto_id,
    pecaNome: row.peca_nome,
    qtdSolicitada: row.qtd_solicitada,
    observacao: row.observacao || '',
    status: row.status || 'pendente'
  }));
};

export const criarSolicitacaoReposicao = async (pecaId, pecaNome, qtdSolicitada, observacao = '') => {
  const userInfo = await getCurrentUserInfo();
  if (!userInfo.id) {
    throw new Error('Sessão expirada. Faça login novamente para solicitar reposição.');
  }
  const qtd = Math.max(1, parseInt(qtdSolicitada, 10) || 1);

  const { data, error } = await supabase
    .from('maleta_solicitacoes_reposicao')
    .insert({
      tecnico_id: userInfo.id,
      produto_id: pecaId ? String(pecaId) : null,
      peca_nome: pecaNome,
      qtd_solicitada: qtd,
      observacao: String(observacao || '').trim(),
      status: 'pendente'
    })
    .select()
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      throw new Error('Crie a tabela "maleta_solicitacoes_reposicao" no Supabase para registrar pedidos de reposição.');
    }
    throw new Error(error.message || 'Erro ao salvar solicitação de reposição no Supabase.');
  }

  return {
    id: data.id,
    data: data.created_at,
    pecaId: data.produto_id,
    pecaNome: data.peca_nome,
    qtdSolicitada: data.qtd_solicitada,
    observacao: data.observacao || '',
    status: data.status || 'pendente'
  };
};
