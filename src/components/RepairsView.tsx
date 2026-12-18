import { useMemo, useState } from 'react';
import { BookUser, CheckCircle2, Clock, Plus, Printer, Search, Trash2, Wrench } from 'lucide-react';
import type { CreateRepairInput } from '../hooks/useStoreData';
import {
  type CustomerRecord,
  formatDateTimeVN,
  formatVND,
  getCustomerGroupLabel,
  type RepairStatus,
  type RepairTicket,
  type StoreConfig,
} from '../types';

interface RepairsViewProps {
  store: StoreConfig;
  selectedBranch: string;
  repairs: RepairTicket[];
  customers: CustomerRecord[];
  onCreateRepair: (input: CreateRepairInput) => Promise<void>;
  onAdvanceStatus: (ticket: RepairTicket, nextStatus: RepairStatus) => Promise<void>;
  onDeleteRepair: (repairId: string) => Promise<void>;
}

function toLocalDateTimeInputValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDateTimeInputValue(val: string): number {
  const parsed = new Date(val).getTime();
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function formatMoneyDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('vi-VN');
}

function parseMoneyDigits(formatted: string): number {
  const digits = formatted.replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

const STATUS_LABELS: Record<RepairStatus, string> = {
  received: 'Tiếp nhận',
  repairing: 'Đang sửa',
  waiting_pickup: 'Chờ lấy máy',
  returned: 'Đã trả & thu tiền',
};

const NEXT_STATUS_ACTION: Record<RepairStatus, { next: RepairStatus; label: string } | null> = {
  received: { next: 'repairing', label: 'Bắt đầu sửa' },
  repairing: { next: 'waiting_pickup', label: 'Hoàn tất · Báo khách' },
  waiting_pickup: { next: 'returned', label: 'Trả máy & Thu tiền' },
  returned: null,
};

export function RepairsView({
  store,
  selectedBranch,
  repairs,
  customers,
  onCreateRepair,
  onAdvanceStatus,
  onDeleteRepair,
}: RepairsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RepairStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [printingTicket, setPrintingTicket] = useState<RepairTicket | null>(null);
  const [deletingTicket, setDeletingTicket] = useState<RepairTicket | null>(null);
  const [saving, setSaving] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [imei, setImei] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [technician, setTechnician] = useState(
    () => store.staff.find((s) => s.role.toLowerCase().includes('kỹ thuật'))?.name || store.staff[0]?.name || 'Lê Tuấn Anh',
  );
  const [receivedAt, setReceivedAt] = useState(() => toLocalDateTimeInputValue(Date.now()));
  const [partsCost, setPartsCost] = useState('500.000');
  const [laborFee, setLaborFee] = useState('400.000');
  const [branch, setBranch] = useState(store.branches[0] || 'CN Quận 1');

  const openCreateModal = () => {
    setReceivedAt(toLocalDateTimeInputValue(Date.now()));
    setContactPickerOpen(false);
    setContactSearch('');
    setModalOpen(true);
  };

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return [...customers]
      .filter((c) => {
        if (!q) return true;
        return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [customers, contactSearch]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...repairs]
      .filter((r) => {
        if (selectedBranch !== 'all' && r.branch !== selectedBranch) return false;
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (!q) return true;
        return (
          r.code.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.customerPhone.toLowerCase().includes(q) ||
          r.deviceName.toLowerCase().includes(q) ||
          r.imei.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [repairs, selectedBranch, statusFilter, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreateRepair({
        customerName,
        customerPhone,
        deviceName,
        imei,
        issueDesc,
        technician,
        partsCost: parseMoneyDigits(partsCost),
        laborFee: parseMoneyDigits(laborFee),
        branch,
        receivedAtMs: fromLocalDateTimeInputValue(receivedAt),
      });
      setModalOpen(false);
      setCustomerName('');
      setCustomerPhone('');
      setContactPickerOpen(false);
      setContactSearch('');
      setDeviceName('');
      setImei('');
      setIssueDesc('');
      setPartsCost('500.000');
      setLaborFee('400.000');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTicket) return;
    setSaving(true);
    try {
      await onDeleteRepair(deletingTicket.id);
      setDeletingTicket(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã phiếu, IMEI, SĐT..."
              className="w-full h-9 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
            />
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#0c0e12] border border-white/[0.08] rounded overflow-x-auto">
            {(['all', 'received', 'repairing', 'waiting_pickup', 'returned'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-[11px] font-mono rounded-[2px] whitespace-nowrap transition-colors ${
                  statusFilter === st
                    ? 'bg-[#2563eb] text-white font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {st === 'all' ? 'Tất cả' : STATUS_LABELS[st]}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Tiếp nhận máy sửa
        </button>
      </div>

      <div className="bg-[#13171f] border border-white/[0.08] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#090b0e] font-mono text-[10px] tracking-wider text-slate-400">
                <th className="py-3 px-4">Mã phiếu</th>
                <th className="py-3 px-3">Khách hàng</th>
                <th className="py-3 px-3">Thiết bị &amp; Lỗi tiếp nhận</th>
                <th className="py-3 px-3">KTV phụ trách</th>
                <th className="py-3 px-3 text-right">Tổng phí</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-4 text-right">Cập nhật</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                    Chưa có phiếu sửa chữa nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filtered.map((ticket) => {
                  const action = NEXT_STATUS_ACTION[ticket.status];
                  return (
                    <tr key={ticket.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-bold text-white">{ticket.code}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {formatDateTimeVN(ticket.receivedAtMs ?? ticket.createdAtMs)}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-medium text-slate-100">{ticket.customerName}</p>
                        <p className="text-[11px] font-mono text-slate-400">{ticket.customerPhone}</p>
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <p className="font-medium text-white">
                          {ticket.deviceName}{' '}
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            · {ticket.imei}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{ticket.issueDesc}</p>
                      </td>
                      <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                        <p>{ticket.technician}</p>
                        <p className="text-[11px] text-slate-400">{ticket.branch}</p>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <p className="font-mono font-bold text-white tabular-nums">
                          {formatVND(ticket.totalCost)}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                          LK {formatVND(ticket.partsCost)}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {ticket.status === 'returned' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {STATUS_LABELS[ticket.status]}
                          </span>
                        ) : ticket.status === 'repairing' ? (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                            <Wrench className="w-3.5 h-3.5" />
                            {STATUS_LABELS[ticket.status]}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-blue-400 font-medium">
                            <Clock className="w-3.5 h-3.5" />
                            {STATUS_LABELS[ticket.status]}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setPrintingTicket(ticket)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-blue-400 bg-[#2563eb]/10 border border-[#2563eb]/25 hover:bg-[#2563eb]/20 rounded-[2px] transition-colors"
                        >
                          <Printer className="w-3 h-3" />
                          In phiếu
                        </button>
                        {action ? (
                          <button
                            type="button"
                            onClick={() => onAdvanceStatus(ticket, action.next)}
                            className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1a202c] border border-white/[0.08] hover:border-white/25 rounded-[2px] transition-colors"
                          >
                            {action.label}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">Hoàn tất</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingTicket(ticket)}
                          aria-label={`Xóa phiếu ${ticket.code}`}
                          title="Xóa phiếu sửa chữa"
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-red-400 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 rounded-[2px] transition-colors"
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

      {/* Create Repair Ticket Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-lg w-full p-6 max-h-[92vh] overflow-y-auto">
            <h3 className="font-display font-bold text-lg text-white">
              Lập biên nhận tiếp nhận sửa chữa
            </h3>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-slate-300">Tên khách hàng</label>
                    <button
                      type="button"
                      onClick={() => setContactPickerOpen((v) => !v)}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded-[2px] border transition-colors ${
                        contactPickerOpen
                          ? 'bg-[#2563eb]/20 text-blue-300 border-[#2563eb]/40'
                          : 'bg-[#1a202c] text-blue-400 border-white/[0.08] hover:border-[#2563eb]/40'
                      }`}
                    >
                      <BookUser className="w-3 h-3" />
                      Chọn từ danh bạ
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    list="repairs-customers-list"
                    placeholder="Nhập tên hoặc chọn từ danh bạ..."
                    value={customerName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomerName(val);
                      const match = customers.find((c) => c.name === val);
                      if (match) {
                        setCustomerPhone(match.phone);
                      }
                    }}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                  <datalist id="repairs-customers-list">
                    {customers.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.phone}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={customerPhone}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomerPhone(val);
                      const match = customers.find((c) => c.phone === val.trim());
                      if (match && !customerName.trim()) {
                        setCustomerName(match.name);
                      }
                    }}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
              </div>

              {contactPickerOpen && (
                <div className="p-2.5 bg-[#090b0e] border border-[#2563eb]/35 rounded space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-wider uppercase text-blue-400 font-bold">
                      Danh bạ khách hàng ({customers.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setContactPickerOpen(false)}
                      className="text-[11px] text-slate-400 hover:text-white"
                    >
                      Đóng
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={contactSearch}
                      onChange={(e) => setContactSearch(e.target.value)}
                      placeholder="Tìm theo tên hoặc SĐT trong danh bạ..."
                      className="w-full h-8 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-white/[0.06] bg-[#13171f] border border-white/[0.08] rounded">
                    {filteredContacts.length === 0 ? (
                      <p className="py-3 text-center text-xs text-slate-400">
                        Không tìm thấy khách hàng phù hợp trong danh bạ.
                      </p>
                    ) : (
                      filteredContacts.map((cust) => (
                        <button
                          key={cust.id}
                          type="button"
                          onClick={() => {
                            setCustomerName(cust.name);
                            setCustomerPhone(cust.phone);
                            setContactPickerOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#2563eb]/15 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-white truncate">{cust.name}</p>
                            <p className="text-[11px] font-mono text-slate-400 truncate">{cust.phone}</p>
                          </div>
                          <span className="px-1.5 py-0.5 text-[10px] font-mono text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded-[2px] shrink-0">
                            {getCustomerGroupLabel(cust.tier)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Thiết bị</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: iPhone 15 Pro"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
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

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Mô tả lỗi &amp; hạng mục xử lý
                </label>
                <textarea
                  required
                  rows={2}
                  value={issueDesc}
                  onChange={(e) => setIssueDesc(e.target.value)}
                  placeholder="VD: Thay pin Pisen chính hãng, kiểm tra loa ngoài rè"
                  className="w-full p-2.5 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Giờ nhận máy</label>
                  <input
                    type="datetime-local"
                    required
                    value={receivedAt}
                    onChange={(e) => setReceivedAt(e.target.value)}
                    className="w-full h-9 px-3 text-xs font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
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
                <label className="block text-xs font-medium text-slate-300 mb-1">Kỹ thuật viên</label>
                <input
                  type="text"
                  required
                  list="repairs-staff-list"
                  value={technician}
                  onChange={(e) => setTechnician(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
                <datalist id="repairs-staff-list">
                  {store.staff.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.role}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Giá linh kiện (VNĐ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={partsCost}
                    onChange={(e) => setPartsCost(formatMoneyDigits(e.target.value))}
                    placeholder="500.000"
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Tiền công KTV (VNĐ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={laborFee}
                    onChange={(e) => setLaborFee(formatMoneyDigits(e.target.value))}
                    placeholder="400.000"
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between px-3 py-2 bg-[#0c0e12] border border-white/[0.06] rounded text-xs">
                <span className="text-slate-400">Tổng chi phí dự kiến</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {formatVND(parseMoneyDigits(partsCost) + parseMoneyDigits(laborFee))}
                </span>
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
                  {saving ? 'Đang tạo...' : 'Tạo phiếu tiếp nhận'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Printable Repair Slip Modal */}
      {printingTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-5 space-y-4">
            <div className="bg-white text-slate-900 rounded p-5 space-y-3 text-xs">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <h3 className="font-display font-bold text-base text-slate-900">{store.name}</h3>
                <p className="text-[11px] text-slate-600">
                  {printingTicket.branch} · Hotline: {store.phone}
                </p>
                <p className="mt-1.5 font-mono font-bold text-xs uppercase tracking-wider text-slate-900">
                  PHIẾU TIẾP NHẬN &amp; BẢO HÀNH SỬA CHỮA
                </p>
                <p className="font-mono text-[11px] text-slate-600">
                  Mã: {printingTicket.code} · Giờ nhận: {formatDateTimeVN(printingTicket.receivedAtMs ?? printingTicket.createdAtMs)}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Khách hàng:</span>
                  <span className="font-semibold text-right">{printingTicket.customerName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Số điện thoại:</span>
                  <span className="font-mono">{printingTicket.customerPhone}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Thiết bị:</span>
                  <span className="font-semibold text-right">{printingTicket.deviceName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">IMEI / Serial:</span>
                  <span className="font-mono">{printingTicket.imei}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">KTV phụ trách:</span>
                  <span>{printingTicket.technician}</span>
                </div>
              </div>

              <div className="p-2.5 bg-slate-100 rounded text-[11px]">
                <p className="font-semibold text-slate-700 mb-0.5">Tình trạng &amp; Hạng mục xử lý:</p>
                <p className="text-slate-800">{printingTicket.issueDesc}</p>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Chi phí linh kiện:</span>
                  <span className="font-mono tabular-nums">{formatVND(printingTicket.partsCost)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Công kỹ thuật:</span>
                  <span className="font-mono tabular-nums">{formatVND(printingTicket.laborFee)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                  <span>Tổng chi phí dự kiến:</span>
                  <span className="font-mono tabular-nums">{formatVND(printingTicket.totalCost)}</span>
                </div>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2.5 text-[10px] text-slate-500 text-center">
                Quý khách vui lòng giữ phiếu để đối chiếu khi nhận máy. Bảo hành linh kiện thay thế theo tem niêm phong cửa hàng.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
              >
                <Printer className="w-3.5 h-3.5" />
                In phiếu ngay
              </button>
              <button
                type="button"
                onClick={() => setPrintingTicket(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Repair Ticket Modal */}
      {deletingTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-sm w-full p-6">
            <h3 className="font-display font-bold text-base text-white">
              Xóa phiếu sửa chữa?
            </h3>
            <p className="text-xs text-slate-400 mt-1.5">
              Bạn có chắc muốn xóa phiếu <span className="text-white font-mono font-semibold">{deletingTicket.code}</span> ({deletingTicket.deviceName} — {deletingTicket.customerName})? Thao tác này không thể hoàn tác.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setDeletingTicket(null)}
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
                {saving ? 'Đang xóa...' : 'Xóa phiếu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
