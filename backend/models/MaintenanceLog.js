import mongoose from 'mongoose';

const MaintenanceLogSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, trim: true },
    employeeId: { type: String, default: '', trim: true, index: true },
    employeeName: { type: String, default: '', trim: true },
    assetId: { type: String, default: '', trim: true, index: true },
    assetName: { type: String, required: true, trim: true },
    source: { type: String, default: 'tracked-asset', trim: true },
    targetKind: { type: String, default: '', trim: true },
    targetCategoryKey: { type: String, default: '', trim: true },
    targetCustomId: { type: String, default: '', trim: true },
    issue: { type: String, required: true, trim: true },
    repairCost: { type: Number, default: 0, min: 0 },
    status: { type: String, default: 'Repair', trim: true },
    notes: { type: String, default: '', trim: true },
  },
  {
    timestamps: true,
    collection: 'maintenanceLogs',
  }
);

export const MaintenanceLog =
  mongoose.models.MaintenanceLog ||
  mongoose.model('MaintenanceLog', MaintenanceLogSchema);
