import React, { useMemo, useState } from 'react';
import {
  resolveOsWhatsappTarget,
  buildRemessaDeliveryMessage,
  sanitizePhoneDigits
} from '../../domain/whatsapp/osSummaryBuilder';

export function ConfirmarEntregaModal({
  remessa,
  item,
  tecnicoNome,
  usuarioId,
  onClose,
  onConfirm,
  showToast
}) {
  const initialWhatsappTarget = useMemo(
    () =>
      resolveOsWhatsappTarget({
        parceiro: remessa?.parceiro || {},
        parceiro_localizacao: remessa?.localizacao || {}
      }),
    [remessa]
  );

  const [contadorFinalAntigo, setContadorFinalAntigo] = useState(
    item.contador_final_antigo != null ? String(item.contador_final_antigo) : ''
  );
  const [contadorInicialNovo, setContadorInicialNovo] = useState(
    item.contador_inicial_novo != null ? String(item.contador_inicial_novo) : ''
  );
  const [destinoAntigo, setDestinoAntigo] = useState(item.destino_antigo || 'Em Manutenção');
  const [enderecoIp, setEnderecoIp] = useState(item.endereco_ip || '');
  const [setor, setSetor] = useState('');
  const [recebedorNome, setRecebedorNome] = useState(initialWhatsappTarget.contatoNome || '');
  const [observacoes, setObservacoes] = useState(item.observacoes || '');
  const [enviarWhatsapp, setEnviarWhatsapp] = useState(Boolean(initialWhatsappTarget.hasValidPhone));
  const [whatsappPhone, setWhatsappPhone] = useState(() => initialWhatsappTarget.rawPhone);
  const [showWhatsappPreview, setShowWhatsappPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isSwap = Boolean(item.equipamento_antigo_id);

  const previewMessage = useMemo(() => {
    if (!showWhatsappPreview) return '';
    return buildRemessaDeliveryMessage({
      remessa,
      item,
      contadorFinalAntigo: contadorFinalAntigo !== '' ? parseInt(contadorFinalAntigo, 10) : 0,
      contadorInicialNovo: contadorInicialNovo !== '' ? parseInt(contadorInicialNovo, 10) : 0,
      destinoAntigo,
      enderecoIp: enderecoIp.trim(),
      setor: setor.trim(),
      recebedorNome: recebedorNome.trim(),
      observacoes: observacoes.trim(),
      tecnicoNome
    });
  }, [
    showWhatsappPreview,
    remessa,
    item,
    contadorFinalAntigo,
    contadorInicialNovo,
    destinoAntigo,
    enderecoIp,
    setor,
    recebedorNome,
    observacoes,
    tecnicoNome
  ]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (enviarWhatsapp && sanitizePhoneDigits(whatsappPhone).length < 8) {
      if (showToast) {
        showToast('Informe um WhatsApp válido do cliente ou desmarque o envio do comprovante.', 'warning');
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await onConfirm({
        remessa,
        item,
        contadorFinalAntigo: contadorFinalAntigo !== '' ? parseInt(contadorFinalAntigo, 10) : 0,
        contadorInicialNovo: contadorInicialNovo !== '' ? parseInt(contadorInicialNovo, 10) : 0,
        destinoAntigo,
        enderecoIp: enderecoIp.trim(),
        setor: setor.trim(),
        recebedorNome: recebedorNome.trim(),
        observacoes: observacoes.trim(),
        tecnicoNome,
        usuarioId,
        whatsappOptions: {
          enabled: enviarWhatsapp,
          telefone: whatsappPhone.trim()
        }
      });
      if (res === true || res?.success) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sheet-handle" aria-hidden="true"></div>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-circle-check" style={{ color: 'var(--ok-text)' }}></i>
            Confirmar Entrega {remessa.codigo ? `(${remessa.codigo})` : ''}
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting} aria-label="Fechar">
            &times;
          </button>
        </div>

        <div
          style={{
            background: 'var(--ok-bg)',
            border: '1px solid var(--ok-border)',
            borderRadius: '10px',
            padding: '10px 12px',
            marginBottom: '12px',
            fontSize: '0.82rem',
            color: 'var(--text-body)',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px'
          }}
        >
          <div>
            <span style={{ color: 'var(--ok-text)', fontWeight: 700 }}>Instalando:</span>{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{item.equipamentoNovo?.fullLabel || `Equipamento #${item.equipamento_novo_id}`}</strong>
          </div>
          {isSwap && (
            <div>
              <span style={{ color: 'var(--warn-text)', fontWeight: 700 }}>Retirando:</span>{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{item.equipamentoAntigo?.fullLabel || `Equipamento #${item.equipamento_antigo_id}`}</strong>
            </div>
          )}
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Cliente: <strong style={{ color: 'var(--text-primary)' }}>{remessa.parceiro?.nome_principal || 'Cliente'}</strong>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {isSwap && (
            <>
              <div className="form-group-field">
                <label className="form-label-styled" style={{ fontSize: '0.76rem' }}>
                  Destino da máquina retirada
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {['Em Manutenção', 'Disponível'].map((opt) => {
                    const active = destinoAntigo === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={submitting}
                        onClick={() => setDestinoAntigo(opt)}
                        style={{
                          flex: 1,
                          minHeight: '40px',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${active ? 'var(--warn-border)' : 'var(--border-subtle)'}`,
                          background: active ? 'var(--warn-bg)' : 'var(--bg-surface-soft)',
                          color: active ? 'var(--warn-text)' : 'var(--text-secondary)'
                        }}
                      >
                        {opt === 'Disponível' ? 'Estoque (Disponível)' : 'Em Manutenção'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="form-group-field">
                <label className="form-label-styled" style={{ fontSize: '0.76rem' }}>
                  Contador Final (Máquina Retirada)
                </label>
                <input
                  type="number"
                  className="input-styled"
                  placeholder="Ex: 78540"
                  value={contadorFinalAntigo}
                  onChange={(e) => setContadorFinalAntigo(e.target.value)}
                  min="0"
                  disabled={submitting}
                />
              </div>
            </>
          )}

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.76rem' }}>
                Contador Inicial (Nova)
              </label>
              <input
                type="number"
                className="input-styled"
                placeholder="Ex: 1200"
                value={contadorInicialNovo}
                onChange={(e) => setContadorInicialNovo(e.target.value)}
                min="0"
                disabled={submitting}
              />
            </div>
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.76rem' }}>
                IP de Rede
              </label>
              <input
                type="text"
                className="input-styled"
                placeholder="Ex: 10.100.12.50"
                value={enderecoIp}
                onChange={(e) => setEnderecoIp(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.76rem' }}>Setor / Departamento (opcional)</label>
              <input
                type="text"
                className="input-styled"
                placeholder="Ex: Recepção, Financeiro..."
                value={setor}
                onChange={(e) => setSetor(e.target.value)}
                disabled={submitting}
              />
            </div>
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.76rem' }}>Recebido / Conferido por</label>
              <input
                type="text"
                className="input-styled"
                placeholder="Nome de quem recebeu..."
                value={recebedorNome}
                onChange={(e) => setRecebedorNome(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-group-field">
            <label className="form-label-styled" style={{ fontSize: '0.76rem' }}>Observação da Entrega (opcional)</label>
            <textarea
              className="input-styled"
              rows="2"
              placeholder="Detalhes da instalação, testes realizados..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              disabled={submitting}
            ></textarea>
          </div>

          {/* Comprovante de Entrega / Troca no WhatsApp */}
          <div
            className="form-group-field"
            style={{
              background: enviarWhatsapp ? 'var(--ok-bg)' : 'var(--bg-surface-soft)',
              border: `1px solid ${enviarWhatsapp ? 'var(--ok-border)' : 'var(--border-subtle)'}`,
              borderRadius: '10px',
              padding: '10px 12px',
              marginBottom: '16px'
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '9px',
                cursor: submitting ? 'default' : 'pointer',
                userSelect: 'none'
              }}
            >
              <input
                type="checkbox"
                checked={enviarWhatsapp}
                onChange={(e) => setEnviarWhatsapp(e.target.checked)}
                disabled={submitting}
                style={{
                  width: '18px',
                  height: '18px',
                  marginTop: '2px',
                  accentColor: '#22c55e',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  <i className="fa-brands fa-whatsapp" style={{ color: '#22c55e', fontSize: '0.95rem' }}></i>
                  Enviar comprovante de {isSwap ? 'troca' : 'instalação'} no WhatsApp
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.38 }}>
                  Registra no log oficial e abre o resumo pronto para o cliente com série, contadores e IP.
                </div>
              </div>
            </label>

            {enviarWhatsapp && (
              <div style={{ marginTop: '9px', paddingTop: '9px', borderTop: '1px dashed var(--ok-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 170px' }}>
                    <label className="form-label-styled" style={{ fontSize: '0.72rem', marginBottom: '4px' }}>
                      WhatsApp do Cliente
                    </label>
                    <input
                      type="tel"
                      className="input-styled"
                      style={{ fontSize: '0.84rem', padding: '8px 10px' }}
                      placeholder="Ex: (13) 99728-8661"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWhatsappPreview((prev) => !prev)}
                    style={{
                      background: 'var(--ok-bg)',
                      border: '1px solid var(--ok-border)',
                      color: 'var(--ok-text)',
                      padding: '8px 11px',
                      minHeight: '38px',
                      borderRadius: '8px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <i className={`fa-solid ${showWhatsappPreview ? 'fa-eye-slash' : 'fa-eye'}`} style={{ marginRight: '4px' }}></i>
                    {showWhatsappPreview ? 'Ocultar prévia' : 'Ver prévia'}
                  </button>
                </div>

                {sanitizePhoneDigits(whatsappPhone).length < 8 && (
                  <div style={{ fontSize: '0.74rem', color: 'var(--warn-text)' }}>
                    <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '5px' }}></i>
                    Informe um número válido acima ou desmarque o envio.
                  </div>
                )}

                {showWhatsappPreview && (
                  <div
                    style={{
                      background: 'var(--bg-surface-sub)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      padding: '9px 10px',
                      fontSize: '0.76rem',
                      color: 'var(--text-body)',
                      whiteSpace: 'pre-wrap',
                      lineHeight: 1.45,
                      maxHeight: '150px',
                      overflowY: 'auto'
                    }}
                  >
                    {previewMessage}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn-mobile btn-neutral"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1 }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-mobile btn-complete"
              disabled={submitting}
              style={{ flex: 2 }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Efetivando...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check"></i> Efetivar Entrega
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
