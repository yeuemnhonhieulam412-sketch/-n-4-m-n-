import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flag,
  Layers,
  Target,
  XCircle,
} from 'lucide-react';
import { AUDIT_REPORT, COURSE_COLOR_MAP } from '../data';
import type {
  AppView,
  Course,
  CourseId,
  ExamAttempt,
  Question,
  QuestionProgress,
  WrongQuestionRecord,
} from '../types/study';
import { computeCourseProgress } from '../utils/quizLogic';

interface DashboardViewProps {
  courses: Course[];
  questions: Question[];
  progressMap: Record<string, QuestionProgress>;
  wrongMap: Record<string, WrongQuestionRecord>;
  examHistory: ExamAttempt[];
  dailyGoal: number;
  onNavigate: (view: AppView) => void;
  onOpenLessons: (courseId: string) => void;
  onOpenPractice: (courseId?: string, verification?: 'all' | 'needs_attention') => void;
  onOpenExam: (courseId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  courses,
  questions,
  progressMap,
  wrongMap,
  examHistory,
  dailyGoal,
  onNavigate,
  onOpenLessons,
  onOpenPractice,
  onOpenExam,
}) => {
  const publishedCourses = useMemo(
    () => courses.filter((c) => c.published !== false),
    [courses],
  );
  const publishedQuestions = useMemo(
    () => questions.filter((q) => q.published),
    [questions],
  );

  const courseStats = useMemo(
    () =>
      publishedCourses.map((course) => ({
        course,
        stats: computeCourseProgress(course, publishedQuestions, progressMap, wrongMap),
      })),
    [publishedCourses, publishedQuestions, progressMap, wrongMap],
  );

  const overview = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    let answeredToday = 0;
    let totalAnswered = 0;
    let totalCorrect = 0;
    let totalFlagged = 0;

    for (const q of publishedQuestions) {
      const p = progressMap[q.id];
      const w = wrongMap[q.id];
      if (p && p.attempts > 0) {
        totalAnswered += 1;
        if (p.lastIsCorrect) totalCorrect += 1;
        if ((p.updatedAt || '').slice(0, 10) === todayKey) answeredToday += 1;
      }
      if (p?.flaggedUncertain || w?.flaggedUncertain) totalFlagged += 1;
    }

    const openWrong = Object.values(wrongMap).filter((w) => !w.mastered).length;
    const reviewCount = publishedQuestions.filter((q) => q.verificationStatus === 'REVIEW').length;
    const incorrectCount = publishedQuestions.filter((q) => q.verificationStatus === 'INCORRECT').length;
    const accuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
    const goalPercent = dailyGoal > 0 ? Math.min(100, Math.round((answeredToday / dailyGoal) * 100)) : 0;

    return {
      totalQuestions: publishedQuestions.length,
      answeredToday,
      totalAnswered,
      accuracy,
      openWrong,
      totalFlagged,
      reviewCount,
      incorrectCount,
      goalPercent,
    };
  }, [dailyGoal, progressMap, publishedQuestions, wrongMap]);

  const recentExams = examHistory.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Top welcome & daily goal strip */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Trung tâm ôn thi · {AUDIT_REPORT.totalLessons} bài học · {overview.totalQuestions} câu hỏi
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Sẵn sàng ôn tập hôm nay
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              Chọn môn học để ôn theo nhóm 4–8 câu, luyện câu sai, lật flashcard 3D hoặc thi thử bấm giờ như đề thật.
            </p>
          </div>

          <div className="w-full lg:w-80 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <Target className="h-4 w-4 text-teal-600" />
                Mục tiêu hôm nay
              </span>
              <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {overview.answeredToday}/{dailyGoal} câu
              </span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-300"
                style={{ width: `${overview.goalPercent}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span>{overview.goalPercent >= 100 ? 'Đã hoàn thành mục tiêu ngày!' : `Còn ${Math.max(0, dailyGoal - overview.answeredToday)} câu nữa`}</span>
              <span className="font-mono tabular-nums">{overview.goalPercent}%</span>
            </div>
          </div>
        </div>
      </section>

      {/* KPI Summary Grid */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Layers className="h-3.5 w-3.5 text-slate-400" />
            Tổng câu hỏi
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overview.totalQuestions}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Đã làm
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overview.totalAnswered}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Target className="h-3.5 w-3.5 text-blue-600" />
            Độ chính xác
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overview.accuracy}%
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('wrong')}
          className="rounded-xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-rose-300 hover:bg-rose-50/40 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-rose-700">
            <XCircle className="h-3.5 w-3.5" />
            Câu sai chưa vững
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-rose-700 tabular-nums">
            {overview.openWrong}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenPractice(undefined, 'all')}
          className="rounded-xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-amber-300 hover:bg-amber-50/40 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
            <Flag className="h-3.5 w-3.5" />
            Đánh dấu phân vân
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {overview.totalFlagged}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="rounded-xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-700">
            <ClipboardCheck className="h-3.5 w-3.5" />
            Bài thi đã nộp
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
            {examHistory.length}
          </p>
        </button>
      </section>

      {/* Source audit transparency callout */}
      <section className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div className="text-sm text-amber-950">
            <p className="font-semibold">
              Đối soát nguồn đề: {overview.incorrectCount} đáp án nguồn INF201 đã hiệu chỉnh · {overview.reviewCount} câu gắn cờ cần rà soát
            </p>
            <p className="mt-0.5 text-amber-900/80">
              Hệ thống giữ nguyên đáp án gốc của tài liệu (Q80 A→D, Q105 A→C, Q109 A→B, Q221 A→B, Q222 D→C) và ghi rõ lý do đối chiếu để bạn không học nhầm.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenPractice(undefined, 'needs_attention')}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-amber-800"
        >
          Xem {overview.incorrectCount + overview.reviewCount} câu lưu ý
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* 4 Subject Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">4 môn ôn thi trọng tâm</h2>
          <button
            type="button"
            onClick={() => onNavigate('memory')}
            className="text-sm font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
          >
            Xem tóm tắt & flashcard
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {courseStats.map(({ course, stats }) => {
            const palette = COURSE_COLOR_MAP[course.id as CourseId];
            const accent = course.color || palette?.color || '#334155';
            const softBg = course.softBg || palette?.softBg || '#F1F5F9';

            return (
              <article
                key={course.id}
                className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold"
                      style={{ backgroundColor: softBg, color: accent }}
                    >
                      {course.code}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{course.name}</h3>
                      <p className="text-xs text-slate-500">
                        {course.lessonCount} bài · {stats.totalQuestions} câu hỏi · Đề chuẩn {course.defaultExamCount} câu/{course.defaultExamMinutes}p
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: accent }}>
                    {stats.completionPercent}%
                  </span>
                </div>

                <p className="mt-3 text-sm text-slate-600 line-clamp-2">{course.subtitle}</p>

                {/* Progress bar */}
                <div className="mt-4 space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${stats.completionPercent}%`, backgroundColor: accent }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums">
                    <span>Đã làm: <strong className="text-slate-800 font-mono">{stats.answeredCount}/{stats.totalQuestions}</strong></span>
                    <span>Đúng: <strong className="text-slate-800 font-mono">{stats.accuracyPercent}%</strong></span>
                    {stats.wrongOpenCount > 0 && (
                      <span className="text-rose-700">Sai chưa vững: <strong className="font-mono">{stats.wrongOpenCount}</strong></span>
                    )}
                    {(stats.reviewCount > 0 || stats.incorrectSourceCount > 0) && (
                      <span className="text-amber-700">
                        Cần lưu ý: <strong className="font-mono">{stats.reviewCount + stats.incorrectSourceCount}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick actions */}
                <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => onOpenLessons(course.id)}
                    className="inline-flex flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90"
                    style={{ backgroundColor: accent }}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Học theo bài
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPractice(course.id)}
                    className="inline-flex flex-1 min-w-[100px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Luyện câu
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenExam(course.id)}
                    className="inline-flex flex-1 min-w-[100px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Thi thử
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent exam history snippet */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Lần thi thử gần đây</h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
          >
            Xem tất cả ({examHistory.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentExams.length === 0 ? (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center">
            <p className="text-sm text-slate-600">
              Bạn chưa làm bài thi thử nào. Bắt đầu một đề ngắn hoặc đề chuẩn từng môn để đo sức nhé.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('exam')}
              className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Vào phòng thi thử
            </button>
          </div>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {recentExams.map((attempt) => (
              <div
                key={attempt.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{attempt.title}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(attempt.submittedAt).toLocaleString('vi-VN')} · {attempt.correctCount}/{attempt.totalQuestions} đúng
                  </p>
                </div>
                <span
                  className={`font-mono text-sm font-bold tabular-nums ${
                    attempt.scorePercent >= 80
                      ? 'text-emerald-700'
                      : attempt.scorePercent >= 50
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}
                >
                  {attempt.scorePercent}%
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
