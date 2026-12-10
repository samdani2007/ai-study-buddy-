import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCw,
  CheckCircle2,
  Circle,
  Loader2,
} from 'lucide-react';
import type { DifficultyLevel, StudySet } from '../types/study';
import { exportFlashcardsToAnkiCsv } from '../lib/textProcessor';

interface FlashcardsViewProps {
  studySet: StudySet;
  onToggleKnown: (cardId: string) => void;
  onRegenerateFlashcards: (difficulty: DifficultyLevel) => Promise<void>;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  studySet,
  onToggleKnown,
  onRegenerateFlashcards,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'review'>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(studySet.difficulty);
  const [isRegenerating, setIsRegenerating] = useState(false);

  const visibleCards =
    filterMode === 'review'
      ? studySet.flashcards.filter(
          (c) => !studySet.knownFlashcardIds.includes(c.id)
        )
      : studySet.flashcards;

  const safeIndex =
    visibleCards.length > 0 ? Math.min(currentIndex, visibleCards.length - 1) : 0;
  const activeCard = visibleCards[safeIndex];
  const isKnown = activeCard
    ? studySet.knownFlashcardIds.includes(activeCard.id)
    : false;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((v) => !v);
      } else if (e.code === 'ArrowRight') {
        setIsFlipped(false);
        setCurrentIndex((i) =>
          visibleCards.length ? Math.min(i + 1, visibleCards.length - 1) : 0
        );
      } else if (e.code === 'ArrowLeft') {
        setIsFlipped(false);
        setCurrentIndex((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visibleCards.length]);

  async function handleRegenerate() {
    setIsRegenerating(true);
    try {
      await onRegenerateFlashcards(difficulty);
      setCurrentIndex(0);
      setIsFlipped(false);
    } finally {
      setIsRegenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/60">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 liquid-segmented rounded-xl">
            <button
              type="button"
              onClick={() => {
                setFilterMode('all');
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                filterMode === 'all'
                  ? 'bg-white/95 text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Cards ({studySet.flashcards.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterMode('review');
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                filterMode === 'review'
                  ? 'bg-white/95 text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Needs Review (
              {studySet.flashcards.length - studySet.knownFlashcardIds.length})
            </button>
          </div>

          <span className="text-xs text-white/85 tabular-nums">
            {studySet.knownFlashcardIds.length} of {studySet.flashcards.length}{' '}
            mastered
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 liquid-segmented rounded-xl">
            {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setDifficulty(lvl)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg capitalize transition-all ${
                  difficulty === lvl
                    ? 'bg-white/95 text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isRegenerating}
            onClick={handleRegenerate}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white/80 border border-white/90 rounded-xl shadow-xs hover:bg-white transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            {isRegenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCw className="w-3.5 h-3.5" />
            )}
            <span>Regenerate</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportFlashcardsToAnkiCsv(studySet.title, studySet.flashcards)
            }
            className="px-3.5 py-2 text-xs font-medium text-white liquid-btn-primary rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV (Anki)</span>
          </button>
        </div>
      </div>

      {/* Main Card Stage */}
      {activeCard ? (
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="flex items-center justify-between text-xs text-white/85">
            <span>
              {activeCard.topic} ·{' '}
              <span className="capitalize">{activeCard.difficulty}</span> ·
              Chunk {activeCard.sourceChunkIndex + 1}
            </span>
            <span className="font-mono tabular-nums">
              Card {safeIndex + 1} / {visibleCards.length}
            </span>
          </div>

          <div
            role="button"
            tabIndex={0}
            aria-label="Flip flashcard"
            onClick={() => setIsFlipped((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setIsFlipped((v) => !v);
            }}
            className="card-perspective h-80 w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded-2xl"
          >
            <div className={`card-inner ${isFlipped ? 'is-flipped' : ''}`}>
              {/* Front */}
              <div className="card-face liquid-glass rounded-2xl p-8 flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Question Prompt
                </span>
                <p className="text-xl font-medium text-slate-900 text-center leading-relaxed px-2">
                  {activeCard.question}
                </p>
                <span className="text-xs text-slate-400 text-center">
                  Click card or press Space to reveal answer
                </span>
              </div>

              {/* Back */}
              <div className="card-face card-face-back liquid-glass-dark rounded-2xl p-8 flex flex-col justify-between text-white">
                <span className="text-xs font-medium text-sky-300">Answer</span>
                <p className="text-lg text-slate-100 text-center leading-relaxed px-2">
                  {activeCard.answer}
                </p>
                <span className="text-xs text-slate-400 text-center">
                  Click card or press Space to return to prompt
                </span>
              </div>
            </div>
          </div>

          {/* Navigation & Mastery */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => {
                  setIsFlipped(false);
                  setCurrentIndex((i) => Math.max(i - 1, 0));
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white/80 border border-white/90 rounded-xl shadow-xs hover:bg-white disabled:opacity-40 flex items-center gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={safeIndex >= visibleCards.length - 1}
                onClick={() => {
                  setIsFlipped(false);
                  setCurrentIndex((i) =>
                    Math.min(i + 1, visibleCards.length - 1)
                  );
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white/80 border border-white/90 rounded-xl shadow-xs hover:bg-white disabled:opacity-40 flex items-center gap-1.5"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleKnown(activeCard.id)}
              className={`px-4 py-2 text-xs font-medium rounded-xl border transition-colors flex items-center gap-2 whitespace-nowrap ${
                isKnown
                  ? 'bg-emerald-50/90 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-white/80 text-slate-700 border-white/90 shadow-xs hover:bg-white'
              }`}
            >
              {isKnown ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Mastered</span>
                </>
              ) : (
                <>
                  <Circle className="w-4 h-4 text-slate-400" />
                  <span>Mark as Mastered</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="liquid-glass rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900">
            All flashcards in this deck are marked as mastered.
          </p>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className="mt-4 px-4 py-2 text-xs font-medium text-sky-800 bg-white/85 border border-white rounded-xl hover:bg-white transition-colors"
          >
            Review All Cards
          </button>
        </div>
      )}
    </div>
  );
};
