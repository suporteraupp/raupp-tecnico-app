import React from 'react';

export function TabNav({ currentTab, onChangeTab, counts }) {
  return (
    <nav className="tab-navigation" aria-label="Navegação principal">
      <button
        type="button"
        className={`tab-button ${currentTab === 'aberto' ? 'active' : ''}`}
        onClick={() => onChangeTab('aberto')}
      >
        <i className="fa-solid fa-clock-rotate-left"></i>
        <span>Abertos</span>
        <span className="tab-count">{counts.abertos}</span>
      </button>

      <button
        type="button"
        className={`tab-button ${currentTab === 'em_atendimento' ? 'active' : ''}`}
        onClick={() => onChangeTab('em_atendimento')}
      >
        <i className="fa-solid fa-wrench"></i>
        <span>Em Curso</span>
        <span className="tab-count">{counts.emCurso}</span>
      </button>

      <button
        type="button"
        className={`tab-button ${currentTab === 'concluido' ? 'active' : ''}`}
        onClick={() => onChangeTab('concluido')}
      >
        <i className="fa-solid fa-circle-check"></i>
        <span>Fechados</span>
        <span className="tab-count">{counts.concluidos}</span>
      </button>

      <button
        type="button"
        className={`tab-button ${currentTab === 'clientes' ? 'active' : ''}`}
        onClick={() => onChangeTab('clientes')}
      >
        <i className="fa-solid fa-building"></i>
        <span>Clientes</span>
        <span className="tab-count">{counts.clientes || 0}</span>
      </button>

      <button
        type="button"
        className={`tab-button ${currentTab === 'maleta' ? 'active' : ''}`}
        onClick={() => onChangeTab('maleta')}
      >
        <i className="fa-solid fa-briefcase"></i>
        <span>Maleta</span>
        {counts.maletaAlertas > 0 ? (
          <span className="tab-count tab-count-alert" title="Itens em alerta de estoque">
            {counts.maletaAlertas}
          </span>
        ) : (
          <span className="tab-count">{counts.maletaTotal || 0}</span>
        )}
      </button>
    </nav>
  );
}
