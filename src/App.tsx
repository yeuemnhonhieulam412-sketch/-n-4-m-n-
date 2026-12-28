import { useMemo, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { LessonsView } from './components/LessonsView';
import { PracticeView } from './components/PracticeView';
import { WrongQuestionsView } from './components/WrongQuestionsView';
import { MemoryView } from './components/MemoryView';
import { MockExamView } from './components/MockExamView';
import { HistoryView } from './components/HistoryView';
import { AccountView } from './components/AccountView';
import { AdminView } from './components/AdminView';
import { useStudyStore } from './hooks/useStudyStore';
import type { AppView, VerificationStatus } from './types/study';

function StudyHubApp() {
  const store = useStudyStore();
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [lessonsInitialCourse, setLessonsInitialCourse] = useState<string | undefined>(undefined);
  const [practiceInitialCourse, setPracticeInitialCourse] = useState<string | undefined>(undefined);
  const [practiceInitialVerification, setPracticeInitialVerification] = useState<
    VerificationStatus | 'all' | 'needs_attention' | undefined
  >(undefined);
  const [examInitialCourse, setExamInitialCourse] = useState<string | undefined>(undefined);

  const wrongUnmasteredCount = useMemo(
    () => Object.values(store.snapshot.wrongQuestions).filter((w) => !w.mastered).length,
    [store.snapshot.wrongQuestions],
  );

  const publishedCourses = useMemo(
    () => store.courses.filter((c) => c.published !== false),
    [store.courses],
  );
  const publishedLessons = useMemo(
    () => store.lessons.filter((l) => l.published !== false),
    [store.lessons],
  );
  const publishedQuestions = useMemo(
    () => store.questions.filter((q) => q.published !== false),
    [store.questions],
  );

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    if (view !== 'practice') {
      setPracticeInitialVerification(undefined);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenLessons = (courseId?: string) => {
    setLessonsInitialCourse(courseId);
    handleNavigate('lessons');
  };

  const handleOpenPractice = (
    courseId?: string,
    verification?: VerificationStatus | 'all' | 'needs_attention',
  ) => {
    setPracticeInitialCourse(courseId);
    setPracticeInitialVerification(verification);
    handleNavigate('practice');
  };

  const handleOpenExam = (courseId?: string) => {
    setExamInitialCourse(courseId);
    handleNavigate('exam');
  };

  return (
    <AppShell
      activeView={activeView}
      onNavigate={handleNavigate}
      siteName={store.snapshot.settings.siteName}
      tagline={store.snapshot.settings.tagline}
      announcement={store.snapshot.settings.announcement}
      maintenanceMode={store.snapshot.settings.maintenanceMode}
      syncState={store.syncState}
      pendingSyncCount={store.snapshot.pendingSyncIds.length}
      isSignedIn={Boolean(store.user)}
      userEmail={store.user?.email ?? undefined}
      userName={store.profile?.displayName ?? store.user?.displayName ?? undefined}
      wrongCount={wrongUnmasteredCount}
      isAdmin={store.isFirestoreAdmin}
    >
      {activeView === 'dashboard' && (
        <DashboardView
          courses={publishedCourses}
          questions={publishedQuestions}
          progressMap={store.snapshot.progress}
          wrongMap={store.snapshot.wrongQuestions}
          examHistory={store.snapshot.examHistory}
          dailyGoal={store.snapshot.dailyGoal}
          onNavigate={handleNavigate}
          onOpenLessons={handleOpenLessons}
          onOpenPractice={handleOpenPractice}
          onOpenExam={handleOpenExam}
        />
      )}

      {activeView === 'lessons' && (
        <LessonsView
          courses={publishedCourses}
          lessons={publishedLessons}
          questions={publishedQuestions}
          progressMap={store.snapshot.progress}
          wrongMap={store.snapshot.wrongQuestions}
          notesMap={store.snapshot.notes}
          initialCourseId={lessonsInitialCourse}
          onRecordAnswer={store.recordAnswer}
          onToggleFlag={store.toggleFlagUncertain}
          onSaveNote={store.saveQuestionNote}
        />
      )}

      {activeView === 'practice' && (
        <PracticeView
          courses={publishedCourses}
          lessons={publishedLessons}
          questions={publishedQuestions}
          progressMap={store.snapshot.progress}
          wrongMap={store.snapshot.wrongQuestions}
          notesMap={store.snapshot.notes}
          initialCourseId={practiceInitialCourse}
          initialVerification={practiceInitialVerification}
          onRecordAnswer={store.recordAnswer}
          onToggleFlag={store.toggleFlagUncertain}
          onSaveNote={store.saveQuestionNote}
        />
      )}

      {activeView === 'wrong' && (
        <WrongQuestionsView
          courses={publishedCourses}
          questions={publishedQuestions}
          progressMap={store.snapshot.progress}
          wrongMap={store.snapshot.wrongQuestions}
          notesMap={store.snapshot.notes}
          onRecordAnswer={store.recordAnswer}
          onToggleFlag={store.toggleFlagUncertain}
          onSaveNote={store.saveQuestionNote}
          onSetMastered={store.setWrongMastered}
          onRemoveWrong={store.removeWrongQuestion}
        />
      )}

      {activeView === 'memory' && (
        <MemoryView
          courses={publishedCourses}
          summaries={store.summaries}
          flashcards={store.flashcards}
          flashcardStatusMap={store.snapshot.flashcards}
          onSetFlashcardStatus={store.setFlashcardStatus}
        />
      )}

      {activeView === 'exam' && (
        <MockExamView
          courses={publishedCourses}
          questions={publishedQuestions}
          initialCourseId={examInitialCourse}
          onSaveAttempt={store.recordExamAttempt}
          onOpenHistory={() => handleNavigate('history')}
        />
      )}

      {activeView === 'history' && (
        <HistoryView
          courses={publishedCourses}
          questions={publishedQuestions}
          examHistory={store.snapshot.examHistory}
          onStartExam={handleOpenExam}
        />
      )}

      {activeView === 'account' && (
        <AccountView
          snapshot={store.snapshot}
          courses={publishedCourses}
          questions={publishedQuestions}
          user={store.user}
          profile={store.profile}
          isFirestoreAdmin={store.isFirestoreAdmin}
          isOnline={store.isOnline}
          syncState={store.syncState}
          syncError={store.syncError}
          onSignIn={store.signIn}
          onSignOut={store.signOut}
          onManualSync={store.manualSyncNow}
          onSetDailyGoal={store.setDailyGoal}
          onImportSnapshot={store.importSnapshot}
          onResetProgress={store.resetLearnerProgress}
          onOpenAdmin={() => handleNavigate('admin')}
        />
      )}

      {activeView === 'admin' && (
        <AdminView
          snapshot={store.snapshot}
          courses={store.courses}
          lessons={store.lessons}
          questions={store.questions}
          isSignedIn={Boolean(store.user)}
          userEmail={store.user?.email ?? undefined}
          isFirestoreAdmin={store.isFirestoreAdmin}
          cloudUsers={store.cloudUsers}
          onUpsertQuestion={store.upsertQuestion}
          onUpsertCourse={store.upsertCourse}
          onUpsertLesson={store.upsertLesson}
          onUpdateSettings={store.updateAppSettings}
          onCreateImportDraft={store.createImportDraft}
          onApproveImportDraft={store.approveImportDraft}
          onRejectImportDraft={store.rejectImportDraft}
          onRestoreFromAuditLog={store.restoreFromAuditLog}
          onRefreshAdminData={store.refreshAdminData}
          onImportSnapshot={store.importSnapshot}
          onAdminResetCustomContent={store.adminResetCustomContent}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudyHubApp />
    </ErrorBoundary>
  );
}
