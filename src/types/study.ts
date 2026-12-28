export type CourseId = 'tec201' | 'eng201' | 'his201' | 'inf201';

export type QuestionType = 'single' | 'multiple' | 'short';

export type VerificationStatus = 'VERIFIED' | 'PROBABLE' | 'REVIEW' | 'INCORRECT';

export type SyncState = 'idle' | 'saving' | 'synced' | 'offline' | 'error';

export type AppView =
  | 'dashboard'
  | 'lessons'
  | 'practice'
  | 'wrong'
  | 'memory'
  | 'exam'
  | 'history'
  | 'account'
  | 'admin';

export interface QuestionOption {
  id: string;
  text: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  color: string;
  softBg: string;
  defaultExamCount: number;
  defaultExamMinutes: number;
  lessonCount: number;
  questionCount: number;
  sourceFile: string;
  note: string;
  published?: boolean;
  updatedAt?: string;
}

export interface Lesson {
  id: string;
  courseId: string;
  chapterId: string;
  chapterName: string;
  order: number;
  title: string;
  questionCount: number;
  published?: boolean;
}

export interface Question {
  id: string;
  courseId: string;
  chapterId: string;
  lessonId: string;
  lessonTitle: string;
  sourceNumber: string;
  order: number;
  category: string;
  type: QuestionType;
  stem: string;
  options: QuestionOption[];
  correctOptionIds: string[];
  sourceAnswerKey?: string;
  sampleAnswer?: string;
  explanation: string;
  memoryNote: string;
  sourceFile: string;
  verificationStatus: VerificationStatus;
  verificationNote: string;
  published: boolean;
  updatedAt?: string;
}

export interface SummarySection {
  id: string;
  courseId: string;
  lessonId?: string;
  title: string;
  subtitle?: string;
  bullets: string[];
  mnemonic?: string;
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface Flashcard {
  id: string;
  courseId: string;
  lessonId?: string;
  topic: string;
  front: string;
  back: string;
  hint?: string;
}

export interface QuestionProgress {
  questionId: string;
  courseId: string;
  lessonId: string;
  attempts: number;
  correctCount: number;
  wrongCount: number;
  lastSelectedOptionIds: string[];
  lastSelfScore?: 'correct' | 'wrong';
  lastIsCorrect: boolean;
  flaggedUncertain: boolean;
  mastered: boolean;
  updatedAt: string;
}

export interface WrongQuestionRecord {
  questionId: string;
  courseId: string;
  lessonId: string;
  wrongCount: number;
  lastWrongAt: string;
  mastered: boolean;
  flaggedUncertain: boolean;
  note: string;
  updatedAt: string;
}

export interface ExamAnswerRecord {
  questionId: string;
  courseId: string;
  type: QuestionType;
  selectedOptionIds: string[];
  shortText?: string;
  selfScore?: 'correct' | 'wrong';
  isCorrect: boolean;
  skipped: boolean;
  flagged: boolean;
  shuffledOptionIds?: string[];
}

export interface ExamAttempt {
  id: string;
  title: string;
  mode: 'single' | 'mixed';
  courseIds: string[];
  startedAt: string;
  submittedAt: string;
  durationSeconds: number;
  timeLimitMinutes: number;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  scorePercent: number;
  answers: ExamAnswerRecord[];
}

export interface UserNote {
  noteId: string;
  questionId?: string;
  courseId: string;
  content: string;
  updatedAt: string;
}

export interface FlashcardProgress {
  cardId: string;
  status: 'known' | 'learning';
  reviewCount: number;
  updatedAt: string;
}

export interface AppSettings {
  siteName: string;
  tagline: string;
  announcement: string;
  maintenanceMode: boolean;
  defaultDailyGoal: number;
  courseExamConfigs: Record<string, { questionCount: number; timeMinutes: number; color: string }>;
  updatedAt: string;
  updatedBy?: string;
}

export interface AdminAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: 'course' | 'lesson' | 'question' | 'settings' | 'import' | 'role' | 'reset';
  targetId: string;
  summary: string;
  beforeJson?: string;
  afterJson?: string;
  createdAt: string;
}

export interface ImportDraft {
  id: string;
  fileName: string;
  format: 'json' | 'csv' | 'text';
  itemCount: number;
  status: 'draft' | 'approved' | 'rejected';
  summary: string;
  items: Question[];
  createdBy: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'student' | 'admin';
  dailyGoal: number;
  lastActiveAt: string;
  createdAt: string;
}

export interface StudyStoreSnapshot {
  version: number;
  progress: Record<string, QuestionProgress>;
  wrongQuestions: Record<string, WrongQuestionRecord>;
  examHistory: ExamAttempt[];
  notes: Record<string, UserNote>;
  flashcards: Record<string, FlashcardProgress>;
  dailyGoal: number;
  activeLessonId?: string;
  activeCourseId?: string;
  lastSyncedAt?: string;
  pendingSyncIds: string[];
  questionOverrides: Record<string, Question>;
  customQuestions: Question[];
  customCourses: Course[];
  customLessons: Lesson[];
  settings: AppSettings;
  auditLogs: AdminAuditLog[];
  importDrafts: ImportDraft[];
}
