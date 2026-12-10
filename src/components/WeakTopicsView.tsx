import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import type { StudySet, WeakTopicRecord } from '../types/study';

interface WeakTopicsViewProps {
  weakTopics: WeakTopicRecord[];
  studySets: StudySet[];
  onToggleResolved: (topicId: string, resolved: boolean) => Promise<void>;
  onStartWeakDrill: (studySet: StudySet, focusTopics: string[]) => Promise<void>;
}

export const WeakTopicsView: React.FC<WeakTopicsViewProps> = ({
  weakTopics,
  studySets,
  onToggleResolved,
  onStartWeakDrill,
}) => {
  const [filter, setFilter] = useState<'unresolved' | 'all'>('unresolved');
  const [drillingSetId, setDrillingSetId] = useState<string | null>(null);

  const visible =
    filter === 'unresolved'
      ? weakTopics.filter((w) => !w.resolved)
      : weakTopics;

  // Group by studySetId
  const grouped = new Map<string, WeakTopicRecord[]>();
  for (const item of visible) {
    const arr = grouped.get(item.studySetId) || [];
    arr.push(item);
    grouped.set(item.studySetId, arr);
  }

  async function handleDrill(setId: string, items: WeakTopicRecord[]) {
    const targetSet = studySets.find((s) => s.id === setId);
    if (!targetSet) return;
    setDrillingSetId(setId);
    try {
      const topics = Array.from(new Set(items.map((i) => i.topic)));
      await onStartWeakDrill(targetSet, topics);
    } finally {
      setDrillingSetId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/25">
        <div>
          <h2 className="text-2xl font-semibold text-white drop-shadow-xs">
            Weak Topics & Mistake Revision
          </h2>
          <p className="text-sm text-white/80 mt-1">
            Missed quiz items are automatically tracked here so you can drill weak concepts until mastered.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 liquid-segmented rounded-xl">
          <button
            type="button"
            onClick={() => setFilter('unresolved')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
              filter === 'unresolved'
                ? 'bg-white/95 text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Needs Revision ({weakTopics.filter((w) => !w.resolved).length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
              filter === 'all'
                ? 'bg-white/95 text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All History ({weakTopics.length})
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-12 text-center max-w-xl mx-auto">
          <AlertTriangle className="w-6 h-6 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">
            No weak topics queued for revision
          </h3>
          <p className="text-sm text-slate-600 mt-1">
            Take a quiz in your Study Workspace. Any wrong answers will appear here with targeted revision drills.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {Array.from(grouped.entries()).map(([setId, items]) => {
            const setExists = studySets.some((s) => s.id === setId);
            return (
              <div
                key={setId}
                className="liquid-glass rounded-2xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/60">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">
                      {items[0].studySetTitle}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {items.length} tracked item{items.length === 1 ? '' : 's'}
                    </p>
                  </div>

                  {setExists && (
                    <button
                      type="button"
                      disabled={drillingSetId === setId}
                      onClick={() => void handleDrill(setId, items)}
                      className="px-4 py-2 text-xs font-medium text-white liquid-btn-primary rounded-xl transition-all flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
                    >
                      {drillingSetId === setId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5" />
                      )}
                      <span>Generate Remedial Drill</span>
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl liquid-glass-subtle space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-500 tabular-nums">
                          {item.topic} · Missed {item.missCount} time
                          {item.missCount === 1 ? '' : 's'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleResolved(item.id, !item.resolved)
                          }
                          className={`px-2.5 py-1 text-xs font-medium rounded-lg border flex items-center gap-1 transition-colors ${
                            item.resolved
                              ? 'bg-emerald-50/95 border-emerald-200 text-emerald-800'
                              : 'bg-white/80 border-white/90 text-slate-700 hover:bg-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {item.resolved ? 'Resolved' : 'Mark Resolved'}
                          </span>
                        </button>
                      </div>

                      <p className="text-sm font-medium text-slate-900">
                        {item.question}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                        <div className="p-2.5 rounded-lg bg-red-50/75 border border-red-200/80 text-red-900">
                          <span className="font-semibold block mb-0.5">
                            Your Answer
                          </span>
                          <span>{item.userAnswer || 'No selection'}</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-emerald-50/75 border border-emerald-200/80 text-emerald-900">
                          <span className="font-semibold block mb-0.5">
                            Correct Answer
                          </span>
                          <span>{item.correctAnswer}</span>
                        </div>
                      </div>

                      {item.explanation && (
                        <p className="text-xs text-slate-600 leading-relaxed pt-1">
                          {item.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
