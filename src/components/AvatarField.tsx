import { useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { compressAvatarFile, getStaffInitials } from '../lib/avatar';

interface AvatarFieldProps {
  name: string;
  value: string;
  isOwner?: boolean;
  onChange: (nextAvatar: string) => void;
}

export function AvatarField({ name, value, isOwner = false, onChange }: AvatarFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setProcessing(true);
    try {
      const compressed = await compressAvatarFile(file);
      onChange(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý ảnh đã chọn.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="p-3 bg-[#0c0e12] border border-white/[0.08] rounded space-y-2">
      <div className="flex items-center gap-3.5">
        <div
          className={`w-14 h-14 rounded overflow-hidden border flex items-center justify-center shrink-0 ${
            isOwner
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-[#1a202c] border-white/[0.12] text-blue-300'
          }`}
        >
          {value ? (
            <img
              src={value}
              alt={name || 'Ảnh đại diện'}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="font-mono font-bold text-sm tracking-wide">
              {getStaffInitials(name || (isOwner ? 'CH' : 'NV'))}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-xs font-medium text-slate-200">
            Ảnh đại diện {isOwner ? 'Chủ cửa hàng' : 'nhân viên'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => inputRef.current?.click()}
              className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-[#2563eb] hover:bg-blue-500 disabled:opacity-60 rounded-[2px] whitespace-nowrap"
            >
              {processing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                <>
                  <Camera className="w-3.5 h-3.5" />
                  {value ? 'Đổi ảnh' : 'Thêm ảnh'}
                </>
              )}
            </button>
            {value && (
              <button
                type="button"
                disabled={processing}
                onClick={() => {
                  setError(null);
                  onChange('');
                }}
                className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 rounded-[2px] whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa ảnh
              </button>
            )}
          </div>
          <p className="text-[10px] font-mono text-slate-400">
            JPG, PNG, WEBP · tự động thu gọn 160×160
          </p>
        </div>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
