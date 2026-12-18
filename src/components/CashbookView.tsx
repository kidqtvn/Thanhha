import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Search } from 'lucide-react';
import type { CreateCashbookInput } from '../hooks/useStoreData';
import {
  type CashbookEntry,
  type CashbookTxType,
  formatDateTimeVN,
  formatVND,
  type FundAccount,
  isInPeriod,
  type PeriodFilter,
  type StoreConfig,
} from '../types';

interface CashbookViewProps {
  store: StoreConfig;
  selectedBranch: string;
  period: PeriodFilter;
  cashbook: CashbookEntry[];
  activeStaffName?: string;
  onAddEntry: (input: CreateCashbookInput) => Promise<void>;
}

const FUND_LABELS: Record<FundAccount, string> = {
  cash: 'Tiền mặt',
  bank: 'Ngân hàng',
  ewallet: 'Ví điện tử',
};

export function CashbookView({
  store,
  selectedBranch,
  period,
  cashbook,
  activeStaffName,
  onAddEntry,
}: CashbookViewProps) {
  const [txFilter, setTxFilter] = useState<'all' | CashbookTxType>('all');
  const [fundFilter, setFundFilter] = useState<'all' | FundAccount>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [txType, setTxType] = useState<CashbookTxType>('thu');
  const [category, setCategory] = useState('Thu nhập khác');
  const [fundAccount, setFundAccount] = useState<FundAccount>('cash');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [branch, setBranch] = useState(store.branches[0] || 'CN Quận 1');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...cashbook]
      .filter((tx) => {
        if (selectedBranch !== 'all' && tx.branch !== selectedBranch) return false;
        if (!isInPeriod(tx.createdAtMs, period)) return false;
        if (txFilter !== 'all' && tx.txType !== txFilter) return false;
        if (fundFilter !== 'all' && tx.fundAccount !== fundFilter) return false;
        if (!q) return true;
        return (
          tx.code.toLowerCase().includes(q) ||
          tx.note.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.refCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [cashbook, selectedBranch, period, txFilter, fundFilter, search]);

  const totalThu = filtered
    .filter((t) => t.txType === 'thu')
    .reduce((s, t) => s + t.amount, 0);
  const totalChi = filtered
    .filter((t) => t.txType === 'chi')
    .reduce((s, t) => s + t.amount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddEntry({
        txType,
        category,
        fundAccount,
        amount: Number(amount) || 0,
        note,
        branch,
        staffName: activeStaffName,
      });
      setModalOpen(false);
      setAmount('');
      setNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-4">
          <p className="font-mono text-[11px] text-slate-400">Tổng thu trong kỳ</p>
          <p className="mt-1.5 font-mono font-bold text-xl text-emerald-400 tabular-nums">
            +{formatVND(totalThu)}
          </p>
        </div>
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-4">
          <p className="font-mono text-[11px] text-slate-400">Tổng chi trong kỳ</p>
          <p className="mt-1.5 font-mono font-bold text-xl text-red-400 tabular-nums">
            -{formatVND(totalChi)}
          </p>
        </div>
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-4">
          <p className="font-mono text-[11px] text-slate-400">Chênh lệch Thu - Chi</p>
          <p className="mt-1.5 font-mono font-bold text-xl text-white tabular-nums">
            {formatVND(totalThu - totalChi)}
          </p>
        </div>
      </div>

      <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã phiếu, nội dung..."
              className="w-full h-9 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
            />
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#0c0e12] border border-white/[0.08] rounded">
            {(['all', 'thu', 'chi'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTxFilter(t)}
                className={`px-3 py-1.5 text-[11px] font-mono rounded-[2px] whitespace-nowrap ${
                  txFilter === t ? 'bg-[#2563eb] text-white font-bold' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'thu' ? 'Phiếu thu' : 'Phiếu chi'}
              </button>
            ))}
          </div>

          <select
            value={fundFilter}
            onChange={(e) => setFundFilter(e.target.value as 'all' | FundAccount)}
            className="h-9 px-3 text-xs font-medium text-slate-100 bg-[#1a202c] border border-white/[0.08] rounded"
          >
            <option value="all">Mọi tài khoản quỹ</option>
            <option value="cash">Tiền mặt</option>
            <option value="bank">Ngân hàng</option>
            <option value="ewallet">Ví điện tử</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Lập phiếu thu / chi
        </button>
      </div>

      <div className="bg-[#13171f] border border-white/[0.08] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#090b0e] font-mono text-[10px] tracking-wider text-slate-400">
                <th className="py-3 px-4">Mã phiếu</th>
                <th className="py-3 px-3">Thời gian</th>
                <th className="py-3 px-3">Loại / Hạng mục</th>
                <th className="py-3 px-3">Quỹ tiền</th>
                <th className="py-3 px-3">Diễn giải</th>
                <th className="py-3 px-4 text-right">Số tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                    Chưa có giao dịch thu chi nào trong khoảng thời gian đã chọn.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono font-bold text-white">{tx.code}</p>
                      <p className="text-[11px] font-mono text-slate-500">{tx.refCode}</p>
                    </td>
                    <td className="py-3 px-3 text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateTimeVN(tx.createdAtMs)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {tx.txType === 'thu' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          Thu · {tx.category}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-red-400">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Chi · {tx.category}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                      {FUND_LABELS[tx.fundAccount]} · {tx.branch}
                    </td>
                    <td className="py-3 px-3 text-slate-200 max-w-md">
                      <p className="truncate">{tx.note}</p>
                      {tx.staffName && (
                        <p className="text-[10px] text-slate-400">NV: {tx.staffName}</p>
                      )}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        tx.txType === 'thu' ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {tx.txType === 'thu' ? '+' : '-'}
                      {formatVND(tx.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Lập phiếu thu / chi quỹ
            </h3>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTxType('thu');
                    setCategory('Thu nhập khác');
                  }}
                  className={`h-9 text-xs font-semibold rounded border ${
                    txType === 'thu'
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-[#1a202c] text-slate-300 border-white/[0.08]'
                  }`}
                >
                  Phiếu Thu (+)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTxType('chi');
                    setCategory('Chi phí vận hành');
                  }}
                  className={`h-9 text-xs font-semibold rounded border ${
                    txType === 'chi'
                      ? 'bg-red-600 text-white border-red-500'
                      : 'bg-[#1a202c] text-slate-300 border-white/[0.08]'
                  }`}
                >
                  Phiếu Chi (-)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Hạng mục</label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Tài khoản quỹ</label>
                  <select
                    value={fundAccount}
                    onChange={(e) => setFundAccount(e.target.value as FundAccount)}
                    className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  >
                    <option value="cash">Tiền mặt</option>
                    <option value="bank">Ngân hàng</option>
                    <option value="ewallet">Ví điện tử</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Số tiền (VNĐ)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Chi nhánh</label>
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  >
                    {store.branches.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Nội dung diễn giải</label>
                <input
                  type="text"
                  required
                  placeholder="VD: Thanh toán tiền điện chi nhánh tháng 12"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : 'Lưu phiếu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
