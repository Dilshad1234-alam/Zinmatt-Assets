import { normalizeEmployee } from '../data/employeeAllotmentsData';
import { normalizeMasterAsset } from '../data/masterAssetsData';
import { toUpperClean } from '../utils/formatters';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || '/api'
).replace(/\/+$/, '');

async function request(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    options.timeoutMs || 20000
  );

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
      signal: controller.signal,
    });

    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = { error: text };
    }

    if (!response.ok) {
      const msg =
        payload?.error ||
        payload?.message ||
        payload?.details ||
        (response.status >= 500
          ? `Server error (HTTP ${response.status}) — please ensure the backend server is running.`
          : `HTTP ${response.status}`);
      throw new Error(msg);
    }

    return payload;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

// --- Mappers between MongoDB documents and UI state ---

export function fromApiMasterAsset(doc) {
  const code = toUpperClean(doc.assetId || doc.code || doc.id);
  return normalizeMasterAsset({
    id: code,
    assetId: code,
    name: doc.name,
    aBlock: doc.aOffice ?? doc.aBlock ?? 0,
    bBlock: doc.bOffice ?? doc.bBlock ?? 0,
    cBlock: doc.cOffice ?? doc.cBlock ?? 0,
    lansloom: doc.lansloom ?? 0,
    registeredOffice: doc.registeredOffice ?? 0,
    stock: doc.stock ?? 0,
    unitAmount: doc.unitAmount ?? 0,
  });
}

export function toApiMasterAsset(item) {
  const norm = normalizeMasterAsset(item);
  const code = toUpperClean(norm.assetId || norm.id);
  return {
    id: code,
    assetId: code,
    name: norm.name,
    aOffice: norm.aBlock,
    bOffice: norm.bBlock,
    cOffice: norm.cBlock,
    lansloom: norm.lansloom,
    registeredOffice: norm.registeredOffice,
    stock: norm.stock,
    total: norm.total,
    unitAmount: norm.unitAmount,
    totalAmount: norm.totalAmount,
  };
}

export function fromApiTrackedAsset(doc) {
  return {
    id: toUpperClean(doc.assetId || doc.id),
    name: toUpperClean(doc.name),
    subtitle: toUpperClean(doc.subtitle),
    category: toUpperClean(doc.category),
    serialNumber: toUpperClean(doc.serialNumber),
    assignedTo: doc.assignedTo ? toUpperClean(doc.assignedTo) : null,
    cost: Number(doc.purchaseCost ?? doc.cost ?? 0) || 0,
    status: doc.status || 'Available',
    createdAt: doc.createdAtDate || doc.createdAt || '',
  };
}

export function toApiTrackedAsset(item) {
  return {
    assetId: toUpperClean(item.id),
    name: toUpperClean(item.name),
    subtitle: toUpperClean(item.subtitle),
    category: toUpperClean(item.category),
    serialNumber: toUpperClean(item.serialNumber),
    assignedTo: item.assignedTo ? toUpperClean(item.assignedTo) : null,
    purchaseCost: Number(item.cost) || 0,
    status: item.status || 'Available',
    createdAtDate: item.createdAt || '',
  };
}

export function fromApiHandover(doc) {
  return {
    id: String(doc._id || doc.id),
    date: doc.date,
    action: doc.action,
    employeeId: toUpperClean(doc.employeeId),
    employeeName: toUpperClean(doc.employeeName),
    assetId: toUpperClean(doc.assetId),
    assetName: toUpperClean(doc.assetName),
    qty: Number(doc.qty) || 1,
    notes: toUpperClean(doc.conditionNotes ?? doc.notes),
  };
}

export function fromApiMaintenance(doc) {
  return {
    id: String(doc._id || doc.id),
    date: doc.date,
    employeeId: toUpperClean(doc.employeeId),
    employeeName: toUpperClean(doc.employeeName),
    assetId: toUpperClean(doc.assetId),
    assetName: toUpperClean(doc.assetName),
    source: doc.source || 'tracked-asset',
    targetKind: doc.targetKind || '',
    targetCategoryKey: doc.targetCategoryKey || '',
    targetCustomId: toUpperClean(doc.targetCustomId),
    issue: toUpperClean(doc.issue),
    cost: Number(doc.repairCost ?? doc.cost ?? 0) || 0,
    status: doc.status || 'Repair',
    notes: toUpperClean(doc.notes),
  };
}

export function fromApiPurchase(doc) {
  return {
    id: String(doc._id || doc.id),
    date: doc.date,
    item: toUpperClean(doc.item),
    vendor: toUpperClean(doc.vendor),
    quantity: Number(doc.quantity) || 1,
    unitCost: Number(doc.unitCost) || 0,
    total: Number(doc.total) || (Number(doc.quantity) || 1) * (Number(doc.unitCost) || 0),
    notes: toUpperClean(doc.invoiceNotes ?? doc.notes),
  };
}

export function fromApiAssetUnit(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id || doc.unitId),
    unitId: toUpperClean(doc.unitId),
    assetId: toUpperClean(doc.assetId),
    assetName: toUpperClean(doc.assetName),
    status: toUpperClean(doc.status || 'AVAILABLE') || 'AVAILABLE',
    assignedToEmployeeId: doc.assignedToEmployeeId
      ? toUpperClean(doc.assignedToEmployeeId)
      : null,
    assignedToEmployeeName: toUpperClean(doc.assignedToEmployeeName),
    assignedDate: String(doc.assignedDate || '').trim(),
    location: toUpperClean(doc.location || 'STOCK') || 'STOCK',
    modelDetail: toUpperClean(doc.modelDetail),
    notes: toUpperClean(doc.notes),
  };
}

export function normalizeApiState(apiState) {
  return {
    employees: Array.isArray(apiState?.employees)
      ? apiState.employees.map(normalizeEmployee)
      : [],
    masterAssets: Array.isArray(apiState?.masterAssets)
      ? apiState.masterAssets.map(fromApiMasterAsset)
      : [],
    assets: Array.isArray(apiState?.trackedAssets)
      ? apiState.trackedAssets.map(fromApiTrackedAsset)
      : [],
    handovers: Array.isArray(apiState?.handovers)
      ? apiState.handovers.map(fromApiHandover)
      : [],
    maintenance: Array.isArray(apiState?.maintenanceLogs)
      ? apiState.maintenanceLogs.map(fromApiMaintenance)
      : [],
    purchases: Array.isArray(apiState?.purchases)
      ? apiState.purchases.map(fromApiPurchase)
      : [],
    assetUnits: Array.isArray(apiState?.assetUnits)
      ? apiState.assetUnits.map(fromApiAssetUnit).filter(Boolean)
      : [],
  };
}

// --- API Methods ---

export async function fetchAppState() {
  const data = await request('/state');
  return normalizeApiState(data);
}

export async function bootstrapSeed(options = {}) {
  const data = await request('/bootstrap/seed', {
    method: 'POST',
    body: JSON.stringify(options),
  });
  return {
    summary: data.summary,
    state: normalizeApiState(data.state),
  };
}

export async function createEmployeeApi(employee) {
  const doc = await request('/employees', {
    method: 'POST',
    body: JSON.stringify(normalizeEmployee(employee)),
  });
  return normalizeEmployee(doc);
}

export async function updateEmployeeApi(employee) {
  const norm = normalizeEmployee(employee);
  const doc = await request(`/employees/${encodeURIComponent(norm.id)}`, {
    method: 'PUT',
    body: JSON.stringify(norm),
  });
  return normalizeEmployee(doc);
}

export async function deleteEmployeeApi(id) {
  return request(`/employees/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function saveMasterAssetApi(item, isExisting, previousId = '') {
  const payload = toApiMasterAsset(item);
  const targetId = toUpperClean(previousId || payload.id);
  const doc = isExisting
    ? await request(`/master-assets/${encodeURIComponent(targetId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      })
    : await request('/master-assets', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
  return {
    masterAsset: fromApiMasterAsset(doc),
    createdUnits: Array.isArray(doc.createdUnits)
      ? doc.createdUnits.map(fromApiAssetUnit).filter(Boolean)
      : null,
    units: Array.isArray(doc.units)
      ? doc.units.map(fromApiAssetUnit).filter(Boolean)
      : null,
  };
}

export async function deleteMasterAssetApi(id) {
  return request(`/master-assets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function createTrackedAssetApi(asset) {
  const doc = await request('/tracked-assets', {
    method: 'POST',
    body: JSON.stringify(toApiTrackedAsset(asset)),
  });
  return fromApiTrackedAsset(doc);
}

export async function deleteTrackedAssetApi(assetId) {
  return request(`/tracked-assets/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
  });
}

export async function createHandoverApi(handover) {
  const res = await request('/handovers', {
    method: 'POST',
    body: JSON.stringify({
      ...handover,
      conditionNotes: handover.notes || '',
    }),
  });
  return {
    handover: res.handover ? fromApiHandover(res.handover) : null,
    trackedAsset: res.trackedAsset
      ? fromApiTrackedAsset(res.trackedAsset)
      : null,
    masterAsset: res.masterAsset ? fromApiMasterAsset(res.masterAsset) : null,
  };
}

export async function assignStockToEmployeeApi(payload) {
  const res = await request('/handovers/assign', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      conditionNotes: payload.notes || '',
    }),
  });
  return {
    employee: res.employee ? normalizeEmployee(res.employee) : null,
    masterAsset: res.masterAsset ? fromApiMasterAsset(res.masterAsset) : null,
    lockedUnits: Array.isArray(res.lockedUnits)
      ? res.lockedUnits.map(fromApiAssetUnit).filter(Boolean)
      : [],
    handover: res.handover ? fromApiHandover(res.handover) : null,
  };
}

export async function returnAllottedToStockApi(payload) {
  const res = await request('/handovers/return', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      conditionNotes: payload.notes || '',
    }),
  });
  return {
    employee: res.employee ? normalizeEmployee(res.employee) : null,
    trackedAsset: res.trackedAsset
      ? fromApiTrackedAsset(res.trackedAsset)
      : null,
    masterAsset: res.masterAsset ? fromApiMasterAsset(res.masterAsset) : null,
    releasedUnits: Array.isArray(res.releasedUnits)
      ? res.releasedUnits.map(fromApiAssetUnit).filter(Boolean)
      : [],
    maintenanceLog: res.maintenanceLog
      ? fromApiMaintenance(res.maintenanceLog)
      : null,
    handover: res.handover ? fromApiHandover(res.handover) : null,
  };
}

export async function createMaintenanceApi(record) {
  const res = await request('/maintenance', {
    method: 'POST',
    body: JSON.stringify({
      ...record,
      repairCost: Number(record.cost) || 0,
    }),
  });
  return {
    maintenanceLog: res.maintenanceLog
      ? fromApiMaintenance(res.maintenanceLog)
      : null,
    trackedAsset: res.trackedAsset
      ? fromApiTrackedAsset(res.trackedAsset)
      : null,
  };
}

export async function updateMaintenanceApi(id, updates) {
  const res = await request(`/maintenance/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      ...updates,
      ...(updates.cost !== undefined
        ? { repairCost: Number(updates.cost) || 0 }
        : {}),
    }),
  });
  return {
    maintenanceLog: res.maintenanceLog
      ? fromApiMaintenance(res.maintenanceLog)
      : null,
    employee: res.employee ? normalizeEmployee(res.employee) : null,
    trackedAsset: res.trackedAsset
      ? fromApiTrackedAsset(res.trackedAsset)
      : null,
  };
}

export async function deleteMaintenanceApi(id) {
  return request(`/maintenance/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function markItemDamagedApi(payload) {
  const res = await request('/maintenance/mark-damaged', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      repairCost: Number(payload.cost) || 0,
    }),
  });
  return {
    employee: res.employee ? normalizeEmployee(res.employee) : null,
    updatedUnit: res.updatedUnit ? fromApiAssetUnit(res.updatedUnit) : null,
    maintenanceLog: res.maintenanceLog
      ? fromApiMaintenance(res.maintenanceLog)
      : null,
  };
}

export async function createPurchaseApi(purchase) {
  const res = await request('/purchases', {
    method: 'POST',
    body: JSON.stringify({
      ...purchase,
      invoiceNotes: purchase.notes || '',
    }),
  });
  return {
    purchase: fromApiPurchase(res.purchase || res),
    masterAsset: res.masterAsset ? fromApiMasterAsset(res.masterAsset) : null,
    createdUnits: Array.isArray(res.createdUnits)
      ? res.createdUnits.map(fromApiAssetUnit).filter(Boolean)
      : [],
    createdNewMaster: Boolean(res.createdNewMaster),
  };
}

export async function updatePurchaseApi(id, updates) {
  const doc = await request(`/purchases/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      ...updates,
      ...(updates.notes !== undefined ? { invoiceNotes: updates.notes } : {}),
    }),
  });
  return fromApiPurchase(doc);
}

export async function deletePurchaseApi(id) {
  return request(`/purchases/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
