export const CHECKLIST_STATUS = {
  PENDENTE: 'pendente',
  OK: 'ok',
  ATENCAO: 'atencao',
  NA: 'na'
};

export const CHECKLIST_STATUS_LABELS = {
  pendente: 'Pendente',
  ok: 'OK',
  atencao: 'Atenção',
  na: 'N/A'
};

export const createInitialChecklistData = () => ({
  checklist: [
    {
      categoria: '1. Qualidade',
      itens: [
        { descricao: 'Qualidade de digitalização', status: 'pendente' },
        { descricao: 'Qualidade de cópia', status: 'pendente' }
      ]
    },
    {
      categoria: '2. Componentes',
      itens: [
        { descricao: 'Toner', status: 'pendente' },
        { descricao: 'Cilindro', status: 'pendente' },
        { descricao: 'Fusor', status: 'pendente' }
      ]
    },
    {
      categoria: '3. Consumíveis',
      itens: [
        { descricao: 'Rolete de retardo da bandeja', status: 'pendente' },
        { descricao: 'Rolete de tração do ADF', status: 'pendente' },
        { descricao: 'Separador de papel do ADF', status: 'pendente' },
        { descricao: 'Separador de papel da bandeja', status: 'pendente' }
      ]
    },
    {
      categoria: '4. Limpeza',
      itens: [
        { descricao: 'Limpeza geral do equipamento', status: 'pendente' }
      ]
    },
    {
      categoria: '5. Software de monitoramento',
      itens: [
        { descricao: 'Equipamento adicionado ao software', status: 'pendente' },
        { descricao: 'Localização atualizada (quando houver troca)', status: 'pendente' },
        { descricao: 'Padrão de nomenclatura respeitado', status: 'pendente' }
      ]
    },
    {
      categoria: '6. Orientações ao cliente',
      itens: [
        { descricao: 'Posicionamento correto do papel', status: 'pendente' },
        { descricao: 'Orientação sobre umidade do papel', status: 'pendente' },
        { descricao: 'Ajuste do guia de papel da bandeja', status: 'pendente' },
        { descricao: 'Limite de papel e manuseio da bandeja', status: 'pendente' },
        { descricao: 'Utilização das bandejas conforme gramatura', status: 'pendente' }
      ]
    },
    {
      categoria: '7. Identificação',
      itens: [
        { descricao: 'Patrimônio verificado', status: 'pendente' },
        { descricao: 'Tag de chamado verificada', status: 'pendente' }
      ]
    }
  ],
  observacoes: ''
});

export const getChecklistStats = (checklist = []) => {
  let total = 0;
  let ok = 0;
  let atencao = 0;
  let na = 0;
  let pendentes = 0;

  checklist.forEach((cat) => {
    (cat.itens || []).forEach((item) => {
      total += 1;
      if (item.status === 'ok') ok += 1;
      else if (item.status === 'atencao') atencao += 1;
      else if (item.status === 'na') na += 1;
      else pendentes += 1;
    });
  });

  return {
    total,
    avaliados: total - pendentes,
    ok,
    atencao,
    na,
    pendentes
  };
};

export const formatChecklistForLaudo = (checklistPayload) => {
  if (!checklistPayload || !Array.isArray(checklistPayload.checklist)) return '';

  const lines = ['--- CHECKLIST TÉCNICO ---'];
  checklistPayload.checklist.forEach((cat) => {
    lines.push(`${cat.categoria}:`);
    (cat.itens || []).forEach((item) => {
      const label = CHECKLIST_STATUS_LABELS[item.status] || item.status;
      lines.push(`  [${label.toUpperCase()}] ${item.descricao}`);
    });
  });

  const obs = (checklistPayload.observacoes || '').trim();
  if (obs) {
    lines.push(`Observações do Checklist: ${obs}`);
  }

  return lines.join('\n');
};
