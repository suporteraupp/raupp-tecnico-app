import React from 'react';

export function CityFilter({ selectedCity, onSelectCity, cities }) {
  if (!cities || cities.length === 0) return null;

  const totalCount = cities.reduce((acc, c) => acc + c.count, 0);

  return (
    <div className="filter-strip" role="region" aria-label="Filtro por cidade">
      <span className="filter-strip-label">
        <i className="fa-solid fa-location-dot"></i>
        Cidade:
      </span>

      <button
        type="button"
        onClick={() => onSelectCity('')}
        className={`filter-btn ${selectedCity === '' ? 'active' : ''}`}
      >
        <span>Todas</span>
        <span className="filter-btn-count">{totalCount}</span>
      </button>

      {cities.map((item) => {
        const isActive = selectedCity.toLowerCase() === item.name.toLowerCase();
        return (
          <button
            type="button"
            key={item.name}
            onClick={() => onSelectCity(isActive ? '' : item.name)}
            className={`filter-btn ${isActive ? 'active' : ''}`}
          >
            <span>{item.name}</span>
            <span className="filter-btn-count">{item.count}</span>
          </button>
        );
      })}

      {selectedCity && (
        <button
          type="button"
          onClick={() => onSelectCity('')}
          className="filter-btn filter-btn-clear"
        >
          <i className="fa-solid fa-xmark"></i>
          Limpar
        </button>
      )}
    </div>
  );
}
