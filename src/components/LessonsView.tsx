import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Shuffle,
  XCircle,
} from 'lucide-react';
import type {
  Course,
  Lesson,
  Question,
  QuestionProgress,
  UserNote,
  WrongQuestionRecord,
} from '../types/study';
import { batchQuestions } from '../utils/quizLogic';
import { QuestionCard } from './QuestionCard';

interface LessonsViewProps {
  courses: Course[];
  lessons: Lesson[];
  questions: Question[];
  progressMap: Record<string, QuestionProgress>;
  wrongMap: Record<string, WrongQuestionRecord>;
  notesMap: Record<string, UserNote>;
  initialCourseId?: string;
  onRecordAnswer: (params: {
    question: Question;
    selectedOptionIds: string[];
    isCorrect: boolean;
    selfScore?: 'correct' | 'wrong';
  }) => void;
  onToggleFlag: (question: Question) => void;
  onSaveNote: (question: Question, content: string) => void;
}

export const LessonsView: React.FC<LessonsViewProps> = ({
  courses,
  lessons,
  questions,
  progressMap,
  wrongMap,
  notesMap,
  initialCourseId,
  onRecordAnswer,
  onToggleFlag,
  onSaveNote,
}) => {
  const publishedCourses = useMemo(
    () => courses.filter((c) => c.published !== false),
    [courses],
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    initialCourseId && publishedCourses.some((c) => c.id === initialCourseId)
      ? initialCourseId
      : publishedCourses[0]?.id || 'tec201',
  );
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [batchSize, setBatchSize] = useState<number>(6);
  const [batchIndex, setBatchIndex] = useState<number>(0);
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [shuffleChoices, setShuffleChoices] = useState<boolean>(false);
  const [sessionMode, setSessionMode] = useState<'normal' | 'wrongRetry'>('normal');
  const [sessionResults, setSessionResults] = useState<Record<string, boolean>>({});
  const [showBatchSummary, setShowBatchSummary] = useState<boolean>(false);

  const selectedCourse = useMemo(
    () => publishedCourses.find((c) => c.id === selectedCourseId) || publishedCourses[0],
    [publishedCourses, selectedCourseId],
  );

  const courseLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.courseId === selectedCourseId && l.published !== false)
        .sort((a, b) => a.order - b.order),
    [lessons, selectedCourseId],
  );

  const chapters = useMemo(() => {
    const groups: { chapterId: string; chapterName: string; items: Lesson[] }[] = [];
    for (const lesson of courseLessons) {
      let existing = groups.find((g) => g.chapterId === lesson.chapterId);
      if (!existing) {
        existing = {
          chapterId: lesson.chapterId,
          chapterName: lesson.chapterName,
          items: [],
        };
        groups.push(existing);
      }
      existing.items.push(lesson);
    }
    return groups;
  }, [courseLessons]);

  const activeLesson = useMemo(
    () => courseLessons.find((l) => l.id === activeLessonId) || null,
    [activeLessonId, courseLessons],
  );

  const lessonQuestions = useMemo(
    () =>
      activeLesson
        ? questions
            .filter((q) => q.lessonId === activeLesson.id && q.published)
            .sort((a, b) => a.order - b.order)
        : [],
    [activeLesson, questions],
  );

  const wrongInLesson = useMemo(
    () =>
      lessonQuestions.filter((q) => {
        const w = wrongMap[q.id];
        return (w && !w.mastered) || sessionResults[q.id] === false;
      }),
    [lessonQuestions, sessionResults, wrongMap],
  );

  const batches = useMemo(() => {
    if (sessionMode === 'wrongRetry') {
      return wrongInLesson.length > 0 ? [wrongInLesson] : [];
    }
    return batchQuestions(lessonQuestions, batchSize);
  }, [batchSize, lessonQuestions, sessionMode, wrongInLesson]);

  const currentBatch = batches[batchIndex] || [];
  const currentQuestion = currentBatch[questionIndex];

  const startLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setBatchIndex(0);
    setQuestionIndex(0);
    setSessionMode('normal');
    setSessionResults({});
    setShowBatchSummary(false);
  };

  const exitLesson = () => {
    setActiveLessonId(null);
    setShowBatchSummary(false);
    setSessionMode('normal');
  };

  const handleBatchSizeChange = (nextSize: number) => {
    setBatchSize(nextSize);
    setBatchIndex(0);
    setQuestionIndex(0);
    setShowBatchSummary(false);
  };

  const handleAnswer = (payload: {
    selectedOptionIds: string[];
    isCorrect: boolean;
    selfScore?: 'correct' | 'wrong';
  }) => {
    if (!currentQuestion) return;
    onRecordAnswer({ question: currentQuestion, ...payload });
    setSessionResults((prev) => ({ ...prev, [currentQuestion.id]: payload.isCorrect }));
  };

  const handleNext = () => {
    if (questionIndex < currentBatch.length - 1) {
      setQuestionIndex((i) => i + 1);
    } else {
      setShowBatchSummary(true);
    }
  };

  const handlePrev = () => {
    if (questionIndex > 0) setQuestionIndex((i) => i - 1);
  };

  const startNextBatch = () => {
    if (batchIndex < batches.length - 1) {
      setBatchIndex((b) => b + 1);
      setQuestionIndex(0);
      setShowBatchSummary(false);
    }
  };

  const retryWrongInLesson = () => {
    setSessionMode('wrongRetry');
    setBatchIndex(0);
    setQuestionIndex(0);
    setShowBatchSummary(false);
  };

  // Focused single-question lesson mode
  if (activeLesson) {
    const batchCorrectCount = currentBatch.filter((q) => sessionResults[q.id] === true).length;
    const batchWrongCount = currentBatch.filter((q) => sessionResults[q.id] === false).length;
    const hasNextBatch = sessionMode === 'normal' && batchIndex < batches.length - 1;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={exitLesson}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Danh sách bài
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{activeLesson.title}</p>
              <p className="truncate text-xs text-slate-500">
                {sessionMode === 'wrongRetry'
                  ? `Ôn lại câu sai trong bài (${currentBatch.length} câu)`
                  : `Nhóm ${batchIndex + 1}/${Math.max(1, batches.length)} · ${currentBatch.length} câu trong nhóm`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sessionMode === 'normal' && (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                Cỡ nhóm:
                <select
                  value={batchSize}
                  onChange={(e) => handleBatchSizeChange(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                >
                  {[4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} câu
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              onClick={() => setShuffleChoices((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                shuffleChoices
                  ? 'border-blue-300 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
              Trộn đáp án
            </button>
          </div>
        </div>

        {/* Batch dots indicator */}
        {currentBatch.length > 0 && !showBatchSummary && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {currentBatch.map((q, idx) => {
              const r = sessionResults[q.id];
              const isCurrent = idx === questionIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQuestionIndex(idx)}
                  className={`h-8 min-w-8 rounded-lg px-2 font-mono text-xs font-semibold transition ${
                    isCurrent
                      ? 'bg-slate-900 text-white'
                      : r === true
                        ? 'bg-emerald-100 text-emerald-800'
                        : r === false
                          ? 'bg-rose-100 text-rose-800'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        )}

        {showBatchSummary ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {sessionMode === 'wrongRetry' ? 'Hoàn thành ôn câu sai' : `Tổng kết nhóm ${batchIndex + 1}/${batches.length}`}
              </p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900">{activeLesson.title}</h2>
            </div>

            <div className="mx-auto grid max-w-md grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Trong nhóm</p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {currentBatch.length}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="text-xs text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Đúng
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                  {batchCorrectCount}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50 p-3">
                <p className="text-xs text-rose-700 inline-flex items-center gap-1">
                  <XCircle className="h-3.5 w-3.5" /> Sai
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-rose-700 tabular-nums">
                  {batchWrongCount}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {hasNextBatch && (
                <button
                  type="button"
                  onClick={startNextBatch}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Nhóm tiếp theo ({batches[batchIndex + 1].length} câu)
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              {wrongInLesson.length > 0 && (
                <button
                  type="button"
                  onClick={retryWrongInLesson}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  <RotateCcw className="h-4 w-4" />
                  Làm lại câu sai trong bài ({wrongInLesson.length})
                </button>
              )}
              <button
                type="button"
                onClick={exitLesson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Quay lại danh sách bài
              </button>
            </div>
          </div>
        ) : currentQuestion ? (
          <QuestionCard
            question={currentQuestion}
            indexLabel={`Câu ${questionIndex + 1}/${currentBatch.length} · ${currentQuestion.sourceNumber}`}
            shuffleChoices={shuffleChoices}
            isFlagged={Boolean(
              progressMap[currentQuestion.id]?.flaggedUncertain ||
                wrongMap[currentQuestion.id]?.flaggedUncertain,
            )}
            savedNote={notesMap[`q-${currentQuestion.id}`]?.content || wrongMap[currentQuestion.id]?.note || ''}
            onSubmitAnswer={handleAnswer}
            onToggleFlag={() => onToggleFlag(currentQuestion)}
            onSaveNote={(content) => onSaveNote(currentQuestion, content)}
            onPrev={handlePrev}
            onNext={handleNext}
            hasPrev={questionIndex > 0}
            hasNext
            nextLabel={
              questionIndex === currentBatch.length - 1 ? 'Xem tổng kết nhóm' : 'Câu tiếp theo'
            }
            enableKeyboardShortcuts
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">Không có câu hỏi nào trong nhóm này.</p>
            <button
              type="button"
              onClick={exitLesson}
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Quay lại danh sách bài
            </button>
          </div>
        )}
      </div>
    );
  }

  // Lesson directory view
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Học theo bài</h1>
          <p className="mt-1 text-sm text-slate-600">
            Mỗi bài được chia thành các nhóm nhỏ 4–8 câu để tập trung cao độ, không lộ đáp án trước khi chọn.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600">
          Cỡ nhóm mặc định:
          <select
            value={batchSize}
            onChange={(e) => setBatchSize(Number(e.target.value))}
            className="font-semibold text-slate-900 bg-transparent focus:outline-none"
          >
            {[4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n} câu/nhóm
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Subject tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {publishedCourses.map((course) => {
          const active = course.id === selectedCourseId;
          return (
            <button
              key={course.id}
              type="button"
              onClick={() => {
                setSelectedCourseId(course.id);
                setActiveLessonId(null);
              }}
              className={`shrink-0 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                active
                  ? 'border-transparent text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              style={active ? { backgroundColor: course.color } : undefined}
            >
              <span className="font-mono mr-1.5 text-xs">{course.code}</span>
              {course.name}
            </button>
          );
        })}
      </div>

      {/* Chapters & lesson cards */}
      <div className="space-y-6">
        {chapters.map((chapter) => (
          <section key={chapter.chapterId} className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              {chapter.chapterName}
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {chapter.items.map((lesson) => {
                const lqs = questions.filter((q) => q.lessonId === lesson.id && q.published);
                const answered = lqs.filter((q) => (progressMap[q.id]?.attempts ?? 0) > 0).length;
                const correct = lqs.filter((q) => progressMap[q.id]?.lastIsCorrect).length;
                const wrongOpen = lqs.filter((q) => wrongMap[q.id] && !wrongMap[q.id].mastered).length;
                const pct = lqs.length > 0 ? Math.round((answered / lqs.length) * 100) : 0;

                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => startLesson(lesson.id)}
                    className="flex flex-col rounded-xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-slate-300 hover:shadow-xs focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <BookOpen
                          className="mt-0.5 h-4 w-4 shrink-0"
                          style={{ color: selectedCourse?.color || '#334155' }}
                        />
                        <h3 className="text-sm font-bold text-slate-900">{lesson.title}</h3>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        {lqs.length} câu
                      </span>
                    </div>

                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: selectedCourse?.color || '#334155',
                        }}
                      />
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                      <span>
                        Đã làm {answered}/{lqs.length} · Đúng {correct}
                      </span>
                      {wrongOpen > 0 ? (
                        <span className="font-semibold text-rose-700">{wrongOpen} câu sai</span>
                      ) : (
                        <span className="font-semibold" style={{ color: selectedCourse?.color }}>
                          Bắt đầu →
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
