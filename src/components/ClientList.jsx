import React, { useState, useMemo } from 'react';
import { extractPartnerCities, normalizeCityKey } from '../domain/parceiros/cityExtractor';

export function ClientList({
  parceiros,
  loading,
  selectedCity,
  onOpenHistory,
  onRequestReturnEquipment,
  onRequestAssignEquipment
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const filteredParceiros = useMemo(() => {
    const selCityKey = normalizeCityKey(selectedCity);
    const term = searchTerm.trim().toLowerCase();

    return parceiros.filter((p) => {
      if (selCityKey) {
        const pCities = extractPartnerCities(p);
        const cityMatch = Array.from(pCities).some(c => normalizeCityKey(c) === selCityKey);
        if (!cityMatch) return false;
      }

      if (!term) return true;

      const nome = (p.nome_principal || '').toLowerCase();
      const fantasia = (p.nome_secundario || '').toLowerCase();
      const doc = (p.doc_principal || '').toLowerCase();
      const cidade = (p.end_cidade || p.cidade || '').toLowerCase();
      const bairro = (p.end_bairro || '').toLowerCase();
      const locInfo = Array.isArray(p.localizacoes)
        ? p.localizacoes.map((l) => `${l.nome_site || ''} ${l.end_cidade || l.cidade || ''} ${l.end_bairro || ''} ${l.end_logradouro || ''}`).join(' ').toLowerCase()
        : '';
      const eqInfo = Array.isArray(p.equipamentos)
        ? p.equipamentos.map((e) => `${e.nome || ''} ${e.patrimonio || ''} ${e.numero_serie || ''} ${e.departamento || ''} ${e.endereco_ip || ''}`).join(' ').toLowerCase()
        : '';

      return (
        nome.includes(term) ||
        fantasia.includes(term) ||
        doc.includes(term) ||
        cidade.includes(term) ||
        bairro.includes(term) ||
        locInfo.includes(term) ||
        eqInfo.includes(term)
      );
    });
  }, [parceiros, selectedCity, searchTerm]);

  return (
    <div className="page-section-wrapper">
      {/* Barra de Pesquisa alinhada aos cards */}
      <div className="os-card" style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <span className="form-label-styled" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <i className="fa-solid fa-building-user" style={{ color: 'var(--accent-text)' }}></i>
            Cadastro de Clientes
          </span>
          {onRequestReturnEquipment && (
            <button
              type="button"
              onClick={() => onRequestReturnEquipment(null)}
              className="btn-mobile btn-wats btn-mobile--compact"
            >
              <i className="fa-solid fa-warehouse"></i>
              Devolver Máquina p/ Estoque
            </button>
          )}
        </div>

        <div className="search-input-box">
          <i className="fa-solid fa-magnifying-glass search-input-icon" aria-hidden="true"></i>
          <input
            type="text"
            className="input-styled search-input-field"
            placeholder="Buscar cliente por nome, CNPJ/CPF, cidade, impressora ou série..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="search-clear-btn"
              aria-label="Limpar busca de clientes"
            >
              &times;
            </button>
          )}
        </div>

        <div className="tabular-nums" style={{ marginTop: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <span>Exibindo {filteredParceiros.length} de {parceiros.length} clientes</span>
          {searchTerm && <span>Filtro ativo: "{searchTerm}"</span>}
        </div>
      </div>

      {/* Lista de Clientes */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-secondary)' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: 'var(--raupp-blue-primary)' }}></i>
          <p style={{ marginTop: '12px', fontWeight: 500 }}>Carregando cadastro de clientes...</p>
        </div>
      ) : filteredParceiros.length === 0 ? (
        <div className="closed-os-empty">
          <i className="fa-solid fa-building-user" style={{ color: 'var(--accent-text)' }}></i>
          <p>Nenhum cliente encontrado.</p>
        </div>
      ) : (
        <div className="client-cards-container">
          {filteredParceiros.map((p, idx) => {
            const pKey = p.id_parceiros ?? p.id ?? idx;
            const isExpanded = expandedId === pKey;
            const foneClean = (p.contato1_fone || '').replace(/\D/g, '');
            const hasPhone = foneClean.length >= 8;
            const waNumber = foneClean.startsWith('55') && foneClean.length >= 12 ? foneClean : `55${foneClean}`;

            const endLog = p.end_logradouro || '';
            const endNum = p.end_numero || '';
            const endComp = p.end_complemento || '';
            const endBairro = p.end_bairro || '';
            const endCid = p.end_cidade || '';
            const endUf = p.end_uf || '';

            const partesEndereco = [
              endLog ? `${endLog}${endNum ? `, ${endNum}` : ''}` : '',
              endComp,
              endBairro,
              endCid ? `${endCid}${endUf ? ` - ${endUf}` : ''}` : ''
            ].filter(Boolean);

            const enderecoCompleto = partesEndereco.join(' - ');
            const mapsUrl = enderecoCompleto ? `https://maps.google.com/?q=${encodeURIComponent(enderecoCompleto)}` : '#';
            const localizacoes = p.localizacoes || [];
            const equipamentos = p.equipamentos || [];

            return (
              <article className="os-card" key={pKey}>
                <div className="os-card-top">
                  <div className="meta-inline-row">
                    <span style={{ fontWeight: 800, color: 'var(--accent-text)' }}>
                      {p.tipo_pessoa || 'PJ'}
                    </span>
                    {equipamentos.length > 0 && (
                      <>
                        <span className="meta-sep" aria-hidden="true">·</span>
                        <span style={{ fontWeight: 700, color: 'var(--ok-text)' }}>
                          {equipamentos.length} {equipamentos.length === 1 ? 'impressora' : 'impressoras'}
                        </span>
                      </>
                    )}
                    {p.doc_principal && (
                      <>
                        <span className="meta-sep" aria-hidden="true">·</span>
                        <span>{p.doc_principal}</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn-expand-toggle"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(pKey)}
                  >
                    <i className={`fa-solid ${isExpanded ? 'fa-chevron-up' : 'fa-chevron-down'}`}></i>
                    <span>{isExpanded ? 'Recolher' : 'Detalhes'}</span>
                  </button>
                </div>

                <h3 className="client-title" style={{ marginBottom: isExpanded ? '6px' : '4px' }}>
                  {p.nome_principal}
                </h3>

                {!isExpanded && endCid && (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    <i className="fa-solid fa-location-dot" style={{ marginRight: '5px', color: 'var(--accent-text)' }}></i>
                    {[endBairro, endCid ? `${endCid}${endUf ? ` - ${endUf}` : ''}` : ''].filter(Boolean).join(', ')}
                  </div>
                )}

                {isExpanded && (
                  <div className="card-divider" style={{ animation: 'fadeIn 0.18s ease-out' }}>
                    {p.nome_secundario && p.nome_secundario !== p.nome_principal && (
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                        Fantasia: <strong style={{ color: 'var(--text-primary)' }}>{p.nome_secundario}</strong>
                      </div>
                    )}

                    {enderecoCompleto && (
                      <div className="card-detail-row">
                        <i className="fa-solid fa-location-dot"></i>
                        <span>{enderecoCompleto}</span>
                      </div>
                    )}

                    {(p.contato1_nome || p.contato1_fone) && (
                      <div className="card-detail-row">
                        <i className="fa-solid fa-user-gear" style={{ color: 'var(--ok-text)' }}></i>
                        <span>
                          Contato: <strong style={{ color: 'var(--text-primary)' }}>{p.contato1_nome || 'Responsável'}</strong>{' '}
                          {p.contato1_fone ? `(${p.contato1_fone})` : ''}
                        </span>
                      </div>
                    )}

                    {/* Locais / Unidades */}
                    {localizacoes.length > 0 && (
                      <div className="card-divider">
                        <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--accent-text)', marginBottom: '6px' }}>
                          <i className="fa-solid fa-sitemap" style={{ marginRight: '5px' }}></i>
                          Locais / Unidades ({localizacoes.length})
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {localizacoes.map((loc, locIdx) => {
                            const locAddr = [loc.end_logradouro, loc.end_numero, loc.end_bairro, loc.end_cidade].filter(Boolean).join(', ');
                            return (
                              <div
                                key={loc.id_parceiros_localizacao ?? loc.id ?? locIdx}
                                style={{
                                  fontSize: '0.8rem',
                                  color: 'var(--text-body)',
                                  padding: '6px 0',
                                  borderBottom: locIdx < localizacoes.length - 1 ? '1px solid var(--border-subtle)' : 'none'
                                }}
                              >
                                <strong style={{ color: 'var(--text-primary)' }}>{loc.nome_site || 'Unidade'}:</strong>{' '}
                                {locAddr || 'Endereço não informado'}
                                {loc.contato1_fone && (
                                  <span style={{ color: 'var(--text-secondary)', marginLeft: '6px' }}>({loc.contato1_fone})</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Impressoras Instaladas */}
                    <div className="card-divider">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                        <strong style={{ fontSize: '0.78rem', color: 'var(--ok-text)' }}>
                          <i className="fa-solid fa-print" style={{ marginRight: '5px' }}></i>
                          Impressoras Instaladas ({equipamentos.length})
                        </strong>
                        {onRequestAssignEquipment && (
                          <button
                            type="button"
                            onClick={() => onRequestAssignEquipment(p)}
                            className="btn-mobile btn-call btn-mobile--compact"
                          >
                            <i className="fa-solid fa-plus"></i> Instalar / Retornar
                          </button>
                        )}
                      </div>

                      {equipamentos.length === 0 ? (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          Nenhuma impressora instalada vinculada a este cliente.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {equipamentos.map((eq) => (
                            <div
                              key={eq.id_equipamentos}
                              style={{
                                fontSize: '0.8rem',
                                color: 'var(--text-body)',
                                background: 'var(--bg-surface-sub)',
                                padding: '10px 12px',
                                borderRadius: '10px',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '10px',
                                flexWrap: 'wrap'
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: '1 1 170px' }}>
                                <strong style={{ color: 'var(--text-primary)' }}>{eq.nome}</strong>
                                <span className="tabular-nums" style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                                  {[
                                    eq.patrimonio ? `Pat. ${eq.patrimonio}` : '',
                                    eq.numero_serie ? `Série: ${eq.numero_serie}` : '',
                                    eq.departamento ? `Setor: ${eq.departamento}` : '',
                                    eq.endereco_ip ? `IP: ${eq.endereco_ip}` : ''
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || 'Sem dados adicionais'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                {onOpenHistory && (
                                  <button
                                    type="button"
                                    className="btn-mobile btn-call btn-mobile--compact"
                                    onClick={() => onOpenHistory(eq.id_equipamentos, eq.nome, eq.numero_serie)}
                                  >
                                    <i className="fa-solid fa-clock-rotate-left"></i> Histórico
                                  </button>
                                )}
                                {onRequestReturnEquipment && (
                                  <button
                                    type="button"
                                    className="btn-mobile btn-wats btn-mobile--compact"
                                    onClick={() =>
                                      onRequestReturnEquipment({
                                        id: eq.id_equipamentos,
                                        nome: eq.nome,
                                        fullLabel: `${eq.nome}${eq.patrimonio ? ` (Pat. ${eq.patrimonio})` : ''}${eq.numero_serie ? ` · Série ${eq.numero_serie}` : ''}`
                                      })
                                    }
                                  >
                                    <i className="fa-solid fa-warehouse"></i> Estoque
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="actions-grid" style={{ marginTop: '14px' }}>
                      {enderecoCompleto && (
                        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-mobile btn-maps">
                          <i className="fa-solid fa-map-location-dot"></i> Maps / Waze
                        </a>
                      )}

                      {hasPhone && (
                        <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" className="btn-mobile btn-wats">
                          <i className="fa-brands fa-whatsapp"></i> WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
