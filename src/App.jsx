import React, { useState, useEffect, useMemo } from 'react';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { useToast } from './hooks/useToast';
import { useEstoqueVolante } from './hooks/useEstoqueVolante';
import { useChamados } from './hooks/useChamados';

import { Login } from './components/Login';
import { Header } from './components/Header';
import { TabNav } from './components/TabNav';
import { OsCard } from './components/OsCard';
import { ClientList } from './components/ClientList';
import { CityFilter } from './components/CityFilter';
import { TechMaleta } from './components/TechMaleta';
import { SignatureModal } from './components/SignatureModal';
import { EquipmentHistoryModal } from './components/EquipmentHistoryModal';

function TechnicalApp() {
  const { user, loading: authLoading, logout } = useAuth();
  const { showToast } = useToast();
  const { maletaMetrics, updateMaletaMetrics } = useEstoqueVolante();

  const [currentTab, setCurrentTab] = useState('aberto');
  const [selectedCity, setSelectedCity] = useState('');
  const [activeOsForSignature, setActiveOsForSignature] = useState(null);
  const [historyModalData, setHistoryModalData] = useState(null);

  const {
    loading: dataLoading,
    loadingParceiros,
    parceiros,
    loadData,
    startOs,
    completeOs,
    getFilteredData
  } = useChamados({ showToast, updateMaletaMetrics });

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, loadData]);

  const filteredData = useMemo(
    () => getFilteredData(currentTab, selectedCity),
    [getFilteredData, currentTab, selectedCity]
  );

  const handleOpenHistory = (equipamentoId, equipamentoLabel, numeroSerie) => {
    setHistoryModalData({ equipamentoId, equipamentoLabel, numeroSerie });
  };

  const handleStartOs = async (osId) => {
    const ok = await startOs(osId);
    if (ok) {
      setCurrentTab('em_atendimento');
    }
  };

  const handleCompleteOsSubmit = async (payload, pecasUtilizadas = []) => {
    if (!activeOsForSignature) return;
    const clienteNome =
      activeOsForSignature.parceiro?.nome_principal ||
      activeOsForSignature.solicitante_nome ||
      'Cliente';

    await completeOs(
      activeOsForSignature.id_os_chamados,
      payload,
      pecasUtilizadas,
      {
        numero_os: activeOsForSignature.numero_os,
        clienteNome
      }
    );
    setActiveOsForSignature(null);
    setCurrentTab('concluido');
  };

  const handleLogout = async () => {
    await logout();
    setSelectedCity('');
  };

  if (authLoading) {
    return (
      <div className="login-shell">
        <div style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: 'var(--brand-blue)' }}></i>
          <p style={{ marginTop: '12px', fontSize: '0.9rem' }}>Verificando sessão...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login showToast={showToast} />;
  }

  const {
    availableCities,
    abertos,
    emCurso,
    concluidos,
    filteredList,
    filteredByCityParceiros
  } = filteredData;

  return (
    <div className="app-container">
      <Header user={user} onRefresh={loadData} onLogout={handleLogout} />

      <TabNav
        currentTab={currentTab}
        onChangeTab={setCurrentTab}
        counts={{
          abertos: abertos.length,
          emCurso: emCurso.length,
          concluidos: concluidos.length,
          clientes: filteredByCityParceiros.length,
          maletaTotal: maletaMetrics.total,
          maletaAlertas: maletaMetrics.alertas
        }}
      />

      {!dataLoading && currentTab !== 'maleta' && (
        <CityFilter
          selectedCity={selectedCity}
          onSelectCity={setSelectedCity}
          cities={availableCities}
        />
      )}

      <main className="app-main">
        {currentTab === 'maleta' ? (
          <TechMaleta showToast={showToast} onInventoryChange={updateMaletaMetrics} />
        ) : currentTab === 'clientes' ? (
          <ClientList parceiros={parceiros} loading={loadingParceiros} selectedCity={selectedCity} />
        ) : dataLoading ? (
          <div className="state-placeholder">
            <i className="fa-solid fa-spinner fa-spin" style={{ color: 'var(--brand-blue)' }}></i>
            <p>Carregando Ordens de Serviço...</p>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="state-placeholder">
            <i className="fa-solid fa-folder-open"></i>
            <p>
              {selectedCity
                ? `Nenhuma Ordem de Serviço em ${selectedCity} nesta aba.`
                : 'Nenhuma Ordem de Serviço nesta aba.'}
            </p>
          </div>
        ) : (
          <div className="os-cards-container">
            {filteredList.map(os => (
              <OsCard
                key={os.id_os_chamados}
                os={os}
                currentTab={currentTab}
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
          onClose={() => setActiveOsForSignature(null)}
          onSubmit={handleCompleteOsSubmit}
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
