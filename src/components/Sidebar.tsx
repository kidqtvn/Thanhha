import {
  BarChart3,
  BookOpen,
  Cloud,
  Landmark,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  ShoppingCart,
  UserCheck,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { PRODUCT_IMAGES, type RouteKey, type StaffMember } from '../types';

interface SidebarProps {
  activeRoute: RouteKey;
  allowedRoutes: RouteKey[];
  onNavigate: (route: RouteKey) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  storeName: string;
  user: User | null;
  isCloudMode: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  activeStaff: StaffMember | null;
  onOpenStaffSwitch: () => void;
  repairPendingCount: number;
  overdueContractCount: number;
}

const NAV_ITEMS: {
  key: RouteKey;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'main' | 'ops' | 'admin';
}[] = [
  { key: 'dashboard-v2', label: 'Tổng quan', icon: LayoutDashboard, group: 'main' },
  { key: 'pos', label: 'Bán hàng (POS)', icon: ShoppingCart, group: 'main' },
  { key: 'inventory', label: 'Kho hàng & IMEI', icon: Package, group: 'ops' },
  { key: 'repairs', label: 'Sửa chữa & Bảo hành', icon: Wrench, group: 'ops' },
  { key: 'pawn', label: 'Cầm đồ & Trả góp', icon: Landmark, group: 'ops' },
  { key: 'cashbook', label: 'Sổ quỹ thu chi', icon: BookOpen, group: 'admin' },
  { key: 'customers', label: 'Danh bạ khách hàng', icon: Users, group: 'admin' },
  { key: 'staff', label: 'Nhân sự & Nhân viên', icon: UserCog, group: 'admin' },
  { key: 'reports', label: 'Báo cáo tài chính', icon: BarChart3, group: 'admin' },
  { key: 'settings', label: 'Cài đặt cửa hàng', icon: Settings, group: 'admin' },
];

export function Sidebar({
  activeRoute,
  allowedRoutes,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  storeName,
  user,
  isCloudMode,
  onSignIn,
  onSignOut,
  activeStaff,
  onOpenStaffSwitch,
  repairPendingCount,
  overdueContractCount,
}: SidebarProps) {
  const mainItems = NAV_ITEMS.filter((i) => i.group === 'main' && allowedRoutes.includes(i.key));
  const opsItems = NAV_ITEMS.filter((i) => i.group === 'ops' && allowedRoutes.includes(i.key));
  const adminItems = NAV_ITEMS.filter((i) => i.group === 'admin' && allowedRoutes.includes(i.key));
  const renderNavItem = (item: (typeof NAV_ITEMS)[number]) => {
    const Icon = item.icon;
    const isActive = activeRoute === item.key;
    const count =
      item.key === 'repairs'
        ? repairPendingCount
        : item.key === 'pawn'
          ? overdueContractCount
          : 0;

    return (
      <button
        key={item.key}
        type="button"
        onClick={() => {
          onNavigate(item.key);
          onCloseMobile();
        }}
        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded text-[13px] font-medium border transition-colors whitespace-nowrap ${
          isActive
            ? 'bg-[#13171f] border-white/[0.08] text-white'
            : 'border-transparent text-slate-400 hover:bg-[#13171f]/60 hover:text-slate-100'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-blue-400' : ''}`} />
          <span className="truncate">{item.label}</span>
        </span>
        {count > 0 && (
          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-[2px] bg-amber-500/15 text-amber-400 font-bold tabular-nums shrink-0">
            {count}
          </span>
        )}
      </button>
    );
  };

  const content = (
    <div className="flex flex-col justify-between h-full bg-[#090b0e] text-slate-100 w-[260px] select-none">
      <div className="flex-1 flex flex-col min-h-0">
        {/* Brand header */}
        <div className="px-5 pt-5 pb-4 border-b border-white/[0.08]">
          <div className="flex items-center justify-between">
            <a
              href="#/dashboard-v2"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('dashboard-v2');
                onCloseMobile();
              }}
              className="flex items-center gap-3 min-w-0"
            >
              <div className="w-8 h-8 rounded bg-[#2563eb] shadow-[0_0_12px_rgba(37,99,235,0.28)] flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <rect x="6" y="3" width="12" height="18" rx="2" />
                  <path d="M10 17h4" />
                </svg>
              </div>
              <span className="font-display font-extrabold text-lg tracking-tight text-slate-100 whitespace-nowrap">
                Thanh Hà
              </span>
            </a>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Đóng menu"
              className="lg:hidden p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Store descriptor */}
          <div className="mt-4 px-3 py-2.5 bg-white/[0.02] border border-white/[0.08] rounded">
            <p className="font-mono text-[10px] tracking-wider text-slate-400">
              Cửa hàng đang quản lý
            </p>
            <p className="text-[13px] font-semibold text-slate-100 truncate mt-0.5">{storeName}</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {mainItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 font-mono text-[10px] tracking-widest text-slate-400/70 mb-1.5">
                Bán hàng &amp; Tổng quan
              </p>
              {mainItems.map(renderNavItem)}
            </div>
          )}

          {opsItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 font-mono text-[10px] tracking-widest text-slate-400/70 mb-1.5">
                Kho · Sửa chữa · Tài chính
              </p>
              {opsItems.map(renderNavItem)}
            </div>
          )}

          {adminItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 font-mono text-[10px] tracking-widest text-slate-400/70 mb-1.5">
                Quản trị &amp; Báo cáo
              </p>
              {adminItems.map(renderNavItem)}
            </div>
          )}
        </nav>
      </div>

      {/* Account & Cloud Sync Footer */}
      <div className="p-4 border-t border-white/[0.08] shrink-0 space-y-2.5">
        <button
          type="button"
          onClick={onOpenStaffSwitch}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded text-left bg-[#13171f] border border-white/[0.08] hover:border-blue-500/40 transition-colors"
        >
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] text-slate-400 truncate">Nhân sự trực ca</p>
            <p className="text-xs font-semibold text-white truncate">
              {activeStaff?.name || 'Chủ cửa hàng'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono text-blue-400 bg-[#2563eb]/15 rounded-[2px] shrink-0">
            <UserCheck className="w-3 h-3" />
            Đổi ca
          </span>
        </button>

        <div className="flex items-center gap-2.5">
          <img
            src={activeStaff?.avatar || user?.photoURL || PRODUCT_IMAGES.avatar}
            alt="Ảnh đại diện tài khoản"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded object-cover bg-[#1a202c] border border-white/[0.08] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {isCloudMode
                ? user?.displayName || activeStaff?.name || 'Chủ cửa hàng'
                : activeStaff?.name || 'Nhân viên cửa hàng'}
            </p>
            <p className="font-mono text-[10px] text-slate-400 truncate">
              {isCloudMode
                ? user?.email
                : activeStaff?.role || 'Phiên đăng nhập nhân viên'}
            </p>
          </div>
        </div>

        {!isCloudMode && (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded text-[11px] font-mono text-blue-400 bg-[#2563eb]/12 border border-[#2563eb]/40 hover:bg-[#2563eb]/20 transition-colors whitespace-nowrap"
          >
            <Cloud className="w-3.5 h-3.5 shrink-0" />
            Kết nối Cloud Google
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded text-[11px] font-mono text-slate-300 bg-[#1a202c] border border-white/[0.08] hover:text-white hover:border-red-500/40 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          Đăng xuất
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0 border-r border-white/[0.08]">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full border-r border-white/[0.08]">{content}</div>
        </div>
      )}
    </>
  );
}
