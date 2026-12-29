const PRIORITY_RANK = {
  urgente: 0,
  alta: 1,
  normal: 2,
  baixa: 3
};

export const MAX_MAPS_ROUTE_STOPS = 10;

export function normalizePriorityKey(raw) {
  const norm = String(raw || 'normal')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return Object.prototype.hasOwnProperty.call(PRIORITY_RANK, norm) ? norm : 'normal';
}

export function extractOsRouteStop(os) {
  const parceiro = os?.parceiro || {};
  const loc = os?.parceiro_localizacao || {};

  const endLog = String(loc.end_logradouro || parceiro.end_logradouro || '').trim();
  const endNum = String(loc.end_numero || parceiro.end_numero || '').trim();
  const endComp = String(loc.end_complemento || parceiro.end_complemento || '').trim();
  const endBairro = String(loc.end_bairro || parceiro.end_bairro || '').trim();
  const endCid = String(loc.end_cidade || parceiro.end_cidade || '').trim();
  const endUf = String(loc.end_uf || parceiro.end_uf || '').trim();
  const endCep = String(loc.end_cep || parceiro.end_cep || '').trim();
  const localNome = loc.nome_site && loc.nome_site !== 'Principal' ? String(loc.nome_site).trim() : '';

  const streetPart = endLog ? `${endLog}${endNum ? `, ${endNum}` : ''}` : '';
  const cityPart = endCid ? `${endCid}${endUf ? ` - ${endUf}` : ''}` : '';

  const displayAddress = [
    localNome ? `[${localNome}]` : '',
    streetPart,
    endComp,
    endBairro,
    cityPart
  ]
    .filter(Boolean)
    .join(' - ');

  // Query limpa para geocodificação no Google Maps (sem colchetes de unidade nem complemento de sala)
  const mapsQuery = [streetPart, endBairro, cityPart, endCep].filter(Boolean).join(', ');

  const prioKey = normalizePriorityKey(os?.prioridade);
  const statusStr = String(os?.status_chamado || '').toLowerCase();
  const isInProgress =
    statusStr.includes('curso') ||
    statusStr.includes('atendimento') ||
    statusStr.includes('andamento');

  return {
    osId: String(os?.id_os_chamados || ''),
    numeroOs: os?.numero_os
      ? `OS #${os.numero_os}`
      : `OS #${String(os?.id_os_chamados || '').substring(0, 8).toUpperCase()}`,
    clientName: parceiro.nome_principal || os?.solicitante_nome || 'Cliente Não Identificado',
    localNome,
    city: endCid,
    displayAddress,
    mapsQuery,
    hasAddress: Boolean(streetPart || (endBairro && endCid) || endCep),
    priorityKey: prioKey,
    priorityLabel: os?.prioridade || 'Normal',
    priorityRank: PRIORITY_RANK[prioKey] ?? 2,
    isInProgress
  };
}

export function sortRouteStops(stops = []) {
  return [...stops].sort((a, b) => {
    if (a.isInProgress !== b.isInProgress) {
      return a.isInProgress ? -1 : 1;
    }
    if (a.priorityRank !== b.priorityRank) {
      return a.priorityRank - b.priorityRank;
    }
    const cityCmp = (a.city || '').localeCompare(b.city || '', 'pt-BR');
    if (cityCmp !== 0) return cityCmp;
    return (a.clientName || '').localeCompare(b.clientName || '', 'pt-BR');
  });
}

export function buildGoogleMapsRouteUrl(selectedStops = [], { useCurrentLocation = true } = {}) {
  const validStops = selectedStops
    .filter((s) => s && s.mapsQuery)
    .slice(0, MAX_MAPS_ROUTE_STOPS);

  if (validStops.length === 0) return '';

  const params = new URLSearchParams();
  params.set('api', '1');
  params.set('travelmode', 'driving');

  if (validStops.length === 1) {
    params.set('destination', validStops[0].mapsQuery);
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  if (useCurrentLocation) {
    const destination = validStops[validStops.length - 1];
    const waypoints = validStops.slice(0, -1).map((s) => s.mapsQuery);
    params.set('destination', destination.mapsQuery);
    if (waypoints.length > 0) {
      params.set('waypoints', waypoints.join('|'));
    }
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  const origin = validStops[0];
  const destination = validStops[validStops.length - 1];
  const waypoints = validStops.slice(1, -1).map((s) => s.mapsQuery);
  params.set('origin', origin.mapsQuery);
  params.set('destination', destination.mapsQuery);
  if (waypoints.length > 0) {
    params.set('waypoints', waypoints.join('|'));
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
