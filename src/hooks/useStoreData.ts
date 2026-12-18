import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { buildSeedDataset, type StoreDataset } from '../data/seedData';
import { sanitizeAvatarUrl } from '../lib/avatar';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';
import {
  type CashbookEntry,
  type CashbookTxType,
  type ContractType,
  type CustomerRecord,
  type CustomerTier,
  DEFAULT_CUSTOMER_GROUPS,
  type FinanceContract,
  type FundAccount,
  generateDocId,
  inferStaffRoleKey,
  type InventoryItem,
  type InventoryStatus,
  type Invoice,
  type InvoiceLineItem,
  type PaymentMethod,
  type ProductCategory,
  type RepairStatus,
  type RepairTicket,
  type StaffMember,
  type StoreConfig,
} from '../types';

const LOCAL_STORAGE_KEY = 'chviet_v2_store_dataset_v1';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function normalizeStaffList(rawStaff: unknown, fallbackStaff: StaffMember[]): StaffMember[] {
  if (!Array.isArray(rawStaff)) return fallbackStaff;
  return rawStaff.slice(0, 20).map((s, idx) => {
    const obj = (s ?? {}) as Partial<StaffMember>;
    const role =
      String(obj.role || 'Thu ngân & Bán hàng POS').trim().slice(0, 80) ||
      'Thu ngân & Bán hàng POS';
    const cleanEmail =
      typeof obj.email === 'string' ? obj.email.trim().toLowerCase().slice(0, 120) : '';
    const cleanAvatar = sanitizeAvatarUrl(obj.avatar);
    return {
      id: String(obj.id || `nv_${idx + 1}`).slice(0, 64),
      name: String(obj.name || 'Nhân viên').trim().slice(0, 100) || 'Nhân viên',
      phone: String(obj.phone || '0900000000').trim().slice(0, 24) || '0900000000',
      ...(cleanEmail ? { email: cleanEmail } : {}),
      ...(cleanAvatar ? { avatar: cleanAvatar } : {}),
      role,
      roleKey: inferStaffRoleKey(role, obj.roleKey),
      pin: typeof obj.pin === 'string' ? obj.pin.replace(/[^\d]/g, '').slice(0, 8) : '',
      branch: String(obj.branch || 'CN Quận 1').trim().slice(0, 80) || 'CN Quận 1',
    };
  });
}

function normalizeCustomerGroups(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_CUSTOMER_GROUPS];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 40);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= 15) break;
  }
  return result.length > 0 ? result : [...DEFAULT_CUSTOMER_GROUPS];
}

function normalizeOpeningFunds(raw: unknown): StoreConfig['openingFunds'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<NonNullable<StoreConfig['openingFunds']>>;
  const cash = typeof obj.cash === 'number' && !Number.isNaN(obj.cash) ? Math.max(0, Math.round(obj.cash)) : 0;
  const bank = typeof obj.bank === 'number' && !Number.isNaN(obj.bank) ? Math.max(0, Math.round(obj.bank)) : 0;
  const ewallet =
    typeof obj.ewallet === 'number' && !Number.isNaN(obj.ewallet) ? Math.max(0, Math.round(obj.ewallet)) : 0;
  return { cash, bank, ewallet };
}

const OWNER_LY_FLAG_KEY = 'chviet_added_owner_ly_v1';
const RESET_TX_ZERO_FLAG_KEY = 'chviet_reset_tx_zero_v1';

function ensureOwnerLyOnce(staff: StaffMember[], storePhone: string): StaffMember[] {
  const alreadyHas = staff.some((s) => s.name.trim().toLowerCase() === 'lý quốc thanh');
  if (alreadyHas) {
    try {
      localStorage.setItem(OWNER_LY_FLAG_KEY, '1');
    } catch {
      // ignore
    }
    return staff;
  }
  try {
    if (localStorage.getItem(OWNER_LY_FLAG_KEY) === '1') {
      return staff;
    }
    localStorage.setItem(OWNER_LY_FLAG_KEY, '1');
  } catch {
    // ignore
  }
  if (staff.length >= 20) return staff;
  return [
    {
      id: 'nv_owner_ly',
      name: 'Lý Quốc Thanh',
      phone: storePhone || '0908.668.899',
      role: 'Chủ cửa hàng (Toàn quyền)',
      roleKey: 'owner',
      pin: '',
      branch: 'Toàn hệ thống',
    },
    ...staff,
  ];
}

function loadLocalDataset(): StoreDataset {
  const fallback = buildSeedDataset('preview_owner');
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoreDataset;
      if (parsed && parsed.store && Array.isArray(parsed.inventory)) {
        const normalizedStaff = normalizeStaffList(parsed.store.staff, fallback.store.staff);
        const migratedStaff = ensureOwnerLyOnce(normalizedStaff, parsed.store.phone || '0908.668.899');
        let needsResetZero = false;
        try {
          if (localStorage.getItem(RESET_TX_ZERO_FLAG_KEY) !== '1') {
            needsResetZero = true;
            localStorage.setItem(RESET_TX_ZERO_FLAG_KEY, '1');
          }
        } catch {
          needsResetZero = false;
        }
        const nextDataset: StoreDataset = {
          ...parsed,
          store: {
            ...parsed.store,
            staff: migratedStaff,
            customerGroups: normalizeCustomerGroups(parsed.store.customerGroups),
            openingFunds: normalizeOpeningFunds(parsed.store.openingFunds),
          },
          inventory: parsed.inventory.map((item) => ({
            ...item,
            quantity:
              typeof item.quantity === 'number' && !Number.isNaN(item.quantity)
                ? Math.max(0, item.quantity)
                : item.status === 'in_stock'
                  ? 1
                  : 0,
          })),
          invoices: needsResetZero ? [] : Array.isArray(parsed.invoices) ? parsed.invoices : [],
          repairs: needsResetZero ? [] : Array.isArray(parsed.repairs) ? parsed.repairs : [],
          contracts: needsResetZero ? [] : Array.isArray(parsed.contracts) ? parsed.contracts : [],
          cashbook: needsResetZero
            ? (Array.isArray(parsed.cashbook)
                ? parsed.cashbook.filter(
                    (tx) => tx.category === 'Điều chỉnh số dư quỹ' || tx.category === 'Kiểm quỹ chốt ca',
                  )
                : [])
            : Array.isArray(parsed.cashbook)
              ? parsed.cashbook
              : [],
          customers: Array.isArray(parsed.customers)
            ? parsed.customers.map((c) => ({
                ...c,
                address: typeof c.address === 'string' ? c.address : '',
              }))
            : fallback.customers,
        };
        if (migratedStaff.length !== normalizedStaff.length || needsResetZero) {
          saveLocalDataset(nextDataset);
        }
        return nextDataset;
      }
    }
  } catch {
    // Ignore parse error and rebuild seed
  }
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fallback));
    localStorage.setItem(OWNER_LY_FLAG_KEY, '1');
    localStorage.setItem(RESET_TX_ZERO_FLAG_KEY, '1');
  } catch {
    // Ignore storage quota error
  }
  return fallback;
}

function saveLocalDataset(next: StoreDataset) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota error
  }
}

export interface TradeInInput {
  name: string;
  imei: string;
  condition: string;
  category: ProductCategory;
  brand: string;
  creditAmount: number;
  resellPrice: number;
}

export interface CreateSaleInput {
  items: { itemId: string; qty: number }[];
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  discountAmount?: number;
  tradeIn?: TradeInInput;
  branch: string;
  warrantyMonths: number;
  staffName?: string;
}

export interface CreateInventoryInput {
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
  warrantyMonths: number;
  imageKey: string;
}

export interface UpdateInventoryInput {
  quantity: number;
  costPrice: number;
  sellPrice: number;
  condition: string;
  branch: string;
  warrantyMonths: number;
}

export interface CreateRepairInput {
  customerName: string;
  customerPhone: string;
  deviceName: string;
  imei: string;
  issueDesc: string;
  technician: string;
  partsCost: number;
  laborFee: number;
  branch: string;
  receivedAtMs?: number;
}

export interface CreateContractInput {
  contractType: ContractType;
  customerName: string;
  customerPhone: string;
  assetName: string;
  imei: string;
  principalAmount: number;
  interestRate: number;
  termMonths: number;
  branch: string;
}

export interface CreateCashbookInput {
  txType: CashbookTxType;
  category: string;
  fundAccount: FundAccount;
  amount: number;
  note: string;
  branch: string;
  refCode?: string;
  staffName?: string;
}

export interface CreateCustomerInput {
  name: string;
  phone: string;
  address: string;
  tier: CustomerTier;
  notes: string;
}

export interface UpdateCustomerInput {
  name: string;
  phone: string;
  address: string;
  tier: CustomerTier;
  totalSpent?: number;
  debtBalance: number;
  notes: string;
}

export function useStoreData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [firestoreOnline, setFirestoreOnline] = useState(true);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  const [localData, setLocalData] = useState<StoreDataset>(() => loadLocalDataset());

  const [cloudStore, setCloudStore] = useState<StoreConfig | null>(null);
  const [cloudInventory, setCloudInventory] = useState<InventoryItem[]>([]);
  const [cloudInvoices, setCloudInvoices] = useState<Invoice[]>([]);
  const [cloudRepairs, setCloudRepairs] = useState<RepairTicket[]>([]);
  const [cloudContracts, setCloudContracts] = useState<FinanceContract[]>([]);
  const [cloudCashbook, setCloudCashbook] = useState<CashbookEntry[]>([]);
  const [cloudCustomers, setCloudCustomers] = useState<CustomerRecord[]>([]);

  if (asyncError) {
    throw asyncError;
  }

  useEffect(() => {
    testConnection().then(setFirestoreOnline);
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isCloudMode = Boolean(authReady && user && user.emailVerified);
  const uid = user?.uid ?? 'preview_owner';

  const defaultStaffList: StaffMember[] = [
    { id: 'nv_owner_ly', name: 'Lý Quốc Thanh', phone: '0908.668.899', role: 'Chủ cửa hàng (Toàn quyền)', roleKey: 'owner', pin: '', branch: 'Toàn hệ thống' },
    { id: 'nv_01', name: 'Nguyễn Quốc Thành', phone: '0908.668.899', role: 'Chủ cửa hàng (Toàn quyền)', roleKey: 'owner', pin: '', branch: 'Toàn hệ thống' },
    { id: 'nv_02', name: 'Trần Bảo Ngọc', phone: '0912.556.789', role: 'Thu ngân & Bán hàng POS', roleKey: 'cashier', pin: '', branch: 'CN Quận 1' },
    { id: 'nv_03', name: 'Lê Tuấn Anh', phone: '0938.221.334', role: 'Kỹ thuật viên trưởng', roleKey: 'technician', pin: '', branch: 'CN Quận 1' },
    { id: 'nv_04', name: 'Phạm Minh Quân', phone: '0977.445.667', role: 'Kỹ thuật viên & Kho IMEI', roleKey: 'technician', pin: '', branch: 'CN Cầu Giấy' },
  ];

  useEffect(() => {
    if (!isCloudMode || !user) {
      setCloudLoading(false);
      return;
    }

    const ownerUid = user.uid;
    setCloudLoading(true);
    let settledCount = 0;
    const markSettled = () => {
      settledCount += 1;
      if (settledCount >= 7) {
        setCloudLoading(false);
      }
    };

    const unsubStore = onSnapshot(
      query(collection(db, 'stores'), where('ownerId', '==', ownerUid), limit(5)),
      (snap) => {
        if (!snap.empty) {
          const d = snap.docs[0];
          const raw = d.data();
          const normalized = normalizeStaffList(raw.staff, defaultStaffList);
          const alreadyHasLy = normalized.some(
            (s) => s.name.trim().toLowerCase() === 'lý quốc thanh',
          );
          let cloudFlagDone = false;
          try {
            cloudFlagDone = localStorage.getItem('chviet_cloud_owner_ly_v1') === '1';
          } catch {
            cloudFlagDone = false;
          }
          let finalStaff = normalized;
          if (!alreadyHasLy && !cloudFlagDone && normalized.length < 20) {
            try {
              localStorage.setItem('chviet_cloud_owner_ly_v1', '1');
            } catch {
              // ignore
            }
            const withLy: StaffMember[] = [
              {
                id: 'nv_owner_ly',
                name: 'Lý Quốc Thanh',
                phone: String(raw.phone || '0908.668.899').slice(0, 24),
                role: 'Chủ cửa hàng (Toàn quyền)',
                roleKey: 'owner',
                pin: '',
                branch: 'Toàn hệ thống',
              },
              ...normalized,
            ];
            finalStaff = withLy;
            updateDoc(doc(db, 'stores', d.id), {
              staff: withLy,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          const nextCloudStore: StoreConfig = {
            id: d.id,
            ownerId: String(raw.ownerId || ownerUid),
            name: String(raw.name || 'Thanh Hà Mobile & Tech Center'),
            phone: String(raw.phone || '0908.668.899'),
            shiftCloseTime: String(raw.shiftCloseTime || '22:00'),
            branches: Array.isArray(raw.branches) ? raw.branches.map(String) : ['CN Quận 1'],
            staff: finalStaff,
            customerGroups: normalizeCustomerGroups(raw.customerGroups),
            openingFunds: normalizeOpeningFunds(raw.openingFunds),
            seeded: Boolean(raw.seeded),
            createdAtMs: toMillis(raw.createdAt),
            updatedAtMs: toMillis(raw.updatedAt),
          };
          setCloudStore(nextCloudStore);
          setLocalData((prev) => {
            const nextLocal: StoreDataset = {
              ...prev,
              store: {
                ...prev.store,
                name: nextCloudStore.name,
                phone: nextCloudStore.phone,
                shiftCloseTime: nextCloudStore.shiftCloseTime,
                branches: nextCloudStore.branches,
                staff: nextCloudStore.staff,
                customerGroups: nextCloudStore.customerGroups,
                openingFunds: nextCloudStore.openingFunds,
                updatedAtMs: nextCloudStore.updatedAtMs,
              },
            };
            saveLocalDataset(nextLocal);
            return nextLocal;
          });
        } else {
          setCloudStore(null);
        }
        markSettled();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'stores');
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      },
    );

    const unsubInv = onSnapshot(
      query(collection(db, 'inventory'), where('ownerId', '==', ownerUid), limit(100)),
      (snap) => {
        setCloudInventory(
          snap.docs.map((d) => {
            const r = d.data();
            const status = r.status as InventoryStatus;
            const quantity =
              typeof r.quantity === 'number' && !Number.isNaN(r.quantity)
                ? Math.max(0, r.quantity)
                : status === 'in_stock'
                  ? 1
                  : 0;
            return {
              id: d.id,
              ownerId: String(r.ownerId),
              sku: String(r.sku),
              name: String(r.name),
              category: r.category as ProductCategory,
              brand: String(r.brand),
              imei: String(r.imei),
              condition: String(r.condition),
              quantity,
              costPrice: Number(r.costPrice),
              sellPrice: Number(r.sellPrice),
              branch: String(r.branch),
              status,
              warrantyMonths: Number(r.warrantyMonths),
              imageKey: String(r.imageKey || 'phone'),
              createdAtMs: toMillis(r.createdAt),
              updatedAtMs: toMillis(r.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'inventory');
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      },
    );

    const unsubInvoices = onSnapshot(
      query(collection(db, 'invoices'), where('ownerId', '==', ownerUid), limit(100)),
      (snap) => {
        setCloudInvoices(
          snap.docs.map((d) => {
            const r = d.data();
            return {
              id: d.id,
              ownerId: String(r.ownerId),
              code: String(r.code),
              customerName: String(r.customerName),
              customerPhone: String(r.customerPhone),
              itemName: String(r.itemName),
              imei: String(r.imei),
              branch: String(r.branch),
              paymentMethod: r.paymentMethod as PaymentMethod,
              totalAmount: Number(r.totalAmount),
              costAmount: Number(r.costAmount),
              paidAmount: Number(r.paidAmount),
              debtAmount: Number(r.debtAmount),
              status: r.status as Invoice['status'],
              discountAmount: typeof r.discountAmount === 'number' ? r.discountAmount : 0,
              tradeInCredit: typeof r.tradeInCredit === 'number' ? r.tradeInCredit : 0,
              tradeInSummary: typeof r.tradeInSummary === 'string' ? r.tradeInSummary : '',
              staffName: typeof r.staffName === 'string' ? r.staffName : '',
              items: Array.isArray(r.items)
                ? (r.items as InvoiceLineItem[])
                : undefined,
              createdAtMs: toMillis(r.createdAt),
              updatedAtMs: toMillis(r.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'invoices');
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      },
    );

    const unsubRepairs = onSnapshot(
      query(collection(db, 'repairs'), where('ownerId', '==', ownerUid), limit(100)),
      (snap) => {
        setCloudRepairs(
          snap.docs.map((d) => {
            const r = d.data();
            return {
              id: d.id,
              ownerId: String(r.ownerId),
              code: String(r.code),
              customerName: String(r.customerName),
              customerPhone: String(r.customerPhone),
              deviceName: String(r.deviceName),
              imei: String(r.imei),
              issueDesc: String(r.issueDesc),
              technician: String(r.technician),
              partsCost: Number(r.partsCost),
              laborFee: Number(r.laborFee),
              totalCost: Number(r.totalCost),
              branch: String(r.branch),
              status: r.status as RepairStatus,
              receivedAtMs: typeof r.receivedAtMs === 'number' ? r.receivedAtMs : undefined,
              createdAtMs: toMillis(r.createdAt),
              updatedAtMs: toMillis(r.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'repairs');
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      },
    );

    const unsubContracts = onSnapshot(
      query(collection(db, 'contracts'), where('ownerId', '==', ownerUid), limit(100)),
      (snap) => {
        setCloudContracts(
          snap.docs.map((d) => {
            const r = d.data();
            return {
              id: d.id,
              ownerId: String(r.ownerId),
              code: String(r.code),
              contractType: r.contractType as ContractType,
              customerName: String(r.customerName),
              customerPhone: String(r.customerPhone),
              assetName: String(r.assetName),
              imei: String(r.imei),
              principalAmount: Number(r.principalAmount),
              paidAmount: Number(r.paidAmount),
              interestRate: Number(r.interestRate),
              termMonths: Number(r.termMonths),
              branch: String(r.branch),
              status: r.status as FinanceContract['status'],
              createdAtMs: toMillis(r.createdAt),
              updatedAtMs: toMillis(r.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'contracts');
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      },
    );

    const unsubCashbook = onSnapshot(
      query(collection(db, 'cashbook'), where('ownerId', '==', ownerUid), limit(100)),
      (snap) => {
        setCloudCashbook(
          snap.docs.map((d) => {
            const r = d.data();
            return {
              id: d.id,
              ownerId: String(r.ownerId),
              code: String(r.code),
              txType: r.txType as CashbookTxType,
              category: String(r.category),
              fundAccount: r.fundAccount as FundAccount,
              amount: Number(r.amount),
              note: String(r.note),
              branch: String(r.branch),
              refCode: String(r.refCode),
              staffName: typeof r.staffName === 'string' ? r.staffName : '',
              createdAtMs: toMillis(r.createdAt),
              updatedAtMs: toMillis(r.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'cashbook');
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      },
    );

    const unsubCustomers = onSnapshot(
      query(collection(db, 'customers'), where('ownerId', '==', ownerUid), limit(100)),
      (snap) => {
        setCloudCustomers(
          snap.docs.map((d) => {
            const r = d.data();
            return {
              id: d.id,
              ownerId: String(r.ownerId),
              name: String(r.name),
              phone: String(r.phone),
              address: String(r.address || ''),
              tier: r.tier as CustomerTier,
              totalSpent: Number(r.totalSpent),
              debtBalance: Number(r.debtBalance),
              notes: String(r.notes || ''),
              createdAtMs: toMillis(r.createdAt),
              updatedAtMs: toMillis(r.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'customers');
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      },
    );

    return () => {
      unsubStore();
      unsubInv();
      unsubInvoices();
      unsubRepairs();
      unsubContracts();
      unsubCashbook();
      unsubCustomers();
    };
  }, [isCloudMode, user]);

  const updateLocal = useCallback((updater: (prev: StoreDataset) => StoreDataset) => {
    setLocalData((prev) => {
      const next = updater(prev);
      saveLocalDataset(next);
      return next;
    });
  }, []);

  const defaultStore: StoreConfig = {
    id: uid,
    ownerId: uid,
    name: 'Thanh Hà Mobile & Tech Center',
    phone: '0908.668.899',
    shiftCloseTime: '22:00',
    branches: ['CN Quận 1', 'CN Cầu Giấy', 'Kho Tổng'],
    staff: defaultStaffList,
    customerGroups: [...DEFAULT_CUSTOMER_GROUPS],
    seeded: false,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  const store = isCloudMode ? cloudStore ?? defaultStore : localData.store;
  const inventory = isCloudMode ? cloudInventory : localData.inventory;
  const invoices = isCloudMode ? cloudInvoices : localData.invoices;
  const repairs = isCloudMode ? cloudRepairs : localData.repairs;
  const contracts = isCloudMode ? cloudContracts : localData.contracts;
  const cashbook = isCloudMode ? cloudCashbook : localData.cashbook;
  const customers = isCloudMode ? cloudCustomers : localData.customers;

  const cloudResetRunningRef = useRef(false);

  useEffect(() => {
    if (!isCloudMode || !user || cloudLoading || cloudResetRunningRef.current) return;
    const cloudResetKey = `chviet_cloud_reset_tx_zero_v1_${user.uid}`;
    try {
      if (localStorage.getItem(cloudResetKey) === '1') return;
    } catch {
      return;
    }

    const targets: { col: 'invoices' | 'repairs' | 'contracts' | 'cashbook'; id: string }[] = [
      ...cloudInvoices.map((inv) => ({ col: 'invoices' as const, id: inv.id })),
      ...cloudRepairs.map((rep) => ({ col: 'repairs' as const, id: rep.id })),
      ...cloudContracts.map((ct) => ({ col: 'contracts' as const, id: ct.id })),
      ...cloudCashbook
        .filter((tx) => tx.category !== 'Điều chỉnh số dư quỹ' && tx.category !== 'Kiểm quỹ chốt ca')
        .map((tx) => ({ col: 'cashbook' as const, id: tx.id })),
    ];

    if (targets.length === 0) {
      try {
        localStorage.setItem(cloudResetKey, '1');
      } catch {
        // ignore
      }
      return;
    }

    cloudResetRunningRef.current = true;
    const batch = writeBatch(db);
    targets.slice(0, 450).forEach((t) => {
      batch.delete(doc(db, t.col, t.id));
    });
    batch
      .commit()
      .then(() => {
        try {
          localStorage.setItem(cloudResetKey, '1');
        } catch {
          // ignore
        }
      })
      .catch(() => {})
      .finally(() => {
        cloudResetRunningRef.current = false;
      });
  }, [isCloudMode, user, cloudLoading, cloudInvoices, cloudRepairs, cloudContracts, cloudCashbook]);

  const seedCloudDemoData = useCallback(async () => {
    if (!isCloudMode || !user) return;
    const ownerUid = user.uid;
    const dataset = buildSeedDataset(ownerUid);
    const batch = writeBatch(db);

    batch.set(doc(db, 'stores', ownerUid), {
      ownerId: ownerUid,
      name: dataset.store.name.slice(0, 120),
      phone: dataset.store.phone.slice(0, 24),
      shiftCloseTime: dataset.store.shiftCloseTime.slice(0, 10),
      branches: dataset.store.branches.slice(0, 10),
      staff: dataset.store.staff.slice(0, 20),
      customerGroups: normalizeCustomerGroups(dataset.store.customerGroups),
      seeded: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    dataset.inventory.slice(0, 8).forEach((item) => {
      batch.set(doc(db, 'inventory', `${ownerUid}_${item.id}`), {
        ownerId: ownerUid,
        sku: item.sku,
        name: item.name,
        category: item.category,
        brand: item.brand,
        imei: item.imei,
        condition: item.condition,
        quantity: item.quantity,
        costPrice: item.costPrice,
        sellPrice: item.sellPrice,
        branch: item.branch,
        status: item.status,
        warrantyMonths: item.warrantyMonths,
        imageKey: item.imageKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    dataset.invoices.slice(0, 6).forEach((inv) => {
      batch.set(doc(db, 'invoices', `${ownerUid}_${inv.id}`), {
        ownerId: ownerUid,
        code: inv.code,
        customerName: inv.customerName,
        customerPhone: inv.customerPhone,
        itemName: inv.itemName,
        imei: inv.imei,
        branch: inv.branch,
        paymentMethod: inv.paymentMethod,
        totalAmount: inv.totalAmount,
        costAmount: inv.costAmount,
        paidAmount: inv.paidAmount,
        debtAmount: inv.debtAmount,
        status: inv.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    dataset.repairs.slice(0, 4).forEach((rep) => {
      batch.set(doc(db, 'repairs', `${ownerUid}_${rep.id}`), {
        ownerId: ownerUid,
        code: rep.code,
        customerName: rep.customerName,
        customerPhone: rep.customerPhone,
        deviceName: rep.deviceName,
        imei: rep.imei,
        issueDesc: rep.issueDesc,
        technician: rep.technician,
        partsCost: rep.partsCost,
        laborFee: rep.laborFee,
        totalCost: rep.totalCost,
        branch: rep.branch,
        status: rep.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    dataset.contracts.slice(0, 4).forEach((ct) => {
      batch.set(doc(db, 'contracts', `${ownerUid}_${ct.id}`), {
        ownerId: ownerUid,
        code: ct.code,
        contractType: ct.contractType,
        customerName: ct.customerName,
        customerPhone: ct.customerPhone,
        assetName: ct.assetName,
        imei: ct.imei,
        principalAmount: ct.principalAmount,
        paidAmount: ct.paidAmount,
        interestRate: ct.interestRate,
        termMonths: ct.termMonths,
        branch: ct.branch,
        status: ct.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    dataset.cashbook.slice(0, 8).forEach((tx) => {
      batch.set(doc(db, 'cashbook', `${ownerUid}_${tx.id}`), {
        ownerId: ownerUid,
        code: tx.code,
        txType: tx.txType,
        category: tx.category,
        fundAccount: tx.fundAccount,
        amount: tx.amount,
        note: tx.note,
        branch: tx.branch,
        refCode: tx.refCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    dataset.customers.slice(0, 5).forEach((cust) => {
      batch.set(doc(db, 'customers', `${ownerUid}_${cust.id}`), {
        ownerId: ownerUid,
        name: cust.name,
        phone: cust.phone,
        address: cust.address,
        tier: cust.tier,
        totalSpent: cust.totalSpent,
        debtBalance: cust.debtBalance,
        notes: cust.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch_seed');
    }
  }, [isCloudMode, user]);

  const createSale = useCallback(
    async (input: CreateSaleInput): Promise<Invoice> => {
      const requested = input.items.slice(0, 20);
      if (requested.length === 0) {
        throw new Error('Giỏ hàng chưa có sản phẩm nào.');
      }

      const lineItems: InvoiceLineItem[] = [];
      const inventoryUpdates: { item: InventoryItem; nextQty: number; nextStatus: InventoryStatus }[] = [];

      for (const req of requested) {
        const found = inventory.find((i) => i.id === req.itemId);
        if (!found) {
          throw new Error('Không tìm thấy sản phẩm trong kho.');
        }
        const qty = Math.max(1, Math.min(found.quantity, Math.round(req.qty)));
        lineItems.push({
          itemId: found.id,
          name: found.name.slice(0, 140),
          imei: found.imei.slice(0, 40),
          qty,
          unitPrice: found.sellPrice,
          costPrice: found.costPrice,
        });
        const nextQty = Math.max(0, (found.quantity ?? 1) - qty);
        const nextStatus: InventoryStatus = nextQty <= 0 ? 'sold' : 'in_stock';
        inventoryUpdates.push({ item: found, nextQty, nextStatus });
      }

      const now = Date.now();
      const invCode = `HD-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(invoices.length + 1).padStart(2, '0')}`;
      const txCode = `PT-${String(cashbook.length + 1).padStart(4, '0')}`;

      const grossTotal = lineItems.reduce((sum, l) => sum + l.unitPrice * l.qty, 0);
      const totalCost = lineItems.reduce((sum, l) => sum + l.costPrice * l.qty, 0);
      const discountAmount = Math.max(0, Math.min(grossTotal, Math.round(input.discountAmount ?? 0)));
      const hasTradeIn = Boolean(
        input.tradeIn && input.tradeIn.name.trim().length >= 2 && input.tradeIn.creditAmount > 0,
      );
      const tradeInCredit = hasTradeIn
        ? Math.max(0, Math.min(grossTotal - discountAmount, Math.round(input.tradeIn!.creditAmount)))
        : 0;
      const tradeInSummary = hasTradeIn
        ? `${input.tradeIn!.name.trim()} (${input.tradeIn!.imei.trim() || 'Trade-in'})`.slice(0, 160)
        : '';

      const totalAmount = Math.max(0, grossTotal - discountAmount - tradeInCredit);
      const paidAmount = Math.min(totalAmount, Math.max(0, Math.round(input.paidAmount)));
      const debtAmount = Math.max(0, totalAmount - paidAmount);
      const status: Invoice['status'] = debtAmount > 0 ? 'partial' : 'completed';

      const primaryItem = lineItems[0];
      const itemSummaryName =
        lineItems.length === 1
          ? primaryItem.qty > 1
            ? `${primaryItem.name} (x${primaryItem.qty})`
            : primaryItem.name
          : `${primaryItem.name} (+${lineItems.length - 1} SP khác)`;
      const staffName = (input.staffName || '').trim().slice(0, 100);

      const invId = generateDocId('hd');
      const txId = generateDocId('pt');
      const custId = generateDocId('kh');
      const tradeInInvId = generateDocId('inv');
      const fundAccount: FundAccount =
        input.paymentMethod === 'Tiền mặt'
          ? 'cash'
          : input.paymentMethod === 'Chuyển khoản' || input.paymentMethod === 'Quẹt thẻ'
            ? 'bank'
            : 'ewallet';

      const newInvoice: Invoice = {
        id: invId,
        ownerId: uid,
        code: invCode,
        customerName: input.customerName.trim().slice(0, 100),
        customerPhone: input.customerPhone.trim().slice(0, 24),
        itemName: itemSummaryName.slice(0, 160),
        imei: primaryItem.imei.slice(0, 40),
        branch: input.branch,
        paymentMethod: input.paymentMethod,
        totalAmount,
        costAmount: totalCost,
        paidAmount,
        debtAmount,
        status,
        discountAmount,
        tradeInCredit,
        tradeInSummary,
        staffName,
        items: lineItems,
        createdAtMs: now,
        updatedAtMs: now,
      };

      const tradeInInventoryItem: InventoryItem | null =
        hasTradeIn && input.tradeIn
          ? {
              id: tradeInInvId,
              ownerId: uid,
              sku: `THU-${Date.now().toString().slice(-4)}`,
              name: input.tradeIn.name.trim().slice(0, 140),
              category: input.tradeIn.category,
              brand: input.tradeIn.brand.trim().slice(0, 60) || 'Apple',
              imei: (input.tradeIn.imei.trim() || `TI-${Date.now().toString().slice(-6)}`).slice(0, 40),
              condition: (input.tradeIn.condition.trim() || 'Thu cũ đổi mới').slice(0, 60),
              quantity: 1,
              costPrice: tradeInCredit,
              sellPrice: Math.max(tradeInCredit, Math.round(input.tradeIn.resellPrice || tradeInCredit * 1.15)),
              branch: input.branch,
              status: 'in_stock',
              warrantyMonths: 6,
              imageKey:
                input.tradeIn.category === 'Laptop'
                  ? 'laptop'
                  : input.tradeIn.category === 'Đồng hồ'
                    ? 'watch'
                    : 'phone',
              createdAtMs: now,
              updatedAtMs: now,
            }
          : null;

      if (isCloudMode && user) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'invoices', invId), {
          ownerId: user.uid,
          code: newInvoice.code,
          customerName: newInvoice.customerName,
          customerPhone: newInvoice.customerPhone,
          itemName: newInvoice.itemName,
          imei: newInvoice.imei,
          branch: newInvoice.branch,
          paymentMethod: newInvoice.paymentMethod,
          totalAmount: newInvoice.totalAmount,
          costAmount: newInvoice.costAmount,
          paidAmount: newInvoice.paidAmount,
          debtAmount: newInvoice.debtAmount,
          status: newInvoice.status,
          discountAmount,
          tradeInCredit,
          tradeInSummary,
          staffName,
          items: lineItems,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const upd of inventoryUpdates) {
          batch.update(doc(db, 'inventory', upd.item.id), {
            quantity: upd.nextQty,
            status: upd.nextStatus,
            updatedAt: serverTimestamp(),
          });
        }

        if (tradeInInventoryItem) {
          batch.set(doc(db, 'inventory', tradeInInvId), {
            ownerId: user.uid,
            sku: tradeInInventoryItem.sku,
            name: tradeInInventoryItem.name,
            category: tradeInInventoryItem.category,
            brand: tradeInInventoryItem.brand,
            imei: tradeInInventoryItem.imei,
            condition: tradeInInventoryItem.condition,
            quantity: 1,
            costPrice: tradeInInventoryItem.costPrice,
            sellPrice: tradeInInventoryItem.sellPrice,
            branch: tradeInInventoryItem.branch,
            status: 'in_stock',
            warrantyMonths: tradeInInventoryItem.warrantyMonths,
            imageKey: tradeInInventoryItem.imageKey,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (paidAmount > 0) {
          batch.set(doc(db, 'cashbook', txId), {
            ownerId: user.uid,
            code: txCode,
            txType: 'thu',
            category: input.paymentMethod === 'Trả góp' ? 'Trả góp' : 'Bán hàng',
            fundAccount,
            amount: paidAmount,
            note: `Thu tiền ${newInvoice.itemName} (${newInvoice.customerName})`.slice(0, 240),
            branch: input.branch,
            refCode: invCode,
            staffName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (input.paymentMethod === 'Trả góp' && debtAmount > 0) {
          const ctId = generateDocId('tg');
          batch.set(doc(db, 'contracts', ctId), {
            ownerId: user.uid,
            code: `TG-${String(contracts.length + 1).padStart(4, '0')}`,
            contractType: 'installment',
            customerName: newInvoice.customerName,
            customerPhone: newInvoice.customerPhone,
            assetName: newInvoice.itemName.slice(0, 140),
            imei: newInvoice.imei,
            principalAmount: debtAmount,
            paidAmount: 0,
            interestRate: 1.8,
            termMonths: 6,
            branch: input.branch,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const existingCust = customers.find((c) => c.phone === newInvoice.customerPhone);
        if (!existingCust) {
          batch.set(doc(db, 'customers', custId), {
            ownerId: user.uid,
            name: newInvoice.customerName,
            phone: newInvoice.customerPhone,
            address: '',
            tier: totalAmount >= 30_000_000 ? 'vip' : 'standard',
            totalSpent: paidAmount,
            debtBalance: debtAmount,
            notes: `Mua ${newInvoice.itemName} (BH ${input.warrantyMonths}T)`.slice(0, 240),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(doc(db, 'customers', existingCust.id), {
            totalSpent: existingCust.totalSpent + paidAmount,
            debtBalance: existingCust.debtBalance + debtAmount,
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'create_sale_batch');
        }
      } else {
        updateLocal((prev) => {
          const nextCashbook =
            paidAmount > 0
              ? [
                  {
                    id: txId,
                    ownerId: uid,
                    code: txCode,
                    txType: 'thu' as const,
                    category: input.paymentMethod === 'Trả góp' ? 'Trả góp' : 'Bán hàng',
                    fundAccount,
                    amount: paidAmount,
                    note: `Thu tiền ${newInvoice.itemName} (${newInvoice.customerName})`,
                    branch: input.branch,
                    refCode: invCode,
                    staffName,
                    createdAtMs: now,
                    updatedAtMs: now,
                  },
                  ...prev.cashbook,
                ]
              : prev.cashbook;

          const nextContracts =
            input.paymentMethod === 'Trả góp' && debtAmount > 0
              ? [
                  {
                    id: generateDocId('tg'),
                    ownerId: uid,
                    code: `TG-${String(prev.contracts.length + 1).padStart(4, '0')}`,
                    contractType: 'installment' as const,
                    customerName: newInvoice.customerName,
                    customerPhone: newInvoice.customerPhone,
                    assetName: newInvoice.itemName.slice(0, 140),
                    imei: newInvoice.imei,
                    principalAmount: debtAmount,
                    paidAmount: 0,
                    interestRate: 1.8,
                    termMonths: 6,
                    branch: input.branch,
                    status: 'active' as const,
                    createdAtMs: now,
                    updatedAtMs: now,
                  },
                  ...prev.contracts,
                ]
              : prev.contracts;

          const existingCust = prev.customers.find((c) => c.phone === newInvoice.customerPhone);
          const nextCustomers = existingCust
            ? prev.customers.map((c) =>
                c.id === existingCust.id
                  ? {
                      ...c,
                      totalSpent: c.totalSpent + paidAmount,
                      debtBalance: c.debtBalance + debtAmount,
                      updatedAtMs: now,
                    }
                  : c,
              )
            : [
                {
                  id: custId,
                  ownerId: uid,
                  name: newInvoice.customerName,
                  phone: newInvoice.customerPhone,
                  address: '',
                  tier: (totalAmount >= 30_000_000 ? 'vip' : 'standard') as CustomerTier,
                  totalSpent: paidAmount,
                  debtBalance: debtAmount,
                  notes: `Mua ${newInvoice.itemName} (BH ${input.warrantyMonths}T)`,
                  createdAtMs: now,
                  updatedAtMs: now,
                },
                ...prev.customers,
              ];

          const updMap = new Map(inventoryUpdates.map((u) => [u.item.id, u]));
          const updatedInv = prev.inventory.map((it) => {
            const u = updMap.get(it.id);
            return u ? { ...it, quantity: u.nextQty, status: u.nextStatus, updatedAtMs: now } : it;
          });

          return {
            ...prev,
            inventory: tradeInInventoryItem ? [tradeInInventoryItem, ...updatedInv] : updatedInv,
            invoices: [newInvoice, ...prev.invoices],
            cashbook: nextCashbook,
            contracts: nextContracts,
            customers: nextCustomers,
          };
        });
      }

      return newInvoice;
    },
    [cashbook.length, contracts.length, customers, inventory, invoices.length, isCloudMode, uid, updateLocal, user],
  );

  const cancelAndRefundInvoice = useCallback(
    async (invoice: Invoice, staffName?: string) => {
      if (invoice.status === 'cancelled') return;
      const now = Date.now();
      const refundStaff = (staffName || '').trim().slice(0, 100);

      const lineRestores: { item: InventoryItem; restoreQty: number }[] = [];
      if (Array.isArray(invoice.items) && invoice.items.length > 0) {
        for (const li of invoice.items) {
          const inv = inventory.find((it) => it.id === li.itemId || it.imei === li.imei);
          if (inv) {
            lineRestores.push({ item: inv, restoreQty: Math.max(1, li.qty) });
          }
        }
      } else {
        const inv = inventory.find((it) => it.imei === invoice.imei);
        if (inv) {
          lineRestores.push({ item: inv, restoreQty: 1 });
        }
      }

      const refundCode = `PC-${String(cashbook.length + 1).padStart(4, '0')}`;
      const fundAccount: FundAccount =
        invoice.paymentMethod === 'Tiền mặt'
          ? 'cash'
          : invoice.paymentMethod === 'Chuyển khoản' || invoice.paymentMethod === 'Quẹt thẻ'
            ? 'bank'
            : 'ewallet';
      const existingCust = customers.find((c) => c.phone === invoice.customerPhone);

      if (isCloudMode && user) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'invoices', invoice.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });

        for (const r of lineRestores) {
          const nextQty = (r.item.quantity ?? 0) + r.restoreQty;
          batch.update(doc(db, 'inventory', r.item.id), {
            quantity: nextQty,
            status: 'in_stock',
            updatedAt: serverTimestamp(),
          });
        }

        if (invoice.paidAmount > 0) {
          const txId = generateDocId('pc');
          batch.set(doc(db, 'cashbook', txId), {
            ownerId: user.uid,
            code: refundCode,
            txType: 'chi',
            category: 'Hoàn trả hóa đơn',
            fundAccount,
            amount: invoice.paidAmount,
            note: `Hoàn tiền hủy HĐ ${invoice.code} - ${invoice.customerName}`.slice(0, 240),
            branch: invoice.branch,
            refCode: invoice.code,
            staffName: refundStaff,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (existingCust) {
          batch.update(doc(db, 'customers', existingCust.id), {
            totalSpent: Math.max(0, existingCust.totalSpent - invoice.paidAmount),
            debtBalance: Math.max(0, existingCust.debtBalance - invoice.debtAmount),
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `refund_invoice/${invoice.id}`);
        }
      } else {
        updateLocal((prev) => {
          const restoreMap = new Map(lineRestores.map((r) => [r.item.id, r.restoreQty]));
          const nextInventory = prev.inventory.map((it) => {
            const addQty = restoreMap.get(it.id);
            if (!addQty) return it;
            return {
              ...it,
              quantity: (it.quantity ?? 0) + addQty,
              status: 'in_stock' as InventoryStatus,
              updatedAtMs: now,
            };
          });

          const nextCashbook =
            invoice.paidAmount > 0
              ? [
                  {
                    id: generateDocId('pc'),
                    ownerId: uid,
                    code: refundCode,
                    txType: 'chi' as const,
                    category: 'Hoàn trả hóa đơn',
                    fundAccount,
                    amount: invoice.paidAmount,
                    note: `Hoàn tiền hủy HĐ ${invoice.code} - ${invoice.customerName}`,
                    branch: invoice.branch,
                    refCode: invoice.code,
                    staffName: refundStaff,
                    createdAtMs: now,
                    updatedAtMs: now,
                  },
                  ...prev.cashbook,
                ]
              : prev.cashbook;

          const nextCustomers = existingCust
            ? prev.customers.map((c) =>
                c.id === existingCust.id
                  ? {
                      ...c,
                      totalSpent: Math.max(0, c.totalSpent - invoice.paidAmount),
                      debtBalance: Math.max(0, c.debtBalance - invoice.debtAmount),
                      updatedAtMs: now,
                    }
                  : c,
              )
            : prev.customers;

          return {
            ...prev,
            inventory: nextInventory,
            invoices: prev.invoices.map((inv) =>
              inv.id === invoice.id ? { ...inv, status: 'cancelled', updatedAtMs: now } : inv,
            ),
            cashbook: nextCashbook,
            customers: nextCustomers,
          };
        });
      }
    },
    [cashbook.length, customers, inventory, isCloudMode, uid, updateLocal, user],
  );

  const addInventoryItem = useCallback(
    async (input: CreateInventoryInput) => {
      const now = Date.now();
      const id = generateDocId('inv');
      const qty = Math.max(0, Math.round(input.quantity));
      const item: InventoryItem = {
        id,
        ownerId: uid,
        sku: input.sku.trim().slice(0, 40),
        name: input.name.trim().slice(0, 140),
        category: input.category,
        brand: input.brand.trim().slice(0, 60),
        imei: input.imei.trim().slice(0, 40),
        condition: input.condition.trim().slice(0, 60),
        quantity: qty,
        costPrice: Math.max(0, input.costPrice),
        sellPrice: Math.max(0, input.sellPrice),
        branch: input.branch,
        status: qty > 0 ? 'in_stock' : 'sold',
        warrantyMonths: Math.max(0, input.warrantyMonths),
        imageKey: input.imageKey || 'phone',
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (isCloudMode && user) {
        try {
          await setDoc(doc(db, 'inventory', id), {
            ownerId: user.uid,
            sku: item.sku,
            name: item.name,
            category: item.category,
            brand: item.brand,
            imei: item.imei,
            condition: item.condition,
            quantity: item.quantity,
            costPrice: item.costPrice,
            sellPrice: item.sellPrice,
            branch: item.branch,
            status: item.status,
            warrantyMonths: item.warrantyMonths,
            imageKey: item.imageKey,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `inventory/${id}`);
        }
      } else {
        updateLocal((prev) => ({ ...prev, inventory: [item, ...prev.inventory] }));
      }
    },
    [isCloudMode, uid, updateLocal, user],
  );

  const updateInventoryItem = useCallback(
    async (itemId: string, patch: UpdateInventoryInput) => {
      const current = inventory.find((i) => i.id === itemId);
      if (!current) return;

      const now = Date.now();
      const nextQuantity = Math.max(0, Math.round(patch.quantity));
      const nextStatus: InventoryStatus =
        nextQuantity <= 0 && current.status === 'in_stock'
          ? 'sold'
          : nextQuantity > 0 && current.status === 'sold'
            ? 'in_stock'
            : current.status;
      const nextCondition = patch.condition.trim().slice(0, 60) || current.condition;
      const nextBranch = patch.branch.trim().slice(0, 80) || current.branch;
      const nextCostPrice = Math.max(0, patch.costPrice);
      const nextSellPrice = Math.max(0, patch.sellPrice);
      const nextWarrantyMonths = Math.max(0, Math.round(patch.warrantyMonths));

      if (isCloudMode && user) {
        try {
          await updateDoc(doc(db, 'inventory', itemId), {
            quantity: nextQuantity,
            status: nextStatus,
            condition: nextCondition,
            branch: nextBranch,
            costPrice: nextCostPrice,
            sellPrice: nextSellPrice,
            warrantyMonths: nextWarrantyMonths,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `inventory/${itemId}`);
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          inventory: prev.inventory.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  quantity: nextQuantity,
                  status: nextStatus,
                  condition: nextCondition,
                  branch: nextBranch,
                  costPrice: nextCostPrice,
                  sellPrice: nextSellPrice,
                  warrantyMonths: nextWarrantyMonths,
                  updatedAtMs: now,
                }
              : it,
          ),
        }));
      }
    },
    [inventory, isCloudMode, updateLocal, user],
  );

  const deleteInventoryItem = useCallback(
    async (itemId: string) => {
      if (isCloudMode && user) {
        try {
          await deleteDoc(doc(db, 'inventory', itemId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `inventory/${itemId}`);
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          inventory: prev.inventory.filter((it) => it.id !== itemId),
        }));
      }
    },
    [isCloudMode, updateLocal, user],
  );

  const createRepairTicket = useCallback(
    async (input: CreateRepairInput) => {
      const now = Date.now();
      const id = generateDocId('sc');
      const code = `SC-${String(repairs.length + 1).padStart(4, '0')}`;
      const totalCost = Math.max(0, input.partsCost + input.laborFee);
      const receivedAtMs =
        typeof input.receivedAtMs === 'number' && !Number.isNaN(input.receivedAtMs)
          ? Math.max(0, Math.round(input.receivedAtMs))
          : now;
      const ticket: RepairTicket = {
        id,
        ownerId: uid,
        code,
        customerName: input.customerName.trim().slice(0, 100),
        customerPhone: input.customerPhone.trim().slice(0, 24),
        deviceName: input.deviceName.trim().slice(0, 140),
        imei: input.imei.trim().slice(0, 40),
        issueDesc: input.issueDesc.trim().slice(0, 300),
        technician: input.technician.trim().slice(0, 80),
        partsCost: Math.max(0, input.partsCost),
        laborFee: Math.max(0, input.laborFee),
        totalCost,
        branch: input.branch,
        status: 'received',
        receivedAtMs,
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (isCloudMode && user) {
        try {
          await setDoc(doc(db, 'repairs', id), {
            ownerId: user.uid,
            code: ticket.code,
            customerName: ticket.customerName,
            customerPhone: ticket.customerPhone,
            deviceName: ticket.deviceName,
            imei: ticket.imei,
            issueDesc: ticket.issueDesc,
            technician: ticket.technician,
            partsCost: ticket.partsCost,
            laborFee: ticket.laborFee,
            totalCost: ticket.totalCost,
            branch: ticket.branch,
            status: ticket.status,
            receivedAtMs,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `repairs/${id}`);
        }
      } else {
        updateLocal((prev) => ({ ...prev, repairs: [ticket, ...prev.repairs] }));
      }
    },
    [isCloudMode, repairs.length, uid, updateLocal, user],
  );

  const updateRepairStatus = useCallback(
    async (ticket: RepairTicket, nextStatus: RepairStatus) => {
      const now = Date.now();
      if (isCloudMode && user) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'repairs', ticket.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });

        if (nextStatus === 'returned' && ticket.totalCost > 0) {
          const txId = generateDocId('pt');
          batch.set(doc(db, 'cashbook', txId), {
            ownerId: user.uid,
            code: `PT-${String(cashbook.length + 1).padStart(4, '0')}`,
            txType: 'thu',
            category: 'Sửa chữa',
            fundAccount: 'cash',
            amount: ticket.totalCost,
            note: `Thu tiền sửa ${ticket.deviceName} (${ticket.customerName})`.slice(0, 240),
            branch: ticket.branch,
            refCode: ticket.code,
            staffName: ticket.technician.slice(0, 100),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `repairs/${ticket.id}`);
        }
      } else {
        updateLocal((prev) => {
          const nextCashbook =
            nextStatus === 'returned' && ticket.totalCost > 0
              ? [
                  {
                    id: generateDocId('pt'),
                    ownerId: uid,
                    code: `PT-${String(prev.cashbook.length + 1).padStart(4, '0')}`,
                    txType: 'thu' as const,
                    category: 'Sửa chữa',
                    fundAccount: 'cash' as const,
                    amount: ticket.totalCost,
                    note: `Thu tiền sửa ${ticket.deviceName} (${ticket.customerName})`,
                    branch: ticket.branch,
                    refCode: ticket.code,
                    staffName: ticket.technician,
                    createdAtMs: now,
                    updatedAtMs: now,
                  },
                  ...prev.cashbook,
                ]
              : prev.cashbook;

          return {
            ...prev,
            repairs: prev.repairs.map((r) =>
              r.id === ticket.id ? { ...r, status: nextStatus, updatedAtMs: now } : r,
            ),
            cashbook: nextCashbook,
          };
        });
      }
    },
    [cashbook.length, isCloudMode, uid, updateLocal, user],
  );

  const deleteRepairTicket = useCallback(
    async (repairId: string) => {
      if (isCloudMode && user) {
        try {
          await deleteDoc(doc(db, 'repairs', repairId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `repairs/${repairId}`);
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          repairs: prev.repairs.filter((r) => r.id !== repairId),
        }));
      }
    },
    [isCloudMode, updateLocal, user],
  );

  const createContract = useCallback(
    async (input: CreateContractInput) => {
      const now = Date.now();
      const id = generateDocId(input.contractType === 'pawn' ? 'cd' : 'tg');
      const prefix = input.contractType === 'pawn' ? 'CD' : 'TG';
      const code = `${prefix}-${String(contracts.length + 1).padStart(4, '0')}`;
      const contract: FinanceContract = {
        id,
        ownerId: uid,
        code,
        contractType: input.contractType,
        customerName: input.customerName.trim().slice(0, 100),
        customerPhone: input.customerPhone.trim().slice(0, 24),
        assetName: input.assetName.trim().slice(0, 140),
        imei: input.imei.trim().slice(0, 40),
        principalAmount: Math.max(0, input.principalAmount),
        paidAmount: 0,
        interestRate: Math.max(0, input.interestRate),
        termMonths: Math.max(1, input.termMonths),
        branch: input.branch,
        status: 'active',
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (isCloudMode && user) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'contracts', id), {
          ownerId: user.uid,
          code: contract.code,
          contractType: contract.contractType,
          customerName: contract.customerName,
          customerPhone: contract.customerPhone,
          assetName: contract.assetName,
          imei: contract.imei,
          principalAmount: contract.principalAmount,
          paidAmount: contract.paidAmount,
          interestRate: contract.interestRate,
          termMonths: contract.termMonths,
          branch: contract.branch,
          status: contract.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (input.contractType === 'pawn' && contract.principalAmount > 0) {
          const txId = generateDocId('pc');
          batch.set(doc(db, 'cashbook', txId), {
            ownerId: user.uid,
            code: `PC-${String(cashbook.length + 1).padStart(4, '0')}`,
            txType: 'chi',
            category: 'Giải ngân cầm đồ',
            fundAccount: 'cash',
            amount: contract.principalAmount,
            note: `Chi giải ngân cầm ${contract.assetName} (${contract.customerName})`.slice(0, 240),
            branch: contract.branch,
            refCode: contract.code,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `contracts/${id}`);
        }
      } else {
        updateLocal((prev) => {
          const nextCashbook =
            input.contractType === 'pawn' && contract.principalAmount > 0
              ? [
                  {
                    id: generateDocId('pc'),
                    ownerId: uid,
                    code: `PC-${String(prev.cashbook.length + 1).padStart(4, '0')}`,
                    txType: 'chi' as const,
                    category: 'Giải ngân cầm đồ',
                    fundAccount: 'cash' as const,
                    amount: contract.principalAmount,
                    note: `Chi giải ngân cầm ${contract.assetName} (${contract.customerName})`,
                    branch: contract.branch,
                    refCode: contract.code,
                    createdAtMs: now,
                    updatedAtMs: now,
                  },
                  ...prev.cashbook,
                ]
              : prev.cashbook;

          return {
            ...prev,
            contracts: [contract, ...prev.contracts],
            cashbook: nextCashbook,
          };
        });
      }
    },
    [cashbook.length, contracts.length, isCloudMode, uid, updateLocal, user],
  );

  const recordContractPayment = useCallback(
    async (contract: FinanceContract, amount: number, settle: boolean) => {
      const now = Date.now();
      const nextPaid = contract.paidAmount + Math.max(0, amount);
      const nextStatus: FinanceContract['status'] = settle ? 'settled' : 'active';

      if (isCloudMode && user) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'contracts', contract.id), {
          paidAmount: nextPaid,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });

        const txId = generateDocId('pt');
        batch.set(doc(db, 'cashbook', txId), {
          ownerId: user.uid,
          code: `PT-${String(cashbook.length + 1).padStart(4, '0')}`,
          txType: 'thu',
          category: contract.contractType === 'pawn' ? (settle ? 'Chuộc đồ' : 'Thu lãi cầm đồ') : 'Thu tiền trả góp',
          fundAccount: 'cash',
          amount: Math.max(0, amount),
          note: `${settle ? 'Tất toán' : 'Thu kỳ'} ${contract.code} - ${contract.customerName}`.slice(0, 240),
          branch: contract.branch,
          refCode: contract.code,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `contracts/${contract.id}`);
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          contracts: prev.contracts.map((c) =>
            c.id === contract.id
              ? { ...c, paidAmount: nextPaid, status: nextStatus, updatedAtMs: now }
              : c,
          ),
          cashbook: [
            {
              id: generateDocId('pt'),
              ownerId: uid,
              code: `PT-${String(prev.cashbook.length + 1).padStart(4, '0')}`,
              txType: 'thu',
              category: contract.contractType === 'pawn' ? (settle ? 'Chuộc đồ' : 'Thu lãi cầm đồ') : 'Thu tiền trả góp',
              fundAccount: 'cash',
              amount: Math.max(0, amount),
              note: `${settle ? 'Tất toán' : 'Thu kỳ'} ${contract.code} - ${contract.customerName}`,
              branch: contract.branch,
              refCode: contract.code,
              createdAtMs: now,
              updatedAtMs: now,
            },
            ...prev.cashbook,
          ],
        }));
      }
    },
    [cashbook.length, isCloudMode, uid, updateLocal, user],
  );

  const deleteContract = useCallback(
    async (contractId: string) => {
      if (isCloudMode && user) {
        try {
          await deleteDoc(doc(db, 'contracts', contractId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `contracts/${contractId}`);
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          contracts: prev.contracts.filter((c) => c.id !== contractId),
        }));
      }
    },
    [isCloudMode, updateLocal, user],
  );

  const addCashbookEntry = useCallback(
    async (input: CreateCashbookInput) => {
      const now = Date.now();
      const id = generateDocId(input.txType);
      const codePrefix = input.txType === 'thu' ? 'PT' : 'PC';
      const staffName = (input.staffName || '').trim().slice(0, 100);
      const entry: CashbookEntry = {
        id,
        ownerId: uid,
        code: `${codePrefix}-${String(cashbook.length + 1).padStart(4, '0')}`,
        txType: input.txType,
        category: input.category.trim().slice(0, 60),
        fundAccount: input.fundAccount,
        amount: Math.max(0, input.amount),
        note: input.note.trim().slice(0, 240),
        branch: input.branch,
        refCode: (input.refCode || 'MANUAL').trim().slice(0, 40),
        staffName,
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (isCloudMode && user) {
        try {
          await setDoc(doc(db, 'cashbook', id), {
            ownerId: user.uid,
            code: entry.code,
            txType: entry.txType,
            category: entry.category,
            fundAccount: entry.fundAccount,
            amount: entry.amount,
            note: entry.note,
            branch: entry.branch,
            refCode: entry.refCode,
            staffName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `cashbook/${id}`);
        }
      } else {
        updateLocal((prev) => ({ ...prev, cashbook: [entry, ...prev.cashbook] }));
      }
    },
    [cashbook.length, isCloudMode, uid, updateLocal, user],
  );

  const addCustomer = useCallback(
    async (input: CreateCustomerInput) => {
      const now = Date.now();
      const id = generateDocId('kh');
      const customer: CustomerRecord = {
        id,
        ownerId: uid,
        name: input.name.trim().slice(0, 100),
        phone: input.phone.trim().slice(0, 24),
        address: input.address.trim().slice(0, 180),
        tier: input.tier.trim().slice(0, 40) || 'Khách lẻ',
        totalSpent: 0,
        debtBalance: 0,
        notes: input.notes.trim().slice(0, 240),
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (isCloudMode && user) {
        try {
          await setDoc(doc(db, 'customers', id), {
            ownerId: user.uid,
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
            tier: customer.tier,
            totalSpent: customer.totalSpent,
            debtBalance: customer.debtBalance,
            notes: customer.notes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `customers/${id}`);
        }
      } else {
        updateLocal((prev) => ({ ...prev, customers: [customer, ...prev.customers] }));
      }
    },
    [isCloudMode, uid, updateLocal, user],
  );

  const updateCustomer = useCallback(
    async (customerId: string, patch: UpdateCustomerInput) => {
      const current = customers.find((c) => c.id === customerId);
      if (!current) return;

      const now = Date.now();
      const nextName = patch.name.trim().slice(0, 100) || current.name;
      const nextPhone = patch.phone.trim().slice(0, 24) || current.phone;
      const nextAddress = patch.address.trim().slice(0, 180);
      const nextTier = patch.tier.trim().slice(0, 40) || current.tier || 'Khách lẻ';
      const nextTotalSpent = Math.max(0, patch.totalSpent ?? current.totalSpent);
      const nextDebtBalance = Math.max(0, patch.debtBalance);
      const nextNotes = patch.notes.trim().slice(0, 240);

      if (isCloudMode && user) {
        try {
          await updateDoc(doc(db, 'customers', customerId), {
            name: nextName,
            phone: nextPhone,
            address: nextAddress,
            tier: nextTier,
            totalSpent: nextTotalSpent,
            debtBalance: nextDebtBalance,
            notes: nextNotes,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === customerId
              ? {
                  ...c,
                  name: nextName,
                  phone: nextPhone,
                  address: nextAddress,
                  tier: nextTier,
                  totalSpent: nextTotalSpent,
                  debtBalance: nextDebtBalance,
                  notes: nextNotes,
                  updatedAtMs: now,
                }
              : c,
          ),
        }));
      }
    },
    [customers, isCloudMode, updateLocal, user],
  );

  const deleteCustomer = useCallback(
    async (customerId: string) => {
      if (isCloudMode && user) {
        try {
          await deleteDoc(doc(db, 'customers', customerId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `customers/${customerId}`);
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          customers: prev.customers.filter((c) => c.id !== customerId),
        }));
      }
    },
    [isCloudMode, updateLocal, user],
  );

  const updateStoreConfig = useCallback(
    async (
      patch: Partial<
        Pick<
          StoreConfig,
          'name' | 'phone' | 'shiftCloseTime' | 'branches' | 'staff' | 'customerGroups' | 'openingFunds'
        >
      >,
    ) => {
      const now = Date.now();
      const nextName = (patch.name ?? store.name).trim().slice(0, 120);
      const nextPhone = (patch.phone ?? store.phone).trim().slice(0, 24);
      const nextClose = (patch.shiftCloseTime ?? store.shiftCloseTime).trim().slice(0, 10);
      const nextBranches = (patch.branches ?? store.branches).slice(0, 10);
      const nextStaff = normalizeStaffList(patch.staff ?? store.staff, store.staff);
      const nextCustomerGroups = normalizeCustomerGroups(patch.customerGroups ?? store.customerGroups);
      const nextOpeningFunds =
        patch.openingFunds !== undefined
          ? normalizeOpeningFunds(patch.openingFunds)
          : store.openingFunds;

      if (isCloudMode && user) {
        const docRef = doc(db, 'stores', user.uid);
        try {
          if (cloudStore) {
            await updateDoc(docRef, {
              name: nextName,
              phone: nextPhone,
              shiftCloseTime: nextClose,
              branches: nextBranches,
              staff: nextStaff,
              customerGroups: nextCustomerGroups,
              ...(nextOpeningFunds ? { openingFunds: nextOpeningFunds } : {}),
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(docRef, {
              ownerId: user.uid,
              name: nextName,
              phone: nextPhone,
              shiftCloseTime: nextClose,
              branches: nextBranches,
              staff: nextStaff,
              customerGroups: nextCustomerGroups,
              ...(nextOpeningFunds ? { openingFunds: nextOpeningFunds } : {}),
              seeded: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `stores/${user.uid}`);
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          store: {
            ...prev.store,
            name: nextName,
            phone: nextPhone,
            shiftCloseTime: nextClose,
            branches: nextBranches,
            staff: nextStaff,
            customerGroups: nextCustomerGroups,
            openingFunds: nextOpeningFunds,
            updatedAtMs: now,
          },
        }));
      }
    },
    [
      cloudStore,
      isCloudMode,
      store.branches,
      store.customerGroups,
      store.name,
      store.openingFunds,
      store.phone,
      store.shiftCloseTime,
      store.staff,
      updateLocal,
      user,
    ],
  );

  const resetStoreData = useCallback(
    async (mode: 'transactions' | 'all') => {
      const now = Date.now();
      const zeroFunds = { cash: 0, bank: 0, ewallet: 0 };

      try {
        localStorage.setItem(RESET_TX_ZERO_FLAG_KEY, '1');
      } catch {
        // ignore
      }

      if (isCloudMode && user) {
        try {
          localStorage.setItem(`chviet_cloud_reset_tx_zero_v1_${user.uid}`, '1');
        } catch {
          // ignore
        }

        const ops: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
        invoices.forEach((inv) => ops.push((b) => b.delete(doc(db, 'invoices', inv.id))));
        repairs.forEach((rep) => ops.push((b) => b.delete(doc(db, 'repairs', rep.id))));
        contracts.forEach((ct) => ops.push((b) => b.delete(doc(db, 'contracts', ct.id))));
        cashbook.forEach((tx) => ops.push((b) => b.delete(doc(db, 'cashbook', tx.id))));

        if (mode === 'all') {
          inventory.forEach((it) => ops.push((b) => b.delete(doc(db, 'inventory', it.id))));
          customers.forEach((c) => ops.push((b) => b.delete(doc(db, 'customers', c.id))));
        } else {
          customers.forEach((c) =>
            ops.push((b) =>
              b.update(doc(db, 'customers', c.id), {
                totalSpent: 0,
                debtBalance: 0,
                updatedAt: serverTimestamp(),
              }),
            ),
          );
        }

        const storeRef = doc(db, 'stores', user.uid);
        if (cloudStore) {
          ops.push((b) =>
            b.update(storeRef, {
              openingFunds: zeroFunds,
              updatedAt: serverTimestamp(),
            }),
          );
        } else {
          ops.push((b) =>
            b.set(storeRef, {
              ownerId: user.uid,
              name: store.name.trim().slice(0, 120),
              phone: store.phone.trim().slice(0, 24),
              shiftCloseTime: store.shiftCloseTime.trim().slice(0, 10),
              branches: store.branches.slice(0, 10),
              staff: normalizeStaffList(store.staff, store.staff),
              customerGroups: normalizeCustomerGroups(store.customerGroups),
              openingFunds: zeroFunds,
              seeded: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }

        try {
          for (let i = 0; i < ops.length; i += 400) {
            const batch = writeBatch(db);
            ops.slice(i, i + 400).forEach((apply) => apply(batch));
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'reset_store_data');
        }
      } else {
        updateLocal((prev) => ({
          ...prev,
          store: {
            ...prev.store,
            openingFunds: zeroFunds,
            updatedAtMs: now,
          },
          inventory: mode === 'all' ? [] : prev.inventory,
          invoices: [],
          repairs: [],
          contracts: [],
          cashbook: [],
          customers:
            mode === 'all'
              ? []
              : prev.customers.map((c) => ({
                  ...c,
                  totalSpent: 0,
                  debtBalance: 0,
                  updatedAtMs: now,
                })),
        }));
      }
    },
    [
      cashbook,
      cloudStore,
      contracts,
      customers,
      inventory,
      invoices,
      isCloudMode,
      repairs,
      store.branches,
      store.customerGroups,
      store.name,
      store.phone,
      store.shiftCloseTime,
      store.staff,
      updateLocal,
      user,
    ],
  );

  return {
    user,
    authReady,
    isCloudMode,
    cloudLoading,
    firestoreOnline,
    store,
    inventory,
    invoices,
    repairs,
    contracts,
    cashbook,
    customers,
    signInWithGoogle,
    signOutUser,
    seedCloudDemoData,
    createSale,
    cancelAndRefundInvoice,
    addInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    createRepairTicket,
    updateRepairStatus,
    deleteRepairTicket,
    createContract,
    recordContractPayment,
    deleteContract,
    addCashbookEntry,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    updateStoreConfig,
    resetStoreData,
  };
}
