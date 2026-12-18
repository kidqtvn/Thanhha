import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { StaffMember } from '../types';

interface LoginScreenProps {
  storeName: string;
  staff: StaffMember[];
  authError: string | null;
  onClearAuthError: () => void;
  onGoogleSignIn: () => Promise<void>;
  onStaffSignIn: (member: StaffMember) => void;
}

type LoginTab = 'account' | 'staff';

const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

export function LoginScreen({
  storeName,
  staff,
  authError,
  onClearAuthError,
  onGoogleSignIn,
  onStaffSignIn,
}: LoginScreenProps) {
  const [tab, setTab] = useState<LoginTab>('account');
  const [googleLoading, setGoogleLoading] = useState(false);

  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockUntilMs, setLockUntilMs] = useState<number>(0);
  const [remainingLockSec, setRemainingLockSec] = useState(0);

  useEffect(() => {
    if (lockUntilMs <= Date.now()) {
      setRemainingLockSec(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((lockUntilMs - Date.now()) / 1000));
      setRemainingLockSec(diff);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [lockUntilMs]);

  const handleGoogleClick = async () => {
    onClearAuthError();
    setStaffError(null);
    setGoogleLoading(true);
    try {
      await onGoogleSignIn();
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (remainingLockSec > 0) return;

    onClearAuthError();
    setStaffError(null);

    const rawId = identifier.trim();
    const cleanIdLower = rawId.toLowerCase();
    const cleanPhoneDigits = rawId.replace(/[^\d]/g, '');
    const cleanPin = pin.replace(/[^\d]/g, '').slice(0, 8);

    if (!rawId || cleanPin.length < 4) {
      setStaffError('Vui lòng nhập đầy đủ số điện thoại (hoặc email) và mã PIN tối thiểu 4 chữ số.');
      return;
    }

    const matched = staff.find((member) => {
      const memberPhoneDigits = member.phone.replace(/[^\d]/g, '');
      const phoneMatches =
        cleanPhoneDigits.length >= 6 &&
        memberPhoneDigits.length >= 6 &&
        memberPhoneDigits === cleanPhoneDigits;
      const emailMatches =
        Boolean(member.email) && member.email!.trim().toLowerCase() === cleanIdLower;

      if (!phoneMatches && !emailMatches) return false;
      const memberPin = (member.pin || '').trim();
      return memberPin.length >= 4 && memberPin === cleanPin;
    });

    if (!matched) {
      const nextAttempts = failedAttempts + 1;
      if (nextAttempts >= MAX_PIN_ATTEMPTS) {
        setFailedAttempts(0);
        setLockUntilMs(Date.now() + LOCKOUT_SECONDS * 1000);
        setStaffError(
          `Bạn đã nhập sai quá ${MAX_PIN_ATTEMPTS} lần. Vui lòng chờ ${LOCKOUT_SECONDS} giây trước khi thử lại.`,
        );
      } else {
        setFailedAttempts(nextAttempts);
        setStaffError(
          'Thông tin nhân viên hoặc mã PIN không đúng, hoặc tài khoản nhân viên chưa được cài mã PIN.',
        );
      }
      return;
    }

    setFailedAttempts(0);
    setLockUntilMs(0);
    setPin('');
    onStaffSignIn(matched);
  };

  const activeError = tab === 'account' ? authError : staffError;

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#0c0e12] text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(circle at 80% 15%, rgba(37,99,235,0.10), transparent 42%), radial-gradient(circle at 15% 85%, rgba(37,99,235,0.06), transparent 40%)',
      }}
    >
      <div className="w-full max-w-[440px] space-y-5">
        {/* Brand Header */}
        <div className="flex items-center gap-3.5 px-1">
          <div className="w-10 h-10 rounded bg-[#2563eb] shadow-[0_0_16px_rgba(37,99,235,0.35)] flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
            >
              <rect x="6" y="3" width="12" height="18" rx="2" />
              <path d="M10 17h4" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-widest text-blue-400">
              Hệ thống quản lý bán hàng
            </p>
            <h1 className="font-display font-extrabold text-xl text-white truncate tracking-tight">
              {storeName}
            </h1>
          </div>
        </div>

        {/* Main Auth Card */}
        <div className="bg-[#13171f] border border-white/[0.08] rounded p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-white">Đăng nhập cửa hàng</h2>
              <p className="text-xs text-slate-400 mt-1">
                Chỉ tài khoản được cấp quyền hoặc nhân viên cửa hàng mới có thể truy cập.
              </p>
            </div>
            <div className="w-8 h-8 rounded bg-[#1a202c] border border-white/[0.08] flex items-center justify-center text-blue-400 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
          </div>

          {/* Login Method Switcher */}
          <div
            role="tablist"
            aria-label="Phương thức đăng nhập"
            className="grid grid-cols-2 gap-1 p-1 bg-[#0c0e12] border border-white/[0.08] rounded"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'account'}
              onClick={() => {
                setTab('account');
                setStaffError(null);
              }}
              className={`h-9 px-3 text-xs font-semibold rounded-[2px] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'account'
                  ? 'bg-[#2563eb] text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Tài khoản Google
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'staff'}
              onClick={() => {
                setTab('staff');
                onClearAuthError();
              }}
              className={`h-9 px-3 text-xs font-semibold rounded-[2px] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'staff'
                  ? 'bg-[#2563eb] text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              Nhân viên cửa hàng
            </button>
          </div>

          {activeError && (
            <div
              role="alert"
              className="p-3 bg-red-500/10 border border-red-500/30 rounded text-xs text-red-300 flex items-start gap-2.5 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{activeError}</span>
            </div>
          )}

          {tab === 'account' ? (
            <div className="space-y-4">
              <div className="p-3.5 bg-[#1a202c] border border-white/[0.08] rounded space-y-1.5">
                <p className="text-xs font-semibold text-white">
                  Đăng nhập Chủ cửa hàng / Tài khoản Cloud
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Sử dụng tài khoản Google đã đăng ký để mở khóa toàn bộ dữ liệu kho hàng, hóa đơn, sổ quỹ và đồng bộ Cloud Firestore.
                </p>
              </div>

              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={googleLoading}
                className="w-full h-11 px-4 inline-flex items-center justify-center gap-2.5 text-sm font-semibold text-white bg-[#2563eb] hover:bg-blue-500 disabled:opacity-60 rounded transition-colors"
              >
                {googleLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang xác thực Google...
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path
                        fill="#ffffff"
                        d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.45Z"
                      />
                      <path
                        fill="#ffffff"
                        fillOpacity="0.9"
                        d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.91.61-2.08.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H2.85v2.64A10.22 10.22 0 0 0 12 22Z"
                      />
                      <path
                        fill="#ffffff"
                        fillOpacity="0.8"
                        d="M6.26 13.73a6.12 6.12 0 0 1 0-3.91V7.18H2.85a10.23 10.23 0 0 0 0 9.19l3.41-2.64Z"
                      />
                      <path
                        fill="#ffffff"
                        d="M12 5.85c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.8 14.76 1.8 12 1.8A10.22 10.22 0 0 0 2.85 7.18l3.41 2.64C7.07 7.65 9.33 5.85 12 5.85Z"
                      />
                    </svg>
                    Đăng nhập với Google
                  </>
                )}
              </button>
            </div>
          ) : (
            <form onSubmit={handleStaffSubmit} className="space-y-3.5" noValidate>
              <div>
                <label
                  htmlFor="staff-login-identifier"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Số điện thoại hoặc Email nhân viên
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="staff-login-identifier"
                    type="text"
                    autoComplete="username"
                    required
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setStaffError(null);
                    }}
                    placeholder="VD: 0908668899 hoặc email nhân viên"
                    className="w-full h-10 pl-9 pr-3 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="staff-login-pin"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Mã PIN bảo mật (4–8 chữ số)
                </label>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="staff-login-pin"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="current-password"
                    required
                    maxLength={8}
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 8));
                      setStaffError(null);
                    }}
                    placeholder="Nhập mã PIN nhân viên"
                    className="w-full h-10 pl-9 pr-10 text-sm font-mono tracking-widest text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 bg-[#1a202c] border border-white/[0.08] rounded focus:outline-none focus:border-[#2563eb]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={remainingLockSec > 0}
                className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#2563eb] hover:bg-blue-500 disabled:opacity-50 rounded transition-colors mt-1"
              >
                <UserCheck className="w-4 h-4" />
                {remainingLockSec > 0
                  ? `Tạm khóa (${remainingLockSec}s)`
                  : 'Đăng nhập nhân viên'}
              </button>

              <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                Chưa có mã PIN? Nhờ Chủ cửa hàng đăng nhập bằng tài khoản Google và thiết lập mã PIN trong mục{' '}
                <span className="text-slate-200 font-medium">Nhân sự &amp; Nhân viên</span>.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
