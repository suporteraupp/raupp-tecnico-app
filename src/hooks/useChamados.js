import { useState, useCallback, useEffect, useRef } from 'react';
import { apiFetchChamados, apiAtualizarStatusChamado } from '../services/supabase/chamadosService';
import { apiFetchParceiros } from '../services/supabase/parceirosService';
import { darBaixaPecasOS, estornarPecasOS } from '../services/supabase/produtosService';
import { apiDispararComprovanteOsWhatsapp } from '../services/supabase/whatsappService';
import { apiRegistrarTrocaEquipamento } from '../services/supabase/equipamentosService';
import { apiConcluirRemessaVinculadaPorOs } from '../services/supabase/remessasService';
import { fetchSharedCatalog } from '../services/supabase/shared';
import { matchesStatus } from '../domain/chamados/statusRules';
import {
  buildAvailableCities,
  getCityString,
  extractPartnerCities,
  normalizeCityKey
} from '../domain/parceiros/cityExtractor';
import {
  isNetworkError,
  saveOfflineSnapshot,
  loadOfflineSnapshot,
  getOfflineQueue,
  enqueueOfflineAction,
  removeOfflineAction,
  updateOfflineActionError,
  applyPendingQueueToChamados
} from '../services/offline/offlineStore';

async function executeCompleteOsServer({
  osId,
  payload,
  pecasUtilizadas = [],
  osMeta = {},
  whatsappOptions = null,
  trocaOptions = null
}) {
  // 1. Conclui a OS no Supabase primeiro para evitar baixas ou movimentações em caso de erro
  await apiAtualizarStatusChamado(osId, payload);

  // 2. Só após confirmar a conclusão da OS, realiza a baixa das peças utilizadas
  let baixaWarning = '';
  if (pecasUtilizadas && pecasUtilizadas.length > 0) {
    try {
      await darBaixaPecasOS(osId, osMeta.numero_os, osMeta.clienteNome, pecasUtilizadas);
    } catch (baixaErr) {
      baixaWarning = baixaErr.message || 'Falha ao dar baixa automática em uma ou mais peças.';
    }
  }

  // 3. Se houve troca de equipamento, registra movimentação oficial sem alterar contrato financeiro
  let trocaWarning = '';
  let trocaRegistrada = false;
  if (trocaOptions?.enabled && trocaOptions?.equipamentoNovo && osMeta.os) {
    try {
      await apiRegistrarTrocaEquipamento({
        os: osMeta.os,
        equipamentoNovo: trocaOptions.equipamentoNovo,
        destinoAntigo: trocaOptions.destinoAntigo,
        tipoTroca: trocaOptions.tipoTroca,
        contadorRetirada: trocaOptions.contadorRetirada,
        contadorInstalacao: trocaOptions.contadorInstalacao,
        enderecoIp: trocaOptions.enderecoIp,
        setor: trocaOptions.setor,
        tecnicoNome: osMeta.tecnicoNome || '',
        usuarioId: osMeta.usuarioId || null
      });
      trocaRegistrada = true;

      if (trocaOptions.remessaId && trocaOptions.remessaItemId) {
        try {
          const remRes = await apiConcluirRemessaVinculadaPorOs({
            remessaId: trocaOptions.remessaId,
            remessaItemId: trocaOptions.remessaItemId,
            destinoAntigo: trocaOptions.destinoAntigo,
            enderecoIp: trocaOptions.enderecoIp,
            contadorFinalAntigo: trocaOptions.contadorRetirada,
            contadorInicialNovo: trocaOptions.contadorInstalacao,
            hasAntigo: Boolean(osMeta.os?.equipamentos_id || osMeta.os?.equipamento?.id_equipamentos),
            numeroOs: osMeta.numero_os || ''
          });
          if (!remRes.ok && remRes.error) {
            trocaWarning = `Troca registrada, mas aviso ao concluir remessa: ${remRes.error}`;
          }
        } catch (remErr) {
          trocaWarning = `Troca registrada, mas aviso ao concluir remessa: ${remErr.message || 'erro desconhecido'}`;
        }
      }
    } catch (trocaErr) {
      trocaWarning = trocaErr.message || 'OS concluída, mas houve falha ao registrar a movimentação dos equipamentos.';
    }
  }

  // 4. Dispara comprovante no WhatsApp usando template oficial os_status e registra em whatsapp_logs
  let whatsappReceipt = null;
  let whatsappWarning = '';
  if (whatsappOptions?.enabled && osMeta.os) {
    try {
      const waRes = await apiDispararComprovanteOsWhatsapp({
        os: osMeta.os,
        laudoPrincipal: whatsappOptions.laudoPrincipal,
        pecasUtilizadas,
        contadorPb: whatsappOptions.contadorPb,
        contadorCor: whatsappOptions.contadorCor,
        checklistData: whatsappOptions.checklistData,
        trocaEquipamento: whatsappOptions.trocaEquipamento || trocaOptions || null,
        hasSignature: whatsappOptions.hasSignature,
        tecnicoNome: osMeta.tecnicoNome || '',
        usuarioId: osMeta.usuarioId || null,
        telefoneOverride: whatsappOptions.telefone || '',
        cachedTemplateContent: whatsappOptions.cachedTemplateContent || null
      });

      if (waRes.ok) {
        whatsappReceipt = {
          ...waRes,
          numeroOs: osMeta.numero_os,
          clienteNome: osMeta.clienteNome
        };
      } else if (waRes.error) {
        whatsappWarning = waRes.error;
      }
    } catch (waErr) {
      whatsappWarning = waErr.message || 'OS concluída, mas houve falha ao preparar o comprovante do WhatsApp.';
    }
  }

  return {
    baixaWarning,
    trocaWarning,
    trocaRegistrada,
    whatsappReceipt,
    whatsappWarning
  };
}

export function useChamados({ showToast, updateMaletaMetrics }) {
  const [chamados, setChamados] = useState([]);
  const [parceiros, setParceiros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingParceiros, setLoadingParceiros] = useState(false);
  const [pendingQueue, setPendingQueue] = useState(() => getOfflineQueue());
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [usingOfflineCache, setUsingOfflineCache] = useState(false);
  const [lastCacheSavedAt, setLastCacheSavedAt] = useState(() => loadOfflineSnapshot()?.savedAt || null);

  const rawChamadosRef = useRef([]);
  const syncLockRef = useRef(false);

  const loadData = useCallback(async (providedCatalog = null) => {
    const queueSnapshot = getOfflineQueue();
    setPendingQueue(queueSnapshot);

    const hydrateFromCache = (notifyUser = true) => {
      const cached = loadOfflineSnapshot();
      if (cached && cached.chamados.length >= 0) {
        rawChamadosRef.current = cached.chamados;
        setParceiros(cached.parceiros);
        setChamados(applyPendingQueueToChamados(cached.chamados, queueSnapshot));
        setUsingOfflineCache(true);
        setLastCacheSavedAt(cached.savedAt);
        if (notifyUser && showToast) {
          showToast('Sem internet — exibindo chamados salvos no aparelho.', 'info');
        }
        return { parceiros: cached.parceiros, catalog: null, fromCache: true };
      }
      return null;
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setLoading(false);
      setLoadingParceiros(false);
      const cachedRes = hydrateFromCache(false);
      if (cachedRes) return cachedRes;
      return { parceiros: [], catalog: null, fromCache: true };
    }

    try {
      setLoading(true);
      setLoadingParceiros(true);

      const catalog = providedCatalog || (await fetchSharedCatalog());
      const parceirosData = await apiFetchParceiros(catalog);
      setParceiros(parceirosData);
      setLoadingParceiros(false);

      const [chamadosData] = await Promise.all([
        apiFetchChamados(parceirosData, catalog),
        updateMaletaMetrics ? updateMaletaMetrics() : Promise.resolve()
      ]);

      rawChamadosRef.current = chamadosData;
      saveOfflineSnapshot({ chamados: chamadosData, parceiros: parceirosData });
      setLastCacheSavedAt(new Date().toISOString());
      setUsingOfflineCache(false);

      const latestQueue = getOfflineQueue();
      setPendingQueue(latestQueue);
      setChamados(applyPendingQueueToChamados(chamadosData, latestQueue));

      return { parceiros: parceirosData, catalog, fromCache: false };
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
      if (isNetworkError(err)) {
        const cachedRes = hydrateFromCache(true);
        if (cachedRes) return cachedRes;
      }
      if (showToast) {
        showToast(err.message || 'Erro ao carregar dados.', 'error');
      }
      return { parceiros: [], catalog: null, fromCache: false };
    } finally {
      setLoading(false);
      setLoadingParceiros(false);
    }
  }, [showToast, updateMaletaMetrics]);

  const syncOfflineQueue = useCallback(async ({ silentIfEmpty = false } = {}) => {
    if (syncLockRef.current) return { synced: 0, failed: 0 };
    const queue = getOfflineQueue();
    if (queue.length === 0) {
      if (!silentIfEmpty && showToast) {
        showToast('Nenhuma pendência offline para sincronizar.', 'info');
      }
      return { synced: 0, failed: 0 };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!silentIfEmpty && showToast) {
        showToast('Ainda sem internet. A fila será enviada assim que reconectar.', 'warning');
      }
      return { synced: 0, failed: queue.length };
    }

    syncLockRef.current = true;
    setSyncingOffline(true);
    let syncedCount = 0;
    let failedCount = 0;
    let lastReceipt = null;

    try {
      for (const action of queue) {
        try {
          if (action.type === 'start_os') {
            await apiAtualizarStatusChamado(action.osId, { status_chamado: 'em_atendimento' });
            const nextQ = removeOfflineAction(action.id);
            setPendingQueue(nextQ);
            syncedCount += 1;
          } else if (action.type === 'complete_os') {
            const res = await executeCompleteOsServer({
              osId: action.osId,
              payload: action.payload,
              pecasUtilizadas: action.pecasUtilizadas || [],
              osMeta: action.osMeta || {},
              whatsappOptions: action.whatsappOptions || null,
              trocaOptions: action.trocaOptions || null
            });
            if (res.whatsappReceipt?.mode === 'wa_link') {
              lastReceipt = res.whatsappReceipt;
            }
            const nextQ = removeOfflineAction(action.id);
            setPendingQueue(nextQ);
            syncedCount += 1;
          }
        } catch (err) {
          if (isNetworkError(err)) {
            failedCount += 1;
            break;
          }
          const nextQ = updateOfflineActionError(
            action.id,
            err.message || 'Erro ao sincronizar ação.'
          );
          setPendingQueue(nextQ);
          failedCount += 1;
        }
      }

      if (syncedCount > 0) {
        await loadData();
        if (showToast) {
          showToast(
            syncedCount === 1
              ? '1 ação offline sincronizada com o Raupp ERP!'
              : `${syncedCount} ações offline sincronizadas com o Raupp ERP!`,
            failedCount > 0 ? 'warning' : 'success'
          );
        }
      } else if (failedCount > 0 && !silentIfEmpty && showToast) {
        showToast('Algumas pendências falharam ao sincronizar. Abra a fila para revisar.', 'warning');
      }

      return { synced: syncedCount, failed: failedCount, lastReceipt };
    } finally {
      syncLockRef.current = false;
      setSyncingOffline(false);
    }
  }, [loadData, showToast]);

  useEffect(() => {
    const handleOnline = () => {
      if (getOfflineQueue().length > 0) {
        syncOfflineQueue({ silentIfEmpty: true });
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [syncOfflineQueue]);

  const discardPendingAction = useCallback((actionId) => {
    const nextQueue = removeOfflineAction(actionId);
    setPendingQueue(nextQueue);
    if (rawChamadosRef.current.length > 0) {
      setChamados(applyPendingQueueToChamados(rawChamadosRef.current, nextQueue));
    }
    if (showToast) {
      showToast('Pendência removida da fila offline.', 'info');
    }
  }, [showToast]);

  const startOs = useCallback(async (osId, osMeta = {}) => {
    const queueStartLocally = () => {
      const targetOs = rawChamadosRef.current.find((c) => String(c.id_os_chamados) === String(osId));
      const osNumero = osMeta.numero_os || targetOs?.numero_os || '';
      const clienteNome =
        osMeta.clienteNome ||
        targetOs?.parceiro?.nome_principal ||
        targetOs?.solicitante_nome ||
        'Cliente';

      const nextQueue = enqueueOfflineAction({
        type: 'start_os',
        osId,
        osNumero,
        clienteNome
      });
      setPendingQueue(nextQueue);
      setChamados((prev) => applyPendingQueueToChamados(prev, nextQueue));
      if (showToast) {
        showToast('Sem internet: início da OS salvo na fila offline e será enviado ao reconectar.', 'warning');
      }
      return true;
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return queueStartLocally();
    }

    try {
      await apiAtualizarStatusChamado(osId, { status_chamado: 'em_atendimento' });
      if (showToast) showToast('Atendimento iniciado com sucesso!', 'success');
      await loadData();
      return true;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueStartLocally();
      }
      if (showToast) showToast(err.message || 'Erro ao iniciar atendimento.', 'error');
      return false;
    }
  }, [loadData, showToast]);

  const completeOs = useCallback(async (
    osId,
    payload,
    pecasUtilizadas = [],
    osMeta = {},
    whatsappOptions = null,
    trocaOptions = null
  ) => {
    const queueCompleteLocally = () => {
      const nextQueue = enqueueOfflineAction({
        type: 'complete_os',
        osId,
        osNumero: osMeta.numero_os || '',
        clienteNome: osMeta.clienteNome || 'Cliente',
        payload,
        pecasUtilizadas,
        osMeta,
        whatsappOptions,
        trocaOptions
      });
      setPendingQueue(nextQueue);
      setChamados((prev) => applyPendingQueueToChamados(prev, nextQueue));
      if (showToast) {
        showToast(
          'Sem internet: conclusão da OS salva no aparelho! Será enviada automaticamente ao reconectar.',
          'warning'
        );
      }
      return { success: true, queuedOffline: true, whatsappReceipt: null };
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return queueCompleteLocally();
    }

    try {
      const {
        baixaWarning,
        trocaWarning,
        trocaRegistrada,
        whatsappReceipt,
        whatsappWarning
      } = await executeCompleteOsServer({
        osId,
        payload,
        pecasUtilizadas,
        osMeta,
        whatsappOptions,
        trocaOptions
      });

      if (showToast) {
        const warnings = [baixaWarning, trocaWarning, whatsappWarning ? `WhatsApp: ${whatsappWarning}` : ''].filter(Boolean);
        if (warnings.length > 0) {
          showToast(warnings.join(' | '), 'warning');
        } else if (whatsappReceipt?.mode === 'automatico') {
          showToast(
            trocaRegistrada
              ? 'OS concluída, troca de equipamento registrada e resumo enviado no WhatsApp!'
              : 'OS concluída e comprovante enviado automaticamente no WhatsApp do cliente!',
            'success'
          );
        } else if (trocaRegistrada) {
          showToast(
            pecasUtilizadas.length > 0
              ? 'OS concluída com Troca de Equipamento e Baixa de Peças registradas!'
              : 'OS concluída e Troca de Equipamento registrada no histórico!',
            'success'
          );
        } else {
          showToast(
            pecasUtilizadas.length > 0
              ? 'Ordem de Serviço concluída com Assinatura Digital e Baixa de Peças!'
              : 'Ordem de Serviço concluída com Assinatura Digital!',
            'success'
          );
        }
      }

      const refreshed = await loadData();
      return { success: true, queuedOffline: false, whatsappReceipt, ...refreshed };
    } catch (err) {
      if (isNetworkError(err)) {
        return queueCompleteLocally();
      }
      if (showToast) showToast(err.message || 'Erro ao concluir Ordem de Serviço.', 'error');
      throw err;
    }
  }, [loadData, showToast]);

  const reopenOs = useCallback(async (
    os,
    { targetStatus = 'em_atendimento', motivo = '', tecnicoNome = '', estornarPecas = false } = {}
  ) => {
    if (!os?.id_os_chamados) return false;
    try {
      const nextStatus = targetStatus === 'aberto' ? 'aberto' : 'em_atendimento';
      const payload = {
        status_chamado: nextStatus,
        data_fechamento: null
      };

      const cleanMotivo = String(motivo || '').trim();
      if (cleanMotivo) {
        const nowStr = new Date().toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });
        const autor = tecnicoNome ? ` por ${tecnicoNome}` : '';
        const notaReabertura = `[Reaberta em ${nowStr}${autor}]: ${cleanMotivo}`;
        const prevDesc = String(os.descricao_problema || '').trim();
        payload.descricao_problema = prevDesc ? `${prevDesc}\n${notaReabertura}` : notaReabertura;
      }

      // 1. Reabre a OS primeiro para garantir consistência antes de movimentar o estoque
      await apiAtualizarStatusChamado(os.id_os_chamados, payload);

      // 2. Só após confirmar a reabertura, realiza o estorno opcional das peças ao estoque
      let estornoWarning = '';
      let estornoTotalUnidades = 0;
      if (estornarPecas) {
        try {
          const clienteNome = os.parceiro?.nome_principal || os.solicitante_nome || 'Cliente';
          const estornoRes = await estornarPecasOS(os.id_os_chamados, os.numero_os, clienteNome);
          estornoTotalUnidades = estornoRes?.totalUnidades || 0;
        } catch (estornoErr) {
          estornoWarning = estornoErr.message || 'OS reaberta, mas houve falha ao estornar peças para o estoque.';
        }
      }

      const numLabel = os.numero_os ? `OS #${os.numero_os}` : 'Ordem de Serviço';
      const destLabel = nextStatus === 'aberto' ? 'Abertos' : 'Em Curso';
      if (showToast) {
        if (estornoWarning) {
          showToast(estornoWarning, 'warning');
        } else if (estornoTotalUnidades > 0) {
          showToast(
            `${numLabel} reaberta (${destLabel}) e ${estornoTotalUnidades} ${estornoTotalUnidades === 1 ? 'item estornado' : 'itens estornados'} ao estoque!`,
            'success'
          );
        } else {
          showToast(`${numLabel} reaberta e movida para ${destLabel}!`, 'success');
        }
      }

      await loadData();
      return true;
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao reabrir chamado.', 'error');
      return false;
    }
  }, [loadData, showToast]);

  const clearData = useCallback(() => {
    rawChamadosRef.current = [];
    setChamados([]);
    setParceiros([]);
    setLoading(false);
    setLoadingParceiros(false);
    setUsingOfflineCache(false);
  }, []);

  const getFilteredData = useCallback((currentTab, selectedCity) => {
    const availableCities = buildAvailableCities(parceiros, chamados, currentTab, matchesStatus);
    const selectedCityKey = normalizeCityKey(selectedCity);

    const filteredByCityChamados = selectedCityKey
      ? chamados.filter(c => {
          const loc = c.parceiro_localizacao || {};
          const parceiro = c.parceiro || {};
          const cityKey = normalizeCityKey(getCityString(c) || getCityString(loc) || getCityString(parceiro));
          return cityKey === selectedCityKey;
        })
      : chamados;

    const abertos = filteredByCityChamados.filter(c => matchesStatus(c.status_chamado, 'aberto'));
    const emCurso = filteredByCityChamados.filter(c => matchesStatus(c.status_chamado, 'em_atendimento'));
    const concluidos = filteredByCityChamados.filter(c => matchesStatus(c.status_chamado, 'concluido'));
    const filteredList = filteredByCityChamados.filter(c => matchesStatus(c.status_chamado, currentTab));

    const filteredByCityParceiros = selectedCityKey
      ? parceiros.filter(p => {
          const pCities = extractPartnerCities(p);
          return Array.from(pCities).some(c => normalizeCityKey(c) === selectedCityKey);
        })
      : parceiros;

    const totalForCurrentTab =
      currentTab === 'clientes'
        ? parceiros.length
        : chamados.filter(c => matchesStatus(c.status_chamado, currentTab)).length;

    return {
      chamados,
      parceiros,
      availableCities,
      abertos,
      emCurso,
      concluidos,
      filteredList,
      filteredByCityParceiros,
      totalForCurrentTab
    };
  }, [parceiros, chamados]);

  return {
    chamados,
    parceiros,
    loading,
    loadingParceiros,
    pendingQueue,
    syncingOffline,
    usingOfflineCache,
    lastCacheSavedAt,
    loadData,
    clearData,
    startOs,
    completeOs,
    reopenOs,
    syncOfflineQueue,
    discardPendingAction,
    getFilteredData
  };
}
