import mongoose from 'mongoose';

const AssetItemSchema = new mongoose.Schema(
  {
    model: { type: String, required: true, trim: true },
    qty: { type: Number, default: 1, min: 1 },
    inUse: { type: Boolean, default: true },
  },
  { _id: false }
);

const CodedAssetItemSchema = new mongoose.Schema(
  {
    model: { type: String, required: true, trim: true },
    qty: { type: Number, default: 1, min: 1 },
    code: { type: String, default: '', trim: true },
    inUse: { type: Boolean, default: true },
  },
  { _id: false }
);

const CustomAssetItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    qty: { type: Number, default: 1, min: 1 },
    code: { type: String, default: '', trim: true },
    inUse: { type: Boolean, default: true },
  },
  { _id: false }
);

const EmployeeAssetsSchema = new mongoose.Schema(
  {
    mobile: { type: AssetItemSchema, default: null },
    mobileCharger: { type: AssetItemSchema, default: null },
    laptop: { type: AssetItemSchema, default: null },
    laptopCharger: { type: AssetItemSchema, default: null },
    mouse: { type: AssetItemSchema, default: null },
    mousePad: { type: AssetItemSchema, default: null },
    earphone: { type: AssetItemSchema, default: null },
    keyboard: { type: AssetItemSchema, default: null },
    printer: { type: CodedAssetItemSchema, default: null },
    pentab: { type: CodedAssetItemSchema, default: null },
    additional: { type: [String], default: [] },
    custom: { type: [CustomAssetItemSchema], default: [] },
  },
  { _id: false }
);

const EmployeeSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    department: { type: String, default: '', trim: true },
    status: { type: String, default: 'Active', trim: true },
    assets: { type: EmployeeAssetsSchema, default: () => ({}) },
  },
  {
    timestamps: true,
    collection: 'employees',
  }
);

export const Employee =
  mongoose.models.Employee || mongoose.model('Employee', EmployeeSchema);
