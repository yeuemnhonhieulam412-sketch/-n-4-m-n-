import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { signInWithPopup, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { auth, db, googleProvider } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { isEmailMatchingAdmin } from '../config/adminConfig';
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
  UserNote,
  UserProfile,
  WrongQuestionRecord,
} from '../types/study';

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export async function checkIsFirestoreAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return isEmailMatchingAdmin(user.email, user.emailVerified);
  }
}

export async function upsertUserProfile(user: User, dailyGoal = 30): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const existing = await getDoc(ref);
    const now = new Date().toISOString();
    if (existing.exists()) {
      const data = existing.data() as UserProfile;
      await updateDoc(ref, {
        displayName: user.displayName || data.displayName || 'Học viên',
        photoURL: user.photoURL || '',
        lastActiveAt: now,
      });
      return {
        ...data,
        displayName: user.displayName || data.displayName || 'Học viên',
        photoURL: user.photoURL || '',
        lastActiveAt: now,
      };
    }
    const profile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || 'Học viên',
      photoURL: user.photoURL || '',
      role: 'student',
      dailyGoal,
      lastActiveAt: now,
      createdAt: now,
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserCloudData(uid: string): Promise<{
  progress: Record<string, QuestionProgress>;
  wrongQuestions: Record<string, WrongQuestionRecord>;
  examHistory: ExamAttempt[];
  notes: Record<string, UserNote>;
  flashcards: Record<string, FlashcardProgress>;
  dailyGoal?: number;
}> {
  const progress: Record<string, QuestionProgress> = {};
  const wrongQuestions: Record<string, WrongQuestionRecord> = {};
  const examHistory: ExamAttempt[] = [];
  const notes: Record<string, UserNote> = {};
  const flashcards: Record<string, FlashcardProgress> = {};
  let dailyGoal: number | undefined;

  try {
    const userDoc = await getDoc(doc(db, 'users', uid));
    if (userDoc.exists()) {
      const d = userDoc.data();
      if (typeof d.dailyGoal === 'number') dailyGoal = d.dailyGoal;
    }

    const [progSnap, wrongSnap, examSnap, noteSnap, flashSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'progress'), limit(1200))),
      getDocs(query(collection(db, 'users', uid, 'wrongQuestions'), limit(1200))),
      getDocs(
        query(
          collection(db, 'users', uid, 'examHistory'),
          orderBy('submittedAt', 'desc'),
          limit(100)
        )
      ),
      getDocs(query(collection(db, 'users', uid, 'notes'), limit(500))),
      getDocs(query(collection(db, 'users', uid, 'flashcards'), limit(300))),
    ]);

    progSnap.forEach((s) => {
      const data = s.data() as QuestionProgress;
      progress[data.questionId || s.id] = data;
    });
    wrongSnap.forEach((s) => {
      const data = s.data() as WrongQuestionRecord;
      wrongQuestions[data.questionId || s.id] = data;
    });
    examSnap.forEach((s) => {
      examHistory.push(s.data() as ExamAttempt);
    });
    noteSnap.forEach((s) => {
      const data = s.data() as UserNote;
      notes[data.noteId || s.id] = data;
    });
    flashSnap.forEach((s) => {
      const data = s.data() as FlashcardProgress;
      flashcards[data.cardId || s.id] = data;
    });

    return { progress, wrongQuestions, examHistory, notes, flashcards, dailyGoal };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function saveProgressToCloud(
  uid: string,
  record: QuestionProgress
): Promise<void> {
  const path = `users/${uid}/progress/${record.questionId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'progress', record.questionId), record, {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveWrongQuestionToCloud(
  uid: string,
  record: WrongQuestionRecord
): Promise<void> {
  const path = `users/${uid}/wrongQuestions/${record.questionId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'wrongQuestions', record.questionId), record, {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWrongQuestionFromCloud(
  uid: string,
  questionId: string
): Promise<void> {
  const path = `users/${uid}/wrongQuestions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wrongQuestions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveExamAttemptToCloud(
  uid: string,
  attempt: ExamAttempt
): Promise<void> {
  const path = `users/${uid}/examHistory/${attempt.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'examHistory', attempt.id), attempt);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveNoteToCloud(uid: string, note: UserNote): Promise<void> {
  const path = `users/${uid}/notes/${note.noteId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notes', note.noteId), note, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveFlashcardProgressToCloud(
  uid: string,
  card: FlashcardProgress
): Promise<void> {
  const path = `users/${uid}/flashcards/${card.cardId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'flashcards', card.cardId), card, {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDailyGoalToCloud(uid: string, dailyGoal: number): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      dailyGoal,
      lastActiveAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublicSettings(): Promise<AppSettings | null> {
  const path = 'settings/app';
  try {
    const snap = await getDoc(doc(db, 'settings', 'app'));
    return snap.exists() ? (snap.data() as AppSettings) : null;
  } catch {
    return null;
  }
}

export async function saveSettingsToCloud(settings: AppSettings): Promise<void> {
  const path = 'settings/app';
  try {
    await setDoc(doc(db, 'settings', 'app'), {
      ...settings,
      updatedAt: new Date().toISOString(),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveQuestionToCloud(question: Question): Promise<void> {
  const path = `questions/${question.id}`;
  try {
    await setDoc(doc(db, 'questions', question.id), {
      ...question,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCourseToCloud(course: Course): Promise<void> {
  const path = `courses/${course.id}`;
  try {
    await setDoc(doc(db, 'courses', course.id), {
      ...course,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLessonToCloud(lesson: Lesson): Promise<void> {
  const path = `lessons/${lesson.id}`;
  try {
    await setDoc(doc(db, 'lessons', lesson.id), lesson);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAuditLogToCloud(log: AdminAuditLog): Promise<void> {
  const path = `adminAuditLogs/${log.id}`;
  try {
    await setDoc(doc(db, 'adminAuditLogs', log.id), log);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAuditLogsFromCloud(): Promise<AdminAuditLog[]> {
  const path = 'adminAuditLogs';
  try {
    const snap = await getDocs(
      query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(100))
    );
    const list: AdminAuditLog[] = [];
    snap.forEach((s) => list.push(s.data() as AdminAuditLog));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    const list: UserProfile[] = [];
    snap.forEach((s) => list.push(s.data() as UserProfile));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveImportDraftToCloud(draft: ImportDraft): Promise<void> {
  const path = `importDrafts/${draft.id}`;
  try {
    await setDoc(doc(db, 'importDrafts', draft.id), {
      id: draft.id,
      fileName: draft.fileName,
      format: draft.format,
      itemCount: draft.itemCount,
      status: draft.status,
      summary: draft.summary,
      createdBy: draft.createdBy,
      createdAt: draft.createdAt,
      items: draft.items.slice(0, 100),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
