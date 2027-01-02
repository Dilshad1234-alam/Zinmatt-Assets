import mongoose from 'mongoose';

const MasterAssetSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      uppercase: true,
    },
    assetId: {
      type: String,
      index: true,
      trim: true,
      uppercase: true,
    },
    name: { type: String, required: true, trim: true },
    aOffice: { type: Number, default: 0, min: 0 },
    bOffice: { type: Number, default: 0, min: 0 },
    cOffice: { type: Number, default: 0, min: 0 },
    lansloom: { type: Number, default: 0, min: 0 },
    registeredOffice: { type: Number, default: 0, min: 0 },
    stock: { type: Number, default: 0, min: 0 },
    total: { type: Number, default: 0, min: 0 },
    unitAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: true,
    collection: 'masterAssets',
  }
);

MasterAssetSchema.pre('validate', function computeTotals(next) {
  const resolvedCode = String(this.assetId || this.id || '')
    .trim()
    .toUpperCase();
  if (resolvedCode) {
    this.id = resolvedCode;
    this.assetId = resolvedCode;
  }
  this.aOffice = Math.max(0, Number(this.aOffice) || 0);
  this.bOffice = Math.max(0, Number(this.bOffice) || 0);
  this.cOffice = Math.max(0, Number(this.cOffice) || 0);
  this.lansloom = Math.max(0, Number(this.lansloom) || 0);
  this.registeredOffice = Math.max(0, Number(this.registeredOffice) || 0);
  this.stock = Math.max(0, Number(this.stock) || 0);
  this.total =
    this.aOffice +
    this.bOffice +
    this.cOffice +
    this.lansloom +
    this.registeredOffice +
    this.stock;
  this.unitAmount = Math.max(0, Number(this.unitAmount) || 0);
  this.totalAmount = this.total * this.unitAmount;
  next();
});

MasterAssetSchema.pre('findOneAndUpdate', function syncTotalsOnUpdate(next) {
  const update = this.getUpdate() || {};
  const target = update.$set ? update.$set : update;
  if (target.assetId !== undefined || target.id !== undefined) {
    const resolvedCode = String(target.assetId || target.id || '')
      .trim()
      .toUpperCase();
    if (resolvedCode) {
      target.id = resolvedCode;
      target.assetId = resolvedCode;
    }
  }
  if (target.total !== undefined && target.unitAmount !== undefined) {
    const qty = Math.max(0, Number(target.total) || 0);
    const unit = Math.max(0, Number(target.unitAmount) || 0);
    target.unitAmount = unit;
    target.totalAmount = qty * unit;
  }
  next();
});

export const MasterAsset =
  mongoose.models.MasterAsset ||
  mongoose.model('MasterAsset', MasterAssetSchema);
