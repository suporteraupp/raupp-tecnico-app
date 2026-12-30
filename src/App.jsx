import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { useToast } from './hooks/useToast';
import { useTheme } from './hooks/useTheme';
import { useEstoqueVolante } from './hooks/useEstoqueVolante';
import { useChamados } from './hooks/useChamados';
import { useRemessas } from './hooks/useRemessas';
import { extractPrinterInfo } from './domain/equipamentos/brandDetector';

import { Login } from './components/Login';
import { Header } from './components/Header';
import { TabNav } from './components/TabNav';
import { OsCard } from './components/OsCard';
import { ClientList } from './components/ClientList';
import { CityFilter } from './components/CityFilter';
import { TechMaleta } from './components/TechMaleta';
import { SignatureModal } from './components/SignatureModal';
import { EquipmentHistoryModal } from './components/EquipmentHistoryModal';
import { ClosedOsList } from './components/ClosedOsList';
import { WhatsappReceiptModal } from './components/WhatsappReceiptModal';
import { ReturnEquipmentModal } from './components/ReturnEquipmentModal';
import { AssignEquipmentModal } from './components/AssignEquipmentModal';
import { RemessasView } from './components/RemessasView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OfflineQueueModal } from './components/OfflineQueueModal';
import { DayRouteModal } from './components/DayRouteModal';
import { AlertSettingsModal } from './components/AlertSettingsModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useOsAlerts } from './hooks/useOsAlerts';
import {
  apiDevolverEquipamentoEstoque,
  apiVincularEquipamentoCliente
} from './services/supabase/equipamentosService';

const CHAMADO_TABS = new Set(['aberto', 'em_atendimento', 'concluido']);

function TechnicalApp() {
  const { user, loading: authLoading, logout } = useAuth();
  const { showToast } = useToast();
  const { theme, toggleTheme } = useTheme();
  const isOnline = useOnlineStatus();
  const { maletaMetrics, updateMaletaMetrics } = useEstoqueVolante();

  const [currentTab, setCurrentTab] = useState('aberto');
  const [lastChamadoTab, setLastChamadoTab] = useState('aberto');
  const [selectedCity, setSelectedCity] = useState('');
  const [osSearchTerm, setOsSearchTerm] = useState('');
  const [activeOsForSignature, setActiveOsForSignature] = useState(null);
  const [historyModalData, setHistoryModalData] = useState(null);
  const [whatsappReceipt, setWhatsappReceipt] = useState(null);
  const [returnModalState, setReturnModalState] = useState(null);
  const [assignPartnerTarget, setAssignPartnerTarget] = useState(null);
  const [showDayRouteModal, setShowDayRouteModal] = useState(false);
  const [showOfflineQueueModal, setShowOfflineQueueModal] = useState(false);
  const [showAlertsModal, setShowAlertsModal] = useState(false);

  const handleChangeTab = useCallback((nextTab) => {
    setCurrentTab(nextTab);
    if (CHAMADO_TABS.has(nextTab)) {
      setLastChamadoTab(nextTab);
    }
  }, []);

  const {
    chamados,
    loading: dataLoading,
    loadingParceiros,
    parceiros,
    pendingQueue,
    syncingOffline,
    lastCacheSavedAt,
    loadData,
    clearData,
    startOs,
    completeOs,
    reopenOs,
    syncOfflineQueue,
    discardPendingAction,
    getFilteredData
  } = useChamados({ showToast, updateMaletaMetrics });

  const {
    remessas,
    loadingRemessas,
    activeRemessasCount,
    loadRemessas,
    clearRemessas,
    createRemessa,
    confirmRemessaItem,
    cancelRemessa
  } = useRemessas({
    showToast,
    onAfterMutation: async () => {
      const { parceiros: updatedParceiros, catalog } = await loadData();
      await loadRemessas(updatedParceiros, catalog);
    }
  });

  const refreshAll = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine !== false) {
      await syncOfflineQueue({ silentIfEmpty: true });
    }
    const { parceiros: loadedParceiros, catalog, fromCache } = await loadData();
    if (!fromCache) {
      await loadRemessas(loadedParceiros, catalog);
    }
  }, [loadData, loadRemessas, syncOfflineQueue]);

  const {
    prefs: alertPrefs,
    notifSupport,
    recentAlerts,
    unreadCount: unreadAlertsCount,
    updatePrefs: updateAlertPrefs,
    requestPermission: requestAlertPermission,
    clearUnread: clearUnreadAlerts,
    sendTestAlert
  } = useOsAlerts({
    user,
    chamados,
    parceiros,
    selectedCity,
    onNewOsDetected: () => {
      loadData();
    },
    showToast
  });

  useEffect(() => {
    if (user) {
      refreshAll();
    } else {
      clearData();
      clearRemessas();
    }
  }, [user, refreshAll, clearData, clearRemessas]);

  const filteredData = useMemo(
    () => getFilteredData(currentTab, selectedCity),
    [getFilteredData, currentTab, selectedCity]
  );

  const visibleOsList = useMemo(() => {
    const base = filteredData.filteredList || [];
    if (currentTab !== 'aberto' && currentTab !== 'em_atendimento') {
      return base;
    }
    const term = osSearchTerm.trim().toLowerCase();
    if (!term) return base;

    return base.filter((os) => {
      const numOs = String(os.numero_os || os.id_os_chamados || '').toLowerCase();
      const cliente = String(os.parceiro?.nome_principal || os.solicitante_nome || '').toLowerCase();
      const cidade = String(os.parceiro_localizacao?.end_cidade || os.parceiro?.end_cidade || '').toLowerCase();
      const problema = String(os.descricao_problema || '').toLowerCase();
      const { fullPrinterName, numSerie } = extractPrinterInfo(os.equipamento || {}, os);

      return (
        numOs.includes(term) ||
        cliente.includes(term) ||
        cidade.includes(term) ||
        problema.includes(term) ||
        fullPrinterName.toLowerCase().includes(term) ||
        String(numSerie || '').toLowerCase().includes(term)
      );
    });
  }, [filteredData.filteredList, currentTab, osSearchTerm]);

  const activeRemessasByPartner = useMemo(() => {
    const map = new Map();
    (remessas || []).forEach((rem) => {
      if (rem.statusGroup !== 'ativa' || rem.parceiro_id == null) return;
      const key = String(rem.parceiro_id);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(rem);
    });
    return map;
  }, [remessas]);

  const getClientActiveRemessas = useCallback(
    (osObj) => {
      const pid = osObj?.parceiros_id ?? osObj?.parceiro_id ?? osObj?.parceiro?.id_parceiros;
      if (pid == null) return [];
      return activeRemessasByPartner.get(String(pid)) || [];
    },
    [activeRemessasByPartner]
  );

  const handleOpenHistory = (equipamentoId, equipamentoLabel, numeroSerie) => {
    setHistoryModalData({ equipamentoId, equipamentoLabel, numeroSerie });
  };

  const handleStartOs = async (osId, osMeta = {}) => {
    const ok = await startOs(osId, osMeta);
    if (ok) {
      handleChangeTab('em_atendimento');
    }
  };

  const handleManualOfflineSync = async () => {
    const res = await syncOfflineQueue({ silentIfEmpty: false });
    if (res?.lastReceipt?.mode === 'wa_link') {
      setWhatsappReceipt(res.lastReceipt);
    }
  };

  const handleCompleteOsSubmit = async (
    payload,
    pecasUtilizadas = [],
    whatsappOptions = null,
    trocaOptions = null
  ) => {
    if (!activeOsForSignature) return;
    const clienteNome =
      activeOsForSignature.parceiro?.nome_principal ||
      activeOsForSignature.solicitante_nome ||
      'Cliente';

    const result = await completeOs(
      activeOsForSignature.id_os_chamados,
      payload,
      pecasUtilizadas,
      {
        numero_os: activeOsForSignature.numero_os,
        clienteNome,
        os: activeOsForSignature,
        tecnicoNome: user?.nome || '',
        usuarioId: user?.id || null
      },
      whatsappOptions,
      trocaOptions
    );
    setActiveOsForSignature(null);
    handleChangeTab('concluido');

    if (trocaOptions?.enabled && !result?.queuedOffline) {
      await loadRemessas(result?.parceiros || parceiros, result?.catalog || null);
    }

    if (result?.whatsappReceipt?.mode === 'wa_link') {
      setWhatsappReceipt(result.whatsappReceipt);
    }
  };

  const handleConfirmRemessaItem = async (payload) => {
    const res = await confirmRemessaItem(payload);
    if (res?.whatsappReceipt?.mode === 'wa_link') {
      setWhatsappReceipt(res.whatsappReceipt);
    }
    return res;
  };

  const handleReopenOs = async (os, options = {}) => {
    const targetStatus = options.targetStatus === 'aberto' ? 'aberto' : 'em_atendimento';
    const ok = await reopenOs(os, {
      targetStatus,
      motivo: options.motivo || '',
      tecnicoNome: user?.nome || '',
      estornarPecas: Boolean(options.estornarPecas)
    });
    if (ok) {
      handleChangeTab(targetStatus);
    }
    return ok;
  };

  const handleOpenReturnModal = (equipmentOrNull = null) => {
    setReturnModalState({ initialEquipment: equipmentOrNull });
  };

  const handleConfirmReturnEquipment = async ({
    equipamentoId,
    equipamentoLabel,
    motivo,
    ordemServicoId
  }) => {
    try {
      await apiDevolverEquipamentoEstoque({
        equipamentoId,
        motivo,
        tecnicoNome: user?.nome || '',
        usuarioId: user?.id || null,
        ordemServicoId
      });
      showToast(`${equipamentoLabel} devolvido ao estoque (Disponível)!`, 'success');
      await refreshAll();
      return true;
    } catch (err) {
      showToast(err.message || 'Erro ao devolver equipamento ao estoque.', 'error');
      return false;
    }
  };

  const handleConfirmAssignEquipment = async (payload) => {
    try {
      const res = await apiVincularEquipamentoCliente(payload);
      showToast(
        `${payload.equipamento.fullLabel} vinculada a ${payload.parceiro?.nome_principal || 'cliente'} (${res.tipoMovimentacao})!`,
        'success'
      );
      await refreshAll();
      return true;
    } catch (err) {
      showToast(err.message || 'Erro ao vincular equipamento ao cliente.', 'error');
      return false;
    }
  };

  const handleLogout = async () => {
    await logout();
    clearData();
    clearRemessas();
    setSelectedCity('');
    setOsSearchTerm('');
    setActiveOsForSignature(null);
    setHistoryModalData(null);
    setWhatsappReceipt(null);
    setReturnModalState(null);
    setAssignPartnerTarget(null);
    handleChangeTab('aberto');
  };

  if (authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
        <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: 'var(--raupp-blue-primary)' }}></i>
        <p style={{ marginTop: '12px', fontWeight: 500 }}>Verificando sessão...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <OfflineIndicator />
        <Login showToast={showToast} theme={theme} onToggleTheme={toggleTheme} />
      </>
    );
  }

  const {
    availableCities,
    abertos,
    emCurso,
    concluidos,
    filteredList,
    filteredByCityParceiros,
    totalForCurrentTab
  } = filteredData;

  const isActiveOsTab = currentTab === 'aberto' || currentTab === 'em_atendimento';

  return (
    <div className="app-container">
      {/* Ambient Background (apenas modo escuro) */}
      <div className="bg-decor bg-decor-1"></div>
      <div className="bg-decor bg-decor-2"></div>

      <Header
        user={user}
        theme={theme}
        alertsEnabled={alertPrefs.enabled}
        unreadAlertsCount={unreadAlertsCount}
        onOpenAlerts={() => {
          clearUnreadAlerts();
          setShowAlertsModal(true);
        }}
        onToggleTheme={toggleTheme}
        onRefresh={refreshAll}
        onLogout={handleLogout}
      />

      <TabNav
        currentTab={currentTab}
        lastChamadoTab={lastChamadoTab}
        onChangeTab={handleChangeTab}
        counts={{
          abertos: abertos.length,
          emCurso: emCurso.length,
          concluidos: concluidos.length,
          clientes: filteredByCityParceiros.length,
          remessasAtivas: activeRemessasCount,
          maletaTotal: maletaMetrics.total,
          maletaAlertas: maletaMetrics.alertas
        }}
      />

      {!dataLoading && currentTab !== 'maleta' && (
        <CityFilter
          selectedCity={selectedCity}
          onSelectCity={setSelectedCity}
          cities={availableCities}
          totalCount={currentTab === 'remessas' ? remessas.length : totalForCurrentTab}
        />
      )}

      {/* Busca rápida + Botão Rota do Dia para Abertos e Em Curso */}
      {!dataLoading && isActiveOsTab && (abertos.length > 0 || emCurso.length > 0) && (
        <div className="os-search-bar-wrap">
          <div className="os-toolbar-row">
            {filteredList.length > 0 && (
              <div className="search-input-box" style={{ flex: 1 }}>
                <i className="fa-solid fa-magnifying-glass search-input-icon" aria-hidden="true"></i>
                <input
                  type="text"
                  className="input-styled search-input-field"
                  placeholder="Buscar por nº OS, cliente, impressora, série ou problema..."
                  value={osSearchTerm}
                  onChange={(e) => setOsSearchTerm(e.target.value)}
                />
                {osSearchTerm && (
                  <button
                    type="button"
                    onClick={() => setOsSearchTerm('')}
                    className="search-clear-btn"
                    aria-label="Limpar busca de chamados"
                  >
                    &times;
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              className="btn-mobile btn-maps btn-route-day"
              onClick={() => setShowDayRouteModal(true)}
              title="Montar roteiro dos chamados ativos no Google Maps"
            >
              <i className="fa-solid fa-route"></i>
              <span>Rota do dia</span>
              <span className="route-count-pill">{abertos.length + emCurso.length}</span>
            </button>
          </div>
        </div>
      )}

      <main style={{ minHeight: '300px', position: 'relative', zIndex: 10 }}>
        {currentTab === 'maleta' ? (
          <TechMaleta showToast={showToast} onInventoryChange={updateMaletaMetrics} />
        ) : currentTab === 'remessas' ? (
          <RemessasView
            remessas={remessas}
            loading={loadingRemessas}
            parceiros={parceiros}
            selectedCity={selectedCity}
            tecnicoNome={user?.nome || ''}
            usuarioId={user?.id || null}
            onCreateRemessa={createRemessa}
            onConfirmRemessaItem={handleConfirmRemessaItem}
            onCancelRemessa={cancelRemessa}
            showToast={showToast}
          />
        ) : currentTab === 'clientes' ? (
          <ClientList
            parceiros={parceiros}
            loading={loadingParceiros}
            selectedCity={selectedCity}
            onOpenHistory={handleOpenHistory}
            onRequestReturnEquipment={handleOpenReturnModal}
            onRequestAssignEquipment={setAssignPartnerTarget}
          />
        ) : dataLoading ? (
          <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-secondary)' }}>
            <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: 'var(--raupp-blue-primary)' }}></i>
            <p style={{ marginTop: '12px', fontWeight: 500 }}>Carregando Ordens de Serviço...</p>
          </div>
        ) : currentTab === 'concluido' ? (
          <ClosedOsList
            list={filteredList}
            selectedCity={selectedCity}
            onOpenHistory={handleOpenHistory}
            onReopenOs={handleReopenOs}
            onRequestReturnEquipment={handleOpenReturnModal}
          />
        ) : visibleOsList.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '56px 20px', color: 'var(--text-secondary)' }}>
            <i className="fa-solid fa-folder-open fa-3x" style={{ opacity: 0.45 }}></i>
            <p style={{ marginTop: '12px', fontWeight: 500 }}>
              {osSearchTerm
                ? `Nenhuma Ordem de Serviço encontrada para "${osSearchTerm}".`
                : selectedCity
                ? `Nenhuma Ordem de Serviço na cidade de ${selectedCity} nesta aba.`
                : 'Nenhuma Ordem de Serviço nesta aba.'}
            </p>
          </div>
        ) : (
          <div className="os-cards-container">
            {visibleOsList.map(os => (
              <OsCard
                key={`${currentTab}-${os.id_os_chamados}`}
                os={os}
                currentTab={currentTab}
                clientRemessas={getClientActiveRemessas(os)}
                onStartOs={handleStartOs}
                onOpenSignatureModal={setActiveOsForSignature}
                onOpenHistory={handleOpenHistory}
              />
            ))}
          </div>
        )}
      </main>

      {activeOsForSignature && (
        <SignatureModal
          os={activeOsForSignature}
          tecnicoNome={user?.nome || ''}
          clientRemessas={getClientActiveRemessas(activeOsForSignature)}
          onClose={() => setActiveOsForSignature(null)}
          onSubmit={handleCompleteOsSubmit}
          showToast={showToast}
        />
      )}

      {whatsappReceipt && (
        <WhatsappReceiptModal
          receipt={whatsappReceipt}
          onClose={() => setWhatsappReceipt(null)}
          showToast={showToast}
        />
      )}

      {historyModalData && (
        <EquipmentHistoryModal
          equipamentoId={historyModalData.equipamentoId}
          equipamentoLabel={historyModalData.equipamentoLabel}
          numeroSerie={historyModalData.numeroSerie}
          onClose={() => setHistoryModalData(null)}
        />
      )}

      {returnModalState && (
        <ReturnEquipmentModal
          initialEquipment={returnModalState.initialEquipment}
          onClose={() => setReturnModalState(null)}
          onConfirm={handleConfirmReturnEquipment}
          showToast={showToast}
        />
      )}

      {assignPartnerTarget && (
        <AssignEquipmentModal
          parceiro={assignPartnerTarget}
          tecnicoNome={user?.nome || ''}
          usuarioId={user?.id || null}
          onClose={() => setAssignPartnerTarget(null)}
          onConfirm={handleConfirmAssignEquipment}
          showToast={showToast}
        />
      )}

      {showDayRouteModal && (
        <DayRouteModal
          abertos={abertos}
          emCurso={emCurso}
          selectedCity={selectedCity}
          onClose={() => setShowDayRouteModal(false)}
        />
      )}

      {showOfflineQueueModal && (
        <OfflineQueueModal
          queue={pendingQueue}
          isOnline={isOnline}
          syncing={syncingOffline}
          lastCacheSavedAt={lastCacheSavedAt}
          onSyncNow={handleManualOfflineSync}
          onDiscardItem={discardPendingAction}
          onClose={() => setShowOfflineQueueModal(false)}
        />
      )}

      {showAlertsModal && (
        <AlertSettingsModal
          prefs={alertPrefs}
          notifSupport={notifSupport}
          selectedCity={selectedCity}
          recentAlerts={recentAlerts}
          onUpdatePrefs={updateAlertPrefs}
          onRequestPermission={requestAlertPermission}
          onTestAlert={sendTestAlert}
          onGoToOpenCalls={() => handleChangeTab('aberto')}
          onClose={() => setShowAlertsModal(false)}
        />
      )}

      <OfflineIndicator
        pendingCount={pendingQueue.length}
        syncing={syncingOffline}
        onOpenQueue={() => setShowOfflineQueueModal(true)}
        onSyncNow={handleManualOfflineSync}
      />
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <TechnicalApp />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
