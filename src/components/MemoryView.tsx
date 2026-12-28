import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Search,
  Shuffle,
  XCircle,
} from 'lucide-react';
import type { Course, Flashcard, FlashcardProgress, SummarySection } from '../types/study';
import { normalizeVietnamese, shuffleArray } from '../utils/quizLogic';

interface MemoryViewProps {
  courses: Course[];
  summaries: SummarySection[];
  flashcards: Flashcard[];
  flashcardStatusMap: Record<string, FlashcardProgress>;
  onSetFlashcardStatus: (cardId: string, status: 'known' | 'learning') => void;
}

type MemoryMode = 'summary' | 'flashcard';
type CardFilter = 'all' | 'learning' | 'known';

export function MemoryView({
  courses,
  summaries,
  flashcards,
  flashcardStatusMap,
  onSetFlashcardStatus,
}: MemoryViewProps) {
  const [mode, setMode] = useState<MemoryMode>('summary');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const filteredSummaries = useMemo(() => {
    const q = search.trim() ? normalizeVietnamese(search) : '';
    return summaries.filter((s) => {
      if (selectedCourseId !== 'all' && s.courseId !== selectedCourseId) return false;
      if (!q) return true;
      const haystack = normalizeVietnamese(
        [s.title, s.subtitle ?? '', s.mnemonic ?? '', ...s.bullets].join(' '),
      );
      return haystack.includes(q);
    });
  }, [summaries, selectedCourseId, search]);

  const filteredCards = useMemo(() => {
    const q = search.trim() ? normalizeVietnamese(search) : '';
    const base = flashcards.filter((c) => {
      if (selectedCourseId !== 'all' && c.courseId !== selectedCourseId) return false;
      const status = flashcardStatusMap[c.id]?.status ?? 'new';
      if (cardFilter === 'known' && status !== 'known') return false;
      if (cardFilter === 'learning' && status === 'known') return false;
      if (!q) return true;
      return normalizeVietnamese(`${c.topic} ${c.front} ${c.back} ${c.hint ?? ''}`).includes(q);
    });

    if (!shuffledOrder) return base;
    const orderRank = new Map(shuffledOrder.map((id, idx) => [id, idx]));
    return [...base].sort((a, b) => (orderRank.get(a.id) ?? 9999) - (orderRank.get(b.id) ?? 9999));
  }, [flashcards, selectedCourseId, cardFilter, search, flashcardStatusMap, shuffledOrder]);

  const cardStats = useMemo(() => {
    const pool =
      selectedCourseId === 'all'
        ? flashcards
        : flashcards.filter((c) => c.courseId === selectedCourseId);
    const known = pool.filter((c) => flashcardStatusMap[c.id]?.status === 'known').length;
    return {
      total: pool.length,
      known,
      remaining: Math.max(0, pool.length - known),
    };
  }, [flashcards, selectedCourseId, flashcardStatusMap]);

  const safeIndex = filteredCards.length > 0 ? Math.min(cardIndex, filteredCards.length - 1) : 0;
  const currentCard = filteredCards[safeIndex];
  const currentStatus = currentCard ? flashcardStatusMap[currentCard.id]?.status ?? 'new' : 'new';

  const handleSelectCourse = (courseId: string) => {
    setSelectedCourseId(courseId);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
    setShuffledOrder(null);
  };

  const handleChangeFilter = (next: CardFilter) => {
    setCardFilter(next);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
  };

  const handleStep = (delta: number) => {
    if (filteredCards.length === 0) return;
    setCardIndex((prev) => (prev + delta + filteredCards.length) % filteredCards.length);
    setFlipped(false);
    setShowHint(false);
  };

  const handleShuffle = () => {
    const ids = shuffleArray(filteredCards.map((c) => c.id));
    setShuffledOrder(ids);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
  };

  const handleMarkCard = (status: 'known' | 'learning') => {
    if (!currentCard) return;
    onSetFlashcardStatus(currentCard.id, status);
    setFlipped(false);
    setShowHint(false);
    if (filteredCards.length > 1) {
      setCardIndex((prev) => (prev + 1 >= filteredCards.length ? 0 : prev + 1));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ghi nhớ & Flashcards</h1>
          <p className="mt-1 text-sm text-slate-600">
            Tóm tắt trọng tâm, mẹo nhớ và thẻ lật 3D giúp củng cố kiến thức trước khi luyện đề.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setMode('summary')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              mode === 'summary'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Tóm tắt trọng tâm
          </button>
          <button
            type="button"
            onClick={() => setMode('flashcard')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              mode === 'flashcard'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Layers className="h-4 w-4" />
            Flashcards 3D
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSelectCourse('all')}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
              selectedCourseId === 'all'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Tất cả môn
          </button>
          {courses.map((course) => {
            const active = selectedCourseId === course.id;
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => handleSelectCourse(course.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'border-transparent text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
                style={active ? { backgroundColor: course.color } : undefined}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: active ? '#FFFFFF' : course.color }}
                />
                {course.code}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCardIndex(0);
              setFlipped(false);
            }}
            placeholder={mode === 'summary' ? 'Tìm kiến thức, mẹo nhớ...' : 'Tìm thuật ngữ flashcard...'}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {mode === 'summary' ? (
        filteredSummaries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              Không tìm thấy mục tóm tắt phù hợp bộ lọc hiện tại.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {filteredSummaries.map((section) => {
              const course = courseMap.get(section.courseId);
              return (
                <article
                  key={section.id}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      {course && (
                        <span
                          className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase"
                          style={{ color: course.color }}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: course.color }}
                          />
                          {course.code} · {course.name}
                        </span>
                      )}
                      <h2 className="mt-1 text-base font-bold text-slate-900">{section.title}</h2>
                      {section.subtitle && (
                        <p className="mt-0.5 text-xs text-slate-500">{section.subtitle}</p>
                      )}
                    </div>
                  </div>

                  {section.bullets.length > 0 && (
                    <ul className="mt-4 space-y-2 text-sm leading-relaxed text-slate-700">
                      {section.bullets.map((bullet, idx) => (
                        <li key={idx} className="flex gap-2.5">
                          <span
                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: course?.color ?? '#475569' }}
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {section.table && section.table.headers.length > 0 && (
                    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-50">
                          <tr>
                            {section.table.headers.map((header, idx) => (
                              <th
                                key={idx}
                                className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap"
                              >
                                {header}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {section.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="px-3 py-2 align-top text-slate-700">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {section.mnemonic && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
                      <span className="font-semibold">Mẹo nhớ nhanh: </span>
                      <span>{section.mnemonic}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="mx-auto max-w-2xl space-y-5">
          {/* Stats & Filter bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-5 text-sm">
              <div>
                <span className="text-slate-500">Tổng thẻ: </span>
                <span className="font-bold text-slate-900 tabular-nums">{cardStats.total}</span>
              </div>
              <div>
                <span className="text-slate-500">Đã nhớ: </span>
                <span className="font-bold text-emerald-700 tabular-nums">{cardStats.known}</span>
              </div>
              <div>
                <span className="text-slate-500">Cần ôn: </span>
                <span className="font-bold text-amber-700 tabular-nums">{cardStats.remaining}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(
                  [
                    ['all', 'Tất cả'],
                    ['learning', 'Chưa nhớ'],
                    ['known', 'Đã nhớ'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleChangeFilter(key)}
                    className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                      cardFilter === key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleShuffle}
                disabled={filteredCards.length < 2}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Trộn thẻ
              </button>
            </div>
          </div>

          {!currentCard ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Layers className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                {cardFilter === 'learning'
                  ? 'Bạn đã đánh dấu nhớ tất cả flashcards trong nhóm này!'
                  : 'Không có thẻ flashcard nào khớp bộ lọc hiện tại.'}
              </p>
              {cardFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleChangeFilter('all')}
                  className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Xem lại tất cả thẻ
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span className="tabular-nums">
                  Thẻ {safeIndex + 1} / {filteredCards.length}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  {currentStatus === 'known' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Đã nhớ</span>
                    </>
                  ) : currentStatus === 'learning' ? (
                    <>
                      <XCircle className="h-3.5 w-3.5 text-amber-600" />
                      <span className="text-amber-700">Đang ôn lại</span>
                    </>
                  ) : (
                    <span>Chưa đánh giá</span>
                  )}
                </span>
              </div>

              {/* 3D Flip Card */}
              <div
                className="flashcard-scene cursor-pointer select-none"
                role="button"
                tabIndex={0}
                aria-label="Lật thẻ flashcard"
                onClick={() => setFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    setFlipped((f) => !f);
                  }
                }}
              >
                <div className={`flashcard-inner min-h-[300px] ${flipped ? 'is-flipped' : ''}`}>
                  {/* Front */}
                  <div className="flashcard-face absolute inset-0 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-semibold tracking-wide uppercase"
                        style={{ color: courseMap.get(currentCard.courseId)?.color ?? '#0F172A' }}
                      >
                        {courseMap.get(currentCard.courseId)?.code ?? currentCard.courseId} ·{' '}
                        {currentCard.topic}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                        <RotateCw className="h-3.5 w-3.5" />
                        Chạm để lật
                      </span>
                    </div>

                    <div className="my-6 text-center">
                      <p className="text-lg font-bold leading-snug text-slate-900 sm:text-xl">
                        {currentCard.front}
                      </p>
                      {showHint && currentCard.hint && (
                        <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
                          Gợi ý: {currentCard.hint}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-center">
                      <span className="text-xs text-slate-400">Nhấn vào thẻ để xem đáp án</span>
                    </div>
                  </div>

                  {/* Back */}
                  <div className="flashcard-face flashcard-back absolute inset-0 flex flex-col justify-between rounded-2xl border border-teal-200 bg-teal-50/40 p-6 shadow-sm sm:p-8">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wide text-teal-800 uppercase">
                        Đáp án & giải thích ngắn
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-teal-700">
                        <RotateCw className="h-3.5 w-3.5" />
                        Mặt trước
                      </span>
                    </div>

                    <div className="my-6 text-center">
                      <p className="whitespace-pre-line text-base font-medium leading-relaxed text-slate-900 sm:text-lg">
                        {currentCard.back}
                      </p>
                    </div>

                    <div className="text-center text-xs text-slate-500">
                      Tự đánh giá mức độ nhớ của bạn ở các nút phía dưới
                    </div>
                  </div>
                </div>
              </div>

              {!flipped && currentCard.hint && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowHint((h) => !h)}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-xs transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    {showHint ? 'Ẩn gợi ý' : 'Xem gợi ý'}
                  </button>
                </div>
              )}

              {/* Action buttons */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleMarkCard('learning')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 transition hover:bg-amber-100"
                >
                  <XCircle className="h-4 w-4" />
                  Chưa nhớ (ôn lại)
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkCard('known')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Đã nhớ
                </button>
              </div>

              {/* Prev/Next navigation */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  disabled={filteredCards.length < 2}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Thẻ trước
                </button>
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <RotateCw className="h-4 w-4" />
                  Lật thẻ
                </button>
                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  disabled={filteredCards.length < 2}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Thẻ tiếp
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
