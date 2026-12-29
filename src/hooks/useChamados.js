import { useState, useCallback } from 'react';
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

export function useChamados({ showToast, updateMaletaMetrics }) {
  const [chamados, setChamados] = useState([]);
  const [parceiros, setParceiros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingParceiros, setLoadingParceiros] = useState(false);

  const loadData = useCallback(async (providedCatalog = null) => {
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

      setChamados(chamadosData);
      return { parceiros: parceirosData, catalog };
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
      if (showToast) {
        showToast(err.message || 'Erro ao carregar dados.', 'error');
      }
      return { parceiros: [], catalog: null };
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

  const completeOs = useCallback(async (
    osId,
    payload,
    pecasUtilizadas = [],
    osMeta = {},
    whatsappOptions = null,
    trocaOptions = null
  ) => {
    try {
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
      return { success: true, whatsappReceipt, ...refreshed };
    } catch (err) {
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
    reopenOs,
    getFilteredData
  };
}
