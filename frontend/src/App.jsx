import React, { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import AddAssetModal from './components/AddAssetModal';
import AddEmployeeModal from './components/AddEmployeeModal';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import AllAssets from './pages/AllAssets';
import AssignReturn from './pages/AssignReturn';
import Maintenance from './pages/Maintenance';
import Purchases from './pages/Purchases';
import Reports from './pages/Reports';
import { SEED_STATE, getTodayISO } from './data/seedData';
import { toUpperClean } from './utils/formatters';
import {
  LOCATION_COLUMNS,
  findMatchingMasterAsset,
  incrementMasterInventoryStock,
  masterAssetsData,
  normalizeMasterAsset,
} from './data/masterAssetsData';
import {
  ALLOTMENT_CATEGORIES,
  employeeAllotmentsData,
  hasEmployeeDamageFlag,
  normalizeEmployee,
} from './data/employeeAllotmentsData';
import {
  assignStockToEmployeeApi,
  bootstrapSeed,
  createEmployeeApi,
  createHandoverApi,
  createMaintenanceApi,
  createPurchaseApi,
  createTrackedAssetApi,
  deleteEmployeeApi,
  deleteMaintenanceApi,
  deleteMasterAssetApi,
  deletePurchaseApi,
  deleteTrackedAssetApi,
  fetchAppState,
  markItemDamagedApi,
  returnAllottedToStockApi,
  saveMasterAssetApi,
  updateEmployeeApi,
  updateMaintenanceApi,
  updatePurchaseApi,
} from './services/api';

const STORAGE_KEY = 'assetdesk_crm_state_v1';
const NAV_STORAGE_KEY = 'assetdesk_crm_nav_v1';
const EMPLOYEES_SCHEMA_VERSION = 3;
const VALID_LOCATION_KEYS = new Set(LOCATION_COLUMNS.map((c) => c.key));

const INITIAL_APP_STATE = {
  ...SEED_STATE,
  employeesVersion: EMPLOYEES_SCHEMA_VERSION,
  employees: employeeAllotmentsData.map(normalizeEmployee),
  masterAssets: masterAssetsData.map(normalizeMasterAsset),
};

function normalizeCachedAsset(a) {
  if (!a) return a;
  return {
    ...a,
    id: toUpperClean(a.id),
    name: toUpperClean(a.name),
    subtitle: toUpperClean(a.subtitle),
    category: toUpperClean(a.category),
    serialNumber: toUpperClean(a.serialNumber),
    assignedTo: a.assignedTo ? toUpperClean(a.assignedTo) : null,
  };
}

function normalizeCachedHandover(h) {
  if (!h) return h;
  return {
    ...h,
    employeeId: toUpperClean(h.employeeId),
    employeeName: toUpperClean(h.employeeName),
    assetId: toUpperClean(h.assetId),
    assetName: toUpperClean(h.assetName),
    notes: toUpperClean(h.notes),
  };
}

function normalizeCachedMaintenance(m) {
  if (!m) return m;
  return {
    ...m,
    employeeId: toUpperClean(m.employeeId),
    employeeName: toUpperClean(m.employeeName),
    assetId: toUpperClean(m.assetId),
    assetName: toUpperClean(m.assetName),
    issue: toUpperClean(m.issue),
    notes: toUpperClean(m.notes),
  };
}

function normalizeCachedPurchase(p) {
  if (!p) return p;
  return {
    ...p,
    item: toUpperClean(p.item),
    vendor: toUpperClean(p.vendor),
    notes: toUpperClean(p.notes),
  };
}

function loadInitialState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_APP_STATE;
    const parsed = JSON.parse(raw);
    const hasCurrentSchema =
      parsed.employeesVersion >= 2 && Array.isArray(parsed.employees);

    return {
      employeesVersion: EMPLOYEES_SCHEMA_VERSION,
      employees: hasCurrentSchema
        ? parsed.employees.map(normalizeEmployee)
        : employeeAllotmentsData.map(normalizeEmployee),
      assets: Array.isArray(parsed.assets)
        ? parsed.assets.map(normalizeCachedAsset)
        : [],
      masterAssets: Array.isArray(parsed.masterAssets)
        ? parsed.masterAssets.map(normalizeMasterAsset)
        : masterAssetsData.map(normalizeMasterAsset),
      maintenance: Array.isArray(parsed.maintenance)
        ? parsed.maintenance.map(normalizeCachedMaintenance)
        : [],
      purchases: Array.isArray(parsed.purchases)
        ? parsed.purchases.map(normalizeCachedPurchase)
        : [],
      handovers: Array.isArray(parsed.handovers)
        ? parsed.handovers.map(normalizeCachedHandover)
        : [],
    };
  } catch {
    return INITIAL_APP_STATE;
  }
}

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  employees: 'Employees',
  assets: 'All Assets',
  handover: 'Assign & Return',
  maintenance: 'Repair & Maintenance',
  purchases: 'Purchases',
  reports: 'Reports',
};

function parseHashNav() {
  try {
    const rawHash = window.location.hash.replace(/^#\/?/, '');
    if (!rawHash) return null;
    const [pagePart, queryPart] = rawHash.split('?');
    if (!PAGE_TITLES[pagePart]) return null;
    const params = new URLSearchParams(queryPart || '');
    const officeParam = params.get('office');
    return {
      activePage: pagePart,
      masterLocationFilter:
        pagePart === 'assets'
          ? VALID_LOCATION_KEYS.has(officeParam)
            ? officeParam
            : 'All'
          : null,
    };
  } catch {
    return null;
  }
}

function loadInitialNav() {
  let saved = {};
  try {
    const raw = window.localStorage.getItem(NAV_STORAGE_KEY);
    if (raw) saved = JSON.parse(raw) || {};
  } catch {
    saved = {};
  }

  const fromHash = parseHashNav();
  const activePage =
    fromHash?.activePage ||
    (PAGE_TITLES[saved.activePage] ? saved.activePage : 'dashboard');
  const masterLocationFilter =
    fromHash?.masterLocationFilter ||
    (saved.masterLocationFilter === 'All' ||
    VALID_LOCATION_KEYS.has(saved.masterLocationFilter)
      ? saved.masterLocationFilter
      : 'All');

  return { activePage, masterLocationFilter };
}

function buildNavHash(activePage, masterLocationFilter) {
  if (activePage !== 'assets') return `#${activePage}`;
  const params = new URLSearchParams();
  if (masterLocationFilter && masterLocationFilter !== 'All') {
    params.set('office', masterLocationFilter);
  }
  const qs = params.toString();
  return qs ? `#assets?${qs}` : '#assets';
}

function mapMasterNameToCategoryKey(masterName) {
  const text = String(masterName || '').trim().toLowerCase();
  if (/laptop\s*charger/.test(text)) return 'laptopCharger';
  if (/mobile\s*charger/.test(text)) return 'mobileCharger';
  if (/mouse\s*pad/.test(text)) return 'mousePad';
  if (/earphone|headphone|hadephone/.test(text)) return 'earphone';
  if (/pentab/.test(text)) return 'pentab';
  if (/printer/.test(text)) return 'printer';
  if (/keyboard/.test(text)) return 'keyboard';
  if (/\blaptop\b|\bcomputer\b/.test(text)) return 'laptop';
  if (/\bmobile\b|\bphone\b/.test(text)) return 'mobile';
  if (/\bmouse\b/.test(text)) return 'mouse';
  return null;
}

function stripDamageTag(text) {
  return String(text || '')
    .replace(/^damage\s*[—\-:]\s*/i, '')
    .replace(/^damaged\s*[—\-:]\s*/i, '')
    .replace(/^damage\s+/i, '')
    .trim();
}

export default function App() {
  const [state, setState] = useState(loadInitialState);
  const [initialNav] = useState(loadInitialNav);
  const [activePage, setActivePage] = useState(initialNav.activePage);
  const [masterLocationFilter, setMasterLocationFilter] = useState(
    initialNav.masterLocationFilter
  );
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [addAssetOpen, setAddAssetOpen] = useState(false);
  const [addEmployeeOpen, setAddEmployeeOpen] = useState(false);
  const [logRepairOpen, setLogRepairOpen] = useState(false);
  const [addPurchaseOpen, setAddPurchaseOpen] = useState(false);
  const [masterModalOpen, setMasterModalOpen] = useState(false);
  const [editingMasterAsset, setEditingMasterAsset] = useState(null);
  const [focusedEmployeeId, setFocusedEmployeeId] = useState(null);
  const [preselectedAssignEmployeeId, setPreselectedAssignEmployeeId] =
    useState('');

  // Mirror latest authoritative state to localStorage as offline fallback cache only
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [state]);

  // Initial silent load from MongoDB Atlas API (keeps localStorage as silent offline fallback)
  useEffect(() => {
    let cancelled = false;
    async function hydrateFromMongo() {
      try {
        let remote = await fetchAppState();
        const isCompletelyEmptyDb =
          remote.employees.length === 0 &&
          remote.masterAssets.length === 0 &&
          remote.assets.length === 0 &&
          remote.handovers.length === 0 &&
          remote.maintenance.length === 0 &&
          remote.purchases.length === 0;

        if (isCompletelyEmptyDb) {
          const seeded = await bootstrapSeed();
          remote = seeded.state;
        }

        if (cancelled) return;
        const authoritativeState = {
          employeesVersion: EMPLOYEES_SCHEMA_VERSION,
          employees: remote.employees,
          masterAssets: remote.masterAssets,
          assets: remote.assets,
          handovers: remote.handovers,
          maintenance: remote.maintenance,
          purchases: remote.purchases,
        };
        setState(authoritativeState);
        try {
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(authoritativeState)
          );
        } catch {
          // Ignore
        }
      } catch {
        // Offline fallback: retain cached localStorage state silently
      }
    }
    hydrateFromMongo();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        NAV_STORAGE_KEY,
        JSON.stringify({ activePage, masterLocationFilter })
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
    const targetHash = buildNavHash(activePage, masterLocationFilter);
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }, [activePage, masterLocationFilter]);

  useEffect(() => {
    const handleHashChange = () => {
      const parsed = parseHashNav();
      if (!parsed) return;
      setActivePage(parsed.activePage);
      if (parsed.masterLocationFilter) {
        setMasterLocationFilter(parsed.masterLocationFilter);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleAddAsset = (newAsset) => {
    const normalized = normalizeCachedAsset(newAsset);
    setState((prev) => ({
      ...prev,
      assets: [...prev.assets, normalized],
    }));
    createTrackedAssetApi(normalized)
      .then((saved) => {
        setState((prev) => ({
          ...prev,
          assets: prev.assets.map((a) => (a.id === saved.id ? saved : a)),
        }));
      })
      .catch(() => {});
  };

  const handleDeleteAsset = (assetId) => {
    setState((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.id !== assetId),
    }));
    deleteTrackedAssetApi(assetId).catch(() => {});
  };

  const handleSaveMasterAsset = (savedItem) => {
    const normalized = normalizeMasterAsset(savedItem);
    const existsBefore = state.masterAssets.some((m) => m.id === normalized.id);
    setState((prev) => {
      const exists = prev.masterAssets.some((m) => m.id === normalized.id);
      return {
        ...prev,
        masterAssets: exists
          ? prev.masterAssets.map((m) =>
              m.id === normalized.id ? normalized : m
            )
          : [...prev.masterAssets, normalized],
      };
    });
    saveMasterAssetApi(normalized, existsBefore)
      .then((saved) => {
        setState((prev) => ({
          ...prev,
          masterAssets: prev.masterAssets.map((m) =>
            m.id === saved.id ? saved : m
          ),
        }));
      })
      .catch(() => {});
  };

  const handleDeleteMasterAsset = (masterId) => {
    setState((prev) => ({
      ...prev,
      masterAssets: prev.masterAssets.filter((m) => m.id !== masterId),
    }));
    deleteMasterAssetApi(masterId).catch(() => {});
  };

  const handleAddEmployee = (newEmployee) => {
    const normalized = normalizeEmployee(newEmployee);
    setState((prev) => ({
      ...prev,
      employees: [...prev.employees, normalized],
    }));
    createEmployeeApi(normalized)
      .then((saved) => {
        setState((prev) => ({
          ...prev,
          employees: prev.employees.map((e) => (e.id === saved.id ? saved : e)),
        }));
      })
      .catch(() => {});
  };

  const handleUpdateEmployee = (updatedEmployee) => {
    const normalized = normalizeEmployee(updatedEmployee);
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((emp) =>
        emp.id === normalized.id ? normalized : emp
      ),
    }));
    updateEmployeeApi(normalized)
      .then((saved) => {
        setState((prev) => ({
          ...prev,
          employees: prev.employees.map((emp) =>
            emp.id === saved.id ? saved : emp
          ),
        }));
      })
      .catch(() => {});
  };

  const handleDeleteEmployee = (employeeId) => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.filter((emp) => emp.id !== employeeId),
    }));
    deleteEmployeeApi(employeeId).catch(() => {});
  };

  const handleSaveHandover = (handover) => {
    const cleanHandover = {
      ...handover,
      employeeId: toUpperClean(handover.employeeId),
      employeeName: toUpperClean(handover.employeeName),
      assetId: toUpperClean(handover.assetId),
      assetName: toUpperClean(handover.assetName),
      category: toUpperClean(handover.category),
      notes: toUpperClean(handover.notes),
    };
    const isAssign = cleanHandover.action === 'Assign asset';
    const tempId = `HO-${Date.now()}`;
    const newRecord = {
      id: tempId,
      ...cleanHandover,
    };

    setState((prev) => {
      let nextMasterAssets = prev.masterAssets;
      if (!isAssign) {
        const stockUpdate = incrementMasterInventoryStock(prev.masterAssets, {
          categoryLabel: cleanHandover.category || '',
          itemName: cleanHandover.assetName || '',
          qty: 1,
        });
        nextMasterAssets = stockUpdate.nextMasterAssets;
      }

      return {
        ...prev,
        masterAssets: nextMasterAssets,
        assets: prev.assets.map((asset) => {
          if (asset.id !== cleanHandover.assetId) return asset;
          return {
            ...asset,
            status: isAssign ? 'Assigned' : 'Available',
            assignedTo: isAssign ? cleanHandover.employeeName : null,
          };
        }),
        handovers: [newRecord, ...prev.handovers],
      };
    });

    createHandoverApi(cleanHandover)
      .then((res) => {
        setState((prev) => ({
          ...prev,
          assets: res.trackedAsset
            ? prev.assets.map((a) =>
                a.id === res.trackedAsset.id ? res.trackedAsset : a
              )
            : prev.assets,
          masterAssets: res.masterAsset
            ? prev.masterAssets.map((m) =>
                m.id === res.masterAsset.id ? res.masterAsset : m
              )
            : prev.masterAssets,
          handovers: res.handover
            ? prev.handovers.map((h) => (h.id === tempId ? res.handover : h))
            : prev.handovers,
        }));
      })
      .catch(() => {});
  };

  const handleAssignStockToEmployee = (payload) => {
    const qtyToAssign = Math.max(1, Number(payload.qty) || 1);
    const tempHandoverId = `HO-${Date.now()}`;
    const assetName = toUpperClean(
      payload.assetName || payload.model || payload.masterAssetName || ''
    );
    const categoryLabel = toUpperClean(payload.category || '');
    const cleanEmployeeName = toUpperClean(payload.employeeName);
    const cleanNotes = toUpperClean(payload.notes);

    setState((prev) => {
      const matchedMaster = payload.masterAssetId
        ? prev.masterAssets.find((m) => m.id === payload.masterAssetId) || null
        : findMatchingMasterAsset(prev.masterAssets, {
            categoryLabel,
            itemName: assetName,
          });

      let deductedMasterName = '';
      const nextMasterAssets = prev.masterAssets.map((m) => {
        if (!matchedMaster || m.id !== matchedMaster.id) return m;
        const currentStock = Number(m.stock) || 0;
        if (currentStock <= 0) return m;
        deductedMasterName = m.name;
        return normalizeMasterAsset({
          ...m,
          stock: Math.max(0, currentStock - qtyToAssign),
        });
      });

      const mappedCatKey =
        mapMasterNameToCategoryKey(categoryLabel) ||
        mapMasterNameToCategoryKey(assetName);

      const nextEmployees = prev.employees.map((emp) => {
        if (emp.id !== payload.employeeId) return emp;
        const norm = normalizeEmployee(emp);
        const nextAssets = { ...norm.assets };

        if (mappedCatKey) {
          const existing = nextAssets[mappedCatKey];
          if (existing) {
            nextAssets[mappedCatKey] = {
              ...existing,
              qty: (Number(existing.qty) || 1) + qtyToAssign,
              model: existing.model
                .toLowerCase()
                .includes(assetName.toLowerCase())
                ? existing.model
                : `${existing.model}, ${assetName}`,
              inUse: true,
            };
          } else {
            nextAssets[mappedCatKey] = {
              model: assetName,
              qty: qtyToAssign,
              inUse: true,
            };
          }
        } else {
          nextAssets.custom = [
            ...(nextAssets.custom || []),
            {
              id: `CUS-${Date.now()}`,
              category: categoryLabel || 'ASSET',
              model: assetName,
              qty: qtyToAssign,
              code: '',
              inUse: true,
            },
          ];
        }
        return normalizeEmployee({ ...norm, assets: nextAssets });
      });

      const noteParts = [];
      if (qtyToAssign > 1) noteParts.push(`QTY: ${qtyToAssign}`);
      if (categoryLabel) noteParts.push(`CATEGORY: ${categoryLabel}`);
      if (deductedMasterName) {
        noteParts.push(`STOCK UPDATED (${toUpperClean(deductedMasterName)})`);
      }
      if (cleanNotes) noteParts.push(cleanNotes);

      const handoverRecord = {
        id: tempHandoverId,
        date: payload.date || getTodayISO(),
        action: 'Assign asset',
        employeeId: payload.employeeId,
        employeeName: cleanEmployeeName,
        assetId: matchedMaster?.id || '',
        assetName,
        qty: qtyToAssign,
        notes: noteParts.join(' · '),
      };

      return {
        ...prev,
        employees: nextEmployees,
        masterAssets: nextMasterAssets,
        handovers: [handoverRecord, ...prev.handovers],
      };
    });

    assignStockToEmployeeApi({
      ...payload,
      employeeName: cleanEmployeeName,
      assetName,
      category: categoryLabel,
      notes: cleanNotes,
      qty: qtyToAssign,
    })
      .then((res) => {
        setState((prev) => ({
          ...prev,
          employees: res.employee
            ? prev.employees.map((e) =>
                e.id === res.employee.id ? res.employee : e
              )
            : prev.employees,
          masterAssets: res.masterAsset
            ? prev.masterAssets.map((m) =>
                m.id === res.masterAsset.id ? res.masterAsset : m
              )
            : prev.masterAssets,
          handovers: res.handover
            ? prev.handovers.map((h) =>
                h.id === tempHandoverId ? res.handover : h
              )
            : prev.handovers,
        }));
      })
      .catch(() => {});
  };

  const handleReturnAllottedItem = (payload) => {
    const qtyToReturn = Math.max(1, Number(payload.qty) || 1);
    const tempHandoverId = `HO-${Date.now()}`;
    const previewMatch = incrementMasterInventoryStock(state.masterAssets, {
      categoryKey: payload.categoryKey || '',
      categoryLabel: payload.categoryLabel || '',
      itemName: payload.model || '',
      qty: qtyToReturn,
    });

    setState((prev) => {
      const stockResult = incrementMasterInventoryStock(prev.masterAssets, {
        categoryKey: payload.categoryKey || '',
        categoryLabel: payload.categoryLabel || '',
        itemName: payload.model || '',
        qty: qtyToReturn,
      });

      const nextEmployees = prev.employees.map((emp) => {
        if (emp.id !== payload.employeeId) return emp;
        const norm = normalizeEmployee(emp);
        const nextAssets = { ...norm.assets };

        if (payload.kind === 'standard' && payload.categoryKey) {
          const current = nextAssets[payload.categoryKey];
          if (current) {
            const remaining = (Number(current.qty) || 1) - qtyToReturn;
            nextAssets[payload.categoryKey] =
              remaining > 0 ? { ...current, qty: remaining } : null;
          }
        } else if (payload.kind === 'custom' && payload.customId) {
          nextAssets.custom = (nextAssets.custom || [])
            .map((item) => {
              if (item.id !== payload.customId) return item;
              const remaining = (Number(item.qty) || 1) - qtyToReturn;
              return remaining > 0 ? { ...item, qty: remaining } : null;
            })
            .filter(Boolean);
        } else if (
          payload.kind === 'additional' &&
          typeof payload.additionalIdx === 'number'
        ) {
          nextAssets.additional = (nextAssets.additional || []).filter(
            (_, idx) => idx !== payload.additionalIdx
          );
        }

        const updated = normalizeEmployee({ ...norm, assets: nextAssets });
        const stillDamaged = hasEmployeeDamageFlag({
          ...updated,
          status: 'Active',
        });
        if (!stillDamaged && updated.status === 'Flagged/Damage') {
          updated.status = 'Active';
        }
        return updated;
      });

      const noteParts = [];
      if (qtyToReturn > 1) noteParts.push(`QTY: ${qtyToReturn}`);
      noteParts.push(
        `ADDED TO STOCK (${toUpperClean(stockResult.matchedName)}${
          stockResult.createdNew ? ' — NEW ENTRY' : ''
        })`
      );
      if (payload.notes) noteParts.push(toUpperClean(payload.notes));

      const handoverRecord = {
        id: tempHandoverId,
        date: payload.date || getTodayISO(),
        action: 'Return asset',
        assetId: stockResult.matchedId,
        assetName: toUpperClean(`${payload.categoryLabel} — ${payload.model}`),
        employeeName: toUpperClean(payload.employeeName),
        notes: noteParts.join(' · '),
      };

      return {
        ...prev,
        employees: nextEmployees,
        masterAssets: stockResult.nextMasterAssets,
        handovers: [handoverRecord, ...prev.handovers],
      };
    });

    returnAllottedToStockApi(payload)
      .then((res) => {
        setState((prev) => ({
          ...prev,
          employees: res.employee
            ? prev.employees.map((e) =>
                e.id === res.employee.id ? res.employee : e
              )
            : prev.employees,
          masterAssets: res.masterAsset
            ? prev.masterAssets.some((m) => m.id === res.masterAsset.id)
              ? prev.masterAssets.map((m) =>
                  m.id === res.masterAsset.id ? res.masterAsset : m
                )
              : [...prev.masterAssets, res.masterAsset]
            : prev.masterAssets,
          handovers: res.handover
            ? prev.handovers.map((h) =>
                h.id === tempHandoverId ? res.handover : h
              )
            : prev.handovers,
        }));
      })
      .catch(() => {});

    return {
      matchedId: previewMatch.matchedId,
      matchedName: previewMatch.matchedName,
      createdNew: previewMatch.createdNew,
    };
  };

  const handleMarkItemDamaged = (payload) => {
    const tempMaintId = `MNT-${Date.now()}`;
    setState((prev) => {
      const matchedMaster = findMatchingMasterAsset(prev.masterAssets, {
        categoryKey: payload.categoryKey || '',
        categoryLabel: payload.categoryLabel || '',
        itemName: payload.model || '',
      });

      const nextEmployees = prev.employees.map((emp) => {
        if (emp.id !== payload.employeeId) return emp;
        const norm = normalizeEmployee(emp);
        const nextAssets = { ...norm.assets };

        const ensureDamageTag = (text) => {
          const clean = String(text || '').trim();
          return /damage/i.test(clean) ? clean : `DAMAGE — ${clean}`;
        };

        if (payload.kind === 'standard' && payload.categoryKey) {
          const current = nextAssets[payload.categoryKey];
          if (current) {
            nextAssets[payload.categoryKey] = {
              ...current,
              model: ensureDamageTag(current.model),
              inUse: payload.removeFromActiveUse ? false : current.inUse,
            };
          }
        } else if (payload.kind === 'custom' && payload.customId) {
          nextAssets.custom = (nextAssets.custom || []).map((item) =>
            item.id === payload.customId
              ? {
                  ...item,
                  model: ensureDamageTag(item.model),
                  inUse: payload.removeFromActiveUse ? false : item.inUse,
                }
              : item
          );
        } else if (
          payload.kind === 'additional' &&
          typeof payload.additionalIdx === 'number'
        ) {
          nextAssets.additional = (nextAssets.additional || []).map(
            (val, idx) =>
              idx === payload.additionalIdx ? ensureDamageTag(val) : val
          );
        }

        return normalizeEmployee({
          ...norm,
          status: 'Flagged/Damage',
          assets: nextAssets,
        });
      });

      const maintenanceRecord = {
        id: tempMaintId,
        date: payload.date || getTodayISO(),
        assetId: matchedMaster?.id || payload.employeeId,
        assetName: toUpperClean(`${payload.categoryLabel} — ${payload.model}`),
        employeeId: toUpperClean(payload.employeeId),
        employeeName: toUpperClean(payload.employeeName),
        source: 'employee-allotment',
        targetKind: payload.kind || '',
        targetCategoryKey: payload.categoryKey || '',
        targetCustomId: payload.customId || '',
        issue: toUpperClean(
          payload.issue || `${payload.categoryLabel} DAMAGED (${payload.model})`
        ),
        cost: Math.max(0, Number(payload.cost) || 0),
        status: payload.status || 'Damaged',
        notes: toUpperClean(payload.notes),
      };

      return {
        ...prev,
        employees: nextEmployees,
        maintenance: [maintenanceRecord, ...prev.maintenance],
      };
    });

    markItemDamagedApi(payload)
      .then((res) => {
        setState((prev) => ({
          ...prev,
          employees: res.employee
            ? prev.employees.map((e) =>
                e.id === res.employee.id ? res.employee : e
              )
            : prev.employees,
          maintenance: res.maintenanceLog
            ? prev.maintenance.map((m) =>
                m.id === tempMaintId ? res.maintenanceLog : m
              )
            : prev.maintenance,
        }));
      })
      .catch(() => {});
  };

  const handleAddMaintenance = (record) => {
    const cleanRecord = {
      ...record,
      employeeId: toUpperClean(record.employeeId),
      employeeName: toUpperClean(record.employeeName),
      assetId: toUpperClean(record.assetId),
      assetName: toUpperClean(record.assetName),
      issue: toUpperClean(record.issue),
      notes: toUpperClean(record.notes),
    };
    const tempId = `MNT-${Date.now()}`;
    const newRecord = {
      id: tempId,
      ...cleanRecord,
    };

    setState((prev) => ({
      ...prev,
      maintenance: [newRecord, ...prev.maintenance],
      assets: prev.assets.map((asset) => {
        if (asset.id !== cleanRecord.assetId || cleanRecord.source !== 'tracked-asset') {
          return asset;
        }
        if (cleanRecord.status === 'Repair' || cleanRecord.status === 'In Progress') {
          return { ...asset, status: 'Repair' };
        }
        if (cleanRecord.status === 'Damaged') {
          return { ...asset, status: 'Damaged', assignedTo: null };
        }
        if (cleanRecord.status === 'Completed') {
          return {
            ...asset,
            status: asset.assignedTo ? 'Assigned' : 'Available',
          };
        }
        return asset;
      }),
    }));

    createMaintenanceApi(cleanRecord)
      .then((res) => {
        setState((prev) => ({
          ...prev,
          maintenance: res.maintenanceLog
            ? prev.maintenance.map((m) =>
                m.id === tempId ? res.maintenanceLog : m
              )
            : prev.maintenance,
          assets: res.trackedAsset
            ? prev.assets.map((a) =>
                a.id === res.trackedAsset.id ? res.trackedAsset : a
              )
            : prev.assets,
        }));
      })
      .catch(() => {});
  };

  const handleUpdateMaintenance = (logId, updates) => {
    const cleanUpdates = {
      ...updates,
      ...(updates.issue !== undefined ? { issue: toUpperClean(updates.issue) } : {}),
      ...(updates.notes !== undefined ? { notes: toUpperClean(updates.notes) } : {}),
    };
    setState((prev) => {
      const targetLog = prev.maintenance.find((m) => m.id === logId);
      const nextMaintenance = prev.maintenance.map((m) =>
        m.id === logId ? { ...m, ...cleanUpdates } : m
      );

      let nextEmployees = prev.employees;
      let nextAssets = prev.assets;

      if (targetLog && updates.status === 'Completed') {
        if (targetLog.source === 'employee-allotment' && targetLog.employeeId) {
          nextEmployees = prev.employees.map((emp) => {
            if (emp.id !== targetLog.employeeId) return emp;
            const norm = normalizeEmployee(emp);
            const nextEmpAssets = { ...norm.assets };

            if (
              targetLog.targetKind === 'standard' &&
              targetLog.targetCategoryKey &&
              nextEmpAssets[targetLog.targetCategoryKey]
            ) {
              const cur = nextEmpAssets[targetLog.targetCategoryKey];
              nextEmpAssets[targetLog.targetCategoryKey] = {
                ...cur,
                model: stripDamageTag(cur.model) || cur.model,
                inUse: true,
              };
            } else if (
              targetLog.targetKind === 'custom' &&
              targetLog.targetCustomId
            ) {
              nextEmpAssets.custom = (nextEmpAssets.custom || []).map((c) =>
                c.id === targetLog.targetCustomId
                  ? {
                      ...c,
                      model: stripDamageTag(c.model) || c.model,
                      inUse: true,
                    }
                  : c
              );
            } else {
              for (const cat of ALLOTMENT_CATEGORIES) {
                const cur = nextEmpAssets[cat.key];
                if (cur && /damage/i.test(cur.model || '')) {
                  nextEmpAssets[cat.key] = {
                    ...cur,
                    model: stripDamageTag(cur.model) || cur.model,
                    inUse: true,
                  };
                }
              }
              nextEmpAssets.additional = (nextEmpAssets.additional || []).map(
                (val) => (/damage/i.test(val || '') ? stripDamageTag(val) || val : val)
              );
            }

            const candidate = normalizeEmployee({
              ...norm,
              assets: nextEmpAssets,
            });
            const stillDamaged = hasEmployeeDamageFlag({
              ...candidate,
              status: 'Active',
            });
            if (!stillDamaged && candidate.status === 'Flagged/Damage') {
              candidate.status = 'Active';
            }
            return candidate;
          });
        } else if (targetLog.source === 'tracked-asset' && targetLog.assetId) {
          nextAssets = prev.assets.map((a) =>
            a.id === targetLog.assetId
              ? { ...a, status: a.assignedTo ? 'Assigned' : 'Available' }
              : a
          );
        }
      }

      return {
        ...prev,
        maintenance: nextMaintenance,
        employees: nextEmployees,
        assets: nextAssets,
      };
    });

    updateMaintenanceApi(logId, cleanUpdates)
      .then((res) => {
        setState((prev) => ({
          ...prev,
          maintenance: res.maintenanceLog
            ? prev.maintenance.map((m) =>
                m.id === logId ? res.maintenanceLog : m
              )
            : prev.maintenance,
          employees: res.employee
            ? prev.employees.map((e) =>
                e.id === res.employee.id ? res.employee : e
              )
            : prev.employees,
          assets: res.trackedAsset
            ? prev.assets.map((a) =>
                a.id === res.trackedAsset.id ? res.trackedAsset : a
              )
            : prev.assets,
        }));
      })
      .catch(() => {});
  };

  const handleDeleteMaintenance = (logId) => {
    setState((prev) => ({
      ...prev,
      maintenance: prev.maintenance.filter((m) => m.id !== logId),
    }));
    deleteMaintenanceApi(logId).catch(() => {});
  };

  const handleAddPurchase = (purchase) => {
    const cleanPurchase = {
      ...purchase,
      item: toUpperClean(purchase.item),
      vendor: toUpperClean(purchase.vendor),
      notes: toUpperClean(purchase.notes),
    };
    const tempId = `PUR-${Date.now()}`;
    const newPurchase = {
      id: tempId,
      ...cleanPurchase,
      total: (Number(cleanPurchase.quantity) || 1) * (Number(cleanPurchase.unitCost) || 0),
    };
    setState((prev) => ({
      ...prev,
      purchases: [newPurchase, ...prev.purchases],
    }));

    createPurchaseApi(cleanPurchase)
      .then((saved) => {
        setState((prev) => ({
          ...prev,
          purchases: prev.purchases.map((p) => (p.id === tempId ? saved : p)),
        }));
      })
      .catch(() => {});
  };

  const handleUpdatePurchase = (purchaseId, updates) => {
    const cleanUpdates = {
      ...updates,
      ...(updates.item !== undefined ? { item: toUpperClean(updates.item) } : {}),
      ...(updates.vendor !== undefined ? { vendor: toUpperClean(updates.vendor) } : {}),
      ...(updates.notes !== undefined ? { notes: toUpperClean(updates.notes) } : {}),
    };
    setState((prev) => ({
      ...prev,
      purchases: prev.purchases.map((p) =>
        p.id === purchaseId
          ? {
              ...p,
              ...cleanUpdates,
              total:
                (Number(cleanUpdates.quantity ?? p.quantity) || 1) *
                (Number(cleanUpdates.unitCost ?? p.unitCost) || 0),
            }
          : p
      ),
    }));

    updatePurchaseApi(purchaseId, cleanUpdates)
      .then((saved) => {
        setState((prev) => ({
          ...prev,
          purchases: prev.purchases.map((p) =>
            p.id === purchaseId ? saved : p
          ),
        }));
      })
      .catch(() => {});
  };

  const handleDeletePurchase = (purchaseId) => {
    setState((prev) => ({
      ...prev,
      purchases: prev.purchases.filter((p) => p.id !== purchaseId),
    }));
    deletePurchaseApi(purchaseId).catch(() => {});
  };

  const handleSelectOffice = (officeKey) => {
    setMasterLocationFilter(officeKey || 'All');
    setActivePage('assets');
  };

  const handleOpenEmployees = (filterId = 'all') => {
    setEmployeeFilter(filterId || 'all');
    setActivePage('employees');
  };

  const handleInspectEmployee = (employeeId) => {
    setFocusedEmployeeId(employeeId);
    setActivePage('employees');
  };

  const handleQuickAssignEmployee = (employeeId) => {
    setPreselectedAssignEmployeeId(employeeId || '');
    setActivePage('handover');
  };

  const headerCtaConfig = {
    dashboard: {
      label: 'Add New Asset',
      onClick: () => {
        setEditingMasterAsset(null);
        setMasterModalOpen(true);
        setActivePage('assets');
      },
    },
    employees: {
      label: 'Add Employee',
      onClick: () => setAddEmployeeOpen(true),
    },
    assets: {
      label: 'Add New Asset',
      onClick: () => {
        setEditingMasterAsset(null);
        setMasterModalOpen(true);
      },
    },
    maintenance: {
      label: 'Log repair',
      onClick: () => setLogRepairOpen(true),
    },
    purchases: {
      label: 'Add purchase',
      onClick: () => setAddPurchaseOpen(true),
    },
  };

  const currentCta = headerCtaConfig[activePage] || null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-72 flex flex-col min-h-screen">
        <Header
          title={PAGE_TITLES[activePage] || 'Dashboard'}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          ctaLabel={currentCta?.label}
          onCtaClick={currentCta?.onClick}
        />

        <main className="flex-1 w-full px-4 sm:px-6 py-5">
          {activePage === 'dashboard' && (
            <Dashboard
              assets={state.assets}
              masterAssets={state.masterAssets}
              employees={state.employees}
              maintenance={state.maintenance}
              purchases={state.purchases}
              onNavigate={setActivePage}
              onSelectOffice={handleSelectOffice}
              onOpenEmployees={handleOpenEmployees}
              onInspectEmployee={handleInspectEmployee}
              onOpenAddAsset={() => {
                setEditingMasterAsset(null);
                setMasterModalOpen(true);
                setActivePage('assets');
              }}
              onOpenAddEmployee={() => setAddEmployeeOpen(true)}
            />
          )}

          {activePage === 'employees' && (
            <Employees
              employees={state.employees}
              assets={state.assets}
              activeFilter={employeeFilter}
              onChangeFilter={setEmployeeFilter}
              onUpdateEmployee={handleUpdateEmployee}
              onDeleteEmployee={handleDeleteEmployee}
              onReturnAllottedItem={handleReturnAllottedItem}
              onMarkItemDamaged={handleMarkItemDamaged}
              onQuickAssignEmployee={handleQuickAssignEmployee}
              focusedEmployeeId={focusedEmployeeId}
              onClearFocusedEmployee={() => setFocusedEmployeeId(null)}
            />
          )}

          {activePage === 'assets' && (
            <AllAssets
              masterAssets={state.masterAssets}
              employees={state.employees}
              onSaveMasterAsset={handleSaveMasterAsset}
              onDeleteMasterAsset={handleDeleteMasterAsset}
              onUpdateEmployee={handleUpdateEmployee}
              onReturnAllottedItem={handleReturnAllottedItem}
              onMarkItemDamaged={handleMarkItemDamaged}
              locationFilter={masterLocationFilter}
              onChangeLocationFilter={setMasterLocationFilter}
              isMasterModalOpen={masterModalOpen}
              editingMasterAsset={editingMasterAsset}
              onOpenEditMaster={(item) => {
                setEditingMasterAsset(item);
                setMasterModalOpen(true);
              }}
              onCloseMasterModal={() => {
                setMasterModalOpen(false);
                setEditingMasterAsset(null);
              }}
            />
          )}

          {activePage === 'handover' && (
            <AssignReturn
              assets={state.assets}
              masterAssets={state.masterAssets}
              employees={state.employees}
              handovers={state.handovers}
              onSaveHandover={handleSaveHandover}
              onAssignStockToEmployee={handleAssignStockToEmployee}
              onReturnAllottedItem={handleReturnAllottedItem}
              preselectedAssignEmployeeId={preselectedAssignEmployeeId}
              onConsumePreselectedAssignEmployee={() =>
                setPreselectedAssignEmployeeId('')
              }
            />
          )}

          {activePage === 'maintenance' && (
            <Maintenance
              assets={state.assets}
              employees={state.employees}
              records={state.maintenance}
              onAddMaintenance={handleAddMaintenance}
              onMarkItemDamaged={handleMarkItemDamaged}
              onUpdateMaintenance={handleUpdateMaintenance}
              onDeleteMaintenance={handleDeleteMaintenance}
              onInspectEmployee={handleInspectEmployee}
              isModalOpen={logRepairOpen}
              onOpenModal={() => setLogRepairOpen(true)}
              onCloseModal={() => setLogRepairOpen(false)}
            />
          )}

          {activePage === 'purchases' && (
            <Purchases
              purchases={state.purchases}
              onAddPurchase={handleAddPurchase}
              onUpdatePurchase={handleUpdatePurchase}
              onDeletePurchase={handleDeletePurchase}
              isModalOpen={addPurchaseOpen}
              onOpenModal={() => setAddPurchaseOpen(true)}
              onCloseModal={() => setAddPurchaseOpen(false)}
            />
          )}

          {activePage === 'reports' && (
            <Reports
              assets={state.assets}
              masterAssets={state.masterAssets}
              employees={state.employees}
              maintenance={state.maintenance}
              purchases={state.purchases}
              onSelectOffice={handleSelectOffice}
              onInspectEmployee={handleInspectEmployee}
            />
          )}
        </main>
      </div>

      {/* Global Modals */}
      <AddAssetModal
        isOpen={addAssetOpen}
        onClose={() => setAddAssetOpen(false)}
        onAddAsset={handleAddAsset}
        employees={state.employees}
        existingAssets={state.assets}
      />

      <AddEmployeeModal
        isOpen={addEmployeeOpen}
        onClose={() => setAddEmployeeOpen(false)}
        onAddEmployee={handleAddEmployee}
        existingEmployees={state.employees}
      />
    </div>
  );
}
