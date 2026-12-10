import React, { useState } from 'react';
import { Trash2, ArrowUpRight, Search, Plus } from 'lucide-react';
import type { StudySet } from '../types/study';

interface LibraryViewProps {
  studySets: StudySet[];
  isSignedIn: boolean;
  onOpenSet: (studySet: StudySet) => void;
  onDeleteSet: (setId: string) => Promise<void>;
  onCreateNew: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  studySets,
  isSignedIn,
  onOpenSet,
  onDeleteSet,
  onCreateNew,
}) => {
  const [queryText, setQueryText] = useState('');

  const filtered = studySets.filter((s) =>
    s.title.toLowerCase().includes(queryText.trim().toLowerCase())
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/25">
        <div>
          <h2 className="text-2xl font-semibold text-white drop-shadow-xs">
            Study Library
          </h2>
          <p className="text-sm text-white/80 mt-1">
            {isSignedIn
              ? 'Synced across sessions with your Google account.'
              : 'Saved locally in your browser. Sign in to sync study decks across devices.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="px-4 py-2 text-xs font-medium text-white liquid-btn-primary rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Study Set</span>
        </button>
      </div>

      {studySets.length > 0 && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Filter saved study decks..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white/65 backdrop-blur-md border border-white/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white/90"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-12 text-center max-w-xl mx-auto">
          <h3 className="text-base font-semibold text-slate-900">
            {studySets.length === 0
              ? 'No saved study sets yet'
              : 'No matching study sets'}
          </h3>
          <p className="text-sm text-slate-600 mt-1 mb-5">
            Upload a PDF or load a sample lecture pack in the Workspace to create your first study set.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-4 py-2 text-xs font-medium text-white liquid-btn-primary rounded-xl transition-all"
          >
            Go to Workspace
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((set) => (
            <div
              key={set.id}
              className="liquid-glass rounded-2xl p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <p className="text-xs text-slate-500 mb-2 tabular-nums">
                  <span className="uppercase">{set.sourceType}</span> ·{' '}
                  <span className="capitalize">{set.difficulty}</span> ·{' '}
                  {set.chunkCount} Chunks
                </p>
                <h3 className="text-lg font-semibold text-slate-900 leading-snug">
                  {set.title}
                </h3>
                <p className="text-xs text-slate-600 mt-2 line-clamp-3 leading-relaxed">
                  {set.summary.executiveOverview}
                </p>
              </div>

              <div className="pt-4 border-t border-white/60 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 tabular-nums">
                  {set.flashcards.length} Cards · {set.quizQuestions.length} Quiz
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Delete ${set.title}`}
                    onClick={() => void onDeleteSet(set.id)}
                    className="p-2 text-slate-400 hover:text-red-600 rounded-xl hover:bg-red-50/80 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSet(set)}
                    className="px-3.5 py-1.5 text-xs font-medium text-sky-800 bg-white/80 border border-white/90 hover:bg-white rounded-xl transition-colors flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
