import { useMemo, useState } from 'react';
import { Barcode, Minus, Pencil, Plus, Printer, Search, Smartphone, Trash2 } from 'lucide-react';
import type { CreateInventoryInput, UpdateInventoryInput } from '../hooks/useStoreData';
import {
  formatVND,
  type InventoryItem,
  type InventoryStatus,
  type ProductCategory,
  type StoreConfig,
} from '../types';

interface InventoryViewProps {
  store: StoreConfig;
  selectedBranch: string;
  inventory: InventoryItem[];
  canDeleteInventory?: boolean;
  onAddInventory: (input: CreateInventoryInput) => Promise<void>;
  onUpdateInventory: (itemId: string, patch: UpdateInventoryInput) => Promise<void>;
  onDeleteInventory: (itemId: string) => Promise<void>;
  onQuickSell: (itemId: string) => void;
}

const STATUS_LABELS: Record<InventoryStatus, string> = {
  in_stock: 'Còn hàng',
  sold: 'Hết hàng / Đã bán',
  repairing: 'Đang sửa',
  pawned: 'Đang cầm',
};

export function InventoryView({
  store,
  selectedBranch,
  inventory,
  canDeleteInventory = true,
  onAddInventory,
  onUpdateInventory,
  onDeleteInventory,
  onQuickSell,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InventoryStatus>('all');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<InventoryItem | null>(null);
  const [barcodeItem, setBarcodeItem] = useState<InventoryItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Add form state
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Điện thoại');
  const [brand, setBrand] = useState('Apple');
  const [imei, setImei] = useState('');
  const [condition, setCondition] = useState('New Seal VN/A');
  const [quantity, setQuantity] = useState('1');
  const [costPrice, setCostPrice] = useState('22000000');
  const [sellPrice, setSellPrice] = useState('24900000');
  const [branch, setBranch] = useState(store.branches[0] || 'CN Quận 1');
  const [warrantyMonths, setWarrantyMonths] = useState('12');

  // Edit form state
  const [editQty, setEditQty] = useState('1');
  const [editCondition, setEditCondition] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [editCostPrice, setEditCostPrice] = useState('');
  const [editSellPrice, setEditSellPrice] = useState('');
  const [editWarranty, setEditWarranty] = useState('12');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (selectedBranch !== 'all' && item.branch !== selectedBranch) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.imei.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q)
      );
    });
  }, [inventory, selectedBranch, statusFilter, search]);

  const { totalStockValue, totalUnits } = useMemo(() => {
    const inStock = filtered.filter((i) => i.status === 'in_stock' && i.quantity > 0);
    return {
      totalStockValue: inStock.reduce((sum, i) => sum + i.costPrice * i.quantity, 0),
      totalUnits: inStock.reduce((sum, i) => sum + i.quantity, 0),
    };
  }, [filtered]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const imageKey =
        category === 'Laptop' ? 'laptop' : category === 'Đồng hồ' ? 'watch' : 'phone';
      await onAddInventory({
        sku: sku || `SKU-${Date.now().toString().slice(-4)}`,
        name,
        category,
        brand,
        imei,
        condition,
        quantity: Math.max(0, Number(quantity) || 0),
        costPrice: Number(costPrice) || 0,
        sellPrice: Number(sellPrice) || 0,
        branch,
        warrantyMonths: Number(warrantyMonths) || 12,
        imageKey,
      });
      setAddModalOpen(false);
      setName('');
      setSku('');
      setImei('');
      setQuantity('1');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setEditQty(String(item.quantity));
    setEditCondition(item.condition);
    setEditBranch(item.branch);
    setEditCostPrice(String(item.costPrice));
    setEditSellPrice(String(item.sellPrice));
    setEditWarranty(String(item.warrantyMonths));
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    try {
      await onUpdateInventory(editingItem.id, {
        quantity: Math.max(0, Math.round(Number(editQty) || 0)),
        costPrice: Math.max(0, Number(editCostPrice) || 0),
        sellPrice: Math.max(0, Number(editSellPrice) || 0),
        condition: editCondition,
        branch: editBranch,
        warrantyMonths: Math.max(0, Math.round(Number(editWarranty) || 0)),
      });
      setEditingItem(null);
    } finally {
      setSaving(false);
    }
  };

  const handleStepQuantity = async (item: InventoryItem, delta: number) => {
    const nextQty = Math.max(0, (item.quantity ?? 0) + delta);
    if (nextQty === item.quantity) return;
    setUpdatingId(item.id);
    try {
      await onUpdateInventory(item.id, {
        quantity: nextQty,
        costPrice: item.costPrice,
        sellPrice: item.sellPrice,
        condition: item.condition,
        branch: item.branch,
        warrantyMonths: item.warrantyMonths,
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setSaving(true);
    try {
      await onDeleteInventory(deletingItem.id);
      setDeletingItem(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-[#13171f] border border-white/[0.08] rounded p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên máy, SKU hoặc IMEI..."
              className="w-full h-9 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
            />
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#0c0e12] border border-white/[0.08] rounded">
            {(['all', 'in_stock', 'sold', 'pawned'] as const).map((st) => (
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
                {st === 'all' ? 'Tất cả' : st === 'sold' ? 'Đã bán' : STATUS_LABELS[st]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-[11px] text-slate-400">
              Tổng vốn tồn kho ({totalUnits} máy/SP)
            </p>
            <p className="font-mono font-bold text-sm text-white tabular-nums">
              {formatVND(totalStockValue)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Nhập máy IMEI mới
          </button>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-[#13171f] border border-white/[0.08] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#090b0e] font-mono text-[10px] tracking-wider text-slate-400">
                <th className="py-3 px-3">Sản phẩm &amp; SKU</th>
                <th className="py-3 px-2.5">Số IMEI / Serial</th>
                <th className="py-3 px-2.5 text-center">Số lượng</th>
                <th className="py-3 px-2.5">Tình trạng</th>
                <th className="py-3 px-2.5 text-right">Giá nhập</th>
                <th className="py-3 px-2.5 text-right">Giá bán</th>
                <th className="py-3 px-2.5">Trạng thái</th>
                <th className="py-3 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    Chưa có thiết bị nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-3">
                      <p className="font-semibold text-white">{item.name}</p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        {item.sku} · {item.category}
                      </p>
                    </td>
                    <td className="py-3 px-2.5 font-mono text-slate-200 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-slate-500" />
                        {item.imei}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <div className="inline-flex items-center justify-center gap-1 bg-[#1a202c] border border-white/[0.08] rounded-[2px] px-1 py-0.5 mx-auto">
                        <button
                          type="button"
                          disabled={updatingId === item.id || item.quantity <= 0}
                          onClick={() => handleStepQuantity(item, -1)}
                          aria-label={`Giảm số lượng ${item.name}`}
                          className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-[2px] disabled:opacity-35"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="Nhấn để nhập số lượng chi tiết"
                          className="min-w-[28px] px-1 text-center font-mono font-bold text-white tabular-nums hover:text-blue-400"
                        >
                          {item.quantity}
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === item.id}
                          onClick={() => handleStepQuantity(item, 1)}
                          aria-label={`Tăng số lượng ${item.name}`}
                          className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-[2px] disabled:opacity-35"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-slate-300 whitespace-nowrap">
                      {item.condition}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                      {formatVND(item.costPrice)}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono font-bold text-blue-400 tabular-nums whitespace-nowrap">
                      {formatVND(item.sellPrice)}
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          item.status === 'in_stock' && item.quantity > 0
                            ? 'text-emerald-400'
                            : item.status === 'pawned'
                              ? 'text-amber-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {item.status === 'in_stock' && item.quantity <= 0
                          ? 'Hết hàng'
                          : STATUS_LABELS[item.status]}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] hover:text-white rounded-[2px]"
                      >
                        <Pencil className="w-3 h-3" />
                        Sửa SL
                      </button>
                      <button
                        type="button"
                        onClick={() => setBarcodeItem(item)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] hover:text-white rounded-[2px]"
                      >
                        <Barcode className="w-3.5 h-3.5" />
                        In tem
                      </button>
                      {item.status === 'in_stock' && item.quantity > 0 && (
                        <button
                          type="button"
                          onClick={() => onQuickSell(item.id)}
                          className="px-2 py-1 text-[11px] font-semibold text-white bg-[#2563eb] hover:bg-blue-500 rounded-[2px]"
                        >
                          Xuất bán
                        </button>
                      )}
                      {canDeleteInventory && (
                        <button
                          type="button"
                          onClick={() => setDeletingItem(item)}
                          aria-label={`Xóa sản phẩm ${item.name}`}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-400 bg-red-500/10 border border-red-500/25 hover:bg-red-500/20 rounded-[2px]"
                        >
                          <Trash2 className="w-3 h-3" />
                          Xóa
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

      {/* Add Inventory Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-lg w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Nhập kho thiết bị theo IMEI / Serial
            </h3>
            <form onSubmit={handleAddSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Tên máy &amp; cấu hình</label>
                <input
                  type="text"
                  required
                  placeholder="VD: iPhone 16 Pro 256GB Titan Tự Nhiên"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Số IMEI / Serial</label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    placeholder="356991084520001"
                    value={imei}
                    onChange={(e) => setImei(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Mã SKU</label>
                  <input
                    type="text"
                    placeholder="IP16P-256-TN"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Nhóm hàng</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProductCategory)}
                    className="w-full h-9 px-2 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  >
                    <option value="Điện thoại">Điện thoại</option>
                    <option value="Laptop">Laptop</option>
                    <option value="Đồng hồ">Đồng hồ</option>
                    <option value="Phụ kiện">Phụ kiện</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Hãng</label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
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

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Tình trạng máy</label>
                  <input
                    type="text"
                    required
                    value={condition}
                    onChange={(e) => setCondition(e.target.value)}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Giá nhập (VNĐ)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Giá bán (VNĐ)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 w-full sm:w-80">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Số lượng nhập</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Bảo hành (tháng)</label>
                  <input
                    type="number"
                    min={0}
                    max={36}
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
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
                  {saving ? 'Đang lưu...' : 'Lưu vào kho'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Quantity & Pricing Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <h3 className="font-display font-bold text-lg text-white">
              Chỉnh sửa số lượng &amp; thông tin hàng hóa
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              {editingItem.name} · <span className="font-mono">{editingItem.sku}</span>
            </p>

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Số lượng tồn kho
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono font-bold text-white bg-[#1a202c] border border-[#2563eb]/60 rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Bảo hành (tháng)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={36}
                    value={editWarranty}
                    onChange={(e) => setEditWarranty(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Giá nhập (VNĐ)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={editCostPrice}
                    onChange={(e) => setEditCostPrice(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Giá bán (VNĐ)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={editSellPrice}
                    onChange={(e) => setEditSellPrice(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Tình trạng</label>
                  <input
                    type="text"
                    required
                    value={editCondition}
                    onChange={(e) => setEditCondition(e.target.value)}
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Chi nhánh</label>
                  <select
                    value={editBranch}
                    onChange={(e) => setEditBranch(e.target.value)}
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

              <p className="text-[11px] text-slate-400">
                Khi số lượng về <span className="font-mono text-white">0</span>, trạng thái tự chuyển sang Hết hàng / Đã bán và ẩn khỏi màn hình bán nhanh POS.
              </p>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
                {canDeleteInventory ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editingItem;
                      setEditingItem(null);
                      setDeletingItem(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/25 rounded hover:bg-red-500/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa sản phẩm
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                  >
                    {saving ? 'Đang cập nhật...' : 'Cập nhật hàng hóa'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barcode Label Print Modal */}
      {barcodeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-sm w-full p-6 text-center">
            <h3 className="font-display font-bold text-base text-white mb-3">
              Tem mã vạch sản phẩm
            </h3>
            <div className="p-4 bg-white text-slate-900 border-2 border-dashed border-slate-400 rounded space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wide">{store.name}</p>
              <p className="text-sm font-semibold">{barcodeItem.name}</p>
              <div className="py-2 flex justify-center">
                <div className="flex items-end gap-0.5 h-10">
                  {barcodeItem.imei.split('').map((ch, idx) => (
                    <span
                      key={idx}
                      style={{ width: `${(Number(ch.charCodeAt(0)) % 3) + 1}px` }}
                      className="h-full bg-slate-900 inline-block"
                    />
                  ))}
                </div>
              </div>
              <p className="font-mono text-xs">{barcodeItem.imei}</p>
              <p className="font-mono font-bold text-base text-blue-700 tabular-nums">
                {formatVND(barcodeItem.sellPrice)}
              </p>
            </div>
            <div className="mt-5 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-200 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
              >
                <Printer className="w-3.5 h-3.5" />
                In tem 50x30mm
              </button>
              <button
                type="button"
                onClick={() => setBarcodeItem(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Product Modal */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-sm w-full p-6">
            <h3 className="font-display font-bold text-base text-white">
              Xóa sản phẩm khỏi kho?
            </h3>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Bạn có chắc muốn xóa <span className="text-white font-semibold">{deletingItem.name}</span> (IMEI:{' '}
              <span className="font-mono text-slate-200">{deletingItem.imei}</span>)? Thao tác này không thể hoàn tác.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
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
                {saving ? 'Đang xóa...' : 'Xóa sản phẩm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
