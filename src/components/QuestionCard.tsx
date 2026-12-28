import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Eye,
  Flag,
  HelpCircle,
  Lightbulb,
  Save,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { COURSE_COLOR_MAP } from '../data';
import type { Question, QuestionOption, VerificationStatus } from '../types/study';
import {
  formatOptionDisplayLabel,
  gradeQuestionAnswer,
  shuffleOptions,
} from '../utils/quizLogic';

interface QuestionCardProps {
  question: Question;
  indexLabel?: string;
  shuffleChoices?: boolean;
  isFlagged: boolean;
  savedNote: string;
  onSubmitAnswer: (result: {
    selectedOptionIds: string[];
    isCorrect: boolean;
    selfScore?: 'correct' | 'wrong';
  }) => void;
  onToggleFlag: () => void;
  onSaveNote: (note: string) => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  nextLabel?: string;
  enableKeyboardShortcuts?: boolean;
}

const VERIFICATION_LABEL: Record<
  VerificationStatus,
  { label: string; className: string; icon: typeof ShieldCheck }
> = {
  VERIFIED: {
    label: 'Đã kiểm chứng nguồn chính thức',
    className: 'bg-teal-50 text-teal-800 border-teal-200',
    icon: ShieldCheck,
  },
  PROBABLE: {
    label: 'Khớp nội dung tài liệu nguồn',
    className: 'bg-slate-50 text-slate-700 border-slate-200',
    icon: HelpCircle,
  },
  REVIEW: {
    label: 'Cần xem lại / Diễn đạt chưa chặt',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: AlertTriangle,
  },
  INCORRECT: {
    label: 'Đáp án nguồn có lỗi — đã hiệu chỉnh',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
    icon: ShieldAlert,
  },
};

export function QuestionCard({
  question,
  indexLabel,
  shuffleChoices = true,
  isFlagged,
  savedNote,
  onSubmitAnswer,
  onToggleFlag,
  onSaveNote,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  nextLabel = 'Câu tiếp theo',
  enableKeyboardShortcuts = true,
}: QuestionCardProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shortInput, setShortInput] = useState('');
  const [shortRevealed, setShortRevealed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [selfScore, setSelfScore] = useState<'correct' | 'wrong' | undefined>(undefined);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(savedNote);
  const [noteSavedToast, setNoteSavedToast] = useState(false);

  // Shuffle deterministically per question mount / id change so option ids remain bound to correctOptionIds
  const displayOptions = useMemo<QuestionOption[]>(() => {
    if (question.type === 'short') return [];
    return shuffleChoices ? shuffleOptions(question.options) : question.options;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id, shuffleChoices]);

  // Reset state cleanly when moving to another question
  useEffect(() => {
    setSelectedIds([]);
    setShortInput('');
    setShortRevealed(false);
    setSubmitted(false);
    setSelfScore(undefined);
    setNoteDraft(savedNote);
    setNoteSavedToast(false);
  }, [question.id, savedNote]);

  const gradeResult = useMemo(() => {
    if (!submitted) return null;
    return gradeQuestionAnswer(question, selectedIds, selfScore);
  }, [question, selectedIds, selfScore, submitted]);

  const handleToggleOption = (optionId: string) => {
    if (submitted) return;
    if (question.type === 'multiple') {
      setSelectedIds((prev) =>
        prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
      );
    } else {
      setSelectedIds([optionId]);
    }
  };

  const handleCheck = () => {
    if (submitted || selectedIds.length === 0) return;
    const res = gradeQuestionAnswer(question, selectedIds);
    setSubmitted(true);
    onSubmitAnswer({
      selectedOptionIds: res.normalizedSelectedIds,
      isCorrect: res.isCorrect,
    });
  };

  const handleShortSelfGrade = (score: 'correct' | 'wrong') => {
    if (submitted) return;
    setSelfScore(score);
    setSubmitted(true);
    onSubmitAnswer({
      selectedOptionIds: [],
      isCorrect: score === 'correct',
      selfScore: score,
    });
  };

  const handleSaveNote = () => {
    onSaveNote(noteDraft);
    setNoteSavedToast(true);
    window.setTimeout(() => setNoteSavedToast(false), 2000);
  };

  // Keyboard shortcuts: 1-4 select, Enter check/next, ArrowLeft/Right navigate, F flag
  useEffect(() => {
    if (!enableKeyboardShortcuts) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key >= '1' && e.key <= '4' && !submitted && question.type !== 'short') {
        const idx = Number(e.key) - 1;
        const opt = displayOptions[idx];
        if (opt) {
          e.preventDefault();
          handleToggleOption(opt.id);
        }
      } else if (e.key === 'Enter') {
        if (!submitted && question.type !== 'short' && selectedIds.length > 0) {
          e.preventDefault();
          handleCheck();
        } else if (submitted && hasNext && onNext) {
          e.preventDefault();
          onNext();
        }
      } else if (e.key === 'ArrowRight' && hasNext && onNext) {
        e.preventDefault();
        onNext();
      } else if (e.key === 'ArrowLeft' && hasPrev && onPrev) {
        e.preventDefault();
        onPrev();
      } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        onToggleFlag();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const courseMeta = COURSE_COLOR_MAP[question.courseId] ?? {
    color: '#0D9488',
    softBg: '#F0FDFA',
    label: question.courseId.toUpperCase(),
  };

  const correctSet = new Set(question.correctOptionIds.map((id) => id.trim().toLowerCase()));
  const verMeta = VERIFICATION_LABEL[question.verificationStatus];
  const VerIcon = verMeta.icon;

  return (
    <article className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Top Question Meta */}
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 min-w-0">
          <span
            className="font-semibold tracking-wide"
            style={{ color: courseMeta.color }}
          >
            {courseMeta.label}
          </span>
          <span className="text-slate-300">·</span>
          <span className="truncate max-w-[200px] sm:max-w-[300px]" title={question.lessonTitle}>
            {question.lessonTitle}
          </span>
          <span className="text-slate-300">·</span>
          <span className="tabular-nums font-medium text-slate-700">
            {indexLabel || question.sourceNumber}
          </span>
          <span className="text-slate-300">·</span>
          <span className="text-slate-500">
            {question.type === 'multiple'
              ? 'Chọn nhiều đáp án'
              : question.type === 'short'
                ? 'Tự luận / Trả lời ngắn'
                : 'Một đáp án'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleFlag}
            aria-pressed={isFlagged}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              isFlagged
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title="Phím tắt: F"
          >
            <Flag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isFlagged ? 'Còn phân vân' : 'Đánh dấu'}</span>
          </button>

          <button
            type="button"
            onClick={() => setNoteOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              noteOpen || savedNote.trim().length > 0
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ghi chú</span>
          </button>
        </div>
      </div>

      {/* Question Body */}
      <div className="p-5 sm:p-6">
        <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed whitespace-pre-wrap">
          {question.stem}
        </p>

        {question.type === 'multiple' && !submitted && (
          <p className="mt-2 text-xs text-slate-500">
            Chọn tất cả phương án đúng (chấm điểm khi khớp chính xác toàn bộ tập đáp án).
          </p>
        )}

        {/* Options for single/multiple */}
        {question.type !== 'short' ? (
          <div
            className="mt-5 space-y-2.5"
            role={question.type === 'multiple' ? 'group' : 'radiogroup'}
            aria-label="Các phương án trả lời"
          >
            {displayOptions.map((opt, idx) => {
              const displayLabel = formatOptionDisplayLabel(idx);
              const isSelected = selectedIds.includes(opt.id);
              const isCorrectOption = correctSet.has(opt.id.trim().toLowerCase());

              let stateStyle =
                'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50';
              if (!submitted && isSelected) {
                stateStyle = 'border-slate-900 bg-slate-900/[0.03] text-slate-900 ring-1 ring-slate-900';
              } else if (submitted) {
                if (isCorrectOption) {
                  stateStyle = 'border-teal-500 bg-teal-50/70 text-teal-950';
                } else if (isSelected && !isCorrectOption) {
                  stateStyle = 'border-rose-400 bg-rose-50/80 text-rose-950';
                } else {
                  stateStyle = 'border-slate-100 bg-slate-50/60 text-slate-500';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={submitted}
                  role={question.type === 'multiple' ? 'checkbox' : 'radio'}
                  aria-checked={isSelected}
                  onClick={() => handleToggleOption(opt.id)}
                  className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl border transition-all ${stateStyle} ${
                    submitted ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-xs font-semibold border tabular-nums ${
                      submitted && isCorrectOption
                        ? 'bg-teal-600 text-white border-teal-600'
                        : submitted && isSelected && !isCorrectOption
                          ? 'bg-rose-600 text-white border-rose-600'
                          : isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {displayLabel}
                  </span>
                  <span className="flex-1 text-sm sm:text-[15px] leading-relaxed pt-0.5">
                    {opt.text}
                  </span>
                  {submitted && isCorrectOption && (
                    <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" aria-label="Đáp án đúng" />
                  )}
                  {submitted && isSelected && !isCorrectOption && (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-label="Lựa chọn sai" />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          /* Short Answer / Essay */
          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor={`short-ans-${question.id}`}
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Tự trả lời trước khi xem gợi ý (không bắt buộc)
              </label>
              <textarea
                id={`short-ans-${question.id}`}
                rows={3}
                value={shortInput}
                onChange={(e) => setShortInput(e.target.value)}
                disabled={submitted}
                placeholder="Nhập câu trả lời ngắn hoặc dàn ý chính của bạn..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400 disabled:bg-slate-50"
              />
            </div>

            {!shortRevealed && !submitted && (
              <button
                type="button"
                onClick={() => setShortRevealed(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
              >
                <Eye className="w-4 h-4" />
                Hiện đáp án mẫu để tự đánh giá
              </button>
            )}

            {(shortRevealed || submitted) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Đáp án mẫu
                  </div>
                  <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
                    {question.sampleAnswer || 'Xem giải thích bên dưới.'}
                  </p>
                </div>

                {!submitted && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-600 mr-1">
                      Tự đánh giá câu trả lời của bạn:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleShortSelfGrade('correct')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Trả lời đúng
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShortSelfGrade('wrong')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cần ôn lại
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Submit Button for single/multiple (no hints before submit) */}
        {question.type !== 'short' && !submitted && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCheck}
              disabled={selectedIds.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
            >
              Kiểm tra đáp án
            </button>
            {enableKeyboardShortcuts && (
              <span className="hidden sm:inline text-[11px] text-slate-400">
                Phím tắt: 1–4 chọn · Enter kiểm tra / tiếp · F đánh dấu
              </span>
            )}
          </div>
        )}

        {/* Post-answer Feedback & Explanation (ONLY shown after submission) */}
        {submitted && gradeResult && (
          <div className="mt-6 space-y-3">
            <div
              role="status"
              className={`rounded-xl border p-4 ${
                gradeResult.isCorrect
                  ? 'bg-teal-50 border-teal-200 text-teal-950'
                  : 'bg-rose-50 border-rose-200 text-rose-950'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                {gradeResult.isCorrect ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-teal-700" />
                    <span>Chính xác!</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-rose-700" />
                    <span>
                      Chưa đúng — đã thêm vào ngân hàng Câu sai để ôn lại.
                    </span>
                  </>
                )}
              </div>

              {question.type !== 'short' && (
                <div className="mt-1.5 text-xs text-slate-700">
                  Đáp án đúng:{' '}
                  <strong className="font-semibold">
                    {displayOptions
                      .map((opt, idx) =>
                        correctSet.has(opt.id.trim().toLowerCase())
                          ? `${formatOptionDisplayLabel(idx)}`
                          : null,
                      )
                      .filter(Boolean)
                      .join(', ')}
                  </strong>
                  {' · '}
                  <span className="text-slate-500">
                    {question.verificationStatus === 'INCORRECT' && question.sourceAnswerKey
                      ? `Nguồn PDF: ${question.sourceAnswerKey.toUpperCase()} → Hiệu chỉnh: ${question.correctOptionIds.map((c) => c.toUpperCase()).join(', ')}`
                      : `Mã đáp án: ${question.correctOptionIds.map((c) => c.toUpperCase()).join(', ')}`}
                  </span>
                </div>
              )}

              {question.explanation && (
                <p className="mt-2.5 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {question.explanation}
                </p>
              )}

              {question.memoryNote && (
                <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-start gap-2 text-xs text-slate-700">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{question.memoryNote}</span>
                </div>
              )}
            </div>

            {/* Verification badge & source key audit notice */}
            <div className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${verMeta.className}`}>
              <VerIcon className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">{verMeta.label}</div>
                {question.sourceAnswerKey && (
                  <div>
                    Đáp án trong tài liệu nguồn:{' '}
                    <strong className="tabular-nums font-semibold">
                      {question.sourceAnswerKey.toUpperCase()}
                    </strong>
                    {question.verificationStatus === 'INCORRECT' &&
                      ` → Đã hiệu chỉnh thành ${question.correctOptionIds.map((c) => c.toUpperCase()).join(', ')}`}
                  </div>
                )}
                {question.verificationNote && (
                  <p className="opacity-90 leading-relaxed">{question.verificationNote}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Personal Note Editor */}
        {noteOpen && (
          <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
            <label
              htmlFor={`note-${question.id}`}
              className="block text-xs font-medium text-slate-700"
            >
              Ghi chú cá nhân cho câu này
            </label>
            <textarea
              id={`note-${question.id}`}
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Ghi mẹo nhớ hoặc điểm hay nhầm..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSaveNote}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
              >
                <Save className="w-3.5 h-3.5" />
                Lưu ghi chú
              </button>
              {noteSavedToast && (
                <span className="text-xs text-teal-700 font-medium">Đã lưu ghi chú</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      {(onPrev || onNext) && (
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4" />
            Câu trước
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {nextLabel}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </article>
  );
}
