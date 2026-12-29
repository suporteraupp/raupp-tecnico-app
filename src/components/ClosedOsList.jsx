import React, { useState, useMemo } from 'react';
import { extractPrinterInfo } from '../domain/equipamentos/brandDetector';
import { parseClosedOsLaudo, stripSignatureFromLaudo } from '../domain/chamados/laudoParser';
import { getChecklistStats } from '../domain/chamados/checklistTemplate';
import { OsChecklistSummary } from './OsChecklistSummary';
import { ReopenOsModal } from './ReopenOsModal';

const PERIOD_OPTIONS = [
  { id: 'todos', label: 'Todos' },
  { id: 'hoje', label: 'Hoje' },
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' }
];

function getClosingTimestamp(os) {
  const raw = os.data_fechamento || os.updated_at || os.data_abertura || os.created_at;
  if (!raw) return 0;
  const ts = new Date(raw).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

function formatClosingDate(os) {
  const ts = getClosingTimestamp(os);
  if (!ts) return 'Data não informada';
  return new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function ClosedOsCard({ os, onOpenHistory, onRequestReopen, onRequestReturnEquipment }) {
  const [expanded, setExpanded] = useState(false);

  const parceiro = os.parceiro || {};
  const loc = os.parceiro_localizacao || {};
  const equip = os.equipamento || {};

  const { fullPrinterName, numSerie } = extractPrinterInfo(equip, os);
  const {
    laudoPrincipal,
    trocaTexto,
    pecas,
    contadores,
    checklistTexto,
    assinaturaSrc
  } = useMemo(
    () => parseClosedOsLaudo(os.laudo_tecnico, os.medidor_atendimento),
    [os.laudo_tecnico, os.medidor_atendimento]
  );

  const trocaStruct = os.checklist_atendimento?.troca_equipamento || null;
  const hasTroca = Boolean(trocaTexto || trocaStruct);

  const numOsFormatted = os.numero_os
    ? `OS #${os.numero_os}`
    : `OS #${String(os.id_os_chamados || '').substring(0, 8).toUpperCase()}`;

  const dataFechamentoFmt = formatClosingDate(os);
  const clienteNome = parceiro.nome_principal || os.solicitante_nome || 'Cliente Não Identificado';
  const tecnicoNome = os.tecnico_nome || os.tecnico_responsavel?.nome || '';
  const equipamentoId = os.equipamentos_id || equip.id_equipamentos;

  const endLog = loc.end_logradouro || parceiro.end_logradouro || '';
  const endNum = loc.end_numero || parceiro.end_numero || '';
  const endBairro = loc.end_bairro || parceiro.end_bairro || '';
  const endCid = loc.end_cidade || parceiro.end_cidade || '';
  const endUf = loc.end_uf || parceiro.end_uf || '';

  const enderecoCompleto = [
    endLog ? `${endLog}${endNum ? `, ${endNum}` : ''}` : '',
    endBairro,
    endCid ? `${endCid}${endUf ? ` - ${endUf}` : ''}` : ''
  ]
    .filter(Boolean)
    .join(' - ');

  const foneCliente = os.solicitante_telefone || loc.contato1_fone || parceiro.contato1_fone || '';
  const foneClean = String(foneCliente).replace(/\D/g, '');
  const hasPhone = foneClean.length >= 8;
  const waNumber = foneClean.startsWith('55') && foneClean.length >= 12 ? foneClean : `55${foneClean}`;

  const checklistStats = useMemo(() => {
    if (!os.checklist_atendimento?.checklist) return null;
    return getChecklistStats(os.checklist_atendimento.checklist);
  }, [os.checklist_atendimento]);

  return (
    <article className="closed-os-card">
      <div className="closed-os-header" onClick={() => setExpanded((prev) => !prev)}>
        <div className="closed-os-header-left">
          <div className="closed-os-meta-row">
            <span className="closed-os-num">{numOsFormatted}</span>
            <span className="closed-os-dot" aria-hidden="true">·</span>
            <span className="closed-os-status">
              <i className="fa-solid fa-circle-check"></i> Concluído
            </span>
            <span className="closed-os-dot" aria-hidden="true">·</span>
            <span className="closed-os-date">{dataFechamentoFmt}</span>
          </div>

          <h3 className="closed-os-client">
            {clienteNome}
            {endCid && <span className="closed-os-city"> · {endCid}</span>}
          </h3>

          <div className="closed-os-printer">
            <i className="fa-solid fa-print"></i>
            <span>{fullPrinterName}</span>
            {numSerie && <span className="closed-os-serial">· Série {numSerie}</span>}
          </div>

          {trocaStruct?.equipamento_novo_nome && (
            <div
              style={{
                fontSize: '0.78rem',
                color: 'var(--ok-text)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '2px',
                fontWeight: 600
              }}
            >
              <i className="fa-solid fa-arrows-rotate"></i>
              <span>Substituída por: {trocaStruct.equipamento_novo_nome}</span>
            </div>
          )}

          <div className="closed-os-summary-tags">
            {tecnicoNome && (
              <span className="closed-os-tag" style={{ color: 'var(--accent-text)' }}>
                <i className="fa-solid fa-user-gear"></i>
                {tecnicoNome}
              </span>
            )}
            {hasTroca && (
              <span className="closed-os-tag tag-warn">
                <i className="fa-solid fa-arrows-rotate"></i>
                Troca de Máquina
              </span>
            )}
            {pecas.length > 0 && (
              <span className="closed-os-tag">
                <i className="fa-solid fa-screwdriver-wrench"></i>
                {pecas.length} {pecas.length === 1 ? 'peça' : 'peças'}
              </span>
            )}
            {checklistStats && (
              <span className={`closed-os-tag ${checklistStats.atencao > 0 ? 'tag-warn' : 'tag-ok'}`}>
                <i className="fa-solid fa-list-check"></i>
                Checklist {checklistStats.ok}/{checklistStats.total} OK
                {checklistStats.atencao > 0 ? ` (${checklistStats.atencao} atenção)` : ''}
              </span>
            )}
            {assinaturaSrc && (
              <span className="closed-os-tag tag-ok">
                <i className="fa-solid fa-signature"></i>
                Assinado
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          className="closed-os-toggle-btn"
          aria-expanded={expanded}
          aria-label={expanded ? 'Recolher detalhes' : 'Ver detalhes'}
        >
          <i className={`fa-solid ${expanded ? 'fa-chevron-up' : 'fa-chevron-down'}`}></i>
        </button>
      </div>

      {!expanded && (laudoPrincipal || os.descricao_problema) && (
        <div className="closed-os-preview" onClick={() => setExpanded(true)}>
          {laudoPrincipal ? (
            <>
              <strong style={{ color: 'var(--ok-text)' }}>Laudo: </strong>
              {laudoPrincipal}
            </>
          ) : (
            <>
              <strong style={{ color: 'var(--text-secondary)' }}>Problema: </strong>
              {os.descricao_problema}
            </>
          )}
        </div>
      )}

      {expanded && (
        <div className="closed-os-body">
          {os.descricao_problema && (
            <div className="closed-os-section">
              <div className="closed-os-section-title">Problema relatado</div>
              <p className="closed-os-section-text">{os.descricao_problema}</p>
            </div>
          )}

          {laudoPrincipal && (
            <div className="closed-os-section closed-os-section-laudo">
              <div className="closed-os-section-title" style={{ color: 'var(--ok-text)' }}>
                <i className="fa-solid fa-clipboard-check"></i> Laudo Técnico
              </div>
              <p className="closed-os-section-text" style={{ whiteSpace: 'pre-wrap' }}>
                {laudoPrincipal}
              </p>
            </div>
          )}

          {hasTroca && (
            <div
              className="closed-os-section"
              style={{
                background: 'var(--warn-bg)',
                borderColor: 'var(--warn-border)'
              }}
            >
              <div className="closed-os-section-title" style={{ color: 'var(--warn-text)' }}>
                <i className="fa-solid fa-arrows-rotate"></i> Troca de Equipamento
              </div>
              {trocaTexto ? (
                <p className="closed-os-section-text" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                  {trocaTexto}
                </p>
              ) : (
                <div className="closed-os-section-text" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span>
                    Tipo: <strong>{trocaStruct.tipo_troca === 'provisoria' ? 'Provisória (Backup)' : 'Definitiva'}</strong>
                  </span>
                  <span>
                    Destino anterior: <strong>{trocaStruct.destino_antigo || 'Em Manutenção'}</strong>
                    {trocaStruct.contador_retirada !== undefined ? ` (Cont.: ${trocaStruct.contador_retirada})` : ''}
                  </span>
                  {trocaStruct.equipamento_novo_nome && (
                    <span>
                      Instalado: <strong>{trocaStruct.equipamento_novo_nome}</strong>
                      {trocaStruct.contador_instalacao !== undefined ? ` (Cont. inicial: ${trocaStruct.contador_instalacao})` : ''}
                    </span>
                  )}
                  {trocaStruct.setor && <span>Setor: {trocaStruct.setor}</span>}
                  {trocaStruct.endereco_ip && <span>IP: {trocaStruct.endereco_ip}</span>}
                </div>
              )}
              {onRequestReturnEquipment && trocaStruct?.equipamento_novo_id && (
                <div style={{ marginTop: '8px' }}>
                  <button
                    type="button"
                    className="btn-mobile btn-wats btn-mobile--compact"
                    onClick={() =>
                      onRequestReturnEquipment({
                        id: trocaStruct.equipamento_novo_id,
                        nome: trocaStruct.equipamento_novo_nome || 'Equipamento substituto',
                        fullLabel: trocaStruct.equipamento_novo_nome || 'Equipamento substituto',
                        ordemServicoId: os.id_os_chamados
                      })
                    }
                  >
                    <i className="fa-solid fa-warehouse"></i> Devolver substituta ao estoque
                  </button>
                </div>
              )}
            </div>
          )}

          {(pecas.length > 0 || contadores) && (
            <div className="closed-os-two-col">
              {pecas.length > 0 && (
                <div className="closed-os-section">
                  <div className="closed-os-section-title">
                    <i className="fa-solid fa-briefcase"></i> Peças utilizadas
                  </div>
                  <ul className="closed-os-parts-list">
                    {pecas.map((peca, idx) => (
                      <li key={`${peca}-${idx}`}>{peca}</li>
                    ))}
                  </ul>
                </div>
              )}

              {contadores && (
                <div className="closed-os-section">
                  <div className="closed-os-section-title">
                    <i className="fa-solid fa-gauge-high"></i> Contadores
                  </div>
                  <p className="closed-os-section-text closed-os-counters">{contadores}</p>
                </div>
              )}
            </div>
          )}

          {os.checklist_atendimento ? (
            <OsChecklistSummary checklistData={os.checklist_atendimento} />
          ) : checklistTexto ? (
            <details className="closed-os-section closed-os-checklist-fallback">
              <summary className="closed-os-section-title" style={{ cursor: 'pointer', marginBottom: 0 }}>
                <i className="fa-solid fa-list-check"></i> Ver Checklist Técnico registrado
              </summary>
              <p className="closed-os-section-text" style={{ whiteSpace: 'pre-wrap', marginTop: '8px' }}>
                {checklistTexto}
              </p>
            </details>
          ) : null}

          {assinaturaSrc && (
            <div className="closed-os-section">
              <div className="closed-os-section-title">
                <i className="fa-solid fa-signature"></i> Assinatura do Cliente
              </div>
              <div className="closed-os-signature-wrap">
                <img src={assinaturaSrc} alt="Assinatura do Cliente" />
              </div>
            </div>
          )}

          <div className="closed-os-footer">
            <div className="closed-os-footer-info">
              {tecnicoNome && (
                <span>
                  <i className="fa-solid fa-user-gear" style={{ color: 'var(--accent-text)' }}></i>{' '}
                  Finalizado por: <strong style={{ color: 'var(--text-primary)' }}>{tecnicoNome}</strong>
                </span>
              )}
              {os.solicitante_nome && (
                <span>
                  <i className="fa-solid fa-user"></i> {os.solicitante_nome}
                  {foneCliente ? ` (${foneCliente})` : ''}
                </span>
              )}
              {enderecoCompleto && (
                <span>
                  <i className="fa-solid fa-location-dot"></i> {enderecoCompleto}
                </span>
              )}
            </div>

            <div className="closed-os-footer-actions">
              {onRequestReopen && (
                <button
                  type="button"
                  className="btn-mobile btn-warn-soft btn-mobile--compact"
                  onClick={() => onRequestReopen(os)}
                >
                  <i className="fa-solid fa-rotate-left"></i> Reabrir
                </button>
              )}

              {onOpenHistory && equipamentoId && (
                <button
                  type="button"
                  className="btn-mobile btn-call btn-mobile--compact"
                  onClick={() => onOpenHistory(equipamentoId, fullPrinterName, numSerie)}
                >
                  <i className="fa-solid fa-clock-rotate-left"></i> Histórico
                </button>
              )}

              {enderecoCompleto && (
                <a
                  href={`https://maps.google.com/?q=${encodeURIComponent(enderecoCompleto)}`}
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
          </div>
        </div>
      )}
    </article>
  );
}

function getCurrentPeriodBounds() {
  const now = new Date();
  return {
    nowTs: now.getTime(),
    startOfToday: new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  };
}

export function ClosedOsList({ list, selectedCity, onOpenHistory, onReopenOs, onRequestReturnEquipment }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [period, setPeriod] = useState('todos');
  const [periodBounds, setPeriodBounds] = useState(getCurrentPeriodBounds);
  const [osToReopen, setOsToReopen] = useState(null);

  const handleSelectPeriod = (nextPeriod) => {
    setPeriod(nextPeriod);
    setPeriodBounds(getCurrentPeriodBounds());
  };

  const filteredAndSorted = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const msPerDay = 24 * 60 * 60 * 1000;

    return [...list]
      .filter((os) => {
        if (period !== 'todos') {
          const ts = getClosingTimestamp(os);
          if (!ts) return false;
          if (period === 'hoje' && ts < periodBounds.startOfToday) return false;
          if (period === '7d' && ts < periodBounds.nowTs - 7 * msPerDay) return false;
          if (period === '30d' && ts < periodBounds.nowTs - 30 * msPerDay) return false;
        }

        if (!term) return true;

        const numOs = String(os.numero_os || os.id_os_chamados || '').toLowerCase();
        const cliente = String(os.parceiro?.nome_principal || os.solicitante_nome || '').toLowerCase();
        const tecnico = String(os.tecnico_nome || os.tecnico_responsavel?.nome || '').toLowerCase();
        const { fullPrinterName, numSerie } = extractPrinterInfo(os.equipamento || {}, os);
        const laudo = stripSignatureFromLaudo(os.laudo_tecnico).toLowerCase();

        return (
          numOs.includes(term) ||
          cliente.includes(term) ||
          tecnico.includes(term) ||
          fullPrinterName.toLowerCase().includes(term) ||
          String(numSerie || '').toLowerCase().includes(term) ||
          laudo.includes(term)
        );
      })
      .sort((a, b) => getClosingTimestamp(b) - getClosingTimestamp(a));
  }, [list, searchTerm, period, periodBounds]);

  return (
    <div className="closed-os-wrapper">
      <div className="closed-os-toolbar">
        <div className="closed-os-search-wrap">
          <i className="fa-solid fa-magnifying-glass closed-os-search-icon"></i>
          <input
            type="text"
            className="input-styled closed-os-search-input"
            placeholder="Buscar OS fechada por número, cliente, técnico, impressora ou série..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="closed-os-search-clear"
              aria-label="Limpar busca"
            >
              &times;
            </button>
          )}
        </div>

        <div className="closed-os-toolbar-bottom">
          <div className="closed-os-periods">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectPeriod(opt.id)}
                className={`closed-os-period-btn ${period === opt.id ? 'active' : ''}`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="closed-os-counter">
            {filteredAndSorted.length} de {list.length} fechada{list.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {filteredAndSorted.length === 0 ? (
        <div className="closed-os-empty">
          <i className="fa-solid fa-circle-check"></i>
          <p>
            {searchTerm || period !== 'todos'
              ? 'Nenhuma OS fechada encontrada com este filtro.'
              : selectedCity
              ? `Nenhuma OS fechada em ${selectedCity}.`
              : 'Nenhuma Ordem de Serviço fechada até o momento.'}
          </p>
        </div>
      ) : (
        <div className="closed-os-list">
          {filteredAndSorted.map((os) => (
            <ClosedOsCard
              key={os.id_os_chamados}
              os={os}
              onOpenHistory={onOpenHistory}
              onRequestReopen={onReopenOs ? setOsToReopen : null}
              onRequestReturnEquipment={onRequestReturnEquipment}
            />
          ))}
        </div>
      )}

      {osToReopen && onReopenOs && (
        <ReopenOsModal
          os={osToReopen}
          onClose={() => setOsToReopen(null)}
          onConfirm={onReopenOs}
        />
      )}
    </div>
  );
}
