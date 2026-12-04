import { detectBrand, extractPrinterInfo } from '../equipamentos/brandDetector';

const normalizeToken = (str = '') =>
  String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

const BRAND_LABELS = {
  HP: 'HP',
  LEXMARK: 'Lexmark',
  BROTHER: 'Brother',
  SAMSUNG: 'Samsung',
  PANTUM: 'Pantum',
  'KONICA MINOLTA': 'Konica Minolta',
  RICOH: 'Ricoh',
  KYOCERA: 'Kyocera',
  CANON: 'Canon',
  EPSON: 'Epson',
  XEROX: 'Xerox',
  OKI: 'OKI',
  REPORT: 'Report / Papel',
  MULTIMARCA: 'Multimarca',
  OUTROS: 'Outros'
};

export const formatBrandLabel = (rawBrand = '') => {
  const clean = String(rawBrand || '').trim().toUpperCase();
  if (!clean) return 'Multimarca';
  return BRAND_LABELS[clean] || clean.toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase());
};

export const getBrandAccent = (marca = '') => {
  const b = String(marca || '').toLowerCase();
  if (b.includes('hp')) return { bg: 'rgba(0, 150, 214, 0.16)', border: 'rgba(0, 150, 214, 0.4)', text: '#38bdf8' };
  if (b.includes('lexmark')) return { bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.4)', text: '#34d399' };
  if (b.includes('brother')) return { bg: 'rgba(59, 130, 246, 0.16)', border: 'rgba(59, 130, 246, 0.4)', text: '#60a5fa' };
  if (b.includes('samsung')) return { bg: 'rgba(99, 102, 241, 0.16)', border: 'rgba(99, 102, 241, 0.4)', text: '#818cf8' };
  if (b.includes('pantum')) return { bg: 'rgba(6, 182, 212, 0.16)', border: 'rgba(6, 182, 212, 0.4)', text: '#22d3ee' };
  if (b.includes('konica')) return { bg: 'rgba(168, 85, 247, 0.16)', border: 'rgba(168, 85, 247, 0.4)', text: '#c084fc' };
  if (b.includes('ricoh') || b.includes('canon') || b.includes('kyocera')) {
    return { bg: 'rgba(244, 63, 94, 0.16)', border: 'rgba(244, 63, 94, 0.4)', text: '#fb7185' };
  }
  if (b.includes('report')) return { bg: 'rgba(245, 158, 11, 0.16)', border: 'rgba(245, 158, 11, 0.4)', text: '#fbbf24' };
  return { bg: 'rgba(148, 163, 184, 0.16)', border: 'rgba(148, 163, 184, 0.35)', text: '#cbd5e1' };
};

/**
 * Interpreta o campo marca_modelo_compativel no padrão do Raupp ERP:
 * Ex: "HP - M408DN, MFP M432FDN" -> { marca: "HP", modelos: ["M408DN", "MFP M432FDN"], ... }
 */
export const parseSupplyCompatibility = (compatibilidade = '', nome = '') => {
  const raw = String(compatibilidade || '').trim();

  if (!raw || raw.toLowerCase() === 'multimarca') {
    const inferred = detectBrand(nome);
    const marca = inferred ? formatBrandLabel(inferred) : 'Multimarca';
    return {
      marca,
      modelos: [],
      groupKey: `${marca.toUpperCase()}::GERAL`,
      groupLabel: marca === 'Multimarca' ? 'Multimarca / Uso Geral' : `${marca} — Uso Geral`
    };
  }

  let rawMarca = '';
  let rawModelsPart = raw;

  const dashSplit = raw.match(/^([^-–—]+?)\s+[-–—]\s+(.+)$/);
  if (dashSplit) {
    rawMarca = dashSplit[1].trim();
    rawModelsPart = dashSplit[2].trim();
  } else {
    const tightDashSplit = raw.match(/^([^-–—]+?)[-–—](.+)$/);
    const tightCandidate = tightDashSplit ? tightDashSplit[1].trim().toUpperCase() : '';
    if (tightDashSplit && (BRAND_LABELS[tightCandidate] || detectBrand(tightCandidate))) {
      rawMarca = tightDashSplit[1].trim();
      rawModelsPart = tightDashSplit[2].trim();
    } else {
      const detected = detectBrand(raw) || detectBrand(nome);
      if (detected) {
        rawMarca = detected;
      }
    }
  }

  const marca = formatBrandLabel(rawMarca || detectBrand(nome) || 'Outros');

  const modelos = rawModelsPart
    .split(/[,;/|]+/)
    .map((m) => m.trim().toUpperCase())
    .filter(Boolean);

  const uniqueModelos = Array.from(new Set(modelos));
  const canonicalSorted = [...uniqueModelos].sort((a, b) => a.localeCompare(b));

  const groupKey = canonicalSorted.length > 0
    ? `${marca.toUpperCase()}::${canonicalSorted.join('|')}`
    : `${marca.toUpperCase()}::GERAL`;

  const groupLabel = canonicalSorted.length > 0
    ? `${marca} — ${canonicalSorted.join(', ')}`
    : `${marca} — Geral`;

  return {
    marca,
    modelos: canonicalSorted,
    groupKey,
    groupLabel
  };
};

/**
 * Agrupa uma lista de produtos da maleta por Marca + conjunto de Modelos compatíveis.
 */
export const groupSuppliesByModel = (items = []) => {
  const groupsMap = new Map();

  items.forEach((item) => {
    const parsed = parseSupplyCompatibility(item.compatibilidade, item.nome);
    const enrichedItem = {
      ...item,
      marcaCompat: parsed.marca,
      modelosCompat: parsed.modelos,
      groupKey: parsed.groupKey,
      groupLabel: parsed.groupLabel
    };

    if (!groupsMap.has(parsed.groupKey)) {
      groupsMap.set(parsed.groupKey, {
        key: parsed.groupKey,
        marca: parsed.marca,
        modelos: parsed.modelos,
        label: parsed.groupLabel,
        items: [],
        totalUnidades: 0,
        alertas: 0
      });
    }

    const group = groupsMap.get(parsed.groupKey);
    group.items.push(enrichedItem);
    group.totalUnidades += item.quantidade || 0;
    if ((item.quantidade || 0) <= (item.qtdMinima || 1)) {
      group.alertas += 1;
    }
  });

  return Array.from(groupsMap.values())
    .map((group) => ({
      ...group,
      items: group.items.sort((a, b) => a.nome.localeCompare(b.nome))
    }))
    .sort((a, b) => a.marca.localeCompare(b.marca) || a.label.localeCompare(b.label));
};

/**
 * Extrai lista ordenada de marcas e modelos individuais para filtros da Maleta.
 */
export const extractSupplyFilters = (items = []) => {
  const brandCounts = new Map();
  const modelsByBrand = new Map();

  items.forEach((item) => {
    const { marca, modelos } = parseSupplyCompatibility(item.compatibilidade, item.nome);
    brandCounts.set(marca, (brandCounts.get(marca) || 0) + 1);

    if (!modelsByBrand.has(marca)) {
      modelsByBrand.set(marca, new Set());
    }
    modelos.forEach((m) => modelsByBrand.get(marca).add(m));
  });

  const brands = Array.from(brandCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const getModelsForBrand = (selectedBrand) => {
    const set = new Set();
    if (!selectedBrand || selectedBrand === 'todos') {
      modelsByBrand.forEach((modelSet) => {
        modelSet.forEach((m) => set.add(m));
      });
    } else if (modelsByBrand.has(selectedBrand)) {
      modelsByBrand.get(selectedBrand).forEach((m) => set.add(m));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  };

  return { brands, getModelsForBrand };
};

/**
 * Avalia a compatibilidade de um suprimento com a impressora de uma OS específica.
 * Retorna 'exact' (modelo compatível), 'brand' (mesma marca) ou 'other'.
 */
export const classifySupplyForOs = (peca, os) => {
  if (!os) return 'other';

  const equip = os.equipamento || {};
  const { detectedBrand, fullPrinterName } = extractPrinterInfo(equip, os);

  const printerTextNorm = normalizeToken(
    [
      fullPrinterName,
      equip.modelo,
      equip.nome_modelo,
      equip.modelo_nome,
      equip.descricao,
      os.os_equipamento_descricao
    ]
      .filter(Boolean)
      .join(' ')
  );

  const parsed = parseSupplyCompatibility(peca.compatibilidade, peca.nome);

  const genericBrands = new Set(['multimarca', 'outros', 'report / papel']);
  const supplyBrandLower = parsed.marca.toLowerCase();
  const printerBrandLower = (detectedBrand || '').toLowerCase();
  const hasBrandConflict =
    Boolean(printerBrandLower) &&
    !genericBrands.has(supplyBrandLower) &&
    supplyBrandLower !== printerBrandLower;

  if (hasBrandConflict) {
    return 'other';
  }

  // 1. Verifica correspondência exata de qualquer modelo listado na compatibilidade da peça
  if (printerTextNorm && parsed.modelos.length > 0) {
    const hasModelMatch = parsed.modelos.some((modelStr) => {
      const mNorm = normalizeToken(modelStr);
      if (mNorm.length < 3) return false;
      if (printerTextNorm.includes(mNorm)) return true;

      // Também testa a parte principal do modelo sem prefixos genéricos (MFP, HL, DCP, SL, BIZHUB)
      const coreModel = mNorm.replace(/^(MFP|BIZHUB|LASERJET|ECOSYS|WORKCENTRE|SL|HL|DCP|MFC)/, '');
      if (coreModel.length >= 4 && printerTextNorm.includes(coreModel)) {
        return true;
      }

      // E checa se o modelo principal da impressora está contido no texto do modelo da peça
      const rawPrinterModel = normalizeToken(equip.nome_modelo || equip.modelo_nome || (typeof equip.modelo === 'string' ? equip.modelo : ''));
      if (rawPrinterModel.length >= 4 && (mNorm.includes(rawPrinterModel) || rawPrinterModel.includes(mNorm))) {
        return true;
      }

      return false;
    });

    if (hasModelMatch) return 'exact';
  }

  // 2. Verifica correspondência pela marca da impressora
  if (printerBrandLower && supplyBrandLower === printerBrandLower) {
    return 'brand';
  }

  return 'other';
};
