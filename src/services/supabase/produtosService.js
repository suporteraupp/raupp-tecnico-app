import { supabase, ensureAuthSession } from './client';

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
  cor: (p.categoria || '').toLowerCase().includes('insumo') || (p.categoria || '').toLowerCase().includes('toner') ? '#00a2e8' : '#a855f7'
});

const getCurrentUserId = async () => {
  const session = await ensureAuthSession();
  return session?.user?.id || null;
};

export const getEstoqueVolante = async () => {
  await ensureAuthSession();
  const { data, error } = await supabase
    .from('produtos')
    .select('*')
    .order('nome_produto', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Erro ao carregar produtos no Supabase.');
  }

  return (data || []).map(produtoToPeca);
};

export const getHistoricoMovimentacoes = async () => {
  await ensureAuthSession();
  const { data, error } = await supabase
    .from('maleta_movimentacoes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    if (isMissingTableError(error)) {
      console.warn('Tabela maleta_movimentacoes ainda não criada no Supabase.');
      return [];
    }
    throw new Error(error.message || 'Erro ao carregar histórico da maleta no Supabase.');
  }

  return (data || []).map((row) => ({
    id: row.id,
    data: row.created_at,
    tipo: row.tipo,
    pecaNome: row.peca_nome,
    quantidade: row.quantidade,
    detalhe: row.detalhe
  }));
};

export const registrarHistorico = async (tipo, pecaNome, quantidade, detalhe, produtoId = null) => {
  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('maleta_movimentacoes')
    .insert({
      tecnico_id: userId,
      produto_id: produtoId ? String(produtoId) : null,
      tipo,
      peca_nome: pecaNome,
      quantidade: Math.max(0, parseInt(quantidade, 10) || 0),
      detalhe: detalhe || ''
    })
    .select()
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      console.warn('Tabela maleta_movimentacoes não encontrada no Supabase. Movimentação não registrada no histórico.');
      return null;
    }
    console.warn('Erro ao gravar histórico no Supabase:', error.message);
    return null;
  }

  return {
    id: data.id,
    data: data.created_at,
    tipo: data.tipo,
    pecaNome: data.peca_nome,
    quantidade: data.quantidade,
    detalhe: data.detalhe
  };
};

export const atualizarQuantidadePeca = async (pecaId, delta, motivo = 'Ajuste manual') => {
  await ensureAuthSession();
  const pecas = await getEstoqueVolante();
  const index = pecas.findIndex(p => String(p.id) === String(pecaId) || p.codigo === pecaId);
  if (index === -1) throw new Error('Peça/Produto não encontrado no estoque.');

  const peca = pecas[index];
  const novaQtd = Math.max(0, (peca.quantidade || 0) + delta);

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

  const tipo = delta < 0 ? 'baixa_manual' : 'entrada_manual';
  await registrarHistorico(tipo, peca.nome, Math.abs(delta), motivo, peca.id);

  return { ...peca, quantidade: novaQtd };
};

export const cadastrarNovaPeca = async (dadosPeca) => {
  await ensureAuthSession();
  const sku = dadosPeca.codigo?.trim().toUpperCase() || `PEC-${Math.floor(Math.random() * 8999 + 1000)}`;
  const qtd = Math.max(0, parseInt(dadosPeca.quantidade, 10) || 0);
  const qtdMin = Math.max(1, parseInt(dadosPeca.qtdMinima, 10) || 1);

  const payload = {
    codigo_sku: sku,
    nome_produto: dadosPeca.nome.trim(),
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
  await registrarHistorico('entrada_manual', novaPeca.nome, qtd, 'Cadastro de nova peça no estoque', novaPeca.id);

  return novaPeca;
};

export const darBaixaPecasOS = async (osNumero, clienteNome, pecasUtilizadas) => {
  if (!pecasUtilizadas || pecasUtilizadas.length === 0) return;

  await ensureAuthSession();
  const pecas = await getEstoqueVolante();
  const falhas = [];

  for (const pu of pecasUtilizadas) {
    const idx = pecas.findIndex(item => String(item.id) === String(pu.id) || item.codigo === pu.codigo);
    if (idx !== -1) {
      const qtdUsada = Math.max(1, parseInt(pu.qtdUtilizada, 10) || 1);
      const novaQtd = Math.max(0, pecas[idx].quantidade - qtdUsada);

      const { error } = await supabase
        .from('produtos')
        .update({
          qtd_estoque: novaQtd,
          updated_at: new Date().toISOString()
        })
        .eq('id_produtos', pecas[idx].id);

      if (error) {
        falhas.push(`${pecas[idx].nome}: ${error.message}`);
        continue;
      }

      await registrarHistorico(
        'baixa_os',
        pecas[idx].nome,
        qtdUsada,
        `Consumo na OS #${osNumero || 'S/N'} (${clienteNome || 'Cliente'})`,
        pecas[idx].id
      );
    }
  }

  if (falhas.length > 0) {
    throw new Error(`OS concluída, mas houve falha na baixa de estoque: ${falhas.join('; ')}`);
  }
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
  const userId = await getCurrentUserId();
  const qtd = Math.max(1, parseInt(qtdSolicitada, 10) || 1);

  const { data, error } = await supabase
    .from('maleta_solicitacoes_reposicao')
    .insert({
      tecnico_id: userId,
      produto_id: pecaId ? String(pecaId) : null,
      peca_nome: pecaNome,
      qtd_solicitada: qtd,
      observacao: observacao.trim(),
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

  await registrarHistorico(
    'solicitacao',
    pecaNome,
    qtd,
    `Solicitação de reposição para almoxarifado ${observacao ? `("${observacao.trim()}")` : ''}`,
    pecaId
  );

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
