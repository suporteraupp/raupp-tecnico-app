import React from 'react';
import { normalizeCityKey } from '../domain/parceiros/cityExtractor';

export function CityFilter({ selectedCity, onSelectCity, cities, totalCount }) {
  if (!cities || cities.length === 0) return null;
  const displayTotal = typeof totalCount === 'number'
    ? totalCount
    : cities.reduce((acc, c) => acc + c.count, 0);
  const selectedKey = normalizeCityKey(selectedCity);

  return (
    <div className="city-filter-strip" role="region" aria-label="Filtro por cidade">
      <i className="fa-solid fa-location-dot city-filter-icon" aria-hidden="true"></i>

      <div className="city-filter-scroll">
        <button
          type="button"
          onClick={() => onSelectCity('')}
          className={`city-chip-btn ${selectedCity === '' ? 'active' : ''}`}
        >
          <span>Todas</span>
          <span className="city-chip-count">{displayTotal}</span>
        </button>

        {cities.map((item) => {
          const isActive = selectedKey !== '' && selectedKey === normalizeCityKey(item.name);
          return (
            <button
              key={item.name}
              type="button"
              onClick={() => onSelectCity(isActive ? '' : item.name)}
              className={`city-chip-btn ${isActive ? 'active' : ''}`}
            >
              <span>{item.name}</span>
              <span className="city-chip-count">{item.count}</span>
            </button>
          );
        })}
      </div>

      {selectedCity && (
        <button
          type="button"
          onClick={() => onSelectCity('')}
          className="city-clear-btn"
          title="Limpar filtro de cidade"
        >
          <i className="fa-solid fa-xmark"></i> Limpar
        </button>
      )}
    </div>
  );
}
