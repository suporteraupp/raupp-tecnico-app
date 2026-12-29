const CACHE_KEY = 'raupp_offline_cache_v1';
const QUEUE_KEY = 'raupp_offline_queue_v1';

export function isNetworkError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('err_network') ||
    msg.includes('fetch') && msg.includes('error')
  );
}

function stripHeavyFieldsForCache(chamados = []) {
  return chamados.map((c) => {
    const laudo = typeof c.laudo_tecnico === 'string' ? c.laudo_tecnico : '';
    const trimmedLaudo =
      laudo.length > 4000 && laudo.includes('data:image/')
        ? laudo.replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/g, '[assinatura-salva]')
        : laudo;
    return {
      ...c,
      laudo_tecnico: trimmedLaudo
    };
  });
}

export function saveOfflineSnapshot({ chamados = [], parceiros = [] }) {
  try {
    const payload = {
      savedAt: new Date().toISOString(),
      chamados,
      parceiros
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    try {
      const compactPayload = {
        savedAt: new Date().toISOString(),
        chamados: stripHeavyFieldsForCache(chamados),
        parceiros
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(compactPayload));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadOfflineSnapshot() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.chamados)) return null;
    return {
      savedAt: parsed.savedAt || null,
      chamados: parsed.chamados || [],
      parceiros: Array.isArray(parsed.parceiros) ? parsed.parceiros : []
    };
  } catch {
    return null;
  }
}

export function clearOfflineSnapshot() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getOfflineQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(queue) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}

export function enqueueOfflineAction(action) {
  const current = getOfflineQueue();
  const osIdStr = String(action.osId);

  let nextQueue = current;
  if (action.type === 'start_os') {
    const alreadyHas = current.some(
      (item) => String(item.osId) === osIdStr && (item.type === 'start_os' || item.type === 'complete_os')
    );
    if (alreadyHas) return current;
  } else if (action.type === 'complete_os') {
    // Se concluiu offline a mesma OS, substitui pendências anteriores dessa OS
    nextQueue = current.filter((item) => String(item.osId) !== osIdStr);
  }

  const entry = {
    ...action,
    id: `${action.type}_${osIdStr}_${Date.now()}`,
    createdAt: new Date().toISOString(),
    lastError: ''
  };

  const updated = [...nextQueue, entry];
  writeOfflineQueue(updated);
  return updated;
}

export function removeOfflineAction(actionId) {
  const updated = getOfflineQueue().filter((item) => item.id !== actionId);
  writeOfflineQueue(updated);
  return updated;
}

export function updateOfflineActionError(actionId, errorMsg) {
  const updated = getOfflineQueue().map((item) =>
    item.id === actionId ? { ...item, lastError: String(errorMsg || '') } : item
  );
  writeOfflineQueue(updated);
  return updated;
}

export function clearOfflineQueue() {
  writeOfflineQueue([]);
  return [];
}

export function applyPendingQueueToChamados(chamados = [], queue = []) {
  if (!queue || queue.length === 0) return chamados;

  const byOsId = new Map();
  queue.forEach((item) => {
    byOsId.set(String(item.osId), item);
  });

  return chamados.map((os) => {
    const pending = byOsId.get(String(os.id_os_chamados));
    if (!pending) return os;

    if (pending.type === 'start_os') {
      return {
        ...os,
        status_chamado: 'em_atendimento',
        _pendingSync: true,
        _pendingType: 'start_os'
      };
    }

    if (pending.type === 'complete_os') {
      return {
        ...os,
        ...(pending.payload || {}),
        status_chamado: 'concluido',
        _pendingSync: true,
        _pendingType: 'complete_os'
      };
    }

    return os;
  });
}
