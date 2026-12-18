import { LogOut, Menu, Plus, UserCheck } from 'lucide-react';
import type { PeriodFilter, RouteKey } from '../types';

interface HeaderBarProps {
  activeRoute: RouteKey;
  selectedBranch: string;
  branches: string[];
  onBranchChange: (branch: string) => void;
  period: PeriodFilter;
  onPeriodChange: (period: PeriodFilter) => void;
  onOpenMobileMenu: () => void;
  onQuickPos: () => void;
  activeStaffName?: string;
  activeStaffAvatar?: string;
  onOpenStaffSwitch: () => void;
  onSignOut: () => void;
  canAccessPos?: boolean;
}

const ROUTE_TITLES: Record<RouteKey, string> = {
  'dashboard-v2': 'Tổng quan',
  pos: 'Bán hàng tại quầy (POS)',
  inventory: 'Kho hàng & Quản lý IMEI',
  repairs: 'Sửa chữa & Bảo hành',
  pawn: 'Cầm đồ & Trả góp',
  cashbook: 'Sổ quỹ & Dòng tiền',
  customers: 'Danh bạ khách hàng & Công nợ',
  staff: 'Nhân sự & Nhân viên',
  reports: 'Báo cáo tài chính',
  settings: 'Cài đặt cửa hàng',
};

const PERIOD_OPTIONS: { value: PeriodFilter; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: 'Tháng này' },
];

export function HeaderBar({
  activeRoute,
  selectedBranch,
  branches,
  onBranchChange,
  period,
  onPeriodChange,
  onOpenMobileMenu,
  onQuickPos,
  activeStaffName,
  activeStaffAvatar,
  onOpenStaffSwitch,
  onSignOut,
  canAccessPos = true,
}: HeaderBarProps) {
  const showPeriodSelector =
    activeRoute === 'dashboard-v2' ||
    activeRoute === 'cashbook' ||
    activeRoute === 'reports';

  return (
    <header className="sticky top-0 z-30 h-[60px] bg-[#0c0e12]/85 backdrop-blur-md border-b border-white/[0.08] px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Mở menu điều hướng"
          className="lg:hidden p-2 rounded text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0 text-sm">
          <span className="text-slate-400 font-mono text-xs hidden sm:inline whitespace-nowrap">
            Quản lý bán hàng /
          </span>
          <h1 className="font-display font-bold text-sm sm:text-base text-white truncate tracking-tight">
            {ROUTE_TITLES[activeRoute]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {showPeriodSelector && (
          <div
            role="group"
            aria-label="Chọn khoảng thời gian"
            className="hidden md:flex items-center gap-0.5 p-0.5 bg-[#13171f] border border-white/[0.08] rounded"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onPeriodChange(opt.value)}
                className={`px-3 py-1.5 text-[11px] font-mono rounded-[2px] transition-colors whitespace-nowrap shrink-0 ${
                  period === opt.value
                    ? 'bg-[#2563eb] text-white font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <select
          aria-label="Chọn chi nhánh"
          value={selectedBranch}
          onChange={(e) => onBranchChange(e.target.value)}
          className="h-8 px-3 text-xs font-medium text-slate-100 bg-[#13171f] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
        >
          <option value="all">Tất cả chi nhánh</option>
          {branches.map((br) => (
            <option key={br} value={br}>
              {br}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onOpenStaffSwitch}
          title="Đổi nhân sự trực ca"
          className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-200 bg-[#13171f] border border-white/[0.08] hover:border-blue-500/40 rounded whitespace-nowrap shrink-0"
        >
          {activeStaffAvatar ? (
            <img
              src={activeStaffAvatar}
              alt={activeStaffName || 'Ảnh nhân sự'}
              className="w-4 h-4 rounded-[2px] object-cover shrink-0"
            />
          ) : (
            <UserCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          )}
          <span className="max-w-[120px] truncate">{activeStaffName || 'Ca trực'}</span>
        </button>

        {activeRoute !== 'pos' && canAccessPos && (
          <button
            type="button"
            onClick={onQuickPos}
            className="h-8 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Tạo đơn POS</span>
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          title="Đăng xuất khỏi ứng dụng"
          aria-label="Đăng xuất"
          className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 bg-[#13171f] border border-white/[0.08] hover:text-white hover:border-red-500/40 rounded whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden xl:inline">Đăng xuất</span>
        </button>
      </div>
    </header>
  );
}
