import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Course, Question, StudyStoreSnapshot, UserProfile } from '../types/study';
import { PWAInstallButton } from './PWAInstallButton';
import {
  downloadTextFile,
  exportStudyJson,
  exportWrongQuestionsCsv,
  parseAndValidateStudyImport,
  type StudyImportValidation,
} from '../utils/storageLogic';

interface AccountViewProps {
  snapshot: StudyStoreSnapshot;
  courses: Course[];
  questions: Question[];
  user: { uid: string; email?: string | null; displayName?: string | null; photoURL?: string | null } | null;
  profile: UserProfile | null;
  isFirestoreAdmin: boolean;
  isOnline: boolean;
  syncState: string;
  syncError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onManualSync: () => Promise<void>;
  onSetDailyGoal: (goal: number) => void;
  onImportSnapshot: (next: StudyStoreSnapshot) => void;
  onResetProgress: () => void;
  onOpenAdmin: () => void;
}

export function AccountView({
  snapshot,
  courses,
  questions,
  user,
  profile,
  isFirestoreAdmin,
  isOnline,
  syncState,
  syncError,
  onSignIn,
  onSignOut,
  onManualSync,
  onSetDailyGoal,
  onImportSnapshot,
  onResetProgress,
  onOpenAdmin,
}: AccountViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [goalDraft, setGoalDraft] = useState(snapshot.dailyGoal);
  const [goalSaved, setGoalSaved] = useState(false);
  const [importPreview, setImportPreview] = useState<StudyImportValidation | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 4000);
  };

  const handleSaveGoal = () => {
    const safe = Math.max(5, Math.min(500, Math.round(Number(goalDraft) || 20)));
    setGoalDraft(safe);
    onSetDailyGoal(safe);
    setGoalSaved(true);
    window.setTimeout(() => setGoalSaved(false), 2000);
  };

  const handleExportJson = () => {
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `appon-study-backup-${dateTag}.json`,
      exportStudyJson(snapshot),
      'application/json;charset=utf-8',
    );
    showNotice('Đã xuất bản sao lưu JSON thành công.');
  };

  const handleExportWrongCsv = () => {
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `appon-cau-sai-${dateTag}.csv`,
      exportWrongQuestionsCsv(questions, snapshot.wrongQuestions, courses),
      'text/csv;charset=utf-8',
    );
    showNotice('Đã xuất danh sách câu sai ra tệp CSV.');
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportFileName(file.name);
    const text = await file.text();
    const validation = parseAndValidateStudyImport(text);
    setImportPreview(validation);
  };

  const handleConfirmImport = () => {
    if (!importPreview?.valid || !importPreview.snapshot) return;
    onImportSnapshot(importPreview.snapshot);
    setImportPreview(null);
    showNotice('Đã nhập dữ liệu từ bản sao lưu JSON.');
  };

  const handleConfirmReset = () => {
    if (resetConfirmText.trim() !== 'XOA TIEN DO') return;
    onResetProgress();
    setResetConfirmText('');
    setResetModalOpen(false);
    showNotice('Đã đặt lại tiến độ học cá nhân.');
  };

  const syncLabel =
    syncState === 'syncing'
      ? 'Đang đồng bộ...'
      : syncState === 'synced'
        ? 'Đã đồng bộ đám mây'
        : syncState === 'error'
          ? 'Lỗi đồng bộ'
          : !isOnline
            ? 'Ngoại tuyến (lưu cục bộ)'
            : user
              ? 'Sẵn sàng đồng bộ'
              : 'Chế độ khách (chỉ lưu trên thiết bị này)';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tài khoản & Dữ liệu</h1>
        <p className="mt-1 text-sm text-slate-600">
          Quản lý đăng nhập Google, đồng bộ đám mây, cài đặt ứng dụng và sao lưu tiến độ ôn thi.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Account & Sync */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Cloud className="h-4 w-4 text-teal-700" />
            Đồng bộ tài khoản Google
          </div>

          {user ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? 'Avatar'}
                    className="h-11 w-11 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
                    {(user.displayName ?? user.email ?? 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-slate-900">
                    {user.displayName ?? 'Học viên APPON'}
                  </div>
                  <div className="truncate text-xs text-slate-500">{user.email}</div>
                  {profile && (
                    <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {isFirestoreAdmin ? 'Quyền Admin đã xác minh' : 'Tài khoản học viên'}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
                <div className="font-semibold text-slate-800">{syncLabel}</div>
                {snapshot.lastSyncedAt && (
                  <div className="mt-0.5 tabular-nums">
                    Lần đồng bộ gần nhất:{' '}
                    {new Date(snapshot.lastSyncedAt).toLocaleString('vi-VN')}
                  </div>
                )}
                {snapshot.pendingSyncIds.length > 0 && (
                  <div className="mt-0.5 text-amber-700 tabular-nums">
                    Còn {snapshot.pendingSyncIds.length} thay đổi chờ gửi lên đám mây.
                  </div>
                )}
                {syncError && <div className="mt-1 text-rose-700">{syncError}</div>}
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void onManualSync()}
                  disabled={!isOnline || syncState === 'syncing'}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                  Đồng bộ ngay
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setAuthBusy(true);
                    try {
                      await onSignOut();
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                  disabled={authBusy}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" />
                  Đăng xuất
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <p className="text-sm leading-relaxed text-slate-600">
                Bạn đang dùng <strong>chế độ khách</strong>. Toàn bộ tiến độ hiện được lưu cục bộ trên trình duyệt này. Đăng nhập Google để sao lưu và đồng bộ giữa nhiều thiết bị.
              </p>
              <button
                type="button"
                onClick={async () => {
                  setAuthBusy(true);
                  try {
                    await onSignIn();
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                disabled={authBusy || !isOnline}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                Đăng nhập bằng Google
              </button>
            </div>
          )}

          <div className="mt-5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900"
            >
              <ShieldCheck className="h-4 w-4 text-teal-700" />
              Mở trang Quản trị & Đối soát dữ liệu
            </button>
          </div>
        </section>

        {/* Goal & PWA */}
        <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Target className="h-4 w-4 text-indigo-700" />
              Mục tiêu ôn luyện mỗi ngày
            </div>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div className="flex-1">
                <label className="text-xs font-medium text-slate-600">Số câu mục tiêu / ngày</label>
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveGoal}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                {goalSaved ? 'Đã lưu' : 'Lưu mục tiêu'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">Cài đặt ứng dụng (PWA)</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Cài APPON ra màn hình chính điện thoại hoặc máy tính để mở nhanh và ôn tập mượt mà ngay cả khi mất mạng.
            </p>
            <div className="mt-4">
              <PWAInstallButton />
            </div>
          </div>
        </section>
      </div>

      {/* Backup & Export/Import */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900">Xuất, nhập & Sao lưu tiến độ</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-600 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <div>Câu đã làm</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {Object.keys(snapshot.progress).length}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div>Câu sai đang lưu</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {Object.keys(snapshot.wrongQuestions).length}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div>Lịch sử đề thi</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {snapshot.examHistory.length}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div>Ghi chú cá nhân</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {Object.keys(snapshot.notes).length}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Xuất sao lưu JSON
          </button>
          <button
            type="button"
            onClick={handleExportWrongCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Xuất câu sai (CSV)
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            Nhập sao lưu JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </div>
      </section>

      {/* Safe Learner Reset */}
      <section className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-rose-900">Đặt lại tiến độ học cá nhân</h2>
            <p className="mt-1 text-xs text-rose-800/90">
              Xóa toàn bộ câu đã làm, danh sách câu sai, ghi chú và lịch sử thi thử trên tài khoản hiện tại. Không ảnh hưởng ngân hàng câu hỏi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" />
            Đặt lại tiến độ
          </button>
        </div>
      </section>

      {/* Import Preview Modal */}
      {importPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Xem trước bản nhập: {importFileName}
            </h3>

            {importPreview.valid ? (
              <div className="mt-4 space-y-3">
                <p className="text-sm text-slate-600">
                  Tệp JSON hợp lệ. Nếu tiếp tục, tiến độ hiện tại sẽ được thay thế bằng dữ liệu sau:
                </p>
                <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Tiến độ</div>
                    <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {importPreview.summary.progressCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Câu sai</div>
                    <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {importPreview.summary.wrongCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Lịch sử thi</div>
                    <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {importPreview.summary.examCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Ghi chú</div>
                    <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {importPreview.summary.noteCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Flashcards</div>
                    <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {importPreview.summary.flashcardCount}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4" />
                  Không thể nhập tệp này
                </div>
                <ul className="mt-2 list-disc pl-5 text-xs">
                  {importPreview.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
              {importPreview.valid && (
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Xác nhận nhập dữ liệu
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirm Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Xác nhận đặt lại tiến độ</h3>
            <p className="mt-2 text-sm text-slate-600">
              Hành động này sẽ xóa tiến độ, câu sai và lịch sử thi thử đã lưu. Hãy xuất bản sao lưu JSON trước nếu cần. Nhập{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-rose-700">
                XOA TIEN DO
              </code>{' '}
              để xác nhận.
            </p>
            <input
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="Nhập XOA TIEN DO"
              className="mt-4 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
            />
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setResetModalOpen(false);
                  setResetConfirmText('');
                }}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={resetConfirmText.trim() !== 'XOA TIEN DO'}
                onClick={handleConfirmReset}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
              >
                Xóa tiến độ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
