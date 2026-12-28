import coursesData from './courses.json';
import lessonsData from './lessons.json';
import tec201Data from './tec201.json';
import eng201Data from './eng201.json';
import his201Data from './his201.json';
import inf201Data from './inf201.json';
import summariesData from './summaries.json';
import flashcardsData from './flashcards.json';
import auditReportData from './auditReport.json';
import type { Course, Flashcard, Lesson, Question, SummarySection } from '../types/study';

export const BASE_COURSES: Course[] = (coursesData as Course[]).map((c) => ({
  ...c,
  published: true,
}));

export const BASE_LESSONS: Lesson[] = (lessonsData as Lesson[]).map((l) => ({
  ...l,
  published: true,
}));

export const BASE_QUESTIONS: Question[] = [
  ...(tec201Data as Question[]),
  ...(eng201Data as Question[]),
  ...(his201Data as Question[]),
  ...(inf201Data as Question[]),
];

export const BASE_SUMMARIES: SummarySection[] = summariesData as SummarySection[];

export const BASE_FLASHCARDS: Flashcard[] = flashcardsData as Flashcard[];

export interface SubjectAuditEntry {
  total: number;
  mcq: number;
  single: number;
  multiple: number;
  short: number;
  missingAnswers: string[];
  incompleteOptions: string[];
  byStatus: Record<string, number>;
  lessons: number;
  cleanedFooterLeaks?: number;
  cleanedOcr?: number;
  flaggedMismatchedExplanations?: number;
  duplicatesDetected?: string[];
  incorrectSourceKeys?: string[];
  anomalies: string[];
}

export interface AuditReport {
  generatedAt: string;
  totalItems: number;
  totalLessons: number;
  subjects: Record<string, SubjectAuditEntry>;
}

export const AUDIT_REPORT: AuditReport = auditReportData as AuditReport;

export const COURSE_COLOR_MAP: Record<string, { color: string; softBg: string; label: string }> = {
  tec201: { color: '#0D9488', softBg: '#F0FDFA', label: 'TEC201' },
  eng201: { color: '#2563EB', softBg: '#EFF6FF', label: 'ENG201' },
  his201: { color: '#B45309', softBg: '#FFFBEB', label: 'HIS201' },
  inf201: { color: '#4F46E5', softBg: '#EEF2FF', label: 'INF201' },
};
