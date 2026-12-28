import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  Flag,
  RotateCcw,
  Search,
  Shuffle,
  XCircle,
} from 'lucide-react';
import type {
  Course,
  Lesson,
  Question,
  QuestionProgress,
  QuestionType,
  UserNote,
  VerificationStatus,
  WrongQuestionRecord,
} from '../types/study';
import { filterQuestions } from '../utils/quizLogic';
import { QuestionCard } from './QuestionCard';

interface PracticeViewProps {
  courses: Course[];
  lessons: Lesson[];
  questions: Question[];
  progressMap: Record<string, QuestionProgress>;
  wrongMap: Record<string, WrongQuestionRecord>;
  notesMap: Record<string, UserNote>;
  initialCourseId?: string;
  initialVerification?: VerificationStatus | 'all' | 'needs_attention';
  onRecordAnswer: (params: {
    question: Question;
    selectedOptionIds: string[];
    isCorrect: boolean;
    selfScore?: 'correct' | 'wrong';
  }) => void;
  onToggleFlag: (question: Question) => void;
  onSaveNote: (question: Question, content: string) => void;
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  courses,
  lessons,
  questions,
  progressMap,
  wrongMap,
  notesMap,
  initialCourseId,
  initialVerification,
  onRecordAnswer,
  onToggleFlag,
  onSaveNote,
}) => {
  const [search, setSearch] = useState('');
  const [courseId, setCourseId] = useState<string>(initialCourseId || 'all');
  const [chapterId, setChapterId] = useState<string>('all');
  const [lessonId, setLessonId] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<QuestionType | 'all'>('all');
  const [stateFilter, setStateFilter] = useState<'all' | 'unanswered' | 'correct' | 'wrong' | 'flagged'>('all');
  const [verificationFilter, setVerificationFilter] = useState<VerificationStatus | 'all' | 'needs_attention'>(
    initialVerification || 'all',
  );
  const [shuffleChoices, setShuffleChoices] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (initialCourseId) setCourseId(initialCourseId);
  }, [initialCourseId]);

  useEffect(() => {
    if (initialVerification) setVerificationFilter(initialVerification);
  }, [initialVerification]);

  const publishedCourses = useMemo(
    () => courses.filter((c) => c.published !== false),
    [courses],
  );

  const chapterOptions = useMemo(() => {
    const filteredLessons =
      courseId === 'all' ? lessons : lessons.filter((l) => l.courseId === courseId);
    const map = new Map<string, string>();
    for (const l of filteredLessons) {
      if (l.published !== false) map.set(l.chapterId, l.chapterName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [courseId, lessons]);

  const lessonOptions = useMemo(() => {
    return lessons
      .filter((l) => {
        if (l.published === false) return false;
        if (courseId !== 'all' && l.courseId !== courseId) return false;
        if (chapterId !== 'all' && l.chapterId !== chapterId) return false;
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [chapterId, courseId, lessons]);

  const filteredQuestions = useMemo(
    () =>
      filterQuestions(
        questions,
        {
          search,
          courseId,
          chapterId,
          lessonId,
          type: typeFilter,
          state: stateFilter,
          verificationStatus: verificationFilter,
          includeUnpublished: false,
        },
        progressMap,
        wrongMap,
      ),
    [chapterId, courseId, lessonId, progressMap, questions, search, stateFilter, typeFilter, verificationFilter, wrongMap],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [search, courseId, chapterId, lessonId, typeFilter, stateFilter, verificationFilter]);

  const safeIndex = Math.min(activeIndex, Math.max(0, filteredQuestions.length - 1));
  const activeQuestion = filteredQuestions[safeIndex];

  const resetFilters = () => {
    setSearch('');
    setCourseId('all');
    setChapterId('all');
    setLessonId('all');
    setTypeFilter('all');
    setStateFilter('all');
    setVerificationFilter('all');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Luyện câu hỏi</h1>
          <p className="mt-1 text-sm text-slate-600">
            Tìm kiếm không dấu, lọc sâu theo môn/chương/bài, trạng thái làm bài và cờ kiểm chứng nguồn đề.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShuffleChoices((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              shuffleChoices
                ? 'border-blue-300 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Shuffle className="h-3.5 w-3.5" />
            Trộn đáp án
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Xóa lọc
          </button>
        </div>
      </div>

      {/* Filters panel */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm câu hỏi, từ khóa, lệnh CMD, ngữ pháp... (hỗ trợ gõ không dấu)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <select
            aria-label="Lọc theo môn học"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setChapterId('all');
              setLessonId('all');
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="all">Tất cả môn học</option>
            {publishedCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} – {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo chương"
            value={chapterId}
            onChange={(e) => {
              setChapterId(e.target.value);
              setLessonId('all');
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="all">Tất cả chương</option>
            {chapterOptions.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo bài học"
            value={lessonId}
            onChange={(e) => setLessonId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="all">Tất cả bài học</option>
            {lessonOptions.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo dạng câu"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as QuestionType | 'all')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="all">Mọi dạng câu</option>
            <option value="single">Chọn 1 đáp án</option>
            <option value="multiple">Chọn nhiều đáp án</option>
            <option value="short">Trả lời ngắn / tự luận</option>
          </select>

          <select
            aria-label="Lọc theo trạng thái"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as typeof stateFilter)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="unanswered">Chưa làm</option>
            <option value="correct">Đang làm đúng</option>
            <option value="wrong">Đang sai / cần ôn</option>
            <option value="flagged">Đánh dấu phân vân</option>
          </select>

          <select
            aria-label="Lọc theo kiểm chứng"
            value={verificationFilter}
            onChange={(e) => setVerificationFilter(e.target.value as typeof verificationFilter)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="all">Mọi mức kiểm chứng</option>
            <option value="needs_attention">Cần lưu ý (REVIEW + INCORRECT)</option>
            <option value="INCORRECT">Đáp án nguồn sai (INCORRECT)</option>
            <option value="REVIEW">Cần rà soát (REVIEW)</option>
            <option value="VERIFIED">Đã xác minh (VERIFIED)</option>
            <option value="PROBABLE">Theo tài liệu (PROBABLE)</option>
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5" />
            Tìm thấy <strong className="font-mono text-slate-900 tabular-nums">{filteredQuestions.length}</strong> câu hỏi phù hợp
          </span>
          {filteredQuestions.length > 0 && (
            <span className="font-mono tabular-nums">
              Đang xem {safeIndex + 1}/{filteredQuestions.length}
            </span>
          )}
        </div>
      </section>

      {filteredQuestions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">Không tìm thấy câu hỏi nào khớp bộ lọc hiện tại.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Đặt lại tất cả bộ lọc
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_320px]">
          <div className="min-w-0">
            {activeQuestion && (
              <QuestionCard
                question={activeQuestion}
                indexLabel={`${safeIndex + 1}/${filteredQuestions.length} · ${activeQuestion.courseId.toUpperCase()} · ${activeQuestion.sourceNumber}`}
                shuffleChoices={shuffleChoices}
                isFlagged={Boolean(
                  progressMap[activeQuestion.id]?.flaggedUncertain ||
                    wrongMap[activeQuestion.id]?.flaggedUncertain,
                )}
                savedNote={
                  notesMap[`q-${activeQuestion.id}`]?.content ||
                  wrongMap[activeQuestion.id]?.note ||
                  ''
                }
                onSubmitAnswer={(payload) => onRecordAnswer({ question: activeQuestion, ...payload })}
                onToggleFlag={() => onToggleFlag(activeQuestion)}
                onSaveNote={(content) => onSaveNote(activeQuestion, content)}
                onPrev={() => setActiveIndex((i) => Math.max(0, i - 1))}
                onNext={() => setActiveIndex((i) => Math.min(filteredQuestions.length - 1, i + 1))}
                hasPrev={safeIndex > 0}
                hasNext={safeIndex < filteredQuestions.length - 1}
                enableKeyboardShortcuts
              />
            )}
          </div>

          {/* Jumpable question list */}
          <aside className="rounded-2xl border border-slate-200/80 bg-white p-3 xl:max-h-[700px] xl:overflow-y-auto">
            <p className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Danh sách câu ({filteredQuestions.length})
            </p>
            <div className="space-y-1 max-h-80 xl:max-h-none overflow-y-auto pr-1">
              {filteredQuestions.slice(0, 200).map((q, idx) => {
                const isActive = idx === safeIndex;
                const p = progressMap[q.id];
                const w = wrongMap[q.id];
                const isFlagged = Boolean(p?.flaggedUncertain || w?.flaggedUncertain);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0 font-mono text-[11px] opacity-70 tabular-nums">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {q.courseId.toUpperCase()} · {q.sourceNumber}
                      </p>
                      <p className={`truncate text-[11px] ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                        {q.stem}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 pt-0.5">
                      {q.verificationStatus === 'INCORRECT' && (
                        <AlertTriangle className={`h-3.5 w-3.5 ${isActive ? 'text-amber-300' : 'text-rose-600'}`} />
                      )}
                      {q.verificationStatus === 'REVIEW' && (
                        <AlertTriangle className={`h-3.5 w-3.5 ${isActive ? 'text-amber-300' : 'text-amber-600'}`} />
                      )}
                      {isFlagged && (
                        <Flag className={`h-3.5 w-3.5 ${isActive ? 'text-amber-300' : 'text-amber-600'}`} />
                      )}
                      {p && p.attempts > 0 && (
                        p.lastIsCorrect ? (
                          <CheckCircle2 className={`h-3.5 w-3.5 ${isActive ? 'text-emerald-300' : 'text-emerald-600'}`} />
                        ) : (
                          <XCircle className={`h-3.5 w-3.5 ${isActive ? 'text-rose-300' : 'text-rose-600'}`} />
                        )
                      )}
                    </div>
                  </button>
                );
              })}
              {filteredQuestions.length > 200 && (
                <p className="px-2.5 py-2 text-[11px] text-slate-500">
                  Đang hiển thị 200 mục đầu. Hãy thu hẹp bộ lọc để nhảy nhanh hơn.
                </p>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
