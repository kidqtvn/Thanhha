import { useEffect, useMemo, useState } from 'react';
import { Check, Download, KeyRound, Pencil, Phone, Plus, RotateCcw, Trash2, UserPlus } from 'lucide-react';
import {
  type CashbookEntry,
  formatVND,
  generateDocId,
  inferStaffRoleKey,
  type Invoice,
  isInPeriod,
  type PeriodFilter,
  type RepairTicket,
  type StaffMember,
  type StoreConfig,
} from '../types';

interface ReportsViewProps {
  selectedBranch: string;
  period: PeriodFilter;
  invoices: Invoice[];
  repairs: RepairTicket[];
  cashbook: CashbookEntry[];
}

export function ReportsView({
  selectedBranch,
  period,
  invoices,
  repairs,
  cashbook,
}: ReportsViewProps) {
  const branchMatch = (b: string) => selectedBranch === 'all' || b === selectedBranch;

  const summary = useMemo(() => {
    const periodInvoices = invoices.filter(
      (i) => branchMatch(i.branch) && i.status !== 'cancelled' && isInPeriod(i.createdAtMs, period),
    );
    const periodRepairs = repairs.filter(
      (r) => branchMatch(r.branch) && r.status === 'returned' && isInPeriod(r.updatedAtMs, period),
    );
    const periodCash = cashbook.filter((c) => branchMatch(c.branch) && isInPeriod(c.createdAtMs, period));

    const salesRev = periodInvoices.reduce((s, i) => s + i.totalAmount, 0);
    const salesCost = periodInvoices.reduce((s, i) => s + i.costAmount, 0);
    const repairRev = periodRepairs.reduce((s, r) => s + r.totalCost, 0);
    const repairParts = periodRepairs.reduce((s, r) => s + r.partsCost, 0);
    const interestIncome = periodCash
      .filter((c) => c.txType === 'thu' && (c.category.includes('cầm đồ') || c.category.includes('Trả góp')))
      .reduce((s, c) => s + c.amount, 0);
    const opExpenses = periodCash
      .filter(
        (c) =>
          c.txType === 'chi' &&
          c.category !== 'Giải ngân cầm đồ' &&
          c.category !== 'Điều chỉnh số dư quỹ',
      )
      .reduce((s, c) => s + c.amount, 0);

    const totalRev = salesRev + repairRev + interestIncome;
    const totalCogs = salesCost + repairParts;
    const netProfit = totalRev - totalCogs - opExpenses;

    return { salesRev, salesCost, repairRev, repairParts, interestIncome, opExpenses, totalRev, totalCogs, netProfit };
  }, [invoices, repairs, cashbook, selectedBranch, period]);

  const handleExportCsv = () => {
    const rows = [
      ['Chi tieu', 'So tien (VND)'],
      ['Doanh thu ban hang', String(summary.salesRev)],
      ['Gia von ban hang', String(summary.salesCost)],
      ['Doanh thu sua chua', String(summary.repairRev)],
      ['Chi phi linh kien', String(summary.repairParts)],
      ['Thu lai cam do & tra gop', String(summary.interestIncome)],
      ['Chi phi van hanh', String(summary.opExpenses)],
      ['Loi nhuan rong', String(summary.netProfit)],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quan-ly-ban-hang-bao-cao-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#13171f] border border-white/[0.08] rounded p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-base text-white">
            Báo cáo Kết quả Hoạt động Kinh doanh (P&amp;L)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tổng hợp doanh thu bán máy, sửa chữa, dịch vụ tài chính và chi phí vận hành
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Xuất báo cáo CSV
        </button>
      </div>

      <div className="bg-[#13171f] border border-white/[0.08] rounded overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/[0.08] bg-[#090b0e] font-mono text-[10px] tracking-wider text-slate-400">
              <th className="py-3 px-5">Khoản mục tài chính</th>
              <th className="py-3 px-5 text-right">Giá trị (VNĐ)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04] text-sm">
            <tr>
              <td className="py-3.5 px-5 font-medium text-slate-100">1. Doanh thu bán thiết bị &amp; phụ kiện</td>
              <td className="py-3.5 px-5 text-right font-mono font-bold text-white tabular-nums">
                {formatVND(summary.salesRev)}
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-5 text-slate-400 pl-8">— Giá vốn thiết bị xuất bán</td>
              <td className="py-3.5 px-5 text-right font-mono text-slate-400 tabular-nums">
                -{formatVND(summary.salesCost)}
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-5 font-medium text-slate-100">2. Doanh thu dịch vụ sửa chữa &amp; bảo hành</td>
              <td className="py-3.5 px-5 text-right font-mono font-bold text-white tabular-nums">
                {formatVND(summary.repairRev)}
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-5 text-slate-400 pl-8">— Giá vốn linh kiện thay thế</td>
              <td className="py-3.5 px-5 text-right font-mono text-slate-400 tabular-nums">
                -{formatVND(summary.repairParts)}
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-5 font-medium text-slate-100">3. Thu dịch vụ cầm đồ &amp; trả góp</td>
              <td className="py-3.5 px-5 text-right font-mono font-bold text-emerald-400 tabular-nums">
                +{formatVND(summary.interestIncome)}
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-5 font-medium text-slate-100">4. Chi phí vận hành, mặt bằng &amp; linh kiện nhập</td>
              <td className="py-3.5 px-5 text-right font-mono font-bold text-red-400 tabular-nums">
                -{formatVND(summary.opExpenses)}
              </td>
            </tr>
            <tr className="bg-[#1a202c]">
              <td className="py-4 px-5 font-display font-bold text-base text-white">
                Lợi nhuận ròng thực tế
              </td>
              <td className="py-4 px-5 text-right font-mono font-bold text-lg text-blue-400 tabular-nums">
                {formatVND(summary.netProfit)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface SettingsViewProps {
  store: StoreConfig;
  onSaveStore: (
    patch: Partial<Pick<StoreConfig, 'name' | 'phone' | 'shiftCloseTime' | 'branches' | 'staff'>>,
  ) => Promise<void>;
  onOpenResetStore: () => void;
}

const ROLE_OPTIONS = [
  'Chủ cửa hàng (Toàn quyền)',
  'Quản lý chi nhánh',
  'Thu ngân & Bán hàng POS',
  'Kỹ thuật viên trưởng',
  'Kỹ thuật viên',
  'Kế toán & Thủ quỹ',
];

export function SettingsView({ store, onSaveStore, onOpenResetStore }: SettingsViewProps) {
  const [name, setName] = useState(store.name);
  const [phone, setPhone] = useState(store.phone);
  const [shiftCloseTime, setShiftCloseTime] = useState(store.shiftCloseTime);
  const [branches, setBranches] = useState<string[]>(store.branches);
  const [newBranch, setNewBranch] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Staff management state
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState(ROLE_OPTIONS[2]);
  const [staffBranch, setStaffBranch] = useState(store.branches[0] || 'Toàn hệ thống');
  const [staffPin, setStaffPin] = useState('');
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editStaffRole, setEditStaffRole] = useState('');
  const [editStaffBranch, setEditStaffBranch] = useState('');
  const [editStaffPin, setEditStaffPin] = useState('');
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffNotice, setStaffNotice] = useState<string | null>(null);

  useEffect(() => {
    setName(store.name);
    setPhone(store.phone);
    setShiftCloseTime(store.shiftCloseTime);
    setBranches(store.branches);
  }, [store.name, store.phone, store.shiftCloseTime, store.branches]);

  const handleAddBranch = () => {
    const trimmed = newBranch.trim();
    if (!trimmed || branches.length >= 10 || branches.includes(trimmed)) return;
    setBranches([...branches, trimmed]);
    setNewBranch('');
  };

  const handleRemoveBranch = (idx: number) => {
    if (branches.length <= 1) return;
    setBranches(branches.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveStore({ name, phone, shiftCloseTime, branches });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const showStaffFlash = (msg: string) => {
    setStaffNotice(msg);
    setTimeout(() => setStaffNotice(null), 2500);
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (store.staff.length >= 20) return;
    const trimmedName = staffName.trim();
    const trimmedPhone = staffPhone.trim();
    if (!trimmedName || trimmedPhone.length < 6) return;

    setStaffSaving(true);
    try {
      const cleanPin = staffPin.replace(/[^\d]/g, '').slice(0, 8);
      const nextMember: StaffMember = {
        id: generateDocId('nv'),
        name: trimmedName.slice(0, 100),
        phone: trimmedPhone.slice(0, 24),
        role: staffRole.slice(0, 80),
        roleKey: inferStaffRoleKey(staffRole),
        pin: cleanPin,
        branch: staffBranch.slice(0, 80),
      };
      await onSaveStore({ staff: [...store.staff, nextMember] });
      setStaffModalOpen(false);
      setStaffName('');
      setStaffPhone('');
      setStaffRole(ROLE_OPTIONS[2]);
      setStaffPin('');
      showStaffFlash(`Đã thêm nhân sự ${nextMember.name}`);
    } finally {
      setStaffSaving(false);
    }
  };

  const handleOpenEditStaff = (member: StaffMember) => {
    setEditingStaff(member);
    setEditStaffRole(member.role);
    setEditStaffBranch(member.branch);
    setEditStaffPin(member.pin || '');
  };

  const handleSaveEditStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setStaffSaving(true);
    try {
      const cleanPin = editStaffPin.replace(/[^\d]/g, '').slice(0, 8);
      const nextStaff = store.staff.map((s) =>
        s.id === editingStaff.id
          ? {
              ...s,
              role: editStaffRole.slice(0, 80),
              roleKey: inferStaffRoleKey(editStaffRole),
              branch: editStaffBranch.slice(0, 80),
              pin: cleanPin,
            }
          : s,
      );
      await onSaveStore({ staff: nextStaff });
      showStaffFlash(`Đã cập nhật quyền & PIN cho ${editingStaff.name}`);
      setEditingStaff(null);
    } finally {
      setStaffSaving(false);
    }
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    if (store.staff.length <= 1) return;
    setStaffSaving(true);
    try {
      const nextStaff = store.staff.filter((s) => s.id !== member.id);
      await onSaveStore({ staff: nextStaff });
      showStaffFlash(`Đã xóa nhân sự ${member.name}`);
    } finally {
      setStaffSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <form
        onSubmit={handleSave}
        className="xl:col-span-6 bg-[#13171f] border border-white/[0.08] rounded p-5 space-y-5"
      >
        <div>
          <h2 className="font-display font-bold text-base text-white">
            Thông tin cửa hàng &amp; Chốt ca tự động
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Hiển thị trên hóa đơn bán hàng, tem mã vạch IMEI và lịch chốt quỹ cuối ngày
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Tên hệ thống cửa hàng</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Hotline bảo hành</label>
            <input
              type="text"
              required
              minLength={6}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
            />
          </div>
        </div>

        <div className="w-48">
          <label className="block text-xs font-medium text-slate-300 mb-1">Giờ chốt ca tự động</label>
          <input
            type="time"
            required
            value={shiftCloseTime}
            onChange={(e) => setShiftCloseTime(e.target.value)}
            className="w-full h-10 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-2">
            Danh sách chi nhánh / kho ({branches.length}/10)
          </label>
          <div className="space-y-2 mb-3">
            {branches.map((br, idx) => (
              <div
                key={br}
                className="flex items-center justify-between px-3 py-2 bg-[#1a202c] border border-white/[0.08] rounded text-sm"
              >
                <span className="font-medium text-slate-100">{br}</span>
                {branches.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveBranch(idx)}
                    aria-label={`Xóa ${br}`}
                    className="text-slate-400 hover:text-red-400 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newBranch}
              onChange={(e) => setNewBranch(e.target.value)}
              placeholder="Thêm tên chi nhánh mới..."
              className="flex-1 h-9 px-3 text-sm text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded"
            />
            <button
              type="button"
              onClick={handleAddBranch}
              className="h-9 px-3 inline-flex items-center gap-1 text-xs font-medium text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Check className="w-4 h-4" />
              Đã lưu cấu hình cửa hàng
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
          </button>
        </div>

        <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-red-300">Khôi phục &amp; Reset dữ liệu cửa hàng</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Xóa giao dịch về 0đ hoặc làm mới toàn bộ dữ liệu cửa hàng để bắt đầu kỳ kinh doanh mới.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenResetStore}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-red-300 bg-red-500/10 border border-red-500/35 rounded hover:bg-red-500/20 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset dữ liệu cửa hàng
          </button>
        </div>
      </form>

      {/* Staff Management Card */}
      <div className="xl:col-span-6 bg-[#13171f] border border-white/[0.08] rounded p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-white">
              Quản lý nhân sự &amp; phân quyền ({store.staff.length}/20)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Thêm hoặc xóa nhân sự, phân công vai trò và chi nhánh làm việc
            </p>
          </div>
          <button
            type="button"
            disabled={store.staff.length >= 20}
            onClick={() => {
              setStaffBranch(store.branches[0] || 'Toàn hệ thống');
              setStaffModalOpen(true);
            }}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Thêm nhân sự
          </button>
        </div>

        {staffNotice && (
          <div className="px-3 py-2 bg-emerald-500/10 border border-emerald-500/30 rounded text-xs text-emerald-400 flex items-center gap-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{staffNotice}</span>
          </div>
        )}

        <div className="divide-y divide-white/[0.08]">
          {store.staff.map((s) => (
            <div key={s.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-100 truncate">{s.name}</p>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400 shrink-0">
                    <Phone className="w-3 h-3" />
                    {s.phone}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                  <span className="truncate">{s.role}</span>
                  {s.pin ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 shrink-0">
                      <KeyRound className="w-3 h-3" />
                      Có mã PIN
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">Chưa đặt PIN</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 text-[11px] font-mono text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded-[2px] whitespace-nowrap">
                  {s.branch}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenEditStaff(s)}
                  title="Sửa quyền & đặt mã PIN"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] hover:text-white rounded-[2px]"
                >
                  <Pencil className="w-3 h-3" />
                  PIN / Quyền
                </button>
                {store.staff.length > 1 && (
                  <button
                    type="button"
                    disabled={staffSaving}
                    onClick={() => handleDeleteStaff(s)}
                    aria-label={`Xóa nhân sự ${s.name}`}
                    title="Xóa nhân sự"
                    className="p-1.5 text-slate-400 hover:text-red-400 bg-[#1a202c] border border-white/[0.08] hover:border-red-500/40 rounded-[2px] disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Staff Modal */}
      {staffModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Thêm nhân sự cửa hàng
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Nhân sự mới sẽ đồng bộ cho toàn bộ hệ thống và danh sách phân công sửa chữa.
            </p>
            <form onSubmit={handleAddStaff} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Họ và tên nhân sự</label>
                <input
                  type="text"
                  required
                  placeholder="VD: Nguyễn Văn An"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Số điện thoại</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  placeholder="0901.234.567"
                  value={staffPhone}
                  onChange={(e) => setStaffPhone(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Vai trò &amp; quyền hạn</label>
                <select
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value)}
                  className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                >
                  {ROLE_OPTIONS.map((roleOpt) => (
                    <option key={roleOpt} value={roleOpt}>
                      {roleOpt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Chi nhánh trực thuộc</label>
                <select
                  value={staffBranch}
                  onChange={(e) => setStaffBranch(e.target.value)}
                  className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                >
                  <option value="Toàn hệ thống">Toàn hệ thống</option>
                  {store.branches.map((br) => (
                    <option key={br} value={br}>
                      {br}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Mã PIN đổi ca (tùy chọn, 4-8 chữ số)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder="Để trống nếu không khóa PIN"
                  value={staffPin}
                  onChange={(e) => setStaffPin(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setStaffModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={staffSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                >
                  {staffSaving ? 'Đang lưu...' : 'Thêm nhân sự'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Role & PIN Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Cập nhật quyền &amp; PIN: {editingStaff.name}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Điều chỉnh vai trò giới hạn màn hình và mã PIN bảo mật khi giao ca tại quầy.
            </p>
            <form onSubmit={handleSaveEditStaff} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Vai trò &amp; quyền hạn</label>
                <select
                  value={editStaffRole}
                  onChange={(e) => setEditStaffRole(e.target.value)}
                  className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                >
                  {ROLE_OPTIONS.map((roleOpt) => (
                    <option key={roleOpt} value={roleOpt}>
                      {roleOpt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Chi nhánh trực thuộc</label>
                <select
                  value={editStaffBranch}
                  onChange={(e) => setEditStaffBranch(e.target.value)}
                  className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                >
                  <option value="Toàn hệ thống">Toàn hệ thống</option>
                  {store.branches.map((br) => (
                    <option key={br} value={br}>
                      {br}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Mã PIN mới (4-8 chữ số, để trống để xóa PIN)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder="Nhập mã PIN hoặc để trống"
                  value={editStaffPin}
                  onChange={(e) => setEditStaffPin(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={staffSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                >
                  {staffSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
