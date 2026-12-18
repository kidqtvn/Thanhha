import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { CreateSaleInput } from '../hooks/useStoreData';
import {
  type CustomerRecord,
  formatDateTimeVN,
  formatVND,
  type InventoryItem,
  type Invoice,
  type PaymentMethod,
  type ProductCategory,
  PRODUCT_IMAGES,
  type StoreConfig,
} from '../types';

interface PosViewProps {
  store: StoreConfig;
  selectedBranch: string;
  inventory: InventoryItem[];
  invoices: Invoice[];
  customers: CustomerRecord[];
  preselectedItemId: string | null;
  activeStaffName?: string;
  canCancelInvoice: boolean;
  onClearPreselect: () => void;
  onCreateSale: (input: CreateSaleInput) => Promise<Invoice>;
  onCancelInvoice: (invoice: Invoice) => Promise<void>;
}

const CATEGORIES: ('all' | ProductCategory)[] = ['all', 'Điện thoại', 'Laptop', 'Đồng hồ', 'Phụ kiện'];
const PAYMENT_METHODS: PaymentMethod[] = ['Tiền mặt', 'Chuyển khoản', 'Quẹt thẻ', 'Trả góp'];

export function PosView({
  store,
  selectedBranch,
  inventory,
  invoices,
  customers,
  preselectedItemId,
  activeStaffName,
  canCancelInvoice,
  onClearPreselect,
  onCreateSale,
  onCancelInvoice,
}: PosViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | ProductCategory>('all');
  const [cart, setCart] = useState<{ itemId: string; qty: number }[]>([]);
  const [customerName, setCustomerName] = useState('Khách lẻ tại quầy');
  const [customerPhone, setCustomerPhone] = useState('0909.888.777');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Chuyển khoản');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [discountInput, setDiscountInput] = useState<string>('0');
  const [warrantyMonths, setWarrantyMonths] = useState<number>(12);

  // Trade-in (Thu cũ đổi mới) state
  const [tradeInOpen, setTradeInOpen] = useState(false);
  const [tradeInName, setTradeInName] = useState('');
  const [tradeInImei, setTradeInImei] = useState('');
  const [tradeInCondition, setTradeInCondition] = useState('Máy cũ 98%, zin áp');
  const [tradeInCategory, setTradeInCategory] = useState<ProductCategory>('Điện thoại');
  const [tradeInBrand, setTradeInBrand] = useState('Apple');
  const [tradeInCredit, setTradeInCredit] = useState('0');
  const [tradeInResell, setTradeInResell] = useState('0');

  const [submitting, setSubmitting] = useState(false);
  const [receiptInvoice, setReceiptInvoice] = useState<Invoice | null>(null);
  const [refundTarget, setRefundTarget] = useState<Invoice | null>(null);
  const [refunding, setRefunding] = useState(false);

  useEffect(() => {
    if (!preselectedItemId) return;
    const item = inventory.find((i) => i.id === preselectedItemId);
    if (item && item.status === 'in_stock' && item.quantity > 0) {
      setCart((prev) => {
        const existing = prev.find((c) => c.itemId === item.id);
        if (existing) {
          return prev.map((c) =>
            c.itemId === item.id ? { ...c, qty: Math.min(item.quantity, c.qty + 1) } : c,
          );
        }
        return [...prev, { itemId: item.id, qty: 1 }];
      });
      setWarrantyMonths(item.warrantyMonths || 12);
    }
    onClearPreselect();
  }, [preselectedItemId, inventory, onClearPreselect]);

  const availableItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (item.status !== 'in_stock' || item.quantity <= 0) return false;
      if (selectedBranch !== 'all' && item.branch !== selectedBranch) return false;
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.imei.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q)
      );
    });
  }, [inventory, selectedBranch, category, search]);

  const cartLines = useMemo(() => {
    return cart
      .map((entry) => {
        const item = inventory.find((i) => i.id === entry.itemId);
        if (!item || item.status !== 'in_stock' || item.quantity <= 0) return null;
        const qty = Math.max(1, Math.min(item.quantity, entry.qty));
        return { item, qty, lineTotal: item.sellPrice * qty };
      })
      .filter((x): x is { item: InventoryItem; qty: number; lineTotal: number } => x !== null);
  }, [cart, inventory]);

  const grossTotal = useMemo(
    () => cartLines.reduce((sum, l) => sum + l.lineTotal, 0),
    [cartLines],
  );

  const safeDiscount = Math.max(0, Math.min(grossTotal, Math.round(Number(discountInput) || 0)));
  const rawTradeCredit = tradeInOpen && tradeInName.trim().length >= 2 ? Number(tradeInCredit) || 0 : 0;
  const safeTradeInCredit = Math.max(0, Math.min(grossTotal - safeDiscount, Math.round(rawTradeCredit)));
  const netPayable = Math.max(0, grossTotal - safeDiscount - safeTradeInCredit);

  const handleAddToCart = (item: InventoryItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.itemId === item.id);
      if (existing) {
        if (existing.qty >= item.quantity) return prev;
        return prev.map((c) => (c.itemId === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { itemId: item.id, qty: 1 }];
    });
    if (cartLines.length === 0) {
      setWarrantyMonths(item.warrantyMonths || 12);
    }
  };

  const handleUpdateQty = (itemId: string, delta: number) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.itemId !== itemId) return c;
          const next = c.qty + delta;
          if (next <= 0) return null;
          return { ...c, qty: Math.min(item.quantity, next) };
        })
        .filter((x): x is { itemId: string; qty: number } => x !== null),
    );
  };

  const handleRemoveFromCart = (itemId: string) => {
    setCart((prev) => prev.filter((c) => c.itemId !== itemId));
  };

  const handlePaymentMethodChange = (method: PaymentMethod) => {
    setPaymentMethod(method);
    if (method === 'Trả góp') {
      setPaidAmount(String(Math.round(netPayable * 0.3)));
    } else {
      setPaidAmount(String(netPayable));
    }
  };

  const effectivePaidNow =
    paymentMethod === 'Trả góp'
      ? Math.min(netPayable, Math.max(0, Number(paidAmount) || 0))
      : netPayable;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartLines.length === 0) return;

    setSubmitting(true);
    try {
      const created = await onCreateSale({
        items: cartLines.map((l) => ({ itemId: l.item.id, qty: l.qty })),
        customerName: customerName || 'Khách lẻ',
        customerPhone: customerPhone || '0900000000',
        paymentMethod,
        paidAmount: effectivePaidNow,
        discountAmount: safeDiscount,
        tradeIn:
          tradeInOpen && tradeInName.trim().length >= 2 && safeTradeInCredit > 0
            ? {
                name: tradeInName.trim(),
                imei: tradeInImei.trim(),
                condition: tradeInCondition.trim() || 'Thu cũ đổi mới',
                category: tradeInCategory,
                brand: tradeInBrand.trim() || 'Apple',
                creditAmount: safeTradeInCredit,
                resellPrice: Math.max(safeTradeInCredit, Number(tradeInResell) || Math.round(safeTradeInCredit * 1.15)),
              }
            : undefined,
        branch: cartLines[0].item.branch,
        warrantyMonths,
        staffName: activeStaffName,
      });
      setReceiptInvoice(created);
      setCart([]);
      setPaidAmount('');
      setDiscountInput('0');
      setTradeInOpen(false);
      setTradeInName('');
      setTradeInImei('');
      setTradeInCredit('0');
      setTradeInResell('0');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRefund = async () => {
    if (!refundTarget) return;
    setRefunding(true);
    try {
      await onCancelInvoice(refundTarget);
      setRefundTarget(null);
    } finally {
      setRefunding(false);
    }
  };

  const recentSales = useMemo(
    () => [...invoices].sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 8),
    [invoices],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Product & IMEI Catalog */}
        <div className="xl:col-span-7 bg-[#13171f] border border-white/[0.08] rounded p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-sm text-white">
                Chọn sản phẩm / IMEI thêm vào giỏ
              </h2>
              <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                {availableItems.length} mặt hàng sẵn sàng xuất bán · Nhấp để thêm hoặc tăng SL
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Quét IMEI hoặc tìm tên máy..."
                className="w-full h-9 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
              />
            </div>
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#0c0e12] border border-white/[0.08] rounded overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-[11px] font-mono rounded-[2px] whitespace-nowrap transition-colors ${
                  category === cat
                    ? 'bg-[#2563eb] text-white font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {cat === 'all' ? 'Tất cả' : cat}
              </button>
            ))}
          </div>

          {availableItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400 border border-dashed border-white/[0.08] rounded">
              Không còn thiết bị nào phù hợp trong kho sẵn bán.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {availableItems.map((item) => {
                const inCart = cart.find((c) => c.itemId === item.id);
                const imgSrc = PRODUCT_IMAGES[item.imageKey] || PRODUCT_IMAGES.phone;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAddToCart(item)}
                    className={`text-left p-3 rounded border transition-colors flex items-start gap-3 ${
                      inCart
                        ? 'border-[#2563eb] bg-[#2563eb]/15'
                        : 'border-white/[0.08] bg-[#1a202c] hover:border-white/20'
                    }`}
                  >
                    <img
                      src={imgSrc}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded object-cover bg-black border border-white/[0.08] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-white line-clamp-1">{item.name}</p>
                        {inCart && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#2563eb] text-white rounded-[2px] shrink-0">
                            x{inCart.qty}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                        IMEI: {item.imei}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400 truncate">
                          {item.branch} · <span className="font-mono text-emerald-400">SL: {item.quantity}</span>
                        </span>
                        <span className="font-mono font-bold text-xs text-blue-400 tabular-nums">
                          {formatVND(item.sellPrice)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Multi-Item Checkout Cart Form */}
        <div className="xl:col-span-5 bg-[#13171f] border border-white/[0.08] rounded p-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-blue-400" />
              <h2 className="font-display font-bold text-sm text-white">
                Phiếu thanh toán POS ({cartLines.reduce((s, l) => s + l.qty, 0)} SP)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-400 truncate">
              {activeStaffName ? `NV: ${activeStaffName}` : store.name}
            </span>
          </div>

          {cartLines.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <Smartphone className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-200">Giỏ hàng POS đang trống</p>
              <p className="text-xs text-slate-400">
                Chọn một hoặc nhiều sản phẩm / phụ kiện bên trái để lập hóa đơn bán hàng.
              </p>
            </div>
          ) : (
            <form onSubmit={handleCheckout} className="mt-4 space-y-4">
              {/* Cart Line Items */}
              <div className="divide-y divide-white/[0.06] bg-[#1a202c] border border-white/[0.08] rounded max-h-56 overflow-y-auto">
                {cartLines.map(({ item, qty, lineTotal }) => (
                  <div key={item.id} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">{item.name}</p>
                      <p className="text-[10px] font-mono text-slate-400 truncate">
                        {item.imei} · {formatVND(item.sellPrice)} · Tồn {item.quantity}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.id, -1)}
                        aria-label={`Giảm số lượng ${item.name}`}
                        className="w-6 h-6 flex items-center justify-center rounded-[2px] bg-[#13171f] border border-white/[0.08] text-slate-300 hover:text-white"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-bold text-white tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={qty >= item.quantity}
                        onClick={() => handleUpdateQty(item.id, 1)}
                        aria-label={`Tăng số lượng ${item.name}`}
                        className="w-6 h-6 flex items-center justify-center rounded-[2px] bg-[#13171f] border border-white/[0.08] text-slate-300 hover:text-white disabled:opacity-40"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <span className="w-20 text-right font-mono text-xs font-bold text-blue-400 tabular-nums">
                        {formatVND(lineTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFromCart(item.id)}
                        aria-label={`Xóa ${item.name} khỏi giỏ`}
                        className="p-1 text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Customer Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Tên khách hàng
                  </label>
                  <input
                    type="text"
                    required
                    list="pos-customers-list"
                    value={customerName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomerName(val);
                      const match = customers.find((c) => c.name === val);
                      if (match) setCustomerPhone(match.phone);
                    }}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                  <datalist id="pos-customers-list">
                    {customers.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
              </div>

              {/* Discount & Trade-In Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Giảm giá đơn hàng (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={grossTotal}
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setTradeInOpen((v) => !v)}
                  className={`h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded border transition-colors ${
                    tradeInOpen
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                      : 'bg-[#1a202c] text-slate-200 border-white/[0.08] hover:border-white/25'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {tradeInOpen ? 'Đang bật Thu cũ đổi mới' : 'Thu cũ đổi mới (Trade-in)'}
                </button>
              </div>

              {/* Collapsible Trade-in Sub-form */}
              {tradeInOpen && (
                <div className="p-3 bg-[#090b0e] border border-emerald-500/30 rounded space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] tracking-wider text-emerald-400 font-bold">
                      NHẬP MÁY THU CŨ VÀO KHO TỰ ĐỘNG
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTradeInOpen(false);
                        setTradeInCredit('0');
                      }}
                      className="text-[11px] text-slate-400 hover:text-white"
                    >
                      Bỏ qua
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Tên máy thu cũ (VD: iPhone 13 Pro)"
                      value={tradeInName}
                      onChange={(e) => setTradeInName(e.target.value)}
                      className="h-8 px-2.5 text-xs text-white bg-[#1a202c] border border-white/[0.08] rounded"
                    />
                    <input
                      type="text"
                      placeholder="IMEI máy cũ"
                      value={tradeInImei}
                      onChange={(e) => setTradeInImei(e.target.value)}
                      className="h-8 px-2.5 text-xs font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={tradeInCategory}
                      onChange={(e) => setTradeInCategory(e.target.value as ProductCategory)}
                      className="h-8 px-2 text-xs text-white bg-[#1a202c] border border-white/[0.08] rounded"
                    >
                      <option value="Điện thoại">Điện thoại</option>
                      <option value="Laptop">Laptop</option>
                      <option value="Đồng hồ">Đồng hồ</option>
                      <option value="Phụ kiện">Phụ kiện</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Hãng (Apple...)"
                      value={tradeInBrand}
                      onChange={(e) => setTradeInBrand(e.target.value)}
                      className="h-8 px-2.5 text-xs text-white bg-[#1a202c] border border-white/[0.08] rounded"
                    />
                    <input
                      type="text"
                      placeholder="Tình trạng"
                      value={tradeInCondition}
                      onChange={(e) => setTradeInCondition(e.target.value)}
                      className="h-8 px-2.5 text-xs text-white bg-[#1a202c] border border-white/[0.08] rounded"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Định giá trừ bill (VNĐ)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={grossTotal - safeDiscount}
                        value={tradeInCredit}
                        onChange={(e) => setTradeInCredit(e.target.value)}
                        className="w-full h-8 px-2.5 text-xs font-mono text-emerald-400 font-bold bg-[#1a202c] border border-white/[0.08] rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Giá bán lại dự kiến (VNĐ)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={tradeInResell}
                        onChange={(e) => setTradeInResell(e.target.value)}
                        placeholder="Tự tính +15%"
                        className="w-full h-8 px-2.5 text-xs font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Hình thức thanh toán
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PAYMENT_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handlePaymentMethodChange(m)}
                      className={`h-9 px-3 text-xs font-medium rounded border transition-colors ${
                        paymentMethod === m
                          ? 'bg-[#2563eb] text-white border-[#2563eb]'
                          : 'bg-[#1a202c] text-slate-300 border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Bảo hành (tháng)
                  </label>
                  <select
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(Number(e.target.value))}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  >
                    <option value={1}>Bao test 30 ngày</option>
                    <option value={6}>6 tháng phần cứng</option>
                    <option value={12}>12 tháng chính hãng</option>
                  </select>
                </div>

                {paymentMethod === 'Trả góp' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Khách trả trước (VNĐ)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={netPayable}
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                      className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                    />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-white/[0.08] space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Tạm tính ({cartLines.reduce((s, l) => s + l.qty, 0)} SP)</span>
                  <span className="font-mono tabular-nums text-slate-200">{formatVND(grossTotal)}</span>
                </div>
                {safeDiscount > 0 && (
                  <div className="flex items-center justify-between text-amber-400 text-xs">
                    <span>Giảm giá đơn</span>
                    <span className="font-mono tabular-nums">-{formatVND(safeDiscount)}</span>
                  </div>
                )}
                {safeTradeInCredit > 0 && (
                  <div className="flex items-center justify-between text-emerald-400 text-xs">
                    <span>Trừ thu cũ đổi mới ({tradeInName})</span>
                    <span className="font-mono tabular-nums">-{formatVND(safeTradeInCredit)}</span>
                  </div>
                )}
                {paymentMethod === 'Trả góp' && (
                  <div className="flex items-center justify-between text-amber-400 text-xs">
                    <span>Còn nợ trả góp</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatVND(Math.max(0, netPayable - effectivePaidNow))}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-base font-bold text-white pt-1">
                  <span>Khách thanh toán ngay</span>
                  <span className="font-mono text-blue-400 tabular-nums">
                    {formatVND(effectivePaidNow)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 transition-colors disabled:opacity-60"
              >
                {submitting ? 'Đang xuất hóa đơn...' : 'Thanh toán & Xuất hóa đơn QR'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Recent POS Invoices */}
      <div className="bg-[#13171f] border border-white/[0.08] rounded p-4">
        <h3 className="font-display font-bold text-sm text-white mb-3">
          Lịch sử xuất hóa đơn bán hàng
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[10px] tracking-wider text-slate-400">
                <th className="py-2.5 pr-3">Mã HĐ</th>
                <th className="py-2.5 px-3">Thời gian</th>
                <th className="py-2.5 px-3">Khách hàng</th>
                <th className="py-2.5 px-3">Sản phẩm &amp; IMEI</th>
                <th className="py-2.5 px-3">Thanh toán</th>
                <th className="py-2.5 px-3 text-right">Tổng tiền</th>
                <th className="py-2.5 px-3">Trạng thái</th>
                <th className="py-2.5 pl-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs">
              {recentSales.map((inv) => (
                <tr key={inv.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <p className="font-mono font-bold text-white">{inv.code}</p>
                    {inv.staffName && (
                      <p className="text-[10px] text-slate-400">NV: {inv.staffName}</p>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDateTimeVN(inv.createdAtMs)}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="font-medium text-slate-100">{inv.customerName}</span>
                    <span className="text-slate-500 mx-1.5">·</span>
                    <span className="font-mono text-slate-400">{inv.customerPhone}</span>
                  </td>
                  <td className="py-2.5 px-3 max-w-xs">
                    <p className="text-slate-100 truncate">{inv.itemName}</p>
                    <p className="font-mono text-[11px] text-slate-400 truncate">
                      {inv.imei}
                      {inv.tradeInSummary ? ` · Thu cũ: ${inv.tradeInSummary}` : ''}
                    </p>
                  </td>
                  <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                    {inv.paymentMethod}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-white tabular-nums whitespace-nowrap">
                    {formatVND(inv.totalAmount)}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {inv.status === 'cancelled' ? (
                      <span className="text-[11px] font-medium text-red-400">Đã hủy / Hoàn</span>
                    ) : inv.status === 'partial' ? (
                      <span className="text-[11px] font-medium text-amber-400">Trả góp</span>
                    ) : (
                      <span className="text-[11px] font-medium text-emerald-400">Hoàn tất</span>
                    )}
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setReceiptInvoice(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-400 hover:bg-blue-500/10 rounded-[2px]"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Phiếu BH
                    </button>
                    {canCancelInvoice && inv.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => setRefundTarget(inv)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-400 bg-red-500/10 border border-red-500/25 hover:bg-red-500/20 rounded-[2px]"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Hủy &amp; Hoàn
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receipt & QR Warranty Modal */}
      {receiptInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-2 text-emerald-400 mb-2">
              <CheckCircle2 className="w-4 h-4" />
              <span className="text-xs font-semibold">Hóa đơn bán hàng &amp; Bảo hành điện tử</span>
            </div>
            <h3 className="font-display font-bold text-lg text-white">{store.name}</h3>
            <p className="text-xs text-slate-400">
              {receiptInvoice.branch} · Hotline: {store.phone}
            </p>

            <div className="my-4 p-4 bg-[#1a202c] border border-white/[0.08] rounded space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Mã hóa đơn:</span>
                <span className="font-mono font-bold text-white">{receiptInvoice.code}</span>
              </div>
              {receiptInvoice.staffName && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Nhân viên bán:</span>
                  <span className="text-slate-200">{receiptInvoice.staffName}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Khách hàng:</span>
                <span className="font-medium text-slate-100">
                  {receiptInvoice.customerName} ({receiptInvoice.customerPhone})
                </span>
              </div>

              {receiptInvoice.items && receiptInvoice.items.length > 0 ? (
                <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
                  <p className="font-mono text-[10px] text-slate-400">DANH SÁCH SẢN PHẨM</p>
                  {receiptInvoice.items.map((li, idx) => (
                    <div key={`${li.itemId}-${idx}`} className="flex justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-slate-100 font-medium truncate">
                          {li.name} <span className="font-mono text-slate-400">x{li.qty}</span>
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">{li.imei}</p>
                      </div>
                      <span className="font-mono text-slate-200 shrink-0 tabular-nums">
                        {formatVND(li.unitPrice * li.qty)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Thiết bị:</span>
                    <span className="font-medium text-slate-100 text-right">{receiptInvoice.itemName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Số IMEI / Serial:</span>
                    <span className="font-mono text-slate-200">{receiptInvoice.imei}</span>
                  </div>
                </>
              )}

              {(receiptInvoice.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between text-amber-400">
                  <span>Giảm giá:</span>
                  <span className="font-mono tabular-nums">
                    -{formatVND(receiptInvoice.discountAmount ?? 0)}
                  </span>
                </div>
              )}

              {(receiptInvoice.tradeInCredit ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Thu cũ ({receiptInvoice.tradeInSummary}):</span>
                  <span className="font-mono tabular-nums">
                    -{formatVND(receiptInvoice.tradeInCredit ?? 0)}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-white/[0.08] flex justify-between text-sm font-bold">
                <span className="text-white">Tổng thanh toán:</span>
                <span className="font-mono text-blue-400 tabular-nums">
                  {formatVND(receiptInvoice.totalAmount)}
                </span>
              </div>
              {receiptInvoice.debtAmount > 0 && (
                <div className="flex justify-between text-xs text-amber-400">
                  <span>Đã thanh toán / Còn nợ:</span>
                  <span className="font-mono tabular-nums">
                    {formatVND(receiptInvoice.paidAmount)} / {formatVND(receiptInvoice.debtAmount)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 p-3 bg-[#1a202c] border border-white/[0.08] rounded mb-5">
              <div className="w-14 h-14 bg-[#090b0e] border border-white/[0.08] rounded flex items-center justify-center text-white shrink-0">
                <QrCode className="w-9 h-9" />
              </div>
              <div className="text-xs text-slate-400">
                <p className="font-semibold text-white">Mã QR tra cứu bảo hành</p>
                <p className="mt-0.5">
                  Quét mã để kiểm tra thời hạn bảo hành điện tử theo IMEI {receiptInvoice.imei}.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
              >
                <Printer className="w-3.5 h-3.5" />
                In hóa đơn
              </button>
              <button
                type="button"
                onClick={() => setReceiptInvoice(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel & Refund Confirmation Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-sm w-full p-6">
            <h3 className="font-display font-bold text-base text-white">
              Xác nhận hủy hóa đơn &amp; hoàn tiền?
            </h3>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              Hóa đơn <span className="font-mono font-bold text-white">{refundTarget.code}</span> của{' '}
              <span className="text-slate-200 font-medium">{refundTarget.customerName}</span> sẽ được hoàn trả tồn kho, lập phiếu chi{' '}
              <span className="font-mono text-red-400 font-semibold">{formatVND(refundTarget.paidAmount)}</span> và giảm công nợ khách hàng.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={refunding}
                onClick={handleConfirmRefund}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-500 disabled:opacity-60"
              >
                {refunding ? 'Đang hoàn tiền...' : 'Xác nhận hủy & hoàn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
