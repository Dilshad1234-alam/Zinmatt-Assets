export const ALLOTMENT_CATEGORIES = [
  { key: 'mobile', label: 'Mobile', shortLabel: 'Mobile' },
  { key: 'mobileCharger', label: 'Mobile Charger', shortLabel: 'M. Charger' },
  { key: 'laptop', label: 'Laptop / Computer', shortLabel: 'Laptop' },
  { key: 'laptopCharger', label: 'Laptop Charger', shortLabel: 'L. Charger' },
  { key: 'mouse', label: 'Mouse', shortLabel: 'Mouse' },
  { key: 'mousePad', label: 'Mouse Pad', shortLabel: 'Mouse Pad' },
  { key: 'earphone', label: 'Earphone & Headphone', shortLabel: 'Earphone' },
  { key: 'keyboard', label: 'Keyboard', shortLabel: 'Keyboard' },
  { key: 'printer', label: 'Printer', shortLabel: 'Printer', hasCode: true },
  { key: 'pentab', label: 'Pentab', shortLabel: 'Pentab', hasCode: true },
];

export function createEmptyEmployeeAssets() {
  return {
    mobile: null,
    mobileCharger: null,
    laptop: null,
    laptopCharger: null,
    mouse: null,
    mousePad: null,
    earphone: null,
    keyboard: null,
    printer: null,
    pentab: null,
    additional: [],
    custom: [],
  };
}

export function toUpperClean(value) {
  return String(value ?? '').trim().toUpperCase();
}

export function isStockPlaceholderRecord(emp) {
  if (!emp) return false;
  return String(emp.status || '').trim().toLowerCase() === 'stock';
}

export function normalizeEmployee(emp) {
  const baseAssets = createEmptyEmployeeAssets();
  const srcAssets = emp?.assets || {};
  for (const cat of ALLOTMENT_CATEGORIES) {
    const val = srcAssets[cat.key];
    if (val && typeof val === 'object' && toUpperClean(val.model)) {
      baseAssets[cat.key] = {
        model: toUpperClean(val.model),
        qty: Math.max(1, Number(val.qty) || 1),
        inUse: val.inUse !== undefined ? Boolean(val.inUse) : true,
        ...(cat.hasCode ? { code: toUpperClean(val.code) } : {}),
      };
    } else {
      baseAssets[cat.key] = null;
    }
  }
  baseAssets.additional = Array.isArray(srcAssets.additional)
    ? srcAssets.additional
        .map((item) => toUpperClean(item))
        .filter(Boolean)
    : [];

  baseAssets.custom = Array.isArray(srcAssets.custom)
    ? srcAssets.custom
        .filter((item) => item && typeof item === 'object' && toUpperClean(item.model))
        .map((item, idx) => ({
          id: toUpperClean(item.id || `CUS-${idx + 1}`),
          category: toUpperClean(item.category || 'ASSET') || 'ASSET',
          model: toUpperClean(item.model),
          qty: Math.max(1, Number(item.qty) || 1),
          inUse: item.inUse !== undefined ? Boolean(item.inUse) : true,
          code: toUpperClean(item.code),
        }))
    : [];

  return {
    id: toUpperClean(emp?.id) || 'EMP-000',
    name: toUpperClean(emp?.name) || 'UNNAMED',
    phone: String(emp?.phone || '').trim(),
    department: toUpperClean(emp?.department),
    status: String(emp?.status || 'Active').trim() || 'Active',
    assets: baseAssets,
  };
}

export function getEmployeeAllottedCount(emp) {
  const assets = emp?.assets;
  if (!assets) return 0;
  let total = 0;
  for (const cat of ALLOTMENT_CATEGORIES) {
    const item = assets[cat.key];
    if (item && item.model) {
      total += Math.max(1, Number(item.qty) || 1);
    }
  }
  if (Array.isArray(assets.custom)) {
    for (const item of assets.custom) {
      if (item && item.model) {
        total += Math.max(1, Number(item.qty) || 1);
      }
    }
  }
  if (Array.isArray(assets.additional)) {
    total += assets.additional.filter(Boolean).length;
  }
  return total;
}

export function getEmployeeCategoryTags(emp) {
  const assets = emp?.assets;
  if (!assets) return [];
  const tags = [];
  for (const cat of ALLOTMENT_CATEGORIES) {
    const item = assets[cat.key];
    if (item && item.model) {
      tags.push({
        key: cat.key,
        label: cat.shortLabel,
        qty: Math.max(1, Number(item.qty) || 1),
        damaged: /damage/i.test(item.model),
      });
    }
  }
  if (Array.isArray(assets.custom)) {
    for (const item of assets.custom) {
      if (item && item.model) {
        tags.push({
          key: item.id,
          label: item.category,
          qty: Math.max(1, Number(item.qty) || 1),
          damaged: /damage/i.test(item.model) || /damage/i.test(item.category),
        });
      }
    }
  }
  if (Array.isArray(assets.additional) && assets.additional.length > 0) {
    tags.push({
      key: 'additional',
      label: 'Extra Gear',
      qty: assets.additional.length,
      damaged: assets.additional.some((a) => /damage/i.test(a)),
    });
  }
  return tags;
}

export function hasEmployeeDamageFlag(emp) {
  if (!emp) return false;
  if (/damage|flagged/i.test(emp.status || '')) return true;
  const assets = emp.assets || {};
  for (const cat of ALLOTMENT_CATEGORIES) {
    const item = assets[cat.key];
    if (item && /damage/i.test(item.model || '')) return true;
  }
  if (
    Array.isArray(assets.custom) &&
    assets.custom.some((c) => /damage/i.test(c.model || '') || /damage/i.test(c.category || ''))
  ) {
    return true;
  }
  if (
    Array.isArray(assets.additional) &&
    assets.additional.some((a) => /damage/i.test(a))
  ) {
    return true;
  }
  return false;
}

export function splitEmployeeNameAndTag(fullName) {
  const raw = String(fullName || '').trim();
  const parenMatch = /^(.*?)\s*\(\s*([^)]+?)\s*\)\s*$/.exec(raw);
  if (parenMatch && parenMatch[1].trim()) {
    return { displayName: parenMatch[1].trim(), tag: parenMatch[2].trim() };
  }
  const bracketMatch = /^(.*?)\s*\[\s*([^\]]+?)\s*\]\s*$/.exec(raw);
  if (bracketMatch && bracketMatch[1].trim()) {
    return { displayName: bracketMatch[1].trim(), tag: bracketMatch[2].trim() };
  }
  return { displayName: raw, tag: '' };
}

export function getEmployeeSearchableText(emp) {
  const parts = [emp.name, emp.id, emp.phone, emp.department, emp.status];
  const assets = emp.assets || {};
  for (const cat of ALLOTMENT_CATEGORIES) {
    const item = assets[cat.key];
    if (item) {
      parts.push(cat.label, item.model, item.code || '');
    }
  }
  if (Array.isArray(assets.custom)) {
    for (const item of assets.custom) {
      if (item) parts.push(item.category, item.model, item.code || '');
    }
  }
  if (Array.isArray(assets.additional)) {
    parts.push(...assets.additional);
  }
  return parts.filter(Boolean).join(' ').toLowerCase();
}

export function getPendingAndDamageNotes(employees) {
  const notes = [];
  for (const emp of employees) {
    const assets = emp.assets || {};
    // Check damaged items
    for (const cat of ALLOTMENT_CATEGORIES) {
      const item = assets[cat.key];
      if (item && /damage/i.test(item.model || '')) {
        notes.push({
          id: `${emp.id}-${cat.key}`,
          employeeId: emp.id,
          employeeName: emp.name,
          type: 'damage',
          badge: 'Damaged',
          detail: `${cat.label}: ${item.model}`,
        });
      }
    }
    if (Array.isArray(assets.custom)) {
      for (const item of assets.custom) {
        if (item && (/damage/i.test(item.model || '') || /damage/i.test(item.category || ''))) {
          notes.push({
            id: `${emp.id}-${item.id}`,
            employeeId: emp.id,
            employeeName: emp.name,
            type: 'damage',
            badge: 'Damaged',
            detail: `${item.category}: ${item.model}`,
          });
        }
      }
    }
    // Check stock pool entries
    if (emp.status === 'Stock') {
      const summary = ALLOTMENT_CATEGORIES.map((c) => assets[c.key])
        .filter((x) => x && x.model)
        .map((x) => x.model)
        .join(', ');
      notes.push({
        id: `${emp.id}-stock`,
        employeeId: emp.id,
        employeeName: emp.name,
        type: 'stock',
        badge: 'Stock Pool',
        detail: summary || 'Reserve stock items',
      });
    }
  }
  return notes;
}

export const employeeAllotmentsData = [
  {
    id: 'EMP-001', name: 'Manish Rawat', phone: '72503 57369', status: 'Active',
    assets: {
      mobile: { model: 'IQOO Z7 PRO', qty: 1, inUse: true },
      mobileCharger: { model: 'VIVO 66W FLASH CHARGER', qty: 1, inUse: true },
      laptop: { model: 'ASUS', qty: 1, inUse: true },
      laptopCharger: { model: 'ASUS LAPTOP CHARGER', qty: 1, inUse: true },
      mouse: null, mousePad: null, earphone: null, keyboard: null, printer: null,
      pentab: { model: 'PENTAB 1', qty: 1, code: '', inUse: false },
      additional: []
    }
  },
  {
    id: 'EMP-002', name: 'Randheer Rawat', phone: '7079185079', status: 'Active',
    assets: {
      mobile: { model: 'MOTOROLA G85 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'MOTOROLA 20W CHARGER', qty: 1, inUse: true },
      laptop: { model: 'COMPUTER, LAPTOP (ASUS)', qty: 2, inUse: true },
      laptopCharger: { model: 'ASUS LAPTOP CHARGER', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'ZEBRONICS', qty: 1, inUse: true },
      keyboard: { model: 'ZEBRONICS', qty: 1, inUse: true },
      printer: null,
      pentab: { model: 'PENTAB 2', qty: 1, code: '', inUse: true },
      additional: ['IQOO Z7 Pro 5G', 'VIVO 66W FLASH CHARGER', 'RING LIGHT']
    }
  },
  {
    id: 'EMP-003', name: 'Amardeep Rawat', phone: '9341293197', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (MOTO, SAMSUNG)', qty: 2, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'COMPUTER & ASUS', qty: 2, inUse: true },
      laptopCharger: { model: 'ATP-150CH CHARGER', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'BOAT', qty: 1, inUse: true },
      keyboard: { model: 'ZEBRONICS', qty: 1, inUse: true },
      printer: null,
      pentab: { model: 'PENTAB 3', qty: 1, code: '', inUse: true },
      additional: ['RING LIGHT, WEBCAM']
    }
  },
  {
    id: 'EMP-004', name: 'Vikram Shahu', phone: '9508900796', status: 'Active',
    assets: {
      mobile: { model: 'IQOO Z9X 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'MI 10W - MDY-09-EJ', qty: 1, inUse: true },
      laptop: { model: 'ASUS TUF GAMING F15', qty: 1, inUse: true },
      laptopCharger: { model: 'ASUS-150CH B.', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: false },
      earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-005', name: 'siddharth', phone: '9117943063', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (IQOO V2X)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null,
      pentab: { model: 'PENTAB 4', qty: 1, code: '', inUse: true },
      additional: ['LAPTOP STAND, WEBCAM']
    }
  },
  {
    id: 'EMP-006', name: 'Raushan Sir', phone: '8252030245', status: 'Active',
    assets: {
      mobile: { model: 'REALME 14X 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'MOTOROLA CHARGER 20W', qty: 1, inUse: true },
      laptop: { model: 'ASUS VIVOBOOK 15 PRO', qty: 1, inUse: true },
      laptopCharger: { model: 'AUSU ADP120VH F', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null, earphone: null, keyboard: null, printer: null,
      pentab: { model: 'PENTAB 5', qty: 1, code: '', inUse: true },
      additional: ['WEBCAM- VU0072', 'RINGLIGHT, WEBCAMP']
    }
  },
  {
    id: 'EMP-007', name: 'Rahul Kr. Rao', phone: '7091700613', status: 'Active',
    assets: {
      mobile: { model: 'POCO M7 PRO, POCO C65', qty: 4, inUse: true },
      mobileCharger: { model: 'MI 10W - MDY-09-EJ', qty: 1, inUse: true },
      laptop: { model: 'ASUS VIVOBOOK 16 PRO', qty: 1, inUse: true },
      laptopCharger: { model: 'AUSU ADP120VH F', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-008', name: 'SEJAL', phone: '9102586322', status: 'Active',
    assets: {
      mobile: { model: 'POCO M7 PRO 5G, poco c65, PHONE (C8...)', qty: 3, inUse: true },
      mobileCharger: { model: 'MI 45W - MDY-17-EU', qty: 1, inUse: true },
      laptop: { model: 'ASUS VIVOBOOK 16X', qty: 1, inUse: true },
      laptopCharger: { model: 'ASUS A17-120P2A', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: { model: 'MI', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-009', name: 'Sana', phone: '6206106370', status: 'Active',
    assets: {
      mobile: { model: 'POCO M7 PRO 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'MI 45W - MDY-17-EU', qty: 1, inUse: true },
      laptop: { model: 'ASUS LAPTOP', qty: 1, inUse: true },
      laptopCharger: { model: 'Laptop Charger', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: { model: 'JBL', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-010', name: 'Manish Singh', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'POCO X5 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'ASUS VIVOBOOK PRO 15', qty: 1, inUse: true },
      laptopCharger: { model: 'ASUS-ADP-120VH F', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null,
      printer: { model: 'PRINTER', qty: 1, code: '', inUse: true },
      pentab: null,
      additional: ['ALMIRA']
    }
  },
  {
    id: 'EMP-011', name: 'Shubham Madhesiya', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'POCO M7 PRO', qty: 1, inUse: true },
      mobileCharger: { model: 'MI 10W - MDY-09-EJ', qty: 1, inUse: true },
      laptop: { model: 'ASUS', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: { model: 'BOAT', qty: 1, inUse: true },
      keyboard: null, printer: null,
      pentab: { model: 'WACOM-CTL672', qty: 1, code: '', inUse: true },
      additional: ['RINGLIGHTS', 'WEBCAMP']
    }
  },
  {
    id: 'EMP-012', name: 'Gopinath Das', phone: '', status: 'Active',
    assets: {
      mobile: null,
      mobileCharger: { model: 'MC-204 - 20W', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-013', name: 'Ranjana Yadav', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'POCO C65', qty: 1, inUse: false },
      mobileCharger: null, laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: false },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-014', name: 'Faizan Hussain', phone: '', status: 'Active',
    assets: {
      mobile: null, mobileCharger: null,
      laptop: { model: 'EDITER COMPUTER', qty: 1, inUse: true },
      laptopCharger: null,
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: null,
      keyboard: { model: 'ZEBRONICS', qty: 1, inUse: true },
      printer: null, pentab: null,
      additional: ['UPS']
    }
  },
  {
    id: 'EMP-015', name: 'Nishi', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'POCO C65', qty: 1, inUse: true },
      mobileCharger: { model: 'MI 10W - MDY-09-EJ', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'MI', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-016', name: 'Sania Tamanna', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'REDMI 13C 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'MC-204 - 20W TurboPower', qty: 1, inUse: true },
      laptop: { model: 'HP I5 LAPTOP', qty: 1, inUse: true },
      laptopCharger: { model: 'HP- N193', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: { model: 'JBL', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-017', name: 'Juhi Perveen', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'REDMI 13C 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'MI 10W - MDY-09-EJ', qty: 1, inUse: true },
      laptop: { model: 'HP', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: { model: 'BOAT', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-018', name: 'Nisha Bhardwaj', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'MOTO G85, 2 IQOO Z9X 5G, PHONE (C8...)', qty: 4, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'Asus Vivobook 15', qty: 1, inUse: true },
      laptopCharger: { model: 'ADP-45ZE B', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: { model: 'NOT UPDATE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-019', name: 'Chanchala Kumari', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'XIAOMI, PHONE (POCO)', qty: 2, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (DELL)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: null, mousePad: null, earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-020', name: 'MUNNA', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'REDMI 13C 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (ASUS)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: false },
      keyboard: null, printer: null, pentab: null,
      additional: ['LAPTOP STAND']
    }
  },
  {
    id: 'EMP-021', name: 'ANKITA', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'REDMI 13C 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: null, mousePad: null, earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-022', name: 'ALIYA', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'POCO C75 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: false },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-023', name: 'DILSHAD', phone: '', status: 'Active',
    assets: {
      mobile: null, mobileCharger: null, laptop: null, laptopCharger: null,
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: { model: 'KEYBOARD', qty: 1, inUse: false },
      printer: null, pentab: null,
      additional: ['LAPTOP STAND']
    }
  },
  {
    id: 'EMP-024', name: 'ALOK', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'REDMI NOTE 12 5G, NOTHING PHONE 2', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (ASUS)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null, earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-025', name: 'SAKSHI', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'MOTO G45 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: null,
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-026', name: 'AMAN ( VIDEO EDITER )', phone: '', status: 'Active',
    assets: {
      mobile: null, mobileCharger: null,
      laptop: { model: 'COMPUTER', qty: 1, inUse: true },
      laptopCharger: null,
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: { model: 'LOGITECH', qty: 1, inUse: true },
      earphone: null,
      keyboard: { model: 'KEYBOARD', qty: 1, inUse: true },
      printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-027', name: 'MADIHA', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'POCO C65, POCO C81, POCO 65, POCO C...', qty: 4, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'ZEBRONICS', qty: 1, inUse: true },
      mousePad: null, earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-028', name: 'ALIYA (B.A)', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'POCO M7 PRO 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: { model: 'MOUSE PAD', qty: 1, inUse: false },
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-029', name: 'SANJANA', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'MOTO G45 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: { model: 'MOUSE PAD', qty: 1, inUse: false },
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-030', name: 'ANJALI KUMARI', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'REDMI 13C 5G, MOTO G45 5G', qty: 2, inUse: true },
      mobileCharger: { model: 'ONLY 1 CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (ASUS)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: { model: 'MOUSE PAD', qty: 1, inUse: false },
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-031', name: 'MOHITA', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (POCO C65)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-032', name: 'AMINA', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (MOTO G45 5G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'ASUS VIVOBOOK PRO 15', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-033', name: 'SHIVANGI', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (REDMI 12 5G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-034', name: 'KOMAL SINGHA', phone: '', status: 'Flagged/Damage',
    assets: {
      mobile: { model: 'PHONE (MOTO G45 5G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'DAMAGE EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-035', name: 'MADHU RAJ', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (MOTO G45 5G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-036', name: 'KHUSHI YADAV', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (POCO C81X)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-037', name: 'SAKSHI KUMARI', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (POCO C 81X)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-038', name: 'RAFIYA KHAN', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (REDMI 12 5G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-039', name: 'KRITI KUMARI', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (POCO C65)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-040', name: 'KHUSHBOO SHARMA', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (MOTO G45 5G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-041', name: 'PRINCE KUMAR', phone: '', status: 'Active',
    assets: {
      mobile: null, mobileCharger: null,
      laptop: { model: 'LAPTOP (ASUS)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: null, earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-042', name: 'RAJ NANDANI', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'REDMI 13C 5G', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: null, earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-043', name: 'RIPIN KUMAR', phone: '', status: 'Active',
    assets: {
      mobile: null, mobileCharger: null,
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: null, mouse: null, mousePad: null, earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-044', name: 'SANNI KUMAR', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (VIVO T2X 5G)', qty: 1, inUse: true },
      mobileCharger: null,
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: null,
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-045', name: 'ANJALI KUMARI ( SALES )', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (POCO C81)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: { model: 'MOUSE PAD', qty: 1, inUse: true },
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-046', name: 'SANA SADRUDDIN', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (C65 4G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: true },
      mousePad: { model: 'MOUSE PAD', qty: 1, inUse: true },
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-047', name: 'NITISH PRAKASH', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'MOTO G45 5G', qty: 1, inUse: false },
      mobileCharger: null, laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null,
      additional: ['TABLE, LAMP, RINGLIGHT']
    }
  },
  {
    id: 'EMP-048', name: 'SADIYA NAAZ', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (MOTO G45 5G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-049', name: 'SUPRIYA SONAM', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (POCO C81X)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-050', name: 'KAJAL', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (POCO C65)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: { model: 'EARPHONE', qty: 1, inUse: true },
      keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-051', name: 'KHALID', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE (POCO M7 PRO 5G)', qty: 1, inUse: true },
      mobileCharger: { model: 'CHARGER', qty: 1, inUse: true },
      laptop: { model: 'LAPTOP (HP)', qty: 1, inUse: true },
      laptopCharger: { model: 'CHARGER', qty: 1, inUse: true },
      mouse: { model: 'MOUSE', qty: 1, inUse: false },
      mousePad: null, earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-052', name: 'ZINMATT', phone: '', status: 'Stock',
    assets: {
      mobile: { model: '4 PHONE IN STOCK', qty: 4, inUse: false },
      mobileCharger: null, laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  },
  {
    id: 'EMP-053', name: 'NISHA [MAMA]', phone: '', status: 'Active',
    assets: {
      mobile: { model: 'PHONE [POCO C65]', qty: 1, inUse: true },
      mobileCharger: null, laptop: null, laptopCharger: null, mouse: null, mousePad: null,
      earphone: null, keyboard: null, printer: null, pentab: null, additional: []
    }
  }
];
