import React from 'react';

const CHAMADO_TABS = new Set(['aberto', 'em_atendimento', 'concluido']);

export function TabNav({ currentTab, lastChamadoTab = 'aberto', onChangeTab, counts }) {
  const isChamadosSection = CHAMADO_TABS.has(currentTab);
  const chamadosAtivos = (counts.abertos || 0) + (counts.emCurso || 0);

  const handleOpenChamados = () => {
    if (!isChamadosSection) {
      onChangeTab(CHAMADO_TABS.has(lastChamadoTab) ? lastChamadoTab : 'aberto');
    }
  };

  return (
    <>
      {/* Navegação Principal no Desktop */}
      <nav className="desktop-nav" aria-label="Navegação principal">
        <button
          type="button"
          className={`tab-button ${isChamadosSection ? 'active' : ''}`}
          onClick={handleOpenChamados}
        >
          <i className="fa-solid fa-screwdriver-wrench"></i>
          <span>Chamados</span>
          <span className="tab-count-chip">{chamadosAtivos}</span>
        </button>

        <button
          type="button"
          className={`tab-button ${currentTab === 'remessas' ? 'active' : ''}`}
          onClick={() => onChangeTab('remessas')}
        >
          <i className="fa-solid fa-truck-ramp-box"></i>
          <span>Remessas</span>
          <span
            className={`tab-count-chip ${counts.remessasAtivas > 0 ? 'tab-count-chip--warn' : ''}`}
          >
            {counts.remessasAtivas || 0}
          </span>
        </button>

        <button
          type="button"
          className={`tab-button ${currentTab === 'clientes' ? 'active' : ''}`}
          onClick={() => onChangeTab('clientes')}
        >
          <i className="fa-solid fa-building-user"></i>
          <span>Clientes</span>
          <span className="tab-count-chip">{counts.clientes || 0}</span>
        </button>

        <button
          type="button"
          className={`tab-button ${currentTab === 'maleta' ? 'active' : ''}`}
          onClick={() => onChangeTab('maleta')}
        >
          <i className="fa-solid fa-briefcase"></i>
          <span>Maleta</span>
          {counts.maletaAlertas > 0 ? (
            <span className="tab-count-chip tab-count-chip--danger">
              {counts.maletaAlertas}
            </span>
          ) : (
            <span className="tab-count-chip">{counts.maletaTotal || 0}</span>
          )}
        </button>
      </nav>

      {/* Sub-abas segmentadas para Chamados (Abertos | Em Curso | Fechados) */}
      {isChamadosSection && (
        <div className="chamados-subtabs-wrap">
          <div className="segmented-control" role="tablist" aria-label="Status dos chamados">
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'aberto'}
              className={`segmented-btn ${currentTab === 'aberto' ? 'active' : ''}`}
              onClick={() => onChangeTab('aberto')}
            >
              <i className="fa-solid fa-clock-rotate-left"></i>
              <span>Abertos</span>
              <span className="segmented-count">{counts.abertos || 0}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'em_atendimento'}
              className={`segmented-btn ${currentTab === 'em_atendimento' ? 'active' : ''}`}
              onClick={() => onChangeTab('em_atendimento')}
            >
              <i className="fa-solid fa-wrench"></i>
              <span>Em Curso</span>
              <span className="segmented-count">{counts.emCurso || 0}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'concluido'}
              className={`segmented-btn ${currentTab === 'concluido' ? 'active' : ''}`}
              onClick={() => onChangeTab('concluido')}
            >
              <i className="fa-solid fa-circle-check"></i>
              <span>Fechados</span>
              <span className="segmented-count">{counts.concluidos || 0}</span>
            </button>
          </div>
        </div>
      )}

      {/* Barra Fixa Inferior no Mobile (Zona do Polegar) */}
      <nav className="mobile-bottom-nav" aria-label="Navegação principal mobile">
        <button
          type="button"
          className={`bottom-nav-item ${isChamadosSection ? 'active' : ''}`}
          onClick={handleOpenChamados}
        >
          <i className="fa-solid fa-screwdriver-wrench"></i>
          <span className="bottom-nav-label">Chamados</span>
          {chamadosAtivos > 0 && (
            <span className="bottom-nav-badge">{chamadosAtivos}</span>
          )}
        </button>

        <button
          type="button"
          className={`bottom-nav-item ${currentTab === 'remessas' ? 'active' : ''}`}
          onClick={() => onChangeTab('remessas')}
        >
          <i className="fa-solid fa-truck-ramp-box"></i>
          <span className="bottom-nav-label">Remessas</span>
          {counts.remessasAtivas > 0 && (
            <span className="bottom-nav-badge bottom-nav-badge--warn">
              {counts.remessasAtivas}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`bottom-nav-item ${currentTab === 'clientes' ? 'active' : ''}`}
          onClick={() => onChangeTab('clientes')}
        >
          <i className="fa-solid fa-building-user"></i>
          <span className="bottom-nav-label">Clientes</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-item ${currentTab === 'maleta' ? 'active' : ''}`}
          onClick={() => onChangeTab('maleta')}
        >
          <i className="fa-solid fa-briefcase"></i>
          <span className="bottom-nav-label">Maleta</span>
          {counts.maletaAlertas > 0 && (
            <span className="bottom-nav-badge bottom-nav-badge--danger">
              {counts.maletaAlertas}
            </span>
          )}
        </button>
      </nav>
    </>
  );
}
