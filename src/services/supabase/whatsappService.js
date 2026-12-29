import { supabase, ensureAuthSession } from './client';
import {
  DEFAULT_OS_STATUS_TEMPLATE,
  resolveOsWhatsappTarget,
  renderOsStatusMessage,
  buildRemessaDeliveryMessage,
  buildWhatsappWebUrl
} from '../../domain/whatsapp/osSummaryBuilder';

export const apiFetchWhatsappTemplate = async (codigo = 'os_status') => {
  try {
    await ensureAuthSession();
    const { data, error } = await supabase
      .from('whatsapp_templates')
      .select('id, codigo, nome, conteudo, ativo')
      .eq('codigo', codigo)
      .eq('ativo', true)
      .maybeSingle();

    if (error) {
      console.warn('Aviso ao buscar template de WhatsApp:', error.message);
      return null;
    }

    return data || null;
  } catch (err) {
    console.warn('Falha ao consultar whatsapp_templates:', err);
    return null;
  }
};

export const apiRegistrarWhatsappLog = async ({
  chamadoId = null,
  parceiroId = null,
  telefone,
  tipoEvento = 'os_status',
  mensagem,
  status = 'enviado',
  erroDetalhe = null,
  externalId = null,
  usuarioId = null
}) => {
  try {
    const session = await ensureAuthSession();
    const resolvedUserId = usuarioId || session?.user?.id || null;

    const { data, error } = await supabase
      .from('whatsapp_logs')
      .insert({
        chamado_id: chamadoId,
        parceiro_id: parceiroId,
        telefone: String(telefone || '').trim(),
        tipo_evento: tipoEvento,
        mensagem: String(mensagem || ''),
        status,
        erro_detalhe: erroDetalhe,
        external_id: externalId,
        usuario_id: resolvedUserId
      })
      .select('id')
      .maybeSingle();

    if (error) {
      console.warn('Aviso ao registrar whatsapp_logs:', error.message);
      return { saved: false, error: error.message };
    }

    return { saved: true, id: data?.id || null };
  } catch (err) {
    console.warn('Erro ao gravar whatsapp_logs:', err);
    return { saved: false, error: err.message };
  }
};

export const apiDispararComprovanteOsWhatsapp = async ({
  os,
  laudoPrincipal,
  pecasUtilizadas = [],
  contadorPb,
  contadorCor,
  checklistData = null,
  trocaEquipamento = null,
  hasSignature = true,
  tecnicoNome = '',
  usuarioId = null,
  telefoneOverride = '',
  cachedTemplateContent = null
}) => {
  const target = resolveOsWhatsappTarget(os, telefoneOverride);

  if (!target.hasValidPhone) {
    return {
      ok: false,
      reason: 'missing_phone',
      error: 'Telefone de WhatsApp do cliente não informado ou inválido.'
    };
  }

  let templateContent = cachedTemplateContent;
  if (!templateContent) {
    const tpl = await apiFetchWhatsappTemplate('os_status');
    templateContent = tpl?.conteudo || DEFAULT_OS_STATUS_TEMPLATE;
  }

  const mensagem = renderOsStatusMessage({
    templateContent,
    os,
    laudoPrincipal,
    pecasUtilizadas,
    contadorPb,
    contadorCor,
    checklistData,
    trocaEquipamento,
    hasSignature,
    tecnicoNome
  });

  const waUrl = buildWhatsappWebUrl(target.waNumber, mensagem);
  const chamadoId = os?.id_os_chamados || null;
  const parceiroId = os?.parceiros_id ?? os?.parceiro_id ?? os?.parceiro?.id_parceiros ?? null;

  // Se uma Edge Function de disparo automático estiver configurada no ambiente, tenta envio automático pelo número oficial da Raupp
  const edgeFnName = String(import.meta.env.VITE_WHATSAPP_EDGE_FUNCTION || '').trim();
  if (edgeFnName) {
    try {
      const { data: fnData, error: fnError } = await supabase.functions.invoke(edgeFnName, {
        body: {
          chamado_id: chamadoId,
          parceiro_id: parceiroId,
          telefone: target.waNumber,
          tipo_evento: 'os_status',
          mensagem
        }
      });

      if (!fnError && fnData && fnData.error == null) {
        const externalId = fnData.external_id || fnData.messageId || fnData.id || null;
        await apiRegistrarWhatsappLog({
          chamadoId,
          parceiroId,
          telefone: target.waNumber,
          tipoEvento: 'os_status',
          mensagem,
          status: 'enviado',
          externalId,
          usuarioId
        });

        return {
          ok: true,
          mode: 'automatico',
          mensagem,
          waUrl,
          telefone: target.formattedPhone || target.rawPhone,
          waNumber: target.waNumber,
          contatoNome: target.contatoNome,
          logSaved: true
        };
      }
    } catch (edgeErr) {
      console.warn('Disparo automático via Edge Function indisponível; usando link WhatsApp:', edgeErr);
    }
  }

  // Modo padrão integrado ao App do Técnico: registra o log oficial em whatsapp_logs e disponibiliza o disparo direto
  const logRes = await apiRegistrarWhatsappLog({
    chamadoId,
    parceiroId,
    telefone: target.waNumber,
    tipoEvento: 'os_status',
    mensagem,
    status: 'enviado',
    externalId: 'app_tecnico_wa',
    usuarioId
  });

  return {
    ok: true,
    mode: 'wa_link',
    mensagem,
    waUrl,
    telefone: target.formattedPhone || target.rawPhone,
    waNumber: target.waNumber,
    contatoNome: target.contatoNome,
    logSaved: logRes.saved
  };
};

export const apiDispararComprovanteRemessaWhatsapp = async ({
  remessa,
  item,
  contadorFinalAntigo,
  contadorInicialNovo,
  destinoAntigo = 'Em Manutenção',
  enderecoIp = '',
  setor = '',
  recebedorNome = '',
  observacoes = '',
  tecnicoNome = '',
  usuarioId = null,
  telefoneOverride = ''
}) => {
  const fakeOsTarget = {
    parceiro: remessa?.parceiro || {},
    parceiro_localizacao: remessa?.localizacao || {}
  };
  const target = resolveOsWhatsappTarget(fakeOsTarget, telefoneOverride);

  if (!target.hasValidPhone) {
    return {
      ok: false,
      reason: 'missing_phone',
      error: 'Telefone de WhatsApp do cliente não informado ou inválido.'
    };
  }

  const mensagem = buildRemessaDeliveryMessage({
    remessa,
    item,
    contadorFinalAntigo,
    contadorInicialNovo,
    destinoAntigo,
    enderecoIp,
    setor,
    recebedorNome,
    observacoes,
    tecnicoNome
  });

  const waUrl = buildWhatsappWebUrl(target.waNumber, mensagem);
  const parceiroId = remessa?.parceiro_id ?? remessa?.parceiro?.id_parceiros ?? null;

  const logRes = await apiRegistrarWhatsappLog({
    chamadoId: null,
    parceiroId,
    telefone: target.waNumber,
    tipoEvento: 'remessa_entrega',
    mensagem,
    status: 'enviado',
    externalId: 'app_tecnico_remessa_wa',
    usuarioId
  });

  return {
    ok: true,
    tipo: 'remessa',
    mode: 'wa_link',
    mensagem,
    waUrl,
    telefone: target.formattedPhone || target.rawPhone,
    waNumber: target.waNumber,
    contatoNome: recebedorNome || target.contatoNome,
    numeroOs: remessa?.codigo || `REM #${remessa?.id_remessa || ''}`,
    clienteNome: remessa?.parceiro?.nome_principal || 'Cliente',
    logSaved: logRes.saved
  };
};
