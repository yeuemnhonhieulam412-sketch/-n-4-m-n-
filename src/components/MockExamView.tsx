import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Layers,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { Course, ExamAttempt, Question } from '../types/study';
import {
  generateMixedExam,
  generateSingleExam,
  gradeExamAttempt,
  type DraftExamResponse,
  type GeneratedExam,
} from '../utils/examLogic';
import { formatDuration, formatOptionDisplayLabel } from '../utils/quizLogic';

interface MockExamViewProps {
  courses: Course[];
  questions: Question[];
  initialCourseId?: string;
  onSaveAttempt: (attempt: ExamAttempt) => void;
  onOpenHistory: () => void;
}

type ExamModeTab = 'single' | 'mixed';
type ExamStage = 'setup' | 'running' | 'result';

export function MockExamView({
  courses,
  questions,
  initialCourseId,
  onSaveAttempt,
  onOpenHistory,
}: MockExamViewProps) {
  const defaultCourse =
    courses.find((c) => c.id === initialCourseId) ?? courses[0];

  const [stage, setStage] = useState<ExamStage>('setup');
  const [modeTab, setModeTab] = useState<ExamModeTab>('single');

  // Single-subject config
  const [singleCourseId, setSingleCourseId] = useState<string>(defaultCourse?.id ?? 'tec201');
  const [singleCount, setSingleCount] = useState<number>(defaultCourse?.defaultExamCount ?? 40);
  const [singleMinutes, setSingleMinutes] = useState<number>(defaultCourse?.defaultExamMinutes ?? 50);
  const [includeShort, setIncludeShort] = useState(false);

  // Mixed-subject config
  const [mixedCounts, setMixedCounts] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    courses.forEach((c) => {
      init[c.id] = 10;
    });
    return init;
  });
  const [mixedMinutes, setMixedMinutes] = useState<number>(45);
  const [mixedIncludeShort, setMixedIncludeShort] = useState(false);

  // Active exam state
  const [activeExam, setActiveExam] = useState<GeneratedExam | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [responses, setResponses] = useState<Record<string, DraftExamResponse>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [resultAttempt, setResultAttempt] = useState<ExamAttempt | null>(null);
  const [resultFilter, setResultFilter] = useState<'all' | 'wrong' | 'skipped' | 'flagged'>('all');
  const [setupError, setSetupError] = useState<string | null>(null);

  const startedMsRef = useRef<number>(0);
  const submittedRef = useRef<boolean>(false);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const availableCountsByCourse = useMemo(() => {
    const map: Record<string, { mcq: number; total: number }> = {};
    courses.forEach((c) => {
      const list = questions.filter((q) => q.published && q.courseId === c.id);
      map[c.id] = {
        mcq: list.filter((q) => q.type !== 'short').length,
        total: list.length,
      };
    });
    return map;
  }, [courses, questions]);

  // Sync when navigated from Dashboard with a specific course
  useEffect(() => {
    if (!initialCourseId || stage !== 'setup') return;
    const found = courses.find((c) => c.id === initialCourseId);
    if (found) {
      setModeTab('single');
      setSingleCourseId(found.id);
      setSingleCount(found.defaultExamCount);
      setSingleMinutes(found.defaultExamMinutes);
    }
  }, [initialCourseId, courses, stage]);

  const selectedCourse = courseMap.get(singleCourseId) ?? courses[0];
  const selectedMax = selectedCourse
    ? includeShort
      ? availableCountsByCourse[selectedCourse.id]?.total ?? 0
      : availableCountsByCourse[selectedCourse.id]?.mcq ?? 0
    : 0;

  const totalMixedRequested = useMemo(
    () => Object.values(mixedCounts).reduce((sum, n) => sum + Math.max(0, n), 0),
    [mixedCounts],
  );

  const finishExam = useCallback(
    (exam: GeneratedExam, currentResponses: Record<string, DraftExamResponse>) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedMsRef.current) / 1000));
      const graded = gradeExamAttempt(exam, currentResponses, elapsedSeconds);
      setResultAttempt(graded);
      setResultFilter('all');
      setConfirmSubmitOpen(false);
      setStage('result');
      onSaveAttempt(graded);
    },
    [onSaveAttempt],
  );

  // Countdown timer
  useEffect(() => {
    if (stage !== 'running' || !activeExam) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, activeExam]);

  // Auto-submit when countdown hits 0
  useEffect(() => {
    if (stage === 'running' && activeExam && secondsLeft === 0 && !submittedRef.current) {
      finishExam(activeExam, responses);
    }
  }, [stage, activeExam, secondsLeft, responses, finishExam]);

  const startSingleExam = () => {
    setSetupError(null);
    if (!selectedCourse || selectedMax === 0) {
      setSetupError('Môn học chưa có câu hỏi phù hợp để tạo đề thi.');
      return;
    }
    const count = Math.max(5, Math.min(singleCount, selectedMax));
    const exam = generateSingleExam(
      questions,
      selectedCourse.id,
      count,
      singleMinutes,
      `Thi thử ${selectedCourse.code} (${count} câu)`,
      { includeShort },
    );
    if (exam.items.length === 0) {
      setSetupError('Không tạo được đề thi. Hãy kiểm tra lại bộ lọc câu hỏi.');
      return;
    }
    submittedRef.current = false;
    startedMsRef.current = Date.now();
    setActiveExam(exam);
    setResponses({});
    setCurrentIdx(0);
    setSecondsLeft(exam.timeLimitMinutes * 60);
    setResultAttempt(null);
    setStage('running');
  };

  const startMixedExam = () => {
    setSetupError(null);
    if (totalMixedRequested < 5) {
      setSetupError('Vui lòng chọn tổng cộng ít nhất 5 câu hỏi cho đề trộn.');
      return;
    }
    const exam = generateMixedExam(questions, {
      countsByCourse: mixedCounts,
      timeLimitMinutes: mixedMinutes,
      includeShort: mixedIncludeShort,
    });
    if (exam.items.length === 0) {
      setSetupError('Không tạo được đề trộn từ cấu hình hiện tại.');
      return;
    }
    submittedRef.current = false;
    startedMsRef.current = Date.now();
    setActiveExam(exam);
    setResponses({});
    setCurrentIdx(0);
    setSecondsLeft(exam.timeLimitMinutes * 60);
    setResultAttempt(null);
    setStage('running');
  };

  const updateResponse = (questionId: string, updater: (prev: DraftExamResponse) => DraftExamResponse) => {
    setResponses((prev) => {
      const existing: DraftExamResponse = prev[questionId] ?? {
        selectedOptionIds: [],
        flagged: false,
      };
      return { ...prev, [questionId]: updater(existing) };
    });
  };

  const resetToSetup = () => {
    setStage('setup');
    setActiveExam(null);
    setResultAttempt(null);
    setResponses({});
    setCurrentIdx(0);
    setConfirmSubmitOpen(false);
    submittedRef.current = false;
  };

  const isAnswered = (item: GeneratedExam['items'][number], resp?: DraftExamResponse): boolean => {
    if (!resp) return false;
    if (item.question.type === 'short') {
      return Boolean(resp.shortText?.trim() || resp.selfScore);
    }
    return resp.selectedOptionIds.length > 0;
  };

  if (stage === 'setup') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Thi thử bấm giờ</h1>
            <p className="mt-1 text-sm text-slate-600">
              Không hiển thị đáp án hay gợi ý trong lúc làm bài. Tự động chấm điểm và mở giải thích sau khi nộp.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setModeTab('single');
                setSetupError(null);
              }}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                modeTab === 'single'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              Đề chuẩn từng môn
            </button>
            <button
              type="button"
              onClick={() => {
                setModeTab('mixed');
                setSetupError(null);
              }}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                modeTab === 'mixed'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              Đề trộn nhiều môn
            </button>
          </div>
        </div>

        {setupError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{setupError}</span>
          </div>
        )}

        {modeTab === 'single' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-2">
              {courses.map((course) => {
                const counts = availableCountsByCourse[course.id] ?? { mcq: 0, total: 0 };
                const active = singleCourseId === course.id;
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => {
                      setSingleCourseId(course.id);
                      setSingleCount(Math.min(course.defaultExamCount, counts.mcq || course.defaultExamCount));
                      setSingleMinutes(course.defaultExamMinutes);
                      setSetupError(null);
                    }}
                    className={`flex flex-col rounded-2xl border p-5 text-left transition ${
                      active
                        ? 'border-slate-900 bg-white shadow-sm ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-2 text-xs font-bold tracking-wide uppercase"
                        style={{ color: course.color }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: course.color }}
                        />
                        {course.code}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {counts.mcq} trắc nghiệm
                      </span>
                    </div>
                    <h2 className="mt-2 text-base font-bold text-slate-900">{course.name}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Cấu trúc chuẩn: {course.defaultExamCount} câu · {course.defaultExamMinutes} phút
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-bold text-slate-900">Thiết lập đề thi</h3>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>Số lượng câu hỏi</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {Math.min(singleCount, selectedMax)} / {selectedMax}
                    </span>
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={Math.max(5, selectedMax)}
                    value={singleCount}
                    onChange={(e) => setSingleCount(Number(e.target.value) || 5)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700">Thời gian làm bài (phút)</label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={singleMinutes}
                    onChange={(e) => setSingleMinutes(Number(e.target.value) || 15)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeShort}
                    onChange={(e) => setIncludeShort(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>Bao gồm câu tự luận / trả lời ngắn (nếu môn có câu loại này)</span>
                </label>

                <button
                  type="button"
                  onClick={startSingleExam}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  <Play className="h-4 w-4" />
                  Bắt đầu thi thử
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-slate-700" />
                <h2 className="text-base font-bold text-slate-900">Chọn số câu cho từng môn</h2>
              </div>
              <p className="text-xs text-slate-500">
                Hệ thống đảm bảo không trùng lặp mã câu hỏi khi trộn đề nhiều môn.
              </p>

              <div className="mt-3 divide-y divide-slate-100">
                {courses.map((course) => {
                  const max = mixedIncludeShort
                    ? availableCountsByCourse[course.id]?.total ?? 0
                    : availableCountsByCourse[course.id]?.mcq ?? 0;
                  const val = mixedCounts[course.id] ?? 0;
                  return (
                    <div
                      key={course.id}
                      className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: course.color }}
                        />
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {course.code} · {course.name}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            Khả dụng: {max} câu
                          </div>
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={max}
                        value={val}
                        onChange={(e) => {
                          const n = Math.max(0, Math.min(max, Number(e.target.value) || 0));
                          setMixedCounts((prev) => ({ ...prev, [course.id]: n }));
                        }}
                        className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-bold text-slate-900">Tổng quan đề trộn</h3>
              <div className="mt-4 space-y-4">
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">Tổng số câu</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {totalMixedRequested} câu
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700">Thời gian làm bài (phút)</label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={mixedMinutes}
                    onChange={(e) => setMixedMinutes(Number(e.target.value) || 30)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={mixedIncludeShort}
                    onChange={(e) => setMixedIncludeShort(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>Cho phép trộn thêm câu trả lời ngắn / tự luận</span>
                </label>

                <button
                  type="button"
                  onClick={startMixedExam}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  <Play className="h-4 w-4" />
                  Tạo đề & Bắt đầu
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (stage === 'running' && activeExam) {
    const item = activeExam.items[currentIdx];
    const course = courseMap.get(item.question.courseId);
    const resp = responses[item.question.id] ?? { selectedOptionIds: [], flagged: false };
    const answeredCount = activeExam.items.filter((it) => isAnswered(it, responses[it.question.id])).length;
    const flaggedCount = activeExam.items.filter((it) => responses[it.question.id]?.flagged).length;
    const isUrgent = secondsLeft <= 300;

    return (
      <div className="space-y-5">
        {/* Top exam bar */}
        <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-xs backdrop-blur">
          <div>
            <h1 className="text-sm font-bold text-slate-900 sm:text-base">{activeExam.title}</h1>
            <p className="text-xs text-slate-500 tabular-nums">
              Đã trả lời {answeredCount}/{activeExam.items.length}
              {flaggedCount > 0 ? ` · Đánh dấu ${flaggedCount}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
                isUrgent
                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-slate-200 bg-slate-50 text-slate-900'
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatDuration(secondsLeft)}
            </div>
            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Send className="h-4 w-4" />
              Nộp bài
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
          {/* Active Question Panel (zero hints / zero answers) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="font-mono text-slate-900 tabular-nums">
                  Câu {currentIdx + 1} / {activeExam.items.length}
                </span>
                {course && (
                  <span style={{ color: course.color }}>· {course.code}</span>
                )}
                <span className="text-slate-400">· {item.question.lessonTitle}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateResponse(item.question.id, (prev) => ({ ...prev, flagged: !prev.flagged }))
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  resp.flagged
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {resp.flagged ? 'Đã đánh dấu xem lại' : 'Đánh dấu xem lại'}
              </button>
            </div>

            <div className="mt-5">
              {item.question.type === 'multiple' && (
                <p className="mb-2 text-xs font-medium text-indigo-700">
                  Chọn tất cả các phương án đúng (câu hỏi nhiều đáp án)
                </p>
              )}
              <h2 className="text-base font-semibold leading-relaxed text-slate-900 sm:text-lg">
                {item.question.stem}
              </h2>

              {item.question.type === 'short' ? (
                <div className="mt-5 space-y-3">
                  <textarea
                    rows={5}
                    value={resp.shortText ?? ''}
                    onChange={(e) =>
                      updateResponse(item.question.id, (prev) => ({
                        ...prev,
                        shortText: e.target.value,
                      }))
                    }
                    placeholder="Nhập câu trả lời của bạn. Đáp án mẫu sẽ mở sau khi nộp bài."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                  <p className="text-xs text-slate-500">
                    Lưu ý: câu tự luận không tự chấm điểm từ khóa. Sau khi nộp bài bạn có thể đối chiếu đáp án mẫu.
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-2.5">
                  {item.shuffledOptions.map((opt, idx) => {
                    const selected = resp.selectedOptionIds.includes(opt.id);
                    const isMulti = item.question.type === 'multiple';
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          updateResponse(item.question.id, (prev) => {
                            if (isMulti) {
                              const next = prev.selectedOptionIds.includes(opt.id)
                                ? prev.selectedOptionIds.filter((id) => id !== opt.id)
                                : [...prev.selectedOptionIds, opt.id];
                              return { ...prev, selectedOptionIds: next };
                            }
                            return { ...prev, selectedOptionIds: [opt.id] };
                          });
                        }}
                        className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                          selected
                            ? 'border-slate-900 bg-slate-900/5 text-slate-900 ring-1 ring-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center font-mono text-xs font-bold ${
                            isMulti ? 'rounded-md' : 'rounded-full'
                          } ${
                            selected
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-300 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {formatOptionDisplayLabel(idx)}
                        </span>
                        <span className="leading-relaxed">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                disabled={currentIdx === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Câu trước
              </button>

              {currentIdx < activeExam.items.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(activeExam.items.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Câu tiếp
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                >
                  <Send className="h-4 w-4" />
                  Xem lại & Nộp bài
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Grid */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:sticky lg:top-36 lg:self-start">
            <h3 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
              Bảng câu hỏi
            </h3>
            <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-5">
              {activeExam.items.map((it, idx) => {
                const r = responses[it.question.id];
                const answered = isAnswered(it, r);
                const flagged = Boolean(r?.flagged);
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={it.question.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`relative h-9 rounded-lg border font-mono text-xs font-semibold tabular-nums transition ${
                      isCurrent
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : flagged
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : answered
                            ? 'border-teal-300 bg-teal-50 text-teal-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {idx + 1}
                    {flagged && !isCurrent && (
                      <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-slate-900" />
                <span>Đang xem</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-teal-300 bg-teal-50" />
                <span>Đã trả lời</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-amber-300 bg-amber-50" />
                <span>Đánh dấu xem lại</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-slate-200 bg-white" />
                <span>Chưa trả lời</span>
              </div>
            </div>
          </aside>
        </div>

        {/* Submit Confirmation Modal */}
        {confirmSubmitOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">Xác nhận nộp bài?</h3>
              <p className="mt-2 text-sm text-slate-600">
                Bạn đã trả lời <strong className="tabular-nums">{answeredCount}/{activeExam.items.length}</strong> câu.
                {activeExam.items.length - answeredCount > 0 && (
                  <>
                    {' '}Còn <strong className="text-amber-700 tabular-nums">{activeExam.items.length - answeredCount}</strong> câu chưa chọn đáp án.
                  </>
                )}
              </p>
              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Tiếp tục làm bài
                </button>
                <button
                  type="button"
                  onClick={() => finishExam(activeExam, responses)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Nộp bài ngay
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Result view
  if (stage === 'result' && activeExam && resultAttempt) {
    const questionLookup = new Map(activeExam.items.map((it) => [it.question.id, it]));
    const filteredAnswers = resultAttempt.answers.filter((ans) => {
      if (resultFilter === 'wrong') return !ans.skipped && !ans.isCorrect;
      if (resultFilter === 'skipped') return ans.skipped;
      if (resultFilter === 'flagged') return ans.flagged;
      return true;
    });

    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <span className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
                Kết quả bài thi
              </span>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">{resultAttempt.title}</h1>
              <p className="mt-1 text-sm text-slate-500 tabular-nums">
                Thời gian làm: {formatDuration(resultAttempt.durationSeconds)} / {resultAttempt.timeLimitMinutes} phút
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3 text-center">
                <div className="text-xs text-slate-500">Điểm số</div>
                <div className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {resultAttempt.scorePercent}%
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <div className="text-xs font-medium text-emerald-700">Đúng</div>
              <div className="mt-1 text-xl font-bold text-emerald-800 tabular-nums">
                {resultAttempt.correctCount}
              </div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5">
              <div className="text-xs font-medium text-rose-700">Sai</div>
              <div className="mt-1 text-xl font-bold text-rose-800 tabular-nums">
                {resultAttempt.wrongCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-600">Bỏ qua</div>
              <div className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                {resultAttempt.skippedCount}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
              <div className="text-xs font-medium text-amber-700">Đánh dấu</div>
              <div className="mt-1 text-xl font-bold text-amber-800 tabular-nums">
                {resultAttempt.answers.filter((a) => a.flagged).length}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={resetToSetup}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" />
              Làm đề khác
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Xem lịch sử thi
            </button>
          </div>
        </div>

        {/* Review filters */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', `Tất cả (${resultAttempt.totalQuestions})`],
              ['wrong', `Câu sai (${resultAttempt.wrongCount})`],
              ['skipped', `Bỏ qua (${resultAttempt.skippedCount})`],
              ['flagged', `Đánh dấu (${resultAttempt.answers.filter((a) => a.flagged).length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setResultFilter(key)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                resultFilter === key
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {filteredAnswers.map((ans, idx) => {
            const item = questionLookup.get(ans.questionId);
            if (!item) return null;
            const q = item.question;
            const course = courseMap.get(q.courseId);
            const orderedOptions = ans.shuffledOptionIds
              ? ans.shuffledOptionIds
                  .map((id) => q.options.find((o) => o.id === id))
                  .filter((o): o is NonNullable<typeof o> => Boolean(o))
              : q.options;

            return (
              <article
                key={ans.questionId}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      #{idx + 1} · {q.sourceNumber}
                    </span>
                    {course && (
                      <span className="font-semibold" style={{ color: course.color }}>
                        {course.code}
                      </span>
                    )}
                    <span className="text-slate-400">· {q.lessonTitle}</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 font-semibold">
                    {ans.skipped ? (
                      <span className="text-slate-500">Bỏ qua</span>
                    ) : ans.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span className="text-emerald-700">Đúng</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-rose-600" />
                        <span className="text-rose-700">Sai</span>
                      </>
                    )}
                  </div>
                </div>

                <h3 className="mt-2.5 text-sm font-semibold leading-relaxed text-slate-900 sm:text-base">
                  {q.stem}
                </h3>

                {q.type === 'short' ? (
                  <div className="mt-3 space-y-2 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <span className="font-semibold text-slate-700">Bài làm của bạn: </span>
                      <span className="text-slate-800">{ans.shortText || '(Chưa nhập)'}</span>
                    </div>
                    {q.sampleAnswer && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                        <span className="font-semibold text-emerald-800">Đáp án mẫu: </span>
                        <span className="text-emerald-900">{q.sampleAnswer}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 space-y-1.5 text-sm">
                    {orderedOptions.map((opt, optIdx) => {
                      const isCorrect = q.correctOptionIds.includes(opt.id);
                      const isSelected = ans.selectedOptionIds.includes(opt.id);
                      let cls = 'border-slate-200 bg-white text-slate-700';
                      if (isCorrect) cls = 'border-emerald-300 bg-emerald-50 text-emerald-900';
                      else if (isSelected && !isCorrect) cls = 'border-rose-300 bg-rose-50 text-rose-900';

                      return (
                        <div
                          key={opt.id}
                          className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 ${cls}`}
                        >
                          <span className="font-mono text-xs font-bold">
                            {formatOptionDisplayLabel(optIdx)}.
                          </span>
                          <span className="flex-1">{opt.text}</span>
                          {isCorrect && (
                            <span className="shrink-0 text-xs font-semibold text-emerald-700">
                              Đáp án đúng
                            </span>
                          )}
                          {isSelected && !isCorrect && (
                            <span className="shrink-0 text-xs font-semibold text-rose-700">
                              Bạn chọn
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.explanation && (
                  <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                    <span className="font-semibold text-slate-900">Giải thích: </span>
                    {q.explanation}
                  </div>
                )}

                {(q.verificationStatus === 'INCORRECT' || q.verificationStatus === 'REVIEW') && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <div>
                      <span className="font-semibold">
                        {q.verificationStatus === 'INCORRECT'
                          ? `Cảnh báo khóa nguồn (${q.sourceAnswerKey ? `nguồn ghi ${q.sourceAnswerKey}` : 'sai khóa'}): `
                          : 'Cần lưu ý kiểm chứng: '}
                      </span>
                      <span>{q.verificationNote}</span>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
}
