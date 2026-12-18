import { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  KeyRound,
  Pencil,
  Phone,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { getStaffInitials } from '../lib/avatar';
import {
  generateDocId,
  inferStaffRoleKey,
  type StaffMember,
  type StoreConfig,
} from '../types';
import { AvatarField } from './AvatarField';

interface StaffViewProps {
  store: StoreConfig;
  selectedBranch: string;
  activeStaffId?: string;
  onSaveStaff: (staff: StaffMember[]) => Promise<void>;
  onSwitchStaff?: (member: StaffMember) => void;
}

const ROLE_OPTIONS = [
  'Chủ cửa hàng (Toàn quyền)',
  'Quản lý chi nhánh',
  'Thu ngân & Bán hàng POS',
  'Kỹ thuật viên trưởng',
  'Kỹ thuật viên',
  'Kế toán & Thủ quỹ',
];

export function StaffView({
  store,
  selectedBranch,
  activeStaffId,
  onSaveStaff,
  onSwitchStaff,
}: StaffViewProps) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [deletingStaff, setDeletingStaff] = useState<StaffMember | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Add state
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffAvatar, setStaffAvatar] = useState('');
  const [staffRole, setStaffRole] = useState(ROLE_OPTIONS[2]);
  const [staffBranch, setStaffBranch] = useState(store.branches[0] || 'Toàn hệ thống');
  const [staffPin, setStaffPin] = useState('');

  // Edit state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [editPin, setEditPin] = useState('');

  const showFlash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2500);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.staff.filter((s) => {
      if (
        selectedBranch !== 'all' &&
        s.branch !== 'Toàn hệ thống' &&
        s.branch !== selectedBranch
      ) {
        return false;
      }
      if (roleFilter !== 'all') {
        const key = inferStaffRoleKey(s.role, s.roleKey);
        if (key !== roleFilter) return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        (s.email && s.email.toLowerCase().includes(q)) ||
        s.role.toLowerCase().includes(q) ||
        s.branch.toLowerCase().includes(q)
      );
    });
  }, [store.staff, selectedBranch, roleFilter, search]);

  const stats = useMemo(() => {
    const withPin = store.staff.filter((s) => Boolean(s.pin && s.pin.trim().length > 0)).length;
    const activeMember = store.staff.find((s) => s.id === activeStaffId) || store.staff[0] || null;
    return {
      total: store.staff.length,
      withPin,
      activeName: activeMember?.name || 'Chưa chọn',
      activeRole: activeMember?.role || '',
    };
  }, [store.staff, activeStaffId]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (store.staff.length >= 20) return;
    const trimmedName = staffName.trim();
    const trimmedPhone = staffPhone.trim();
    if (!trimmedName || trimmedPhone.length < 6) return;

    setSaving(true);
    try {
      const cleanPin = staffPin.replace(/[^\d]/g, '').slice(0, 8);
      if (cleanPin.length > 0 && cleanPin.length < 4) {
        showFlash('Mã PIN phải gồm 4–8 chữ số hoặc để trống.');
        return;
      }
      const cleanEmail = staffEmail.trim().toLowerCase().slice(0, 120);
      const nextMember: StaffMember = {
        id: generateDocId('nv'),
        name: trimmedName.slice(0, 100),
        phone: trimmedPhone.slice(0, 24),
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(staffAvatar ? { avatar: staffAvatar } : {}),
        role: staffRole.slice(0, 80),
        roleKey: inferStaffRoleKey(staffRole),
        pin: cleanPin,
        branch: staffBranch.slice(0, 80),
      };
      await onSaveStaff([...store.staff, nextMember]);
      setAddModalOpen(false);
      setStaffName('');
      setStaffPhone('');
      setStaffEmail('');
      setStaffAvatar('');
      setStaffRole(ROLE_OPTIONS[2]);
      setStaffPin('');
      showFlash(`Đã thêm nhân viên ${nextMember.name}`);
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (member: StaffMember) => {
    setEditingStaff(member);
    setEditName(member.name);
    setEditPhone(member.phone);
    setEditEmail(member.email || '');
    setEditAvatar(member.avatar || '');
    setEditRole(member.role);
    setEditBranch(member.branch);
    setEditPin(member.pin || '');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    const trimmedName = editName.trim();
    const trimmedPhone = editPhone.trim();
    if (!trimmedName || trimmedPhone.length < 6) return;

    setSaving(true);
    try {
      const cleanPin = editPin.replace(/[^\d]/g, '').slice(0, 8);
      if (cleanPin.length > 0 && cleanPin.length < 4) {
        showFlash('Mã PIN phải gồm 4–8 chữ số hoặc để trống.');
        return;
      }
      const cleanEmail = editEmail.trim().toLowerCase().slice(0, 120);
      const nextStaff = store.staff.map((s) =>
        s.id === editingStaff.id
          ? {
              ...s,
              name: trimmedName.slice(0, 100),
              phone: trimmedPhone.slice(0, 24),
              email: cleanEmail,
              avatar: editAvatar,
              role: editRole.slice(0, 80),
              roleKey: inferStaffRoleKey(editRole),
              branch: editBranch.slice(0, 80),
              pin: cleanPin,
            }
          : s,
      );
      await onSaveStaff(nextStaff);
      showFlash(`Đã cập nhật thông tin ${trimmedName}`);
      setEditingStaff(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingStaff || store.staff.length <= 1) return;
    setSaving(true);
    try {
      const nextStaff = store.staff.filter((s) => s.id !== deletingStaff.id);
      await onSaveStaff(nextStaff);
      showFlash(`Đã xóa nhân viên ${deletingStaff.name}`);
      setDeletingStaff(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5">
          <p className="font-mono text-[10px] tracking-wider text-slate-400">Tổng nhân sự hệ thống</p>
          <p className="mt-1 font-mono font-bold text-xl text-white tabular-nums">
            {stats.total} <span className="text-xs font-normal text-slate-400">/ 20 nhân viên</span>
          </p>
        </div>
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5">
          <p className="font-mono text-[10px] tracking-wider text-slate-400">Tài khoản đăng nhập quầy (PIN)</p>
          <p className="mt-1 font-mono font-bold text-xl text-emerald-400 tabular-nums">
            {stats.withPin}{' '}
            <span className="text-xs font-normal text-slate-400">nhân sự đã cài PIN</span>
          </p>
        </div>
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5">
          <p className="font-mono text-[10px] tracking-wider text-slate-400">Nhân sự đang trực ca</p>
          <p className="mt-1 font-semibold text-base text-blue-400 truncate">{stats.activeName}</p>
          {stats.activeRole && (
            <p className="text-[11px] text-slate-400 truncate">{stats.activeRole}</p>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, vai trò..."
              className="w-full h-9 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
            />
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#0c0e12] border border-white/[0.08] rounded overflow-x-auto">
            {(
              [
                { key: 'all', label: 'Tất cả' },
                { key: 'owner', label: 'Chủ / Quản lý' },
                { key: 'cashier', label: 'Thu ngân' },
                { key: 'technician', label: 'Kỹ thuật' },
                { key: 'accountant', label: 'Kế toán' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRoleFilter(tab.key)}
                className={`px-3 py-1.5 text-[11px] font-mono rounded-[2px] whitespace-nowrap transition-colors ${
                  roleFilter === tab.key
                    ? 'bg-[#2563eb] text-white font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={store.staff.length >= 20}
            onClick={() => {
              setStaffAvatar('');
              setStaffRole(ROLE_OPTIONS[0]);
              setStaffBranch('Toàn hệ thống');
              setAddModalOpen(true);
            }}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded hover:bg-amber-500/20 disabled:opacity-50 whitespace-nowrap"
          >
            <Crown className="w-3.5 h-3.5" />
            Thêm Chủ cửa hàng
          </button>
          <button
            type="button"
            disabled={store.staff.length >= 20}
            onClick={() => {
              setStaffAvatar('');
              setStaffRole(ROLE_OPTIONS[2]);
              setStaffBranch(
                selectedBranch === 'all' ? store.branches[0] || 'Toàn hệ thống' : selectedBranch,
              );
              setAddModalOpen(true);
            }}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Thêm nhân viên
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded text-xs text-emerald-400 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Staff Table */}
      <div className="bg-[#13171f] border border-white/[0.08] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#090b0e] font-mono text-[10px] tracking-wider text-slate-400">
                <th className="py-3 px-4">Nhân viên</th>
                <th className="py-3 px-3">Số điện thoại</th>
                <th className="py-3 px-3">Vai trò &amp; Quyền hạn</th>
                <th className="py-3 px-3">Chi nhánh</th>
                <th className="py-3 px-3">Bảo mật PIN</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                    Không tìm thấy nhân viên nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const isActive = s.id === activeStaffId;
                  const isOwner = inferStaffRoleKey(s.role, s.roleKey) === 'owner';
                  return (
                    <tr key={s.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded overflow-hidden border flex items-center justify-center shrink-0 ${
                              isOwner
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                                : 'bg-[#1a202c] border-white/[0.1] text-blue-300'
                            }`}
                          >
                            {s.avatar ? (
                              <img
                                src={s.avatar}
                                alt={s.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-mono text-[10px] font-bold">
                                {getStaffInitials(s.name)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white">{s.name}</span>
                            {isOwner && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-amber-300 bg-amber-500/15 border border-amber-500/30 rounded-[2px]">
                                <Crown className="w-2.5 h-2.5" />
                                Chủ cửa hàng
                              </span>
                            )}
                            {isActive && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-[2px]">
                                <ShieldCheck className="w-3 h-3" />
                                Đang trực
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div>
                          <span className="inline-flex items-center gap-1 font-mono text-slate-200">
                            <Phone className="w-3 h-3 text-slate-500" />
                            {s.phone}
                          </span>
                          {s.email && (
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5">{s.email}</p>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{s.role}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 text-[11px] font-mono text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded-[2px]">
                          {s.branch}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {s.pin ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                            <KeyRound className="w-3 h-3" />
                            Đã đặt PIN
                          </span>
                        ) : (
                          <span className="text-[11px] font-mono text-slate-500">Chưa đặt PIN</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {onSwitchStaff && !isActive && (
                          <button
                            type="button"
                            onClick={() => onSwitchStaff(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-400 bg-[#2563eb]/10 border border-[#2563eb]/25 hover:bg-[#2563eb]/20 rounded-[2px]"
                          >
                            <UserCheck className="w-3 h-3" />
                            Vào ca
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] hover:text-white rounded-[2px]"
                        >
                          <Pencil className="w-3 h-3" />
                          Sửa
                        </button>
                        {store.staff.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDeletingStaff(s)}
                            aria-label={`Xóa nhân viên ${s.name}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-400 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 rounded-[2px]"
                          >
                            <Trash2 className="w-3 h-3" />
                            Xóa
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Staff Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-y-auto">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6 my-auto">
            <h3 className="font-display font-bold text-lg text-white">
              {staffRole === ROLE_OPTIONS[0] ? 'Thêm tài khoản Chủ cửa hàng' : 'Thêm nhân viên mới'}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              {staffRole === ROLE_OPTIONS[0]
                ? 'Tài khoản Chủ cửa hàng có toàn quyền quản trị hệ thống, nhân sự và báo cáo.'
                : 'Tài khoản mới được đồng bộ vào hệ thống. Phân quyền chi tiết cho nhân viên sẽ thiết lập sau.'}
            </p>
            <form onSubmit={handleAddSubmit} className="mt-4 space-y-3.5">
              <AvatarField
                name={staffName}
                value={staffAvatar}
                isOwner={inferStaffRoleKey(staffRole) === 'owner'}
                onChange={setStaffAvatar}
              />
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Họ và tên</label>
                <input
                  type="text"
                  required
                  placeholder="VD: Nguyễn Văn An"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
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
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Email nhân viên (tùy chọn, dùng để đăng nhập)
                </label>
                <input
                  type="email"
                  placeholder="VD: nhanvien@gmail.com"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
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
                  Mã PIN đăng nhập &amp; đổi ca (4–8 chữ số)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder="Nhập 4–8 chữ số để nhân viên đăng nhập"
                  value={staffPin}
                  onChange={(e) => setStaffPin(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : 'Thêm nhân viên'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-y-auto">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6 my-auto">
            <h3 className="font-display font-bold text-lg text-white">
              Cập nhật nhân viên: {editingStaff.name}
            </h3>
            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3.5">
              <AvatarField
                name={editName}
                value={editAvatar}
                isOwner={inferStaffRoleKey(editRole) === 'owner'}
                onChange={setEditAvatar}
              />
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Số điện thoại</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Email nhân viên (tùy chọn, dùng để đăng nhập)
                </label>
                <input
                  type="email"
                  placeholder="VD: nhanvien@gmail.com"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Vai trò &amp; quyền hạn</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value)}
                  className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                >
                  {(ROLE_OPTIONS.includes(editRole) ? ROLE_OPTIONS : [editRole, ...ROLE_OPTIONS]).map(
                    (roleOpt) => (
                      <option key={roleOpt} value={roleOpt}>
                        {roleOpt}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Chi nhánh trực thuộc</label>
                <select
                  value={editBranch}
                  onChange={(e) => setEditBranch(e.target.value)}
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
                  Mã PIN đăng nhập &amp; đổi ca (4–8 chữ số, để trống để xóa PIN)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder="Nhập mã PIN 4–8 chữ số hoặc để trống"
                  value={editPin}
                  onChange={(e) => setEditPin(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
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
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Staff Modal */}
      {deletingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-sm w-full p-6">
            <h3 className="font-display font-bold text-base text-white">Xóa nhân viên?</h3>
            <p className="text-xs text-slate-400 mt-1.5">
              Bạn có chắc muốn xóa <span className="text-white font-semibold">{deletingStaff.name}</span> ({deletingStaff.role}) khỏi danh sách nhân sự?
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setDeletingStaff(null)}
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
                {saving ? 'Đang xóa...' : 'Xóa nhân viên'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
