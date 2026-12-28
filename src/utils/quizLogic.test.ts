import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Question } from '../types/study.ts';
import {
  batchQuestions,
  filterQuestions,
  gradeQuestionAnswer,
  shuffleOptions,
} from './quizLogic.ts';
import { generateMixedExam, generateSingleExam, gradeExamAttempt } from './examLogic.ts';
import {
  createEmptySnapshot,
  exportStudyJson,
  parseAndValidateStudyImport,
  parseBulkQuestionsInput,
} from './storageLogic.ts';

function makeRng(seed = 42): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const sampleQuestions: Question[] = [
  {
    id: 'tec-1',
    courseId: 'tec201',
    chapterId: 'ch1',
    lessonId: 'tec-b1',
    lessonTitle: 'Bài 1',
    sourceNumber: 'Câu 1',
    order: 1,
    category: 'Nhận biết',
    type: 'single',
    stem: 'Đâu là chức năng của khoa học?',
    options: [
      { id: 'a', text: 'Tìm hiểu quy luật' },
      { id: 'b', text: 'Sản xuất hàng loạt' },
      { id: 'c', text: 'Vận hành máy' },
      { id: 'd', text: 'Bán hàng' },
    ],
    correctOptionIds: ['a'],
    explanation: 'Khoa học tìm hiểu quy luật.',
    memoryNote: '',
    sourceFile: 'tec.pdf',
    verificationStatus: 'PROBABLE',
    verificationNote: '',
    published: true,
  },
  {
    id: 'tec-2',
    courseId: 'tec201',
    chapterId: 'ch1',
    lessonId: 'tec-b1',
    lessonTitle: 'Bài 1',
    sourceNumber: 'Câu 2',
    order: 2,
    category: 'Chọn nhiều',
    type: 'multiple',
    stem: 'Chọn các yếu tố đầu vào của hệ thống kĩ thuật.',
    options: [
      { id: 'a', text: 'Vật liệu' },
      { id: 'b', text: 'Năng lượng' },
      { id: 'c', text: 'Thông tin' },
      { id: 'd', text: 'Quảng cáo' },
    ],
    correctOptionIds: ['a', 'b', 'c'],
    explanation: 'Vật liệu, năng lượng và thông tin.',
    memoryNote: '',
    sourceFile: 'tec.pdf',
    verificationStatus: 'PROBABLE',
    verificationNote: '',
    published: true,
  },
  {
    id: 'eng-1',
    courseId: 'eng201',
    chapterId: 'u1',
    lessonId: 'eng-u1',
    lessonTitle: 'Unit 1',
    sourceNumber: 'Q1',
    order: 1,
    category: 'Grammar',
    type: 'short',
    stem: 'Rewrite using Present Simple.',
    options: [],
    correctOptionIds: [],
    sampleAnswer: 'I always clean the house.',
    explanation: 'Thói quen dùng hiện tại đơn.',
    memoryNote: '',
    sourceFile: 'eng.pdf',
    verificationStatus: 'REVIEW',
    verificationNote: 'Cần rà soát',
    published: true,
  },
  {
    id: 'inf-1',
    courseId: 'inf201',
    chapterId: 'b2',
    lessonId: 'inf-b2',
    lessonTitle: 'Bài 2',
    sourceNumber: 'Câu 80',
    order: 80,
    category: 'CRAAP',
    type: 'single',
    stem: 'Cổng tín nhiệm mạng có chức năng gì?',
    options: [
      { id: 'a', text: 'Bán router' },
      { id: 'b', text: 'Chặn cuộc gọi' },
      { id: 'c', text: 'Cung cấp Office' },
      { id: 'd', text: 'Tra cứu độ an toàn' },
    ],
    correctOptionIds: ['d'],
    sourceAnswerKey: 'A',
    explanation: 'Tra cứu độ an toàn trang web.',
    memoryNote: '',
    sourceFile: 'inf.pdf',
    verificationStatus: 'INCORRECT',
    verificationNote: 'Đáp án nguồn A bị sai',
    published: true,
  },
  {
    id: 'his-1',
    courseId: 'his201',
    chapterId: 'p1',
    lessonId: 'his-p1',
    lessonTitle: 'Phần I',
    sourceNumber: 'Câu 1',
    order: 1,
    category: 'Cách mạng',
    type: 'single',
    stem: 'Nguyên nhân sâu xa của cách mạng tư sản?',
    options: [
      { id: 'a', text: 'Kinh tế tư bản phát triển' },
      { id: 'b', text: 'Phong kiến ổn định' },
      { id: 'c', text: 'Nông nghiệp suy yếu' },
      { id: 'd', text: 'Giảm thuế' },
    ],
    correctOptionIds: ['a'],
    explanation: 'Kinh tế TBCN phát triển nhưng bị kìm hãm.',
    memoryNote: '',
    sourceFile: 'his.pdf',
    verificationStatus: 'PROBABLE',
    verificationNote: '',
    published: true,
  },
];

describe('quizLogic', () => {
  it('shuffles options while preserving canonical option IDs and grading accuracy', () => {
    const q = sampleQuestions[0];
    const shuffled = shuffleOptions(q.options, makeRng(7));
    assert.equal(shuffled.length, 4);
    assert.deepEqual(
      shuffled.map((o) => o.id).sort(),
      ['a', 'b', 'c', 'd'],
    );
    const correctOption = shuffled.find((o) => o.text === 'Tìm hiểu quy luật');
    assert.ok(correctOption);
    const grade = gradeQuestionAnswer(q, [correctOption.id]);
    assert.equal(grade.isCorrect, true);
    assert.equal(grade.skipped, false);
  });

  it('requires exact set equality for multiple-choice grading', () => {
    const multi = sampleQuestions[1];
    assert.equal(gradeQuestionAnswer(multi, ['a', 'b']).isCorrect, false);
    assert.equal(gradeQuestionAnswer(multi, ['a', 'b', 'c', 'd']).isCorrect, false);
    assert.equal(gradeQuestionAnswer(multi, ['c', 'a', 'b']).isCorrect, true);
    assert.equal(gradeQuestionAnswer(multi, []).skipped, true);
  });

  it('handles self-assessed short answers cleanly', () => {
    const shortQ = sampleQuestions[2];
    assert.equal(gradeQuestionAnswer(shortQ, []).skipped, true);
    assert.equal(gradeQuestionAnswer(shortQ, [], 'correct').isCorrect, true);
    assert.equal(gradeQuestionAnswer(shortQ, [], 'wrong').isCorrect, false);
  });

  it('batches questions in groups bounded between 4 and 8', () => {
    const items = Array.from({ length: 13 }, (_, idx) => idx);
    assert.equal(batchQuestions(items, 2)[0].length, 4);
    assert.equal(batchQuestions(items, 20)[0].length, 8);
    assert.deepEqual(
      batchQuestions(items, 6).map((g) => g.length),
      [6, 6, 1],
    );
  });

  it('filters questions by Vietnamese normalized search and verification status', () => {
    const flagged = filterQuestions(sampleQuestions, { verificationStatus: 'needs_attention' });
    assert.deepEqual(
      flagged.map((q) => q.id).sort(),
      ['eng-1', 'inf-1'],
    );
    const search = filterQuestions(sampleQuestions, { search: 'tin nhiem mang' });
    assert.deepEqual(
      search.map((q) => q.id),
      ['inf-1'],
    );
  });
});

describe('examLogic', () => {
  it('generates mixed exams without duplicate question IDs and grades accurately', () => {
    const exam = generateMixedExam(
      sampleQuestions,
      {
        countsByCourse: { tec201: 5, inf201: 1, his201: 1 },
        timeLimitMinutes: 30,
      },
      makeRng(99),
    );
    const ids = exam.items.map((item) => item.question.id);
    assert.equal(ids.length, 4);
    assert.equal(new Set(ids).size, 4);

    const attempt = gradeExamAttempt(
      exam,
      {
        'tec-1': { selectedOptionIds: ['a'], flagged: false },
        'tec-2': { selectedOptionIds: ['a', 'b'], flagged: true },
        'inf-1': { selectedOptionIds: ['d'], flagged: false },
      },
      420,
    );
    assert.equal(attempt.totalQuestions, 4);
    assert.equal(attempt.answeredCount, 3);
    assert.equal(attempt.correctCount, 2);
    assert.equal(attempt.wrongCount, 1);
    assert.equal(attempt.skippedCount, 1);
    assert.equal(attempt.scorePercent, 50);
  });

  it('excludes short-answer items from single-subject MCQ exam by default', () => {
    const engExam = generateSingleExam(sampleQuestions, 'eng201', 10, 40, 'ENG Test');
    assert.equal(engExam.items.length, 0);
    const engWithShort = generateSingleExam(sampleQuestions, 'eng201', 10, 40, 'ENG Full', {
      includeShort: true,
    });
    assert.equal(engWithShort.items.length, 1);
  });
});

describe('storageLogic', () => {
  it('exports and validates study snapshot JSON cleanly', () => {
    const snap = createEmptySnapshot();
    snap.progress['tec-1'] = {
      questionId: 'tec-1',
      courseId: 'tec201',
      lessonId: 'tec-b1',
      attempts: 1,
      correctCount: 1,
      wrongCount: 0,
      lastSelectedOptionIds: ['a'],
      lastIsCorrect: true,
      flaggedUncertain: false,
      mastered: true,
      updatedAt: '2026-12-27T00:00:00.000Z',
    };
    const json = exportStudyJson(snap);
    const validated = parseAndValidateStudyImport(json);
    assert.equal(validated.valid, true);
    assert.equal(validated.summary.progressCount, 1);
    assert.equal(validated.errors.length, 0);

    const invalid = parseAndValidateStudyImport('{bad json');
    assert.equal(invalid.valid, false);
  });

  it('parses bulk plain text and CSV questions into unpublished review drafts', () => {
    const textResult = parseBulkQuestionsInput(
      `Câu hỏi thử nghiệm 1?\nA. Đáp án 1\nB. Đáp án 2\nĐáp án: B\nGiải thích: Vì B đúng.`,
      'text',
      { courseId: 'tec201', lessonId: 'tec201-b01', lessonTitle: 'Bài 1' },
    );
    assert.equal(textResult.items.length, 1);
    assert.equal(textResult.items[0].published, false);
    assert.equal(textResult.items[0].verificationStatus, 'REVIEW');
    assert.deepEqual(textResult.items[0].correctOptionIds, ['b']);
  });
});
