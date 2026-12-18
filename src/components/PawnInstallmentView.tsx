import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Plus, Printer, Search, Trash2 } from 'lucide-react';
import type { CreateContractInput } from '../hooks/useStoreData';
import {
  computeContractMetrics,
  type ContractType,
  type FinanceContract,
  formatDateShortVN,
  formatDateTimeVN,
  formatVND,
  type StoreConfig,
} from '../types';

interface PawnInstallmentViewProps {
  store: StoreConfig;
  selectedBranch: string;
  contracts: FinanceContract[];
  onCreateContract: (input: CreateContractInput) => Promise<void>;
  onRecordPayment: (contract: FinanceContract, amount: number, settle: boolean) => Promise<void>;
  onDeleteContract: (contractId: string) => Promise<void>;
}

export function PawnInstallmentView({
  store,
  selectedBranch,
  contracts,
  onCreateContract,
  onRecordPayment,
  onDeleteContract,
}: PawnInstallmentViewProps) {
  const [activeTab, setActiveTab] = useState<ContractType>('pawn');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [payModalContract, setPayModalContract] = useState<FinanceContract | null>(null);
  const [printingContract, setPrintingContract] = useState<FinanceContract | null>(null);
  const [deletingContract, setDeletingContract] = useState<FinanceContract | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [settleFull, setSettleFull] = useState(false);
  const [saving, setSaving] = useState(false);

  const [contractType, setContractType] = useState<ContractType>('pawn');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [assetName, setAssetName] = useState('');
  const [imei, setImei] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('10000000');
  const [interestRate, setInterestRate] = useState('3.0');
  const [termMonths, setTermMonths] = useState('3');
  const [branch, setBranch] = useState(store.branches[0] || 'CN Quận 1');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...contracts]
      .filter((c) => {
        if (c.contractType !== activeTab) return false;
        if (selectedBranch !== 'all' && c.branch !== selectedBranch) return false;
        if (!q) return true;
        return (
          c.code.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          c.customerPhone.toLowerCase().includes(q) ||
          c.assetName.toLowerCase().includes(q) ||
          c.imei.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [contracts, activeTab, selectedBranch, search]);

  const totalActivePrincipal = useMemo(
    () =>
      filtered
        .filter((c) => c.status !== 'settled')
        .reduce((sum, c) => sum + Math.max(0, c.principalAmount - c.paidAmount), 0),
    [filtered],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreateContract({
        contractType,
        customerName,
        customerPhone,
        assetName,
        imei,
        principalAmount: Number(principalAmount) || 0,
        interestRate: Number(interestRate) || 0,
        termMonths: Number(termMonths) || 1,
        branch,
      });
      setCreateOpen(false);
      setCustomerName('');
      setCustomerPhone('');
      setAssetName('');
      setImei('');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPay = (contract: FinanceContract, isSettle: boolean) => {
    const metrics = computeContractMetrics(contract);
    const defaultVal =
      contract.contractType === 'pawn'
        ? isSettle
          ? metrics.remainingPrincipal
          : Math.max(metrics.monthlyInterest, metrics.overdueAmount)
        : isSettle
          ? metrics.remainingPrincipal
          : Math.max(metrics.monthlyInterest, metrics.overdueAmount);

    setPayModalContract(contract);
    setSettleFull(isSettle);
    setPayAmount(String(defaultVal));
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalContract) return;
    setSaving(true);
    try {
      await onRecordPayment(payModalContract, Number(payAmount) || 0, settleFull);
      setPayModalContract(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingContract) return;
    setSaving(true);
    try {
      await onDeleteContract(deletingContract.id);
      setDeletingContract(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-0.5 p-0.5 bg-[#0c0e12] border border-white/[0.08] rounded">
            <button
              type="button"
              onClick={() => setActiveTab('pawn')}
              className={`px-3.5 py-1.5 text-[11px] font-mono rounded-[2px] transition-colors whitespace-nowrap ${
                activeTab === 'pawn'
                  ? 'bg-[#2563eb] text-white font-bold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Hợp đồng Cầm đồ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('installment')}
              className={`px-3.5 py-1.5 text-[11px] font-mono rounded-[2px] transition-colors whitespace-nowrap ${
                activeTab === 'installment'
                  ? 'bg-[#2563eb] text-white font-bold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Hồ sơ Trả góp
            </button>
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã HĐ, khách hàng, IMEI..."
              className="w-full h-9 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-[11px] text-slate-400">
              {activeTab === 'pawn' ? 'Tổng dư nợ cầm đồ' : 'Dư nợ trả góp'}
            </p>
            <p className="font-mono font-bold text-sm text-white tabular-nums">
              {formatVND(totalActivePrincipal)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setContractType(activeTab);
              setCreateOpen(true);
            }}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {activeTab === 'pawn' ? 'Lập phiếu cầm đồ' : 'Tạo hồ sơ trả góp'}
          </button>
        </div>
      </div>

      <div className="bg-[#13171f] border border-white/[0.08] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#090b0e] font-mono text-[10px] tracking-wider text-slate-400">
                <th className="py-3 px-4">Mã HĐ / Ngày</th>
                <th className="py-3 px-3">Khách hàng</th>
                <th className="py-3 px-3">Tài sản &amp; IMEI</th>
                <th className="py-3 px-3 text-right">
                  {activeTab === 'pawn' ? 'Tiền cầm' : 'Tổng nợ góp'}
                </th>
                <th className="py-3 px-3 text-right">Đã thu</th>
                <th className="py-3 px-3">Lãi suất / Kỳ</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    Chưa có hợp đồng nào trong mục này.
                  </td>
                </tr>
              ) : (
                filtered.map((ct) => {
                  const metrics = computeContractMetrics(ct);
                  return (
                    <tr key={ct.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-bold text-white">{ct.code}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {formatDateShortVN(ct.createdAtMs)} · {ct.branch}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-medium text-slate-100">{ct.customerName}</p>
                        <p className="text-[11px] font-mono text-slate-400">{ct.customerPhone}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-white">{ct.assetName}</p>
                        <p className="text-[11px] font-mono text-slate-400">{ct.imei}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-white tabular-nums whitespace-nowrap">
                        {formatVND(ct.principalAmount)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatVND(ct.paidAmount)}
                      </td>
                      <td className="py-3 px-3 text-slate-300 font-mono whitespace-nowrap">
                        <p>
                          {ct.interestRate}%/th · {ct.termMonths}T
                        </p>
                        {ct.status !== 'settled' && metrics.overdueAmount > 0 && (
                          <p className="text-[10px] text-red-400 tabular-nums">
                            Đến hạn: {formatVND(metrics.overdueAmount)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {ct.status === 'settled' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Đã tất toán
                          </span>
                        ) : metrics.isAutoOverdue ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Quá hạn lãi ({metrics.elapsedDays}N)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-blue-400">
                            <Clock className="w-3.5 h-3.5" />
                            Đang chạy
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setPrintingContract(ct)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] hover:text-white rounded-[2px]"
                        >
                          <Printer className="w-3 h-3" />
                          In HĐ
                        </button>
                        {ct.status !== 'settled' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenPay(ct, false)}
                              className="px-2.5 py-1 text-[11px] font-medium text-blue-400 bg-[#2563eb]/15 border border-[#2563eb]/30 hover:bg-[#2563eb]/25 rounded-[2px]"
                            >
                              {ct.contractType === 'pawn' ? 'Thu lãi' : 'Thu kỳ'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPay(ct, true)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1a202c] border border-white/[0.08] hover:border-white/25 rounded-[2px]"
                            >
                              {ct.contractType === 'pawn' ? 'Chuộc đồ' : 'Tất toán'}
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-500 ml-1">Hoàn tất</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingContract(ct)}
                          aria-label={`Xóa hợp đồng ${ct.code}`}
                          title="Xóa hợp đồng"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-400 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 rounded-[2px]"
                        >
                          <Trash2 className="w-3 h-3" />
                          Xóa
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Contract Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-lg w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              {contractType === 'pawn' ? 'Lập hợp đồng cầm đồ mới' : 'Tạo hồ sơ trả góp mới'}
            </h3>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Khách hàng</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Tài sản / Thiết bị</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: iPhone 15 Pro Max 256GB"
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Số IMEI / Serial</label>
                  <input
                    type="text"
                    required
                    value={imei}
                    onChange={(e) => setImei(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {contractType === 'pawn' ? 'Tiền giải ngân' : 'Số tiền góp'}
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={principalAmount}
                    onChange={(e) => setPrincipalAmount(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Lãi (%/tháng)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Kỳ hạn (tháng)</label>
                  <input
                    type="number"
                    min={1}
                    value={termMonths}
                    onChange={(e) => setTermMonths(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Chi nhánh</label>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                >
                  {store.branches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : 'Tạo hợp đồng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment / Redemption Modal */}
      {payModalContract && (() => {
        const metrics = computeContractMetrics(payModalContract);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
            <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
              <h3 className="font-display font-bold text-lg text-white">
                {settleFull
                  ? payModalContract.contractType === 'pawn'
                    ? 'Tất toán & Chuộc tài sản'
                    : 'Tất toán hồ sơ trả góp'
                  : payModalContract.contractType === 'pawn'
                    ? 'Thu tiền lãi định kỳ'
                    : 'Thu tiền kỳ trả góp'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {payModalContract.code} · {payModalContract.customerName} · {payModalContract.assetName}
              </p>

              <div className="mt-3 p-3 bg-[#1a202c] border border-white/[0.08] rounded space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Thời gian đã chạy:</span>
                  <span className="font-mono text-slate-200">{metrics.elapsedDays} ngày ({metrics.elapsedCycles} kỳ)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Lãi / Kỳ tiêu chuẩn:</span>
                  <span className="font-mono text-slate-200">{formatVND(metrics.monthlyInterest)}</span>
                </div>
                {metrics.overdueAmount > 0 && (
                  <div className="flex justify-between text-red-400 font-semibold">
                    <span>Lãi/Kỳ phát sinh đến hạn:</span>
                    <span className="font-mono tabular-nums">{formatVND(metrics.overdueAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 border-t border-white/[0.08] font-bold">
                  <span className="text-white">Tổng tất toán ước tính:</span>
                  <span className="font-mono text-blue-400 tabular-nums">{formatVND(metrics.remainingPrincipal)}</span>
                </div>
              </div>

              <form onSubmit={handlePaySubmit} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Số tiền thu vào quỹ (VNĐ)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full h-10 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPayModalContract(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                  >
                    {saving ? 'Đang ghi nhận...' : 'Xác nhận thu tiền'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Printable Contract Slip Modal */}
      {printingContract && (() => {
        const metrics = computeContractMetrics(printingContract);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
            <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-5 space-y-4">
              <div className="bg-white text-slate-900 rounded p-5 space-y-3 text-xs">
                <div className="text-center border-b border-dashed border-slate-300 pb-3">
                  <h3 className="font-display font-bold text-base text-slate-900">{store.name}</h3>
                  <p className="text-[11px] text-slate-600">
                    {printingContract.branch} · Hotline: {store.phone}
                  </p>
                  <p className="mt-1.5 font-mono font-bold text-xs uppercase tracking-wider text-slate-900">
                    {printingContract.contractType === 'pawn'
                      ? 'BIÊN NHẬN HỢP ĐỒNG CẦM CỐ TÀI SẢN'
                      : 'HỢP ĐỒNG MUA HÀNG TRẢ GÓP'}
                  </p>
                  <p className="font-mono text-[11px] text-slate-600">
                    Số HĐ: {printingContract.code} · {formatDateTimeVN(printingContract.createdAtMs)}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Khách hàng:</span>
                    <span className="font-semibold text-right">{printingContract.customerName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Số điện thoại:</span>
                    <span className="font-mono">{printingContract.customerPhone}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Tài sản / Thiết bị:</span>
                    <span className="font-semibold text-right">{printingContract.assetName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Số IMEI / Serial:</span>
                    <span className="font-mono">{printingContract.imei}</span>
                  </div>
                </div>

                <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {printingContract.contractType === 'pawn' ? 'Số tiền giải ngân:' : 'Số tiền gốc trả góp:'}
                    </span>
                    <span className="font-mono font-bold tabular-nums">{formatVND(printingContract.principalAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Lãi suất &amp; Kỳ hạn:</span>
                    <span className="font-mono">
                      {printingContract.interestRate}%/tháng · {printingContract.termMonths} tháng
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Đã thanh toán / đóng lãi:</span>
                    <span className="font-mono text-emerald-700 font-semibold tabular-nums">
                      {formatVND(printingContract.paidAmount)}
                    </span>
                  </div>
                  {printingContract.status !== 'settled' && (
                    <div className="flex justify-between font-bold text-slate-900 pt-1">
                      <span>Tổng cần tất toán dự kiến:</span>
                      <span className="font-mono tabular-nums">{formatVND(metrics.remainingPrincipal)}</span>
                    </div>
                  )}
                </div>

                <div className="border-t border-dashed border-slate-300 pt-3 grid grid-cols-2 gap-4 text-center text-[11px] text-slate-600">
                  <div>
                    <p className="font-semibold text-slate-800">Khách hàng ký nhận</p>
                    <p className="mt-8 text-[10px]">(Ký &amp; ghi rõ họ tên)</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800">Đại diện cửa hàng</p>
                    <p className="mt-8 text-[10px]">({store.name})</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  <Printer className="w-3.5 h-3.5" />
                  In hợp đồng
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingContract(null)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Confirm Delete Contract Modal */}
      {deletingContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-sm w-full p-6">
            <h3 className="font-display font-bold text-base text-white">
              Xóa hợp đồng {deletingContract.contractType === 'pawn' ? 'cầm đồ' : 'trả góp'}?
            </h3>
            <p className="text-xs text-slate-400 mt-1.5">
              Bạn có chắc muốn xóa hợp đồng{' '}
              <span className="text-white font-mono font-semibold">{deletingContract.code}</span> (
              {deletingContract.assetName} — {deletingContract.customerName})? Thao tác này không thể hoàn tác.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setDeletingContract(null)}
                className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-500 disabled:opacity-60"
              >
                {saving ? 'Đang xóa...' : 'Xóa hợp đồng'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
