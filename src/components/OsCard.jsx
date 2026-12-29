import React, { useState } from 'react';
import { extractPrinterInfo } from '../domain/equipamentos/brandDetector';
import { parseClosedOsLaudo } from '../domain/chamados/laudoParser';
import { OsChecklistSummary } from './OsChecklistSummary';

const KNOWN_PRIO_CLASSES = new Set(['urgente', 'alta', 'normal', 'baixa']);

function getBrandStyle(brand = '') {
  const b = (brand || '').toLowerCase();
  if (b.includes('hp')) return { bg: '#0284c7', color: '#ffffff' };
  if (b.includes('samsung')) return { bg: '#1d4ed8', color: '#ffffff' };
  if (b.includes('brother')) return { bg: '#0369a1', color: '#ffffff' };
  if (b.includes('kyocera')) return { bg: '#b91c1c', color: '#ffffff' };
  if (b.includes('lexmark')) return { bg: '#047857', color: '#ffffff' };
  if (b.includes('epson')) return { bg: '#1e3a8a', color: '#ffffff' };
  if (b.includes('ricoh')) return { bg: '#be123c', color: '#ffffff' };
  if (b.includes('canon')) return { bg: '#b91c1c', color: '#ffffff' };
  return { bg: 'var(--raupp-blue-primary)', color: '#ffffff' };
}

export function OsCard({
  os,
  currentTab,
  clientRemessas = [],
  onStartOs,
  onOpenSignatureModal,
  onOpenHistory
}) {
  const [expanded, setExpanded] = useState(currentTab === 'em_atendimento');
  const [starting, setStarting] = useState(false);

  const parceiro = os.parceiro || {};
  const loc = os.parceiro_localizacao || {};
  const equip = os.equipamento || {};

  const { detectedBrand, fullPrinterName, numSerie } = extractPrinterInfo(equip, os);

  const normalizedPrio = String(os.prioridade || 'normal')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  const safePrio = KNOWN_PRIO_CLASSES.has(normalizedPrio) ? normalizedPrio : 'normal';
  const cardPriorityModifier =
    safePrio === 'urgente' ? 'os-card--urgente' : safePrio === 'alta' ? 'os-card--alta' : '';
  const numOsFormatted = os.numero_os
    ? `OS #${os.numero_os}`
    : `OS #${String(os.id_os_chamados || '').substring(0, 8).toUpperCase()}`;

  const handleStartClick = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await onStartOs(os.id_os_chamados, {
        numero_os: os.numero_os,
        clienteNome: parceiro.nome_principal || os.solicitante_nome || 'Cliente'
      });
    } finally {
      setStarting(false);
    }
  };

  // Telefone / Contatos (sem usar CPF/CNPJ como telefone)
  const foneCliente = os.solicitante_telefone || loc.contato1_fone || parceiro.contato1_fone || '';
  const foneClean = String(foneCliente).replace(/\D/g, '');
  const hasPhone = foneClean.length >= 8;
  const waNumber = foneClean.startsWith('55') && foneClean.length >= 12 ? foneClean : `55${foneClean}`;

  // Endereço Completo real
  const endLog = loc.end_logradouro || parceiro.end_logradouro || '';
  const endNum = loc.end_numero || parceiro.end_numero || '';
  const endComp = loc.end_complemento || parceiro.end_complemento || '';
  const endBairro = loc.end_bairro || parceiro.end_bairro || '';
  const endCid = loc.end_cidade || parceiro.end_cidade || '';
  const endUf = loc.end_uf || parceiro.end_uf || '';
  const localNome = loc.nome_site && loc.nome_site !== 'Principal' ? loc.nome_site : '';

  const partesEndereco = [
    localNome ? `[${localNome}]` : '',
    endLog ? `${endLog}${endNum ? `, ${endNum}` : ''}` : '',
    endComp,
    endBairro,
    endCid ? `${endCid}${endUf ? ` - ${endUf}` : ''}` : ''
  ].filter(Boolean);

  const enderecoCompleto = partesEndereco.join(' - ');
  const mapsUrl = enderecoCompleto ? `https://maps.google.com/?q=${encodeURIComponent(enderecoCompleto)}` : '#';

  const {
    laudoPrincipal: laudoTexto,
    assinaturaSrc: validSignatureSrc
  } = parseClosedOsLaudo(os.laudo_tecnico, os.medidor_atendimento);

  const brandStyle = getBrandStyle(detectedBrand);
  const equipamentoId = os.equipamentos_id || equip.id_equipamentos;

  const activeRemessaItems =
    currentTab !== 'concluido' && clientRemessas.length > 0
      ? clientRemessas.flatMap((rem) =>
          (rem.itens || [])
            .filter((it) => it.statusGroup === 'ativa')
            .map((it) => ({
              key: `${rem.id_remessa}-${it.id_remessa_item}`,
              codigo: rem.codigo || `REM #${rem.id_remessa}`,
              novoLabel: it.equipamentoNovo?.fullLabel || `Equipamento #${it.equipamento_novo_id}`,
              matchesThisMachine:
                it.equipamento_antigo_id != null &&
                String(it.equipamento_antigo_id) === String(equipamentoId || '')
            }))
        )
      : [];

  return (
    <article className={`os-card ${cardPriorityModifier}`}>
      {/* Cabeçalho com metadados limpos */}
      <div className="os-card-top">
        <div className="meta-inline-row">
          <span className="os-num-label">{numOsFormatted}</span>
          <span className="meta-sep" aria-hidden="true">·</span>
          <span className={`prio-text prio-text--${safePrio}`}>
            {safePrio === 'urgente' && <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '4px' }}></i>}
            {safePrio === 'alta' && <i className="fa-solid fa-bolt" style={{ marginRight: '4px' }}></i>}
            {os.prioridade || 'Normal'}
          </span>
          {endCid && (
            <>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span>{endCid}</span>
            </>
          )}
          {os._pendingSync && (
            <>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span style={{ color: 'var(--warn-text)', fontWeight: 700 }}>
                <i className="fa-solid fa-cloud-arrow-up" style={{ marginRight: '4px' }}></i>
                Aguardando envio
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          className="btn-expand-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <i className={`fa-solid ${expanded ? 'fa-chevron-up' : 'fa-chevron-down'}`}></i>
          <span>{expanded ? 'Recolher' : 'Detalhes'}</span>
        </button>
      </div>

      <h3 className="client-title">
        {parceiro.nome_principal || 'Cliente Não Identificado'}
      </h3>

      {/* Bloco Único de Equipamento (sem duplicidade ao expandir) */}
      <div className="equipment-strip">
        <div className="equipment-strip-info">
          <i className="fa-solid fa-print" style={{ color: 'var(--accent-text)', fontSize: '0.9rem' }}></i>
          {detectedBrand && (
            <span
              className="equipment-brand-label"
              style={{ background: brandStyle.bg, color: brandStyle.color }}
            >
              {detectedBrand}
            </span>
          )}
          <span className="equipment-name">{fullPrinterName}</span>
          {numSerie && (
            <span className="equipment-serial">
              <span className="meta-sep" aria-hidden="true">· </span>
              Série {numSerie}
            </span>
          )}
        </div>

        {onOpenHistory && equipamentoId && (
          <button
            type="button"
            className="btn-mobile btn-call btn-mobile--compact"
            onClick={() => onOpenHistory(equipamentoId, fullPrinterName, numSerie)}
            title="Ver Histórico de Manutenções deste Equipamento"
          >
            <i className="fa-solid fa-clock-rotate-left"></i> Histórico
          </button>
        )}
      </div>

      {/* Aviso de Remessa / Máquina Reservada */}
      {activeRemessaItems.length > 0 && (
        <div className="remessa-alert-banner">
          <div className="remessa-alert-title">
            <i className="fa-solid fa-truck-ramp-box"></i>
            <span>
              {activeRemessaItems.length === 1
                ? 'Máquina reservada em Remessa para este cliente'
                : `${activeRemessaItems.length} máquinas reservadas em Remessa para este cliente`}
            </span>
          </div>
          {activeRemessaItems.slice(0, 2).map((item) => (
            <div key={item.key} style={{ lineHeight: 1.35 }}>
              <strong style={{ color: 'var(--warn-text)' }}>{item.codigo}:</strong> {item.novoLabel}
              {item.matchesThisMachine && (
                <span style={{ color: 'var(--ok-text)', fontWeight: 700 }}> (troca desta máquina)</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Problema Relatado */}
      <div
        style={{
          fontSize: '0.86rem',
          color: 'var(--text-body)',
          marginBottom: '6px',
          lineHeight: 1.45,
          display: '-webkit-box',
          WebkitLineClamp: expanded ? 'none' : '2',
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden'
        }}
      >
        <strong style={{ color: 'var(--accent-text)' }}>Problema:</strong>{' '}
        {os.descricao_problema || 'Não informado'}
      </div>

      {/* Ação Rápida quando recolhido */}
      {!expanded && (
        <div className="actions-grid">
          {currentTab === 'aberto' && (
            <button
              type="button"
              className="btn-mobile btn-start"
              onClick={handleStartClick}
              disabled={starting}
            >
              <i className={`fa-solid ${starting ? 'fa-spinner fa-spin' : 'fa-play'}`}></i>
              <span>{starting ? 'Iniciando...' : 'Iniciar Atendimento'}</span>
            </button>
          )}

          {currentTab === 'em_atendimento' && (
            <button
              type="button"
              className="btn-mobile btn-complete"
              onClick={() => onOpenSignatureModal(os)}
            >
              <i className="fa-solid fa-signature"></i>
              <span>Concluir e Assinar</span>
            </button>
          )}
        </div>
      )}

      {/* Área Expandida */}
      {expanded && (
        <div className="card-divider" style={{ animation: 'fadeIn 0.18s ease-out' }}>
          {enderecoCompleto && (
            <div className="card-detail-row">
              <i className="fa-solid fa-location-dot"></i>
              <span>{enderecoCompleto}</span>
            </div>
          )}

          {os.tecnico_nome && (
            <div className="card-detail-row">
              <i className="fa-solid fa-user-gear"></i>
              <span>
                {currentTab === 'em_atendimento' ? 'Em atendimento por:' : 'Técnico:'}{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{os.tecnico_nome}</strong>
              </span>
            </div>
          )}

          {os.solicitante_nome && (
            <div className="card-detail-row">
              <i className="fa-solid fa-user"></i>
              <span>
                Solicitante: <strong style={{ color: 'var(--text-primary)' }}>{os.solicitante_nome}</strong>
                {foneCliente ? ` (${foneCliente})` : ''}
              </span>
            </div>
          )}

          {laudoTexto && (
            <div className="laudo-box">
              <strong style={{ color: 'var(--ok-text)', fontSize: '0.76rem', display: 'block', marginBottom: '4px' }}>
                <i className="fa-solid fa-clipboard-check" style={{ marginRight: '5px' }}></i>
                Laudo Técnico
              </strong>
              <span style={{ whiteSpace: 'pre-wrap' }}>{laudoTexto}</span>

              {validSignatureSrc && (
                <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--ok-border)' }}>
                  <strong style={{ color: 'var(--accent-text)', fontSize: '0.74rem', display: 'block', marginBottom: '6px' }}>
                    <i className="fa-solid fa-signature" style={{ marginRight: '4px' }}></i>
                    Assinatura Digital do Cliente
                  </strong>
                  <div className="closed-os-signature-wrap">
                    <img src={validSignatureSrc} alt="Assinatura do Cliente" />
                  </div>
                </div>
              )}
            </div>
          )}

          {os.checklist_atendimento && (
            <OsChecklistSummary checklistData={os.checklist_atendimento} />
          )}

          <div className="actions-grid">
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

            {currentTab === 'aberto' && (
              <button
                type="button"
                className="btn-mobile btn-start"
                onClick={handleStartClick}
                disabled={starting}
              >
                <i className={`fa-solid ${starting ? 'fa-spinner fa-spin' : 'fa-play'}`}></i>
                <span>{starting ? 'Iniciando...' : 'Iniciar Atendimento'}</span>
              </button>
            )}

            {currentTab === 'em_atendimento' && (
              <button
                type="button"
                className="btn-mobile btn-complete"
                onClick={() => onOpenSignatureModal(os)}
              >
                <i className="fa-solid fa-signature"></i>
                <span>Concluir e Assinar</span>
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
