const SAFE_RASTER_DATA_URI = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i;

export const isSafeImageSrc = (src) => {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  return SAFE_RASTER_DATA_URI.test(trimmed) || trimmed.startsWith('https://');
};

export const stripSignatureFromLaudo = (rawLaudo = '') => {
  const text = String(rawLaudo || '');
  if (text.includes('---ASSINATURA---')) {
    return text.split('---ASSINATURA---')[0].trim();
  }
  if (text.includes('[Assinatura Digital]:')) {
    return text.split('[Assinatura Digital]:')[0].trim();
  }
  return text.trim();
};

/**
 * Separa o texto bruto de `laudo_tecnico` em seções estruturadas
 * (laudo limpo, peças utilizadas, contadores, checklist em texto e assinatura),
 * evitando duplicação visual na tela de OS Fechadas.
 */
export function parseClosedOsLaudo(rawLaudo = '', medidorAtendimento = null) {
  let text = String(rawLaudo || '');
  let signatureRaw = null;

  if (text.includes('---ASSINATURA---')) {
    const parts = text.split('---ASSINATURA---');
    text = parts[0].trim();
    signatureRaw = parts[1] ? parts[1].trim() : null;
  } else if (text.includes('[Assinatura Digital]:')) {
    const parts = text.split('[Assinatura Digital]:');
    text = parts[0].trim();
    signatureRaw = parts[1] ? parts[1].trim() : null;
  }

  const assinaturaSrc = isSafeImageSrc(signatureRaw) ? signatureRaw.trim() : null;

  // Extrai seções padronizadas geradas no fechamento da OS
  const sectionRegex = /---\s*(PEÇAS UTILIZADAS(?:\s*\([^)]*\))?|CONTADORES|CHECKLIST TÉCNICO)\s*---/g;
  const matches = [];
  let match;
  while ((match = sectionRegex.exec(text)) !== null) {
    matches.push({
      type: match[1].toUpperCase(),
      index: match.index,
      endIndex: match.index + match[0].length
    });
  }

  let laudoPrincipal = text;
  let pecas = [];
  let contadores = '';
  let checklistTexto = '';

  if (matches.length > 0) {
    laudoPrincipal = text.slice(0, matches[0].index).trim();

    matches.forEach((sec, idx) => {
      const nextStart = idx + 1 < matches.length ? matches[idx + 1].index : text.length;
      const body = text.slice(sec.endIndex, nextStart).trim();

      if (sec.type.startsWith('PEÇAS UTILIZADAS')) {
        pecas = body
          .split('\n')
          .map((line) => line.replace(/^[-•*]\s*/, '').trim())
          .filter(Boolean);
      } else if (sec.type === 'CONTADORES') {
        contadores = body.replace(/\s*\n\s*/g, ' | ').trim();
      } else if (sec.type === 'CHECKLIST TÉCNICO') {
        checklistTexto = body;
      }
    });
  }

  if (!contadores && medidorAtendimento !== null && medidorAtendimento !== undefined && medidorAtendimento !== '') {
    contadores = `Medidor: ${medidorAtendimento}`;
  }

  return {
    laudoPrincipal,
    pecas,
    contadores,
    checklistTexto,
    assinaturaSrc
  };
}
