import type { ExamAnswerRecord, ExamAttempt, Question, QuestionOption } from '../types/study';
import { gradeQuestionAnswer, shuffleArray, shuffleOptions, type SeededRandom } from './quizLogic';

export interface ExamPaperItem {
  question: Question;
  shuffledOptions: QuestionOption[];
}

export interface GeneratedExam {
  id: string;
  title: string;
  mode: 'single' | 'mixed';
  courseIds: string[];
  timeLimitMinutes: number;
  items: ExamPaperItem[];
  startedAt: string;
}

export interface MixedExamConfig {
  countsByCourse: Record<string, number>;
  timeLimitMinutes: number;
  includeShort?: boolean;
  title?: string;
}

function makeExamId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Generates a single-subject exam with no duplicate question IDs and shuffled options.
 */
export function generateSingleExam(
  allQuestions: readonly Question[],
  courseId: string,
  questionCount: number,
  timeLimitMinutes: number,
  title: string,
  options?: { includeShort?: boolean; rng?: SeededRandom },
): GeneratedExam {
  const rng = options?.rng ?? Math.random;
  const includeShort = options?.includeShort ?? false;

  const eligible = allQuestions.filter(
    (q) =>
      q.published &&
      q.courseId === courseId &&
      (includeShort ? true : q.type !== 'short'),
  );

  const uniqueById = Array.from(new Map(eligible.map((q) => [q.id, q])).values());
  const picked = shuffleArray(uniqueById, rng).slice(0, Math.min(questionCount, uniqueById.length));

  return {
    id: makeExamId(`exam-${courseId}`),
    title,
    mode: 'single',
    courseIds: [courseId],
    timeLimitMinutes: Math.max(5, Math.min(240, timeLimitMinutes)),
    startedAt: new Date().toISOString(),
    items: picked.map((question) => ({
      question,
      shuffledOptions: question.type === 'short' ? [] : shuffleOptions(question.options, rng),
    })),
  };
}

/**
 * Generates a mixed multi-subject exam guaranteeing zero duplicate question IDs
 * even if called with overlapping pools or requests larger than a subject's size.
 */
export function generateMixedExam(
  allQuestions: readonly Question[],
  config: MixedExamConfig,
  rng: SeededRandom = Math.random,
): GeneratedExam {
  const includeShort = config.includeShort ?? false;
  const usedIds = new Set<string>();
  const picked: Question[] = [];
  const includedCourses: string[] = [];

  for (const [courseId, rawCount] of Object.entries(config.countsByCourse)) {
    const count = Math.max(0, Math.floor(rawCount));
    if (count === 0) continue;

    const pool = allQuestions.filter(
      (q) =>
        q.published &&
        q.courseId === courseId &&
        (includeShort ? true : q.type !== 'short') &&
        !usedIds.has(q.id),
    );

    const shuffled = shuffleArray(pool, rng);
    const taken = shuffled.slice(0, Math.min(count, shuffled.length));
    if (taken.length > 0) {
      includedCourses.push(courseId);
      for (const q of taken) {
        if (!usedIds.has(q.id)) {
          usedIds.add(q.id);
          picked.push(q);
        }
      }
    }
  }

  const finalOrder = shuffleArray(picked, rng);

  return {
    id: makeExamId('exam-mixed'),
    title:
      config.title?.trim() ||
      `Thi thử trộn ${includedCourses.length} môn (${finalOrder.length} câu)`,
    mode: 'mixed',
    courseIds: includedCourses,
    timeLimitMinutes: Math.max(5, Math.min(240, config.timeLimitMinutes)),
    startedAt: new Date().toISOString(),
    items: finalOrder.map((question) => ({
      question,
      shuffledOptions: question.type === 'short' ? [] : shuffleOptions(question.options, rng),
    })),
  };
}

export interface DraftExamResponse {
  selectedOptionIds: string[];
  shortText?: string;
  selfScore?: 'correct' | 'wrong';
  flagged: boolean;
}

/**
 * Grades a completed exam session without leaking hints during the attempt.
 */
export function gradeExamAttempt(
  exam: GeneratedExam,
  responses: Record<string, DraftExamResponse>,
  durationSeconds: number,
  submittedAt: string = new Date().toISOString(),
): ExamAttempt {
  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;

  const answers: ExamAnswerRecord[] = exam.items.map(({ question, shuffledOptions }) => {
    const resp = responses[question.id] ?? { selectedOptionIds: [], flagged: false };
    const grade = gradeQuestionAnswer(question, resp.selectedOptionIds, resp.selfScore);
    const hasShortText = Boolean(resp.shortText?.trim());
    const skipped = question.type === 'short' ? !resp.selfScore && !hasShortText : grade.skipped;

    if (skipped) {
      skippedCount += 1;
    } else {
      answeredCount += 1;
      if (grade.isCorrect) {
        correctCount += 1;
      } else {
        wrongCount += 1;
      }
    }

    return {
      questionId: question.id,
      courseId: question.courseId,
      type: question.type,
      selectedOptionIds: grade.normalizedSelectedIds,
      shortText: resp.shortText?.trim() || undefined,
      selfScore: resp.selfScore,
      isCorrect: !skipped && grade.isCorrect,
      skipped,
      flagged: Boolean(resp.flagged),
      shuffledOptionIds: shuffledOptions.map((o) => o.id),
    };
  });

  const totalQuestions = exam.items.length;
  const scorePercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    id: exam.id,
    title: exam.title,
    mode: exam.mode,
    courseIds: exam.courseIds,
    startedAt: exam.startedAt,
    submittedAt,
    durationSeconds: Math.max(1, Math.round(durationSeconds)),
    timeLimitMinutes: exam.timeLimitMinutes,
    totalQuestions,
    answeredCount,
    correctCount,
    wrongCount,
    skippedCount,
    scorePercent,
    answers,
  };
}
