import type {
  Course,
  Question,
  QuestionOption,
  QuestionProgress,
  QuestionType,
  VerificationStatus,
  WrongQuestionRecord,
} from '../types/study';

export type SeededRandom = () => number;

/**
 * Fisher-Yates shuffle returning a new array without mutating the source.
 */
export function shuffleArray<T>(items: readonly T[], rng: SeededRandom = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Shuffles answer options while keeping every option's canonical `id` intact
 * so grading always compares against `question.correctOptionIds`.
 */
export function shuffleOptions(
  options: readonly QuestionOption[],
  rng: SeededRandom = Math.random,
): QuestionOption[] {
  return shuffleArray(options, rng);
}

export interface GradeResult {
  isCorrect: boolean;
  skipped: boolean;
  normalizedSelectedIds: string[];
  normalizedCorrectIds: string[];
}

/**
 * Grades single-choice, multiple-choice (exact set equality), and short/essay
 * self-assessed answers.
 */
export function gradeQuestionAnswer(
  question: Pick<Question, 'type' | 'correctOptionIds'>,
  selectedOptionIds: readonly string[],
  selfScore?: 'correct' | 'wrong',
): GradeResult {
  const normalizedCorrectIds = Array.from(
    new Set(question.correctOptionIds.map((id) => id.trim().toLowerCase())),
  ).sort();
  const normalizedSelectedIds = Array.from(
    new Set(selectedOptionIds.map((id) => id.trim().toLowerCase())),
  ).sort();

  if (question.type === 'short') {
    if (!selfScore) {
      return {
        isCorrect: false,
        skipped: true,
        normalizedSelectedIds: [],
        normalizedCorrectIds,
      };
    }
    return {
      isCorrect: selfScore === 'correct',
      skipped: false,
      normalizedSelectedIds: [],
      normalizedCorrectIds,
    };
  }

  if (normalizedSelectedIds.length === 0) {
    return {
      isCorrect: false,
      skipped: true,
      normalizedSelectedIds,
      normalizedCorrectIds,
    };
  }

  const isExactMatch =
    normalizedSelectedIds.length === normalizedCorrectIds.length &&
    normalizedSelectedIds.every((id, idx) => id === normalizedCorrectIds[idx]);

  return {
    isCorrect: isExactMatch,
    skipped: false,
    normalizedSelectedIds,
    normalizedCorrectIds,
  };
}

/**
 * Splits a list of lesson questions into focused study groups of 4–8 questions.
 */
export function batchQuestions<T>(items: readonly T[], requestedSize = 6): T[][] {
  if (items.length === 0) return [];
  const size = Math.max(4, Math.min(8, Math.round(requestedSize)));
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}

export interface QuestionFilterCriteria {
  search?: string;
  courseId?: string;
  chapterId?: string;
  lessonId?: string;
  type?: QuestionType | 'all';
  state?: 'all' | 'unanswered' | 'correct' | 'wrong' | 'flagged';
  verificationStatus?: VerificationStatus | 'all' | 'needs_attention';
  includeUnpublished?: boolean;
}

export function normalizeVietnamese(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export function filterQuestions(
  questions: readonly Question[],
  criteria: QuestionFilterCriteria,
  progressMap: Record<string, QuestionProgress> = {},
  wrongMap: Record<string, WrongQuestionRecord> = {},
): Question[] {
  const searchNeedle = criteria.search ? normalizeVietnamese(criteria.search) : '';

  return questions.filter((q) => {
    if (!criteria.includeUnpublished && !q.published) return false;
    if (criteria.courseId && criteria.courseId !== 'all' && q.courseId !== criteria.courseId) {
      return false;
    }
    if (criteria.chapterId && criteria.chapterId !== 'all' && q.chapterId !== criteria.chapterId) {
      return false;
    }
    if (criteria.lessonId && criteria.lessonId !== 'all' && q.lessonId !== criteria.lessonId) {
      return false;
    }
    if (criteria.type && criteria.type !== 'all' && q.type !== criteria.type) {
      return false;
    }
    if (criteria.verificationStatus && criteria.verificationStatus !== 'all') {
      if (criteria.verificationStatus === 'needs_attention') {
        if (q.verificationStatus !== 'REVIEW' && q.verificationStatus !== 'INCORRECT') {
          return false;
        }
      } else if (q.verificationStatus !== criteria.verificationStatus) {
        return false;
      }
    }

    const prog = progressMap[q.id];
    const wrong = wrongMap[q.id];
    if (criteria.state && criteria.state !== 'all') {
      if (criteria.state === 'unanswered' && prog && prog.attempts > 0) return false;
      if (criteria.state === 'correct' && (!prog || !prog.lastIsCorrect)) return false;
      if (criteria.state === 'wrong' && (!wrong || wrong.mastered)) return false;
      if (criteria.state === 'flagged' && !(prog?.flaggedUncertain || wrong?.flaggedUncertain)) {
        return false;
      }
    }

    if (searchNeedle) {
      const haystack = normalizeVietnamese(
        [
          q.id,
          q.sourceNumber,
          q.lessonTitle,
          q.category,
          q.stem,
          q.explanation,
          q.sampleAnswer ?? '',
          ...q.options.map((o) => o.text),
        ].join(' '),
      );
      if (!haystack.includes(searchNeedle)) return false;
    }

    return true;
  });
}

export interface CourseProgressSummary {
  courseId: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongOpenCount: number;
  flaggedCount: number;
  completionPercent: number;
  accuracyPercent: number;
  reviewCount: number;
  incorrectSourceCount: number;
}

export function computeCourseProgress(
  course: Pick<Course, 'id'>,
  questions: readonly Question[],
  progressMap: Record<string, QuestionProgress>,
  wrongMap: Record<string, WrongQuestionRecord>,
): CourseProgressSummary {
  const courseQuestions = questions.filter((q) => q.courseId === course.id && q.published);
  let answeredCount = 0;
  let correctCount = 0;
  let wrongOpenCount = 0;
  let flaggedCount = 0;
  let reviewCount = 0;
  let incorrectSourceCount = 0;

  for (const q of courseQuestions) {
    if (q.verificationStatus === 'REVIEW') reviewCount += 1;
    if (q.verificationStatus === 'INCORRECT') incorrectSourceCount += 1;

    const prog = progressMap[q.id];
    const wrong = wrongMap[q.id];
    if (prog && prog.attempts > 0) {
      answeredCount += 1;
      if (prog.lastIsCorrect) correctCount += 1;
    }
    if (wrong && !wrong.mastered) wrongOpenCount += 1;
    if (prog?.flaggedUncertain || wrong?.flaggedUncertain) flaggedCount += 1;
  }

  const totalQuestions = courseQuestions.length;
  const completionPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const accuracyPercent = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

  return {
    courseId: course.id,
    totalQuestions,
    answeredCount,
    correctCount,
    wrongOpenCount,
    flaggedCount,
    completionPercent,
    accuracyPercent,
    reviewCount,
    incorrectSourceCount,
  };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(remMins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatOptionDisplayLabel(index: number): string {
  return String.fromCharCode(65 + index);
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function formatDateTimeVi(value?: string | number | Date | null): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

