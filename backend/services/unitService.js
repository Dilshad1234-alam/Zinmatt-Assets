import { AssetUnit } from '../models/AssetUnit.js';
import { MasterAsset } from '../models/MasterAsset.js';
import { Employee } from '../models/Employee.js';
import {
  ALLOTMENT_CATEGORIES,
  toUpperClean,
} from '../data/employeeAllotmentsData.js';
import { findMatchingMasterAsset } from '../data/masterAssetsData.js';

export function formatUnitId(assetId, seqNum) {
  const code = toUpperClean(assetId);
  return `${code}-U${String(seqNum).padStart(2, '0')}`;
}

export function extractUnitSeq(unitId) {
  const match = /-U(\d+)$/i.exec(String(unitId || '').trim());
  return match ? parseInt(match[1], 10) : 0;
}

export function sortUnitsById(units = []) {
  return [...units].sort((a, b) => {
    const aAsset = String(a.assetId || '');
    const bAsset = String(b.assetId || '');
    if (aAsset !== bAsset) {
      const aM = /^MA-(\d+)$/i.exec(aAsset);
      const bM = /^MA-(\d+)$/i.exec(bAsset);
      if (aM && bM) return Number(aM[1]) - Number(bM[1]);
      return aAsset.localeCompare(bAsset);
    }
    return extractUnitSeq(a.unitId) - extractUnitSeq(b.unitId);
  });
}

function buildLocationPool(master) {
  const pool = [];
  const entries = [
    ['STOCK', Math.max(0, Number(master.stock) || 0)],
    ['A OFFICE', Math.max(0, Number(master.aOffice) || 0)],
    ['B OFFICE', Math.max(0, Number(master.bOffice) || 0)],
    ['C OFFICE', Math.max(0, Number(master.cOffice) || 0)],
    ['LANSLOOM', Math.max(0, Number(master.lansloom) || 0)],
    ['REGISTERED OFFICE', Math.max(0, Number(master.registeredOffice) || 0)],
  ];
  for (const [label, count] of entries) {
    for (let i = 0; i < count; i += 1) {
      pool.push(label);
    }
  }
  return pool;
}

/**
 * Generates N new AVAILABLE AssetUnit docs for a given MasterAsset.
 */
export async function createAvailableUnitsForMaster(
  master,
  count,
  { location = 'STOCK', notes = '', session = null } = {}
) {
  const qty = Math.max(0, parseInt(count, 10) || 0);
  if (qty <= 0) return [];

  const opts = session ? { session } : {};
  const assetId = toUpperClean(master.assetId || master.id);
  const assetName = toUpperClean(master.name);

  const existing = await AssetUnit.find({ assetId }, { unitId: 1 }, opts).lean();
  let maxSeq = 0;
  for (const u of existing) {
    const seq = extractUnitSeq(u.unitId);
    if (seq > maxSeq) maxSeq = seq;
  }

  const docs = [];
  for (let i = 1; i <= qty; i += 1) {
    docs.push({
      unitId: formatUnitId(assetId, maxSeq + i),
      assetId,
      assetName,
      status: 'AVAILABLE',
      assignedToEmployeeId: null,
      assignedToEmployeeName: '',
      assignedDate: '',
      location: toUpperClean(location) || 'STOCK',
      modelDetail: '',
      notes: toUpperClean(notes),
    });
  }

  const created = await AssetUnit.insertMany(docs, opts);
  return created.map((d) => (d.toObject ? d.toObject() : d));
}

/**
 * Idempotently ensures units exist for a single MasterAsset doc before locking.
 * Safe across serverless cold starts, partial backfills, and newly seeded records.
 */
export async function ensureUnitsForAsset(master, { session = null } = {}) {
  if (!master) return [];
  const opts = session ? { session } : {};
  const assetId = toUpperClean(master.assetId || master.id);
  const existingCount = await AssetUnit.countDocuments({ assetId });
  if (existingCount > 0) return [];

  const totalQty =
    Math.max(0, Number(master.aOffice) || 0) +
    Math.max(0, Number(master.bOffice) || 0) +
    Math.max(0, Number(master.cOffice) || 0) +
    Math.max(0, Number(master.lansloom) || 0) +
    Math.max(0, Number(master.registeredOffice) || 0) +
    Math.max(0, Number(master.stock) || 0);

  if (totalQty <= 0) return [];

  const locPool = buildLocationPool(master);
  const assetName = toUpperClean(master.name);
  const docs = [];
  for (let i = 0; i < totalQty; i += 1) {
    docs.push({
      unitId: formatUnitId(assetId, i + 1),
      assetId,
      assetName,
      status: 'AVAILABLE',
      assignedToEmployeeId: null,
      assignedToEmployeeName: '',
      assignedDate: '',
      location: locPool[i] || 'STOCK',
      modelDetail: '',
      notes: '',
    });
  }

  try {
    const inserted = await AssetUnit.insertMany(docs, { ordered: false, ...opts });
    return inserted.map((d) => (d.toObject ? d.toObject() : d));
  } catch (err) {
    // Ignore duplicate-key races if another request backfilled concurrently
    if (err?.code === 11000) return [];
    throw err;
  }
}

/**
 * Idempotently ensures every MasterAsset has matching AssetUnit records equal to its total qty,
 * linking existing real-staff allotments first without double-counting.
 */
export async function backfillAssetUnits({ session = null } = {}) {
  const opts = session ? { session } : {};
  const [masters, employees, existingUnits] = await Promise.all([
    MasterAsset.find({}, null, opts).lean(),
    Employee.find({}, null, opts).lean(),
    AssetUnit.find({}, null, opts).lean(),
  ]);

  const unitsByAssetId = new Map();
  for (const u of existingUnits) {
    const key = toUpperClean(u.assetId);
    if (!unitsByAssetId.has(key)) unitsByAssetId.set(key, []);
    unitsByAssetId.get(key).push(u);
  }

  // Map real staff allotments -> matching masterAssetId for initial backfill
  const staffHoldersByMasterId = new Map();
  const realStaff = employees.filter(
    (e) => String(e.status || '').trim().toLowerCase() !== 'stock'
  );

  for (const emp of realStaff) {
    const empAssets = emp.assets || {};
    for (const cat of ALLOTMENT_CATEGORIES) {
      const item = empAssets[cat.key];
      if (!item || !item.model) continue;
      const matched = findMatchingMasterAsset(masters, {
        categoryKey: cat.key,
        categoryLabel: cat.label,
        itemName: item.model,
      });
      if (!matched) continue;
      const mId = toUpperClean(matched.assetId || matched.id);
      if (!staffHoldersByMasterId.has(mId)) {
        staffHoldersByMasterId.set(mId, []);
      }
      const qty = Math.max(1, Number(item.qty) || 1);
      const isDamaged = /damage/i.test(item.model);
      for (let i = 0; i < qty; i += 1) {
        staffHoldersByMasterId.get(mId).push({
          employeeId: toUpperClean(emp.id),
          employeeName: toUpperClean(emp.name),
          modelDetail: toUpperClean(item.model),
          status: isDamaged ? 'DAMAGED' : 'ASSIGNED',
        });
      }
    }
  }

  let createdCount = 0;
  const toInsert = [];

  for (const master of masters) {
    const assetId = toUpperClean(master.assetId || master.id);
    const assetName = toUpperClean(master.name);
    const totalQty =
      Math.max(0, Number(master.aOffice) || 0) +
      Math.max(0, Number(master.bOffice) || 0) +
      Math.max(0, Number(master.cOffice) || 0) +
      Math.max(0, Number(master.lansloom) || 0) +
      Math.max(0, Number(master.registeredOffice) || 0) +
      Math.max(0, Number(master.stock) || 0);

    const existing = unitsByAssetId.get(assetId) || [];
    if (existing.length >= totalQty) continue;

    let maxSeq = 0;
    for (const u of existing) {
      const seq = extractUnitSeq(u.unitId);
      if (seq > maxSeq) maxSeq = seq;
    }

    const needed = totalQty - existing.length;
    const holders = existing.length === 0 ? staffHoldersByMasterId.get(assetId) || [] : [];
    const stockReserve = Math.max(0, Number(master.stock) || 0);
    // Keep store stock units AVAILABLE when possible during initial backfill
    const maxAssignableOnBackfill = Math.max(0, needed - stockReserve);
    const assignedSlots = holders.slice(0, maxAssignableOnBackfill);
    const locPool = buildLocationPool(master);

    for (let i = 0; i < needed; i += 1) {
      const seq = maxSeq + i + 1;
      const unitId = formatUnitId(assetId, seq);
      if (i < assignedSlots.length) {
        const slot = assignedSlots[i];
        toInsert.push({
          unitId,
          assetId,
          assetName,
          status: slot.status,
          assignedToEmployeeId: slot.employeeId,
          assignedToEmployeeName: slot.employeeName,
          assignedDate: '',
          location: 'STAFF',
          modelDetail: slot.modelDetail,
          notes: '',
        });
      } else {
        const locIdx = i - assignedSlots.length;
        toInsert.push({
          unitId,
          assetId,
          assetName,
          status: 'AVAILABLE',
          assignedToEmployeeId: null,
          assignedToEmployeeName: '',
          assignedDate: '',
          location: locPool[locIdx] || 'STOCK',
          modelDetail: '',
          notes: '',
        });
      }
      createdCount += 1;
    }
  }

  if (toInsert.length > 0) {
    await AssetUnit.insertMany(toInsert, { ordered: false, ...opts });
  }

  return {
    createdUnits: createdCount,
    totalUnits: existingUnits.length + createdCount,
  };
}

/**
 * Idempotently links existing unlinked employee allotted items (e.g. items added via old free-text form
 * like EMP-055's LAPTOP · ASUS) to currently AVAILABLE AssetUnits of their matching MA-XX asset.
 * Prioritizes newer employee records (highest EMP number first) so freshly added unlinked items get locked cleanly.
 */
export async function backfillUnlinkedEmployeeAllotments({ session = null } = {}) {
  const opts = session ? { session } : {};
  const [masters, employees, allUnits] = await Promise.all([
    MasterAsset.find({}, null, opts).lean(),
    Employee.find({}, null, opts).lean(),
    AssetUnit.find({}, null, opts).lean(),
  ]);

  const realStaff = employees
    .filter((e) => String(e.status || '').trim().toLowerCase() !== 'stock')
    .sort((a, b) => {
      const aNum = parseInt((/^EMP-(\d+)$/i.exec(a.id || '') || [])[1] || '0', 10);
      const bNum = parseInt((/^EMP-(\d+)$/i.exec(b.id || '') || [])[1] || '0', 10);
      return bNum - aNum;
    });

  // Track already-assigned unit counts per (employeeId::assetId) and available pools per assetId
  const assignedCountByEmpAsset = new Map();
  const availableByAsset = new Map();

  for (const u of sortUnitsById(allUnits)) {
    const aId = toUpperClean(u.assetId);
    if (u.status === 'AVAILABLE' && !u.assignedToEmployeeId) {
      if (!availableByAsset.has(aId)) availableByAsset.set(aId, []);
      availableByAsset.get(aId).push(u);
    } else if (u.assignedToEmployeeId) {
      const key = `${toUpperClean(u.assignedToEmployeeId)}::${aId}`;
      assignedCountByEmpAsset.set(key, (assignedCountByEmpAsset.get(key) || 0) + 1);
    }
  }

  const linkedUnits = [];

  for (const emp of realStaff) {
    const empId = toUpperClean(emp.id);
    const empName = toUpperClean(emp.name);
    const empAssets = emp.assets || {};

    for (const cat of ALLOTMENT_CATEGORIES) {
      const item = empAssets[cat.key];
      if (!item || !item.model) continue;

      const matched = findMatchingMasterAsset(masters, {
        categoryKey: cat.key,
        categoryLabel: cat.label,
        itemName: item.model,
      });
      if (!matched) continue;

      const assetId = toUpperClean(matched.assetId || matched.id);
      const key = `${empId}::${assetId}`;
      const alreadyLinked = assignedCountByEmpAsset.get(key) || 0;
      const needed = Math.max(0, (Math.max(1, Number(item.qty) || 1)) - alreadyLinked);
      if (needed <= 0) continue;

      const pool = availableByAsset.get(assetId) || [];
      if (pool.length === 0) continue;

      const toTake = Math.min(needed, pool.length);
      const isDamaged = /damage/i.test(item.model);

      for (let i = 0; i < toTake; i += 1) {
        const candidate = pool.shift();
        if (!candidate) break;
        const locked = await AssetUnit.findOneAndUpdate(
          {
            unitId: candidate.unitId,
            status: 'AVAILABLE',
            assignedToEmployeeId: null,
          },
          {
            $set: {
              status: isDamaged ? 'DAMAGED' : 'ASSIGNED',
              assignedToEmployeeId: empId,
              assignedToEmployeeName: empName,
              location: 'STAFF',
              modelDetail: toUpperClean(item.model),
            },
          },
          { new: true, ...opts }
        ).lean();
        if (locked) {
          assignedCountByEmpAsset.set(
            key,
            (assignedCountByEmpAsset.get(key) || 0) + 1
          );
          linkedUnits.push({
            unitId: locked.unitId,
            assetId: locked.assetId,
            employeeId: empId,
            modelDetail: locked.modelDetail,
          });
        }
      }
    }
  }

  return { linkedCount: linkedUnits.length, linkedUnits };
}

/**
 * Synchronizes AssetUnit counts when a MasterAsset's total quantity is edited manually.
 * - Increase: creates new AVAILABLE units.
 * - Decrease: removes AVAILABLE units only; throws 409 if reducing below non-available units.
 */
export async function syncUnitsForMasterEdit(master, { session = null } = {}) {
  const opts = session ? { session } : {};
  const assetId = toUpperClean(master.assetId || master.id);
  const assetName = toUpperClean(master.name);
  const targetTotal = Math.max(0, Number(master.total) || 0);

  const existing = sortUnitsById(
    await AssetUnit.find({ assetId }, null, opts).lean()
  );

  // Keep assetName updated on existing units if renamed
  if (existing.some((u) => u.assetName !== assetName)) {
    await AssetUnit.updateMany({ assetId }, { $set: { assetName } }, opts);
  }

  if (existing.length < targetTotal) {
    await createAvailableUnitsForMaster(master, targetTotal - existing.length, {
      location: 'STOCK',
      session,
    });
  } else if (existing.length > targetTotal) {
    const excess = existing.length - targetTotal;
    const availableUnits = existing
      .filter((u) => u.status === 'AVAILABLE' && !u.assignedToEmployeeId)
      .reverse();

    if (availableUnits.length < excess) {
      const lockedCount = existing.length - availableUnits.length;
      const err = new Error(
        `Cannot reduce total quantity of ${assetId} (${assetName}) below ${lockedCount} assigned/repair/damaged unit(s). Return units first.`
      );
      err.status = 409;
      throw err;
    }

    const idsToDelete = availableUnits.slice(0, excess).map((u) => u._id);
    await AssetUnit.deleteMany({ _id: { $in: idsToDelete } }, opts);
  }

  return sortUnitsById(await AssetUnit.find({ assetId }, null, opts).lean());
}

/**
 * Atomically locks `qty` AVAILABLE units (or specific `unitIds`) of `assetId` to an employee.
 * Guarantees no physical unit can ever be assigned to two employees at once.
 */
export async function lockUnitsForEmployee({
  assetId,
  qty = 1,
  unitIds = [],
  employeeId,
  employeeName,
  date = '',
  modelDetail = '',
  notes = '',
  session = null,
}) {
  const opts = session ? { session } : {};
  const cleanAssetId = toUpperClean(assetId);
  const cleanEmpId = toUpperClean(employeeId);
  const cleanEmpName = toUpperClean(employeeName);
  const requestedQty = Math.max(1, parseInt(qty, 10) || 1);
  const explicitIds = Array.isArray(unitIds)
    ? [...new Set(unitIds.map(toUpperClean).filter(Boolean))]
    : [];

  let candidateIds = [];

  if (explicitIds.length > 0) {
    const found = await AssetUnit.find(
      { unitId: { $in: explicitIds } },
      null,
      opts
    ).lean();
    if (found.length !== explicitIds.length) {
      const err = new Error('One or more requested Unit IDs do not exist.');
      err.status = 404;
      throw err;
    }
    for (const u of found) {
      if (cleanAssetId && u.assetId !== cleanAssetId) {
        const err = new Error(
          `Unit ${u.unitId} belongs to ${u.assetId}, not ${cleanAssetId}.`
        );
        err.status = 400;
        throw err;
      }
      if (u.status !== 'AVAILABLE' || u.assignedToEmployeeId) {
        const holder = u.assignedToEmployeeId
          ? ` (currently assigned to ${u.assignedToEmployeeId}${
              u.assignedToEmployeeName ? ` · ${u.assignedToEmployeeName}` : ''
            })`
          : ` (status: ${u.status})`;
        const err = new Error(
          `Unit ${u.unitId} is not available${holder}. A unit cannot be assigned to two employees at once.`
        );
        err.status = 409;
        throw err;
      }
    }
    candidateIds = explicitIds;
  } else {
    const available = sortUnitsById(
      await AssetUnit.find(
        {
          assetId: cleanAssetId,
          status: 'AVAILABLE',
          assignedToEmployeeId: null,
        },
        null,
        opts
      ).lean()
    );

    if (available.length < requestedQty) {
      const err = new Error(
        available.length === 0
          ? `NO AVAILABLE UNIT TO LOCK FOR ${cleanAssetId}. Log a purchase in Purchases to add stock first.`
          : `Requested ${requestedQty} unit(s) for ${cleanAssetId}, but only ${available.length} AVAILABLE.`
      );
      err.status = 409;
      throw err;
    }

    candidateIds = available.slice(0, requestedQty).map((u) => u.unitId);
  }

  const lockedUnits = [];
  try {
    for (const unitId of candidateIds) {
      const locked = await AssetUnit.findOneAndUpdate(
        {
          unitId,
          status: 'AVAILABLE',
          assignedToEmployeeId: null,
        },
        {
          $set: {
            status: 'ASSIGNED',
            assignedToEmployeeId: cleanEmpId,
            assignedToEmployeeName: cleanEmpName,
            assignedDate: date || '',
            location: 'STAFF',
            ...(modelDetail ? { modelDetail: toUpperClean(modelDetail) } : {}),
            ...(notes ? { notes: toUpperClean(notes) } : {}),
          },
        },
        { new: true, ...opts }
      ).lean();

      if (!locked) {
        const err = new Error(
          `NO AVAILABLE UNIT TO LOCK — Unit ${unitId} was just assigned to another employee.`
        );
        err.status = 409;
        throw err;
      }
      lockedUnits.push(locked);
    }
  } catch (err) {
    // Compensating rollback if locking multiple units failed partway through
    if (lockedUnits.length > 0 && !session) {
      await AssetUnit.updateMany(
        { unitId: { $in: lockedUnits.map((u) => u.unitId) } },
        {
          $set: {
            status: 'AVAILABLE',
            assignedToEmployeeId: null,
            assignedToEmployeeName: '',
            assignedDate: '',
            location: 'STOCK',
          },
        }
      ).catch(() => {});
    }
    throw err;
  }

  return lockedUnits;
}

/**
 * Releases specific `unitIds` (or `qty` units held by `employeeId` for `assetId`)
 * back to AVAILABLE (or REPAIR / DAMAGED if flagged).
 */
export async function releaseUnitsFromEmployee({
  unitIds = [],
  assetId = '',
  employeeId = '',
  qty = 1,
  returnStatus = 'AVAILABLE',
  notes = '',
  session = null,
}) {
  const opts = session ? { session } : {};
  const cleanEmpId = toUpperClean(employeeId);
  const cleanAssetId = toUpperClean(assetId);
  const requestedQty = Math.max(1, parseInt(qty, 10) || 1);
  const nextStatus = ['AVAILABLE', 'REPAIR', 'DAMAGED'].includes(
    toUpperClean(returnStatus)
  )
    ? toUpperClean(returnStatus)
    : 'AVAILABLE';
  const nextLocation = nextStatus === 'AVAILABLE' ? 'STOCK' : 'MAINTENANCE';

  const explicitIds = Array.isArray(unitIds)
    ? [...new Set(unitIds.map(toUpperClean).filter(Boolean))]
    : [];

  let targetUnits = [];
  if (explicitIds.length > 0) {
    targetUnits = await AssetUnit.find(
      { unitId: { $in: explicitIds } },
      null,
      opts
    ).lean();
  } else if (cleanEmpId && cleanAssetId) {
    targetUnits = sortUnitsById(
      await AssetUnit.find(
        {
          assetId: cleanAssetId,
          assignedToEmployeeId: cleanEmpId,
        },
        null,
        opts
      ).lean()
    ).slice(0, requestedQty);
  }

  const releasedUnits = [];
  for (const u of targetUnits) {
    const updated = await AssetUnit.findOneAndUpdate(
      { _id: u._id },
      {
        $set: {
          status: nextStatus,
          assignedToEmployeeId: null,
          assignedToEmployeeName: '',
          assignedDate: '',
          location: nextLocation,
          notes: toUpperClean(notes),
        },
      },
      { new: true, ...opts }
    ).lean();
    if (updated) releasedUnits.push(updated);
  }

  return releasedUnits;
}
