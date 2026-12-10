import React, { useState } from 'react';
import { Check, Copy, BookOpen } from 'lucide-react';
import type { StudySet } from '../types/study';

interface SummaryViewProps {
  studySet: StudySet;
}

export const SummaryView: React.FC<SummaryViewProps> = ({ studySet }) => {
  const [copied, setCopied] = useState(false);

  function handleCopyMarkdown() {
    const md = [
      `# ${studySet.title}`,
      '',
      '## Executive Overview',
      studySet.summary.executiveOverview,
      '',
      '## Key Takeaways',
      ...studySet.summary.keyPoints.map((p) => `- ${p}`),
      '',
      '## Core Terms & Definitions',
      ...studySet.summary.keyTerms.map((t) => `- **${t.term}**: ${t.definition}`),
      '',
      '## Common Pitfalls',
      ...studySet.summary.pitfalls.map((p) => `- ${p}`),
    ].join('\n');

    void navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-8">
      <div className="liquid-glass rounded-2xl p-6 lg:p-8 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs text-slate-500 mb-2">
            Study Guide · {studySet.chunkCount} Chunks Processed ·{' '}
            <span className="capitalize">{studySet.difficulty}</span> Level
          </p>
          <h3 className="text-xl font-semibold text-slate-900 mb-2">
            Executive Overview
          </h3>
          <p className="text-base text-slate-700 leading-relaxed">
            {studySet.summary.executiveOverview}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyMarkdown}
          className="px-4 py-2 text-xs font-medium text-slate-700 bg-white/80 border border-white/90 rounded-xl shadow-xs hover:bg-white transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span>Copied Markdown</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Summary</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Key Points */}
        <div className="lg:col-span-7 liquid-glass rounded-2xl p-6">
          <h4 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-700" />
            <span>Key Points</span>
          </h4>
          <ul className="space-y-3">
            {studySet.summary.keyPoints.map((point, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed"
              >
                <span className="font-mono text-xs text-slate-400 tabular-nums pt-0.5 shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Common Pitfalls */}
        <div className="lg:col-span-5 liquid-glass rounded-2xl p-6">
          <h4 className="text-base font-semibold text-slate-900 mb-4">
            Common Exam Pitfalls
          </h4>
          <ul className="space-y-3">
            {studySet.summary.pitfalls.map((pitfall, idx) => (
              <li
                key={idx}
                className="p-3.5 rounded-xl bg-amber-50/70 backdrop-blur-sm border border-amber-200/70 text-sm text-slate-800 leading-relaxed"
              >
                {pitfall}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Key Terms */}
      <div>
        <h4 className="text-base font-semibold text-white drop-shadow-xs mb-4">
          Key Terms & Definitions
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {studySet.summary.keyTerms.map((item, idx) => (
            <div
              key={idx}
              className="liquid-glass-subtle rounded-2xl p-5"
            >
              <dt className="text-sm font-semibold text-slate-900 mb-1">
                {item.term}
              </dt>
              <dd className="text-sm text-slate-600 leading-relaxed">
                {item.definition}
              </dd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
