import mongoose from 'mongoose';

const HandoverSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true },
    employeeId: { type: String, default: '', trim: true },
    employeeName: { type: String, required: true, trim: true },
    assetId: { type: String, default: '', trim: true },
    assetName: { type: String, required: true, trim: true },
    qty: { type: Number, default: 1, min: 1 },
    conditionNotes: { type: String, default: '', trim: true },
  },
  {
    timestamps: true,
    collection: 'handovers',
  }
);

export const Handover =
  mongoose.models.Handover || mongoose.model('Handover', HandoverSchema);
