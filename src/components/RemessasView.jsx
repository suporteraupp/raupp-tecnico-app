import React, { useMemo, useState } from 'react';
import { extractPartnerCities, normalizeCityKey } from '../domain/parceiros/cityExtractor';
import { NovaRemessaModal } from './remessas/NovaRemessaModal';
import { ConfirmarEntregaModal } from './remessas/ConfirmarEntregaModal';
import { CancelarRemessaModal } from './remessas/CancelarRemessaModal';

const STATUS_TABS = [
  { id: 'ativa', label: 'Ativas', icon: 'fa-clock' },
  { id: 'concluida', label: 'Concluídas', icon: 'fa-circle-check' },
  { id: 'cancelada', label: 'Canceladas', icon: 'fa-ban' }
];

function formatDateBr(raw) {
  if (!raw) return '';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(raw));
  const d = new Date(dateOnly ? `${raw}T12:00:00` : raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getStatusColor(group) {
  if (group === 'concluida') return 'var(--ok-text)';
  if (group === 'cancelada') return 'var(--danger-text)';
  return 'var(--warn-text)';
}

export function RemessasView({
  remessas = [],
  loading = false,
  parceiros = [],
  selectedCity = '',
  tecnicoNome = '',
  usuarioId = null,
  onCreateRemessa,
  onConfirmRemessaItem,
  onCancelRemessa,
  showToast
}) {
  const [statusFilter, setStatusFilter] = useState('ativa');
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [deliveryTarget, setDeliveryTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const cityFiltered = useMemo(() => {
    const selCityKey = normalizeCityKey(selectedCity);
    if (!selCityKey) return remessas;
    return remessas.filter((rem) => {
      if (rem.localizacao?.end_cidade && normalizeCityKey(rem.localizacao.end_cidade) === selCityKey) {
        return true;
      }
      if (rem.parceiro) {
        const pCities = extractPartnerCities(rem.parceiro);
        return Array.from(pCities).some((c) => normalizeCityKey(c) === selCityKey);
      }
      return false;
    });
  }, [remessas, selectedCity]);

  const counts = useMemo(() => {
    const c = { ativa: 0, concluida: 0, cancelada: 0 };
    cityFiltered.forEach((r) => {
      if (c[r.statusGroup] !== undefined) c[r.statusGroup] += 1;
    });
    return c;
  }, [cityFiltered]);

  const filteredList = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return cityFiltered.filter((rem) => {
      if (rem.statusGroup !== statusFilter) return false;
      if (!term) return true;
      const itemsText = (rem.itens || [])
        .map(
          (it) =>
            `${it.equipamentoNovo?.fullLabel || ''} ${it.equipamentoAntigo?.fullLabel || ''} ${it.endereco_ip || ''}`
        )
        .join(' ');
      const hay = `${rem.codigo || ''} ${rem.status || ''} ${rem.parceiro?.nome_principal || ''} ${rem.localizacao?.nome_site || ''} ${rem.localizacao?.end_cidade || rem.parceiro?.end_cidade || ''} ${rem.observacoes || ''} ${itemsText}`.toLowerCase();
      return hay.includes(term);
    });
  }, [cityFiltered, statusFilter, searchTerm]);

  return (
    <div className="page-section-wrapper">
      {/* Barra Superior: Título, Nova Reserva, Busca e Status */}
      <div className="os-card" style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-truck-ramp-box" style={{ color: 'var(--accent-text)', fontSize: '1.05rem' }}></i>
            <div>
              <h2 style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Remessas &amp; Reservas
              </h2>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Reserve máquinas antes da visita e confirme a entrega ou troca no cliente
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-mobile btn-start btn-mobile--compact"
            onClick={() => setShowCreateModal(true)}
          >
            <i className="fa-solid fa-plus"></i> Nova Remessa
          </button>
        </div>

        <div className="search-input-box" style={{ marginBottom: '10px' }}>
          <i className="fa-solid fa-magnifying-glass search-input-icon" aria-hidden="true"></i>
          <input
            type="text"
            className="input-styled search-input-field"
            placeholder="Buscar por código, cliente, cidade, patrimônio ou série..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="search-clear-btn"
              aria-label="Limpar busca de remessas"
            >
              &times;
            </button>
          )}
        </div>

        <div className="segmented-control" role="tablist" aria-label="Status das remessas">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`segmented-btn ${active ? 'active' : ''}`}
              >
                <i className={`fa-solid ${tab.icon}`}></i>
                <span>{tab.label}</span>
                <span className="segmented-count">{counts[tab.id]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista de Remessas (2 colunas no desktop) */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-secondary)' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: 'var(--raupp-blue-primary)' }}></i>
          <p style={{ marginTop: '12px', fontWeight: 500 }}>Carregando remessas e reservas...</p>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="closed-os-empty">
          <i className="fa-solid fa-truck-ramp-box" style={{ color: 'var(--accent-text)' }}></i>
          <p>
            {searchTerm
              ? 'Nenhuma remessa encontrada para esta busca.'
              : statusFilter === 'ativa'
              ? 'Nenhuma remessa ou reserva pendente no momento.'
              : statusFilter === 'concluida'
              ? 'Nenhuma remessa concluída encontrada.'
              : 'Nenhuma remessa cancelada.'}
          </p>
        </div>
      ) : (
        <div className="remessas-cards-grid">
          {filteredList.map((rem) => {
            const loc = rem.localizacao || {};
            const parc = rem.parceiro || {};
            const clienteNome = parc.nome_principal || 'Cliente não informado';
            const cidade = loc.end_cidade || parc.end_cidade || '';
            const unidade = loc.nome_site || '';
            const endLog = loc.end_logradouro || parc.end_logradouro || '';
            const endNum = loc.end_numero || parc.end_numero || '';
            const endBairro = loc.end_bairro || parc.end_bairro || '';
            const endereco = [endLog ? `${endLog}${endNum ? `, ${endNum}` : ''}` : '', endBairro, cidade]
              .filter(Boolean)
              .join(' - ');

            const foneRaw = loc.contato1_fone || parc.contato1_fone || '';
            const foneClean = String(foneRaw).replace(/\D/g, '');
            const hasPhone = foneClean.length >= 8;
            const waNumber = foneClean.startsWith('55') && foneClean.length >= 12 ? foneClean : `55${foneClean}`;
            const statusColor = getStatusColor(rem.statusGroup);

            return (
              <article key={rem.id_remessa} className="os-card">
                {/* Cabeçalho com metadados unboxed limpos */}
                <div className="os-card-top">
                  <div className="meta-inline-row">
                    <span className="os-num-label">{rem.codigo || `REM #${rem.id_remessa}`}</span>
                    <span className="meta-sep" aria-hidden="true">·</span>
                    <span style={{ fontWeight: 700, color: statusColor }}>
                      {rem.status || 'Reservada'}
                    </span>
                    <span className="meta-sep" aria-hidden="true">·</span>
                    <span style={{ fontWeight: 600, color: rem.isTroca ? 'var(--raupp-orange)' : 'var(--accent-text)' }}>
                      {rem.isTroca ? 'Troca' : 'Instalação'}
                    </span>
                  </div>

                  <span className="tabular-nums" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatDateBr(rem.data_envio || rem.created_at)}
                  </span>
                </div>

                {/* Cliente e Local */}
                <h3 className="client-title" style={{ marginBottom: '4px' }}>
                  {clienteNome}
                  {cidade && <span style={{ color: 'var(--text-secondary)', fontWeight: 500, fontSize: '0.84rem' }}> · {cidade}</span>}
                </h3>

                {(unidade || rem.contrato?.numero_contrato) && (
                  <div className="meta-inline-row" style={{ marginBottom: '10px' }}>
                    {unidade && (
                      <span>
                        <i className="fa-solid fa-location-dot" style={{ color: 'var(--accent-text)', marginRight: '4px' }}></i>
                        {unidade}
                      </span>
                    )}
                    {unidade && rem.contrato?.numero_contrato && <span className="meta-sep">·</span>}
                    {rem.contrato?.numero_contrato && (
                      <span>Contrato {rem.contrato.numero_contrato}</span>
                    )}
                  </div>
                )}

                {/* Itens da Remessa */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                  {rem.itens.length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                      Nenhum equipamento vinculado a esta remessa.
                    </div>
                  ) : (
                    rem.itens.map((it) => {
                      const isPending = it.statusGroup === 'ativa';
                      return (
                        <div
                          key={it.id_remessa_item}
                          style={{
                            background: 'var(--bg-surface-sub)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '12px',
                            padding: '10px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 180px', minWidth: 0 }}>
                              <div style={{ fontSize: '0.82rem', color: 'var(--text-body)' }}>
                                <span style={{ color: 'var(--ok-text)', fontWeight: 700, marginRight: '5px' }}>
                                  <i className="fa-solid fa-arrow-down-to-bracket"></i> Envia:
                                </span>
                                <strong style={{ color: 'var(--text-primary)' }}>
                                  {it.equipamentoNovo?.fullLabel || `Equipamento #${it.equipamento_novo_id}`}
                                </strong>
                              </div>

                              {it.equipamento_antigo_id && (
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-body)' }}>
                                  <span style={{ color: 'var(--raupp-orange)', fontWeight: 700, marginRight: '5px' }}>
                                    <i className="fa-solid fa-arrow-up-from-bracket"></i> Retira:
                                  </span>
                                  <strong style={{ color: 'var(--text-primary)' }}>
                                    {it.equipamentoAntigo?.fullLabel || `Equipamento #${it.equipamento_antigo_id}`}
                                  </strong>
                                  {it.destino_antigo && (
                                    <span style={{ color: 'var(--text-secondary)' }}> → {it.destino_antigo}</span>
                                  )}
                                </div>
                              )}

                              {(it.endereco_ip || it.contador_inicial_novo > 0 || it.contador_final_antigo > 0) && (
                                <div className="meta-inline-row" style={{ fontSize: '0.74rem' }}>
                                  {it.endereco_ip && <span>IP: <strong style={{ color: 'var(--text-primary)' }}>{it.endereco_ip}</strong></span>}
                                  {it.contador_inicial_novo > 0 && <span>Cont. inicial: {it.contador_inicial_novo}</span>}
                                  {it.contador_final_antigo > 0 && <span>Cont. retirada: {it.contador_final_antigo}</span>}
                                </div>
                              )}
                            </div>

                            {isPending && rem.statusGroup === 'ativa' && (
                              <button
                                type="button"
                                className="btn-mobile btn-complete btn-mobile--compact"
                                onClick={() => setDeliveryTarget({ remessa: rem, item: it })}
                              >
                                <i className="fa-solid fa-check"></i> Confirmar Entrega
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {rem.observacoes && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '8px', whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>
                    <strong style={{ color: 'var(--text-body)' }}>Obs.:</strong> {rem.observacoes}
                  </div>
                )}

                {/* Rodapé de Ações */}
                <div
                  className="card-divider"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
                >
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {endereco && (
                      <a
                        href={`https://maps.google.com/?q=${encodeURIComponent(endereco)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-mobile btn-maps btn-mobile--compact"
                      >
                        <i className="fa-solid fa-map-location-dot"></i> Maps
                      </a>
                    )}
                    {hasPhone && (
                      <a
                        href={`https://wa.me/${waNumber}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-mobile btn-wats btn-mobile--compact"
                      >
                        <i className="fa-brands fa-whatsapp"></i> WhatsApp
                      </a>
                    )}
                  </div>

                  {rem.statusGroup === 'ativa' && (
                    <button
                      type="button"
                      className="btn-mobile btn-danger-soft btn-mobile--compact"
                      onClick={() => setCancelTarget(rem)}
                    >
                      <i className="fa-solid fa-ban"></i> Cancelar Reserva
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modais */}
      {showCreateModal && (
        <NovaRemessaModal
          parceiros={parceiros}
          tecnicoNome={tecnicoNome}
          onClose={() => setShowCreateModal(false)}
          onCreate={onCreateRemessa}
          showToast={showToast}
        />
      )}

      {deliveryTarget && (
        <ConfirmarEntregaModal
          remessa={deliveryTarget.remessa}
          item={deliveryTarget.item}
          tecnicoNome={tecnicoNome}
          usuarioId={usuarioId}
          onClose={() => setDeliveryTarget(null)}
          onConfirm={onConfirmRemessaItem}
          showToast={showToast}
        />
      )}

      {cancelTarget && (
        <CancelarRemessaModal
          remessa={cancelTarget}
          tecnicoNome={tecnicoNome}
          onClose={() => setCancelTarget(null)}
          onConfirm={onCancelRemessa}
        />
      )}
    </div>
  );
}
