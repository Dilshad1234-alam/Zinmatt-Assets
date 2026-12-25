export function getTodayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const DEFAULT_DATE = getTodayISO();

export const ASSET_CATEGORIES = [
  'Laptop',
  'Charger',
  'Mobile',
  'Earphones',
  'Monitor',
  'Keyboard',
  'Mouse',
  'Accessory',
];

export const ASSET_STATUSES = ['Assigned', 'Available', 'Repair', 'Damaged'];

export const MAINTENANCE_STATUSES = [
  'In Progress',
  'Repair',
  'Completed',
  'Damaged',
];

export const DEPARTMENTS = [
  'Technology',
  'Marketing',
  'Sales',
  'Operations',
  'Finance',
  'Human Resources',
  'Design',
];

// Clean production defaults — real staff & inventory come from MongoDB Atlas / allotment & master sheets
export const INITIAL_EMPLOYEES = [];
export const INITIAL_ASSETS = [];
export const INITIAL_MAINTENANCE = [];
export const INITIAL_PURCHASES = [];
export const INITIAL_HANDOVERS = [];

export const SEED_STATE = {
  employees: INITIAL_EMPLOYEES,
  assets: INITIAL_ASSETS,
  maintenance: INITIAL_MAINTENANCE,
  purchases: INITIAL_PURCHASES,
  handovers: INITIAL_HANDOVERS,
};
