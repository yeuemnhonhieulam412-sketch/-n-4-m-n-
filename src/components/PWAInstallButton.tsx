import { useState } from 'react';
import { Download, Share, PlusSquare, X, Check } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { canInstall, hasNativePrompt, isInstalled, isIOS, promptInstall } =
    usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="inline-flex items-center gap-2 text-xs font-medium text-teal-700">
        <Check className="w-4 h-4" />
        Đã cài đặt trên thiết bị
      </div>
    );
  }

  if (!canInstall && compact) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSModal(true);
    } else {
      setShowIOSModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors'
            : 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors'
        }
        aria-label="Cài đặt ứng dụng APPON"
      >
        <Download className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        <span>{compact ? 'Cài app' : 'Cài đặt ứng dụng (PWA)'}</span>
      </button>

      {showIOSModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={() => setShowIOSModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <h2 id="pwa-guide-title" className="text-base font-semibold text-slate-900">
                Cài đặt APPON lên màn hình chính
              </h2>
              <button
                type="button"
                onClick={() => setShowIOSModal(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Đóng hướng dẫn cài đặt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <span>
                    Nhấn nút <strong>Chia sẻ</strong> ở thanh công cụ Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <span>
                    Chọn <strong>Thêm vào màn hình chính</strong> rồi nhấn <strong>Thêm</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <p className="text-sm text-slate-600 leading-relaxed">
                Mở menu trình duyệt (biểu tượng 3 chấm trên Chrome / Edge) và chọn{' '}
                <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong> để học ngoại tuyến nhanh hơn.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}
