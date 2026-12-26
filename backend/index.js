import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { connectDB, ensureDbConnected, runAtomic } from './db.js';
import { runSeed } from './seed.js';
import { Employee } from './models/Employee.js';
import { MasterAsset } from './models/MasterAsset.js';
import { TrackedAsset } from './models/TrackedAsset.js';
import { Handover } from './models/Handover.js';
import { MaintenanceLog } from './models/MaintenanceLog.js';
import { Purchase } from './models/Purchase.js';
import {
  ALLOTMENT_CATEGORIES,
  hasEmployeeDamageFlag,
  normalizeEmployee,
  toUpperClean,
} from './data/employeeAllotmentsData.js';
import { findMatchingMasterAsset } from './data/masterAssetsData.js';
import { getTodayISO } from './data/seedData.js';

// Load backend/.env first, falling back to root .env if needed
dotenv.config({ path: new URL('./.env', import.meta.url) });
dotenv.config({ path: new URL('../.env', import.meta.url) });

const app = express();
const PORT = Number(process.env.PORT) || 5000;

const configuredOrigins = [
  process.env.ALLOWED_ORIGINS || '',
  process.env.CLIENT_ORIGIN || '',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : '',
]
  .join(',')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors((req, callback) => {
    const origin = req.header('Origin');
    if (!origin) {
      return callback(null, { origin: true, credentials: true });
    }

    const cleanOrigin = origin.replace(/\/+$/, '');
    const forwardedHost = (req.header('x-forwarded-host') || req.header('host') || '')
      .split(',')[0]
      .trim();
    const forwardedProto = (req.header('x-forwarded-proto') || 'https')
      .split(',')[0]
      .trim();

    const isSameOrigin =
      Boolean(forwardedHost) &&
      (cleanOrigin === `${forwardedProto}://${forwardedHost}` ||
        cleanOrigin === `https://${forwardedHost}` ||
        cleanOrigin === `http://${forwardedHost}`);

    if (
      isSameOrigin ||
      configuredOrigins.includes('*') ||
      configuredOrigins.includes(cleanOrigin)
    ) {
      return callback(null, { origin: true, credentials: true });
    }

    const corsErr = new Error(`Origin ${origin} not allowed by CORS`);
    corsErr.status = 403;
    return callback(corsErr);
  })
);
app.use(express.json({ limit: '2mb' }));

function sortByNumericId(list, field = 'id') {
  return [...list].sort((a, b) => {
    const aVal = String(a[field] || '');
    const bVal = String(b[field] || '');
    const aMatch = /^([A-Za-z-]+?)(\d+)$/.exec(aVal);
    const bMatch = /^([A-Za-z-]+?)(\d+)$/.exec(bVal);
    if (aMatch && bMatch && aMatch[1] === bMatch[1]) {
      return Number(aMatch[2]) - Number(bMatch[2]);
    }
    return aVal.localeCompare(bVal);
  });
}

function parseMasterBody(body = {}) {
  const aOffice = Math.max(0, Number(body.aOffice ?? body.aBlock ?? 0) || 0);
  const bOffice = Math.max(0, Number(body.bOffice ?? body.bBlock ?? 0) || 0);
  const cOffice = Math.max(0, Number(body.cOffice ?? body.cBlock ?? 0) || 0);
  const lansloom = Math.max(0, Number(body.lansloom ?? 0) || 0);
  const registeredOffice = Math.max(0, Number(body.registeredOffice ?? 0) || 0);
  const stock = Math.max(0, Number(body.stock ?? 0) || 0);
  const total = aOffice + bOffice + cOffice + lansloom + registeredOffice + stock;
  const unitAmount = Math.max(0, Number(body.unitAmount ?? 0) || 0);
  const totalAmount = total * unitAmount;
  return {
    id: toUpperClean(body.id),
    name: toUpperClean(body.name),
    aOffice,
    bOffice,
    cOffice,
    lansloom,
    registeredOffice,
    stock,
    total,
    unitAmount,
    totalAmount,
  };
}

function suggestNextMasterId(masterDocs) {
  let maxNum = 0;
  for (const item of masterDocs) {
    const match = /^MA-(\d+)$/i.exec(item.id || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `MA-${String(maxNum + 1).padStart(2, '0')}`;
}

function mapMasterNameToAllotmentCategory(masterName) {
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

async function ensureDbMiddleware(_req, res, next) {
  try {
    await connectDB();
    next();
  } catch (err) {
    res.status(503).json({
      error: 'Database unavailable',
      details: err.message,
    });
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    await connectDB();
    res.json({
      ok: true,
      dbName: mongoose.connection.name,
      readyState: mongoose.connection.readyState,
    });
  } catch (err) {
    res.status(503).json({ ok: false, error: err.message });
  }
});

app.use('/api', ensureDbMiddleware);

async function fetchFullState() {
  const [
    employeesRaw,
    masterAssetsRaw,
    trackedAssets,
    handovers,
    maintenanceLogs,
    purchases,
  ] = await Promise.all([
    Employee.find().lean(),
    MasterAsset.find().lean(),
    TrackedAsset.find().sort({ createdAt: 1 }).lean(),
    Handover.find().sort({ createdAt: -1 }).lean(),
    MaintenanceLog.find().sort({ createdAt: -1 }).lean(),
    Purchase.find().sort({ createdAt: -1 }).lean(),
  ]);

  return {
    employees: sortByNumericId(employeesRaw, 'id'),
    masterAssets: sortByNumericId(masterAssetsRaw, 'id'),
    trackedAssets,
    handovers,
    maintenanceLogs,
    purchases,
  };
}

// 1. Load entire application state
app.get('/api/state', async (_req, res, next) => {
  try {
    const data = await fetchFullState();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// 2. Idempotent seed / bootstrap endpoint
app.post('/api/bootstrap/seed', async (req, res, next) => {
  try {
    const forceOverwrite = Boolean(req.body?.forceOverwrite);
    const summary = await runSeed({ forceOverwrite });
    const state = await fetchFullState();
    res.json({ ok: true, summary, state });
  } catch (err) {
    next(err);
  }
});

// 3. Employees CRUD
app.get('/api/employees', async (_req, res, next) => {
  try {
    const rows = await Employee.find().lean();
    res.json(sortByNumericId(rows, 'id'));
  } catch (err) {
    next(err);
  }
});

app.post('/api/employees', async (req, res, next) => {
  try {
    const rawId = String(req.body?.id || '').trim().toUpperCase();
    const rawName = String(req.body?.name || '').trim();
    if (!rawId) {
      return res.status(400).json({ error: 'Employee ID is required' });
    }
    if (!rawName) {
      return res.status(400).json({ error: 'Employee name is required' });
    }
    const existing = await Employee.findOne({ id: rawId }).lean();
    if (existing) {
      return res
        .status(409)
        .json({ error: `Employee ID "${rawId}" already exists` });
    }
    const normalized = normalizeEmployee({ ...req.body, id: rawId, name: rawName });
    const created = await Employee.create(normalized);
    res.status(201).json(created);
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Employee ID already exists' });
    }
    next(err);
  }
});

app.put('/api/employees/:id', async (req, res, next) => {
  try {
    const empId = String(req.params.id || '').trim().toUpperCase();
    const normalized = normalizeEmployee({ ...req.body, id: empId });
    const updated = await Employee.findOneAndUpdate(
      { id: empId },
      { $set: normalized },
      { new: true, upsert: true, runValidators: true }
    ).lean();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/employees/:id', async (req, res, next) => {
  try {
    const empId = String(req.params.id || '').trim();
    const deleted = await Employee.findOneAndDelete({ id: empId }).lean();
    if (!deleted) return res.status(404).json({ error: 'Employee not found' });
    res.json({ ok: true, deletedId: empId });
  } catch (err) {
    next(err);
  }
});

// 4. Master Assets CRUD
app.get('/api/master-assets', async (_req, res, next) => {
  try {
    const rows = await MasterAsset.find().lean();
    res.json(sortByNumericId(rows, 'id'));
  } catch (err) {
    next(err);
  }
});

app.post('/api/master-assets', async (req, res, next) => {
  try {
    const payload = parseMasterBody(req.body);
    if (!payload.name) {
      return res.status(400).json({ error: 'Master asset name is required' });
    }
    if (!payload.id) {
      const existing = await MasterAsset.find({}, { id: 1 }).lean();
      payload.id = suggestNextMasterId(existing);
    } else {
      const dup = await MasterAsset.findOne({ id: payload.id }).lean();
      if (dup) {
        return res
          .status(409)
          .json({ error: `Master Asset ID "${payload.id}" already exists` });
      }
    }
    const created = await MasterAsset.create(payload);
    res.status(201).json(created);
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Master Asset ID already exists' });
    }
    next(err);
  }
});

app.put('/api/master-assets/:id', async (req, res, next) => {
  try {
    const payload = parseMasterBody({ ...req.body, id: req.params.id });
    if (!payload.name) {
      return res.status(400).json({ error: 'Master asset name is required' });
    }
    const updated = await MasterAsset.findOneAndUpdate(
      { id: payload.id },
      { $set: payload },
      { new: true, upsert: true, runValidators: true }
    ).lean();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/master-assets/:id', async (req, res, next) => {
  try {
    const deleted = await MasterAsset.findOneAndDelete({
      id: req.params.id,
    }).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Master asset not found' });
    }
    res.json({ ok: true, deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

// 5. Tracked Assets CRUD
app.get('/api/tracked-assets', async (_req, res, next) => {
  try {
    const rows = await TrackedAsset.find().sort({ createdAt: 1 }).lean();
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

app.post('/api/tracked-assets', async (req, res, next) => {
  try {
    const b = req.body || {};
    const assetId = toUpperClean(b.assetId || b.id);
    const name = toUpperClean(b.name);
    if (!assetId) {
      return res.status(400).json({ error: 'Asset ID is required' });
    }
    if (!name) {
      return res.status(400).json({ error: 'Asset name is required' });
    }
    const existing = await TrackedAsset.findOne({ assetId }).lean();
    if (existing) {
      return res
        .status(409)
        .json({ error: `Asset ID "${assetId}" already exists` });
    }

    const doc = {
      assetId,
      name,
      subtitle: toUpperClean(b.subtitle),
      category: toUpperClean(b.category || 'ACCESSORY') || 'ACCESSORY',
      serialNumber: toUpperClean(b.serialNumber),
      assignedTo: b.assignedTo ? toUpperClean(b.assignedTo) : null,
      purchaseCost: Math.max(0, Number(b.purchaseCost ?? b.cost ?? 0) || 0),
      status: String(b.status || 'Available').trim(),
      createdAtDate: String(b.createdAtDate || b.createdAt || getTodayISO()),
    };
    const created = await TrackedAsset.create(doc);
    res.status(201).json(created);
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Tracked Asset ID already exists' });
    }
    next(err);
  }
});

app.put('/api/tracked-assets/:assetId', async (req, res, next) => {
  try {
    const b = req.body || {};
    const update = {
      ...(b.name !== undefined ? { name: toUpperClean(b.name) } : {}),
      ...(b.subtitle !== undefined ? { subtitle: toUpperClean(b.subtitle) } : {}),
      ...(b.category !== undefined ? { category: toUpperClean(b.category) } : {}),
      ...(b.serialNumber !== undefined
        ? { serialNumber: toUpperClean(b.serialNumber) }
        : {}),
      ...(b.assignedTo !== undefined
        ? { assignedTo: b.assignedTo ? toUpperClean(b.assignedTo) : null }
        : {}),
      ...(b.purchaseCost !== undefined || b.cost !== undefined
        ? {
            purchaseCost: Math.max(
              0,
              Number(b.purchaseCost ?? b.cost ?? 0) || 0
            ),
          }
        : {}),
      ...(b.status !== undefined ? { status: String(b.status).trim() } : {}),
    };
    const updated = await TrackedAsset.findOneAndUpdate(
      { assetId: req.params.assetId },
      { $set: update },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return res.status(404).json({ error: 'Tracked asset not found' });
    }
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/tracked-assets/:assetId', async (req, res, next) => {
  try {
    const deleted = await TrackedAsset.findOneAndDelete({
      assetId: req.params.assetId,
    }).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Tracked asset not found' });
    }
    res.json({ ok: true, deletedId: req.params.assetId });
  } catch (err) {
    next(err);
  }
});

// 6. Handovers (Assign tracked asset, Assign from stock, and Atomic Return to Stock)
app.get('/api/handovers', async (_req, res, next) => {
  try {
    const rows = await Handover.find().sort({ createdAt: -1 }).lean();
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

app.post('/api/handovers', async (req, res, next) => {
  try {
    const b = req.body || {};
    const isAssign = b.action === 'Assign asset';

    const result = await runAtomic(async (session) => {
      const opts = session ? { session } : {};
      let updatedTracked = null;
      let updatedMaster = null;

      if (b.assetId) {
        updatedTracked = await TrackedAsset.findOneAndUpdate(
          { assetId: b.assetId },
          {
            $set: {
              status: isAssign ? 'Assigned' : 'Available',
              assignedTo: isAssign ? b.employeeName : null,
            },
          },
          { new: true, ...opts }
        ).lean();
      }

      if (!isAssign) {
        const allMasters = await MasterAsset.find({}, null, opts).lean();
        const matched = findMatchingMasterAsset(allMasters, {
          categoryLabel: b.category || '',
          itemName: b.assetName || '',
        });
        if (matched) {
          const nextStock = (Number(matched.stock) || 0) + (Number(b.qty) || 1);
          const nextTotal =
            (Number(matched.aOffice) || 0) +
            (Number(matched.bOffice) || 0) +
            (Number(matched.cOffice) || 0) +
            (Number(matched.lansloom) || 0) +
            (Number(matched.registeredOffice) || 0) +
            nextStock;
          const unitAmount = Math.max(0, Number(matched.unitAmount) || 0);
          updatedMaster = await MasterAsset.findOneAndUpdate(
            { id: matched.id },
            {
              $set: {
                stock: nextStock,
                total: nextTotal,
                unitAmount,
                totalAmount: nextTotal * unitAmount,
              },
            },
            { new: true, ...opts }
          ).lean();
        }
      }

      const [handover] = await Handover.create(
        [
          {
            date: b.date || getTodayISO(),
            action: b.action || 'Assign asset',
            employeeId: toUpperClean(b.employeeId),
            employeeName: toUpperClean(b.employeeName),
            assetId: toUpperClean(b.assetId),
            assetName: toUpperClean(b.assetName),
            qty: Math.max(1, Number(b.qty) || 1),
            conditionNotes: toUpperClean(b.conditionNotes ?? b.notes),
          },
        ],
        opts
      );

      return { handover, trackedAsset: updatedTracked, masterAsset: updatedMaster };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// Atomic Assign Asset to Employee (direct entry or optional master stock sync)
app.post('/api/handovers/assign', async (req, res, next) => {
  try {
    const payload = req.body || {};
    const qtyToAssign = Math.max(1, Number(payload.qty) || 1);
    const assetName = String(
      payload.assetName || payload.model || payload.masterAssetName || ''
    ).trim();
    const categoryLabel = String(payload.category || '').trim();

    if (!payload.employeeId) {
      return res.status(400).json({ error: 'employeeId is required' });
    }
    if (!assetName && !payload.masterAssetId) {
      return res.status(400).json({ error: 'Asset name is required' });
    }

    const result = await runAtomic(async (session) => {
      const opts = session ? { session } : {};

      const empDoc = await Employee.findOne(
        { id: payload.employeeId },
        null,
        opts
      ).lean();
      if (!empDoc) {
        const err = new Error('Employee not found');
        err.status = 404;
        throw err;
      }

      // 1. Optional Master Inventory stock sync (never blocks direct assignment)
      let matchedMaster = null;
      let updatedMaster = null;
      if (payload.masterAssetId) {
        matchedMaster = await MasterAsset.findOne(
          { id: payload.masterAssetId },
          null,
          opts
        ).lean();
      } else {
        const allMasters = await MasterAsset.find({}, null, opts).lean();
        matchedMaster = findMatchingMasterAsset(allMasters, {
          categoryLabel,
          itemName: assetName,
        });
      }

      if (matchedMaster && (Number(matchedMaster.stock) || 0) > 0) {
        const deducted = Math.min(Number(matchedMaster.stock) || 0, qtyToAssign);
        const nextStock = Math.max(0, (Number(matchedMaster.stock) || 0) - deducted);
        const nextTotal =
          (Number(matchedMaster.aOffice) || 0) +
          (Number(matchedMaster.bOffice) || 0) +
          (Number(matchedMaster.cOffice) || 0) +
          (Number(matchedMaster.lansloom) || 0) +
          (Number(matchedMaster.registeredOffice) || 0) +
          nextStock;
        const unitAmount = Math.max(0, Number(matchedMaster.unitAmount) || 0);

        updatedMaster = await MasterAsset.findOneAndUpdate(
          { id: matchedMaster.id },
          {
            $set: {
              stock: nextStock,
              total: nextTotal,
              unitAmount,
              totalAmount: nextTotal * unitAmount,
            },
          },
          { new: true, ...opts }
        ).lean();
      }

      // 2. Add/increment on Employee allotted assets
      const norm = normalizeEmployee(empDoc);
      const nextAssets = { ...norm.assets };
      const resolvedModel = toUpperClean(
        assetName || matchedMaster?.name || 'ASSET'
      );
      const upperCatLabel = toUpperClean(categoryLabel);
      const mappedCatKey =
        mapMasterNameToAllotmentCategory(upperCatLabel) ||
        mapMasterNameToAllotmentCategory(resolvedModel);

      if (mappedCatKey) {
        const existing = nextAssets[mappedCatKey];
        if (existing) {
          nextAssets[mappedCatKey] = {
            ...existing,
            qty: (Number(existing.qty) || 1) + qtyToAssign,
            model: existing.model
              .toLowerCase()
              .includes(resolvedModel.toLowerCase())
              ? existing.model
              : `${existing.model}, ${resolvedModel}`,
            inUse: true,
          };
        } else {
          nextAssets[mappedCatKey] = {
            model: resolvedModel,
            qty: qtyToAssign,
            inUse: true,
          };
        }
      } else {
        nextAssets.custom = [
          ...(nextAssets.custom || []),
          {
            id: `CUS-${Date.now()}`,
            category: upperCatLabel || 'ASSET',
            model: resolvedModel,
            qty: qtyToAssign,
            code: '',
            inUse: true,
          },
        ];
      }

      const updatedEmployee = await Employee.findOneAndUpdate(
        { id: empDoc.id },
        { $set: normalizeEmployee({ ...norm, assets: nextAssets }) },
        { new: true, ...opts }
      ).lean();

      // 3. Log handover record
      const noteParts = [];
      if (qtyToAssign > 1) noteParts.push(`QTY: ${qtyToAssign}`);
      if (upperCatLabel) noteParts.push(`CATEGORY: ${upperCatLabel}`);
      if (updatedMaster) {
        noteParts.push(`STOCK UPDATED (${toUpperClean(updatedMaster.name)})`);
      }
      if (payload.notes || payload.conditionNotes) {
        noteParts.push(toUpperClean(payload.notes || payload.conditionNotes));
      }

      const [handover] = await Handover.create(
        [
          {
            date: payload.date || getTodayISO(),
            action: 'Assign asset',
            employeeId: toUpperClean(empDoc.id),
            employeeName: toUpperClean(empDoc.name),
            assetId: toUpperClean(matchedMaster?.id),
            assetName: resolvedModel,
            qty: qtyToAssign,
            conditionNotes: noteParts.join(' · '),
          },
        ],
        opts
      );

      return {
        employee: updatedEmployee,
        masterAsset: updatedMaster,
        handover: handover.toObject(),
      };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// Atomic Return to Stock endpoint
app.post('/api/handovers/return', async (req, res, next) => {
  try {
    const payload = req.body || {};
    const qtyToReturn = Math.max(1, Number(payload.qty) || 1);

    const result = await runAtomic(async (session) => {
      const opts = session ? { session } : {};

      // 1. Update employee allotted assets (if returning an employee allotment)
      let updatedEmployee = null;
      if (payload.employeeId && payload.kind) {
        const empDoc = await Employee.findOne(
          { id: payload.employeeId },
          null,
          opts
        ).lean();
        if (empDoc) {
          const norm = normalizeEmployee(empDoc);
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

          const candidate = normalizeEmployee({ ...norm, assets: nextAssets });
          const stillDamaged = hasEmployeeDamageFlag({
            ...candidate,
            status: 'Active',
          });
          if (!stillDamaged && candidate.status === 'Flagged/Damage') {
            candidate.status = 'Active';
          }

          updatedEmployee = await Employee.findOneAndUpdate(
            { id: payload.employeeId },
            { $set: candidate },
            { new: true, ...opts }
          ).lean();
        }
      }

      // 2. If a trackedAssetId was also provided, mark it Available
      let updatedTracked = null;
      if (payload.trackedAssetId) {
        updatedTracked = await TrackedAsset.findOneAndUpdate(
          { assetId: payload.trackedAssetId },
          { $set: { status: 'Available', assignedTo: null } },
          { new: true, ...opts }
        ).lean();
      }

      // 3. Increment Master Inventory stock (or create a new stock entry)
      const allMasters = await MasterAsset.find({}, null, opts).lean();
      const matched = findMatchingMasterAsset(allMasters, {
        categoryKey: payload.categoryKey || '',
        categoryLabel: payload.categoryLabel || '',
        itemName: payload.model || payload.assetName || '',
      });

      let updatedMaster = null;
      let createdNewMaster = false;

      if (matched) {
        const nextStock = (Number(matched.stock) || 0) + qtyToReturn;
        const nextTotal =
          (Number(matched.aOffice) || 0) +
          (Number(matched.bOffice) || 0) +
          (Number(matched.cOffice) || 0) +
          (Number(matched.lansloom) || 0) +
          (Number(matched.registeredOffice) || 0) +
          nextStock;
        const unitAmount = Math.max(0, Number(matched.unitAmount) || 0);
        updatedMaster = await MasterAsset.findOneAndUpdate(
          { id: matched.id },
          {
            $set: {
              stock: nextStock,
              total: nextTotal,
              unitAmount,
              totalAmount: nextTotal * unitAmount,
            },
          },
          { new: true, ...opts }
        ).lean();
      } else {
        const newId = suggestNextMasterId(allMasters);
        const isGeneric =
          !payload.categoryLabel ||
          /^additional/i.test(String(payload.categoryLabel).trim());
        const newName = toUpperClean(
          (isGeneric ? payload.model : payload.categoryLabel) ||
            payload.model ||
            payload.assetName ||
            'RETURNED ASSET'
        );

        const [created] = await MasterAsset.create(
          [
            {
              id: newId,
              name: newName,
              aOffice: 0,
              bOffice: 0,
              cOffice: 0,
              lansloom: 0,
              registeredOffice: 0,
              stock: qtyToReturn,
              total: qtyToReturn,
              unitAmount: 0,
              totalAmount: 0,
            },
          ],
          opts
        );
        updatedMaster = created.toObject();
        createdNewMaster = true;
      }

      // 4. Create Handover history entry
      const noteParts = [];
      if (qtyToReturn > 1) noteParts.push(`QTY: ${qtyToReturn}`);
      noteParts.push(
        `ADDED TO STOCK (${toUpperClean(updatedMaster.name)}${
          createdNewMaster ? ' — NEW ENTRY' : ''
        })`
      );
      if (payload.notes || payload.conditionNotes) {
        noteParts.push(toUpperClean(payload.notes || payload.conditionNotes));
      }

      const [handover] = await Handover.create(
        [
          {
            date: payload.date || getTodayISO(),
            action: 'Return asset',
            employeeId: toUpperClean(payload.employeeId),
            employeeName: toUpperClean(payload.employeeName),
            assetId: toUpperClean(payload.trackedAssetId || updatedMaster.id),
            assetName: toUpperClean(
              payload.assetName ||
                `${payload.categoryLabel || 'ASSET'} — ${payload.model || ''}`
            ),
            qty: qtyToReturn,
            conditionNotes: noteParts.join(' · '),
          },
        ],
        opts
      );

      return {
        employee: updatedEmployee,
        trackedAsset: updatedTracked,
        masterAsset: updatedMaster,
        createdNewMaster,
        handover: handover.toObject(),
      };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// 7. Maintenance Logs CRUD + Atomic Mark Damaged & Resolve
app.get('/api/maintenance', async (_req, res, next) => {
  try {
    const rows = await MaintenanceLog.find().sort({ createdAt: -1 }).lean();
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

app.post('/api/maintenance', async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!String(b.assetName || '').trim() || !String(b.issue || '').trim()) {
      return res
        .status(400)
        .json({ error: 'Asset name and issue description are required' });
    }

    const result = await runAtomic(async (session) => {
      const opts = session ? { session } : {};
      const [log] = await MaintenanceLog.create(
        [
          {
            date: b.date || getTodayISO(),
            employeeId: toUpperClean(b.employeeId),
            employeeName: toUpperClean(b.employeeName),
            assetId: toUpperClean(b.assetId),
            assetName: toUpperClean(b.assetName),
            source: b.source || 'tracked-asset',
            targetKind: b.targetKind || '',
            targetCategoryKey: b.targetCategoryKey || '',
            targetCustomId: toUpperClean(b.targetCustomId),
            issue: toUpperClean(b.issue),
            repairCost: Math.max(0, Number(b.repairCost ?? b.cost ?? 0) || 0),
            status: b.status || 'Repair',
            notes: toUpperClean(b.notes),
          },
        ],
        opts
      );

      let updatedTracked = null;
      if (b.assetId && (b.source || 'tracked-asset') === 'tracked-asset') {
        const existing = await TrackedAsset.findOne(
          { assetId: b.assetId },
          null,
          opts
        ).lean();
        if (existing) {
          let nextStatus = existing.status;
          let nextAssignedTo = existing.assignedTo;
          if (b.status === 'Repair' || b.status === 'In Progress') {
            nextStatus = 'Repair';
          } else if (b.status === 'Damaged') {
            nextStatus = 'Damaged';
            nextAssignedTo = null;
          } else if (b.status === 'Completed') {
            nextStatus = existing.assignedTo ? 'Assigned' : 'Available';
          }
          updatedTracked = await TrackedAsset.findOneAndUpdate(
            { assetId: b.assetId },
            { $set: { status: nextStatus, assignedTo: nextAssignedTo } },
            { new: true, ...opts }
          ).lean();
        }
      }

      return { maintenanceLog: log.toObject(), trackedAsset: updatedTracked };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// Atomic update / resolve maintenance log (also clears employee Flagged/Damage when Completed)
app.put('/api/maintenance/:id', async (req, res, next) => {
  try {
    const b = req.body || {};

    const result = await runAtomic(async (session) => {
      const opts = session ? { session } : {};
      const existingLog = await MaintenanceLog.findById(
        req.params.id,
        null,
        opts
      ).lean();
      if (!existingLog) return null;

      const nextStatus = b.status ?? existingLog.status;
      const updatedLog = await MaintenanceLog.findByIdAndUpdate(
        req.params.id,
        {
          $set: {
            ...(b.date !== undefined ? { date: b.date } : {}),
            ...(b.status !== undefined ? { status: b.status } : {}),
            ...(b.issue !== undefined ? { issue: toUpperClean(b.issue) } : {}),
            ...(b.repairCost !== undefined || b.cost !== undefined
              ? {
                  repairCost: Math.max(
                    0,
                    Number(b.repairCost ?? b.cost ?? 0) || 0
                  ),
                }
              : {}),
            ...(b.notes !== undefined ? { notes: toUpperClean(b.notes) } : {}),
          },
        },
        { new: true, runValidators: true, ...opts }
      ).lean();

      let updatedEmployee = null;
      let updatedTracked = null;

      // Sync employee damage flag when a staff maintenance log is resolved (Completed)
      if (
        nextStatus === 'Completed' &&
        existingLog.source === 'employee-allotment' &&
        existingLog.employeeId
      ) {
        const empDoc = await Employee.findOne(
          { id: existingLog.employeeId },
          null,
          opts
        ).lean();

        if (empDoc) {
          const norm = normalizeEmployee(empDoc);
          const nextAssets = { ...norm.assets };

          if (
            existingLog.targetKind === 'standard' &&
            existingLog.targetCategoryKey &&
            nextAssets[existingLog.targetCategoryKey]
          ) {
            const item = nextAssets[existingLog.targetCategoryKey];
            const cleanModel = stripDamageTag(item.model) || item.model;
            nextAssets[existingLog.targetCategoryKey] = {
              ...item,
              model: cleanModel,
              inUse: true,
            };
          } else if (
            existingLog.targetKind === 'custom' &&
            existingLog.targetCustomId
          ) {
            nextAssets.custom = (nextAssets.custom || []).map((item) =>
              item.id === existingLog.targetCustomId
                ? {
                    ...item,
                    model: stripDamageTag(item.model) || item.model,
                    inUse: true,
                  }
                : item
            );
          } else {
            // Fallback: clear matching damaged items on this employee
            for (const cat of ALLOTMENT_CATEGORIES) {
              const item = nextAssets[cat.key];
              if (item && /damage/i.test(item.model || '')) {
                const cleaned = stripDamageTag(item.model);
                if (cleaned) {
                  nextAssets[cat.key] = { ...item, model: cleaned, inUse: true };
                }
              }
            }
            nextAssets.custom = (nextAssets.custom || []).map((item) =>
              /damage/i.test(item.model || '')
                ? {
                    ...item,
                    model: stripDamageTag(item.model) || item.model,
                    inUse: true,
                  }
                : item
            );
            nextAssets.additional = (nextAssets.additional || []).map((val) =>
              /damage/i.test(val || '') ? stripDamageTag(val) || val : val
            );
          }

          const candidate = normalizeEmployee({ ...norm, assets: nextAssets });
          const stillDamaged = hasEmployeeDamageFlag({
            ...candidate,
            status: 'Active',
          });
          if (!stillDamaged && candidate.status === 'Flagged/Damage') {
            candidate.status = 'Active';
          }

          updatedEmployee = await Employee.findOneAndUpdate(
            { id: existingLog.employeeId },
            { $set: candidate },
            { new: true, ...opts }
          ).lean();
        }
      }

      // Sync TrackedAsset status when a tracked asset maintenance log is updated
      if (
        existingLog.source === 'tracked-asset' &&
        existingLog.assetId
      ) {
        const tracked = await TrackedAsset.findOne(
          { assetId: existingLog.assetId },
          null,
          opts
        ).lean();
        if (tracked) {
          let targetAssetStatus = tracked.status;
          if (nextStatus === 'Completed') {
            targetAssetStatus = tracked.assignedTo ? 'Assigned' : 'Available';
          } else if (nextStatus === 'Repair' || nextStatus === 'In Progress') {
            targetAssetStatus = 'Repair';
          } else if (nextStatus === 'Damaged') {
            targetAssetStatus = 'Damaged';
          }
          updatedTracked = await TrackedAsset.findOneAndUpdate(
            { assetId: existingLog.assetId },
            { $set: { status: targetAssetStatus } },
            { new: true, ...opts }
          ).lean();
        }
      }

      return {
        maintenanceLog: updatedLog,
        employee: updatedEmployee,
        trackedAsset: updatedTracked,
      };
    });

    if (!result) {
      return res.status(404).json({ error: 'Maintenance log not found' });
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/maintenance/:id', async (req, res, next) => {
  try {
    const deleted = await MaintenanceLog.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Maintenance log not found' });
    }
    res.json({ ok: true, deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Atomic Mark Damaged endpoint
app.post('/api/maintenance/mark-damaged', async (req, res, next) => {
  try {
    const payload = req.body || {};

    const result = await runAtomic(async (session) => {
      const opts = session ? { session } : {};

      const allMasters = await MasterAsset.find({}, null, opts).lean();
      const matchedMaster = findMatchingMasterAsset(allMasters, {
        categoryKey: payload.categoryKey || '',
        categoryLabel: payload.categoryLabel || '',
        itemName: payload.model || '',
      });

      let updatedEmployee = null;
      if (payload.employeeId) {
        const empDoc = await Employee.findOne(
          { id: payload.employeeId },
          null,
          opts
        ).lean();
        if (empDoc) {
          const norm = normalizeEmployee(empDoc);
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

          const candidate = normalizeEmployee({
            ...norm,
            status: 'Flagged/Damage',
            assets: nextAssets,
          });

          updatedEmployee = await Employee.findOneAndUpdate(
            { id: payload.employeeId },
            { $set: candidate },
            { new: true, ...opts }
          ).lean();
        }
      }

      const [maintenanceLog] = await MaintenanceLog.create(
        [
          {
            date: payload.date || getTodayISO(),
            employeeId: toUpperClean(payload.employeeId),
            employeeName: toUpperClean(payload.employeeName),
            assetId: toUpperClean(matchedMaster?.id || payload.employeeId),
            assetName: toUpperClean(
              `${payload.categoryLabel || 'ASSET'} — ${payload.model || ''}`
            ),
            source: 'employee-allotment',
            targetKind: payload.kind || '',
            targetCategoryKey: payload.categoryKey || '',
            targetCustomId: toUpperClean(payload.customId),
            issue: toUpperClean(
              payload.issue ||
                `${payload.categoryLabel || 'ASSET'} DAMAGED (${
                  payload.model || ''
                })`
            ),
            repairCost: Math.max(
              0,
              Number(payload.repairCost ?? payload.cost ?? 0) || 0
            ),
            status: payload.status || 'Damaged',
            notes: toUpperClean(payload.notes),
          },
        ],
        opts
      );

      return {
        employee: updatedEmployee,
        maintenanceLog: maintenanceLog.toObject(),
      };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// 8. Purchases CRUD
app.get('/api/purchases', async (_req, res, next) => {
  try {
    const rows = await Purchase.find().sort({ createdAt: -1 }).lean();
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

app.post('/api/purchases', async (req, res, next) => {
  try {
    const b = req.body || {};
    const item = toUpperClean(b.item);
    const vendor = toUpperClean(b.vendor);
    if (!item || !vendor) {
      return res.status(400).json({ error: 'Item and vendor are required' });
    }
    const quantity = Math.max(1, Number(b.quantity) || 1);
    const unitCost = Math.max(0, Number(b.unitCost) || 0);
    const created = await Purchase.create({
      date: b.date || getTodayISO(),
      item,
      vendor,
      quantity,
      unitCost,
      total: quantity * unitCost,
      invoiceNotes: toUpperClean(b.invoiceNotes ?? b.notes),
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

app.put('/api/purchases/:id', async (req, res, next) => {
  try {
    const b = req.body || {};
    const existing = await Purchase.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: 'Purchase not found' });
    }
    const quantity = Math.max(1, Number(b.quantity ?? existing.quantity) || 1);
    const unitCost = Math.max(0, Number(b.unitCost ?? existing.unitCost) || 0);
    const updated = await Purchase.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          date: b.date ?? existing.date,
          item: b.item !== undefined ? toUpperClean(b.item) : existing.item,
          vendor:
            b.vendor !== undefined ? toUpperClean(b.vendor) : existing.vendor,
          quantity,
          unitCost,
          total: quantity * unitCost,
          invoiceNotes:
            b.invoiceNotes !== undefined || b.notes !== undefined
              ? toUpperClean(b.invoiceNotes ?? b.notes)
              : existing.invoiceNotes,
        },
      },
      { new: true, runValidators: true }
    ).lean();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/purchases/:id', async (req, res, next) => {
  try {
    const deleted = await Purchase.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Purchase not found' });
    }
    res.json({ ok: true, deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Central error handler
app.use((err, _req, res, _next) => {
  if (err?.name === 'CastError' || err?.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }
  console.error('[API Error]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

async function start() {
  try {
    await ensureDbConnected();
  } catch (err) {
    console.warn(
      '[Server] Starting without initial DB connection (will retry on requests):',
      err.message
    );
  }
  app.listen(PORT, () => {
    console.log(`[API] AssetDesk server listening on http://localhost:${PORT}`);
  });
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun && !process.env.VERCEL) {
  start();
}

export { app, ensureDbConnected, start };
export default app;
