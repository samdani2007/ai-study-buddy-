import { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  AlertCircle,
  BookOpen,
  FolderOpen,
  AlertTriangle,
  ClipboardCheck,
  Plus,
  Play,
  ArrowUpRight,
} from 'lucide-react';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  ensureUserProfile,
  fetchUserRatings,
  fetchUserStudySets,
  fetchUserWeakTopics,
  loadLocalRatings,
  loadLocalStudySets,
  loadLocalWeakTopics,
  makeSafeId,
  persistStudySet,
  removeStudySet,
  saveQuestionRating,
  toggleWeakTopicResolved,
  updateStudySetFields,
  upsertWeakTopic,
} from './lib/storage';
import type {
  AccuracyRatingValue,
  DifficultyLevel,
  FlashcardItem,
  QuestionRatingRecord,
  QuizQuestion,
  SourceType,
  StudySet,
  StudySummary,
  TextChunk,
  WeakTopicRecord,
} from './types/study';
import { SAMPLE_STUDY_PACKS } from './data/sampleNotes';
import { chunkStudyText, cleanStudyText } from './lib/textProcessor';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IngestionPanel } from './components/IngestionPanel';
import { SummaryView } from './components/SummaryView';
import { FlashcardsView } from './components/FlashcardsView';
import { QuizView } from './components/QuizView';
import { RagChatView } from './components/RagChatView';
import { WeakTopicsView } from './components/WeakTopicsView';
import { EvaluationView } from './components/EvaluationView';
import { LibraryView } from './components/LibraryView';

type PrimarySection = 'workspace' | 'library' | 'weak-topics' | 'evaluation';
type StudyTab = 'summary' | 'flashcards' | 'quiz' | 'rag';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [section, setSection] = useState<PrimarySection>('workspace');
  const [studyTab, setStudyTab] = useState<StudyTab>('summary');

  const [studySets, setStudySets] = useState<StudySet[]>(() =>
    loadLocalStudySets()
  );
  const [activeSetId, setActiveSetId] = useState<string | null>(null);
  const [weakTopics, setWeakTopics] = useState<WeakTopicRecord[]>(() =>
    loadLocalWeakTopics()
  );
  const [ratings, setRatings] = useState<QuestionRatingRecord[]>(() =>
    loadLocalRatings()
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState('');
  const [bannerError, setBannerError] = useState('');

  const activeSet = studySets.find((s) => s.id === activeSetId) || null;
  const unresolvedWeakCount = weakTopics.filter((w) => !w.resolved).length;

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await ensureUserProfile(nextUser);
          const [sets, weak, evals] = await Promise.all([
            fetchUserStudySets(nextUser.uid),
            fetchUserWeakTopics(nextUser.uid),
            fetchUserRatings(nextUser.uid),
          ]);
          setStudySets(sets);
          setWeakTopics(weak);
          setRatings(evals);
          if (sets.length > 0 && !activeSetId) {
            setActiveSetId(sets[0].id);
          }
        } catch (err) {
          setBannerError(
            err instanceof Error
              ? err.message
              : 'Unable to load your saved study library.'
          );
        }
      } else {
        const localSets = loadLocalStudySets();
        setStudySets(localSets);
        setWeakTopics(loadLocalWeakTopics());
        setRatings(loadLocalRatings());
      }
    });
    return () => unsub();
  }, []);

  async function handleAuthAction() {
    setBannerError('');
    try {
      if (user) {
        await signOut(auth);
        setActiveSetId(null);
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    }
  }

  async function handleGenerateStudySet(payload: {
    title: string;
    sourceType: SourceType;
    difficulty: DifficultyLevel;
    cleanedText: string;
    chunks: TextChunk[];
  }) {
    setBannerError('');
    setIsGenerating(true);
    setGenerationStage('Generating summary, flashcards & quiz...');

    try {
      const res = await fetch('/api/study/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: payload.title,
          chunks: payload.chunks,
          difficulty: payload.difficulty,
          mode: 'all',
        }),
      });

      const data = (await res.json()) as {
        summary?: StudySummary;
        flashcards?: FlashcardItem[];
        quizQuestions?: QuizQuestion[];
        error?: string;
      };

      if (!res.ok || !data.summary) {
        throw new Error(data.error || 'Failed to generate study materials.');
      }

      const newSet: StudySet = {
        id: makeSafeId('set'),
        ownerId: user?.uid || 'local',
        title: payload.title,
        sourceType: payload.sourceType,
        difficulty: payload.difficulty,
        cleanedText: payload.cleanedText,
        chunkCount: payload.chunks.length,
        chunks: payload.chunks,
        summary: data.summary,
        flashcards: data.flashcards || [],
        quizQuestions: data.quizQuestions || [],
        knownFlashcardIds: [],
      };

      const saved = await persistStudySet(newSet, user?.uid);
      setStudySets((prev) => [saved, ...prev.filter((s) => s.id !== saved.id)]);
      setActiveSetId(saved.id);
      setStudyTab('summary');
      setSection('workspace');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to generate study materials.'
      );
      throw err;
    } finally {
      setIsGenerating(false);
      setGenerationStage('');
    }
  }

  async function handleQuickGenerateSample(sampleId: string) {
    const sample = SAMPLE_STUDY_PACKS.find((s) => s.id === sampleId);
    if (!sample || isGenerating) return;
    const { cleanedText } = cleanStudyText(
      sample.rawText,
      sample.rawText.split(/Page \d+/)
    );
    const chunks = chunkStudyText(cleanedText, 1200, 150);
    await handleGenerateStudySet({
      title: sample.title,
      sourceType: 'sample',
      difficulty: 'medium',
      cleanedText,
      chunks,
    });
  }

  async function handleToggleKnownFlashcard(cardId: string) {
    if (!activeSet) return;
    const exists = activeSet.knownFlashcardIds.includes(cardId);
    const nextKnown = exists
      ? activeSet.knownFlashcardIds.filter((id) => id !== cardId)
      : [...activeSet.knownFlashcardIds, cardId];

    setStudySets((prev) =>
      prev.map((s) =>
        s.id === activeSet.id ? { ...s, knownFlashcardIds: nextKnown } : s
      )
    );
    await updateStudySetFields(
      activeSet.id,
      { knownFlashcardIds: nextKnown },
      user?.uid
    );
  }

  async function handleRegenerateFlashcards(difficulty: DifficultyLevel) {
    if (!activeSet) return;
    const res = await fetch('/api/study/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: activeSet.title,
        chunks: activeSet.chunks,
        difficulty,
        mode: 'flashcards',
      }),
    });
    const data = (await res.json()) as {
      flashcards?: FlashcardItem[];
      error?: string;
    };
    if (!res.ok || !data.flashcards) {
      throw new Error(data.error || 'Failed to regenerate flashcards.');
    }

    setStudySets((prev) =>
      prev.map((s) =>
        s.id === activeSet.id
          ? { ...s, difficulty, flashcards: data.flashcards! }
          : s
      )
    );
    await updateStudySetFields(
      activeSet.id,
      { difficulty, flashcards: data.flashcards },
      user?.uid
    );
  }

  async function handleRegenerateQuiz(
    targetSet: StudySet,
    difficulty: DifficultyLevel,
    focusTopics?: string[]
  ) {
    const res = await fetch('/api/study/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: targetSet.title,
        chunks: targetSet.chunks,
        difficulty,
        mode: focusTopics?.length ? 'weak_drill' : 'quiz',
        focusTopics,
      }),
    });
    const data = (await res.json()) as {
      quizQuestions?: QuizQuestion[];
      error?: string;
    };
    if (!res.ok || !data.quizQuestions) {
      throw new Error(data.error || 'Failed to generate quiz.');
    }

    setStudySets((prev) =>
      prev.map((s) =>
        s.id === targetSet.id
          ? { ...s, difficulty, quizQuestions: data.quizQuestions! }
          : s
      )
    );
    await updateStudySetFields(
      targetSet.id,
      { difficulty, quizQuestions: data.quizQuestions },
      user?.uid
    );
  }

  async function handleRecordWrongAnswer(
    question: QuizQuestion,
    userAnswer: string
  ) {
    if (!activeSet) return;
    const existing = weakTopics.find(
      (w) => w.studySetId === activeSet.id && w.question === question.question
    );
    const payload: WeakTopicRecord = {
      id: existing?.id || makeSafeId('weak'),
      ownerId: user?.uid || 'local',
      studySetId: activeSet.id,
      studySetTitle: activeSet.title,
      topic: question.topic,
      question: question.question,
      correctAnswer: question.options[question.correctIndex] || '',
      userAnswer,
      explanation: question.explanation,
      missCount: existing ? existing.missCount + 1 : 1,
      resolved: false,
    };

    const saved = await upsertWeakTopic(payload, existing, user?.uid);
    setWeakTopics((prev) => [saved, ...prev.filter((w) => w.id !== saved.id)]);
  }

  async function handleToggleWeakResolved(topicId: string, resolved: boolean) {
    setWeakTopics((prev) =>
      prev.map((w) => (w.id === topicId ? { ...w, resolved } : w))
    );
    await toggleWeakTopicResolved(topicId, resolved, user?.uid);
  }

  async function handleRateQuestion(
    studySetId: string,
    questionId: string,
    questionText: string,
    rating: AccuracyRatingValue,
    note = ''
  ) {
    const existing = ratings.find(
      (r) => r.studySetId === studySetId && r.questionId === questionId
    );
    const saved = await saveQuestionRating(
      { studySetId, questionId, questionText, rating, note },
      existing,
      user?.uid
    );
    setRatings((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
  }

  async function handleDeleteSet(setId: string) {
    await removeStudySet(setId, user?.uid);
    setStudySets((prev) => prev.filter((s) => s.id !== setId));
    if (activeSetId === setId) {
      setActiveSetId(null);
    }
  }

  const dockItems: Array<{
    id: PrimarySection;
    label: string;
    icon: typeof BookOpen;
  }> = [
    { id: 'workspace', label: 'Workspace', icon: BookOpen },
    { id: 'library', label: 'Library', icon: FolderOpen },
    { id: 'weak-topics', label: 'Weak Topics', icon: AlertTriangle },
    { id: 'evaluation', label: 'Evaluation', icon: ClipboardCheck },
  ];

  return (
    <div className="min-h-screen spatial-backdrop py-5 px-3 sm:px-6 lg:px-10 flex items-start lg:items-center justify-center">
      <div className="max-w-[1340px] w-full flex items-center gap-5">
        {/* Floating Left Vertical Glass Dock (visionOS style) */}
        <aside
          aria-label="Quick navigation dock"
          className="hidden lg:flex flex-col items-center gap-2.5 p-2.5 spatial-dock rounded-full shrink-0 sticky top-12"
        >
          {dockItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                onClick={() => setSection(item.id)}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all ${
                  active
                    ? 'bg-white text-slate-900 shadow-md scale-105'
                    : 'text-white/90 hover:bg-white/25 hover:text-white'
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
              </button>
            );
          })}
          <div className="w-6 h-px bg-white/35 my-0.5" />
          <button
            type="button"
            title="New Study Set"
            aria-label="New Study Set"
            onClick={() => {
              setActiveSetId(null);
              setSection('workspace');
            }}
            className="w-11 h-11 rounded-full flex items-center justify-center text-white/90 hover:bg-white/25 hover:text-white transition-all"
          >
            <Plus className="w-4.5 h-4.5" />
          </button>
        </aside>

        {/* Main Floating Spatial Glass Window */}
        <div className="flex-1 min-w-0 spatial-window rounded-[30px] p-5 sm:p-7 flex flex-col gap-6">
          {/* Strict 3-Zone Top Bar inside the Glass Frame */}
          <header className="flex items-center justify-between gap-8 pb-4 border-b border-white/25">
            {/* Zone 1: Single-line Brand Title */}
            <a
              href="#workspace"
              onClick={(e) => {
                e.preventDefault();
                setSection('workspace');
              }}
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 drop-shadow-xs"
            >
              AI Study Buddy
            </a>

            {/* Zone 2: 4 Clean Single-Line Nav Links */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-2 text-xs font-medium"
            >
              {dockItems.map((navItem) => (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setSection(navItem.id)}
                  className={`px-4 py-1.5 rounded-full transition-all whitespace-nowrap shrink-0 ${
                    section === navItem.id
                      ? 'bg-white/90 text-slate-900 shadow-xs'
                      : 'text-white/90 hover:text-white hover:bg-white/15'
                  }`}
                >
                  {navItem.label}
                </button>
              ))}
            </nav>

            {/* Zone 3: 1 Primary Action */}
            <div className="shrink-0">
              <button
                type="button"
                disabled={!authReady}
                onClick={() => void handleAuthAction()}
                className="px-4 py-1.5 text-xs font-semibold text-slate-900 bg-white/85 hover:bg-white rounded-full shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {user ? 'Sign out' : 'Sign in'}
              </button>
            </div>
          </header>

          {/* Mobile Nav Strip */}
          <div className="md:hidden flex items-center gap-2 overflow-x-auto text-xs font-medium pb-1">
            {dockItems.map((navItem) => (
              <button
                key={navItem.id}
                type="button"
                onClick={() => setSection(navItem.id)}
                className={`px-3.5 py-1.5 rounded-full whitespace-nowrap shrink-0 ${
                  section === navItem.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'bg-white/20 text-white'
                }`}
              >
                {navItem.label}
              </button>
            ))}
          </div>

          {bannerError && (
            <div className="p-4 rounded-2xl liquid-glass border-red-200/80 text-sm text-red-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{bannerError}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerError('')}
                className="text-xs font-medium underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Workspace Home (Bento Spatial Stage + Ingestion) */}
          {section === 'workspace' && !activeSet && (
            <div className="space-y-6">
              {/* Top Spatial Bento Row matching reference structure */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Left Glass Rail (Quick Packs + Study Progress) */}
                <div className="lg:col-span-4 flex flex-col gap-5">
                  <div className="spatial-rail-glass rounded-2xl p-4 text-white space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-sans text-sm font-semibold text-white">
                        Quick Study Packs
                      </h2>
                      <span className="text-xs text-white/75">Instant AI</span>
                    </div>
                    <div className="space-y-2.5">
                      {SAMPLE_STUDY_PACKS.map((sample) => (
                        <button
                          key={sample.id}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => void handleQuickGenerateSample(sample.id)}
                          className="w-full text-left p-3 rounded-xl bg-black/25 hover:bg-black/35 border border-white/20 transition-colors flex items-center justify-between gap-3 disabled:opacity-50"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {sample.title}
                            </p>
                            <p className="text-[11px] text-white/75 mt-0.5">
                              {sample.subject} · 3 Pages
                            </p>
                          </div>
                          <span className="w-7 h-7 rounded-full bg-white text-slate-900 flex items-center justify-center shrink-0">
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="spatial-rail-glass rounded-2xl p-4 text-white space-y-3 flex-1">
                    <div className="flex items-center justify-between">
                      <h2 className="font-sans text-sm font-semibold text-white">
                        Continue Studying
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSection('library')}
                        className="text-xs text-white/80 hover:text-white"
                      >
                        See all
                      </button>
                    </div>

                    {studySets.length === 0 ? (
                      <p className="text-xs text-white/75 leading-relaxed py-2">
                        Generate a pack on the right or load a sample lecture above to start tracking mastery and weak topics.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {studySets.slice(0, 2).map((set) => {
                          const totalCards = set.flashcards.length || 1;
                          const pct = Math.round(
                            (set.knownFlashcardIds.length / totalCards) * 100
                          );
                          return (
                            <button
                              key={set.id}
                              type="button"
                              onClick={() => {
                                setActiveSetId(set.id);
                                setStudyTab('summary');
                              }}
                              className="w-full text-left p-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 transition-colors space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-white truncate">
                                  {set.title}
                                </span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-white/80 shrink-0" />
                              </div>
                              <div className="h-1 bg-white/25 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-white rounded-full"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Hero Spotlight Card */}
                <div className="lg:col-span-8 spatial-hero-glass rounded-2xl p-6 sm:p-8 text-white flex flex-col justify-between gap-6">
                  <div className="space-y-3 max-w-2xl">
                    <p className="text-xs font-medium text-amber-200/95">
                      PDF & Vision OCR · Clean & Chunk · Summary, Flashcards & RAG
                    </p>
                    <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance">
                      Turn lecture PDFs and messy notes into active study sessions
                    </h1>
                    <p className="text-sm text-white/85 leading-relaxed max-w-xl">
                      Extract text with automatic OCR fallback, strip page clutter, and generate difficulty-tuned quizzes, Anki CSV flashcards, and citation-backed Q&A.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href="#study-ingestion"
                      className="px-5 py-2.5 text-xs font-semibold text-slate-900 bg-white hover:bg-white/90 rounded-full transition-colors whitespace-nowrap"
                    >
                      Upload PDF or Paste Notes
                    </a>
                    {unresolvedWeakCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setSection('weak-topics')}
                        className="px-4 py-2.5 text-xs font-medium text-white bg-white/20 hover:bg-white/30 border border-white/35 rounded-full transition-colors whitespace-nowrap"
                      >
                        Revise Weak Topics ({unresolvedWeakCount})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSection('evaluation')}
                      className="px-4 py-2.5 text-xs font-medium text-white bg-white/15 hover:bg-white/25 border border-white/30 rounded-full transition-colors whitespace-nowrap"
                    >
                      50-Question Audit
                    </button>
                  </div>
                </div>
              </div>

              {/* Full Upload, Cleaner & Chunker Workspace */}
              <div id="study-ingestion">
                <IngestionPanel
                  onGenerateStudySet={handleGenerateStudySet}
                  isGenerating={isGenerating}
                  generationStage={generationStage}
                />
              </div>
            </div>
          )}

          {/* Active Study Deck View */}
          {section === 'workspace' && activeSet && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setActiveSetId(null)}
                    className="text-xs font-medium text-white/85 hover:text-white flex items-center gap-1 mb-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Upload or Paste New Notes</span>
                  </button>
                  <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight drop-shadow-xs">
                    {activeSet.title}
                  </h1>
                  <p className="text-xs text-white/80 tabular-nums">
                    <span className="uppercase">{activeSet.sourceType}</span> ·{' '}
                    <span className="capitalize">{activeSet.difficulty}</span>{' '}
                    Difficulty · {activeSet.chunkCount} Chunks ·{' '}
                    {activeSet.flashcards.length} Flashcards ·{' '}
                    {activeSet.quizQuestions.length} Quiz Questions
                  </p>
                </div>

                {/* Segmented Study Mode Tabs */}
                <div className="flex items-center gap-1 p-1 liquid-segmented rounded-full overflow-x-auto">
                  {(
                    [
                      { id: 'summary', label: 'Summary' },
                      { id: 'flashcards', label: 'Flashcards' },
                      { id: 'quiz', label: 'Quiz' },
                      { id: 'rag', label: 'Ask Notes' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStudyTab(tab.id)}
                      className={`px-4 py-1.5 text-xs font-medium rounded-full transition-all whitespace-nowrap shrink-0 ${
                        studyTab === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-white/90 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {studyTab === 'summary' && <SummaryView studySet={activeSet} />}

              {studyTab === 'flashcards' && (
                <FlashcardsView
                  studySet={activeSet}
                  onToggleKnown={(cardId) =>
                    void handleToggleKnownFlashcard(cardId)
                  }
                  onRegenerateFlashcards={handleRegenerateFlashcards}
                />
              )}

              {studyTab === 'quiz' && (
                <QuizView
                  studySet={activeSet}
                  weakTopics={weakTopics}
                  ratings={ratings}
                  onRecordWrongAnswer={handleRecordWrongAnswer}
                  onRegenerateQuiz={(diff, focus) =>
                    handleRegenerateQuiz(activeSet, diff, focus)
                  }
                  onRateQuestion={(qId, qText, rating) =>
                    handleRateQuestion(activeSet.id, qId, qText, rating)
                  }
                />
              )}

              {studyTab === 'rag' && <RagChatView studySet={activeSet} />}
            </div>
          )}

          {section === 'library' && (
            <LibraryView
              studySets={studySets}
              isSignedIn={Boolean(user)}
              onOpenSet={(set) => {
                setActiveSetId(set.id);
                setStudyTab('summary');
                setSection('workspace');
              }}
              onDeleteSet={handleDeleteSet}
              onCreateNew={() => {
                setActiveSetId(null);
                setSection('workspace');
              }}
            />
          )}

          {section === 'weak-topics' && (
            <WeakTopicsView
              weakTopics={weakTopics}
              studySets={studySets}
              onToggleResolved={handleToggleWeakResolved}
              onStartWeakDrill={async (targetSet, focusTopics) => {
                await handleRegenerateQuiz(
                  targetSet,
                  targetSet.difficulty,
                  focusTopics
                );
                setActiveSetId(targetSet.id);
                setStudyTab('quiz');
                setSection('workspace');
              }}
            />
          )}

          {section === 'evaluation' && (
            <EvaluationView
              studySets={studySets}
              activeSet={activeSet}
              ratings={ratings}
              onRateQuestion={handleRateQuestion}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
