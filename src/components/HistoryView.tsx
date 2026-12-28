import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  History as HistoryIcon,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import type { Course, ExamAttempt, Question } from '../types/study';
import { formatDuration } from '../utils/quizLogic';

interface HistoryViewProps {
  courses: Course[];
  questions: Question[];
  examHistory: ExamAttempt[];
  onStartExam: () => void;
}

export function HistoryView({
  courses,
  questions,
  examHistory,
  onStartExam,
}: HistoryViewProps) {
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [activeAttempt, setActiveAttempt] = useState<ExamAttempt | null>(null);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const questionMap = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);

  const filteredHistory = useMemo(() => {
    return examHistory.filter((item) => {
      if (courseFilter === 'all') return true;
      if (courseFilter === 'mixed') return item.mode === 'mixed';
      return item.courseIds.includes(courseFilter);
    });
  }, [examHistory, courseFilter]);

  const stats = useMemo(() => {
    if (examHistory.length === 0) {
      return { count: 0, avgScore: 0, bestScore: 0 };
    }
    const total = examHistory.reduce((sum, a) => sum + a.scorePercent, 0);
    const best = Math.max(...examHistory.map((a) => a.scorePercent));
    return {
      count: examHistory.length,
      avgScore: Math.round(total / examHistory.length),
      bestScore: best,
    };
  }, [examHistory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lịch sử thi thử</h1>
          <p className="mt-1 text-sm text-slate-600">
            Xem lại điểm số, thời gian làm bài và chi tiết từng câu hỏi đã nộp.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartExam}
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Làm đề thi mới
        </button>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Tổng số lần thi</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.count}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Điểm trung bình</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.avgScore}%
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Điểm cao nhất</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {stats.bestScore}%
          </div>
        </div>
      </div>

      {/* Course filter */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setCourseFilter('all')}
          className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
            courseFilter === 'all'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Tất cả
        </button>
        <button
          type="button"
          onClick={() => setCourseFilter('mixed')}
          className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
            courseFilter === 'mixed'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Đề trộn
        </button>
        {courses.map((course) => (
          <button
            key={course.id}
            type="button"
            onClick={() => setCourseFilter(course.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
              courseFilter === course.id
                ? 'border-transparent text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            style={courseFilter === course.id ? { backgroundColor: course.color } : undefined}
          >
            {course.code}
          </button>
        ))}
      </div>

      {/* Attempts table/cards */}
      {filteredHistory.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <HistoryIcon className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium text-slate-700">
            Chưa có bài thi nào trong mục này.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Hãy bắt đầu một đề thi thử để lưu lại lịch sử và theo dõi tiến bộ.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="divide-y divide-slate-100">
            {filteredHistory.map((attempt) => {
              const submittedDate = new Date(attempt.submittedAt);
              const dateLabel = Number.isNaN(submittedDate.getTime())
                ? attempt.submittedAt
                : submittedDate.toLocaleString('vi-VN', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

              return (
                <div
                  key={attempt.id}
                  className="flex flex-col gap-3 p-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-700">
                        {attempt.mode === 'mixed' ? 'Đề trộn nhiều môn' : 'Đề đơn môn'}
                      </span>
                      <span>·</span>
                      <span>{dateLabel}</span>
                    </div>
                    <h2 className="mt-1 truncate text-sm font-bold text-slate-900 sm:text-base">
                      {attempt.title}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span className="text-emerald-700">Đúng: {attempt.correctCount}</span>
                      <span className="text-rose-700">Sai: {attempt.wrongCount}</span>
                      <span className="text-slate-500">Bỏ qua: {attempt.skippedCount}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {formatDuration(attempt.durationSeconds)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-start sm:self-center">
                    <div className="text-right">
                      <div
                        className={`font-mono text-2xl font-bold tabular-nums ${
                          attempt.scorePercent >= 80
                            ? 'text-emerald-700'
                            : attempt.scorePercent >= 50
                              ? 'text-amber-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {attempt.scorePercent}%
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveAttempt(attempt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Xem lại
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Slide-over Review Drawer */}
      {activeAttempt && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
          onClick={() => setActiveAttempt(null)}
        >
          <div
            className="animate-drawer-in flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Chi tiết bài làm</p>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900">{activeAttempt.title}</h2>
                <p className="mt-1 text-xs text-slate-600 tabular-nums">
                  Điểm {activeAttempt.scorePercent}% · Đúng {activeAttempt.correctCount}/
                  {activeAttempt.totalQuestions} · {formatDuration(activeAttempt.durationSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveAttempt(null)}
                aria-label="Đóng ngăn xem lại"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50 p-5">
              {activeAttempt.answers.map((ans, idx) => {
                const q = questionMap.get(ans.questionId);
                if (!q) {
                  return (
                    <div
                      key={ans.questionId}
                      className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500"
                    >
                      Câu #{idx + 1} ({ans.questionId}) không còn tồn tại trong ngân hàng câu hỏi hiện tại.
                    </div>
                  );
                }
                const course = courseMap.get(q.courseId);
                const selectedLabels = ans.selectedOptionIds
                  .map((id) => {
                    const opt = q.options.find((o) => o.id === id);
                    return opt ? `${id.toUpperCase()}. ${opt.text}` : id.toUpperCase();
                  })
                  .join(' | ');
                const correctLabels = q.correctOptionIds
                  .map((id) => {
                    const opt = q.options.find((o) => o.id === id);
                    return opt ? `${id.toUpperCase()}. ${opt.text}` : id.toUpperCase();
                  })
                  .join(' | ');

                return (
                  <article
                    key={ans.questionId}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-700 tabular-nums">
                        #{idx + 1} · {course?.code ?? q.courseId} · {q.sourceNumber}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        {ans.skipped ? (
                          <span className="text-slate-500">Bỏ qua</span>
                        ) : ans.isCorrect ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span className="text-emerald-700">Đúng</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5 text-rose-600" />
                            <span className="text-rose-700">Sai</span>
                          </>
                        )}
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-900">
                      {q.stem}
                    </p>

                    <div className="mt-3 space-y-1.5 text-xs">
                      {q.type === 'short' ? (
                        <>
                          <div className="rounded-lg bg-slate-50 px-3 py-2">
                            <span className="font-semibold text-slate-700">Bài làm: </span>
                            {ans.shortText || '(Chưa nhập)'}
                          </div>
                          {q.sampleAnswer && (
                            <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
                              <span className="font-semibold">Đáp án mẫu: </span>
                              {q.sampleAnswer}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
                            <span className="font-semibold">Bạn chọn: </span>
                            {selectedLabels || '(Bỏ qua)'}
                          </div>
                          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
                            <span className="font-semibold">Đáp án đúng: </span>
                            {correctLabels}
                          </div>
                        </>
                      )}
                    </div>

                    {q.explanation && (
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                        <span className="font-semibold text-slate-800">Giải thích: </span>
                        {q.explanation}
                      </p>
                    )}

                    {(q.verificationStatus === 'INCORRECT' || q.verificationStatus === 'REVIEW') && (
                      <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span>{q.verificationNote}</span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
