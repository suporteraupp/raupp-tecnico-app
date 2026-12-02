import React, { useState, useMemo } from 'react';
import { extractPartnerCities } from '../domain/parceiros/cityExtractor';

export function ClientList({ parceiros, loading, selectedCity }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const filteredParceiros = useMemo(() => {
    const selCity = (selectedCity || '').toLowerCase();
    const term = searchTerm.toLowerCase();

    return parceiros.filter((p) => {
      if (selCity) {
        const pCities = extractPartnerCities(p);
        const cityMatch = Array.from(pCities).some(c => c.toLowerCase().includes(selCity));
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

      return (
        nome.includes(term) ||
        fantasia.includes(term) ||
        doc.includes(term) ||
        cidade.includes(term) ||
        bairro.includes(term) ||
        locInfo.includes(term)
      );
    });
  }, [parceiros, selectedCity, searchTerm]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Busca limpa */}
      <div>
        <div className="search-field-wrap">
          <i className="fa-solid fa-magnifying-glass search-field-icon"></i>
          <input
            type="text"
            className="input-styled search-field-input"
            placeholder="Buscar cliente por nome, documento, bairro ou cidade..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="search-field-clear"
              aria-label="Limpar busca"
            >
              &times;
            </button>
          )}
        </div>
        <div style={{ marginTop: '6px', fontSize: '0.78rem', color: 'var(--text-muted)' }} className="tabular-nums">
          {filteredParceiros.length} de {parceiros.length} clientes
        </div>
      </div>

      {/* Lista */}
      {loading ? (
        <div className="state-placeholder">
          <i className="fa-solid fa-spinner fa-spin" style={{ color: 'var(--brand-blue)' }}></i>
          <p>Carregando cadastro de clientes...</p>
        </div>
      ) : filteredParceiros.length === 0 ? (
        <div className="state-placeholder">
          <i className="fa-solid fa-building"></i>
          <p>Nenhum cliente encontrado.</p>
        </div>
      ) : (
        <div className="client-cards-container">
          {filteredParceiros.map((p) => {
            const isExpanded = expandedId === p.id_parceiros;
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

            return (
              <article className="os-card" key={p.id_parceiros}>
                <div className="os-card-header">
                  <div className="meta-line">
                    <span className="meta-os-num">{p.tipo_pessoa || 'PJ'}</span>
                    {p.doc_principal && (
                      <>
                        <span className="meta-sep">·</span>
                        <span>{p.doc_principal}</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn-text-toggle"
                    onClick={() => toggleExpand(p.id_parceiros)}
                  >
                    <span>{isExpanded ? 'Recolher' : 'Detalhes'}</span>
                    <i className={`fa-solid ${isExpanded ? 'fa-chevron-up' : 'fa-chevron-down'}`}></i>
                  </button>
                </div>

                <h3 className="client-title">{p.nome_principal}</h3>

                {!isExpanded && endCid && (
                  <div className="card-detail-row">
                    <i className="fa-solid fa-location-dot"></i>
                    <span>{[endBairro, endCid ? `${endCid} - ${endUf}` : ''].filter(Boolean).join(', ')}</span>
                  </div>
                )}

                {isExpanded && (
                  <div className="card-expanded-area">
                    {p.nome_secundario && p.nome_secundario !== p.nome_principal && (
                      <div className="card-detail-row">
                        <i className="fa-solid fa-tag"></i>
                        <span>Fantasia: <strong>{p.nome_secundario}</strong></span>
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
                        <i className="fa-solid fa-user"></i>
                        <span>
                          <strong>{p.contato1_nome || 'Responsável'}</strong>
                          {p.contato1_fone ? ` · ${p.contato1_fone}` : ''}
                        </span>
                      </div>
                    )}

                    {localizacoes.length > 0 && (
                      <div style={{ paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                          Unidades ({localizacoes.length})
                        </span>
                        {localizacoes.map((loc) => {
                          const locAddr = [loc.end_logradouro, loc.end_numero, loc.end_bairro, loc.end_cidade].filter(Boolean).join(', ');
                          return (
                            <div key={loc.id_parceiros_localizacao} style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                              <strong style={{ color: 'var(--text-primary)' }}>{loc.nome_site || 'Unidade'}: </strong>
                              {locAddr || 'Endereço não informado'}
                              {loc.contato1_fone ? ` · ${loc.contato1_fone}` : ''}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {(enderecoCompleto || hasPhone) && (
                      <div className="actions-row">
                        {enderecoCompleto && (
                          <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-mobile btn-maps">
                            <i className="fa-solid fa-map-location-dot"></i>
                            Maps
                          </a>
                        )}

                        {hasPhone && (
                          <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" className="btn-mobile btn-wats">
                            <i className="fa-brands fa-whatsapp"></i>
                            WhatsApp
                          </a>
                        )}
                      </div>
                    )}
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
