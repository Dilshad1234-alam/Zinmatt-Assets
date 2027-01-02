import mongoose from 'mongoose';

export const UNIT_STATUSES = ['AVAILABLE', 'ASSIGNED', 'REPAIR', 'DAMAGED'];

const AssetUnitSchema = new mongoose.Schema(
  {
    unitId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      uppercase: true,
    },
    assetId: {
      type: String,
      required: true,
      index: true,
      trim: true,
      uppercase: true,
    },
    assetName: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    status: {
      type: String,
      enum: UNIT_STATUSES,
      default: 'AVAILABLE',
      index: true,
    },
    assignedToEmployeeId: {
      type: String,
      default: null,
      index: true,
      trim: true,
      uppercase: true,
    },
    assignedToEmployeeName: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
    },
    assignedDate: {
      type: String,
      default: '',
      trim: true,
    },
    location: {
      type: String,
      default: 'STOCK',
      trim: true,
      uppercase: true,
    },
    modelDetail: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
    },
  },
  {
    timestamps: true,
    collection: 'assetUnits',
  }
);

AssetUnitSchema.index({ assetId: 1, status: 1 });

export const AssetUnit =
  mongoose.models.AssetUnit || mongoose.model('AssetUnit', AssetUnitSchema);
