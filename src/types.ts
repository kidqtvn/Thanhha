export type RouteKey =
  | 'dashboard-v2'
  | 'pos'
  | 'inventory'
  | 'repairs'
  | 'pawn'
  | 'cashbook'
  | 'customers'
  | 'staff'
  | 'reports'
  | 'settings';

export type PeriodFilter = 'today' | 'yesterday' | '7d' | '30d';

export type ProductCategory = 'Điện thoại' | 'Laptop' | 'Đồng hồ' | 'Phụ kiện';
export type InventoryStatus = 'in_stock' | 'sold' | 'repairing' | 'pawned';
export type PaymentMethod = 'Tiền mặt' | 'Chuyển khoản' | 'Quẹt thẻ' | 'Trả góp';
export type InvoiceStatus = 'completed' | 'partial' | 'cancelled';
export type RepairStatus = 'received' | 'repairing' | 'waiting_pickup' | 'returned';
export type ContractType = 'pawn' | 'installment';
export type ContractStatus = 'active' | 'overdue' | 'settled';
export type CashbookTxType = 'thu' | 'chi';
export type FundAccount = 'cash' | 'bank' | 'ewallet';
export type CustomerTier = string;

export const DEFAULT_CUSTOMER_GROUPS: string[] = ['Khách lẻ', 'Thân thiết', 'Khách VIP'];

export function getCustomerGroupLabel(tier: string): string {
  switch (tier) {
    case 'standard':
      return 'Khách lẻ';
    case 'loyal':
      return 'Thân thiết';
    case 'vip':
      return 'Khách VIP';
    default:
      return tier || 'Khách lẻ';
  }
}

export type StaffRoleKey = 'owner' | 'manager' | 'cashier' | 'technician' | 'accountant';

export interface StaffMember {
  id: string;
  name: string;
  phone: string;
  email?: string;
  avatar?: string;
  role: string;
  roleKey?: StaffRoleKey;
  pin?: string;
  branch: string;
}

export interface StoreConfig {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  shiftCloseTime: string;
  branches: string[];
  staff: StaffMember[];
  customerGroups?: string[];
  openingFunds?: {
    cash: number;
    bank: number;
    ewallet: number;
  };
  seeded: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface InventoryItem {
  id: string;
  ownerId: string;
  sku: string;
  name: string;
  category: ProductCategory;
  brand: string;
  imei: string;
  condition: string;
  quantity: number;
  costPrice: number;
  sellPrice: number;
  branch: string;
  status: InventoryStatus;
  warrantyMonths: number;
  imageKey: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface InvoiceLineItem {
  itemId: string;
  name: string;
  imei: string;
  qty: number;
  unitPrice: number;
  costPrice: number;
}

export interface Invoice {
  id: string;
  ownerId: string;
  code: string;
  customerName: string;
  customerPhone: string;
  itemName: string;
  imei: string;
  branch: string;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  costAmount: number;
  paidAmount: number;
  debtAmount: number;
  status: InvoiceStatus;
  discountAmount?: number;
  tradeInCredit?: number;
  tradeInSummary?: string;
  staffName?: string;
  items?: InvoiceLineItem[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RepairTicket {
  id: string;
  ownerId: string;
  code: string;
  customerName: string;
  customerPhone: string;
  deviceName: string;
  imei: string;
  issueDesc: string;
  technician: string;
  partsCost: number;
  laborFee: number;
  totalCost: number;
  branch: string;
  status: RepairStatus;
  receivedAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FinanceContract {
  id: string;
  ownerId: string;
  code: string;
  contractType: ContractType;
  customerName: string;
  customerPhone: string;
  assetName: string;
  imei: string;
  principalAmount: number;
  paidAmount: number;
  interestRate: number;
  termMonths: number;
  branch: string;
  status: ContractStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CashbookEntry {
  id: string;
  ownerId: string;
  code: string;
  txType: CashbookTxType;
  category: string;
  fundAccount: FundAccount;
  amount: number;
  note: string;
  branch: string;
  refCode: string;
  staffName?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CustomerRecord {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  address: string;
  tier: CustomerTier;
  totalSpent: number;
  debtBalance: number;
  notes: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export const PRODUCT_IMAGES: Record<string, string> = {
  phone: '/src/assets/images/product_flagship_phone_1797578294550.jpg',
  laptop: '/src/assets/images/product_pro_laptop_1797578295749.jpg',
  watch: '/src/assets/images/product_smart_watch_1797578294986.jpg',
  avatar: '/src/assets/images/avatar_store_owner_1797578294727.jpg',
};

export function formatVND(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

export function formatCompactVND(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`;
  }
  return `${sign}${Math.round(abs)} ₫`;
}

export function formatTimeShort(ms: number): string {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatDateTimeVN(ms: number): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatDateShortVN(ms: number): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(ms));
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function isInPeriod(ms: number, period: PeriodFilter, nowMs: number = Date.now()): boolean {
  const d = new Date(ms);
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86_400_000;

  switch (period) {
    case 'today':
      return ms >= startOfToday;
    case 'yesterday':
      return ms >= startOfToday - dayMs && ms < startOfToday;
    case '7d':
      return ms >= startOfToday - 6 * dayMs;
    case '30d':
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    default:
      return true;
  }
}

export function inferStaffRoleKey(role: string, explicit?: StaffRoleKey): StaffRoleKey {
  if (explicit) return explicit;
  const r = role.toLowerCase();
  if (r.includes('chủ')) return 'owner';
  if (r.includes('quản lý')) return 'manager';
  if (r.includes('kỹ thuật')) return 'technician';
  if (r.includes('kế toán') || r.includes('thủ quỹ')) return 'accountant';
  return 'cashier';
}

export function computeContractMetrics(contract: FinanceContract, nowMs: number = Date.now()) {
  const dayMs = 86_400_000;
  const elapsedDays = Math.max(0, Math.floor((nowMs - contract.createdAtMs) / dayMs));
  const elapsedCycles = Math.max(1, Math.floor(elapsedDays / 30));
  const monthlyInterest = Math.round(contract.principalAmount * (contract.interestRate / 100));

  if (contract.status === 'settled') {
    return {
      elapsedDays,
      elapsedCycles,
      monthlyInterest,
      expectedDue: contract.paidAmount,
      overdueAmount: 0,
      isAutoOverdue: false,
      remainingPrincipal: 0,
    };
  }

  if (contract.contractType === 'pawn') {
    const totalAccruedInterest = monthlyInterest * elapsedCycles;
    const overdueAmount = Math.max(0, totalAccruedInterest - contract.paidAmount);
    const isAutoOverdue =
      contract.status === 'overdue' ||
      (elapsedDays >= 31 && overdueAmount > 0) ||
      elapsedDays > contract.termMonths * 30;
    return {
      elapsedDays,
      elapsedCycles,
      monthlyInterest,
      expectedDue: totalAccruedInterest,
      overdueAmount,
      isAutoOverdue,
      remainingPrincipal: Math.max(0, contract.principalAmount + overdueAmount),
    };
  }

  // Installment: principal + total interest spread over termMonths
  const totalInterest = monthlyInterest * contract.termMonths;
  const totalPayable = contract.principalAmount + totalInterest;
  const perCycleInstallment = Math.round(totalPayable / Math.max(1, contract.termMonths));
  const cyclesDue = Math.min(contract.termMonths, Math.floor(elapsedDays / 30));
  const expectedByNow = perCycleInstallment * cyclesDue;
  const overdueAmount = Math.max(0, expectedByNow - contract.paidAmount);
  const isAutoOverdue = contract.status === 'overdue' || (cyclesDue >= 1 && overdueAmount > 0);
  return {
    elapsedDays,
    elapsedCycles,
    monthlyInterest: perCycleInstallment,
    expectedDue: expectedByNow,
    overdueAmount,
    isAutoOverdue,
    remainingPrincipal: Math.max(0, totalPayable - contract.paidAmount),
  };
}

