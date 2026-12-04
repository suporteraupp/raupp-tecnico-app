import { useState, useCallback } from 'react';
import { apiFetchChamados, apiAtualizarStatusChamado } from '../services/supabase/chamadosService';
import { apiFetchParceiros } from '../services/supabase/parceirosService';
import { darBaixaPecasOS } from '../services/supabase/produtosService';
import { matchesStatus } from '../domain/chamados/statusRules';
import {
  buildAvailableCities,
  getCityString,
  extractPartnerCities,
  normalizeCityKey
} from '../domain/parceiros/cityExtractor';

export function useChamados({ showToast, updateMaletaMetrics }) {
  const [chamados, setChamados] = useState([]);
  const [parceiros, setParceiros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingParceiros, setLoadingParceiros] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadingParceiros(true);

      const parceirosData = await apiFetchParceiros();
      setParceiros(parceirosData);
      setLoadingParceiros(false);

      const [chamadosData] = await Promise.all([
        apiFetchChamados(parceirosData),
        updateMaletaMetrics ? updateMaletaMetrics() : Promise.resolve()
      ]);

      setChamados(chamadosData);
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
      if (showToast) {
        showToast(err.message || 'Erro ao carregar dados.', 'error');
      }
    } finally {
      setLoading(false);
      setLoadingParceiros(false);
    }
  }, [showToast, updateMaletaMetrics]);

  const startOs = useCallback(async (osId) => {
    try {
      await apiAtualizarStatusChamado(osId, { status_chamado: 'em_atendimento' });
      if (showToast) showToast('Atendimento iniciado com sucesso!', 'success');
      await loadData();
      return true;
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao iniciar atendimento.', 'error');
      return false;
    }
  }, [loadData, showToast]);

  const completeOs = useCallback(async (osId, payload, pecasUtilizadas = [], osMeta = {}) => {
    try {
      // 1. Conclui a OS no Supabase primeiro para evitar baixa de peças em caso de erro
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

      if (showToast) {
        if (baixaWarning) {
          showToast(baixaWarning, 'warning');
        } else {
          showToast(
            pecasUtilizadas.length > 0
              ? 'Ordem de Serviço concluída com Assinatura Digital e Baixa de Peças!'
              : 'Ordem de Serviço concluída com Assinatura Digital!',
            'success'
          );
        }
      }

      await loadData();
      return true;
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao concluir Ordem de Serviço.', 'error');
      throw err;
    }
  }, [loadData, showToast]);

  const clearData = useCallback(() => {
    setChamados([]);
    setParceiros([]);
    setLoading(false);
    setLoadingParceiros(false);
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
    loadData,
    clearData,
    startOs,
    completeOs,
    getFilteredData
  };
}
