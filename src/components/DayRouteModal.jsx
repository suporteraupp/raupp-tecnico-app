import React, { useMemo, useState } from 'react';
import {
  MAX_MAPS_ROUTE_STOPS,
  extractOsRouteStop,
  sortRouteStops,
  buildGoogleMapsRouteUrl
} from '../domain/chamados/routeBuilder';

const SCOPE_OPTIONS = [
  { id: 'todos', label: 'Todos ativos' },
  { id: 'em_curso', label: 'Só Em Curso' },
  { id: 'abertos', label: 'Só Abertos' }
];

export function DayRouteModal({
  abertos = [],
  emCurso = [],
  selectedCity = '',
  onClose
}) {
  const [scope, setScope] = useState('todos');
  const [useCurrentLocation, setUseCurrentLocation] = useState(true);

  const allStops = useMemo(() => {
    const merged = [...emCurso, ...abertos];
    const seen = new Set();
    const list = [];
    merged.forEach((os) => {
      const id = String(os?.id_os_chamados || '');
      if (!id || seen.has(id)) return;
      seen.add(id);
      list.push(extractOsRouteStop(os));
    });
    return sortRouteStops(list);
  }, [abertos, emCurso]);

  const initialOrderIds = useMemo(
    () => allStops.filter((s) => s.hasAddress).map((s) => s.osId),
    [allStops]
  );

  const [orderedIds, setOrderedIds] = useState(() => initialOrderIds);
  const [selectedIds, setSelectedIds] = useState(() =>
    new Set(initialOrderIds.slice(0, MAX_MAPS_ROUTE_STOPS))
  );

  const stopsById = useMemo(() => {
    const map = new Map();
    allStops.forEach((s) => map.set(s.osId, s));
    return map;
  }, [allStops]);

  const visibleWithAddress = useMemo(() => {
    const ordered = orderedIds
      .map((id) => stopsById.get(id))
      .filter(Boolean);
    const missingFromOrder = allStops.filter(
      (s) => s.hasAddress && !orderedIds.includes(s.osId)
    );
    const combined = [...ordered, ...missingFromOrder];

    return combined.filter((s) => {
      if (scope === 'em_curso') return s.isInProgress;
      if (scope === 'abertos') return !s.isInProgress;
      return true;
    });
  }, [orderedIds, stopsById, allStops, scope]);

  const visibleWithoutAddress = useMemo(() => {
    return allStops.filter((s) => {
      if (s.hasAddress) return false;
      if (scope === 'em_curso') return s.isInProgress;
      if (scope === 'abertos') return !s.isInProgress;
      return true;
    });
  }, [allStops, scope]);

  const selectedStopsInOrder = useMemo(
    () => visibleWithAddress.filter((s) => selectedIds.has(s.osId)),
    [visibleWithAddress, selectedIds]
  );

  const overLimit = selectedStopsInOrder.length > MAX_MAPS_ROUTE_STOPS;

  const routeUrl = useMemo(
    () => buildGoogleMapsRouteUrl(selectedStopsInOrder, { useCurrentLocation }),
    [selectedStopsInOrder, useCurrentLocation]
  );

  const toggleStop = (osId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(osId)) {
        next.delete(osId);
      } else {
        next.add(osId);
      }
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(visibleWithAddress.slice(0, MAX_MAPS_ROUTE_STOPS).map((s) => s.osId)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const moveStop = (osId, direction) => {
    const visibleIds = visibleWithAddress.map((s) => s.osId);
    const idx = visibleIds.indexOf(osId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= visibleIds.length) return;

    const swapWithId = visibleIds[targetIdx];
    setOrderedIds((prev) => {
      const base = prev.length > 0 ? [...prev] : initialOrderIds;
      const a = base.indexOf(osId);
      const b = base.indexOf(swapWithId);
      if (a === -1 || b === -1) return base;
      const copy = [...base];
      [copy[a], copy[b]] = [copy[b], copy[a]];
      return copy;
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-sheet"
        style={{ maxWidth: '540px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-sheet-header">
          <div className="modal-sheet-handle" aria-hidden="true"></div>
          <div className="modal-title-row" style={{ marginBottom: '6px' }}>
            <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-route" style={{ color: 'var(--accent-text)' }}></i>
              Rota do Dia {selectedCity ? `· ${selectedCity}` : ''}
            </h3>
            <button
              type="button"
              className="modal-close-icon"
              onClick={onClose}
              aria-label="Fechar"
            >
              &times;
            </button>
          </div>

          <div className="segmented-control" role="tablist" aria-label="Filtro de chamados na rota">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={scope === opt.id}
                className={`segmented-btn ${scope === opt.id ? 'active' : ''}`}
                onClick={() => setScope(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="modal-body-scroll">
          {/* Opção de partida via GPS */}
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'var(--bg-surface-sub)',
              border: '1px solid var(--border-subtle)',
              marginBottom: '12px',
              cursor: 'pointer'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
              <i className="fa-solid fa-location-crosshairs" style={{ color: 'var(--accent-text)', fontSize: '0.95rem' }}></i>
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Partir da minha localização atual
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  {useCurrentLocation
                    ? 'O Google Maps inicia o trajeto do seu GPS atual'
                    : 'O trajeto começa no 1º cliente selecionado'}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={useCurrentLocation}
              onChange={(e) => setUseCurrentLocation(e.target.checked)}
              style={{ width: '18px', height: '18px', accentColor: 'var(--raupp-blue-primary)', flexShrink: 0 }}
            />
          </label>

          {/* Barra de seleção rápida */}
          {visibleWithAddress.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                marginBottom: '10px',
                fontSize: '0.78rem',
                color: 'var(--text-secondary)'
              }}
            >
              <span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedStopsInOrder.length}</strong> de{' '}
                {visibleWithAddress.length} parada(s) selecionada(s)
              </span>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={selectAllVisible}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent-text)',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    padding: '4px 2px'
                  }}
                >
                  Selecionar até {MAX_MAPS_ROUTE_STOPS}
                </button>
                {selectedStopsInOrder.length > 0 && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      fontWeight: 600,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      padding: '4px 2px'
                    }}
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>
          )}

          {overLimit && (
            <div
              style={{
                background: 'var(--warn-bg)',
                border: '1px solid var(--warn-border)',
                color: 'var(--warn-text)',
                borderRadius: '10px',
                padding: '9px 12px',
                fontSize: '0.78rem',
                marginBottom: '10px',
                lineHeight: 1.4
              }}
            >
              <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '6px' }}></i>
              O Google Maps aceita até <strong>{MAX_MAPS_ROUTE_STOPS} paradas</strong> por rota. Serão enviadas as {MAX_MAPS_ROUTE_STOPS} primeiras marcadas.
            </div>
          )}

          {visibleWithAddress.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '32px 16px',
                color: 'var(--text-secondary)',
                background: 'var(--bg-surface-sub)',
                borderRadius: '12px',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <i className="fa-solid fa-map-location-dot fa-2x" style={{ opacity: 0.5, marginBottom: '10px' }}></i>
              <p style={{ margin: 0, fontWeight: 500 }}>
                Nenhum chamado com endereço cadastrado neste filtro.
              </p>
            </div>
          ) : (
            <div className="route-stops-list">
              {visibleWithAddress.map((stop, idx) => {
                const isSelected = selectedIds.has(stop.osId);
                const selectedOrderNum = isSelected
                  ? selectedStopsInOrder.findIndex((s) => s.osId === stop.osId) + 1
                  : null;
                const exceedsCap = selectedOrderNum != null && selectedOrderNum > MAX_MAPS_ROUTE_STOPS;

                return (
                  <div
                    key={stop.osId}
                    className={`route-stop-item ${isSelected ? 'selected' : ''} ${exceedsCap ? 'capped' : ''}`}
                  >
                    <label className="route-stop-check">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleStop(stop.osId)}
                      />
                      <span className="route-stop-order">
                        {selectedOrderNum != null ? selectedOrderNum : '—'}
                      </span>
                    </label>

                    <div className="route-stop-info" onClick={() => toggleStop(stop.osId)}>
                      <div className="route-stop-meta">
                        <span className="os-num-label">{stop.numeroOs}</span>
                        <span className="meta-sep" aria-hidden="true">·</span>
                        <span
                          style={{
                            color: stop.isInProgress ? 'var(--warn-text)' : 'var(--accent-text)',
                            fontWeight: 700
                          }}
                        >
                          {stop.isInProgress ? 'Em Curso' : 'Aberto'}
                        </span>
                        {(stop.priorityKey === 'urgente' || stop.priorityKey === 'alta') && (
                          <>
                            <span className="meta-sep" aria-hidden="true">·</span>
                            <span className={`prio-text prio-text--${stop.priorityKey}`}>
                              {stop.priorityLabel}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="route-stop-client">{stop.clientName}</div>
                      <div className="route-stop-address">
                        <i className="fa-solid fa-location-dot" style={{ marginRight: '5px', color: 'var(--accent-text)' }}></i>
                        {stop.displayAddress}
                      </div>
                    </div>

                    <div className="route-stop-reorder">
                      <button
                        type="button"
                        className="route-move-btn"
                        onClick={() => moveStop(stop.osId, -1)}
                        disabled={idx === 0}
                        aria-label={`Subir ${stop.clientName} na rota`}
                        title="Mover para cima"
                      >
                        <i className="fa-solid fa-chevron-up"></i>
                      </button>
                      <button
                        type="button"
                        className="route-move-btn"
                        onClick={() => moveStop(stop.osId, 1)}
                        disabled={idx === visibleWithAddress.length - 1}
                        aria-label={`Descer ${stop.clientName} na rota`}
                        title="Mover para baixo"
                      >
                        <i className="fa-solid fa-chevron-down"></i>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {visibleWithoutAddress.length > 0 && (
            <div
              style={{
                marginTop: '14px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'var(--bg-surface-soft)',
                border: '1px dashed var(--border-strong)',
                fontSize: '0.78rem',
                color: 'var(--text-secondary)'
              }}
            >
              <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                Sem endereço cadastrado ({visibleWithoutAddress.length}):
              </strong>
              {visibleWithoutAddress.map((s) => `${s.numeroOs} (${s.clientName})`).join(' · ')}
            </div>
          )}
        </div>

        <div className="modal-sticky-footer">
          <button
            type="button"
            className="btn-mobile btn-neutral"
            onClick={onClose}
            style={{ flex: 1 }}
          >
            Fechar
          </button>

          {routeUrl ? (
            <a
              href={routeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-mobile btn-start"
              style={{ flex: 2, textDecoration: 'none' }}
            >
              <i className="fa-solid fa-map-location-dot"></i>
              Abrir no Google Maps ({Math.min(selectedStopsInOrder.length, MAX_MAPS_ROUTE_STOPS)})
            </a>
          ) : (
            <button
              type="button"
              className="btn-mobile btn-start"
              disabled
              style={{ flex: 2, opacity: 0.5 }}
            >
              <i className="fa-solid fa-map-location-dot"></i>
              Selecione ao menos 1 parada
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
