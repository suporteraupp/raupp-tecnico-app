import React, { useMemo, useState } from 'react';

export function EquipmentSwapSection({
  enabled,
  onToggleEnabled,
  printerInfo,
  availableEquipments,
  reservedRemessaItems = [],
  onSelectReservedItem,
  loadingEquipments,
  swapData,
  onChangeSwapData,
  disabled = false
}) {
  const [searchEq, setSearchEq] = useState('');

  const reservedIds = useMemo(
    () => new Set(reservedRemessaItems.map((r) => String(r.equip.id))),
    [reservedRemessaItems]
  );

  const filteredReserved = useMemo(() => {
    const term = searchEq.trim().toLowerCase();
    if (!term) return reservedRemessaItems;
    return reservedRemessaItems.filter((r) => {
      const eq = r.equip;
      const hay = `${r.remessaCodigo} ${eq.nome} ${eq.patrimonio} ${eq.numeroSerie} ${eq.marca} ${eq.modelo}`.toLowerCase();
      return hay.includes(term);
    });
  }, [reservedRemessaItems, searchEq]);

  const filteredEquipments = useMemo(() => {
    const term = searchEq.trim().toLowerCase();
    const base = availableEquipments.filter((eq) => !reservedIds.has(String(eq.id)));
    if (!term) return base;
    return base.filter((eq) => {
      const hay = `${eq.nome} ${eq.patrimonio} ${eq.numeroSerie} ${eq.marca} ${eq.modelo}`.toLowerCase();
      return hay.includes(term);
    });
  }, [availableEquipments, reservedIds, searchEq]);

  const selectedEquip = useMemo(() => {
    const fromReserved = reservedRemessaItems.find(
      (r) => String(r.equip.id) === String(swapData.novoEquipamentoId)
    );
    if (fromReserved) return fromReserved.equip;
    return availableEquipments.find((eq) => String(eq.id) === String(swapData.novoEquipamentoId)) || null;
  }, [reservedRemessaItems, availableEquipments, swapData.novoEquipamentoId]);

  const updateField = (field, value) => {
    onChangeSwapData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div
      className="sheet-section-box"
      style={{
        background: enabled ? 'var(--accent-soft)' : 'var(--bg-surface-sub)',
        borderColor: enabled ? 'var(--accent-border)' : 'var(--border-subtle)'
      }}
    >
      <label
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          cursor: disabled ? 'default' : 'pointer',
          userSelect: 'none'
        }}
      >
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggleEnabled(e.target.checked)}
          disabled={disabled}
          style={{
            width: '20px',
            height: '20px',
            marginTop: '2px',
            accentColor: 'var(--raupp-blue-primary)',
            cursor: 'pointer',
            flexShrink: 0
          }}
        />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            <i className="fa-solid fa-right-left" style={{ color: 'var(--accent-text)' }}></i>
            Houve troca de equipamento neste atendimento
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.35 }}>
            Substitui a impressora ativa no cliente, atualiza o contrato e registra retirada/instalação no histórico.
          </div>
        </div>
      </label>

      {reservedRemessaItems.length > 0 && (
        <div
          style={{
            marginTop: '10px',
            background: 'var(--warn-bg)',
            border: '1px solid var(--warn-border)',
            borderRadius: '10px',
            padding: '10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--warn-text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <i className="fa-solid fa-truck-ramp-box"></i>
            Remessa reservada para este cliente ({reservedRemessaItems.length})
          </div>
          {reservedRemessaItems.map((resItem) => {
            const isSelected =
              enabled &&
              String(swapData.remessaItemId || '') === String(resItem.remessaItemId) &&
              String(swapData.novoEquipamentoId || '') === String(resItem.equip.id);
            return (
              <div
                key={`${resItem.remessaId}-${resItem.remessaItemId}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                  background: 'var(--bg-card)',
                  border: `1px solid ${isSelected ? 'var(--ok-border)' : 'var(--border-subtle)'}`,
                  borderRadius: '10px',
                  padding: '8px 10px'
                }}
              >
                <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    <span style={{ color: 'var(--warn-text)' }}>{resItem.remessaCodigo}</span> · {resItem.equip.fullLabel}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    {resItem.matchesOsEquip ? 'Reservada para substituir esta máquina' : 'Reservada para este cliente'}
                    {resItem.enderecoIp ? ` · IP ${resItem.enderecoIp}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectReservedItem && onSelectReservedItem(resItem)}
                  className={`btn-mobile btn-mobile--compact ${isSelected ? 'btn-wats' : 'btn-warn-soft'}`}
                >
                  <i className={`fa-solid ${isSelected ? 'fa-circle-check' : 'fa-bolt'}`}></i>
                  {isSelected ? 'Reserva selecionada' : 'Usar reserva'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {enabled && (
        <div
          style={{
            marginTop: '12px',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          {/* Bloco 1: Máquina Retirada */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--raupp-orange)' }}>
              <i className="fa-solid fa-arrow-up-from-bracket" style={{ marginRight: '5px' }}></i>
              1. Equipamento Retirado
            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-body)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>{printerInfo?.fullPrinterName || 'Equipamento da OS'}</strong>
              {printerInfo?.numSerie && (
                <span style={{ color: 'var(--text-secondary)' }}> · Série {printerInfo.numSerie}</span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ flex: '2 1 180px' }}>
                <label className="form-label-styled" style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
                  Destino da máquina retirada
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { id: 'Em Manutenção', label: 'Em Manutenção', icon: 'fa-screwdriver-wrench' },
                    { id: 'Disponível', label: 'Estoque (Disp.)', icon: 'fa-warehouse' }
                  ].map((opt) => {
                    const active = swapData.destinoAntigo === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => updateField('destinoAntigo', opt.id)}
                        className={`btn-mobile btn-mobile--compact ${active ? 'btn-warn-soft' : 'btn-neutral'}`}
                        style={{ flex: 1 }}
                      >
                        <i className={`fa-solid ${opt.icon}`}></i>
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ flex: '1 1 110px' }}>
                <label className="form-label-styled" style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
                  Contador Retirada
                </label>
                <input
                  type="number"
                  className="input-styled"
                  placeholder="Ex: 78836"
                  value={swapData.contadorRetirada}
                  onChange={(e) => updateField('contadorRetirada', e.target.value)}
                  min="0"
                  disabled={disabled}
                />
              </div>
            </div>
          </div>

          {/* Bloco 2: Máquina Substituta */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--ok-border)',
              borderRadius: '12px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ok-text)' }}>
                <i className="fa-solid fa-arrow-down-to-bracket" style={{ marginRight: '5px' }}></i>
                2. Equipamento Substituto *
              </span>
              <span className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                {loadingEquipments
                  ? 'Carregando...'
                  : `${filteredReserved.length + filteredEquipments.length} opção(ões)`}
              </span>
            </div>

            <input
              type="text"
              className="input-styled"
              placeholder="Filtrar disponível/reservada por patrimônio, série ou modelo..."
              value={searchEq}
              onChange={(e) => setSearchEq(e.target.value)}
              disabled={disabled || loadingEquipments}
            />

            <select
              className="input-styled"
              value={swapData.novoEquipamentoId}
              onChange={(e) => {
                const nextId = e.target.value;
                const matchedReserved = reservedRemessaItems.find(
                  (r) => String(r.equip.id) === String(nextId)
                );
                if (matchedReserved && onSelectReservedItem) {
                  onSelectReservedItem(matchedReserved);
                  return;
                }
                const found = availableEquipments.find((eq) => String(eq.id) === String(nextId));
                onChangeSwapData((prev) => ({
                  ...prev,
                  novoEquipamentoId: nextId,
                  remessaId: null,
                  remessaItemId: null,
                  remessaCodigo: '',
                  contadorInstalacao:
                    prev.contadorInstalacao === '' && found?.contadorInicial
                      ? String(found.contadorInicial)
                      : prev.contadorInstalacao
                }));
              }}
              disabled={disabled || (loadingEquipments && filteredReserved.length === 0)}
            >
              <option value="">
                {loadingEquipments && filteredReserved.length === 0
                  ? '-- Carregando máquinas disponíveis --'
                  : `-- Selecionar impressora substituta (${filteredReserved.length + filteredEquipments.length}) --`}
              </option>
              {filteredReserved.length > 0 && (
                <optgroup label="Reservadas em Remessa para este cliente">
                  {filteredReserved.map((resItem) => (
                    <option key={`res-${resItem.equip.id}`} value={String(resItem.equip.id)}>
                      [{resItem.remessaCodigo}] {resItem.equip.fullLabel}
                    </option>
                  ))}
                </optgroup>
              )}
              {filteredEquipments.length > 0 && (
                <optgroup label="Estoque Disponível">
                  {filteredEquipments.map((eq) => (
                    <option key={eq.id} value={String(eq.id)}>
                      {eq.fullLabel}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            {selectedEquip && (
              <div style={{ fontSize: '0.76rem', color: 'var(--ok-text)', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-circle-check"></i>
                  Selecionada: <strong style={{ color: 'var(--text-primary)' }}>{selectedEquip.fullLabel}</strong>
                </div>
                {swapData.remessaCodigo && (
                  <div style={{ fontSize: '0.73rem', color: 'var(--warn-text)' }}>
                    <i className="fa-solid fa-link" style={{ marginRight: '5px' }}></i>
                    Vinculada à Remessa <strong>{swapData.remessaCodigo}</strong> — será baixada automaticamente ao concluir a OS.
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="form-label-styled" style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
                Tipo da Troca
              </label>
              <div style={{ display: 'flex', gap: '6px' }}>
                {[
                  { id: 'definitiva', label: 'Troca Definitiva' },
                  { id: 'provisoria', label: 'Provisória (Backup)' }
                ].map((opt) => {
                  const active = swapData.tipoTroca === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => updateField('tipoTroca', opt.id)}
                      className={`btn-mobile btn-mobile--compact ${active ? 'btn-wats' : 'btn-neutral'}`}
                      style={{ flex: 1 }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-row-responsive">
              <div className="form-group-field" style={{ marginBottom: 0 }}>
                <label className="form-label-styled" style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
                  Contador Inicial (Nova)
                </label>
                <input
                  type="number"
                  className="input-styled"
                  placeholder="Ex: 1200"
                  value={swapData.contadorInstalacao}
                  onChange={(e) => updateField('contadorInstalacao', e.target.value)}
                  min="0"
                  disabled={disabled}
                />
              </div>
              <div className="form-group-field" style={{ marginBottom: 0 }}>
                <label className="form-label-styled" style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
                  IP de Rede (opcional)
                </label>
                <input
                  type="text"
                  className="input-styled"
                  placeholder="Ex: 10.100.12.123"
                  value={swapData.enderecoIp}
                  onChange={(e) => updateField('enderecoIp', e.target.value)}
                  disabled={disabled}
                />
              </div>
            </div>

            <div className="form-group-field" style={{ marginBottom: 0 }}>
              <label className="form-label-styled" style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
                Setor / Local de Instalação (opcional)
              </label>
              <input
                type="text"
                className="input-styled"
                placeholder="Ex: Administrativo, Recepção, Financeiro..."
                value={swapData.setor}
                onChange={(e) => updateField('setor', e.target.value)}
                disabled={disabled}
              />
            </div>
          </div>

          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
            <i className="fa-solid fa-circle-info" style={{ color: 'var(--accent-text)', marginRight: '5px' }}></i>
            A nova impressora entra automaticamente no lugar da retirada no contrato do cliente, mantendo valores e franquias intactos.
          </div>
        </div>
      )}
    </div>
  );
}
