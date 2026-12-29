import { extractPrinterInfo } from '../equipamentos/brandDetector';
import { getChecklistStats } from '../chamados/checklistTemplate';

export const DEFAULT_OS_STATUS_TEMPLATE =
  '*RAUPP TECNOLOGIA*\n' +
  '🖨️ *CHAMADO Nº {{numero_os}}*\n\n' +
  'Olá{{contato_prefixo}}! Segue a atualização do seu atendimento:\n' +
  '🏢 *Cliente:* {{cliente}}\n' +
  '📌 *Status:* {{status}}\n' +
  '🖨️ *Equipamento:* {{equipamento}}\n' +
  '{{detalhes_extras}}\n\n' +
  'Qualquer dúvida, estamos à disposição!';

export const sanitizePhoneDigits = (raw) => String(raw || '').replace(/\D/g, '');

export const normalizeWhatsappNumber = (raw) => {
  const digits = sanitizePhoneDigits(raw);
  if (digits.length < 8) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  return `55${digits}`;
};

export const formatDisplayPhone = (raw) => {
  const digits = sanitizePhoneDigits(raw);
  if (!digits) return '';
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return String(raw).trim();
};

export const resolveOsWhatsappTarget = (os, phoneOverride = '') => {
  const parceiro = os?.parceiro || {};
  const loc = os?.parceiro_localizacao || {};

  const detectedPhone =
    os?.solicitante_telefone ||
    loc.contato1_fone ||
    parceiro.contato1_fone ||
    loc.contato2_fone ||
    parceiro.contato2_fone ||
    '';

  const rawPhone = String(phoneOverride || '').trim() || String(detectedPhone || '').trim();
  const cleanDigits = sanitizePhoneDigits(rawPhone);
  const waNumber = normalizeWhatsappNumber(rawPhone);
  const hasValidPhone = cleanDigits.length >= 8;

  const contatoNome =
    String(os?.solicitante_nome || '').trim() ||
    String(loc.contato1_nome || '').trim() ||
    String(parceiro.contato1_nome || '').trim() ||
    '';

  return {
    rawPhone,
    formattedPhone: formatDisplayPhone(rawPhone),
    cleanDigits,
    waNumber,
    hasValidPhone,
    contatoNome
  };
};

export const buildOsCompletionDetails = ({
  laudoPrincipal = '',
  pecasUtilizadas = [],
  contadorPb,
  contadorCor,
  checklistData = null,
  trocaEquipamento = null,
  hasSignature = true,
  tecnicoNome = ''
}) => {
  const blocks = [];

  const cleanLaudo = String(laudoPrincipal || '').trim();
  if (cleanLaudo) {
    blocks.push(`📝 *Resumo do Laudo:*\n${cleanLaudo}`);
  }

  if (trocaEquipamento?.equipamentoNovoNome) {
    const tipoLabel = trocaEquipamento.tipoTroca === 'provisoria' ? 'Provisória / Backup' : 'Definitiva';
    const linhasTroca = [];
    const destino = trocaEquipamento.destinoAntigo || 'Em Manutenção';
    const contRet =
      trocaEquipamento.contadorRetirada !== undefined &&
      trocaEquipamento.contadorRetirada !== null &&
      trocaEquipamento.contadorRetirada !== ''
        ? ` (Cont.: ${Number(trocaEquipamento.contadorRetirada).toLocaleString('pt-BR')})`
        : '';
    const contInst =
      trocaEquipamento.contadorInstalacao !== undefined &&
      trocaEquipamento.contadorInstalacao !== null &&
      trocaEquipamento.contadorInstalacao !== ''
        ? ` (Cont. inicial: ${Number(trocaEquipamento.contadorInstalacao).toLocaleString('pt-BR')})`
        : '';

    linhasTroca.push(`• Equipamento retirado → *${destino}*${contRet}`);
    linhasTroca.push(`• Substituto instalado: *${trocaEquipamento.equipamentoNovoNome}*${contInst}`);
    if (trocaEquipamento.setor) linhasTroca.push(`• Setor: ${trocaEquipamento.setor}`);
    if (trocaEquipamento.enderecoIp) linhasTroca.push(`• IP: ${trocaEquipamento.enderecoIp}`);
    blocks.push(`🔄 *Troca de Equipamento (${tipoLabel}):*\n${linhasTroca.join('\n')}`);
  }

  if (Array.isArray(pecasUtilizadas) && pecasUtilizadas.length > 0) {
    const linhasPecas = pecasUtilizadas
      .map((p) => {
        const cod = p.codigo ? ` [${p.codigo}]` : '';
        return `• ${p.qtdUtilizada || 1}x ${p.nome}${cod}`;
      })
      .join('\n');
    blocks.push(`🔧 *Peças / Suprimentos Trocados:*\n${linhasPecas}`);
  } else {
    blocks.push('🔧 *Peças Trocadas:* Nenhuma peça substituída');
  }

  const contadores = [];
  if (contadorPb !== undefined && contadorPb !== null && contadorPb !== '') {
    contadores.push(`P&B: ${Number(contadorPb).toLocaleString('pt-BR')}`);
  }
  if (contadorCor !== undefined && contadorCor !== null && contadorCor !== '') {
    contadores.push(`Color: ${Number(contadorCor).toLocaleString('pt-BR')}`);
  }
  if (contadores.length > 0) {
    blocks.push(`🔢 *Contadores:* ${contadores.join(' | ')}`);
  }

  if (checklistData?.checklist) {
    const stats = getChecklistStats(checklistData.checklist);
    if (stats.total > 0) {
      const detalhes = [`${stats.ok} OK`];
      if (stats.atencao > 0) detalhes.push(`${stats.atencao} Atenção`);
      if (stats.na > 0) detalhes.push(`${stats.na} N/A`);
      blocks.push(`📋 *Checklist Técnico (${stats.total} itens):* ${detalhes.join(' • ')}`);
    }
  }

  if (hasSignature) {
    blocks.push('✍️ *Assinatura Digital:* Confirmada e coletada no atendimento');
  }

  const cleanTech = String(tecnicoNome || '').trim();
  if (cleanTech) {
    blocks.push(`👨‍🔧 *Técnico:* ${cleanTech}`);
  }

  return blocks.join('\n');
};

export const renderOsStatusMessage = ({
  templateContent,
  os,
  laudoPrincipal = '',
  pecasUtilizadas = [],
  contadorPb,
  contadorCor,
  checklistData = null,
  trocaEquipamento = null,
  hasSignature = true,
  tecnicoNome = ''
}) => {
  const template = String(templateContent || '').trim() || DEFAULT_OS_STATUS_TEMPLATE;
  const parceiro = os?.parceiro || {};
  const equip = os?.equipamento || {};
  const { fullPrinterName, numSerie } = extractPrinterInfo(equip, os || {});
  const { contatoNome } = resolveOsWhatsappTarget(os);

  const numeroOs = os?.numero_os
    ? String(os.numero_os)
    : String(os?.id_os_chamados || '').slice(0, 8).toUpperCase();

  const contatoPrefixo = contatoNome ? `, *${contatoNome}*` : '';
  const cliente = parceiro.nome_principal || os?.solicitante_nome || 'Cliente';
  const equipamentoTexto = numSerie
    ? `${fullPrinterName} (Série: ${numSerie})`
    : fullPrinterName || 'Equipamento não informado';

  const detalhesExtras = buildOsCompletionDetails({
    laudoPrincipal,
    pecasUtilizadas,
    contadorPb,
    contadorCor,
    checklistData,
    trocaEquipamento,
    hasSignature,
    tecnicoNome
  });

  const replacements = {
    numero_os: numeroOs,
    contato_prefixo: contatoPrefixo,
    cliente,
    status: 'Concluído',
    equipamento: equipamentoTexto,
    detalhes_extras: detalhesExtras
  };

  let rendered = template;
  Object.entries(replacements).forEach(([key, val]) => {
    rendered = rendered.replaceAll(`{{${key}}}`, val);
  });

  return rendered.replace(/\n{3,}/g, '\n\n').trim();
};

export const buildWhatsappWebUrl = (waNumber, message) => {
  const cleanWa = normalizeWhatsappNumber(waNumber);
  if (!cleanWa) return '';
  return `https://wa.me/${cleanWa}?text=${encodeURIComponent(message || '')}`;
};

export const buildRemessaDeliveryMessage = ({
  remessa,
  item,
  contadorFinalAntigo,
  contadorInicialNovo,
  destinoAntigo = 'Em Manutenção',
  enderecoIp = '',
  setor = '',
  recebedorNome = '',
  observacoes = '',
  tecnicoNome = ''
}) => {
  const cliente = remessa?.parceiro?.nome_principal || 'Cliente';
  const codigo = remessa?.codigo || `REM #${remessa?.id_remessa || ''}`;
  const isSwap = Boolean(item?.equipamento_antigo_id);
  const novoNome = item?.equipamentoNovo?.fullLabel || `Equipamento #${item?.equipamento_novo_id || ''}`;
  const antigoNome = item?.equipamentoAntigo?.fullLabel || (item?.equipamento_antigo_id ? `Equipamento #${item.equipamento_antigo_id}` : '');

  const lines = [
    '*RAUPP SOLUÇÕES EM IMPRESSÃO*',
    isSwap ? `🔄 *COMPROVANTE DE TROCA DE EQUIPAMENTO* (${codigo})` : `📦 *COMPROVANTE DE INSTALAÇÃO* (${codigo})`,
    '',
    `🏢 *Cliente:* ${cliente}`
  ];

  if (remessa?.localizacao?.nome_site) {
    lines.push(`📍 *Unidade:* ${remessa.localizacao.nome_site}`);
  }

  if (isSwap && antigoNome) {
    const contRet =
      contadorFinalAntigo !== undefined && contadorFinalAntigo !== null && contadorFinalAntigo !== ''
        ? ` (Contador final: ${Number(contadorFinalAntigo).toLocaleString('pt-BR')})`
        : '';
    lines.push(`⬆️ *Equipamento Retirado:* ${antigoNome}${contRet}`);
    lines.push(`📌 *Destino:* ${destinoAntigo}`);
  }

  const contInst =
    contadorInicialNovo !== undefined && contadorInicialNovo !== null && contadorInicialNovo !== ''
      ? ` (Contador inicial: ${Number(contadorInicialNovo).toLocaleString('pt-BR')})`
      : '';
  lines.push(`⬇️ *Equipamento Instalado:* ${novoNome}${contInst}`);

  if (setor) lines.push(`🏷️ *Setor:* ${setor}`);
  if (enderecoIp) lines.push(`🌐 *IP de Rede:* ${enderecoIp}`);
  if (recebedorNome) lines.push(`✍️ *Recebido / Conferido por:* ${recebedorNome}`);
  if (observacoes) lines.push(`📝 *Observações:* ${observacoes}`);
  if (tecnicoNome) lines.push(`👨‍🔧 *Técnico:* ${tecnicoNome}`);

  lines.push('', 'Qualquer dúvida, estamos à disposição!');
  return lines.join('\n');
};
