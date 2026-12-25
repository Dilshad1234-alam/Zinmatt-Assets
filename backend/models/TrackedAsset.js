import mongoose from 'mongoose';

const TrackedAssetSchema = new mongoose.Schema(
  {
    assetId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    name: { type: String, required: true, trim: true },
    subtitle: { type: String, default: '', trim: true },
    category: { type: String, required: true, trim: true },
    serialNumber: { type: String, default: '', trim: true },
    assignedTo: { type: String, default: null },
    purchaseCost: { type: Number, default: 0, min: 0 },
    status: { type: String, default: 'Available', trim: true },
    createdAtDate: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'trackedAssets',
  }
);

export const TrackedAsset =
  mongoose.models.TrackedAsset ||
  mongoose.model('TrackedAsset', TrackedAssetSchema);
