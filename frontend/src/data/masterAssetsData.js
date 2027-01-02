export const LOCATION_COLUMNS = [
  { key: 'aBlock', label: 'A Office' },
  { key: 'bBlock', label: 'B Office' },
  { key: 'cBlock', label: 'C Office' },
  { key: 'lansloom', label: 'LANSLOOM' },
  { key: 'registeredOffice', label: 'Registered Office' },
  { key: 'stock', label: 'Stock' },
];

export function getAssetTotal(item) {
  if (!item) return 0;
  return (
    Number(item.aBlock || 0) +
    Number(item.bBlock || 0) +
    Number(item.cBlock || 0) +
    Number(item.lansloom || 0) +
    Number(item.registeredOffice || 0) +
    Number(item.stock || 0)
  );
}

export function getAssetTotalAmount(item) {
  if (!item) return 0;
  const qty = getAssetTotal(item);
  const unit = Math.max(0, Number(item.unitAmount || 0) || 0);
  return qty * unit;
}

export function normalizeMasterAsset(item) {
  const code = String(item?.assetId || item?.code || item?.id || '')
    .trim()
    .toUpperCase();
  const normalized = {
    ...item,
    id: code,
    assetId: code,
    name: String(item?.name ?? '').trim().toUpperCase(),
    aBlock: Math.max(0, Number(item?.aBlock || 0) || 0),
    bBlock: Math.max(0, Number(item?.bBlock || 0) || 0),
    cBlock: Math.max(0, Number(item?.cBlock || 0) || 0),
    lansloom: Math.max(0, Number(item?.lansloom || 0) || 0),
    registeredOffice: Math.max(0, Number(item?.registeredOffice || 0) || 0),
    stock: Math.max(0, Number(item?.stock || 0) || 0),
    unitAmount: Math.max(0, Number(item?.unitAmount || 0) || 0),
  };
  const total = getAssetTotal(normalized);
  return {
    ...normalized,
    total,
    totalAmount: total * normalized.unitAmount,
  };
}

export function suggestNextMasterAssetId(masterAssets) {
  let maxNum = 0;
  for (const item of masterAssets) {
    const candidate = item?.assetId || item?.id || '';
    const match = /^MA-(\d+)$/i.exec(candidate);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `MA-${String(maxNum + 1).padStart(2, '0')}`;
}

export function findMatchingMasterAsset(
  masterAssets,
  { categoryKey = '', categoryLabel = '', itemName = '' } = {}
) {
  const key = String(categoryKey || '').trim().toLowerCase();
  const label = String(categoryLabel || '').trim().toLowerCase();
  const name = String(itemName || '').trim().toLowerCase();
  const combined = `${label} ${name}`.trim();

  const findByName = (target) =>
    masterAssets.find((m) => m.name.trim().toLowerCase() === target.toLowerCase());

  // 1. Direct mapping for the 10 standard employee allotment categories
  if (key === 'mobile') return findByName('MOBILE') || null;
  if (key === 'mobilecharger') return findByName('MOBILE CHARGER') || null;
  if (key === 'laptop') {
    if (/\bcomputer\b/i.test(name) && !/\blaptop\b/i.test(name)) {
      return findByName('COMPUTER') || findByName('LAPTOP') || null;
    }
    return findByName('LAPTOP') || null;
  }
  if (key === 'laptopcharger') return findByName('LAPTOP CHARGER') || null;
  if (key === 'mouse') return findByName('MOUSE') || null;
  if (key === 'mousepad') return findByName('MOUSE PAD') || null;
  if (key === 'earphone') {
    return (
      findByName('EARPHONE & HEADPHONE') ||
      findByName('EARPHONE & HADEPHONE') ||
      null
    );
  }
  if (key === 'keyboard') return findByName('keyboard') || null;
  if (key === 'printer') {
    if (/thermal/i.test(name)) {
      return findByName('THERMAL PRINTER') || findByName('PRINTER') || null;
    }
    return findByName('PRINTER') || null;
  }
  if (key === 'pentab') return findByName('PENTAB') || null;

  // 2. Exact name match against Master Inventory
  if (label) {
    const exactLabel = findByName(label);
    if (exactLabel) return exactLabel;
  }
  if (name) {
    const exactName = findByName(name);
    if (exactName) return exactName;
  }

  // 3. Keyword-based smart matching for Individual Assets / Custom / Additional gear
  const keywordRules = [
    { re: /laptop\s*charger/i, target: 'LAPTOP CHARGER' },
    { re: /mobile\s*charger/i, target: 'MOBILE CHARGER' },
    { re: /mouse\s*pad/i, target: 'MOUSE PAD' },
    { re: /earphone|headphone|earbud/i, target: 'EARPHONE & HEADPHONE' },
    { re: /ring\s*light/i, target: 'RING LIGHT IN USE' },
    { re: /webcam/i, target: 'WEBCAM' },
    { re: /pentab|wacom/i, target: 'PENTAB' },
    { re: /thermal\s*printer/i, target: 'THERMAL PRINTER' },
    { re: /printer/i, target: 'PRINTER' },
    { re: /keyboard/i, target: 'keyboard' },
    { re: /monitor/i, target: 'MONITOR' },
    { re: /\blaptop\b(?!\s*(stand|bag|cover|case|sleeve|charger))/i, target: 'LAPTOP' },
    { re: /\b(computer|desktop)\b(?!\s*(table|stand|chair))/i, target: 'COMPUTER' },
    { re: /\b(mobile|phone)\b(?!\s*(stand|cover|case|holder|charger))/i, target: 'MOBILE' },
    { re: /\bmouse\b(?!\s*pad)/i, target: 'MOUSE' },
    { re: /charger/i, target: 'MOBILE CHARGER' },
    { re: /extension\s*board/i, target: 'Extension Board' },
    { re: /inverter/i, target: 'Inverter' },
  ];

  for (const rule of keywordRules) {
    if (rule.re.test(combined)) {
      const hit = findByName(rule.target);
      if (hit) return hit;
    }
  }

  // 4. Exact-word fallback (avoid matching "LAPTOP STAND" onto "LAPTOP")
  return (
    masterAssets.find((m) => {
      const mn = m.name.trim().toLowerCase();
      return mn.length >= 3 && (mn === name || (label && mn === label));
    }) || null
  );
}

export function incrementMasterInventoryStock(
  masterAssets,
  { categoryKey = '', categoryLabel = '', itemName = '', qty = 1 } = {}
) {
  const delta = Math.max(1, Number(qty) || 1);
  const matched = findMatchingMasterAsset(masterAssets, {
    categoryKey,
    categoryLabel,
    itemName,
  });

  if (matched) {
    const nextMasterAssets = masterAssets.map((m) =>
      m.id === matched.id
        ? normalizeMasterAsset({ ...m, stock: (Number(m.stock) || 0) + delta })
        : m
    );
    return {
      nextMasterAssets,
      matchedId: matched.id,
      matchedName: matched.name,
      createdNew: false,
    };
  }

  const newId = suggestNextMasterAssetId(masterAssets);
  const isGenericLabel =
    !categoryLabel || /^additional/i.test(categoryLabel.trim());
  const newName = (
    (isGenericLabel ? itemName : categoryLabel) ||
    itemName ||
    'Returned Asset'
  ).trim();
  const created = normalizeMasterAsset({
    id: newId,
    name: newName,
    aBlock: 0,
    bBlock: 0,
    cBlock: 0,
    lansloom: 0,
    registeredOffice: 0,
    stock: delta,
  });

  return {
    nextMasterAssets: [...masterAssets, created],
    matchedId: created.id,
    matchedName: created.name,
    createdNew: true,
  };
}

export const masterAssetsData = [
  { id: 'MA-01', name: 'Office Chair', aBlock: 20, bBlock: 16, cBlock: 29, lansloom: 3, registeredOffice: 2, stock: 0, total: 70 },
  { id: 'MA-02', name: 'Normal Office Chair', aBlock: 4, bBlock: 2, cBlock: 0, lansloom: 1, registeredOffice: 0, stock: 0, total: 7 },
  { id: 'MA-03', name: 'Table 3*2', aBlock: 14, bBlock: 6, cBlock: 17, lansloom: 5, registeredOffice: 0, stock: 0, total: 42 },
  { id: 'MA-04', name: 'Table 6*3', aBlock: 4, bBlock: 1, cBlock: 6, lansloom: 0, registeredOffice: 0, stock: 0, total: 11 },
  { id: 'MA-05', name: 'Conference Table', aBlock: 0, bBlock: 2, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-06', name: 'Split AC', aBlock: 1, bBlock: 0, cBlock: 1, lansloom: 1, registeredOffice: 1, stock: 0, total: 4 },
  { id: 'MA-07', name: 'Cassette AC', aBlock: 1, bBlock: 1, cBlock: 1, lansloom: 0, registeredOffice: 0, stock: 0, total: 3 },
  { id: 'MA-08', name: 'Camera', aBlock: 6, bBlock: 8, cBlock: 7, lansloom: 2, registeredOffice: 0, stock: 1, total: 24 },
  { id: 'MA-09', name: 'Selling Fan', aBlock: 8, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 3, total: 11 },
  { id: 'MA-10', name: 'Wall fan', aBlock: 0, bBlock: 4, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 2, total: 6 },
  { id: 'MA-11', name: 'Cooler', aBlock: 0, bBlock: 0, cBlock: 2, lansloom: 0, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-12', name: 'LED TUBE Light', aBlock: 4, bBlock: 4, cBlock: 8, lansloom: 8, registeredOffice: 0, stock: 0, total: 24 },
  { id: 'MA-13', name: 'TUBE Light', aBlock: 7, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 7 },
  { id: 'MA-14', name: 'Wifi Rauter', aBlock: 1, bBlock: 2, cBlock: 2, lansloom: 0, registeredOffice: 1, stock: 0, total: 6 },
  { id: 'MA-15', name: 'Bulb light', aBlock: 0, bBlock: 6, cBlock: 2, lansloom: 0, registeredOffice: 0, stock: 0, total: 8 },
  { id: 'MA-16', name: 'String light', aBlock: 0, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 4, total: 4 },
  { id: 'MA-17', name: 'Mics Stand', aBlock: 0, bBlock: 0, cBlock: 0, lansloom: 2, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-18', name: 'Mics', aBlock: 0, bBlock: 0, cBlock: 0, lansloom: 2, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-19', name: 'Wooden office table', aBlock: 1, bBlock: 1, cBlock: 0, lansloom: 0, registeredOffice: 1, stock: 0, total: 3 },
  { id: 'MA-20', name: 'Drawer', aBlock: 1, bBlock: 2, cBlock: 2, lansloom: 0, registeredOffice: 0, stock: 0, total: 5 },
  { id: 'MA-21', name: 'Inverter', aBlock: 1, bBlock: 1, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 1, total: 3 },
  { id: 'MA-22', name: 'Batary', aBlock: 1, bBlock: 1, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-23', name: 'Stabilizer', aBlock: 0, bBlock: 1, cBlock: 1, lansloom: 0, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-24', name: 'ELECTRIC BOARD', aBlock: 28, bBlock: 8, cBlock: 19, lansloom: 9, registeredOffice: 0, stock: 1, total: 65 },
  { id: 'MA-25', name: 'POSTER', aBlock: 0, bBlock: 5, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 15, total: 20 },
  { id: 'MA-26', name: 'FIRE EXTINGUISHER', aBlock: 1, bBlock: 2, cBlock: 1, lansloom: 0, registeredOffice: 0, stock: 0, total: 4 },
  { id: 'MA-27', name: 'CARROM', aBlock: 1, bBlock: 0, cBlock: 1, lansloom: 0, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-28', name: 'CHESS', aBlock: 1, bBlock: 0, cBlock: 1, lansloom: 0, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-29', name: 'WHITE BOARD', aBlock: 1, bBlock: 1, cBlock: 1, lansloom: 0, registeredOffice: 2, stock: 0, total: 5 },
  { id: 'MA-30', name: 'WATCH', aBlock: 0, bBlock: 0, cBlock: 0, lansloom: 1, registeredOffice: 0, stock: 0, total: 1 },
  { id: 'MA-31', name: 'WATER DISPENSHER', aBlock: 1, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 1 },
  { id: 'MA-32', name: 'PLANT POT', aBlock: 7, bBlock: 2, cBlock: 3, lansloom: 0, registeredOffice: 0, stock: 0, total: 12 },
  { id: 'MA-33', name: 'RING LIGHT IN USE', aBlock: 0, bBlock: 1, cBlock: 2, lansloom: 2, registeredOffice: 4, stock: 0, total: 9 },
  { id: 'MA-34', name: 'GLASS', aBlock: 1, bBlock: 3, cBlock: 1, lansloom: 0, registeredOffice: 0, stock: 1, total: 6 },
  { id: 'MA-35', name: 'CUP HOLDER', aBlock: 0, bBlock: 0, cBlock: 3, lansloom: 0, registeredOffice: 0, stock: 9, total: 12 },
  { id: 'MA-36', name: 'PEN HOLDER', aBlock: 1, bBlock: 5, cBlock: 1, lansloom: 0, registeredOffice: 0, stock: 0, total: 7 },
  { id: 'MA-37', name: 'PRINTER', aBlock: 0, bBlock: 1, cBlock: 1, lansloom: 0, registeredOffice: 2, stock: 0, total: 4 },
  { id: 'MA-38', name: 'THERMAL PRINTER', aBlock: 1, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 1 },
  { id: 'MA-39', name: 'LEMINATION DEVICE', aBlock: 1, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 1 },
  { id: 'MA-40', name: 'MOUSE PAD', aBlock: 3, bBlock: 0, cBlock: 10, lansloom: 0, registeredOffice: 0, stock: 2, total: 15 },
  { id: 'MA-41', name: 'LED TV', aBlock: 0, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 1, stock: 0, total: 1 },
  { id: 'MA-42', name: 'PencilAi Pro 75-inch', aBlock: 0, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 1, stock: 0, total: 1 },
  { id: 'MA-43', name: 'keyboard', aBlock: 1, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 2, stock: 3, total: 6 },
  { id: 'MA-44', name: 'WEBCAM', aBlock: 0, bBlock: 7, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 7 },
  { id: 'MA-45', name: 'PENTAB', aBlock: 0, bBlock: 7, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 1, total: 8 },
  { id: 'MA-46', name: 'COMPUTER', aBlock: 0, bBlock: 0, cBlock: 2, lansloom: 0, registeredOffice: 2, stock: 0, total: 4 },
  { id: 'MA-47', name: 'Extension Board', aBlock: 1, bBlock: 1, cBlock: 2, lansloom: 0, registeredOffice: 0, stock: 0, total: 4 },
  { id: 'MA-48', name: 'LAPTOP', aBlock: 3, bBlock: 8, cBlock: 21, lansloom: 1, registeredOffice: 0, stock: 1, total: 34 },
  { id: 'MA-49', name: 'LAPTOP CHARGER', aBlock: 30, bBlock: 0, cBlock: 0, lansloom: 1, registeredOffice: 0, stock: 3, total: 34 },
  { id: 'MA-50', name: 'MOBILE', aBlock: 22, bBlock: 10, cBlock: 27, lansloom: 2, registeredOffice: 0, stock: 6, total: 67 },
  { id: 'MA-51', name: 'MOUSE', aBlock: 4, bBlock: 8, cBlock: 18, lansloom: 0, registeredOffice: 0, stock: 1, total: 31 },
  { id: 'MA-52', name: 'MOBILE CHARGER', aBlock: 20, bBlock: 7, cBlock: 15, lansloom: 1, registeredOffice: 0, stock: 1, total: 44 },
  { id: 'MA-53', name: 'EARPHONE & HEADPHONE', aBlock: 15, bBlock: 4, cBlock: 18, lansloom: 0, registeredOffice: 0, stock: 0, total: 37 },
  { id: 'MA-54', name: 'BOOKSHELF', aBlock: 1, bBlock: 1, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 1, total: 3 },
  { id: 'MA-55', name: 'IRON RACK', aBlock: 2, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-56', name: 'Podcast Chair', aBlock: 0, bBlock: 0, cBlock: 0, lansloom: 2, registeredOffice: 0, stock: 0, total: 2 },
  { id: 'MA-57', name: 'Storage Bench', aBlock: 1, bBlock: 0, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 1 },
  { id: 'MA-58', name: 'Sofa', aBlock: 0, bBlock: 1, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 1 },
  { id: 'MA-59', name: 'DVR', aBlock: 1, bBlock: 1, cBlock: 1, lansloom: 0, registeredOffice: 0, stock: 0, total: 3 },
  { id: 'MA-60', name: 'MONITOR', aBlock: 1, bBlock: 1, cBlock: 0, lansloom: 0, registeredOffice: 0, stock: 0, total: 2 },
];
