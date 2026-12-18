import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Landmark,
  Pencil,
  RotateCcw,
  Search,
  Wallet,
  Wrench,
} from 'lucide-react';
import {
  type CashbookEntry,
  computeContractMetrics,
  type FinanceContract,
  formatCompactVND,
  formatTimeShort,
  formatVND,
  type FundAccount,
  type InventoryItem,
  type Invoice,
  isInPeriod,
  type PeriodFilter,
  PRODUCT_IMAGES,
  type RepairTicket,
  type RouteKey,
  type StoreConfig,
} from '../types';

interface DashboardV2Props {
  store: StoreConfig;
  selectedBranch: string;
  period: PeriodFilter;
  onPeriodChange: (period: PeriodFilter) => void;
  inventory: InventoryItem[];
  invoices: Invoice[];
  repairs: RepairTicket[];
  contracts: FinanceContract[];
  cashbook: CashbookEntry[];
  onNavigate: (route: RouteKey) => void;
  onQuickSellItem: (itemId: string) => void;
  onRecordShiftCheck: (actualCash: number, note: string) => Promise<void>;
  onAdjustFundBalance: (
    fundAccount: FundAccount,
    currentBalance: number,
    nextBalance: number,
    note: string,
  ) => Promise<void>;
  onOpenResetStore: () => void;
}

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  today: 'Hôm nay',
  yesterday: 'Hôm qua',
  '7d': '7 ngày qua',
  '30d': 'Tháng này',
};

export function DashboardV2({
  store,
  selectedBranch,
  period,
  onPeriodChange,
  inventory,
  invoices,
  repairs,
  contracts,
  cashbook,
  onNavigate,
  onQuickSellItem,
  onRecordShiftCheck,
  onAdjustFundBalance,
  onOpenResetStore,
}: DashboardV2Props) {
  const [chartTab, setChartTab] = useState<'revenue' | 'cashflow'>('revenue');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [imeiLookup, setImeiLookup] = useState('');
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftCashInput, setShiftCashInput] = useState('');
  const [shiftNote, setShiftNote] = useState('Chốt ca cuối ngày theo quy định');
  const [shiftSaving, setShiftSaving] = useState(false);

  const [fundEditOpen, setFundEditOpen] = useState(false);
  const [cashEditInput, setCashEditInput] = useState('');
  const [bankEditInput, setBankEditInput] = useState('');
  const [ewalletEditInput, setEwalletEditInput] = useState('');
  const [fundEditNote, setFundEditNote] = useState('Điều chỉnh số dư quỹ thực tế');
  const [fundSaving, setFundSaving] = useState(false);

  const branchMatch = (b: string) => selectedBranch === 'all' || b === selectedBranch;

  const filteredInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          branchMatch(inv.branch) &&
          inv.status !== 'cancelled' &&
          isInPeriod(inv.createdAtMs, period),
      ),
    [invoices, selectedBranch, period],
  );

  const filteredRepairs = useMemo(
    () => repairs.filter((rep) => branchMatch(rep.branch)),
    [repairs, selectedBranch],
  );

  const filteredCashbook = useMemo(
    () =>
      cashbook.filter(
        (tx) => branchMatch(tx.branch) && isInPeriod(tx.createdAtMs, period),
      ),
    [cashbook, selectedBranch, period],
  );

  const allBranchCashbook = useMemo(
    () => cashbook.filter((tx) => branchMatch(tx.branch)),
    [cashbook, selectedBranch],
  );

  const filteredContracts = useMemo(
    () => contracts.filter((ct) => branchMatch(ct.branch)),
    [contracts, selectedBranch],
  );

  const filteredInventory = useMemo(
    () => inventory.filter((it) => branchMatch(it.branch)),
    [inventory, selectedBranch],
  );

  const salesRevenue = filteredInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
  const salesCost = filteredInvoices.reduce((sum, inv) => sum + inv.costAmount, 0);

  const returnedRepairRevenue = filteredRepairs
    .filter((r) => r.status === 'returned' && isInPeriod(r.updatedAtMs, period))
    .reduce((sum, r) => sum + r.totalCost, 0);
  const returnedRepairParts = filteredRepairs
    .filter((r) => r.status === 'returned' && isInPeriod(r.updatedAtMs, period))
    .reduce((sum, r) => sum + r.partsCost, 0);

  const totalRevenue = salesRevenue + returnedRepairRevenue;
  const grossProfit = salesRevenue - salesCost + (returnedRepairRevenue - returnedRepairParts);
  const operatingExpenses = filteredCashbook
    .filter(
      (tx) =>
        tx.txType === 'chi' &&
        tx.category !== 'Giải ngân cầm đồ' &&
        tx.category !== 'Điều chỉnh số dư quỹ',
    )
    .reduce((sum, tx) => sum + tx.amount, 0);
  const netProfit = grossProfit - operatingExpenses;
  const profitMargin = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : 0;

  const fundBalances = useMemo(() => {
    const base = store.openingFunds
      ? { ...store.openingFunds }
      : { cash: 42_500_000, bank: 118_400_000, ewallet: 14_200_000 };
    for (const tx of allBranchCashbook) {
      const delta = tx.txType === 'thu' ? tx.amount : -tx.amount;
      base[tx.fundAccount] += delta;
    }
    return base;
  }, [allBranchCashbook, store.openingFunds]);

  const totalFunds = fundBalances.cash + fundBalances.bank + fundBalances.ewallet;

  const activeContracts = filteredContracts.filter((c) => c.status !== 'settled');
  const overdueContracts = filteredContracts.filter((c) => computeContractMetrics(c).isAutoOverdue);
  const activePrincipal = activeContracts.reduce(
    (sum, c) => sum + Math.max(0, c.principalAmount - c.paidAmount),
    0,
  );

  const repairCounts = useMemo(() => {
    const counts = { received: 0, repairing: 0, waiting_pickup: 0, returned: 0 };
    for (const r of filteredRepairs) {
      counts[r.status] += 1;
    }
    return counts;
  }, [filteredRepairs]);

  const chartSeries = useMemo(() => {
    if (period === 'today' || period === 'yesterday') {
      const slots = [
        { label: '08-10h', startH: 8, endH: 10 },
        { label: '10-12h', startH: 10, endH: 12 },
        { label: '12-14h', startH: 12, endH: 14 },
        { label: '14-16h', startH: 14, endH: 16 },
        { label: '16-18h', startH: 16, endH: 18 },
        { label: '18-22h', startH: 18, endH: 23 },
      ];
      return slots.map((slot) => {
        const invInSlot = filteredInvoices.filter((inv) => {
          const h = new Date(inv.createdAtMs).getHours();
          return h >= slot.startH && h < slot.endH;
        });
        const txInSlot = filteredCashbook.filter((tx) => {
          const h = new Date(tx.createdAtMs).getHours();
          return h >= slot.startH && h < slot.endH;
        });
        const rev = invInSlot.reduce((s, i) => s + i.totalAmount, 0);
        const profit = invInSlot.reduce((s, i) => s + (i.totalAmount - i.costAmount), 0);
        const thu = txInSlot.filter((t) => t.txType === 'thu').reduce((s, t) => s + t.amount, 0);
        const chi = txInSlot.filter((t) => t.txType === 'chi').reduce((s, t) => s + t.amount, 0);
        return {
          label: slot.label,
          primary: chartTab === 'revenue' ? rev : thu,
          secondary: chartTab === 'revenue' ? profit : chi,
          count: chartTab === 'revenue' ? invInSlot.length : txInSlot.length,
        };
      });
    }

    const daysCount = period === '7d' ? 7 : 6;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 86_400_000;

    return Array.from({ length: daysCount }, (_, idx) => {
      const offset = daysCount - 1 - idx;
      const dayStart = startOfToday - offset * dayMs;
      const dayEnd = dayStart + dayMs;
      const d = new Date(dayStart);
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      const invs = filteredInvoices.filter((i) => i.createdAtMs >= dayStart && i.createdAtMs < dayEnd);
      const txs = filteredCashbook.filter((t) => t.createdAtMs >= dayStart && t.createdAtMs < dayEnd);
      const rev = invs.reduce((s, i) => s + i.totalAmount, 0);
      const profit = invs.reduce((s, i) => s + (i.totalAmount - i.costAmount), 0);
      const thu = txs.filter((t) => t.txType === 'thu').reduce((s, t) => s + t.amount, 0);
      const chi = txs.filter((t) => t.txType === 'chi').reduce((s, t) => s + t.amount, 0);
      return {
        label,
        primary: chartTab === 'revenue' ? rev : thu,
        secondary: chartTab === 'revenue' ? profit : chi,
        count: chartTab === 'revenue' ? invs.length : txs.length,
      };
    });
  }, [period, filteredInvoices, filteredCashbook, chartTab]);

  const maxChartVal = Math.max(
    1_000_000,
    ...chartSeries.map((s) => Math.max(s.primary, s.secondary)),
  );

  const lookupResults = useMemo(() => {
    const q = imeiLookup.trim().toLowerCase();
    if (!q) return [];
    const invMatches = inventory
      .filter(
        (it) =>
          it.imei.toLowerCase().includes(q) ||
          it.name.toLowerCase().includes(q) ||
          it.sku.toLowerCase().includes(q),
      )
      .slice(0, 3)
      .map((it) => ({
        kind: 'Kho IMEI',
        title: it.name,
        sub: `${it.imei} · ${it.branch}`,
        meta:
          it.status === 'in_stock'
            ? `Còn hàng (${formatVND(it.sellPrice)})`
            : it.status === 'sold'
              ? 'Đã bán (Còn BH)'
              : it.status === 'pawned'
                ? 'Đang cầm đồ'
                : 'Đang sửa chữa',
        route: 'inventory' as RouteKey,
      }));

    const repMatches = repairs
      .filter(
        (r) =>
          r.imei.toLowerCase().includes(q) ||
          r.customerPhone.toLowerCase().includes(q) ||
          r.code.toLowerCase().includes(q),
      )
      .slice(0, 3)
      .map((r) => ({
        kind: 'Sửa chữa',
        title: `${r.code} · ${r.deviceName}`,
        sub: `${r.customerName} (${r.customerPhone})`,
        meta:
          r.status === 'received'
            ? 'Tiếp nhận'
            : r.status === 'repairing'
              ? 'Đang sửa'
              : r.status === 'waiting_pickup'
                ? 'Chờ khách lấy'
                : 'Đã trả máy',
        route: 'repairs' as RouteKey,
      }));

    const invoiceMatches = invoices
      .filter(
        (inv) =>
          inv.status !== 'cancelled' &&
          (inv.imei.toLowerCase().includes(q) ||
            inv.code.toLowerCase().includes(q) ||
            inv.customerPhone.toLowerCase().includes(q)),
      )
      .slice(0, 3)
      .map((inv) => {
        const matchedInv = inventory.find((it) => it.imei === inv.imei);
        const warrantyMonths = matchedInv?.warrantyMonths ?? 12;
        const expDate = new Date(inv.createdAtMs);
        expDate.setMonth(expDate.getMonth() + warrantyMonths);
        const isExpired = Date.now() > expDate.getTime();
        const expStr = `${String(expDate.getMonth() + 1).padStart(2, '0')}/${expDate.getFullYear()}`;
        return {
          kind: 'Bảo hành HĐ',
          title: `${inv.code} · ${inv.itemName}`,
          sub: `${inv.customerName} (${inv.customerPhone}) · IMEI ${inv.imei}`,
          meta: isExpired ? `Hết hạn BH (${expStr})` : `Còn BH đến ${expStr}`,
          route: 'pos' as RouteKey,
        };
      });

    return [...invoiceMatches, ...invMatches, ...repMatches].slice(0, 5);
  }, [imeiLookup, inventory, invoices, repairs]);

  const inStockItems = useMemo(
    () => filteredInventory.filter((it) => it.status === 'in_stock' && it.quantity > 0).slice(0, 4),
    [filteredInventory],
  );

  const recentInvoices = useMemo(
    () =>
      [...invoices]
        .filter((i) => branchMatch(i.branch))
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .slice(0, 4),
    [invoices, selectedBranch],
  );

  const handleShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(shiftCashInput.replace(/[^\d]/g, ''));
    if (Number.isNaN(parsed)) return;
    setShiftSaving(true);
    try {
      await onRecordShiftCheck(parsed, shiftNote);
      setShiftModalOpen(false);
    } finally {
      setShiftSaving(false);
    }
  };

  const openFundEditModal = () => {
    setCashEditInput(String(Math.max(0, Math.round(fundBalances.cash))));
    setBankEditInput(String(Math.max(0, Math.round(fundBalances.bank))));
    setEwalletEditInput(String(Math.max(0, Math.round(fundBalances.ewallet))));
    setFundEditNote('Điều chỉnh số dư quỹ thực tế');
    setFundEditOpen(true);
  };

  const handleFundEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextCash = Math.max(0, Math.round(Number(cashEditInput) || 0));
    const nextBank = Math.max(0, Math.round(Number(bankEditInput) || 0));
    const nextEwallet = Math.max(0, Math.round(Number(ewalletEditInput) || 0));

    setFundSaving(true);
    try {
      if (nextCash !== Math.round(fundBalances.cash)) {
        await onAdjustFundBalance('cash', Math.round(fundBalances.cash), nextCash, fundEditNote);
      }
      if (nextBank !== Math.round(fundBalances.bank)) {
        await onAdjustFundBalance('bank', Math.round(fundBalances.bank), nextBank, fundEditNote);
      }
      if (nextEwallet !== Math.round(fundBalances.ewallet)) {
        await onAdjustFundBalance(
          'ewallet',
          Math.round(fundBalances.ewallet),
          nextEwallet,
          fundEditNote,
        );
      }
      setFundEditOpen(false);
    } finally {
      setFundSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Dashboard Quick Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex md:hidden flex-1 items-center gap-0.5 p-0.5 bg-[#13171f] border border-white/[0.08] rounded overflow-x-auto">
          {(['today', 'yesterday', '7d', '30d'] as PeriodFilter[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPeriodChange(p)}
              className={`flex-1 px-3 py-1.5 text-[11px] font-mono rounded-[2px] whitespace-nowrap transition-colors ${
                period === p ? 'bg-[#2563eb] text-white font-bold' : 'text-slate-400'
              }`}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>

        <span className="hidden md:inline font-mono text-[11px] text-slate-400">
          {store.name} · {selectedBranch === 'all' ? 'Tất cả chi nhánh' : selectedBranch}
        </span>

        <button
          type="button"
          onClick={onOpenResetStore}
          className="h-8 px-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-red-300 bg-red-500/10 border border-red-500/30 rounded hover:bg-red-500/20 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset dữ liệu cửa hàng
        </button>
      </div>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
            <span>Doanh thu thuần · {PERIOD_LABELS[period]}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          </div>
          <p className="mt-2 font-mono font-bold text-[22px] text-white tabular-nums tracking-tight">
            {formatVND(totalRevenue)}
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
            <span className={`font-semibold ${totalRevenue > 0 ? 'text-emerald-400' : 'text-slate-400'}`}>
              {totalRevenue > 0 ? '+12.4%' : '0%'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{filteredInvoices.length} hóa đơn bán</span>
          </div>
        </div>

        <div className="bg-[#13171f] border border-white/[0.08] rounded p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
            <span>Lợi nhuận ròng ước tính</span>
            {netProfit >= 0 ? (
              <ArrowUpRight className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5 text-red-400 shrink-0" />
            )}
          </div>
          <p className="mt-2 font-mono font-bold text-[22px] text-white tabular-nums tracking-tight">
            {formatVND(netProfit)}
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
            <span className="font-semibold text-blue-400">Biên ròng {profitMargin}%</span>
            <span aria-hidden="true">·</span>
            <span>Lãi gộp {formatCompactVND(grossProfit)}</span>
          </div>
        </div>

        <div className="bg-[#13171f] border border-white/[0.08] rounded p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
            <span>Tổng quỹ tiền mặt &amp; NH</span>
            <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <p className="mt-2 font-mono font-bold text-[22px] text-white tabular-nums tracking-tight">
            {formatVND(totalFunds)}
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
            <span>Tiền mặt {formatCompactVND(fundBalances.cash)}</span>
            <span aria-hidden="true">·</span>
            <span>NH {formatCompactVND(fundBalances.bank)}</span>
          </div>
        </div>

        <div className="bg-[#13171f] border border-white/[0.08] rounded p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
            <span>Cầm đồ &amp; Trả góp đang chạy</span>
            <Landmark className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          </div>
          <p className="mt-2 font-mono font-bold text-[22px] text-white tabular-nums tracking-tight">
            {formatVND(activePrincipal)}
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
            <span>{activeContracts.length} hợp đồng</span>
            <span aria-hidden="true">·</span>
            <span className={overdueContracts.length > 0 ? 'font-semibold text-red-400' : 'text-slate-400'}>
              {overdueContracts.length} quá hạn lãi
            </span>
          </div>
        </div>
      </section>

      {/* Mid Row: Revenue Chart (2/3) + Funds & Shift Closing (1/3) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-8 bg-[#13171f] border border-white/[0.08] rounded p-4 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
            <div>
              <h2 className="font-display font-bold text-sm text-white">
                Biểu đồ kinh doanh &amp; dòng tiền
              </h2>
              <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                Phân tích theo {PERIOD_LABELS[period].toLowerCase()} · {selectedBranch === 'all' ? 'Toàn hệ thống' : selectedBranch}
              </p>
            </div>

            <div className="flex items-center gap-0.5 p-0.5 bg-[#0c0e12] border border-white/[0.08] rounded">
              <button
                type="button"
                onClick={() => setChartTab('revenue')}
                className={`px-3 py-1 text-[11px] font-mono rounded-[2px] transition-colors whitespace-nowrap ${
                  chartTab === 'revenue'
                    ? 'bg-[#2563eb] text-white font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Doanh thu &amp; Lãi
              </button>
              <button
                type="button"
                onClick={() => setChartTab('cashflow')}
                className={`px-3 py-1 text-[11px] font-mono rounded-[2px] transition-colors whitespace-nowrap ${
                  chartTab === 'cashflow'
                    ? 'bg-[#2563eb] text-white font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Thu &amp; Chi quỹ
              </button>
            </div>
          </div>

          {/* Interactive Bar Chart */}
          <div className="relative pt-4">
            <div className="grid grid-cols-6 gap-4 items-end h-36 pt-5 pb-2 border-b border-dashed border-white/[0.08]">
              {chartSeries.map((slot, idx) => {
                const h1 = Math.max(4, Math.round((slot.primary / maxChartVal) * 104));
                const h2 = Math.max(4, Math.round((slot.secondary / maxChartVal) * 104));
                const isHovered = hoveredIdx === idx;

                return (
                  <div
                    key={slot.label}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="relative flex flex-col items-center justify-end h-full cursor-pointer"
                  >
                    {isHovered && (
                      <div className="absolute -top-3 z-20 bg-[#090b0e] border border-white/15 text-white rounded px-2.5 py-1.5 text-[11px] whitespace-nowrap pointer-events-none shadow-lg">
                        <p className="font-mono text-slate-300 mb-0.5">{slot.label} · {slot.count} GD</p>
                        <p className="font-mono tabular-nums">
                          {chartTab === 'revenue' ? 'DT: ' : 'Thu: '}
                          {formatCompactVND(slot.primary)}
                        </p>
                        <p className="font-mono tabular-nums text-emerald-400">
                          {chartTab === 'revenue' ? 'Lãi: ' : 'Chi: '}
                          {formatCompactVND(slot.secondary)}
                        </p>
                      </div>
                    )}

                    <div className="flex items-end gap-1.5 w-full justify-center">
                      <div
                        style={{ height: `${h1}px` }}
                        className={`w-3.5 sm:w-5 rounded-t-[2px] transition-opacity ${
                          chartTab === 'revenue' ? 'bg-[#2563eb]' : 'bg-emerald-500'
                        } ${isHovered ? 'opacity-100' : 'opacity-90'}`}
                      />
                      <div
                        style={{ height: `${h2}px` }}
                        className={`w-2.5 sm:w-3.5 rounded-t-[2px] transition-opacity ${
                          chartTab === 'revenue' ? 'bg-emerald-500' : 'bg-amber-500'
                        } ${isHovered ? 'opacity-100' : 'opacity-85'}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-6 gap-4 pt-2">
              {chartSeries.map((slot) => (
                <span
                  key={slot.label}
                  className="text-center text-[11px] font-mono text-slate-400 tabular-nums"
                >
                  {slot.label}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-400">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 ${chartTab === 'revenue' ? 'bg-[#2563eb]' : 'bg-emerald-500'}`} />
                {chartTab === 'revenue' ? 'Doanh thu bán & sửa' : 'Tổng thu'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 ${chartTab === 'revenue' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {chartTab === 'revenue' ? 'Lợi nhuận gộp' : 'Tổng chi'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 font-medium text-blue-400 hover:text-blue-300"
            >
              Xem báo cáo chi tiết
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Fund Breakdown & Shift Closing */}
        <div className="xl:col-span-4 bg-[#13171f] border border-white/[0.08] rounded p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
              <h2 className="font-display font-bold text-sm text-white">
                Số dư các quỹ tiền
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openFundEditModal}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-400 bg-[#2563eb]/10 border border-[#2563eb]/30 rounded-[2px] hover:bg-[#2563eb]/20 whitespace-nowrap"
                >
                  <Pencil className="w-3 h-3" />
                  Sửa số dư
                </button>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums hidden sm:inline">
                  Chốt ca {store.shiftCloseTime}
                </span>
              </div>
            </div>

            <div className="divide-y divide-white/[0.08] mt-1">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-100">Tiền mặt tại quầy</p>
                  <p className="text-[11px] text-slate-400">Két thu ngân chính</p>
                </div>
                <div className="flex items-center gap-2">
                  <p className="font-mono font-bold text-[13px] text-white tabular-nums">
                    {formatVND(fundBalances.cash)}
                  </p>
                  <button
                    type="button"
                    onClick={openFundEditModal}
                    aria-label="Sửa số dư tiền mặt"
                    title="Chỉnh sửa số dư quỹ"
                    className="p-1 text-slate-500 hover:text-blue-400 rounded-[2px]"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-100">Tài khoản ngân hàng</p>
                  <p className="text-[11px] text-slate-400">Vietcombank · MBBank POS</p>
                </div>
                <div className="flex items-center gap-2">
                  <p className="font-mono font-bold text-[13px] text-white tabular-nums">
                    {formatVND(fundBalances.bank)}
                  </p>
                  <button
                    type="button"
                    onClick={openFundEditModal}
                    aria-label="Sửa số dư ngân hàng"
                    title="Chỉnh sửa số dư quỹ"
                    className="p-1 text-slate-500 hover:text-blue-400 rounded-[2px]"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-100">Ví điện tử &amp; QR</p>
                  <p className="text-[11px] text-slate-400">MoMo · VNPay · Trả góp</p>
                </div>
                <div className="flex items-center gap-2">
                  <p className="font-mono font-bold text-[13px] text-white tabular-nums">
                    {formatVND(fundBalances.ewallet)}
                  </p>
                  <button
                    type="button"
                    onClick={openFundEditModal}
                    aria-label="Sửa số dư ví điện tử"
                    title="Chỉnh sửa số dư quỹ"
                    className="p-1 text-slate-500 hover:text-blue-400 rounded-[2px]"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-white/[0.08] flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShiftCashInput(String(fundBalances.cash));
                setShiftModalOpen(true);
              }}
              className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-[#1a202c] border border-white/[0.08] rounded hover:border-white/20 transition-colors whitespace-nowrap"
            >
              Chốt ca kiểm quỹ
            </button>
            <button
              type="button"
              onClick={() => onNavigate('cashbook')}
              className="px-3 py-2 text-xs font-medium text-slate-400 border border-white/[0.08] rounded hover:text-white transition-colors whitespace-nowrap"
            >
              Sổ quỹ
            </button>
          </div>
        </div>
      </section>

      {/* Lower Row: Repairs & Quick IMEI Lookup (4 cols) + Recent Invoices (8 cols) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-4 bg-[#13171f] border border-white/[0.08] rounded p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08] mb-3">
              <h2 className="font-display font-bold text-sm text-white">
                Sửa chữa &amp; Tra cứu IMEI
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('repairs')}
                className="text-[11px] font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                Mở bàn sửa chữa
              </button>
            </div>

            <div className="relative mb-3">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={imeiLookup}
                onChange={(e) => setImeiLookup(e.target.value)}
                placeholder="Nhập IMEI, mã phiếu SC hoặc SĐT..."
                className="w-full h-9 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
              />
            </div>

            {imeiLookup.trim() !== '' ? (
              <div className="divide-y divide-white/[0.08] bg-[#1a202c] border border-white/[0.08] rounded mb-3">
                {lookupResults.length === 0 ? (
                  <p className="p-3 text-xs text-slate-400">
                    Không tìm thấy thiết bị hoặc phiếu khớp &ldquo;{imeiLookup}&rdquo;.
                  </p>
                ) : (
                  lookupResults.map((res, idx) => (
                    <button
                      key={`${res.title}-${idx}`}
                      type="button"
                      onClick={() => onNavigate(res.route)}
                      className="w-full text-left px-3 py-2 hover:bg-white/[0.04] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{res.title}</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {res.kind} · {res.sub}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-blue-400 whitespace-nowrap shrink-0">
                        {res.meta}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => onNavigate('repairs')}
                  className="p-2.5 text-left bg-[#1a202c] border border-white/[0.08] rounded hover:border-white/20 transition-colors"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Tiếp nhận mới</span>
                    <Clock className="w-3 h-3 text-slate-400" />
                  </div>
                  <p className="mt-1 font-mono font-bold text-lg text-white tabular-nums">
                    {repairCounts.received}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('repairs')}
                  className="p-2.5 text-left bg-[#1a202c] border border-white/[0.08] rounded hover:border-white/20 transition-colors"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Đang xử lý</span>
                    <Wrench className="w-3 h-3 text-amber-400" />
                  </div>
                  <p className="mt-1 font-mono font-bold text-lg text-amber-400 tabular-nums">
                    {repairCounts.repairing}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('repairs')}
                  className="p-2.5 text-left bg-[#1a202c] border border-white/[0.08] rounded hover:border-white/20 transition-colors"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Chờ khách lấy</span>
                    <AlertCircle className="w-3 h-3 text-blue-400" />
                  </div>
                  <p className="mt-1 font-mono font-bold text-lg text-blue-400 tabular-nums">
                    {repairCounts.waiting_pickup}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('repairs')}
                  className="p-2.5 text-left bg-[#1a202c] border border-white/[0.08] rounded hover:border-white/20 transition-colors"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Đã trả máy</span>
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  </div>
                  <p className="mt-1 font-mono font-bold text-lg text-emerald-400 tabular-nums">
                    {repairCounts.returned}
                  </p>
                </button>
              </div>
            )}
          </div>

          <div className="pt-2.5 border-t border-white/[0.08] flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Kho hiện có{' '}
              {filteredInventory
                .filter((i) => i.status === 'in_stock' && i.quantity > 0)
                .reduce((sum, i) => sum + i.quantity, 0)}{' '}
              máy sẵn sàng bán
            </span>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="font-medium text-blue-400 hover:text-blue-300"
            >
              Xem kho IMEI
            </button>
          </div>
        </div>

        {/* Recent Invoices Table */}
        <div className="xl:col-span-8 bg-[#13171f] border border-white/[0.08] rounded p-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08] mb-2">
            <h2 className="font-display font-bold text-sm text-white">
              Hóa đơn bán hàng gần đây
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="text-[11px] font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              Bán hàng POS
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] font-mono text-[10px] tracking-wider text-slate-400">
                  <th className="py-2 pr-3">Mã HĐ / Giờ</th>
                  <th className="py-2 px-3">Khách hàng</th>
                  <th className="py-2 px-3">Thiết bị &amp; IMEI</th>
                  <th className="py-2 px-3 text-right">Tổng tiền</th>
                  <th className="py-2 pl-3 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-xs">
                {recentInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                      {selectedBranch === 'all'
                        ? 'Chưa có hóa đơn bán hàng nào.'
                        : 'Chưa có hóa đơn bán hàng nào tại chi nhánh này.'}
                    </td>
                  </tr>
                ) : (
                  recentInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        <p className="font-mono font-bold text-white">{inv.code}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">{formatTimeShort(inv.createdAtMs)}</p>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <p className="font-medium text-slate-100">{inv.customerName}</p>
                        <p className="text-[11px] text-slate-400 font-mono tabular-nums">{inv.customerPhone}</p>
                      </td>
                      <td className="py-2 px-3 max-w-[220px]">
                        <p className="text-slate-100 truncate">{inv.itemName}</p>
                        <p className="text-[11px] text-slate-400 font-mono truncate">{inv.imei}</p>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap font-mono font-bold text-white tabular-nums">
                        {formatVND(inv.totalAmount)}
                      </td>
                      <td className="py-2 pl-3 text-right whitespace-nowrap">
                        {inv.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-emerald-500/12 text-emerald-400 text-[11px] font-medium">
                            <CheckCircle2 className="w-3 h-3" />
                            Hoàn tất
                          </span>
                        ) : inv.status === 'partial' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-amber-500/12 text-amber-400 text-[11px] font-medium">
                            <Clock className="w-3 h-3" />
                            Trả góp
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-red-400">Đã hủy</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Bottom Ready-to-Sell IMEI Showcase */}
      <section className="bg-[#13171f] border border-white/[0.08] rounded p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="font-display font-bold text-sm text-white">
              Máy sẵn kho nổi bật
            </h2>
            <span className="text-[11px] text-slate-400">
              Chọn máy để chuyển nhanh sang màn hình thu ngân POS
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="text-[11px] font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
          >
            Quản lý toàn bộ kho
          </button>
        </div>

        {inStockItems.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Kho chi nhánh hiện chưa có sản phẩm khả dụng.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {inStockItems.map((item) => {
              const imgSrc = PRODUCT_IMAGES[item.imageKey] || PRODUCT_IMAGES.phone;
              return (
                <div
                  key={item.id}
                  className="bg-[#1a202c] border border-white/[0.08] rounded p-3 flex flex-col justify-between hover:border-white/20 transition-colors"
                >
                  <div className="flex items-start gap-2.5">
                    <img
                      src={imgSrc}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded object-cover bg-black border border-white/[0.08] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-slate-400 truncate">
                        {item.brand} · {item.branch}
                      </p>
                      <h3 className="text-xs font-semibold text-white line-clamp-2 mt-0.5 leading-snug">
                        {item.name}
                      </h3>
                      <p className="font-mono text-[10px] text-slate-400 mt-1 truncate">
                        IMEI: {item.imei} · SL: {item.quantity}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-dashed border-white/[0.08] flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[13px] text-blue-400 tabular-nums">
                      {formatVND(item.sellPrice)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onQuickSellItem(item.id)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#2563eb] rounded-[2px] hover:bg-blue-500 transition-colors whitespace-nowrap"
                    >
                      Bán ngay
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Shift Closing Modal */}
      {shiftModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Chốt ca kiểm quỹ cuối ngày
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Đối chiếu tiền mặt thực tế tại két với sổ sách hệ thống ({store.shiftCloseTime}).
            </p>

            <form onSubmit={handleShiftSubmit} className="mt-4 space-y-4">
              <div className="p-3 bg-[#1a202c] border border-white/[0.08] rounded flex items-center justify-between text-sm">
                <span className="text-slate-300">Tiền mặt trên hệ thống</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {formatVND(fundBalances.cash)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Tiền mặt kiểm đếm thực tế (VNĐ)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={shiftCashInput}
                  onChange={(e) => setShiftCashInput(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Ghi chú bàn giao ca
                </label>
                <input
                  type="text"
                  required
                  value={shiftNote}
                  onChange={(e) => setShiftNote(e.target.value)}
                  className="w-full h-10 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShiftModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={shiftSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                >
                  {shiftSaving ? 'Đang lưu...' : 'Xác nhận chốt ca'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Fund Balances Modal */}
      {fundEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Chỉnh sửa số dư các quỹ tiền
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Nhập số dư thực tế mới; hệ thống sẽ tự động tạo phiếu điều chỉnh trong Sổ quỹ để khớp số dư.
            </p>

            <form onSubmit={handleFundEditSubmit} className="mt-4 space-y-3.5">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="font-medium text-slate-300">Tiền mặt tại quầy (VNĐ)</label>
                  <span className="font-mono text-slate-400">Hiện tại: {formatVND(fundBalances.cash)}</span>
                </div>
                <input
                  type="number"
                  required
                  min={0}
                  value={cashEditInput}
                  onChange={(e) => setCashEditInput(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono font-bold text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="font-medium text-slate-300">Tài khoản ngân hàng (VNĐ)</label>
                  <span className="font-mono text-slate-400">Hiện tại: {formatVND(fundBalances.bank)}</span>
                </div>
                <input
                  type="number"
                  required
                  min={0}
                  value={bankEditInput}
                  onChange={(e) => setBankEditInput(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono font-bold text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="font-medium text-slate-300">Ví điện tử &amp; QR (VNĐ)</label>
                  <span className="font-mono text-slate-400">Hiện tại: {formatVND(fundBalances.ewallet)}</span>
                </div>
                <input
                  type="number"
                  required
                  min={0}
                  value={ewalletEditInput}
                  onChange={(e) => setEwalletEditInput(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono font-bold text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Lý do điều chỉnh
                </label>
                <input
                  type="text"
                  required
                  value={fundEditNote}
                  onChange={(e) => setFundEditNote(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setFundEditOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={fundSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                >
                  {fundSaving ? 'Đang cập nhật...' : 'Lưu số dư mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
