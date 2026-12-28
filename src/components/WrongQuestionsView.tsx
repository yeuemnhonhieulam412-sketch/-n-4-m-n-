import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Flag,
  RotateCcw,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type {
  Course,
  Question,
  QuestionProgress,
  UserNote,
  WrongQuestionRecord,
} from '../types/study';
import { downloadTextFile, exportWrongQuestionsCsv } from '../utils/storageLogic';
import { QuestionCard } from './QuestionCard';

interface WrongQuestionsViewProps {
  courses: Course[];
  questions: Question[];
  progressMap: Record<string, QuestionProgress>;
  wrongMap: Record<string, WrongQuestionRecord>;
  notesMap: Record<string, UserNote>;
  onRecordAnswer: (params: {
    question: Question;
    selectedOptionIds: string[];
    isCorrect: boolean;
    selfScore?: 'correct' | 'wrong';
  }) => void;
  onToggleFlag: (question: Question) => void;
  onSaveNote: (question: Question, content: string) => void;
  onSetMastered: (questionId: string, mastered: boolean) => void;
  onRemoveWrong: (questionId: string) => void;
}

export const WrongQuestionsView: React.FC<WrongQuestionsViewProps> = ({
  courses,
  questions,
  progressMap,
  wrongMap,
  notesMap,
  onRecordAnswer,
  onToggleFlag,
  onSaveNote,
  onSetMastered,
  onRemoveWrong,
}) => {
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'open' | 'mastered' | 'flagged' | 'all'>('open');
  const [retryIndex, setRetryIndex] = useState<number | null>(null);

  const qById = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);

  const rows = useMemo(() => {
    return Object.values(wrongMap)
      .map((record) => ({
        record,
        question: qById.get(record.questionId),
      }))
      .filter((entry): entry is { record: WrongQuestionRecord; question: Question } => Boolean(entry.question))
      .filter(({ record, question }) => {
        if (courseFilter !== 'all' && question.courseId !== courseFilter) return false;
        if (statusFilter === 'open' && record.mastered) return false;
        if (statusFilter === 'mastered' && !record.mastered) return false;
        if (statusFilter === 'flagged' && !record.flaggedUncertain && !progressMap[question.id]?.flaggedUncertain) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.record.lastWrongAt || '').localeCompare(a.record.lastWrongAt || ''));
  }, [courseFilter, progressMap, qById, statusFilter, wrongMap]);

  const handleExportCsv = () => {
    const csv = exportWrongQuestionsCsv(questions, wrongMap, courses);
    downloadTextFile(`appon-cau-sai-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
  };

  if (retryIndex !== null && rows.length > 0) {
    const safeIdx = Math.min(retryIndex, rows.length - 1);
    const { question, record } = rows[safeIdx];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <button
            type="button"
            onClick={() => setRetryIndex(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại ngân hàng câu sai
          </button>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Sai {record.wrongCount} lần · {safeIdx + 1}/{rows.length}
            </span>
            <button
              type="button"
              onClick={() => onSetMastered(question.id, !record.mastered)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                record.mastered
                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {record.mastered ? 'Đã vững (bỏ đánh dấu)' : 'Đánh dấu đã vững'}
            </button>
          </div>
        </div>

        <QuestionCard
          question={question}
          indexLabel={`Ôn lại câu sai ${safeIdx + 1}/${rows.length} · ${question.courseId.toUpperCase()} · ${question.sourceNumber}`}
          isFlagged={Boolean(record.flaggedUncertain || progressMap[question.id]?.flaggedUncertain)}
          savedNote={notesMap[`q-${question.id}`]?.content || record.note || ''}
          onSubmitAnswer={(payload) => onRecordAnswer({ question, ...payload })}
          onToggleFlag={() => onToggleFlag(question)}
          onSaveNote={(content) => onSaveNote(question, content)}
          onPrev={() => setRetryIndex(Math.max(0, safeIdx - 1))}
          onNext={() => setRetryIndex(Math.min(rows.length - 1, safeIdx + 1))}
          hasPrev={safeIdx > 0}
          hasNext={safeIdx < rows.length - 1}
          enableKeyboardShortcuts
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ngân hàng câu sai</h1>
          <p className="mt-1 text-sm text-slate-600">
            Lưu tự động các câu làm sai theo từng môn kèm số lần sai, ghi chú cá nhân và trạng thái đã vững.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {rows.length > 0 && (
            <button
              type="button"
              onClick={() => setRetryIndex(0)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Làm lại ({rows.length} câu)
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={Object.keys(wrongMap).length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3">
        <select
          aria-label="Lọc môn học"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
        >
          <option value="all">Tất cả môn học</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} – {c.name}
            </option>
          ))}
        </select>

        {([
          { id: 'open', label: 'Chưa vững' },
          { id: 'mastered', label: 'Đã vững' },
          { id: 'flagged', label: 'Phân vân' },
          { id: 'all', label: 'Tất cả' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            {Object.keys(wrongMap).length === 0
              ? 'Chưa có câu sai nào được ghi nhận.'
              : 'Không có câu sai nào khớp bộ lọc hiện tại.'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Khi bạn trả lời sai trong mục Học theo bài, Luyện câu hỏi hoặc Thi thử, câu hỏi sẽ tự động xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map(({ record, question }, idx) => {
            const noteText = notesMap[`q-${question.id}`]?.content || record.note;
            const isFlagged = Boolean(record.flaggedUncertain || progressMap[question.id]?.flaggedUncertain);
            return (
              <article
                key={question.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:border-slate-300"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-900">
                        {question.courseId.toUpperCase()} · {question.sourceNumber}
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-500 truncate">{question.lessonTitle}</span>
                      <span className="font-mono text-rose-700 font-semibold">
                        Sai {record.wrongCount} lần
                      </span>
                      {record.mastered && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Đã vững
                        </span>
                      )}
                      {isFlagged && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          <Flag className="h-3.5 w-3.5" /> Phân vân
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900 line-clamp-2">{question.stem}</p>
                    {noteText && (
                      <p className="inline-flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                        <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span>{noteText}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRetryIndex(idx)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Ôn lại
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetMastered(question.id, !record.mastered)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        record.mastered
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {record.mastered ? 'Bỏ đã vững' : 'Đã vững'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveWrong(question.id)}
                      title="Xóa khỏi danh sách câu sai"
                      aria-label="Xóa khỏi danh sách câu sai"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
