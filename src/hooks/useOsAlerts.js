import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../services/supabase/client';
import { matchesStatus } from '../domain/chamados/statusRules';
import { normalizeCityKey, getCityString } from '../domain/parceiros/cityExtractor';
import {
  loadAlertPrefs,
  saveAlertPrefs,
  getNotificationSupport,
  requestDeviceNotificationPermission,
  dispatchDeviceAlert
} from '../services/notifications/deviceAlertService';

const POLL_INTERVAL_MS = 45000;
const MAX_RECENT_ALERTS = 20;

function isHighPriority(rawPrio) {
  const norm = String(rawPrio || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return norm === 'urgente' || norm === 'alta';
}

function isUrgentPriority(rawPrio) {
  const norm = String(rawPrio || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return norm === 'urgente';
}

export function useOsAlerts({
  user,
  chamados = [],
  parceiros = [],
  selectedCity = '',
  onNewOsDetected,
  showToast
}) {
  const [prefs, setPrefs] = useState(loadAlertPrefs);
  const [notifSupport, setNotifSupport] = useState(getNotificationSupport);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const knownOsIdsRef = useRef(new Set());
  const seededRef = useRef(false);
  const prefsRef = useRef(prefs);
  const parceirosRef = useRef(parceiros);
  const selectedCityRef = useRef(selectedCity);
  const onNewOsRef = useRef(onNewOsDetected);
  const showToastRef = useRef(showToast);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    parceirosRef.current = parceiros;
  }, [parceiros]);

  useEffect(() => {
    selectedCityRef.current = selectedCity;
  }, [selectedCity]);

  useEffect(() => {
    onNewOsRef.current = onNewOsDetected;
  }, [onNewOsDetected]);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  // Semeia IDs já carregados para não disparar alertas de chamados antigos no primeiro carregamento
  useEffect(() => {
    if (!user) {
      knownOsIdsRef.current.clear();
      seededRef.current = false;
      return;
    }

    if (chamados.length > 0) {
      chamados.forEach((c) => {
        if (c?.id_os_chamados != null) {
          knownOsIdsRef.current.add(String(c.id_os_chamados));
        }
      });
      seededRef.current = true;
    }
  }, [user, chamados]);

  const updatePrefs = useCallback((partial) => {
    setPrefs((prev) => {
      const next = { ...prev, ...partial };
      saveAlertPrefs(next);
      return next;
    });
  }, []);

  const requestPermission = useCallback(async () => {
    const perm = await requestDeviceNotificationPermission();
    const updatedSupport = getNotificationSupport();
    setNotifSupport(updatedSupport);

    if (perm === 'granted') {
      updatePrefs({ enabled: true });
      if (showToastRef.current) {
        showToastRef.current('Notificações ativadas neste dispositivo!', 'success');
      }
      return true;
    }

    if (perm === 'denied' && showToastRef.current) {
      showToastRef.current(
        'Notificações bloqueadas pelo navegador. Libere nas configurações do site para receber alertas.',
        'warning'
      );
    }
    return false;
  }, [updatePrefs]);

  const clearUnread = useCallback(() => {
    setUnreadCount(0);
  }, []);

  const resolvePartnerAndCity = useCallback((row) => {
    const partnerList = parceirosRef.current || [];
    const pid = row?.parceiros_id ?? row?.parceiro_id;
    const locId = row?.parceiros_localizacao_id;

    let partner = null;
    let loc = null;

    if (pid != null) {
      partner = partnerList.find((p) => String(p.id_parceiros ?? p.id) === String(pid)) || null;
      if (partner && locId != null) {
        loc = (partner.localizacoes || []).find(
          (l) => String(l.id_parceiros_localizacao) === String(locId)
        ) || null;
      }
    }

    const clienteNome =
      partner?.nome_principal ||
      row?.solicitante_nome ||
      'Novo Cliente';
    const cidade =
      getCityString(row) ||
      getCityString(loc) ||
      getCityString(partner) ||
      '';

    return { clienteNome, cidade };
  }, []);

  const processCandidateOsRow = useCallback(async (row) => {
    if (!row || row.id_os_chamados == null) return false;
    const idStr = String(row.id_os_chamados);

    if (knownOsIdsRef.current.has(idStr)) return false;
    knownOsIdsRef.current.add(idStr);

    if (!seededRef.current) return false;
    if (!matchesStatus(row.status_chamado, 'aberto')) return false;

    const currentPrefs = prefsRef.current;
    if (!currentPrefs.enabled) return false;

    const { clienteNome, cidade } = resolvePartnerAndCity(row);

    if (currentPrefs.onlyHighPriority && !isHighPriority(row.prioridade)) {
      return false;
    }

    const activeCityKey = normalizeCityKey(selectedCityRef.current);
    if (currentPrefs.onlySelectedCity && activeCityKey) {
      const rowCityKey = normalizeCityKey(cidade);
      if (rowCityKey && rowCityKey !== activeCityKey) {
        return false;
      }
    }

    const numLabel = row.numero_os
      ? `OS #${row.numero_os}`
      : `OS #${idStr.slice(0, 8).toUpperCase()}`;
    const prioLabel = row.prioridade || 'Normal';
    const urgent = isUrgentPriority(prioLabel);
    const title = urgent
      ? `URGENTE · Novo chamado ${numLabel}`
      : `Novo chamado ${numLabel}`;

    const problemaResumo = String(row.descricao_problema || '').trim().slice(0, 95);
    const bodyParts = [
      clienteNome,
      cidade ? `(${cidade})` : '',
      problemaResumo ? `— ${problemaResumo}` : ''
    ].filter(Boolean);
    const body = bodyParts.join(' ');

    await dispatchDeviceAlert({
      title,
      body,
      tag: `raupp-os-${idStr}`,
      urgent,
      sound: currentPrefs.sound,
      vibrate: currentPrefs.vibrate
    });

    const alertRecord = {
      id: `${idStr}_${Date.now()}`,
      osId: idStr,
      numLabel,
      clienteNome,
      cidade,
      prioridade: prioLabel,
      problema: problemaResumo,
      receivedAt: new Date().toISOString()
    };

    setRecentAlerts((prev) => [alertRecord, ...prev].slice(0, MAX_RECENT_ALERTS));
    setUnreadCount((prev) => prev + 1);

    if (showToastRef.current) {
      showToastRef.current(`${title}: ${clienteNome}${cidade ? ` (${cidade})` : ''}`, urgent ? 'warning' : 'info');
    }

    return true;
  }, [resolvePartnerAndCity]);

  const checkForNewChamados = useCallback(async () => {
    if (!user || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return;
    }
    try {
      const { data, error } = await supabase
        .from('os_chamados')
        .select(
          'id_os_chamados, numero_os, status_chamado, prioridade, parceiros_id, parceiros_localizacao_id, solicitante_nome, descricao_problema, tecnico_designado_id, data_abertura'
        )
        .order('id_os_chamados', { ascending: false })
        .limit(25);

      if (error || !Array.isArray(data)) return;

      if (!seededRef.current) {
        data.forEach((row) => {
          if (row?.id_os_chamados != null) {
            knownOsIdsRef.current.add(String(row.id_os_chamados));
          }
        });
        seededRef.current = true;
        return;
      }

      let foundNew = false;
      for (const row of data) {
        const triggered = await processCandidateOsRow(row);
        if (triggered) foundNew = true;
      }

      if (foundNew && onNewOsRef.current) {
        onNewOsRef.current();
      }
    } catch {
      // Silencia erros intermitentes de rede no polling em segundo plano
    }
  }, [user, processCandidateOsRow]);

  useEffect(() => {
    if (!user) return undefined;

    // 1. Canal Realtime no Supabase (disparo imediato quando habilitado na tabela)
    const channel = supabase
      .channel(`raupp-os-alerts-${user.id || 'tech'}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'os_chamados' },
        async (payload) => {
          const triggered = await processCandidateOsRow(payload.new);
          if (triggered && onNewOsRef.current) {
            onNewOsRef.current();
          }
        }
      )
      .subscribe();

    // 2. Polling leve de garantia + verificação ao voltar para o app
    const intervalId = window.setInterval(() => {
      checkForNewChamados();
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setNotifSupport(getNotificationSupport());
        checkForNewChamados();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      supabase.removeChannel(channel);
    };
  }, [user, processCandidateOsRow, checkForNewChamados]);

  const sendTestAlert = useCallback(async () => {
    const currentPrefs = prefsRef.current;
    let currentPerm = getNotificationSupport().permission;

    if (currentPerm === 'default') {
      currentPerm = await requestDeviceNotificationPermission();
      setNotifSupport(getNotificationSupport());
    }

    const res = await dispatchDeviceAlert({
      title: 'Teste de Alerta · Raupp OS',
      body: 'Os alertas de novos chamados estão funcionando neste dispositivo!',
      tag: `raupp-os-test-${Date.now()}`,
      urgent: false,
      sound: currentPrefs.sound,
      vibrate: currentPrefs.vibrate
    });

    if (showToastRef.current) {
      if (res.deliveredNative) {
        showToastRef.current('Alerta de teste enviado para o dispositivo!', 'success');
      } else if (currentPerm === 'denied') {
        showToastRef.current(
          'Som/vibração testados! Para receber banner fora da tela, libere as notificações no navegador.',
          'warning'
        );
      } else {
        showToastRef.current('Alerta de teste disparado no app!', 'info');
      }
    }

    return res;
  }, []);

  return {
    prefs,
    notifSupport,
    recentAlerts,
    unreadCount,
    updatePrefs,
    requestPermission,
    clearUnread,
    sendTestAlert
  };
}
