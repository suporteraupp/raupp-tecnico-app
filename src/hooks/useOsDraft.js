import { useEffect } from 'react';
import { getChecklistStats } from '../domain/chamados/checklistTemplate';

const DRAFT_PREFIX = 'raupp_os_draft_';
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

function getDraftKey(osId) {
  if (osId === undefined || osId === null || osId === '') return null;
  return `${DRAFT_PREFIX}${osId}`;
}

export function hasMeaningfulOsDraft(data) {
  if (!data || typeof data !== 'object') return false;
  if (String(data.laudo || '').trim().length > 0) return true;
  if (String(data.contadorPb ?? '').trim().length > 0) return true;
  if (String(data.contadorCor ?? '').trim().length > 0) return true;
  if (Array.isArray(data.pecasUtilizadas) && data.pecasUtilizadas.length > 0) return true;
  if (String(data.checklistData?.observacoes || '').trim().length > 0) return true;
  if (Array.isArray(data.checklistData?.checklist)) {
    const stats = getChecklistStats(data.checklistData.checklist);
    if (stats.ok > 0 || stats.atencao > 0 || stats.na > 0) return true;
  }
  return false;
}

export function loadOsDraft(osId) {
  const key = getDraftKey(osId);
  if (!key || typeof window === 'undefined' || !window.localStorage) return null;

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    if (parsed.updatedAt && Date.now() - Number(parsed.updatedAt) > DRAFT_TTL_MS) {
      window.localStorage.removeItem(key);
      return null;
    }

    if (!hasMeaningfulOsDraft(parsed)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function saveOsDraft(osId, data) {
  const key = getDraftKey(osId);
  if (!key || typeof window === 'undefined' || !window.localStorage) return;

  try {
    if (!hasMeaningfulOsDraft(data)) {
      window.localStorage.removeItem(key);
      return;
    }
    const payload = {
      laudo: data.laudo || '',
      contadorPb: data.contadorPb ?? '',
      contadorCor: data.contadorCor ?? '',
      checklistData: data.checklistData || null,
      pecasUtilizadas: Array.isArray(data.pecasUtilizadas) ? data.pecasUtilizadas : [],
      updatedAt: Date.now()
    };
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignora erros de quota/navegação privada
  }
}

export function clearOsDraft(osId) {
  const key = getDraftKey(osId);
  if (!key || typeof window === 'undefined' || !window.localStorage) return;

  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignora erros de armazenamento local
  }
}

export function useOsDraftAutoSave(osId, draftData, delayMs = 400) {
  const { laudo, contadorPb, contadorCor, checklistData, pecasUtilizadas } = draftData;

  useEffect(() => {
    if (!osId) return undefined;
    const timer = window.setTimeout(() => {
      saveOsDraft(osId, {
        laudo,
        contadorPb,
        contadorCor,
        checklistData,
        pecasUtilizadas
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [osId, laudo, contadorPb, contadorCor, checklistData, pecasUtilizadas, delayMs]);
}
