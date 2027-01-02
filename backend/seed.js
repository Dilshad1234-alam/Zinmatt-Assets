import dotenv from 'dotenv';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from './db.js';
import { Employee } from './models/Employee.js';
import { MasterAsset } from './models/MasterAsset.js';
import { TrackedAsset } from './models/TrackedAsset.js';
import { Handover } from './models/Handover.js';
import { MaintenanceLog } from './models/MaintenanceLog.js';
import { Purchase } from './models/Purchase.js';
import { AssetUnit } from './models/AssetUnit.js';
import {
  backfillAssetUnits,
  backfillUnlinkedEmployeeAllotments,
} from './services/unitService.js';
import {
  employeeAllotmentsData,
  normalizeEmployee,
  toUpperClean,
} from './data/employeeAllotmentsData.js';
import {
  masterAssetsData,
  normalizeMasterAsset,
} from './data/masterAssetsData.js';
import { INITIAL_ASSETS } from './data/seedData.js';

// Load backend/.env first, falling back to root .env if needed
dotenv.config({ path: new URL('./.env', import.meta.url) });
dotenv.config({ path: new URL('../.env', import.meta.url) });

export function mapSeedMasterToDb(item) {
  const norm = normalizeMasterAsset(item);
  const aOffice = norm.aBlock;
  const bOffice = norm.bBlock;
  const cOffice = norm.cBlock;
  const lansloom = norm.lansloom;
  const registeredOffice = norm.registeredOffice;
  const stock = norm.stock;
  const total = aOffice + bOffice + cOffice + lansloom + registeredOffice + stock;
  const unitAmount = Math.max(0, Number(norm.unitAmount) || 0);
  const code = toUpperClean(norm.assetId || norm.id);
  return {
    id: code,
    assetId: code,
    name: toUpperClean(norm.name),
    aOffice,
    bOffice,
    cOffice,
    lansloom,
    registeredOffice,
    stock,
    total,
    unitAmount,
    totalAmount: total * unitAmount,
  };
}

export function mapSeedTrackedToDb(item) {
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

/**
 * Normalizes existing mixed-case text fields in-place across all 6 MongoDB collections
 * without creating duplicates or overwriting numeric counts, unitAmounts, phones, dates, or statuses.
 */
export async function normalizeExistingUppercase() {
  const [emps, masters, tracked, handovers, maintLogs, purchases] =
    await Promise.all([
      Employee.find().lean(),
      MasterAsset.find().lean(),
      TrackedAsset.find().lean(),
      Handover.find().lean(),
      MaintenanceLog.find().lean(),
      Purchase.find().lean(),
    ]);

  const empOps = [];
  for (const emp of emps) {
    const norm = normalizeEmployee(emp);
    if (
      emp.name !== norm.name ||
      (emp.department || '') !== norm.department ||
      JSON.stringify(emp.assets || {}) !== JSON.stringify(norm.assets)
    ) {
      empOps.push({
        updateOne: {
          filter: { _id: emp._id },
          update: {
            $set: {
              name: norm.name,
              department: norm.department,
              assets: norm.assets,
            },
          },
        },
      });
    }
  }

  const masterOps = [];
  let maxMaNum = 0;
  for (const m of masters) {
    const candidate = toUpperClean(m.assetId || m.id);
    const match = /^MA-(\d+)$/i.exec(candidate);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxMaNum) maxMaNum = n;
    }
  }

  for (const m of masters) {
    let resolvedCode = toUpperClean(m.assetId || m.id);
    if (!resolvedCode) {
      maxMaNum += 1;
      resolvedCode = `MA-${String(maxMaNum).padStart(2, '0')}`;
    }

    let targetName = toUpperClean(m.name);
    if (resolvedCode === 'MA-53' && targetName === 'EARPHONE & HADEPHONE') {
      targetName = 'EARPHONE & HEADPHONE';
    }
    const unitAmount = Math.max(0, Number(m.unitAmount) || 0);
    const total =
      Math.max(0, Number(m.aOffice) || 0) +
      Math.max(0, Number(m.bOffice) || 0) +
      Math.max(0, Number(m.cOffice) || 0) +
      Math.max(0, Number(m.lansloom) || 0) +
      Math.max(0, Number(m.registeredOffice) || 0) +
      Math.max(0, Number(m.stock) || 0);
    const totalAmount = total * unitAmount;

    if (
      m.id !== resolvedCode ||
      m.assetId !== resolvedCode ||
      m.name !== targetName ||
      m.total !== total ||
      m.unitAmount === undefined ||
      m.totalAmount !== totalAmount
    ) {
      masterOps.push({
        updateOne: {
          filter: { _id: m._id },
          update: {
            $set: {
              id: resolvedCode,
              assetId: resolvedCode,
              name: targetName,
              total,
              unitAmount,
              totalAmount,
            },
          },
        },
      });
    }
  }

  const trackedOps = [];
  for (const t of tracked) {
    const next = {
      name: toUpperClean(t.name),
      subtitle: toUpperClean(t.subtitle),
      category: toUpperClean(t.category),
      serialNumber: toUpperClean(t.serialNumber),
      assignedTo: t.assignedTo ? toUpperClean(t.assignedTo) : null,
    };
    if (
      t.name !== next.name ||
      (t.subtitle || '') !== next.subtitle ||
      t.category !== next.category ||
      (t.serialNumber || '') !== next.serialNumber ||
      (t.assignedTo || null) !== next.assignedTo
    ) {
      trackedOps.push({
        updateOne: { filter: { _id: t._id }, update: { $set: next } },
      });
    }
  }

  const handoverOps = [];
  for (const h of handovers) {
    const next = {
      employeeId: toUpperClean(h.employeeId),
      employeeName: toUpperClean(h.employeeName),
      assetId: toUpperClean(h.assetId),
      assetName: toUpperClean(h.assetName),
      conditionNotes: toUpperClean(h.conditionNotes),
    };
    if (
      (h.employeeId || '') !== next.employeeId ||
      h.employeeName !== next.employeeName ||
      (h.assetId || '') !== next.assetId ||
      h.assetName !== next.assetName ||
      (h.conditionNotes || '') !== next.conditionNotes
    ) {
      handoverOps.push({
        updateOne: { filter: { _id: h._id }, update: { $set: next } },
      });
    }
  }

  const maintOps = [];
  for (const log of maintLogs) {
    const next = {
      employeeId: toUpperClean(log.employeeId),
      employeeName: toUpperClean(log.employeeName),
      assetId: toUpperClean(log.assetId),
      assetName: toUpperClean(log.assetName),
      issue: toUpperClean(log.issue),
      notes: toUpperClean(log.notes),
    };
    if (
      (log.employeeId || '') !== next.employeeId ||
      (log.employeeName || '') !== next.employeeName ||
      (log.assetId || '') !== next.assetId ||
      log.assetName !== next.assetName ||
      log.issue !== next.issue ||
      (log.notes || '') !== next.notes
    ) {
      maintOps.push({
        updateOne: { filter: { _id: log._id }, update: { $set: next } },
      });
    }
  }

  const purchaseOps = [];
  for (const p of purchases) {
    const next = {
      item: toUpperClean(p.item),
      vendor: toUpperClean(p.vendor),
      invoiceNotes: toUpperClean(p.invoiceNotes),
    };
    if (
      p.item !== next.item ||
      p.vendor !== next.vendor ||
      (p.invoiceNotes || '') !== next.invoiceNotes
    ) {
      purchaseOps.push({
        updateOne: { filter: { _id: p._id }, update: { $set: next } },
      });
    }
  }

  await Promise.all([
    empOps.length > 0 ? Employee.bulkWrite(empOps, { ordered: false }) : null,
    masterOps.length > 0
      ? MasterAsset.bulkWrite(masterOps, { ordered: false })
      : null,
    trackedOps.length > 0
      ? TrackedAsset.bulkWrite(trackedOps, { ordered: false })
      : null,
    handoverOps.length > 0
      ? Handover.bulkWrite(handoverOps, { ordered: false })
      : null,
    maintOps.length > 0
      ? MaintenanceLog.bulkWrite(maintOps, { ordered: false })
      : null,
    purchaseOps.length > 0
      ? Purchase.bulkWrite(purchaseOps, { ordered: false })
      : null,
  ]);

  return {
    employees: empOps.length,
    masterAssets: masterOps.length,
    trackedAssets: trackedOps.length,
    handovers: handoverOps.length,
    maintenanceLogs: maintOps.length,
    purchases: purchaseOps.length,
  };
}

export async function runSeed({ forceOverwrite = false } = {}) {
  await connectDB();

  const updateOp = forceOverwrite ? '$set' : '$setOnInsert';

  const employeeOps = employeeAllotmentsData.map((raw) => {
    const doc = normalizeEmployee(raw);
    return {
      updateOne: {
        filter: { id: doc.id },
        update: { [updateOp]: doc },
        upsert: true,
      },
    };
  });

  const masterOps = masterAssetsData.map((raw) => {
    const doc = mapSeedMasterToDb(raw);
    return {
      updateOne: {
        filter: { id: doc.id },
        update: { [updateOp]: doc },
        upsert: true,
      },
    };
  });

  const trackedOps = INITIAL_ASSETS.map((raw) => {
    const doc = mapSeedTrackedToDb(raw);
    return {
      updateOne: {
        filter: { assetId: doc.assetId },
        update: { [updateOp]: doc },
        upsert: true,
      },
    };
  });

  const [empRes, masterRes, trackedRes] = await Promise.all([
    employeeOps.length > 0
      ? Employee.bulkWrite(employeeOps, { ordered: false })
      : { upsertedCount: 0 },
    masterOps.length > 0
      ? MasterAsset.bulkWrite(masterOps, { ordered: false })
      : { upsertedCount: 0 },
    trackedOps.length > 0
      ? TrackedAsset.bulkWrite(trackedOps, { ordered: false })
      : { upsertedCount: 0 },
  ]);

  const normalized = await normalizeExistingUppercase();
  const unitBackfill = await backfillAssetUnits();
  const unlinkedBackfill = await backfillUnlinkedEmployeeAllotments();

  const [employeesTotal, masterAssetsTotal, trackedAssetsTotal, assetUnitsTotal] =
    await Promise.all([
      Employee.countDocuments(),
      MasterAsset.countDocuments(),
      TrackedAsset.countDocuments(),
      AssetUnit.countDocuments(),
    ]);

  return {
    inserted: {
      employees: empRes.upsertedCount || 0,
      masterAssets: masterRes.upsertedCount || 0,
      trackedAssets: trackedRes.upsertedCount || 0,
      assetUnits: unitBackfill.createdUnits || 0,
      linkedUnlinkedUnits: unlinkedBackfill.linkedCount || 0,
    },
    normalized,
    totals: {
      employees: employeesTotal,
      masterAssets: masterAssetsTotal,
      trackedAssets: trackedAssetsTotal,
      assetUnits: assetUnitsTotal,
    },
  };
}

// Allow running directly via `npm run seed`
const isDirectRun =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  runSeed()
    .then((summary) => {
      console.log('[Seed] Completed idempotent seed:', JSON.stringify(summary));
      return mongoose.disconnect();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed] Failed:', err.message);
      process.exit(1);
    });
}
