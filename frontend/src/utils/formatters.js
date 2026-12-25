export function toUpperClean(value) {
  return String(value ?? '').trim().toUpperCase();
}

export function formatINR(value) {
  const num = Number(value) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

export function formatDisplayDate(isoDate) {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const monthIndex = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  if (Number.isNaN(year) || Number.isNaN(day) || !months[monthIndex]) {
    return isoDate;
  }
  return `${String(day).padStart(2, '0')} ${months[monthIndex]} ${year}`;
}

export function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function suggestEmployeeId(employees) {
  let maxNum = 0;
  for (const emp of employees) {
    const match = /^EMP-(\d+)$/i.exec(emp.id || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `EMP-${String(maxNum + 1).padStart(3, '0')}`;
}

const CATEGORY_PREFIX = {
  Laptop: 'LAP',
  Charger: 'CHG',
  Mobile: 'MOB',
  Earphones: 'EAR',
  Monitor: 'MON',
  Keyboard: 'KEY',
  Mouse: 'MOU',
  Accessory: 'ACC',
};

export function suggestAssetId(category, assets) {
  const prefix =
    CATEGORY_PREFIX[category] ||
    (category ? category.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() : 'AST') ||
    'AST';
  let maxNum = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  for (const asset of assets) {
    const match = re.exec(asset.id || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}
