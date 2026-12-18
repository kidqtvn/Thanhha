import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Crown,
  Database,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { AvatarField } from './components/AvatarField';
import { CashbookView } from './components/CashbookView';
import { CustomersView } from './components/CustomersView';
import { DashboardV2 } from './components/DashboardV2';
import { HeaderBar } from './components/HeaderBar';
import { InventoryView } from './components/InventoryView';
import { LoginScreen } from './components/LoginScreen';
import { PawnInstallmentView } from './components/PawnInstallmentView';
import { PosView } from './components/PosView';
import { ReportsView, SettingsView } from './components/ReportsSettingsView';
import { RepairsView } from './components/RepairsView';
import { Sidebar } from './components/Sidebar';
import { StaffView } from './components/StaffView';
import { useStoreData } from './hooks/useStoreData';
import { getStaffInitials } from './lib/avatar';
import {
  computeContractMetrics,
  type CustomerRecord,
  DEFAULT_CUSTOMER_GROUPS,
  type FundAccount,
  generateDocId,
  inferStaffRoleKey,
  type PeriodFilter,
  type RouteKey,
  type StaffMember,
} from './types';

const STAFF_SESSION_STORAGE_KEY = 'chviet_staff_session_v1';

function mapAuthErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép pop-up và thử lại.';
  }
  if (raw.includes('auth/cancelled-popup-request')) {
    return 'Yêu cầu đăng nhập trước đó đã bị hủy, vui lòng thử lại.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Lỗi kết nối mạng, vui lòng kiểm tra Internet và thử lại.';
  }
  return 'Đăng nhập Google không thành công, vui lòng thử lại.';
}

const VALID_ROUTES: RouteKey[] = [
  'dashboard-v2',
  'pos',
  'inventory',
  'repairs',
  'pawn',
  'cashbook',
  'customers',
  'staff',
  'reports',
  'settings',
];

function parseHashRoute(): RouteKey {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as RouteKey;
  if (VALID_ROUTES.includes(raw)) {
    return raw;
  }
  return 'dashboard-v2';
}

export default function App() {
  const [activeRoute, setActiveRoute] = useState<RouteKey>(() => parseHashRoute());
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [period, setPeriod] = useState<PeriodFilter>('today');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [posPreselectId, setPosPreselectId] = useState<string | null>(null);
  const [seedingCloud, setSeedingCloud] = useState(false);
  const [authBannerError, setAuthBannerError] = useState<string | null>(null);

  const [staffSessionId, setStaffSessionId] = useState<string>(() => {
    try {
      return sessionStorage.getItem(STAFF_SESSION_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [activeStaffId, setActiveStaffId] = useState<string>(() => {
    try {
      return sessionStorage.getItem(STAFF_SESSION_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [staffSwitchOpen, setStaffSwitchOpen] = useState(false);
  const [staffSwitchNotice, setStaffSwitchNotice] = useState<string | null>(null);
  const [pinTargetStaff, setPinTargetStaff] = useState<StaffMember | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [addingOwnerOpen, setAddingOwnerOpen] = useState(false);
  const [ownerNameInput, setOwnerNameInput] = useState('');
  const [ownerPhoneInput, setOwnerPhoneInput] = useState('');
  const [ownerAvatarInput, setOwnerAvatarInput] = useState('');
  const [ownerPinInput, setOwnerPinInput] = useState('');
  const [savingOwner, setSavingOwner] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetMode, setResetMode] = useState<'transactions' | 'all'>('transactions');
  const [resetConfirmed, setResetConfirmed] = useState(false);
  const [resettingStore, setResettingStore] = useState(false);

  const {
    user,
    authReady,
    isCloudMode,
    cloudLoading,
    store,
    inventory,
    invoices,
    repairs,
    contracts,
    cashbook,
    customers,
    signInWithGoogle,
    signOutUser,
    seedCloudDemoData,
    createSale,
    cancelAndRefundInvoice,
    addInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    createRepairTicket,
    updateRepairStatus,
    deleteRepairTicket,
    createContract,
    recordContractPayment,
    deleteContract,
    addCashbookEntry,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    updateStoreConfig,
    resetStoreData,
  } = useStoreData();

  const staffSessionMember = useMemo(() => {
    if (!staffSessionId) return null;
    const found = store.staff.find((s) => s.id === staffSessionId);
    if (!found) return null;
    if (!found.pin || found.pin.trim().length < 4) return null;
    return found;
  }, [store.staff, staffSessionId]);

  const isAuthenticated = isCloudMode || Boolean(staffSessionMember);

  const activeStaff = useMemo(() => {
    if (!isAuthenticated) return null;
    if (!isCloudMode) {
      return staffSessionMember;
    }
    if (store.staff.length === 0) return null;
    const bySelected = activeStaffId ? store.staff.find((s) => s.id === activeStaffId) : null;
    if (bySelected) return bySelected;

    const userEmail = user?.email?.trim().toLowerCase();
    if (userEmail) {
      const byEmail = store.staff.find((s) => s.email?.trim().toLowerCase() === userEmail);
      if (byEmail) return byEmail;
    }
    return (
      store.staff.find((s) => inferStaffRoleKey(s.role, s.roleKey) === 'owner') ||
      store.staff[0]
    );
  }, [isAuthenticated, isCloudMode, staffSessionMember, store.staff, activeStaffId, user?.email]);

  // Staff role restrictions will be configured later ("nhân viên sẽ được cấp quyền hạn sau")
  const allowedRoutes = VALID_ROUTES;
  const canCancelInvoice = true;
  const canDeleteCustomer = true;

  useEffect(() => {
    if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
      window.location.replace('#/dashboard-v2');
    }
    const onHashChange = () => {
      setActiveRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!allowedRoutes.includes(activeRoute)) {
      window.location.hash = '#/dashboard-v2';
      setActiveRoute('dashboard-v2');
    }
  }, [allowedRoutes, activeRoute]);

  const navigateTo = (route: RouteKey) => {
    if (!allowedRoutes.includes(route)) return;
    window.location.hash = `#/${route}`;
    setActiveRoute(route);
  };

  const handleQuickSellItem = (itemId: string) => {
    if (!allowedRoutes.includes('pos')) return;
    setPosPreselectId(itemId);
    navigateTo('pos');
  };

  const commitActiveStaff = (member: StaffMember) => {
    setActiveStaffId(member.id);
    if (!isCloudMode) {
      setStaffSessionId(member.id);
      try {
        sessionStorage.setItem(STAFF_SESSION_STORAGE_KEY, member.id);
      } catch {
        // Ignore sessionStorage write failures
      }
    }
    setPinTargetStaff(null);
    setPinInput('');
    setPinError(null);
    setStaffSwitchNotice(null);
    setStaffSwitchOpen(false);
  };

  const handleStaffLogin = (member: StaffMember) => {
    setAuthBannerError(null);
    setStaffSessionId(member.id);
    setActiveStaffId(member.id);
    try {
      sessionStorage.setItem(STAFF_SESSION_STORAGE_KEY, member.id);
    } catch {
      // Ignore sessionStorage write failures
    }
  };

  const handlePickStaff = (member: StaffMember) => {
    setStaffSwitchNotice(null);
    if (member.id === activeStaff?.id) {
      setStaffSwitchOpen(false);
      return;
    }
    if (member.pin && member.pin.trim().length > 0) {
      setPinTargetStaff(member);
      setPinInput('');
      setPinError(null);
    } else if (!isCloudMode) {
      setStaffSwitchNotice(
        `Tài khoản ${member.name} chưa cài mã PIN nên không thể đổi trực tiếp khi chưa kết nối tài khoản Google.`,
      );
    } else {
      commitActiveStaff(member);
    }
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTargetStaff) return;
    if (pinInput.trim() === (pinTargetStaff.pin || '').trim()) {
      commitActiveStaff(pinTargetStaff);
    } else {
      setPinError('Mã PIN không chính xác, vui lòng thử lại.');
    }
  };

  const handleOpenAddOwner = () => {
    setOwnerNameInput(user?.displayName || 'Chủ cửa hàng');
    setOwnerPhoneInput(store.phone || '0908.668.899');
    setOwnerAvatarInput('');
    setOwnerPinInput('');
    setAddingOwnerOpen(true);
  };

  const handleCreateOwnerAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = ownerNameInput.trim().slice(0, 100);
    const trimmedPhone = ownerPhoneInput.trim().slice(0, 24);
    if (!trimmedName || trimmedPhone.length < 6 || store.staff.length >= 20) return;

    const cleanPin = ownerPinInput.replace(/[^\d]/g, '').slice(0, 8);
    if (cleanPin.length > 0 && cleanPin.length < 4) return;

    setSavingOwner(true);
    try {
      const cleanEmail = user?.email ? user.email.trim().toLowerCase().slice(0, 120) : '';
      const newOwner: StaffMember = {
        id: generateDocId('nv'),
        name: trimmedName,
        phone: trimmedPhone,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(ownerAvatarInput ? { avatar: ownerAvatarInput } : {}),
        role: 'Chủ cửa hàng (Toàn quyền)',
        roleKey: 'owner',
        pin: cleanPin,
        branch: 'Toàn hệ thống',
      };
      await updateStoreConfig({ staff: [newOwner, ...store.staff] });
      setAddingOwnerOpen(false);
      setOwnerAvatarInput('');
      commitActiveStaff(newOwner);
    } finally {
      setSavingOwner(false);
    }
  };

  const handleSignIn = async () => {
    setAuthBannerError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthBannerError(mapAuthErrorMessage(err));
    }
  };

  const handleSignOut = async () => {
    setStaffSessionId('');
    setActiveStaffId('');
    setStaffSwitchOpen(false);
    setResetModalOpen(false);
    setMobileMenuOpen(false);
    setAuthBannerError(null);
    try {
      sessionStorage.removeItem(STAFF_SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    if (user) {
      await signOutUser();
    }
  };

  const handleSeedCloud = async () => {
    setSeedingCloud(true);
    try {
      await seedCloudDemoData();
    } finally {
      setSeedingCloud(false);
    }
  };

  const handleRecordShiftCheck = async (actualCash: number, note: string) => {
    await addCashbookEntry({
      txType: 'thu',
      category: 'Kiểm quỹ chốt ca',
      fundAccount: 'cash',
      amount: 0,
      note: `${note} · Tiền mặt kiểm đếm: ${actualCash.toLocaleString('vi-VN')} đ`,
      branch: selectedBranch === 'all' ? store.branches[0] || 'CN Quận 1' : selectedBranch,
      refCode: `SHIFT-${new Date().toISOString().slice(0, 10)}`,
      staffName: activeStaff?.name,
    });
  };

  const handleAdjustFundBalance = async (
    fundAccount: FundAccount,
    currentBalance: number,
    nextBalance: number,
    note: string,
  ) => {
    const diff = Math.round(nextBalance - currentBalance);
    if (diff === 0) return;
    const fundLabel =
      fundAccount === 'cash'
        ? 'Tiền mặt'
        : fundAccount === 'bank'
          ? 'Ngân hàng'
          : 'Ví điện tử';
    await addCashbookEntry({
      txType: diff > 0 ? 'thu' : 'chi',
      category: 'Điều chỉnh số dư quỹ',
      fundAccount,
      amount: Math.abs(diff),
      note: `${note.trim() || 'Điều chỉnh số dư quỹ'} (${fundLabel}: ${currentBalance.toLocaleString('vi-VN')} → ${nextBalance.toLocaleString('vi-VN')} đ)`,
      branch: selectedBranch === 'all' ? store.branches[0] || 'CN Quận 1' : selectedBranch,
      refCode: `ADJ-${fundAccount.toUpperCase()}`,
      staffName: activeStaff?.name,
    });
  };

  const handleCollectCustomerDebt = async (customer: CustomerRecord, amount: number) => {
    const collected = Math.min(customer.debtBalance, Math.max(0, amount));
    if (collected <= 0) return;
    await updateCustomer(customer.id, {
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      tier: customer.tier,
      totalSpent: customer.totalSpent + collected,
      debtBalance: Math.max(0, customer.debtBalance - collected),
      notes: customer.notes,
    });
    await addCashbookEntry({
      txType: 'thu',
      category: 'Thu công nợ khách hàng',
      fundAccount: 'cash',
      amount: collected,
      note: `Thu công nợ ${customer.name} (${customer.phone})`,
      branch: selectedBranch === 'all' ? store.branches[0] || 'CN Quận 1' : selectedBranch,
      refCode: `DEBT-${customer.phone.replace(/[^\d]/g, '').slice(-6) || 'KH'}`,
      staffName: activeStaff?.name,
    });
  };

  const handleOpenResetModal = () => {
    setResetMode('transactions');
    setResetConfirmed(false);
    setResetModalOpen(true);
  };

  const handleConfirmResetStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetConfirmed) return;
    setResettingStore(true);
    try {
      await resetStoreData(resetMode);
      setResetModalOpen(false);
      setResetConfirmed(false);
    } finally {
      setResettingStore(false);
    }
  };

  const repairPendingCount = repairs.filter((r) => r.status !== 'returned').length;
  const overdueContractCount = contracts.filter((c) => computeContractMetrics(c).isAutoOverdue).length;
  const showCloudEmptySeedPrompt =
    isCloudMode && !cloudLoading && !store.seeded && inventory.length === 0 && invoices.length === 0;

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#0c0e12] text-slate-300">
        <Loader2 className="w-6 h-6 animate-spin text-[#2563eb]" />
        <p className="text-xs font-mono tracking-wide text-slate-400">
          Đang kiểm tra phiên đăng nhập...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    const unverifiedMsg =
      user && !user.emailVerified
        ? 'Tài khoản Google chưa xác thực email. Vui lòng sử dụng tài khoản Google đã xác thực.'
        : null;
    return (
      <LoginScreen
        storeName={store.name}
        staff={store.staff}
        authError={authBannerError || unverifiedMsg}
        onClearAuthError={() => setAuthBannerError(null)}
        onGoogleSignIn={handleSignIn}
        onStaffSignIn={handleStaffLogin}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#0c0e12] text-slate-100">
      <Sidebar
        activeRoute={activeRoute}
        allowedRoutes={allowedRoutes}
        onNavigate={navigateTo}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        storeName={store.name}
        user={user}
        isCloudMode={isCloudMode}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        activeStaff={activeStaff}
        onOpenStaffSwitch={() => {
          setPinTargetStaff(null);
          setPinInput('');
          setPinError(null);
          setStaffSwitchNotice(null);
          setAddingOwnerOpen(false);
          setStaffSwitchOpen(true);
        }}
        repairPendingCount={repairPendingCount}
        overdueContractCount={overdueContractCount}
      />

      <div
        className="flex-1 min-w-0 flex flex-col"
        style={{ background: 'radial-gradient(circle at 90% 10%, rgba(37,99,235,0.06), transparent 40%)' }}
      >
        <HeaderBar
          activeRoute={activeRoute}
          selectedBranch={selectedBranch}
          branches={store.branches}
          onBranchChange={setSelectedBranch}
          period={period}
          onPeriodChange={setPeriod}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickPos={() => navigateTo('pos')}
          activeStaffName={activeStaff?.name}
          activeStaffAvatar={activeStaff?.avatar}
          canAccessPos={allowedRoutes.includes('pos')}
          onSignOut={handleSignOut}
          onOpenStaffSwitch={() => {
            setPinTargetStaff(null);
            setPinInput('');
            setPinError(null);
            setStaffSwitchNotice(null);
            setAddingOwnerOpen(false);
            setStaffSwitchOpen(true);
          }}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-4">
          {authBannerError && (
            <div className="bg-red-500/10 border border-red-500/30 rounded px-4 py-2.5 text-xs text-red-300 flex items-center justify-between gap-4">
              <span>{authBannerError}</span>
              <button
                type="button"
                onClick={() => setAuthBannerError(null)}
                className="font-semibold hover:underline"
              >
                Đóng
              </button>
            </div>
          )}

          {!isCloudMode && authReady && (
            <div className="bg-[#2563eb]/[0.08] border border-[#2563eb]/25 rounded px-4 py-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-blue-300">
                <Cloud className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span>
                  Đang đăng nhập phiên nhân viên ({activeStaff?.name}). Kết nối Google để đồng bộ dữ liệu lên Cloud Firestore.
                </span>
              </div>
              <button
                type="button"
                onClick={handleSignIn}
                className="px-3 py-1 text-[11px] font-mono text-white border border-[#2563eb]/40 hover:bg-[#2563eb]/20 rounded-[2px] transition-colors whitespace-nowrap"
              >
                Kết nối Cloud Firestore
              </button>
            </div>
          )}

          {showCloudEmptySeedPrompt && (
            <div className="bg-[#13171f] border border-[#2563eb]/40 rounded px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Database className="w-5 h-5 text-blue-400 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Tài khoản Cloud mới chưa có dữ liệu cửa hàng
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Khởi tạo bộ dữ liệu mẫu Quản lý bán hàng (kho IMEI, hóa đơn, phiếu sửa chữa, cầm đồ, sổ quỹ) để trải nghiệm ngay.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSeedCloud}
                disabled={seedingCloud}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap"
              >
                {seedingCloud ? 'Đang khởi tạo...' : 'Khởi tạo dữ liệu mẫu'}
              </button>
            </div>
          )}

          {isCloudMode && cloudLoading ? (
            <div className="bg-[#13171f] border border-white/[0.08] rounded p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              <p className="text-sm">Đang đồng bộ dữ liệu cửa hàng từ Cloud Firestore...</p>
            </div>
          ) : (
            <>
              {activeRoute === 'dashboard-v2' && (
                <DashboardV2
                  store={store}
                  selectedBranch={selectedBranch}
                  period={period}
                  onPeriodChange={setPeriod}
                  inventory={inventory}
                  invoices={invoices}
                  repairs={repairs}
                  contracts={contracts}
                  cashbook={cashbook}
                  onNavigate={navigateTo}
                  onQuickSellItem={handleQuickSellItem}
                  onRecordShiftCheck={handleRecordShiftCheck}
                  onAdjustFundBalance={handleAdjustFundBalance}
                  onOpenResetStore={handleOpenResetModal}
                />
              )}

              {activeRoute === 'pos' && (
                <PosView
                  store={store}
                  selectedBranch={selectedBranch}
                  inventory={inventory}
                  invoices={invoices}
                  customers={customers}
                  preselectedItemId={posPreselectId}
                  activeStaffName={activeStaff?.name}
                  canCancelInvoice={canCancelInvoice}
                  onClearPreselect={() => setPosPreselectId(null)}
                  onCreateSale={createSale}
                  onCancelInvoice={(inv) => cancelAndRefundInvoice(inv, activeStaff?.name)}
                />
              )}

              {activeRoute === 'inventory' && (
                <InventoryView
                  store={store}
                  selectedBranch={selectedBranch}
                  inventory={inventory}
                  canDeleteInventory={true}
                  onAddInventory={addInventoryItem}
                  onUpdateInventory={updateInventoryItem}
                  onDeleteInventory={deleteInventoryItem}
                  onQuickSell={handleQuickSellItem}
                />
              )}

              {activeRoute === 'repairs' && (
                <RepairsView
                  store={store}
                  selectedBranch={selectedBranch}
                  repairs={repairs}
                  customers={customers}
                  onCreateRepair={createRepairTicket}
                  onAdvanceStatus={updateRepairStatus}
                  onDeleteRepair={deleteRepairTicket}
                />
              )}

              {activeRoute === 'pawn' && (
                <PawnInstallmentView
                  store={store}
                  selectedBranch={selectedBranch}
                  contracts={contracts}
                  onCreateContract={createContract}
                  onRecordPayment={recordContractPayment}
                  onDeleteContract={deleteContract}
                />
              )}

              {activeRoute === 'cashbook' && (
                <CashbookView
                  store={store}
                  selectedBranch={selectedBranch}
                  period={period}
                  cashbook={cashbook}
                  activeStaffName={activeStaff?.name}
                  onAddEntry={addCashbookEntry}
                />
              )}

              {activeRoute === 'customers' && (
                <CustomersView
                  customers={customers}
                  customerGroups={store.customerGroups ?? DEFAULT_CUSTOMER_GROUPS}
                  canDeleteCustomer={canDeleteCustomer}
                  onAddCustomer={addCustomer}
                  onUpdateCustomer={updateCustomer}
                  onDeleteCustomer={deleteCustomer}
                  onCollectDebt={handleCollectCustomerDebt}
                  onSaveCustomerGroups={(customerGroups) => updateStoreConfig({ customerGroups })}
                />
              )}

              {activeRoute === 'staff' && (
                <StaffView
                  store={store}
                  selectedBranch={selectedBranch}
                  activeStaffId={activeStaff?.id}
                  onSaveStaff={(staff) => updateStoreConfig({ staff })}
                  onSwitchStaff={handlePickStaff}
                />
              )}

              {activeRoute === 'reports' && (
                <ReportsView
                  selectedBranch={selectedBranch}
                  period={period}
                  invoices={invoices}
                  repairs={repairs}
                  cashbook={cashbook}
                />
              )}

              {activeRoute === 'settings' && (
                <SettingsView
                  store={store}
                  onSaveStore={updateStoreConfig}
                  onOpenResetStore={handleOpenResetModal}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Staff Switcher & PIN Modal */}
      {staffSwitchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            {addingOwnerOpen ? (
              <form onSubmit={handleCreateOwnerAccount} className="space-y-4">
                <div className="flex items-center gap-2 text-amber-400">
                  <Crown className="w-4 h-4" />
                  <span className="font-mono text-[11px] uppercase tracking-wider">Tài khoản Chủ cửa hàng</span>
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-white">
                    Thêm tài khoản Chủ cửa hàng
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Tài khoản Chủ cửa hàng có toàn quyền quản trị hệ thống, nhân sự và sổ quỹ.
                  </p>
                </div>

                <AvatarField
                  name={ownerNameInput}
                  value={ownerAvatarInput}
                  isOwner={true}
                  onChange={setOwnerAvatarInput}
                />

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Họ và tên chủ cửa hàng</label>
                  <input
                    type="text"
                    required
                    value={ownerNameInput}
                    onChange={(e) => setOwnerNameInput(e.target.value)}
                    placeholder="VD: Nguyễn Quốc Thành"
                    className="w-full h-9 px-3 text-sm text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={ownerPhoneInput}
                    onChange={(e) => setOwnerPhoneInput(e.target.value)}
                    placeholder="0908.668.899"
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Mã PIN bảo vệ (tùy chọn, 4-8 chữ số)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={ownerPinInput}
                    onChange={(e) => setOwnerPinInput(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
                    placeholder="Để trống nếu không cần PIN"
                    className="w-full h-9 px-3 text-sm font-mono text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setAddingOwnerOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    disabled={savingOwner}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500 disabled:opacity-60"
                  >
                    {savingOwner ? 'Đang tạo...' : 'Tạo & Dùng tài khoản này'}
                  </button>
                </div>
              </form>
            ) : !pinTargetStaff ? (
              <>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 text-blue-400">
                    <UserCheck className="w-4 h-4" />
                    <span className="font-mono text-[11px] uppercase tracking-wider">Tài khoản trực quầy</span>
                  </div>
                  {isCloudMode && store.staff.length < 20 && (
                    <button
                      type="button"
                      onClick={handleOpenAddOwner}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-[2px] hover:bg-amber-500/20"
                    >
                      <UserPlus className="w-3 h-3" />
                      Thêm Chủ cửa hàng
                    </button>
                  )}
                </div>
                <h3 className="font-display font-bold text-lg text-white">
                  Chọn tài khoản đang sử dụng
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Chọn tài khoản Chủ cửa hàng hoặc nhân viên. Phân quyền chi tiết cho nhân viên sẽ được thiết lập sau.
                </p>

                {staffSwitchNotice && (
                  <p className="mt-3 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded text-xs text-amber-300">
                    {staffSwitchNotice}
                  </p>
                )}

                <div className="mt-4 divide-y divide-white/[0.06] bg-[#1a202c] border border-white/[0.08] rounded max-h-72 overflow-y-auto">
                  {store.staff.map((member) => {
                    const isCurrent = member.id === activeStaff?.id;
                    const isOwner = inferStaffRoleKey(member.role, member.roleKey) === 'owner';
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handlePickStaff(member)}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                          isCurrent ? 'bg-[#2563eb]/15' : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded overflow-hidden border flex items-center justify-center shrink-0 ${
                              isOwner
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                                : 'bg-[#0c0e12] border-white/[0.1] text-blue-300'
                            }`}
                          >
                            {member.avatar ? (
                              <img
                                src={member.avatar}
                                alt={member.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-mono text-[10px] font-bold">
                                {getStaffInitials(member.name)}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-semibold text-white truncate">{member.name}</p>
                              {isOwner && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-amber-300 bg-amber-500/15 border border-amber-500/30 rounded-[2px] shrink-0">
                                  <Crown className="w-2.5 h-2.5" />
                                  Chủ cửa hàng
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">
                              {member.role} · {member.branch}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {member.pin && (
                            <KeyRound className="w-3.5 h-3.5 text-amber-400" aria-label="Yêu cầu PIN" />
                          )}
                          {isCurrent && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Đang dùng
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-end mt-4">
                  <button
                    type="button"
                    onClick={() => setStaffSwitchOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                  >
                    Đóng
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleVerifyPin} className="space-y-4">
                <div className="flex items-center gap-2 text-amber-400">
                  <KeyRound className="w-4 h-4" />
                  <span className="font-mono text-[11px] uppercase tracking-wider">Xác thực mã PIN nhân sự</span>
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-white">
                    Nhập mã PIN của {pinTargetStaff.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">{pinTargetStaff.role}</p>
                </div>

                <div>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    required
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/[^\d]/g, '').slice(0, 8));
                      setPinError(null);
                    }}
                    placeholder="Nhập 4-8 chữ số PIN"
                    className="w-full h-10 px-3 text-sm font-mono tracking-widest text-white bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                  {pinError && <p className="text-xs text-red-400 mt-1.5">{pinError}</p>}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPinTargetStaff(null);
                      setPinInput('');
                      setPinError(null);
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] rounded hover:bg-blue-500"
                  >
                    Mở khóa &amp; Đổi ca
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Reset Store Data Confirmation Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[#13171f] border border-white/[0.08] rounded max-w-md w-full p-6">
            <div className="flex items-center gap-2 text-red-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="font-mono text-[11px] uppercase tracking-wider font-bold">
                Thao tác không thể hoàn tác
              </span>
            </div>
            <h3 className="font-display font-bold text-lg text-white mt-1.5">
              Reset dữ liệu cửa hàng
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Chọn phạm vi dữ liệu bạn muốn đặt lại cho <span className="text-slate-200 font-medium">{store.name}</span>.
            </p>

            <form onSubmit={handleConfirmResetStore} className="mt-4 space-y-3">
              <label
                className={`block p-3 rounded border cursor-pointer transition-colors ${
                  resetMode === 'transactions'
                    ? 'bg-[#2563eb]/15 border-[#2563eb]'
                    : 'bg-[#1a202c] border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="resetMode"
                    checked={resetMode === 'transactions'}
                    onChange={() => setResetMode('transactions')}
                    className="mt-0.5 accent-[#2563eb]"
                  />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Reset giao dịch &amp; số dư về 0đ (Khuyên dùng)
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      Xóa toàn bộ hóa đơn, phiếu sửa chữa, hợp đồng cầm đồ/trả góp, sổ quỹ; đưa các quỹ tiền và công nợ về 0đ. Giữ lại kho hàng, danh bạ khách hàng và nhân sự.
                    </p>
                  </div>
                </div>
              </label>

              <label
                className={`block p-3 rounded border cursor-pointer transition-colors ${
                  resetMode === 'all'
                    ? 'bg-red-500/15 border-red-500/60'
                    : 'bg-[#1a202c] border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="resetMode"
                    checked={resetMode === 'all'}
                    onChange={() => setResetMode('all')}
                    className="mt-0.5 accent-red-500"
                  />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Reset toàn bộ dữ liệu cửa hàng
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      Xóa sạch giao dịch, quỹ tiền, toàn bộ kho hàng IMEI và danh bạ khách hàng về trạng thái trống (chỉ giữ lại tên cửa hàng, chi nhánh và tài khoản nhân sự).
                    </p>
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2 pt-1 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={resetConfirmed}
                  onChange={(e) => setResetConfirmed(e.target.checked)}
                  className="mt-0.5 accent-red-500"
                />
                <span>Tôi xác nhận muốn xóa dữ liệu đã chọn và đưa số liệu về 0đ.</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#1a202c] border border-white/[0.08] rounded hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={!resetConfirmed || resettingStore}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-500 disabled:opacity-45"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {resettingStore ? 'Đang reset...' : 'Xác nhận Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
