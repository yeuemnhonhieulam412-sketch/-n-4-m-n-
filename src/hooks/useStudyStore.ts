import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BASE_COURSES,
  BASE_FLASHCARDS,
  BASE_LESSONS,
  BASE_QUESTIONS,
  BASE_SUMMARIES,
} from '../data';
import { auth } from '../firebase/config';
import { testConnection } from '../firebase/errors';
import {
  checkIsFirestoreAdmin,
  deleteWrongQuestionFromCloud,
  fetchAuditLogsFromCloud,
  fetchPublicSettings,
  fetchUserCloudData,
  fetchUsersForAdmin,
  saveAuditLogToCloud,
  saveCourseToCloud,
  saveDailyGoalToCloud,
  saveExamAttemptToCloud,
  saveFlashcardProgressToCloud,
  saveImportDraftToCloud,
  saveLessonToCloud,
  saveNoteToCloud,
  saveProgressToCloud,
  saveQuestionToCloud,
  saveSettingsToCloud,
  saveWrongQuestionToCloud,
  signInWithGoogle,
  signOutUser,
  upsertUserProfile,
} from '../firebase/service';
import type {
  AdminAuditLog,
  AppSettings,
  Course,
  ExamAttempt,
  FlashcardProgress,
  ImportDraft,
  Lesson,
  Question,
  QuestionProgress,
  StudyStoreSnapshot,
  SyncState,
  UserNote,
  UserProfile,
  WrongQuestionRecord,
} from '../types/study';
import {
  createEmptySnapshot,
  DEFAULT_APP_SETTINGS,
  loadStudySnapshot,
  saveStudySnapshot,
} from '../utils/storageLogic';
import { useOnlineStatus } from './useOnlineStatus';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface StudyStore {
  snapshot: StudyStoreSnapshot;
  user: User | null;
  profile: UserProfile | null;
  isAuthReady: boolean;
  isFirestoreAdmin: boolean;
  isOnline: boolean;
  syncState: SyncState;
  syncError: string | null;
  courses: Course[];
  lessons: Lesson[];
  questions: Question[];
  summaries: typeof BASE_SUMMARIES;
  flashcards: typeof BASE_FLASHCARDS;
  cloudUsers: UserProfile[];
  recordAnswer: (params: {
    question: Question;
    selectedOptionIds: string[];
    isCorrect: boolean;
    selfScore?: 'correct' | 'wrong';
    flaggedUncertain?: boolean;
  }) => void;
  toggleFlagUncertain: (question: Question) => void;
  setWrongMastered: (questionId: string, mastered: boolean) => void;
  removeWrongQuestion: (questionId: string) => void;
  saveQuestionNote: (question: Question, content: string) => void;
  recordExamAttempt: (attempt: ExamAttempt) => void;
  setFlashcardStatus: (cardId: string, status: 'known' | 'learning') => void;
  setDailyGoal: (goal: number) => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  manualSyncNow: () => Promise<void>;
  importSnapshot: (incoming: StudyStoreSnapshot) => void;
  resetLearnerProgress: () => void;
  // Admin actions
  upsertQuestion: (question: Question, isNew: boolean, reason?: string) => Promise<void>;
  upsertCourse: (course: Course, isNew: boolean) => Promise<void>;
  upsertLesson: (lesson: Lesson, isNew: boolean) => Promise<void>;
  updateAppSettings: (settings: AppSettings) => Promise<void>;
  createImportDraft: (draft: ImportDraft) => Promise<void>;
  approveImportDraft: (draftId: string) => Promise<void>;
  rejectImportDraft: (draftId: string) => void;
  restoreFromAuditLog: (log: AdminAuditLog) => Promise<boolean>;
  refreshAdminData: () => Promise<void>;
  adminResetCustomContent: () => void;
}

export function useStudyStore(): StudyStore {
  const isOnline = useOnlineStatus();
  const [snapshot, setSnapshot] = useState<StudyStoreSnapshot>(() => loadStudySnapshot());
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isFirestoreAdmin, setIsFirestoreAdmin] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>(isOnline ? 'idle' : 'offline');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cloudUsers, setCloudUsers] = useState<UserProfile[]>([]);

  // Persist locally whenever snapshot changes
  useEffect(() => {
    saveStudySnapshot(snapshot);
  }, [snapshot]);

  // Keep sync indicator responsive to network changes
  useEffect(() => {
    if (!isOnline) {
      setSyncState('offline');
    } else if (syncState === 'offline') {
      setSyncState(snapshotRef.current.pendingSyncIds.length > 0 ? 'saving' : user ? 'synced' : 'idle');
    }
  }, [isOnline, syncState, user]);

  // Test connectivity & load public settings on mount
  useEffect(() => {
    let active = true;
    void (async () => {
      await testConnection();
      const publicSettings = await fetchPublicSettings();
      if (active && publicSettings) {
        setSnapshot((prev) => ({
          ...prev,
          settings: {
            ...DEFAULT_APP_SETTINGS,
            ...publicSettings,
            courseExamConfigs: {
              ...DEFAULT_APP_SETTINGS.courseExamConfigs,
              ...(publicSettings.courseExamConfigs || {}),
            },
          },
        }));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Merge cloud data with local data cleanly (newer updatedAt wins)
  const syncUserCloudData = useCallback(async (firebaseUser: User) => {
    setSyncState('saving');
    setSyncError(null);
    try {
      const [userProfile, adminFlag, cloud] = await Promise.all([
        upsertUserProfile(firebaseUser, snapshotRef.current.dailyGoal),
        checkIsFirestoreAdmin(firebaseUser),
        fetchUserCloudData(firebaseUser.uid),
      ]);
      setProfile(userProfile);
      setIsFirestoreAdmin(adminFlag);

      setSnapshot((prev) => {
        const mergedProgress: Record<string, QuestionProgress> = { ...prev.progress };
        for (const [qid, remote] of Object.entries(cloud.progress)) {
          const local = mergedProgress[qid];
          if (!local || (remote.updatedAt || '') > (local.updatedAt || '')) {
            mergedProgress[qid] = remote;
          }
        }

        const mergedWrong: Record<string, WrongQuestionRecord> = { ...prev.wrongQuestions };
        for (const [qid, remote] of Object.entries(cloud.wrongQuestions)) {
          const local = mergedWrong[qid];
          if (!local || (remote.updatedAt || '') > (local.updatedAt || '')) {
            mergedWrong[qid] = remote;
          }
        }

        const mergedNotes: Record<string, UserNote> = { ...prev.notes };
        for (const [nid, remote] of Object.entries(cloud.notes)) {
          const local = mergedNotes[nid];
          if (!local || (remote.updatedAt || '') > (local.updatedAt || '')) {
            mergedNotes[nid] = remote;
          }
        }

        const mergedFlashcards: Record<string, FlashcardProgress> = { ...prev.flashcards };
        for (const [cid, remote] of Object.entries(cloud.flashcards)) {
          const local = mergedFlashcards[cid];
          if (!local || (remote.updatedAt || '') > (local.updatedAt || '')) {
            mergedFlashcards[cid] = remote;
          }
        }

        const examById = new Map<string, ExamAttempt>();
        for (const e of [...cloud.examHistory, ...prev.examHistory]) {
          examById.set(e.id, e);
        }
        const mergedExams = Array.from(examById.values()).sort((a, b) =>
          (b.submittedAt || '').localeCompare(a.submittedAt || ''),
        );

        return {
          ...prev,
          progress: mergedProgress,
          wrongQuestions: mergedWrong,
          notes: mergedNotes,
          flashcards: mergedFlashcards,
          examHistory: mergedExams,
          dailyGoal: cloud.dailyGoal ?? prev.dailyGoal,
          lastSyncedAt: new Date().toISOString(),
          pendingSyncIds: [],
        };
      });

      setSyncState('synced');

      if (adminFlag) {
        try {
          const [usersList, remoteLogs] = await Promise.all([
            fetchUsersForAdmin(),
            fetchAuditLogsFromCloud(),
          ]);
          setCloudUsers(usersList);
          if (remoteLogs.length > 0) {
            setSnapshot((prev) => {
              const map = new Map<string, AdminAuditLog>();
              for (const l of [...remoteLogs, ...prev.auditLogs]) {
                map.set(l.id, l);
              }
              return {
                ...prev,
                auditLogs: Array.from(map.values())
                  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                  .slice(0, 200),
              };
            });
          }
        } catch {
          // Non-fatal if admin list fails
        }
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Không thể đồng bộ dữ liệu đám mây.');
      setSyncState('error');
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setIsAuthReady(true);
      if (firebaseUser) {
        void syncUserCloudData(firebaseUser);
      } else {
        setProfile(null);
        setIsFirestoreAdmin(false);
        setCloudUsers([]);
        setSyncState(navigator.onLine ? 'idle' : 'offline');
      }
    });
    return () => unsub();
  }, [syncUserCloudData]);

  const queueOrSync = useCallback(
    async (queueKey: string, task: (uid: string) => Promise<void>) => {
      if (!user) return;
      if (!isOnline) {
        setSyncState('offline');
        setSnapshot((prev) => ({
          ...prev,
          pendingSyncIds: Array.from(new Set([...prev.pendingSyncIds, queueKey])),
        }));
        return;
      }
      setSyncState('saving');
      setSyncError(null);
      try {
        await task(user.uid);
        setSnapshot((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          pendingSyncIds: prev.pendingSyncIds.filter((id) => id !== queueKey),
        }));
        setSyncState('synced');
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Lỗi lưu đám mây, đã giữ bản cục bộ.');
        setSyncState('error');
        setSnapshot((prev) => ({
          ...prev,
          pendingSyncIds: Array.from(new Set([...prev.pendingSyncIds, queueKey])),
        }));
      }
    },
    [isOnline, user],
  );

  // Flush pending local queue when reconnecting
  const manualSyncNow = useCallback(async () => {
    if (!user || !isOnline) return;
    setSyncState('saving');
    setSyncError(null);
    const snap = snapshotRef.current;
    try {
      const pending = Array.from(new Set(snap.pendingSyncIds));
      for (const key of pending) {
        if (key.startsWith('prog:')) {
          const qid = key.slice(5);
          const rec = snap.progress[qid];
          if (rec) await saveProgressToCloud(user.uid, rec);
        } else if (key.startsWith('wrong:')) {
          const qid = key.slice(6);
          const rec = snap.wrongQuestions[qid];
          if (rec) await saveWrongQuestionToCloud(user.uid, rec);
        } else if (key.startsWith('exam:')) {
          const eid = key.slice(5);
          const attempt = snap.examHistory.find((e) => e.id === eid);
          if (attempt) await saveExamAttemptToCloud(user.uid, attempt);
        } else if (key.startsWith('note:')) {
          const nid = key.slice(5);
          const note = snap.notes[nid];
          if (note) await saveNoteToCloud(user.uid, note);
        } else if (key.startsWith('card:')) {
          const cid = key.slice(5);
          const card = snap.flashcards[cid];
          if (card) await saveFlashcardProgressToCloud(user.uid, card);
        } else if (key === 'dailyGoal') {
          await saveDailyGoalToCloud(user.uid, snap.dailyGoal);
        }
      }
      await syncUserCloudData(user);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Đồng bộ lại thất bại.');
      setSyncState('error');
    }
  }, [isOnline, syncUserCloudData, user]);

  useEffect(() => {
    if (isOnline && user && snapshot.pendingSyncIds.length > 0) {
      void manualSyncNow();
    }
  }, [isOnline, manualSyncNow, snapshot.pendingSyncIds.length, user]);

  // Merged catalog (base JSON + admin overrides + custom records)
  const courses = useMemo<Course[]>(() => {
    const map = new Map<string, Course>();
    for (const c of BASE_COURSES) map.set(c.id, { ...c });
    for (const c of snapshot.customCourses) map.set(c.id, { ...c });
    // Apply settings colors / exam configs
    return Array.from(map.values()).map((c) => {
      const cfg = snapshot.settings.courseExamConfigs[c.id];
      return cfg
        ? {
            ...c,
            color: cfg.color || c.color,
            defaultExamCount: cfg.questionCount || c.defaultExamCount,
            defaultExamMinutes: cfg.timeMinutes || c.defaultExamMinutes,
          }
        : c;
    });
  }, [snapshot.customCourses, snapshot.settings.courseExamConfigs]);

  const lessons = useMemo<Lesson[]>(() => {
    const map = new Map<string, Lesson>();
    for (const l of BASE_LESSONS) map.set(l.id, { ...l });
    for (const l of snapshot.customLessons) map.set(l.id, { ...l });
    return Array.from(map.values());
  }, [snapshot.customLessons]);

  const questions = useMemo<Question[]>(() => {
    const map = new Map<string, Question>();
    for (const q of BASE_QUESTIONS) map.set(q.id, q);
    for (const q of snapshot.customQuestions) map.set(q.id, q);
    for (const [qid, override] of Object.entries(snapshot.questionOverrides)) {
      map.set(qid, override);
    }
    return Array.from(map.values());
  }, [snapshot.customQuestions, snapshot.questionOverrides]);

  // Learner actions
  const recordAnswer = useCallback(
    ({
      question,
      selectedOptionIds,
      isCorrect,
      selfScore,
      flaggedUncertain,
    }: {
      question: Question;
      selectedOptionIds: string[];
      isCorrect: boolean;
      selfScore?: 'correct' | 'wrong';
      flaggedUncertain?: boolean;
    }) => {
      const now = new Date().toISOString();
      let nextProg!: QuestionProgress;
      let nextWrong: WrongQuestionRecord | null = null;

      setSnapshot((prev) => {
        const prevProg = prev.progress[question.id];
        nextProg = {
          questionId: question.id,
          courseId: question.courseId,
          lessonId: question.lessonId,
          attempts: (prevProg?.attempts ?? 0) + 1,
          correctCount: (prevProg?.correctCount ?? 0) + (isCorrect ? 1 : 0),
          wrongCount: (prevProg?.wrongCount ?? 0) + (isCorrect ? 0 : 1),
          lastSelectedOptionIds: selectedOptionIds,
          lastSelfScore: selfScore,
          lastIsCorrect: isCorrect,
          flaggedUncertain: flaggedUncertain ?? prevProg?.flaggedUncertain ?? false,
          mastered: isCorrect ? (prevProg?.wrongCount ?? 0) === 0 || prevProg?.mastered : false,
          updatedAt: now,
        };

        const wrongMap = { ...prev.wrongQuestions };
        if (!isCorrect) {
          const prevW = wrongMap[question.id];
          nextWrong = {
            questionId: question.id,
            courseId: question.courseId,
            lessonId: question.lessonId,
            wrongCount: (prevW?.wrongCount ?? 0) + 1,
            lastWrongAt: now,
            mastered: false,
            flaggedUncertain: flaggedUncertain ?? prevW?.flaggedUncertain ?? nextProg.flaggedUncertain,
            note: prevW?.note ?? prev.notes[`q-${question.id}`]?.content ?? '',
            updatedAt: now,
          };
          wrongMap[question.id] = nextWrong;
        } else if (wrongMap[question.id]) {
          // Keep in wrong bank for review but update timestamp & mastered only when user marks or re-masters manually
          nextWrong = {
            ...wrongMap[question.id],
            updatedAt: now,
          };
          wrongMap[question.id] = nextWrong;
        }

        return {
          ...prev,
          progress: { ...prev.progress, [question.id]: nextProg },
          wrongQuestions: wrongMap,
        };
      });

      void queueOrSync(`prog:${question.id}`, (uid) => saveProgressToCloud(uid, nextProg));
      if (nextWrong) {
        const w = nextWrong;
        void queueOrSync(`wrong:${question.id}`, (uid) => saveWrongQuestionToCloud(uid, w));
      }
    },
    [queueOrSync],
  );

  const toggleFlagUncertain = useCallback(
    (question: Question) => {
      const now = new Date().toISOString();
      let updatedProg!: QuestionProgress;
      let updatedWrong: WrongQuestionRecord | null = null;

      setSnapshot((prev) => {
        const prevProg = prev.progress[question.id];
        const nextFlag = !(prevProg?.flaggedUncertain || prev.wrongQuestions[question.id]?.flaggedUncertain);
        updatedProg = {
          questionId: question.id,
          courseId: question.courseId,
          lessonId: question.lessonId,
          attempts: prevProg?.attempts ?? 0,
          correctCount: prevProg?.correctCount ?? 0,
          wrongCount: prevProg?.wrongCount ?? 0,
          lastSelectedOptionIds: prevProg?.lastSelectedOptionIds ?? [],
          lastSelfScore: prevProg?.lastSelfScore,
          lastIsCorrect: prevProg?.lastIsCorrect ?? false,
          flaggedUncertain: nextFlag,
          mastered: prevProg?.mastered ?? false,
          updatedAt: now,
        };
        const wrongMap = { ...prev.wrongQuestions };
        if (wrongMap[question.id]) {
          updatedWrong = {
            ...wrongMap[question.id],
            flaggedUncertain: nextFlag,
            updatedAt: now,
          };
          wrongMap[question.id] = updatedWrong;
        }
        return {
          ...prev,
          progress: { ...prev.progress, [question.id]: updatedProg },
          wrongQuestions: wrongMap,
        };
      });

      void queueOrSync(`prog:${question.id}`, (uid) => saveProgressToCloud(uid, updatedProg));
      if (updatedWrong) {
        const w = updatedWrong;
        void queueOrSync(`wrong:${question.id}`, (uid) => saveWrongQuestionToCloud(uid, w));
      }
    },
    [queueOrSync],
  );

  const setWrongMastered = useCallback(
    (questionId: string, mastered: boolean) => {
      const now = new Date().toISOString();
      let updatedWrong: WrongQuestionRecord | null = null;
      let updatedProg: QuestionProgress | null = null;

      setSnapshot((prev) => {
        const existingW = prev.wrongQuestions[questionId];
        if (!existingW) return prev;
        updatedWrong = { ...existingW, mastered, updatedAt: now };
        const existingP = prev.progress[questionId];
        const nextProgress = { ...prev.progress };
        if (existingP) {
          updatedProg = { ...existingP, mastered, updatedAt: now };
          nextProgress[questionId] = updatedProg;
        }
        return {
          ...prev,
          wrongQuestions: { ...prev.wrongQuestions, [questionId]: updatedWrong },
          progress: nextProgress,
        };
      });

      if (updatedWrong) {
        const w = updatedWrong;
        void queueOrSync(`wrong:${questionId}`, (uid) => saveWrongQuestionToCloud(uid, w));
      }
      if (updatedProg) {
        const p = updatedProg;
        void queueOrSync(`prog:${questionId}`, (uid) => saveProgressToCloud(uid, p));
      }
    },
    [queueOrSync],
  );

  const removeWrongQuestion = useCallback(
    (questionId: string) => {
      setSnapshot((prev) => {
        const nextWrong = { ...prev.wrongQuestions };
        delete nextWrong[questionId];
        return { ...prev, wrongQuestions: nextWrong };
      });
      if (user && isOnline) {
        void deleteWrongQuestionFromCloud(user.uid, questionId).catch(() => {});
      }
    },
    [isOnline, user],
  );

  const saveQuestionNote = useCallback(
    (question: Question, content: string) => {
      const now = new Date().toISOString();
      const noteId = `q-${question.id}`;
      const note: UserNote = {
        noteId,
        questionId: question.id,
        courseId: question.courseId,
        content,
        updatedAt: now,
      };
      let updatedWrong: WrongQuestionRecord | null = null;

      setSnapshot((prev) => {
        const wrongMap = { ...prev.wrongQuestions };
        if (wrongMap[question.id]) {
          updatedWrong = { ...wrongMap[question.id], note: content, updatedAt: now };
          wrongMap[question.id] = updatedWrong;
        }
        return {
          ...prev,
          notes: { ...prev.notes, [noteId]: note },
          wrongQuestions: wrongMap,
        };
      });

      void queueOrSync(`note:${noteId}`, (uid) => saveNoteToCloud(uid, note));
      if (updatedWrong) {
        const w = updatedWrong;
        void queueOrSync(`wrong:${question.id}`, (uid) => saveWrongQuestionToCloud(uid, w));
      }
    },
    [queueOrSync],
  );

  const recordExamAttempt = useCallback(
    (attempt: ExamAttempt) => {
      const now = attempt.submittedAt || new Date().toISOString();
      const changedProg: QuestionProgress[] = [];
      const changedWrong: WrongQuestionRecord[] = [];

      setSnapshot((prev) => {
        const nextProgress = { ...prev.progress };
        const nextWrong = { ...prev.wrongQuestions };

        for (const ans of attempt.answers) {
          if (ans.skipped) continue;
          const prevP = nextProgress[ans.questionId];
          const rec: QuestionProgress = {
            questionId: ans.questionId,
            courseId: ans.courseId,
            lessonId: prevP?.lessonId ?? '',
            attempts: (prevP?.attempts ?? 0) + 1,
            correctCount: (prevP?.correctCount ?? 0) + (ans.isCorrect ? 1 : 0),
            wrongCount: (prevP?.wrongCount ?? 0) + (ans.isCorrect ? 0 : 1),
            lastSelectedOptionIds: ans.selectedOptionIds,
            lastSelfScore: ans.selfScore,
            lastIsCorrect: ans.isCorrect,
            flaggedUncertain: ans.flagged || prevP?.flaggedUncertain || false,
            mastered: ans.isCorrect ? prevP?.mastered ?? false : false,
            updatedAt: now,
          };
          nextProgress[ans.questionId] = rec;
          changedProg.push(rec);

          if (!ans.isCorrect) {
            const prevW = nextWrong[ans.questionId];
            const wRec: WrongQuestionRecord = {
              questionId: ans.questionId,
              courseId: ans.courseId,
              lessonId: prevW?.lessonId ?? prevP?.lessonId ?? '',
              wrongCount: (prevW?.wrongCount ?? 0) + 1,
              lastWrongAt: now,
              mastered: false,
              flaggedUncertain: ans.flagged || prevW?.flaggedUncertain || false,
              note: prevW?.note ?? prev.notes[`q-${ans.questionId}`]?.content ?? '',
              updatedAt: now,
            };
            nextWrong[ans.questionId] = wRec;
            changedWrong.push(wRec);
          }
        }

        return {
          ...prev,
          progress: nextProgress,
          wrongQuestions: nextWrong,
          examHistory: [attempt, ...prev.examHistory].slice(0, 100),
        };
      });

      void queueOrSync(`exam:${attempt.id}`, (uid) => saveExamAttemptToCloud(uid, attempt));
      if (user && isOnline) {
        // Persist wrong questions from exam attempt cleanly
        void Promise.all([
          ...changedWrong.slice(0, 60).map((w) => saveWrongQuestionToCloud(user.uid, w)),
          ...changedProg.slice(0, 60).map((p) => saveProgressToCloud(user.uid, p)),
        ]).catch(() => {});
      }
    },
    [isOnline, queueOrSync, user],
  );

  const setFlashcardStatus = useCallback(
    (cardId: string, status: 'known' | 'learning') => {
      const now = new Date().toISOString();
      let updated!: FlashcardProgress;
      setSnapshot((prev) => {
        const existing = prev.flashcards[cardId];
        updated = {
          cardId,
          status,
          reviewCount: (existing?.reviewCount ?? 0) + 1,
          updatedAt: now,
        };
        return {
          ...prev,
          flashcards: { ...prev.flashcards, [cardId]: updated },
        };
      });
      void queueOrSync(`card:${cardId}`, (uid) => saveFlashcardProgressToCloud(uid, updated));
    },
    [queueOrSync],
  );

  const setDailyGoal = useCallback(
    (goal: number) => {
      const clamped = Math.max(5, Math.min(300, Math.round(goal)));
      setSnapshot((prev) => ({ ...prev, dailyGoal: clamped }));
      void queueOrSync('dailyGoal', (uid) => saveDailyGoalToCloud(uid, clamped));
    },
    [queueOrSync],
  );

  const signIn = useCallback(async () => {
    setSyncError(null);
    await signInWithGoogle();
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const importSnapshot = useCallback((incoming: StudyStoreSnapshot) => {
    setSnapshot((prev) => ({
      ...incoming,
      questionOverrides: Object.keys(incoming.questionOverrides).length
        ? incoming.questionOverrides
        : prev.questionOverrides,
      customQuestions: incoming.customQuestions.length ? incoming.customQuestions : prev.customQuestions,
      customCourses: incoming.customCourses.length ? incoming.customCourses : prev.customCourses,
      customLessons: incoming.customLessons.length ? incoming.customLessons : prev.customLessons,
      settings: incoming.settings || prev.settings,
      auditLogs: incoming.auditLogs.length ? incoming.auditLogs : prev.auditLogs,
      importDrafts: incoming.importDrafts.length ? incoming.importDrafts : prev.importDrafts,
    }));
  }, []);

  const resetLearnerProgress = useCallback(() => {
    setSnapshot((prev) => {
      const empty = createEmptySnapshot();
      return {
        ...empty,
        questionOverrides: prev.questionOverrides,
        customQuestions: prev.customQuestions,
        customCourses: prev.customCourses,
        customLessons: prev.customLessons,
        settings: prev.settings,
        auditLogs: prev.auditLogs,
        importDrafts: prev.importDrafts,
      };
    });
  }, []);

  // Audit helper
  const appendAudit = useCallback(
    async (
      action: string,
      targetType: AdminAuditLog['targetType'],
      targetId: string,
      summary: string,
      beforeObj?: unknown,
      afterObj?: unknown,
    ) => {
      const log: AdminAuditLog = {
        id: makeId('audit'),
        actorUid: user?.uid || 'local-preview',
        actorEmail: user?.email || 'Bản xem trước cục bộ',
        action,
        targetType,
        targetId,
        summary,
        beforeJson: beforeObj !== undefined ? JSON.stringify(beforeObj) : undefined,
        afterJson: afterObj !== undefined ? JSON.stringify(afterObj) : undefined,
        createdAt: new Date().toISOString(),
      };
      setSnapshot((prev) => ({
        ...prev,
        auditLogs: [log, ...prev.auditLogs].slice(0, 200),
      }));
      if (isFirestoreAdmin && isOnline) {
        try {
          await saveAuditLogToCloud(log);
        } catch {
          // Recorded locally
        }
      }
    },
    [isFirestoreAdmin, isOnline, user],
  );

  // Admin actions
  const upsertQuestion = useCallback(
    async (question: Question, isNew: boolean, reason?: string) => {
      const prevQuestion = snapshotRef.current.questionOverrides[question.id] ??
        snapshotRef.current.customQuestions.find((q) => q.id === question.id) ??
        BASE_QUESTIONS.find((q) => q.id === question.id);

      const updated: Question = {
        ...question,
        updatedAt: new Date().toISOString(),
      };

      setSnapshot((prev) => {
        if (isNew && !BASE_QUESTIONS.some((q) => q.id === updated.id)) {
          const exists = prev.customQuestions.some((q) => q.id === updated.id);
          return {
            ...prev,
            customQuestions: exists
              ? prev.customQuestions.map((q) => (q.id === updated.id ? updated : q))
              : [updated, ...prev.customQuestions],
          };
        }
        return {
          ...prev,
          questionOverrides: {
            ...prev.questionOverrides,
            [updated.id]: updated,
          },
        };
      });

      if (isFirestoreAdmin && isOnline) {
        await saveQuestionToCloud(updated);
      }

      await appendAudit(
        isNew ? 'Tạo câu hỏi' : 'Cập nhật câu hỏi',
        'question',
        updated.id,
        reason || `${isNew ? 'Thêm' : 'Sửa'} câu ${updated.sourceNumber} (${updated.courseId.toUpperCase()})`,
        prevQuestion,
        updated,
      );
    },
    [appendAudit, isFirestoreAdmin, isOnline],
  );

  const upsertCourse = useCallback(
    async (course: Course, isNew: boolean) => {
      const prevCourse = courses.find((c) => c.id === course.id);
      const updated: Course = { ...course, updatedAt: new Date().toISOString() };
      setSnapshot((prev) => {
        const exists = prev.customCourses.some((c) => c.id === updated.id);
        return {
          ...prev,
          customCourses: exists
            ? prev.customCourses.map((c) => (c.id === updated.id ? updated : c))
            : [...prev.customCourses, updated],
        };
      });
      if (isFirestoreAdmin && isOnline) {
        await saveCourseToCloud(updated);
      }
      await appendAudit(
        isNew ? 'Thêm môn học' : 'Cập nhật môn học',
        'course',
        updated.id,
        `${isNew ? 'Tạo' : 'Sửa'} môn ${updated.code} – ${updated.name}`,
        prevCourse,
        updated,
      );
    },
    [appendAudit, courses, isFirestoreAdmin, isOnline],
  );

  const upsertLesson = useCallback(
    async (lesson: Lesson, isNew: boolean) => {
      const prevLesson = lessons.find((l) => l.id === lesson.id);
      setSnapshot((prev) => {
        const exists = prev.customLessons.some((l) => l.id === lesson.id);
        return {
          ...prev,
          customLessons: exists
            ? prev.customLessons.map((l) => (l.id === lesson.id ? lesson : l))
            : [...prev.customLessons, lesson],
        };
      });
      if (isFirestoreAdmin && isOnline) {
        await saveLessonToCloud(lesson);
      }
      await appendAudit(
        isNew ? 'Thêm bài học' : 'Cập nhật bài học',
        'lesson',
        lesson.id,
        `${isNew ? 'Tạo' : 'Sửa'} bài: ${lesson.title}`,
        prevLesson,
        lesson,
      );
    },
    [appendAudit, isFirestoreAdmin, isOnline, lessons],
  );

  const updateAppSettings = useCallback(
    async (nextSettings: AppSettings) => {
      const prevSettings = snapshotRef.current.settings;
      const updated: AppSettings = {
        ...nextSettings,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.email || 'local-preview',
      };
      setSnapshot((prev) => ({ ...prev, settings: updated }));
      if (isFirestoreAdmin && isOnline) {
        await saveSettingsToCloud(updated);
      }
      await appendAudit(
        'Cập nhật cài đặt',
        'settings',
        'app',
        `Cập nhật cấu hình hệ thống (${updated.siteName})`,
        prevSettings,
        updated,
      );
    },
    [appendAudit, isFirestoreAdmin, isOnline, user],
  );

  const createImportDraft = useCallback(
    async (draft: ImportDraft) => {
      setSnapshot((prev) => ({
        ...prev,
        importDrafts: [draft, ...prev.importDrafts],
      }));
      if (isFirestoreAdmin && isOnline) {
        await saveImportDraftToCloud(draft);
      }
      await appendAudit(
        'Tạo bản nháp nhập liệu',
        'import',
        draft.id,
        `Tạo bản nháp ${draft.fileName} (${draft.itemCount} câu, chưa xuất bản)`,
        undefined,
        { id: draft.id, itemCount: draft.itemCount, status: 'draft' },
      );
    },
    [appendAudit, isFirestoreAdmin, isOnline],
  );

  const approveImportDraft = useCallback(
    async (draftId: string) => {
      const draft = snapshotRef.current.importDrafts.find((d) => d.id === draftId);
      if (!draft || draft.status === 'approved') return;
      const publishedItems = draft.items.map((item) => ({
        ...item,
        published: true,
        updatedAt: new Date().toISOString(),
      }));

      setSnapshot((prev) => ({
        ...prev,
        customQuestions: [...publishedItems, ...prev.customQuestions],
        importDrafts: prev.importDrafts.map((d) =>
          d.id === draftId ? { ...d, status: 'approved' } : d,
        ),
      }));

      if (isFirestoreAdmin && isOnline) {
        await saveImportDraftToCloud({ ...draft, status: 'approved' });
        for (const q of publishedItems.slice(0, 50)) {
          await saveQuestionToCloud(q);
        }
      }

      await appendAudit(
        'Duyệt nhập hàng loạt',
        'import',
        draftId,
        `Xuất bản thủ công ${publishedItems.length} câu từ bản nháp ${draft.fileName}`,
        { status: 'draft' },
        { status: 'approved', publishedCount: publishedItems.length },
      );
    },
    [appendAudit, isFirestoreAdmin, isOnline],
  );

  const rejectImportDraft = useCallback(
    (draftId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        importDrafts: prev.importDrafts.map((d) =>
          d.id === draftId ? { ...d, status: 'rejected' } : d,
        ),
      }));
      void appendAudit('Từ chối bản nháp', 'import', draftId, `Từ chối bản nháp ${draftId}`);
    },
    [appendAudit],
  );

  const restoreFromAuditLog = useCallback(
    async (log: AdminAuditLog): Promise<boolean> => {
      if (!log.beforeJson) return false;
      try {
        const beforeData = JSON.parse(log.beforeJson);
        if (log.targetType === 'question' && beforeData?.id) {
          await upsertQuestion(beforeData as Question, false, `Khôi phục từ nhật ký ${log.id}`);
          return true;
        }
        if (log.targetType === 'course' && beforeData?.id) {
          await upsertCourse(beforeData as Course, false);
          return true;
        }
        if (log.targetType === 'lesson' && beforeData?.id) {
          await upsertLesson(beforeData as Lesson, false);
          return true;
        }
        if (log.targetType === 'settings' && beforeData?.siteName) {
          await updateAppSettings(beforeData as AppSettings);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [updateAppSettings, upsertCourse, upsertLesson, upsertQuestion],
  );

  const refreshAdminData = useCallback(async () => {
    if (!isFirestoreAdmin || !isOnline) return;
    try {
      const [usersList, remoteLogs] = await Promise.all([
        fetchUsersForAdmin(),
        fetchAuditLogsFromCloud(),
      ]);
      setCloudUsers(usersList);
      setSnapshot((prev) => {
        const map = new Map<string, AdminAuditLog>();
        for (const l of [...remoteLogs, ...prev.auditLogs]) map.set(l.id, l);
        return {
          ...prev,
          auditLogs: Array.from(map.values())
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 200),
        };
      });
    } catch {
      // ignore
    }
  }, [isFirestoreAdmin, isOnline]);

  const adminResetCustomContent = useCallback(() => {
    setSnapshot((prev) => ({
      ...prev,
      questionOverrides: {},
      customQuestions: [],
      customCourses: [],
      customLessons: [],
      importDrafts: [],
      settings: { ...DEFAULT_APP_SETTINGS },
    }));
    void appendAudit(
      'Khôi phục nội dung gốc',
      'reset',
      'catalog',
      'Đặt lại toàn bộ chỉnh sửa cục bộ về bộ dữ liệu gốc 946 câu',
    );
  }, [appendAudit]);

  return {
    snapshot,
    user,
    profile,
    isAuthReady,
    isFirestoreAdmin,
    isOnline,
    syncState,
    syncError,
    courses,
    lessons,
    questions,
    summaries: BASE_SUMMARIES,
    flashcards: BASE_FLASHCARDS,
    cloudUsers,
    recordAnswer,
    toggleFlagUncertain,
    setWrongMastered,
    removeWrongQuestion,
    saveQuestionNote,
    recordExamAttempt,
    setFlashcardStatus,
    setDailyGoal,
    signIn,
    signOut,
    manualSyncNow,
    importSnapshot,
    resetLearnerProgress,
    upsertQuestion,
    upsertCourse,
    upsertLesson,
    updateAppSettings,
    createImportDraft,
    approveImportDraft,
    rejectImportDraft,
    restoreFromAuditLog,
    refreshAdminData,
    adminResetCustomContent,
  };
}
