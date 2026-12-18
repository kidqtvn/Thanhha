import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Tags,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { CreateCustomerInput, UpdateCustomerInput } from '../hooks/useStoreData';
import {
  type CustomerRecord,
  type CustomerTier,
  formatVND,
  getCustomerGroupLabel,
} from '../types';

interface CustomersViewProps {
  customers: CustomerRecord[];
  customerGroups: string[];
  canDeleteCustomer?: boolean;
  onAddCustomer: (input: CreateCustomerInput) => Promise<void>;
  onUpdateCustomer: (customerId: string, patch: UpdateCustomerInput) => Promise<void>;
  onDeleteCustomer: (customerId: string) => Promise<void>;
  onCollectDebt: (customer: CustomerRecord, amount: number) => Promise<void>;
  onSaveCustomerGroups: (groups: string[]) => Promise<void>;
}

export function CustomersView({
  customers,
  customerGroups,
  canDeleteCustomer = true,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onCollectDebt,
  onSaveCustomerGroups,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [debtCustomer, setDebtCustomer] = useState<CustomerRecord | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<CustomerRecord | null>(null);
  const [groupsModalOpen, setGroupsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [tier, setTier] = useState<CustomerTier>(customerGroups[0] || 'Khách lẻ');
  const [notes, setNotes] = useState('');

  // Edit state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editTier, setEditTier] = useState<CustomerTier>(customerGroups[0] || 'Khách lẻ');
  const [editDebt, setEditDebt] = useState('0');
  const [editNotes, setEditNotes] = useState('');

  // Debt collect state
  const [collectAmount, setCollectAmount] = useState('0');

  // Manage groups modal state
  const [newGroupName, setNewGroupName] = useState('');
  const [groupError, setGroupError] = useState<string | null>(null);
  const [savingGroups, setSavingGroups] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filterTab === 'debt') {
        if (c.debtBalance <= 0) return false;
      } else if (filterTab !== 'all') {
        if (getCustomerGroupLabel(c.tier) !== filterTab) return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q) ||
        getCustomerGroupLabel(c.tier).toLowerCase().includes(q)
      );
    });
  }, [customers, filterTab, search]);

  const stats = useMemo(() => {
    const totalDebt = customers.reduce((s, c) => s + c.debtBalance, 0);
    const vipCount = customers.filter((c) =>
      getCustomerGroupLabel(c.tier).toLowerCase().includes('vip'),
    ).length;
    const debtCount = customers.filter((c) => c.debtBalance > 0).length;
    return { total: customers.length, vipCount, debtCount, totalDebt };
  }, [customers]);

  const groupMemberCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of customers) {
      const label = getCustomerGroupLabel(c.tier);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return counts;
  }, [customers]);

  const handleCopyPhone = (customer: CustomerRecord) => {
    navigator.clipboard?.writeText(customer.phone).catch(() => {});
    setCopiedId(customer.id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === customer.id ? null : prev));
    }, 1500);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddCustomer({ name, phone, address, tier, notes });
      setAddModalOpen(false);
      setName('');
      setPhone('');
      setAddress('');
      setTier(customerGroups[0] || 'Khách lẻ');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (c: CustomerRecord) => {
    setEditingCustomer(c);
    setEditName(c.name);
    setEditPhone(c.phone);
    setEditAddress(c.address || '');
    setEditTier(getCustomerGroupLabel(c.tier));
    setEditDebt(String(c.debtBalance));
    setEditNotes(c.notes || '');
  };

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim().slice(0, 40);
    if (!trimmed) {
      setGroupError('Vui lòng nhập tên nhóm khách.');
      return;
    }
    if (customerGroups.length >= 15) {
      setGroupError('Chỉ hỗ trợ tối đa 15 nhóm khách.');
      return;
    }
    if (customerGroups.some((g) => g.toLowerCase() === trimmed.toLowerCase())) {
      setGroupError('Nhóm khách này đã tồn tại.');
      return;
    }
    setGroupError(null);
    setSavingGroups(true);
    try {
      await onSaveCustomerGroups([...customerGroups, trimmed]);
      setNewGroupName('');
    } finally {
      setSavingGroups(false);
    }
  };

  const handleRemoveGroup = async (groupName: string) => {
    if (customerGroups.length <= 1) {
      setGroupError('Cần giữ lại ít nhất 1 nhóm khách hàng.');
      return;
    }
    setGroupError(null);
    setSavingGroups(true);
    try {
      const nextGroups = customerGroups.filter((g) => g !== groupName);
      await onSaveCustomerGroups(nextGroups);
      if (filterTab === groupName) {
        setFilterTab('all');
      }
      if (tier === groupName) {
        setTier(nextGroups[0] || 'Khách lẻ');
      }
    } finally {
      setSavingGroups(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    setSaving(true);
    try {
      await onUpdateCustomer(editingCustomer.id, {
        name: editName,
        phone: editPhone,
        address: editAddress,
        tier: editTier,
        debtBalance: Math.max(0, Number(editDebt) || 0),
        notes: editNotes,
      });
      setEditingCustomer(null);
    } finally {
      setSaving(false);
    }
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtCustomer) return;
    const amount = Math.min(debtCustomer.debtBalance, Math.max(0, Number(collectAmount) || 0));
    if (amount <= 0) return;
    setSaving(true);
    try {
      await onCollectDebt(debtCustomer, amount);
      setDebtCustomer(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCustomer) return;
    setSaving(true);
    try {
      await onDeleteCustomer(deletingCustomer.id);
      setDeletingCustomer(null);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Ho ten', 'So dien thoai', 'Dia chi', 'Phan hang', 'Tong chi tieu', 'Cong no', 'Ghi chu'];
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filtered.map((c) => [
      escapeCell(c.name),
      escapeCell(c.phone),
      escapeCell(c.address || ''),
      escapeCell(getCustomerGroupLabel(c.tier)),
      String(c.totalSpent),
      String(c.debtBalance),
      escapeCell(c.notes || ''),
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'danh-ba-khach-hang.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Directory Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5">
          <p className="font-mono text-[10px] tracking-wider text-slate-400">Tổng liên hệ danh bạ</p>
          <p className="mt-1 font-mono font-bold text-xl text-white tabular-nums">
            {stats.total} <span className="text-xs font-normal text-slate-400">khách hàng</span>
          </p>
        </div>
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5">
          <p className="font-mono text-[10px] tracking-wider text-slate-400">Khách VIP ưu tiên</p>
          <p className="mt-1 font-mono font-bold text-xl text-blue-400 tabular-nums">
            {stats.vipCount} <span className="text-xs font-normal text-slate-400">hồ sơ VIP</span>
          </p>
        </div>
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5">
          <p className="font-mono text-[10px] tracking-wider text-slate-400">
            Tổng công nợ phải thu ({stats.debtCount} khách)
          </p>
          <p className="mt-1 font-mono font-bold text-xl text-amber-400 tabular-nums">
            {formatVND(stats.totalDebt)}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, địa chỉ khách hàng..."
              className="w-full h-9 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
            />
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#0c0e12] border border-white/[0.08] rounded overflow-x-auto max-w-full">
            {[
              { key: 'all', label: 'Tất cả danh bạ' },
              ...customerGroups.map((g) => ({ key: g, label: g })),
              { key: 'debt', label: 'Có công nợ' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key)}
                className={`px-3 py-1.5 text-[11px] font-mono rounded-[2px] whitespace-nowrap transition-colors ${
                  filterTab === tab.key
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
            onClick={() => {
              setGroupError(null);
              setNewGroupName('');
              setGroupsModalOpen(true);
            }}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white hover:border-blue-500/40 whitespace-nowrap"
          >
            <Tags className="w-3.5 h-3.5 text-blue-400" />
            Nhóm khách ({customerGroups.length})
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất danh bạ CSV
          </button>
          <button
            type="button"
            onClick={() => {
              if (!customerGroups.includes(tier)) {
                setTier(customerGroups[0] || 'Khách lẻ');
              }
              setAddModalOpen(true);
            }}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm liên hệ mới
          </button>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-[#13171f] border border-white/[0.08] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#090b0e] font-mono text-[10px] tracking-wider text-slate-400">
                <th className="py-3 px-4">Khách hàng</th>
                <th className="py-3 px-3">Số điện thoại</th>
                <th className="py-3 px-3">Địa chỉ liên hệ</th>
                <th className="py-3 px-3">Nhóm khách</th>
                <th className="py-3 px-3 text-right">Tổng chi tiêu</th>
                <th className="py-3 px-3 text-right">Công nợ</th>
                <th className="py-3 px-3">Ghi chú</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    Chưa có khách hàng nào trong danh bạ khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-4 font-semibold text-white whitespace-nowrap">{c.name}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <a
                          href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}
                          className="inline-flex items-center gap-1 font-mono text-slate-200 hover:text-blue-400"
                          title="Gọi nhanh khách hàng"
                        >
                          <Phone className="w-3 h-3 text-slate-500" />
                          {c.phone}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyPhone(c)}
                          title="Sao chép số điện thoại"
                          className="p-1 text-slate-500 hover:text-white rounded-[2px]"
                        >
                          {copiedId === c.id ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-300 max-w-[210px]">
                      {c.address ? (
                        <span className="inline-flex items-center gap-1 truncate max-w-full" title={c.address}>
                          <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                          <span className="truncate">{c.address}</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {(() => {
                        const groupLabel = getCustomerGroupLabel(c.tier);
                        const lower = groupLabel.toLowerCase();
                        const colorClass = lower.includes('vip')
                          ? 'text-blue-400'
                          : lower.includes('thân')
                            ? 'text-emerald-400'
                            : 'text-slate-300';
                        return <span className={`font-medium ${colorClass}`}>{groupLabel}</span>;
                      })()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-white tabular-nums whitespace-nowrap">
                      {formatVND(c.totalSpent)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        c.debtBalance > 0 ? 'text-amber-400' : 'text-slate-500'
                      }`}
                    >
                      {formatVND(c.debtBalance)}
                    </td>
                    <td className="py-3 px-3 text-slate-400 max-w-[200px] truncate" title={c.notes}>
                      {c.notes || '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {c.debtBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setDebtCustomer(c);
                            setCollectAmount(String(c.debtBalance));
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-[2px]"
                        >
                          <Wallet className="w-3 h-3" />
                          Thu nợ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] hover:text-white rounded-[2px]"
                      >
                        <Pencil className="w-3 h-3" />
                        Sửa
                      </button>
                      {canDeleteCustomer && (
                        <button
                          type="button"
                          onClick={() => setDeletingCustomer(c)}
                          aria-label={`Xóa ${c.name}`}
                          className="inline-flex items-center justify-center p-1.5 text-slate-400 bg-[#1a202c] border border-white/[0.08] hover:text-red-400 hover:border-red-500/40 rounded-[2px]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Customer Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Thêm liên hệ vào danh bạ khách hàng
            </h3>
            <form onSubmit={handleAddSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-300">Nhóm khách</label>
                    <button
                      type="button"
                      onClick={() => {
                        setGroupError(null);
                        setGroupsModalOpen(true);
                      }}
                      className="text-[11px] text-blue-400 hover:text-blue-300"
                    >
                      + Thêm / bớt
                    </button>
                  </div>
                  <select
                    value={tier}
                    onChange={(e) => setTier(e.target.value)}
                    className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  >
                    {customerGroups.map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Địa chỉ liên hệ</label>
                <input
                  type="text"
                  placeholder="VD: 124 Nguyễn Huệ, Quận 1, TP.HCM"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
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
                  {saving ? 'Đang lưu...' : 'Lưu khách hàng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Cập nhật thông tin khách hàng
            </h3>
            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3.5">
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
              <div className="grid grid-cols-2 gap-3">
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
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-300">Nhóm khách</label>
                    <button
                      type="button"
                      onClick={() => {
                        setGroupError(null);
                        setGroupsModalOpen(true);
                      }}
                      className="text-[11px] text-blue-400 hover:text-blue-300"
                    >
                      + Thêm / bớt
                    </button>
                  </div>
                  <select
                    value={editTier}
                    onChange={(e) => setEditTier(e.target.value)}
                    className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  >
                    {(customerGroups.includes(editTier)
                      ? customerGroups
                      : [editTier, ...customerGroups]
                    ).map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Địa chỉ liên hệ</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Công nợ hiện tại (VNĐ)</label>
                <input
                  type="number"
                  min={0}
                  value={editDebt}
                  onChange={(e) => setEditDebt(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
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

      {/* Debt Collection Modal */}
      {debtCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-sm w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Thu công nợ khách hàng
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              {debtCustomer.name} · <span className="font-mono">{debtCustomer.phone}</span>
            </p>
            <div className="mt-3 p-3 bg-[#1a202c] border border-white/[0.08] rounded flex justify-between text-xs">
              <span className="text-slate-400">Dư nợ hiện tại:</span>
              <span className="font-mono font-bold text-amber-400">
                {formatVND(debtCustomer.debtBalance)}
              </span>
            </div>
            <form onSubmit={handleCollectSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Số tiền khách thanh toán (VNĐ)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={debtCustomer.debtBalance}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono font-bold text-white bg-[#1a202c] border border-white/[0.08] rounded"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setDebtCustomer(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded hover:bg-emerald-500 disabled:opacity-60"
                >
                  {saving ? 'Đang ghi nhận...' : 'Xác nhận thu nợ & ghi sổ quỹ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {deletingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-sm w-full p-6">
            <h3 className="font-display font-bold text-base text-white">
              Xóa liên hệ khách hàng?
            </h3>
            <p className="text-xs text-slate-400 mt-1.5">
              Bạn có chắc muốn xóa hồ sơ <span className="text-white font-semibold">{deletingCustomer.name}</span> ({deletingCustomer.phone}) khỏi danh bạ? Thao tác này không thể hoàn tác.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setDeletingCustomer(null)}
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
                {saving ? 'Đang xóa...' : 'Xóa khỏi danh bạ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Customer Groups Modal */}
      {groupsModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-lg text-white">
                  Thêm / bớt nhóm khách hàng
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Quản lý danh sách nhóm dùng cho bộ lọc và phân loại khách hàng (tối đa 15 nhóm).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGroupsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddGroup} className="mt-4 flex items-center gap-2">
              <input
                type="text"
                maxLength={40}
                value={newGroupName}
                onChange={(e) => {
                  setNewGroupName(e.target.value);
                  setGroupError(null);
                }}
                placeholder="Nhập tên nhóm mới (VD: Khách sỉ, Đại lý)..."
                className="flex-1 h-9 px-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
              />
              <button
                type="submit"
                disabled={savingGroups || customerGroups.length >= 15}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm nhóm
              </button>
            </form>

            {groupError && <p className="mt-2 text-xs text-red-400">{groupError}</p>}

            <div className="mt-4 bg-[#0c0e12] border border-white/[0.08] rounded divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
              {customerGroups.map((group) => {
                const count = groupMemberCounts.get(group) ?? 0;
                const disableDelete = savingGroups || customerGroups.length <= 1;
                return (
                  <div key={group} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{group}</p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        {count} khách hàng
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={disableDelete}
                      onClick={() => handleRemoveGroup(group)}
                      title={
                        customerGroups.length <= 1
                          ? 'Cần giữ ít nhất 1 nhóm khách'
                          : `Xóa nhóm ${group}`
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-400 bg-red-500/10 border border-red-500/30 rounded-[2px] hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3 h-3" />
                      Xóa
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end mt-5 pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setGroupsModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
              >
                Xong
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
