import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs sm:text-sm flex items-center justify-center gap-2"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-amber-700" />
      <span>
        Đang ngoại tuyến — bạn vẫn có thể ôn tập và làm bài thi thử; tiến độ được lưu trên thiết bị và sẽ tự đồng bộ khi có mạng.
      </span>
    </div>
  );
}
