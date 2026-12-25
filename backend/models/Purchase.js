import mongoose from 'mongoose';

const PurchaseSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, trim: true },
    item: { type: String, required: true, trim: true },
    vendor: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    invoiceNotes: { type: String, default: '', trim: true },
  },
  {
    timestamps: true,
    collection: 'purchases',
  }
);

PurchaseSchema.pre('validate', function computeTotal(next) {
  const qty = Math.max(1, Number(this.quantity) || 1);
  const unit = Math.max(0, Number(this.unitCost) || 0);
  this.quantity = qty;
  this.unitCost = unit;
  this.total = qty * unit;
  next();
});

export const Purchase =
  mongoose.models.Purchase || mongoose.model('Purchase', PurchaseSchema);
