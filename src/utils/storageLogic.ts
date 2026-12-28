import type {
  AppSettings,
  Course,
  Question,
  QuestionType,
  StudyStoreSnapshot,
  VerificationStatus,
  WrongQuestionRecord,
} from '../types/study';
import { sanitizeCsvCell } from './quizLogic';

export const STUDY_STORE_KEY = 'appon_study_hub_v1';
export const CURRENT_STORE_VERSION = 1;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  siteName: 'APPON – Study Hub',
  tagline: 'Ôn thi chủ động · TEC201 · ENG201 · HIS201 · INF201',
  announcement: '',
  maintenanceMode: false,
  defaultDailyGoal: 20,
  courseExamConfigs: {
    tec201: { questionCount: 60, timeMinutes: 60, color: '#0D9488' },
    eng201: { questionCount: 30, timeMinutes: 40, color: '#2563EB' },
    his201: { questionCount: 40, timeMinutes: 60, color: '#B45309' },
    inf201: { questionCount: 40, timeMinutes: 50, color: '#4F46E5' },
  },
  updatedAt: new Date().toISOString(),
};

export function createEmptySnapshot(): StudyStoreSnapshot {
  return {
    version: CURRENT_STORE_VERSION,
    progress: {},
    wrongQuestions: {},
    examHistory: [],
    notes: {},
    flashcards: {},
    dailyGoal: 20,
    activeCourseId: 'tec201',
    pendingSyncIds: [],
    questionOverrides: {},
    customQuestions: [],
    customCourses: [],
    customLessons: [],
    settings: { ...DEFAULT_APP_SETTINGS },
    auditLogs: [],
    importDrafts: [],
  };
}

export function loadStudySnapshot(storage?: Pick<Storage, 'getItem'>): StudyStoreSnapshot {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return createEmptySnapshot();

  try {
    const raw = target.getItem(STUDY_STORE_KEY);
    if (!raw) return createEmptySnapshot();
    const parsed = JSON.parse(raw) as Partial<StudyStoreSnapshot>;
    const base = createEmptySnapshot();
    return {
      ...base,
      ...parsed,
      version: CURRENT_STORE_VERSION,
      progress: isPlainObject(parsed.progress) ? parsed.progress : {},
      wrongQuestions: isPlainObject(parsed.wrongQuestions) ? parsed.wrongQuestions : {},
      examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
      notes: isPlainObject(parsed.notes) ? parsed.notes : {},
      flashcards: isPlainObject(parsed.flashcards) ? parsed.flashcards : {},
      pendingSyncIds: Array.isArray(parsed.pendingSyncIds) ? parsed.pendingSyncIds : [],
      questionOverrides: isPlainObject(parsed.questionOverrides) ? parsed.questionOverrides : {},
      customQuestions: Array.isArray(parsed.customQuestions) ? parsed.customQuestions : [],
      customCourses: Array.isArray(parsed.customCourses) ? parsed.customCourses : [],
      customLessons: Array.isArray(parsed.customLessons) ? parsed.customLessons : [],
      settings: isPlainObject(parsed.settings)
        ? {
            ...DEFAULT_APP_SETTINGS,
            ...parsed.settings,
            courseExamConfigs: {
              ...DEFAULT_APP_SETTINGS.courseExamConfigs,
              ...(isPlainObject(parsed.settings.courseExamConfigs)
                ? parsed.settings.courseExamConfigs
                : {}),
            },
          }
        : { ...DEFAULT_APP_SETTINGS },
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      importDrafts: Array.isArray(parsed.importDrafts) ? parsed.importDrafts : [],
      dailyGoal:
        typeof parsed.dailyGoal === 'number' && parsed.dailyGoal >= 5 && parsed.dailyGoal <= 500
          ? parsed.dailyGoal
          : 20,
    };
  } catch {
    return createEmptySnapshot();
  }
}

export function saveStudySnapshot(
  snapshot: StudyStoreSnapshot,
  storage?: Pick<Storage, 'setItem'>,
): boolean {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return false;
  try {
    target.setItem(STUDY_STORE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function exportStudyJson(snapshot: StudyStoreSnapshot): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'APPON – Study Hub',
      version: CURRENT_STORE_VERSION,
      data: snapshot,
    },
    null,
    2,
  );
}

export function exportWrongQuestionsCsv(
  questions: readonly Question[],
  wrongMap: Record<string, WrongQuestionRecord>,
  courses: readonly Course[],
): string {
  const courseLookup = new Map(courses.map((c) => [c.id, c.code]));
  const questionLookup = new Map(questions.map((q) => [q.id, q]));

  const headers = [
    'Mã câu',
    'Môn học',
    'Bài',
    'Số câu nguồn',
    'Số lần sai',
    'Đã nắm',
    'Còn phân vân',
    'Ghi chú cá nhân',
    'Nội dung câu hỏi',
    'Đáp án đúng',
  ];

  const rows = Object.values(wrongMap)
    .map((rec) => {
      const q = questionLookup.get(rec.questionId);
      if (!q) return null;
      return [
        rec.questionId,
        courseLookup.get(q.courseId) ?? q.courseId,
        q.lessonTitle,
        q.sourceNumber,
        rec.wrongCount,
        rec.mastered ? 'Có' : 'Chưa',
        rec.flaggedUncertain ? 'Có' : 'Không',
        rec.note,
        q.stem,
        q.type === 'short' ? q.sampleAnswer ?? '' : q.correctOptionIds.join(', ').toUpperCase(),
      ]
        .map(sanitizeCsvCell)
        .join(',');
    })
    .filter((row): row is string => row !== null);

  return '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export function exportQuestionsCsv(questions: readonly Question[]): string {
  const headers = [
    'id',
    'courseId',
    'chapterId',
    'lessonId',
    'lessonTitle',
    'sourceNumber',
    'type',
    'stem',
    'optionA',
    'optionB',
    'optionC',
    'optionD',
    'correctOptionIds',
    'sampleAnswer',
    'explanation',
    'verificationStatus',
    'verificationNote',
  ];

  const rows = questions.map((q) => {
    const optMap = new Map(q.options.map((o) => [o.id.toLowerCase(), o.text]));
    return [
      q.id,
      q.courseId,
      q.chapterId,
      q.lessonId,
      q.lessonTitle,
      q.sourceNumber,
      q.type,
      q.stem,
      optMap.get('a') ?? '',
      optMap.get('b') ?? '',
      optMap.get('c') ?? '',
      optMap.get('d') ?? '',
      q.correctOptionIds.join('|'),
      q.sampleAnswer ?? '',
      q.explanation,
      q.verificationStatus,
      q.verificationNote,
    ]
      .map(sanitizeCsvCell)
      .join(',');
  });

  return '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export interface StudyImportValidation {
  valid: boolean;
  snapshot?: StudyStoreSnapshot;
  summary: {
    progressCount: number;
    wrongCount: number;
    examCount: number;
    noteCount: number;
    flashcardCount: number;
  };
  errors: string[];
}

export function parseAndValidateStudyImport(rawJson: string): StudyImportValidation {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      valid: false,
      summary: { progressCount: 0, wrongCount: 0, examCount: 0, noteCount: 0, flashcardCount: 0 },
      errors: ['Tệp JSON không hợp lệ hoặc bị hỏng cú pháp.'],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      summary: { progressCount: 0, wrongCount: 0, examCount: 0, noteCount: 0, flashcardCount: 0 },
      errors: ['Cấu trúc gốc của tệp nhập phải là JSON object.'],
    };
  }

  const candidate = isPlainObject(parsed.data) ? parsed.data : parsed;
  if (!isPlainObject(candidate.progress) && !Array.isArray(candidate.examHistory)) {
    errors.push('Không tìm thấy dữ liệu tiến độ (`progress`) hoặc lịch sử thi (`examHistory`).');
  }

  if (errors.length > 0) {
    return {
      valid: false,
      summary: { progressCount: 0, wrongCount: 0, examCount: 0, noteCount: 0, flashcardCount: 0 },
      errors,
    };
  }

  const base = createEmptySnapshot();
  const snapshot: StudyStoreSnapshot = {
    ...base,
    progress: isPlainObject(candidate.progress) ? candidate.progress : {},
    wrongQuestions: isPlainObject(candidate.wrongQuestions) ? candidate.wrongQuestions : {},
    examHistory: Array.isArray(candidate.examHistory) ? candidate.examHistory : [],
    notes: isPlainObject(candidate.notes) ? candidate.notes : {},
    flashcards: isPlainObject(candidate.flashcards) ? candidate.flashcards : {},
    dailyGoal:
      typeof candidate.dailyGoal === 'number' && candidate.dailyGoal >= 5 && candidate.dailyGoal <= 500
        ? candidate.dailyGoal
        : 20,
    pendingSyncIds: [],
    questionOverrides: isPlainObject(candidate.questionOverrides) ? candidate.questionOverrides : {},
    customQuestions: Array.isArray(candidate.customQuestions) ? candidate.customQuestions : [],
    customCourses: Array.isArray(candidate.customCourses) ? candidate.customCourses : [],
    customLessons: Array.isArray(candidate.customLessons) ? candidate.customLessons : [],
    settings: isPlainObject(candidate.settings)
      ? { ...DEFAULT_APP_SETTINGS, ...candidate.settings }
      : { ...DEFAULT_APP_SETTINGS },
    auditLogs: Array.isArray(candidate.auditLogs) ? candidate.auditLogs : [],
    importDrafts: Array.isArray(candidate.importDrafts) ? candidate.importDrafts : [],
  };

  return {
    valid: true,
    snapshot,
    summary: {
      progressCount: Object.keys(snapshot.progress).length,
      wrongCount: Object.keys(snapshot.wrongQuestions).length,
      examCount: snapshot.examHistory.length,
      noteCount: Object.keys(snapshot.notes).length,
      flashcardCount: Object.keys(snapshot.flashcards).length,
    },
    errors: [],
  };
}

export interface BulkImportParseResult {
  items: Question[];
  warnings: string[];
  errors: string[];
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

/**
 * Parses bulk question imports (JSON array, CSV, or plain text blocks)
 * into draft Question objects for Admin preview before publishing.
 */
export function parseBulkQuestionsInput(
  raw: string,
  format: 'json' | 'csv' | 'text',
  defaults: { courseId: string; lessonId: string; lessonTitle: string },
): BulkImportParseResult {
  const items: Question[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  const trimmed = raw.trim().replace(/^\uFEFF/, '');
  if (!trimmed) {
    return { items: [], warnings: [], errors: ['Nội dung nhập đang trống.'] };
  }

  if (format === 'json') {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : isPlainObject(parsed) && Array.isArray(parsed.questions) ? parsed.questions : null;
      if (!arr) {
        return { items: [], warnings: [], errors: ['JSON phải là mảng câu hỏi `[...]` hoặc object `{ questions: [...] }`.'] };
      }
      arr.forEach((row: any, idx: number) => {
        if (!row || typeof row.stem !== 'string' || !row.stem.trim()) {
          warnings.push(`Bỏ qua dòng ${idx + 1}: thiếu nội dung câu hỏi (stem).`);
          return;
        }
        const type: QuestionType =
          row.type === 'multiple' || row.type === 'short' ? row.type : 'single';
        const status: VerificationStatus = ['VERIFIED', 'PROBABLE', 'REVIEW', 'INCORRECT'].includes(
          row.verificationStatus,
        )
          ? row.verificationStatus
          : 'REVIEW';
        items.push({
          id: typeof row.id === 'string' && row.id.trim() ? row.id.trim() : `draft-${Date.now()}-${idx + 1}`,
          courseId: typeof row.courseId === 'string' && row.courseId ? row.courseId : defaults.courseId,
          chapterId: typeof row.chapterId === 'string' && row.chapterId ? row.chapterId : 'custom',
          lessonId: typeof row.lessonId === 'string' && row.lessonId ? row.lessonId : defaults.lessonId,
          lessonTitle: typeof row.lessonTitle === 'string' && row.lessonTitle ? row.lessonTitle : defaults.lessonTitle,
          sourceNumber: typeof row.sourceNumber === 'string' ? row.sourceNumber : `Mới ${idx + 1}`,
          order: typeof row.order === 'number' ? row.order : 1000 + idx,
          category: typeof row.category === 'string' ? row.category : 'Bổ sung',
          type,
          stem: row.stem.trim(),
          options: Array.isArray(row.options) ? row.options : [],
          correctOptionIds: Array.isArray(row.correctOptionIds)
            ? row.correctOptionIds.map((x: any) => String(x).trim().toLowerCase())
            : [],
          sampleAnswer: typeof row.sampleAnswer === 'string' ? row.sampleAnswer : undefined,
          explanation: typeof row.explanation === 'string' ? row.explanation : '',
          memoryNote: typeof row.memoryNote === 'string' ? row.memoryNote : '',
          sourceFile: typeof row.sourceFile === 'string' ? row.sourceFile : 'Admin Bulk Import',
          verificationStatus: status,
          verificationNote: typeof row.verificationNote === 'string' ? row.verificationNote : 'Bản nháp chờ duyệt',
          published: false,
        });
      });
    } catch {
      errors.push('Không thể phân tích JSON. Vui lòng kiểm tra dấu phẩy và ngoặc kép.');
    }
    return { items, warnings, errors };
  }

  if (format === 'csv') {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return { items: [], warnings: [], errors: ['CSV cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu.'] };
    }
    const headers = parseCsvLine(lines[0]).map((h) => h.trim());
    for (let i = 1; i < lines.length; i += 1) {
      const cols = parseCsvLine(lines[i]);
      const get = (key: string) => {
        const idx = headers.indexOf(key);
        return idx >= 0 ? (cols[idx] ?? '').trim() : '';
      };
      const stem = get('stem');
      if (!stem) {
        warnings.push(`Bỏ qua dòng CSV ${i + 1}: thiếu cột stem.`);
        continue;
      }
      const rawType = get('type');
      const type: QuestionType =
        rawType === 'multiple' || rawType === 'short' ? rawType : 'single';
      const options = ['a', 'b', 'c', 'd']
        .map((id) => ({ id, text: get(`option${id.toUpperCase()}`) }))
        .filter((o) => o.text.length > 0);
      const correctOptionIds = get('correctOptionIds')
        .split(/[|,;\s]+/)
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      items.push({
        id: get('id') || `csv-${Date.now()}-${i}`,
        courseId: get('courseId') || defaults.courseId,
        chapterId: get('chapterId') || 'custom',
        lessonId: get('lessonId') || defaults.lessonId,
        lessonTitle: get('lessonTitle') || defaults.lessonTitle,
        sourceNumber: get('sourceNumber') || `CSV ${i}`,
        order: 1000 + i,
        category: 'Nhập CSV',
        type,
        stem,
        options,
        correctOptionIds,
        sampleAnswer: get('sampleAnswer') || undefined,
        explanation: get('explanation'),
        memoryNote: '',
        sourceFile: 'CSV Import',
        verificationStatus: 'REVIEW',
        verificationNote: 'Nhập từ CSV — chờ duyệt thủ công',
        published: false,
      });
    }
    return { items, warnings, errors };
  }

  // Plain text blocks separated by blank lines
  const blocks = trimmed.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  blocks.forEach((block, idx) => {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const stemLines: string[] = [];
    const options: { id: string; text: string }[] = [];
    let correctOptionIds: string[] = [];
    let explanation = '';

    for (const line of lines) {
      const optMatch = line.match(/^([A-Da-d])[.)]\s+(.+)$/);
      const ansMatch = line.match(/^(?:Đáp án|Answer|ĐA)[:\s]+([A-Da-d,\s]+)$/i);
      const expMatch = line.match(/^(?:Giải thích|Explanation)[:\s]+(.+)$/i);
      if (optMatch) {
        options.push({ id: optMatch[1].toLowerCase(), text: optMatch[2].trim() });
      } else if (ansMatch) {
        correctOptionIds = ansMatch[1]
          .split(/[,\s]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
      } else if (expMatch) {
        explanation = expMatch[1].trim();
      } else {
        stemLines.push(line);
      }
    }

    const stem = stemLines.join(' ').trim();
    if (!stem) {
      warnings.push(`Bỏ qua đoạn văn bản ${idx + 1}: không nhận diện được câu hỏi.`);
      return;
    }

    items.push({
      id: `txt-${Date.now()}-${idx + 1}`,
      courseId: defaults.courseId,
      chapterId: 'custom',
      lessonId: defaults.lessonId,
      lessonTitle: defaults.lessonTitle,
      sourceNumber: `Văn bản ${idx + 1}`,
      order: 1000 + idx,
      category: 'Nhập văn bản',
      type: options.length === 0 ? 'short' : correctOptionIds.length > 1 ? 'multiple' : 'single',
      stem,
      options,
      correctOptionIds,
      explanation,
      memoryNote: '',
      sourceFile: 'Text Import',
      verificationStatus: 'REVIEW',
      verificationNote: 'Nhập từ văn bản thô — chờ duyệt thủ công',
      published: false,
    });
  });

  return { items, warnings, errors };
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
