import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  Edit3,
  Eye,
  FileJson,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminAuditLog,
  AppSettings,
  Course,
  ImportDraft,
  Lesson,
  Question,
  QuestionOption,
  QuestionType,
  StudyStoreSnapshot,
  VerificationStatus,
} from '../types/study';
import type { UserProfile } from '../types/study';
import {
  ADMIN_EMAIL,
  APP_PROJECT_ID,
  isConfiguredAdminPlaceholder,
} from '../config/adminConfig';
import { AUDIT_REPORT, COURSE_COLOR_MAP } from '../data';
import {
  DEFAULT_APP_SETTINGS,
  downloadTextFile,
  exportQuestionsCsv,
  exportStudyJson,
  parseAndValidateStudyImport,
  parseBulkQuestionsInput,
  type BulkImportParseResult,
  type StudyImportValidation,
} from '../utils/storageLogic';
import { formatDateTimeVi } from '../utils/quizLogic';

type AdminTab =
  | 'overview'
  | 'content'
  | 'verification'
  | 'import'
  | 'audit'
  | 'users'
  | 'settings'
  | 'logs'
  | 'backup';

type ContentSubTab = 'questions' | 'lessons' | 'courses';

export interface AdminViewProps {
  snapshot: StudyStoreSnapshot;
  courses: Course[];
  lessons: Lesson[];
  questions: Question[];
  isSignedIn: boolean;
  userEmail?: string;
  isFirestoreAdmin: boolean;
  cloudUsers: UserProfile[];
  onUpsertQuestion: (question: Question, isNew: boolean, reason?: string) => Promise<void>;
  onUpsertCourse: (course: Course, isNew: boolean) => Promise<void>;
  onUpsertLesson: (lesson: Lesson, isNew: boolean) => Promise<void>;
  onUpdateSettings: (settings: AppSettings) => Promise<void>;
  onCreateImportDraft: (draft: ImportDraft) => Promise<void>;
  onApproveImportDraft: (draftId: string) => Promise<void>;
  onRejectImportDraft: (draftId: string) => void;
  onRestoreFromAuditLog: (log: AdminAuditLog) => Promise<boolean>;
  onRefreshAdminData: () => Promise<void>;
  onImportSnapshot: (incoming: StudyStoreSnapshot) => void;
  onAdminResetCustomContent: () => void;
}

const STATUS_META: Record<
  VerificationStatus,
  { label: string; badge: string; desc: string }
> = {
  VERIFIED: {
    label: 'Đã xác minh',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    desc: 'Có nguồn chính thức đối chiếu',
  },
  PROBABLE: {
    label: 'Hợp lý (tham khảo)',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    desc: 'Trích từ tài liệu ôn thi gốc',
  },
  REVIEW: {
    label: 'Cần rà soát',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    desc: 'Giải thích hoặc cách diễn đạt chưa chặt',
  },
  INCORRECT: {
    label: 'Đáp án nguồn sai',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    desc: 'Đã phát hiện lỗi đáp án ở PDF gốc',
  },
};

const TABS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Tổng quan', icon: Database },
  { id: 'content', label: 'Nội dung', icon: Edit3 },
  { id: 'verification', label: 'Kiểm chứng', icon: ShieldCheck },
  { id: 'import', label: 'Nhập hàng loạt', icon: Upload },
  { id: 'audit', label: 'Đối soát dữ liệu', icon: ClipboardList },
  { id: 'users', label: 'Người dùng', icon: Users },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
  { id: 'logs', label: 'Nhật ký', icon: History },
  { id: 'backup', label: 'Sao lưu & Reset', icon: Archive },
];

export const AdminView: React.FC<AdminViewProps> = ({
  snapshot,
  courses,
  lessons,
  questions,
  isSignedIn,
  userEmail,
  isFirestoreAdmin,
  cloudUsers,
  onUpsertQuestion,
  onUpsertCourse,
  onUpsertLesson,
  onUpdateSettings,
  onCreateImportDraft,
  onApproveImportDraft,
  onRejectImportDraft,
  onRestoreFromAuditLog,
  onRefreshAdminData,
  onImportSnapshot,
  onAdminResetCustomContent,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const isPlaceholder = isConfiguredAdminPlaceholder(ADMIN_EMAIL);

  const notify = (type: 'success' | 'error' | 'info', message: string) => {
    setFeedback({ type, message });
  };

  // --- Derived stats ---
  const stats = useMemo(() => {
    const byStatus: Record<VerificationStatus, number> = {
      VERIFIED: 0,
      PROBABLE: 0,
      REVIEW: 0,
      INCORRECT: 0,
    };
    let draftCount = 0;
    for (const q of questions) {
      byStatus[q.verificationStatus] = (byStatus[q.verificationStatus] ?? 0) + 1;
      if (!q.published) draftCount += 1;
    }
    return {
      totalQuestions: questions.length,
      totalLessons: lessons.length,
      totalCourses: courses.length,
      customQuestions: snapshot.customQuestions.length,
      overrides: Object.keys(snapshot.questionOverrides).length,
      draftQuestions: draftCount,
      pendingImports: snapshot.importDrafts.filter((d) => d.status === 'draft').length,
      auditLogCount: snapshot.auditLogs.length,
      byStatus,
    };
  }, [questions, lessons, courses, snapshot]);

  // --- Content Tab State ---
  const [contentSubTab, setContentSubTab] = useState<ContentSubTab>('questions');
  const [contentSearch, setContentSearch] = useState('');
  const [contentCourseFilter, setContentCourseFilter] = useState<string>('all');
  const [contentPublishFilter, setContentPublishFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [contentPage, setContentPage] = useState(1);
  const pageSize = 20;

  const [editingQuestion, setEditingQuestion] = useState<{ data: Question; isNew: boolean } | null>(null);
  const [questionEditReason, setQuestionEditReason] = useState('');
  const [previewQuestion, setPreviewQuestion] = useState<Question | null>(null);
  const [previewReveal, setPreviewReveal] = useState(false);

  const [editingLesson, setEditingLesson] = useState<{ data: Lesson; isNew: boolean } | null>(null);
  const [editingCourse, setEditingCourse] = useState<{ data: Course; isNew: boolean } | null>(null);

  const filteredQuestions = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    return questions.filter((item) => {
      if (contentCourseFilter !== 'all' && item.courseId !== contentCourseFilter) return false;
      if (contentPublishFilter === 'published' && !item.published) return false;
      if (contentPublishFilter === 'draft' && item.published) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.sourceNumber.toLowerCase().includes(q) ||
        item.stem.toLowerCase().includes(q) ||
        item.lessonTitle.toLowerCase().includes(q)
      );
    });
  }, [questions, contentSearch, contentCourseFilter, contentPublishFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize));
  const pagedQuestions = useMemo(() => {
    const safePage = Math.min(contentPage, totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredQuestions.slice(start, start + pageSize);
  }, [filteredQuestions, contentPage, totalPages]);

  const openNewQuestionModal = () => {
    const defaultCourse = courses[0]?.id ?? 'tec201';
    const defaultLesson = lessons.find((l) => l.courseId === defaultCourse) ?? lessons[0];
    setQuestionEditReason('Tạo câu hỏi mới từ trang Quản trị');
    setEditingQuestion({
      isNew: true,
      data: {
        id: `custom-${defaultCourse}-${Date.now()}`,
        courseId: defaultCourse,
        chapterId: defaultLesson?.chapterId ?? 'custom',
        lessonId: defaultLesson?.id ?? 'custom-lesson',
        lessonTitle: defaultLesson?.title ?? 'Bài bổ sung',
        sourceNumber: 'Mới',
        order: questions.length + 1,
        category: 'Bổ sung',
        type: 'single',
        stem: '',
        options: [
          { id: 'a', text: '' },
          { id: 'b', text: '' },
          { id: 'c', text: '' },
          { id: 'd', text: '' },
        ],
        correctOptionIds: ['a'],
        explanation: '',
        memoryNote: '',
        sourceFile: 'Admin Console',
        verificationStatus: 'REVIEW',
        verificationNote: 'Tạo thủ công — chờ xác minh',
        published: false,
      },
    });
  };

  const handleSaveQuestion = async () => {
    if (!editingQuestion) return;
    const item = editingQuestion.data;
    if (!item.stem.trim()) {
      notify('error', 'Nội dung câu hỏi không được để trống.');
      return;
    }
    if (item.type !== 'short') {
      const validOpts = item.options.filter((o) => o.text.trim().length > 0);
      if (validOpts.length < 2) {
        notify('error', 'Câu trắc nghiệm cần ít nhất 2 phương án trả lời.');
        return;
      }
      if (item.correctOptionIds.length === 0) {
        notify('error', 'Vui lòng chọn ít nhất 1 đáp án đúng.');
        return;
      }
    }
    setBusy(true);
    try {
      await onUpsertQuestion(
        {
          ...item,
          stem: item.stem.trim(),
          updatedAt: new Date().toISOString(),
        },
        editingQuestion.isNew,
        questionEditReason.trim() || undefined,
      );
      setEditingQuestion(null);
      setQuestionEditReason('');
      notify(
        'success',
        editingQuestion.isNew ? 'Đã tạo câu hỏi mới.' : `Đã cập nhật câu hỏi ${item.id}.`,
      );
    } catch (err) {
      notify('error', `Không thể lưu câu hỏi: ${err instanceof Error ? err.message : 'Lỗi không xác định'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublishQuestion = async (q: Question) => {
    setBusy(true);
    try {
      await onUpsertQuestion(
        { ...q, published: !q.published, updatedAt: new Date().toISOString() },
        false,
        !q.published ? 'Xuất bản câu hỏi' : 'Chuyển về bản nháp',
      );
      notify('success', !q.published ? `Đã xuất bản ${q.id}.` : `Đã chuyển ${q.id} về bản nháp.`);
    } catch (err) {
      notify('error', `Cập nhật trạng thái thất bại: ${err instanceof Error ? err.message : 'Lỗi'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLesson = async () => {
    if (!editingLesson) return;
    if (!editingLesson.data.title.trim()) {
      notify('error', 'Tên bài học không được để trống.');
      return;
    }
    setBusy(true);
    try {
      await onUpsertLesson(editingLesson.data, editingLesson.isNew);
      setEditingLesson(null);
      notify('success', editingLesson.isNew ? 'Đã thêm bài học mới.' : 'Đã cập nhật bài học.');
    } catch (err) {
      notify('error', `Không thể lưu bài học: ${err instanceof Error ? err.message : 'Lỗi'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCourse = async () => {
    if (!editingCourse) return;
    if (!editingCourse.data.code.trim() || !editingCourse.data.name.trim()) {
      notify('error', 'Mã môn và tên môn không được để trống.');
      return;
    }
    setBusy(true);
    try {
      await onUpsertCourse(editingCourse.data, editingCourse.isNew);
      setEditingCourse(null);
      notify('success', editingCourse.isNew ? 'Đã thêm môn học mới.' : 'Đã cập nhật môn học.');
    } catch (err) {
      notify('error', `Không thể lưu môn học: ${err instanceof Error ? err.message : 'Lỗi'}`);
    } finally {
      setBusy(false);
    }
  };

  // --- Verification Queue State ---
  const [verifyFilter, setVerifyFilter] = useState<'PRIORITY' | VerificationStatus | 'ALL'>('PRIORITY');
  const [verifyCourseFilter, setVerifyCourseFilter] = useState<string>('all');
  const [verifyDraftEdits, setVerifyDraftEdits] = useState<
    Record<
      string,
      {
        status: VerificationStatus;
        correctOptionIds: string;
        note: string;
        explanation: string;
        memoryNote: string;
      }
    >
  >({});

  const verificationQueue = useMemo(() => {
    return questions.filter((q) => {
      if (verifyCourseFilter !== 'all' && q.courseId !== verifyCourseFilter) return false;
      if (verifyFilter === 'PRIORITY') {
        return q.verificationStatus === 'INCORRECT' || q.verificationStatus === 'REVIEW';
      }
      if (verifyFilter === 'ALL') return true;
      return q.verificationStatus === verifyFilter;
    });
  }, [questions, verifyFilter, verifyCourseFilter]);

  const saveVerificationRow = async (q: Question) => {
    const edit = verifyDraftEdits[q.id];
    if (!edit) return;
    const nextCorrect =
      q.type === 'short'
        ? q.correctOptionIds
        : edit.correctOptionIds
            .split(/[,|\s]+/)
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
    setBusy(true);
    try {
      await onUpsertQuestion(
        {
          ...q,
          verificationStatus: edit.status,
          correctOptionIds: nextCorrect.length > 0 ? nextCorrect : q.correctOptionIds,
          verificationNote: edit.note.trim(),
          explanation: edit.explanation.trim(),
          memoryNote: edit.memoryNote.trim(),
          updatedAt: new Date().toISOString(),
        },
        false,
        `Kiểm chứng: ${q.verificationStatus} -> ${edit.status}`,
      );
      setVerifyDraftEdits((prev) => {
        const next = { ...prev };
        delete next[q.id];
        return next;
      });
      notify('success', `Đã lưu kiểm chứng cho ${q.id}.`);
    } catch (err) {
      notify('error', `Không thể lưu kiểm chứng: ${err instanceof Error ? err.message : 'Lỗi'}`);
    } finally {
      setBusy(false);
    }
  };

  // --- Bulk Import State ---
  const [importFormat, setImportFormat] = useState<'json' | 'csv' | 'text'>('json');
  const [importCourseId, setImportCourseId] = useState<string>(courses[0]?.id ?? 'tec201');
  const [importLessonId, setImportLessonId] = useState<string>(lessons[0]?.id ?? '');
  const [importFileName, setImportFileName] = useState<string>('du_lieu_nhap_tay');
  const [importRaw, setImportRaw] = useState<string>('');
  const [parsedImport, setParsedImport] = useState<BulkImportParseResult | null>(null);

  const importLessonOptions = useMemo(
    () => lessons.filter((l) => l.courseId === importCourseId),
    [lessons, importCourseId],
  );

  const handleBulkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportFileName(file.name);
    setImportRaw(text);
    if (file.name.endsWith('.json')) setImportFormat('json');
    else if (file.name.endsWith('.csv')) setImportFormat('csv');
    else setImportFormat('text');
    setParsedImport(null);
  };

  const handleParseBulk = () => {
    const selectedLesson =
      lessons.find((l) => l.id === importLessonId && l.courseId === importCourseId) ??
      importLessonOptions[0];
    const result = parseBulkQuestionsInput(importRaw, importFormat, {
      courseId: importCourseId,
      lessonId: selectedLesson?.id ?? `${importCourseId}-custom`,
      lessonTitle: selectedLesson?.title ?? 'Bài bổ sung',
    });
    setParsedImport(result);
    if (result.errors.length > 0) {
      notify('error', result.errors[0]);
    } else {
      notify('info', `Đã phân tích ${result.items.length} câu hỏi. Kiểm tra bản xem trước trước khi tạo bản nháp.`);
    }
  };

  const existingIdsSet = useMemo(() => new Set(questions.map((q) => q.id)), [questions]);

  const handleCreateDraft = async () => {
    if (!parsedImport || parsedImport.items.length === 0) return;
    const newCount = parsedImport.items.filter((i) => !existingIdsSet.has(i.id)).length;
    const updateCount = parsedImport.items.length - newCount;
    const draft: ImportDraft = {
      id: `draft-${Date.now()}`,
      fileName: importFileName || `import.${importFormat}`,
      format: importFormat,
      itemCount: parsedImport.items.length,
      status: 'draft',
      summary: `${newCount} câu mới, ${updateCount} câu trùng ID sẽ ghi đè nếu duyệt.`,
      items: parsedImport.items,
      createdBy: userEmail || 'local-preview',
      createdAt: new Date().toISOString(),
    };
    setBusy(true);
    try {
      await onCreateImportDraft(draft);
      setParsedImport(null);
      setImportRaw('');
      notify('success', `Đã lưu bản nháp "${draft.fileName}" (${draft.itemCount} câu) chờ duyệt.`);
    } catch (err) {
      notify('error', `Không thể tạo bản nháp: ${err instanceof Error ? err.message : 'Lỗi'}`);
    } finally {
      setBusy(false);
    }
  };

  // --- Settings State ---
  const [settingsDraft, setSettingsDraft] = useState<AppSettings>(() => ({
    ...DEFAULT_APP_SETTINGS,
    ...snapshot.settings,
    courseExamConfigs: {
      ...DEFAULT_APP_SETTINGS.courseExamConfigs,
      ...snapshot.settings?.courseExamConfigs,
    },
  }));

  const handleSaveSettings = async () => {
    setBusy(true);
    try {
      await onUpdateSettings({
        ...settingsDraft,
        updatedAt: new Date().toISOString(),
        updatedBy: userEmail || 'local-preview',
      });
      notify('success', 'Đã lưu cài đặt hệ thống.');
    } catch (err) {
      notify('error', `Không thể lưu cài đặt: ${err instanceof Error ? err.message : 'Lỗi'}`);
    } finally {
      setBusy(false);
    }
  };

  // --- Logs State ---
  const [logActionFilter, setLogActionFilter] = useState<string>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    if (logActionFilter === 'all') return snapshot.auditLogs;
    return snapshot.auditLogs.filter((l) => l.targetType === logActionFilter);
  }, [snapshot.auditLogs, logActionFilter]);

  // --- Backup & Reset State ---
  const [restorePreview, setRestorePreview] = useState<StudyImportValidation | null>(null);
  const [resetConfirmText, setResetConfirmText] = useState('');

  const handleBackupFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const result = parseAndValidateStudyImport(text);
    setRestorePreview(result);
    if (!result.valid) {
      notify('error', result.errors[0] || 'Tệp JSON không hợp lệ.');
    }
    e.target.value = '';
  };

  const handleConfirmAdminReset = () => {
    if (resetConfirmText.trim() !== 'XOA DU LIEU') {
      notify('error', 'Vui lòng gõ chính xác "XOA DU LIEU" để xác nhận.');
      return;
    }
    onAdminResetCustomContent();
    setResetConfirmText('');
    notify('success', 'Đã đặt lại nội dung tùy chỉnh về dữ liệu gốc 946 câu.');
  };

  return (
    <div className="space-y-5">
      {/* Status Banner: Local preview vs Verified Firestore Admin */}
      <div
        className={`rounded-xl border px-4 py-3.5 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isFirestoreAdmin
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        <div className="flex items-start gap-3">
          {isFirestoreAdmin ? (
            <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
          ) : (
            <Lock className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
          )}
          <div className="space-y-0.5">
            <div className="font-semibold">
              {isFirestoreAdmin
                ? 'Quyền Admin Firestore đã xác minh (admins/{uid})'
                : 'Chế độ xem trước cục bộ (chỉ lưu trên trình duyệt)'}
            </div>
            <p className="text-xs leading-relaxed opacity-90">
              {isFirestoreAdmin
                ? `Đăng nhập bởi ${userEmail}. Mọi thay đổi nội dung và cài đặt được kiểm tra bằng Firestore Security Rules trên project ${APP_PROJECT_ID}.`
                : isSignedIn
                  ? `Tài khoản ${userEmail || 'hiện tại'} chưa có bản ghi admins/{uid} trên Firestore. Bạn vẫn có thể xem trước giao diện quản trị và chỉnh sửa thử cục bộ.`
                  : 'Bạn chưa đăng nhập Google. Các thao tác chỉnh sửa ở đây chỉ lưu tạm trong localStorage của trình duyệt này, không ghi lên Firestore.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setBusy(true);
            onRefreshAdminData()
              .then(() => notify('info', 'Đã làm mới dữ liệu quản trị.'))
              .catch(() => notify('error', 'Không thể làm mới dữ liệu từ Firestore.'))
              .finally(() => setBusy(false));
          }}
          disabled={busy}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-current/20 bg-white/80 px-3 py-1.5 text-xs font-medium hover:bg-white transition-colors shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {isPlaceholder && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
          <div>
            <span className="font-semibold">Chưa cấu hình ADMIN_EMAIL thật: </span>
            Giá trị hiện tại trong <code className="font-mono bg-rose-100 px-1 rounded">src/config/adminConfig.ts</code> đang là placeholder{' '}
            <code className="font-mono bg-rose-100 px-1 rounded">{ADMIN_EMAIL}</code>. Hãy thay bằng Gmail thật và tạo document{' '}
            <code className="font-mono bg-rose-100 px-1 rounded">admins/{'{uid}'}</code> trên Firestore trước khi triển khai chính thức.
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-sm flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/5"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex min-w-full sm:min-w-0 gap-1.5 rounded-xl bg-white border border-slate-200 p-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {tab.label}
                {tab.id === 'verification' && stats.byStatus.INCORRECT + stats.byStatus.REVIEW > 0 && (
                  <span
                    className={`ml-0.5 font-mono text-[11px] tabular-nums px-1.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {stats.byStatus.INCORRECT + stats.byStatus.REVIEW}
                  </span>
                )}
                {tab.id === 'import' && stats.pendingImports > 0 && (
                  <span
                    className={`ml-0.5 font-mono text-[11px] tabular-nums px-1.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {stats.pendingImports}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <StatCard label="Tổng mục câu hỏi" value={stats.totalQuestions} hint={`${stats.draftQuestions} bản nháp`} />
            <StatCard label="Bài học / Unit" value={stats.totalLessons} hint={`${stats.totalCourses} môn học`} />
            <StatCard
              label="Tùy chỉnh & Ghi đè"
              value={stats.customQuestions + stats.overrides}
              hint={`${stats.customQuestions} mới · ${stats.overrides} đã sửa`}
            />
            <StatCard
              label="Chờ xử lý"
              value={stats.byStatus.INCORRECT + stats.byStatus.REVIEW + stats.pendingImports}
              hint={`${stats.pendingImports} nháp nhập · ${stats.auditLogCount} nhật ký`}
              tone="warn"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Phân bổ mức độ kiểm chứng</h2>
                <p className="text-xs text-slate-500">
                  Mọi câu hỏi gốc được giữ nguyên số lượng; câu nghi vấn hoặc sai đáp án nguồn đều gắn cờ rõ ràng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('verification')}
                className="text-xs font-medium text-teal-700 hover:underline self-start sm:self-auto"
              >
                Mở hàng đợi kiểm chứng →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(['VERIFIED', 'PROBABLE', 'REVIEW', 'INCORRECT'] as VerificationStatus[]).map((st) => {
                const count = stats.byStatus[st] ?? 0;
                const pct = stats.totalQuestions > 0 ? Math.round((count / stats.totalQuestions) * 1000) / 10 : 0;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setVerifyFilter(st);
                      setActiveTab('verification');
                    }}
                    className="text-left rounded-lg border border-slate-200 p-3.5 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded border ${STATUS_META[st].badge}`}>
                        {STATUS_META[st].label}
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">{pct}%</span>
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">{count}</div>
                    <div className="text-xs text-slate-500 mt-1">{STATUS_META[st].desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courses.map((c) => {
              const count = questions.filter((q) => q.courseId === c.id).length;
              const wrongFlag = questions.filter(
                (q) => q.courseId === c.id && q.verificationStatus === 'INCORRECT',
              ).length;
              const reviewFlag = questions.filter(
                (q) => q.courseId === c.id && q.verificationStatus === 'REVIEW',
              ).length;
              return (
                <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {c.code} · {c.name}
                        </div>
                        <div className="text-xs text-slate-500">{c.subtitle}</div>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-800">
                      {count} câu
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-2 border-t border-slate-100">
                    <span>{lessons.filter((l) => l.courseId === c.id).length} bài học</span>
                    <span className="font-mono tabular-nums">Thi: {c.defaultExamCount} câu / {c.defaultExamMinutes}p</span>
                    {wrongFlag > 0 && <span className="text-rose-700 font-medium">{wrongFlag} nguồn sai</span>}
                    {reviewFlag > 0 && <span className="text-amber-700 font-medium">{reviewFlag} cần rà soát</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: CONTENT CRUD */}
      {activeTab === 'content' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex gap-1 bg-slate-100 p-1 rounded-lg self-start">
              {(
                [
                  ['questions', 'Câu hỏi'],
                  ['lessons', 'Bài học'],
                  ['courses', 'Môn học'],
                ] as [ContentSubTab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setContentSubTab(id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    contentSubTab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {contentSubTab === 'questions' && (
              <button
                type="button"
                onClick={openNewQuestionModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm câu hỏi
              </button>
            )}
            {contentSubTab === 'lessons' && (
              <button
                type="button"
                onClick={() =>
                  setEditingLesson({
                    isNew: true,
                    data: {
                      id: `lesson-${Date.now()}`,
                      courseId: courses[0]?.id ?? 'tec201',
                      chapterId: 'custom',
                      chapterName: 'Chương bổ sung',
                      order: lessons.length + 1,
                      title: '',
                      questionCount: 0,
                      published: true,
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm bài học
              </button>
            )}
            {contentSubTab === 'courses' && (
              <button
                type="button"
                onClick={() =>
                  setEditingCourse({
                    isNew: true,
                    data: {
                      id: `course-${Date.now()}`,
                      code: '',
                      name: '',
                      subtitle: '',
                      color: '#0D9488',
                      softBg: '#F0FDFA',
                      defaultExamCount: 40,
                      defaultExamMinutes: 45,
                      lessonCount: 0,
                      questionCount: 0,
                      sourceFile: 'Admin Console',
                      note: '',
                      published: false,
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm môn học
              </button>
            )}
          </div>

          {contentSubTab === 'questions' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <div className="relative md:col-span-6">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={contentSearch}
                    onChange={(e) => {
                      setContentSearch(e.target.value);
                      setContentPage(1);
                    }}
                    placeholder="Tìm theo ID, số câu nguồn, nội dung..."
                    className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                  />
                </div>
                <select
                  value={contentCourseFilter}
                  onChange={(e) => {
                    setContentCourseFilter(e.target.value);
                    setContentPage(1);
                  }}
                  className="md:col-span-3 rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="all">Tất cả môn học</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={contentPublishFilter}
                  onChange={(e) => {
                    setContentPublishFilter(e.target.value as 'all' | 'published' | 'draft');
                    setContentPage(1);
                  }}
                  className="md:col-span-3 rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="all">Mọi trạng thái</option>
                  <option value="published">Đã xuất bản</option>
                  <option value="draft">Bản nháp</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Mã / Nguồn</th>
                      <th className="py-2.5 px-3 font-medium">Môn / Bài</th>
                      <th className="py-2.5 px-3 font-medium">Nội dung câu hỏi</th>
                      <th className="py-2.5 px-3 font-medium">Kiểm chứng</th>
                      <th className="py-2.5 px-3 font-medium">Trạng thái</th>
                      <th className="py-2.5 px-3 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedQuestions.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <div className="font-mono text-slate-800 font-medium">{q.sourceNumber}</div>
                          <div className="font-mono text-[11px] text-slate-400">{q.id}</div>
                        </td>
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <span
                            className="font-semibold"
                            style={{ color: COURSE_COLOR_MAP[q.courseId]?.color ?? '#334155' }}
                          >
                            {q.courseId.toUpperCase()}
                          </span>
                          <div className="text-[11px] text-slate-500 max-w-[160px] truncate">{q.lessonTitle}</div>
                        </td>
                        <td className="py-2.5 px-3 align-top max-w-md">
                          <p className="text-slate-800 line-clamp-2">{q.stem}</p>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            {q.type === 'short'
                              ? 'Tự luận / trả lời ngắn'
                              : `ĐA: ${q.correctOptionIds.join(', ').toUpperCase()}`}
                            {q.sourceAnswerKey && (
                              <span className="ml-2 text-rose-600">(Nguồn: {q.sourceAnswerKey})</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${STATUS_META[q.verificationStatus].badge}`}>
                            {STATUS_META[q.verificationStatus].label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleTogglePublishQuestion(q)}
                            className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                              q.published
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {q.published ? 'Đã xuất bản' : 'Bản nháp'}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 align-top whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewQuestion(q);
                                setPreviewReveal(false);
                              }}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                              title="Xem trước như học sinh"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQuestionEditReason('');
                                setEditingQuestion({
                                  isNew: false,
                                  data: {
                                    ...q,
                                    options: q.options.map((o) => ({ ...o })),
                                    correctOptionIds: [...q.correctOptionIds],
                                  },
                                });
                              }}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                              title="Sửa câu hỏi"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {pagedQuestions.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          Không tìm thấy câu hỏi phù hợp bộ lọc.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  {filteredQuestions.length} câu hỏi · Trang {Math.min(contentPage, totalPages)}/{totalPages}
                </span>
                <div className="inline-flex gap-1.5">
                  <button
                    type="button"
                    disabled={contentPage <= 1}
                    onClick={() => setContentPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={contentPage >= totalPages}
                    onClick={() => setContentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                  >
                    Sau
                  </button>
                </div>
              </div>
            </div>
          )}

          {contentSubTab === 'lessons' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Môn</th>
                    <th className="py-2.5 px-3 font-medium">Chương</th>
                    <th className="py-2.5 px-3 font-medium">Tên bài học</th>
                    <th className="py-2.5 px-3 font-medium">Số câu</th>
                    <th className="py-2.5 px-3 font-medium">Trạng thái</th>
                    <th className="py-2.5 px-3 font-medium text-right">Sửa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lessons.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold" style={{ color: COURSE_COLOR_MAP[l.courseId]?.color }}>
                        {l.courseId.toUpperCase()}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{l.chapterName}</td>
                      <td className="py-2.5 px-3 text-slate-900 font-medium">{l.title}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        {questions.filter((q) => q.lessonId === l.id).length}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={l.published === false ? 'text-slate-500' : 'text-emerald-700 font-medium'}>
                          {l.published === false ? 'Nháp' : 'Xuất bản'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingLesson({ isNew: false, data: { ...l } })}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {contentSubTab === 'courses' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {courses.map((c) => (
                <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color }} />
                        <span className="font-semibold text-slate-900">{c.code} · {c.name}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{c.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingCourse({ isNew: false, data: { ...c } })}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                    <span className="font-mono tabular-nums">Thi: {c.defaultExamCount} câu / {c.defaultExamMinutes}p</span>
                    <span>Nguồn: {c.sourceFile}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: VERIFICATION QUEUE */}
      {activeTab === 'verification' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={verifyFilter}
                onChange={(e) => setVerifyFilter(e.target.value as 'PRIORITY' | VerificationStatus | 'ALL')}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white font-medium"
              >
                <option value="PRIORITY">Ưu tiên (INCORRECT + REVIEW)</option>
                <option value="INCORRECT">Chỉ INCORRECT (sai nguồn)</option>
                <option value="REVIEW">Chỉ REVIEW (cần rà soát)</option>
                <option value="VERIFIED">VERIFIED (đã xác minh)</option>
                <option value="PROBABLE">PROBABLE (tham khảo)</option>
                <option value="ALL">Tất cả ({questions.length})</option>
              </select>
              <select
                value={verifyCourseFilter}
                onChange={(e) => setVerifyCourseFilter(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="all">Tất cả môn</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.code}</option>
                ))}
              </select>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {verificationQueue.length} câu trong hàng đợi
            </span>
          </div>

          <div className="space-y-3">
            {verificationQueue.slice(0, 40).map((q) => {
              const draft = verifyDraftEdits[q.id] ?? {
                status: q.verificationStatus,
                correctOptionIds: q.correctOptionIds.join(','),
                note: q.verificationNote,
                explanation: q.explanation,
                memoryNote: q.memoryNote,
              };
              const isDirty = Boolean(verifyDraftEdits[q.id]);
              return (
                <div key={q.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-800">{q.courseId.toUpperCase()} · {q.sourceNumber}</span>
                        <span className="font-mono text-slate-400">({q.id})</span>
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${STATUS_META[q.verificationStatus].badge}`}>
                          {STATUS_META[q.verificationStatus].label}
                        </span>
                        {q.sourceAnswerKey && (
                          <span className="text-rose-700 font-mono text-[11px] font-semibold">
                            Đáp án nguồn: {q.sourceAnswerKey} → Hiện tại: {q.correctOptionIds.join(',').toUpperCase()}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-slate-900">{q.stem}</p>
                    </div>
                  </div>

                  {q.options.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                      {q.options.map((opt) => {
                        const isCorr = q.correctOptionIds.includes(opt.id);
                        return (
                          <div
                            key={opt.id}
                            className={`rounded-lg border px-2.5 py-1.5 ${
                              isCorr
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-medium'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <span className="font-mono font-semibold mr-1.5">{opt.id.toUpperCase()}.</span>
                            {opt.text}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Trạng thái kiểm chứng</label>
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setVerifyDraftEdits((prev) => ({
                            ...prev,
                            [q.id]: { ...draft, status: e.target.value as VerificationStatus },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                      >
                        {(['VERIFIED', 'PROBABLE', 'REVIEW', 'INCORRECT'] as VerificationStatus[]).map((st) => (
                          <option key={st} value={st}>{st} — {STATUS_META[st].label}</option>
                        ))}
                      </select>
                    </div>
                    {q.type !== 'short' && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Đáp án đúng (vd: d hoặc a,b)</label>
                        <input
                          type="text"
                          value={draft.correctOptionIds}
                          onChange={(e) =>
                            setVerifyDraftEdits((prev) => ({
                              ...prev,
                              [q.id]: { ...draft, correctOptionIds: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Ghi chú kiểm chứng</label>
                      <input
                        type="text"
                        value={draft.note}
                        onChange={(e) =>
                          setVerifyDraftEdits((prev) => ({
                            ...prev,
                            [q.id]: { ...draft, note: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Giải thích chi tiết</label>
                      <textarea
                        rows={2}
                        value={draft.explanation}
                        onChange={(e) =>
                          setVerifyDraftEdits((prev) => ({
                            ...prev,
                            [q.id]: { ...draft, explanation: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Mẹo ghi nhớ</label>
                      <textarea
                        rows={2}
                        value={draft.memoryNote}
                        onChange={(e) =>
                          setVerifyDraftEdits((prev) => ({
                            ...prev,
                            [q.id]: { ...draft, memoryNote: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!isDirty || busy}
                      onClick={() => saveVerificationRow(q)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 hover:bg-slate-800"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Lưu thay đổi
                    </button>
                  </div>
                </div>
              );
            })}
            {verificationQueue.length > 40 && (
              <p className="text-center text-xs text-slate-500">
                Đang hiển thị 40 / {verificationQueue.length} câu. Lọc theo môn hoặc trạng thái để thu hẹp.
              </p>
            )}
            {verificationQueue.length === 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Không có câu hỏi nào trong bộ lọc kiểm chứng hiện tại.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: BULK IMPORT */}
      {activeTab === 'import' && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Nhập hàng loạt → Bản nháp → Xem khác biệt → Duyệt</h2>
              <p className="text-xs text-slate-500">
                Dữ liệu mới luôn đi qua bản nháp (draft) và yêu cầu duyệt thủ công trước khi hợp nhất vào ngân hàng câu hỏi.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Định dạng</label>
                <select
                  value={importFormat}
                  onChange={(e) => {
                    setImportFormat(e.target.value as 'json' | 'csv' | 'text');
                    setParsedImport(null);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="json">JSON (mảng câu hỏi)</option>
                  <option value="csv">CSV (có dòng tiêu đề)</option>
                  <option value="text">Văn bản thô (A./B./C./D.)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Môn mặc định</label>
                <select
                  value={importCourseId}
                  onChange={(e) => {
                    setImportCourseId(e.target.value);
                    const first = lessons.find((l) => l.courseId === e.target.value);
                    setImportLessonId(first?.id ?? '');
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.code} · {c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Bài học mặc định</label>
                <select
                  value={importLessonId}
                  onChange={(e) => setImportLessonId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {importLessonOptions.map((l) => (
                    <option key={l.id} value={l.id}>{l.title}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Chọn tệp (.json / .csv / .txt)
                <input
                  type="file"
                  accept=".json,.csv,.txt"
                  onChange={handleBulkFileChange}
                  className="sr-only"
                />
              </label>
              <span className="text-xs text-slate-500 font-mono">{importFileName}</span>
            </div>

            <textarea
              rows={7}
              value={importRaw}
              onChange={(e) => {
                setImportRaw(e.target.value);
                setParsedImport(null);
              }}
              placeholder={
                importFormat === 'json'
                  ? '[{"stem":"Câu hỏi mẫu?","options":[{"id":"a","text":"Đáp án 1"},{"id":"b","text":"Đáp án 2"}],"correctOptionIds":["a"],"explanation":"Giải thích"}]'
                  : importFormat === 'csv'
                    ? 'stem,optionA,optionB,optionC,optionD,correctOptionIds,explanation'
                    : 'Câu 1: Nội dung câu hỏi?\nA. Lựa chọn 1\nB. Lựa chọn 2\nĐáp án: A\nGiải thích: ...'
              }
              className="w-full rounded-lg border border-slate-200 p-3 text-xs font-mono focus:border-slate-400 focus:outline-none"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleParseBulk}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <FileText className="w-3.5 h-3.5" />
                Phân tích & xem trước
              </button>
              {parsedImport && parsedImport.items.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreateDraft}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Lưu thành bản nháp ({parsedImport.items.length} câu)
                </button>
              )}
            </div>

            {parsedImport && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
                <div className="font-semibold text-slate-900">
                  Kết quả phân tích: {parsedImport.items.length} câu hợp lệ · {parsedImport.warnings.length} cảnh báo · {parsedImport.errors.length} lỗi
                </div>
                {parsedImport.warnings.map((w, i) => (
                  <div key={i} className="text-amber-700">• {w}</div>
                ))}
                {parsedImport.items.slice(0, 5).map((item) => {
                  const willOverwrite = existingIdsSet.has(item.id);
                  return (
                    <div key={item.id} className="rounded border border-slate-200 bg-white p-2.5">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-slate-500">{item.id}</span>
                        <span className={willOverwrite ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                          {willOverwrite ? 'Trùng ID (ghi đè khi duyệt)' : 'Câu mới'}
                        </span>
                      </div>
                      <p className="text-slate-900">{item.stem}</p>
                    </div>
                  );
                })}
                {parsedImport.items.length > 5 && (
                  <div className="text-slate-500">... và {parsedImport.items.length - 5} câu nữa.</div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Danh sách bản nháp nhập ({snapshot.importDrafts.length})</h3>
            {snapshot.importDrafts.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có bản nháp nhập nào.</p>
            ) : (
              <div className="space-y-2.5">
                {snapshot.importDrafts.map((d) => (
                  <div key={d.id} className="rounded-lg border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{d.fileName}</span>
                        <span className="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{d.format}</span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                            d.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : d.status === 'rejected'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {d.status === 'approved' ? 'Đã duyệt' : d.status === 'rejected' ? 'Đã từ chối' : 'Chờ duyệt'}
                        </span>
                      </div>
                      <p className="text-slate-600">{d.summary}</p>
                      <p className="text-slate-400 font-mono text-[11px]">{formatDateTimeVi(d.createdAt)} · {d.createdBy}</p>
                    </div>
                    {d.status === 'draft' && (
                      <div className="inline-flex gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await onApproveImportDraft(d.id);
                              notify('success', `Đã duyệt bản nháp "${d.fileName}" (${d.itemCount} câu).`);
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          Duyệt & áp dụng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onRejectImportDraft(d.id);
                            notify('info', `Đã từ chối bản nháp "${d.fileName}".`);
                          }}
                          className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Từ chối
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: AUDIT / RECONCILIATION REPORT */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Báo cáo đối soát 4 bộ PDF gốc</h2>
              <p className="text-xs text-slate-500">
                Ngày xuất báo cáo: <span className="font-mono">{AUDIT_REPORT.generatedAt}</span> · Không ẩn lỗi đáp án nguồn, không tự ý xóa câu trùng số giữa các phần.
              </p>
            </div>
            <div className="flex gap-4 font-mono text-sm tabular-nums">
              <div><span className="text-slate-500 text-xs block">Tổng câu/mục</span><strong className="text-slate-900">{AUDIT_REPORT.totalItems}</strong></div>
              <div><span className="text-slate-500 text-xs block">Tổng bài/unit</span><strong className="text-slate-900">{AUDIT_REPORT.totalLessons}</strong></div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Môn</th>
                  <th className="py-2.5 px-3 font-medium">Tổng</th>
                  <th className="py-2.5 px-3 font-medium">Đơn / Nhiều / Tự luận</th>
                  <th className="py-2.5 px-3 font-medium">Số bài</th>
                  <th className="py-2.5 px-3 font-medium">Thiếu ĐA / Thiếu PA</th>
                  <th className="py-2.5 px-3 font-medium">Trạng thái kiểm chứng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Object.entries(AUDIT_REPORT.subjects).map(([cid, entry]) => (
                  <tr key={cid}>
                    <td className="py-3 px-3 font-semibold" style={{ color: COURSE_COLOR_MAP[cid]?.color }}>
                      {cid.toUpperCase()}
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold tabular-nums">{entry.total}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                      {entry.single} / {entry.multiple} / {entry.short}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums">{entry.lessons}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-emerald-700">
                      {entry.missingAnswers.length} / {entry.incompleteOptions.length}
                    </td>
                    <td className="py-3 px-3 space-x-2 font-mono text-[11px]">
                      {Object.entries(entry.byStatus).map(([st, n]) => (
                        <span key={st} className="inline-block text-slate-700">
                          {st}: <strong>{n}</strong>
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(AUDIT_REPORT.subjects).map(([cid, entry]) => (
              <div key={cid} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm" style={{ color: COURSE_COLOR_MAP[cid]?.color }}>
                    {cid.toUpperCase()} · Ghi chú đối soát
                  </span>
                  <div className="flex gap-2 font-mono text-[11px] text-slate-500">
                    {entry.cleanedOcr !== undefined && <span>OCR sạch: {entry.cleanedOcr}</span>}
                    {entry.cleanedFooterLeaks !== undefined && <span>Rác chân trang: {entry.cleanedFooterLeaks}</span>}
                  </div>
                </div>
                {entry.incorrectSourceKeys && entry.incorrectSourceKeys.length > 0 && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 space-y-1">
                    <div className="font-semibold text-rose-800">5 câu đáp án nguồn sai (INCORRECT):</div>
                    {entry.incorrectSourceKeys.map((k) => (
                      <div key={k} className="font-mono text-rose-700">• {k}</div>
                    ))}
                  </div>
                )}
                {entry.duplicatesDetected && entry.duplicatesDetected.length > 0 && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 space-y-1">
                    <div className="font-semibold text-amber-800">Trùng số câu đã tách ID riêng:</div>
                    {entry.duplicatesDetected.map((d) => (
                      <div key={d} className="text-amber-800">• {d}</div>
                    ))}
                  </div>
                )}
                <ul className="space-y-1 text-slate-700">
                  {entry.anomalies.map((a, idx) => (
                    <li key={idx}>• {a}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: USERS */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Danh sách người dùng</h2>
              <p className="text-xs text-slate-500">
                Quyền <code className="font-mono bg-slate-100 px-1 rounded">role</code> và collection{' '}
                <code className="font-mono bg-slate-100 px-1 rounded">admins/{'{uid}'}</code> bị khóa bởi Firestore Security Rules — không thể tự nâng quyền từ trình duyệt.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                onRefreshAdminData().finally(() => setBusy(false));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Tải lại từ Firestore
            </button>
          </div>

          {!isFirestoreAdmin ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              Bạn đang ở chế độ xem trước cục bộ. Chỉ tài khoản có bản ghi <code className="font-mono">admins/{'{uid}'}</code> đã xác minh email trên Firebase Console mới đọc được danh sách toàn bộ người dùng từ Firestore.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Người dùng</th>
                    <th className="py-2.5 px-3 font-medium">Email</th>
                    <th className="py-2.5 px-3 font-medium">Vai trò</th>
                    <th className="py-2.5 px-3 font-medium">Mục tiêu/ngày</th>
                    <th className="py-2.5 px-3 font-medium">Hoạt động gần nhất</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cloudUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{u.displayName || 'Học viên'}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{u.email}</td>
                      <td className="py-2.5 px-3">
                        <span className={u.role === 'admin' ? 'font-semibold text-emerald-700' : 'text-slate-600'}>
                          {u.role}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">{u.dailyGoal}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{formatDateTimeVi(u.lastActiveAt)}</td>
                    </tr>
                  ))}
                  {cloudUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">Chưa có người dùng nào được tải.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Cài đặt hệ thống & cấu hình đề thi</h2>
            <p className="text-xs text-slate-500">Thay đổi áp dụng ngay vào giao diện và mục Thi thử.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tên trang web</label>
              <input
                type="text"
                value={settingsDraft.siteName}
                onChange={(e) => setSettingsDraft((prev) => ({ ...prev, siteName: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mục tiêu câu mặc định / ngày</label>
              <input
                type="number"
                min={5}
                max={200}
                value={settingsDraft.defaultDailyGoal}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    defaultDailyGoal: Number(e.target.value) || 20,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Dòng mô tả (Tagline)</label>
              <input
                type="text"
                value={settingsDraft.tagline}
                onChange={(e) => setSettingsDraft((prev) => ({ ...prev, tagline: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Thông báo toàn trang (Banner)</label>
              <input
                type="text"
                value={settingsDraft.announcement}
                onChange={(e) => setSettingsDraft((prev) => ({ ...prev, announcement: e.target.value }))}
                placeholder="Để trống nếu không hiển thị thông báo"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={settingsDraft.maintenanceMode}
              onChange={(e) => setSettingsDraft((prev) => ({ ...prev, maintenanceMode: e.target.checked }))}
              className="rounded border-slate-300"
            />
            <span>Bật banner chế độ bảo trì / tạm ngưng chỉnh sửa</span>
          </label>

          <div className="space-y-2.5 pt-3 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Cấu hình đề thi mặc định theo môn</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {courses.map((c) => {
                const cfg = settingsDraft.courseExamConfigs[c.id] ?? {
                  questionCount: c.defaultExamCount,
                  timeMinutes: c.defaultExamMinutes,
                  color: c.color,
                };
                return (
                  <div key={c.id} className="rounded-lg border border-slate-200 p-3 grid grid-cols-3 gap-2 items-end">
                    <div className="col-span-3 text-xs font-semibold text-slate-900 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cfg.color }} />
                      {c.code} · {c.name}
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Số câu</label>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={cfg.questionCount}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            courseExamConfigs: {
                              ...prev.courseExamConfigs,
                              [c.id]: { ...cfg, questionCount: Number(e.target.value) || c.defaultExamCount },
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Phút</label>
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={cfg.timeMinutes}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            courseExamConfigs: {
                              ...prev.courseExamConfigs,
                              [c.id]: { ...cfg, timeMinutes: Number(e.target.value) || c.defaultExamMinutes },
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Màu</label>
                      <input
                        type="color"
                        value={cfg.color}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            courseExamConfigs: {
                              ...prev.courseExamConfigs,
                              [c.id]: { ...cfg, color: e.target.value },
                            },
                          }))
                        }
                        className="w-full h-7 rounded border border-slate-200 cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Lưu cài đặt
            </button>
          </div>
        </div>
      )}

      {/* TAB 8: AUDIT LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Nhật ký thao tác bất biến (Audit Logs)</h2>
              <p className="text-xs text-slate-500">Không cho sửa/xóa bản ghi nhật ký; có thể khôi phục nội dung câu hỏi/cài đặt từ ảnh chụp trước đó.</p>
            </div>
            <select
              value={logActionFilter}
              onChange={(e) => setLogActionFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
            >
              <option value="all">Mọi loại ({snapshot.auditLogs.length})</option>
              <option value="question">Câu hỏi</option>
              <option value="lesson">Bài học</option>
              <option value="course">Môn học</option>
              <option value="settings">Cài đặt</option>
              <option value="import">Nhập hàng loạt</option>
              <option value="reset">Reset</option>
            </select>
          </div>

          {filteredLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Chưa có bản ghi nhật ký nào.</p>
          ) : (
            <div className="space-y-2.5">
              {filteredLogs.map((log) => {
                const expanded = expandedLogId === log.id;
                return (
                  <div key={log.id} className="rounded-lg border border-slate-200 p-3.5 text-xs space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900">{log.action}</span>
                          <span className="font-mono text-[11px] text-slate-500">{log.targetType}:{log.targetId}</span>
                        </div>
                        <p className="text-slate-700">{log.summary}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {formatDateTimeVi(log.createdAt)} · {log.actorEmail}
                        </p>
                      </div>
                      <div className="inline-flex gap-1.5 shrink-0">
                        {(log.beforeJson || log.afterJson) && (
                          <button
                            type="button"
                            onClick={() => setExpandedLogId(expanded ? null : log.id)}
                            className="rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50"
                          >
                            {expanded ? 'Ẩn diff' : 'Xem diff'}
                          </button>
                        )}
                        {log.beforeJson && (log.targetType === 'question' || log.targetType === 'settings') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const ok = await onRestoreFromAuditLog(log);
                                notify(ok ? 'success' : 'error', ok ? 'Đã khôi phục từ nhật ký.' : 'Không thể khôi phục bản ghi này.');
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded border border-teal-200 bg-teal-50 px-2.5 py-1 text-teal-800 hover:bg-teal-100"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Khôi phục
                          </button>
                        )}
                      </div>
                    </div>
                    {expanded && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                        <div>
                          <div className="text-[11px] font-medium text-slate-500 mb-1">Trước (before)</div>
                          <pre className="rounded bg-slate-50 border border-slate-200 p-2 overflow-x-auto text-[11px] font-mono max-h-56">
                            {log.beforeJson || '(trống)'}
                          </pre>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500 mb-1">Sau (after)</div>
                          <pre className="rounded bg-slate-50 border border-slate-200 p-2 overflow-x-auto text-[11px] font-mono max-h-56">
                            {log.afterJson || '(trống)'}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 9: BACKUP & RESET */}
      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Sao lưu & khôi phục dữ liệu</h2>
              <p className="text-xs text-slate-500">Xuất toàn bộ ngân hàng câu hỏi, tiến độ và cấu hình về máy để lưu trữ an toàn.</p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `appon-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    exportStudyJson(snapshot),
                    'application/json;charset=utf-8',
                  );
                  notify('success', 'Đã tải xuống bản sao lưu JSON.');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <FileJson className="w-4 h-4" />
                Xuất toàn bộ dữ liệu (JSON)
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `appon-questions-${new Date().toISOString().slice(0, 10)}.csv`,
                    exportQuestionsCsv(questions),
                    'text/csv;charset=utf-8',
                  );
                  notify('success', `Đã xuất ${questions.length} câu hỏi ra CSV.`);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Xuất ngân hàng {questions.length} câu hỏi (CSV)
              </button>
              <label className="inline-flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Download className="w-4 h-4 rotate-180" />
                Nhập lại tệp sao lưu JSON
                <input type="file" accept=".json" onChange={handleBackupFileSelect} className="sr-only" />
              </label>
            </div>

            {restorePreview && restorePreview.valid && restorePreview.snapshot && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs space-y-2">
                <div className="font-semibold text-emerald-900">Bản sao lưu hợp lệ — xác nhận nhập?</div>
                <div className="text-emerald-800 font-mono">
                  Tiến độ: {restorePreview.summary.progressCount} · Câu sai: {restorePreview.summary.wrongCount} · Đề thi: {restorePreview.summary.examCount}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onImportSnapshot(restorePreview.snapshot!);
                      setRestorePreview(null);
                      notify('success', 'Đã khôi phục dữ liệu từ bản sao lưu JSON.');
                    }}
                    className="rounded bg-emerald-700 px-3 py-1.5 font-medium text-white"
                  >
                    Xác nhận nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestorePreview(null)}
                    className="rounded border border-emerald-300 px-3 py-1.5 text-emerald-900"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-rose-200 p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <Trash2 className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-rose-900">Đặt lại nội dung tùy chỉnh</h2>
                <p className="text-xs text-rose-700 leading-relaxed mt-1">
                  Thao tác này xóa toàn bộ câu hỏi tự thêm, bản ghi đè, môn/bài tùy chỉnh và bản nháp cục bộ để quay về đúng bộ dữ liệu gốc 946 câu. Tiến độ học cá nhân được giữ nguyên.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Gõ <code className="font-mono bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded">XOA DU LIEU</code> để xác nhận:
              </label>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="XOA DU LIEU"
                className="w-full rounded-lg border border-rose-200 px-3 py-2 text-sm font-mono focus:border-rose-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={resetConfirmText.trim() !== 'XOA DU LIEU'}
                onClick={handleConfirmAdminReset}
                className="w-full rounded-lg bg-rose-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-rose-800 disabled:opacity-40"
              >
                Xóa nội dung tùy chỉnh & về dữ liệu gốc
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT / CREATE QUESTION */}
      {editingQuestion && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 p-4 flex items-center justify-center overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                {editingQuestion.isNew ? 'Thêm câu hỏi mới' : `Chỉnh sửa câu hỏi · ${editingQuestion.data.id}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingQuestion(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Môn học</label>
                <select
                  value={editingQuestion.data.courseId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    const firstLesson = lessons.find((l) => l.courseId === cid);
                    setEditingQuestion((prev) =>
                      prev
                        ? {
                            ...prev,
                            data: {
                              ...prev.data,
                              courseId: cid,
                              lessonId: firstLesson?.id ?? prev.data.lessonId,
                              lessonTitle: firstLesson?.title ?? prev.data.lessonTitle,
                            },
                          }
                        : null,
                    );
                  }}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.code}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Loại câu hỏi</label>
                <select
                  value={editingQuestion.data.type}
                  onChange={(e) =>
                    setEditingQuestion((prev) =>
                      prev ? { ...prev, data: { ...prev.data, type: e.target.value as QuestionType } } : null,
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
                >
                  <option value="single">Trắc nghiệm 1 đáp án</option>
                  <option value="multiple">Chọn nhiều đáp án</option>
                  <option value="short">Tự luận / trả lời ngắn</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mức kiểm chứng</label>
                <select
                  value={editingQuestion.data.verificationStatus}
                  onChange={(e) =>
                    setEditingQuestion((prev) =>
                      prev
                        ? {
                            ...prev,
                            data: {
                              ...prev.data,
                              verificationStatus: e.target.value as VerificationStatus,
                            },
                          }
                        : null,
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
                >
                  {(['VERIFIED', 'PROBABLE', 'REVIEW', 'INCORRECT'] as VerificationStatus[]).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-medium text-slate-700 mb-1">Nội dung câu hỏi</label>
              <textarea
                rows={3}
                value={editingQuestion.data.stem}
                onChange={(e) =>
                  setEditingQuestion((prev) =>
                    prev ? { ...prev, data: { ...prev.data, stem: e.target.value } } : null,
                  )
                }
                className="w-full rounded-lg border border-slate-200 p-2.5 text-sm"
              />
            </div>

            {editingQuestion.data.type !== 'short' ? (
              <div className="space-y-2 text-xs">
                <label className="block font-medium text-slate-700">Các phương án & chọn đáp án đúng</label>
                {editingQuestion.data.options.map((opt, idx) => {
                  const checked = editingQuestion.data.correctOptionIds.includes(opt.id);
                  return (
                    <div key={opt.id} className="flex items-center gap-2">
                      <input
                        type={editingQuestion.data.type === 'multiple' ? 'checkbox' : 'radio'}
                        name="admin-correct-option"
                        checked={checked}
                        onChange={() => {
                          setEditingQuestion((prev) => {
                            if (!prev) return null;
                            const nextCorrect =
                              prev.data.type === 'multiple'
                                ? checked
                                  ? prev.data.correctOptionIds.filter((id) => id !== opt.id)
                                  : [...prev.data.correctOptionIds, opt.id]
                                : [opt.id];
                            return { ...prev, data: { ...prev.data, correctOptionIds: nextCorrect } };
                          });
                        }}
                      />
                      <span className="font-mono font-semibold w-5">{opt.id.toUpperCase()}.</span>
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditingQuestion((prev) => {
                            if (!prev) return null;
                            const nextOpts: QuestionOption[] = prev.data.options.map((o, i) =>
                              i === idx ? { ...o, text: val } : o,
                            );
                            return { ...prev, data: { ...prev.data, options: nextOpts } };
                          });
                        }}
                        className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5"
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs">
                <label className="block font-medium text-slate-700 mb-1">Đáp án mẫu</label>
                <textarea
                  rows={3}
                  value={editingQuestion.data.sampleAnswer ?? ''}
                  onChange={(e) =>
                    setEditingQuestion((prev) =>
                      prev ? { ...prev, data: { ...prev.data, sampleAnswer: e.target.value } } : null,
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 p-2.5"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Giải thích</label>
                <textarea
                  rows={2}
                  value={editingQuestion.data.explanation}
                  onChange={(e) =>
                    setEditingQuestion((prev) =>
                      prev ? { ...prev, data: { ...prev.data, explanation: e.target.value } } : null,
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 p-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mẹo ghi nhớ</label>
                <textarea
                  rows={2}
                  value={editingQuestion.data.memoryNote}
                  onChange={(e) =>
                    setEditingQuestion((prev) =>
                      prev ? { ...prev, data: { ...prev.data, memoryNote: e.target.value } } : null,
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 p-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ghi chú kiểm chứng</label>
                <input
                  type="text"
                  value={editingQuestion.data.verificationNote}
                  onChange={(e) =>
                    setEditingQuestion((prev) =>
                      prev ? { ...prev, data: { ...prev.data, verificationNote: e.target.value } } : null,
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Lý do sửa (lưu nhật ký)</label>
                <input
                  type="text"
                  value={questionEditReason}
                  onChange={(e) => setQuestionEditReason(e.target.value)}
                  placeholder="Ví dụ: Sửa lỗi chính tả / chuẩn hóa đáp án"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingQuestion.data.published}
                  onChange={(e) =>
                    setEditingQuestion((prev) =>
                      prev ? { ...prev, data: { ...prev.data, published: e.target.checked } } : null,
                    )
                  }
                />
                <span>Xuất bản ngay cho học viên</span>
              </label>
              <div className="inline-flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingQuestion(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveQuestion}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Lưu câu hỏi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: STUDENT PREVIEW */}
      {previewQuestion && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <span className="text-xs font-semibold text-slate-700">
                Xem trước giao diện học sinh · {previewQuestion.courseId.toUpperCase()} {previewQuestion.sourceNumber}
              </span>
              <button type="button" onClick={() => setPreviewQuestion(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm font-medium text-slate-900 leading-relaxed">{previewQuestion.stem}</p>
            {previewQuestion.options.length > 0 && (
              <div className="space-y-2">
                {previewQuestion.options.map((opt) => {
                  const isCorr = previewReveal && previewQuestion.correctOptionIds.includes(opt.id);
                  return (
                    <div
                      key={opt.id}
                      className={`rounded-lg border px-3 py-2 text-sm ${
                        isCorr
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium'
                          : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      <span className="font-mono font-semibold mr-2">{opt.id.toUpperCase()}.</span>
                      {opt.text}
                    </div>
                  );
                })}
              </div>
            )}
            {previewReveal && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1.5 text-slate-700">
                {previewQuestion.type === 'short' && previewQuestion.sampleAnswer && (
                  <div><strong>Đáp án mẫu:</strong> {previewQuestion.sampleAnswer}</div>
                )}
                {previewQuestion.explanation && (
                  <div><strong>Giải thích:</strong> {previewQuestion.explanation}</div>
                )}
                {previewQuestion.verificationNote && (
                  <div className="text-slate-500"><strong>Kiểm chứng ({previewQuestion.verificationStatus}):</strong> {previewQuestion.verificationNote}</div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewReveal((v) => !v)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {previewReveal ? 'Ẩn đáp án' : 'Hiện đáp án & giải thích'}
              </button>
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT / CREATE LESSON */}
      {editingLesson && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-3.5 shadow-xl text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {editingLesson.isNew ? 'Thêm bài học mới' : 'Sửa bài học'}
            </h3>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Môn học</label>
              <select
                value={editingLesson.data.courseId}
                onChange={(e) => setEditingLesson((p) => (p ? { ...p, data: { ...p.data, courseId: e.target.value } } : null))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.code}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Chương</label>
              <input
                type="text"
                value={editingLesson.data.chapterName}
                onChange={(e) => setEditingLesson((p) => (p ? { ...p, data: { ...p.data, chapterName: e.target.value } } : null))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tên bài học</label>
              <input
                type="text"
                value={editingLesson.data.title}
                onChange={(e) => setEditingLesson((p) => (p ? { ...p, data: { ...p.data, title: e.target.value } } : null))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
              />
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editingLesson.data.published !== false}
                onChange={(e) => setEditingLesson((p) => (p ? { ...p, data: { ...p.data, published: e.target.checked } } : null))}
              />
              <span>Hiển thị cho học viên</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingLesson(null)} className="rounded-lg border border-slate-200 px-3 py-1.5">Hủy</button>
              <button type="button" onClick={handleSaveLesson} disabled={busy} className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-white">Lưu</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT / CREATE COURSE */}
      {editingCourse && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-3.5 shadow-xl text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {editingCourse.isNew ? 'Thêm môn học mới' : 'Sửa môn học'}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mã môn</label>
                <input
                  type="text"
                  value={editingCourse.data.code}
                  onChange={(e) => setEditingCourse((p) => (p ? { ...p, data: { ...p.data, code: e.target.value } } : null))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Màu chủ đạo</label>
                <input
                  type="color"
                  value={editingCourse.data.color}
                  onChange={(e) => setEditingCourse((p) => (p ? { ...p, data: { ...p.data, color: e.target.value } } : null))}
                  className="w-full h-9 rounded-lg border border-slate-200"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tên môn học</label>
              <input
                type="text"
                value={editingCourse.data.name}
                onChange={(e) => setEditingCourse((p) => (p ? { ...p, data: { ...p.data, name: e.target.value } } : null))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Mô tả ngắn</label>
              <input
                type="text"
                value={editingCourse.data.subtitle}
                onChange={(e) => setEditingCourse((p) => (p ? { ...p, data: { ...p.data, subtitle: e.target.value } } : null))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Số câu thi thử</label>
                <input
                  type="number"
                  value={editingCourse.data.defaultExamCount}
                  onChange={(e) => setEditingCourse((p) => (p ? { ...p, data: { ...p.data, defaultExamCount: Number(e.target.value) || 40 } } : null))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Thời gian (phút)</label>
                <input
                  type="number"
                  value={editingCourse.data.defaultExamMinutes}
                  onChange={(e) => setEditingCourse((p) => (p ? { ...p, data: { ...p.data, defaultExamMinutes: Number(e.target.value) || 45 } } : null))}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCourse(null)} className="rounded-lg border border-slate-200 px-3 py-1.5">Hủy</button>
              <button type="button" onClick={handleSaveCourse} disabled={busy} className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-white">Lưu</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function StatCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: number;
  hint: string;
  tone?: 'default' | 'warn';
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
      <div className="text-xs text-slate-500">{label}</div>
      <div
        className={`text-2xl font-bold font-mono tabular-nums ${
          tone === 'warn' && value > 0 ? 'text-amber-700' : 'text-slate-900'
        }`}
      >
        {value}
      </div>
      <div className="text-[11px] text-slate-500">{hint}</div>
    </div>
  );
}
