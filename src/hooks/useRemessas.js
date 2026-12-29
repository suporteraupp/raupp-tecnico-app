import { useState, useCallback } from 'react';
import {
  apiFetchRemessas,
  apiCriarRemessa,
  apiEfetivarRemessaItem,
  apiCancelarRemessa
} from '../services/supabase/remessasService';
import { apiDispararComprovanteRemessaWhatsapp } from '../services/supabase/whatsappService';

export function useRemessas({ showToast, onAfterMutation }) {
  const [remessas, setRemessas] = useState([]);
  const [loadingRemessas, setLoadingRemessas] = useState(false);

  const loadRemessas = useCallback(async (existingParceiros = null, sharedCatalog = null) => {
    try {
      setLoadingRemessas(true);
      const data = await apiFetchRemessas(existingParceiros, sharedCatalog);
      setRemessas(data);
    } catch (err) {
      console.warn('Erro ao carregar remessas/reservas:', err);
      if (showToast) {
        showToast(err.message || 'Não foi possível carregar Remessas/Reservas.', 'warning');
      }
    } finally {
      setLoadingRemessas(false);
    }
  }, [showToast]);

  const clearRemessas = useCallback(() => {
    setRemessas([]);
    setLoadingRemessas(false);
  }, []);

  const createRemessa = useCallback(async (payload) => {
    try {
      const res = await apiCriarRemessa(payload);
      if (showToast) {
        showToast(`Remessa/Reserva ${res.codigo} criada e máquina reservada!`, 'success');
      }
      if (onAfterMutation) await onAfterMutation();
      return true;
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao criar remessa/reserva.', 'error');
      return false;
    }
  }, [showToast, onAfterMutation]);

  const confirmRemessaItem = useCallback(async (payload) => {
    try {
      const { recebedorNome = '', whatsappOptions = null, ...restPayload } = payload || {};
      const cleanRecebedor = String(recebedorNome || '').trim();
      const baseObs = String(restPayload.observacoes || '').trim();
      const obsComRecebedor = cleanRecebedor
        ? baseObs
          ? `${baseObs} | Recebido por: ${cleanRecebedor}`
          : `Recebido por: ${cleanRecebedor}`
        : baseObs;

      await apiEfetivarRemessaItem({
        ...restPayload,
        observacoes: obsComRecebedor
      });

      let whatsappReceipt = null;
      let whatsappWarning = '';
      if (whatsappOptions?.enabled) {
        try {
          const waRes = await apiDispararComprovanteRemessaWhatsapp({
            remessa: restPayload.remessa,
            item: restPayload.item,
            contadorFinalAntigo: restPayload.contadorFinalAntigo,
            contadorInicialNovo: restPayload.contadorInicialNovo,
            destinoAntigo: restPayload.destinoAntigo,
            enderecoIp: restPayload.enderecoIp,
            setor: restPayload.setor,
            recebedorNome: cleanRecebedor,
            observacoes: baseObs,
            tecnicoNome: restPayload.tecnicoNome || '',
            usuarioId: restPayload.usuarioId || null,
            telefoneOverride: whatsappOptions.telefone || ''
          });
          if (waRes.ok) {
            whatsappReceipt = waRes;
          } else if (waRes.error) {
            whatsappWarning = waRes.error;
          }
        } catch (waErr) {
          whatsappWarning = waErr.message || 'Falha ao gerar comprovante de WhatsApp.';
        }
      }

      if (showToast) {
        if (whatsappWarning) {
          showToast(`Entrega efetivada! Aviso WhatsApp: ${whatsappWarning}`, 'warning');
        } else {
          showToast('Entrega efetivada! Impressora atualizada no cliente e no contrato.', 'success');
        }
      }
      if (onAfterMutation) await onAfterMutation();
      return { success: true, whatsappReceipt };
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao efetivar remessa.', 'warning');
      if (onAfterMutation) await onAfterMutation();
      return { success: false, whatsappReceipt: null };
    }
  }, [showToast, onAfterMutation]);

  const cancelRemessa = useCallback(async (payload) => {
    try {
      const res = await apiCancelarRemessa(payload);
      if (showToast) {
        const msg =
          res.equipamentosLiberados > 0
            ? `Reserva cancelada e ${res.equipamentosLiberados} máquina(s) devolvida(s) ao estoque Disponível!`
            : 'Remessa cancelada com sucesso.';
        showToast(msg, 'success');
      }
      if (onAfterMutation) await onAfterMutation();
      return true;
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao cancelar remessa.', 'error');
      return false;
    }
  }, [showToast, onAfterMutation]);

  const activeRemessasCount = remessas.filter((r) => r.statusGroup === 'ativa').length;

  return {
    remessas,
    loadingRemessas,
    activeRemessasCount,
    loadRemessas,
    clearRemessas,
    createRemessa,
    confirmRemessaItem,
    cancelRemessa
  };
}
