import React, { useState } from 'react';
import { extractPrinterInfo } from '../domain/equipamentos/brandDetector';
import { OsChecklistSummary } from './OsChecklistSummary';

const isSafeImageSrc = (src) => {
  if (!src || typeof src !== 'string') return false;
  return src.startsWith('data:image/') || src.startsWith('https://');
};

export function OsCard({ os, currentTab, onStartOs, onOpenSignatureModal, onOpenHistory }) {
  const [expanded, setExpanded] = useState(currentTab === 'em_atendimento');

  const parceiro = os.parceiro || {};
  const loc = os.parceiro_localizacao || {};
  const equip = os.equipamento || {};

  const { fullPrinterName, numSerie } = extractPrinterInfo(equip, os);

  const prioKey = (os.prioridade || 'normal').toLowerCase();
  const prioTextClass = `prio-text-${prioKey}`;
  const numOsFormatted = os.numero_os
    ? `OS #${os.numero_os}`
    : `OS #${String(os.id_os_chamados || '').substring(0, 8).toUpperCase()}`;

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

  // Tratamento do Laudo Técnico + Assinatura Digital embutida
  let laudoTexto = os.laudo_tecnico || '';
  let laudoAssinatura = null;

  if (laudoTexto.includes('---ASSINATURA---')) {
    const parts = laudoTexto.split('---ASSINATURA---');
    laudoTexto = parts[0].trim();
    laudoAssinatura = parts[1] ? parts[1].trim() : null;
  } else if (laudoTexto.includes('[Assinatura Digital]:')) {
    const parts = laudoTexto.split('[Assinatura Digital]:');
    laudoTexto = parts[0].trim();
    laudoAssinatura = parts[1] ? parts[1].trim() : null;
  }

  const validSignatureSrc = isSafeImageSrc(laudoAssinatura) ? laudoAssinatura : null;
  const equipamentoId = os.equipamentos_id || equip.id_equipamentos;

  return (
    <article className="os-card">
      {/* Linha superior limpa: OS # · Prioridade · Botão Detalhes */}
      <div className="os-card-header">
        <div className="meta-line">
          <span className="meta-os-num">{numOsFormatted}</span>
          <span className="meta-sep">·</span>
          <span className={prioTextClass}>{os.prioridade || 'Normal'}</span>
          {endCid && (
            <>
              <span className="meta-sep">·</span>
              <span>{endCid}</span>
            </>
          )}
        </div>

        <button
          type="button"
          className="btn-text-toggle"
          onClick={() => setExpanded(!expanded)}
        >
          <span>{expanded ? 'Recolher' : 'Detalhes'}</span>
          <i className={`fa-solid ${expanded ? 'fa-chevron-up' : 'fa-chevron-down'}`}></i>
        </button>
      </div>

      {/* Cliente */}
      <h3 className="client-title">
        {parceiro.nome_principal || 'Cliente Não Identificado'}
      </h3>

      {/* Equipamento em linha única (sem caixa aninhada nem duplicação) */}
      <div className="printer-line">
        <div className="printer-line-main">
          <i className="fa-solid fa-print"></i>
          <span className="printer-name">{fullPrinterName}</span>
          {numSerie && (
            <>
              <span className="meta-sep">·</span>
              <span className="printer-serial">Série {numSerie}</span>
            </>
          )}
        </div>

        {onOpenHistory && equipamentoId && (
          <button
            type="button"
            className="btn-text-toggle"
            onClick={() => onOpenHistory(equipamentoId, fullPrinterName, numSerie)}
            title="Ver Histórico de Manutenções deste Equipamento"
          >
            <i className="fa-solid fa-clock-rotate-left"></i>
            <span>Histórico</span>
          </button>
        )}
      </div>

      {/* Problema */}
      <p className={`problem-text ${expanded ? 'is-expanded' : ''}`}>
        <span className="problem-label">Problema: </span>
        {os.descricao_problema}
      </p>

      {/* Ação direta quando recolhido */}
      {!expanded && (currentTab === 'aberto' || currentTab === 'em_atendimento') && (
        <div className="actions-row" style={{ marginTop: '12px' }}>
          {currentTab === 'aberto' && (
            <button
              type="button"
              className="btn-mobile btn-start"
              onClick={() => onStartOs(os.id_os_chamados)}
            >
              <i className="fa-solid fa-play"></i>
              Iniciar Atendimento
            </button>
          )}

          {currentTab === 'em_atendimento' && (
            <button
              type="button"
              className="btn-mobile btn-complete"
              onClick={() => onOpenSignatureModal(os)}
            >
              <i className="fa-solid fa-clipboard-check"></i>
              Concluir OS
            </button>
          )}
        </div>
      )}

      {/* Área Expandida */}
      {expanded && (
        <div className="card-expanded-area">
          {enderecoCompleto && (
            <div className="card-detail-row">
              <i className="fa-solid fa-location-dot"></i>
              <span>{enderecoCompleto}</span>
            </div>
          )}

          {os.solicitante_nome && (
            <div className="card-detail-row">
              <i className="fa-solid fa-user"></i>
              <span>
                Solicitante: <strong>{os.solicitante_nome}</strong>
                {foneCliente ? ` · ${foneCliente}` : ''}
              </span>
            </div>
          )}

          {laudoTexto && (
            <div className="laudo-block">
              <div className="laudo-block-title">
                <i className="fa-solid fa-clipboard-check"></i>
                Laudo Técnico
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{laudoTexto}</div>

              {validSignatureSrc && (
                <div className="signature-preview-wrap">
                  <span className="signature-preview-label">Assinatura do Cliente</span>
                  <div className="signature-preview-img-box">
                    <img src={validSignatureSrc} alt="Assinatura do Cliente" />
                  </div>
                </div>
              )}
            </div>
          )}

          {os.checklist_atendimento && (
            <OsChecklistSummary checklistData={os.checklist_atendimento} />
          )}

          <div className="actions-row">
            {enderecoCompleto && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-mobile btn-maps"
              >
                <i className="fa-solid fa-map-location-dot"></i>
                Maps
              </a>
            )}

            {hasPhone && (
              <a
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-mobile btn-wats"
              >
                <i className="fa-brands fa-whatsapp"></i>
                WhatsApp
              </a>
            )}

            {currentTab === 'aberto' && (
              <button
                type="button"
                className="btn-mobile btn-start btn-cta-full"
                onClick={() => onStartOs(os.id_os_chamados)}
              >
                <i className="fa-solid fa-play"></i>
                Iniciar Atendimento
              </button>
            )}

            {currentTab === 'em_atendimento' && (
              <button
                type="button"
                className="btn-mobile btn-complete btn-cta-full"
                onClick={() => onOpenSignatureModal(os)}
              >
                <i className="fa-solid fa-clipboard-check"></i>
                Concluir OS
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
