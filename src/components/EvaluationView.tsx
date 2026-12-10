import React, { useState } from 'react';
import {
  Download,
  ThumbsUp,
  MinusCircle,
  ThumbsDown,
} from 'lucide-react';
import type {
  AccuracyRatingValue,
  QuestionRatingRecord,
  StudySet,
} from '../types/study';
import { exportStudyReadme } from '../lib/textProcessor';

interface EvaluationViewProps {
  studySets: StudySet[];
  activeSet: StudySet | null;
  ratings: QuestionRatingRecord[];
  onRateQuestion: (
    studySetId: string,
    questionId: string,
    questionText: string,
    rating: AccuracyRatingValue,
    note?: string
  ) => Promise<void>;
}

export const EvaluationView: React.FC<EvaluationViewProps> = ({
  studySets,
  activeSet,
  ratings,
  onRateQuestion,
}) => {
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const totalRated = ratings.length;
  const accurateCount = ratings.filter((r) => r.rating === 'accurate').length;
  const partialCount = ratings.filter((r) => r.rating === 'partial').length;
  const inaccurateCount = ratings.filter((r) => r.rating === 'inaccurate').length;
  const accuracyPct =
    totalRated > 0
      ? ((accurateCount + partialCount * 0.5) / totalRated) * 100
      : 0;
  const benchmarkProgress = Math.min(100, Math.round((totalRated / 50) * 100));

  const reviewableItems = studySets.flatMap((set) => [
    ...set.quizQuestions.map((q) => ({
      studySetId: set.id,
      setTitle: set.title,
      id: q.id,
      type: 'Quiz MCQ',
      prompt: q.question,
      answer: q.options[q.correctIndex] || '',
    })),
    ...set.flashcards.map((f) => ({
      studySetId: set.id,
      setTitle: set.title,
      id: f.id,
      type: 'Flashcard',
      prompt: f.question,
      answer: f.answer,
    })),
  ]);

  return (
    <div className="space-y-10">
      {/* Header & README Export */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/25">
        <div>
          <h2 className="text-2xl font-semibold text-white drop-shadow-xs">
            Evaluation, Architecture & Limitations
          </h2>
          <p className="text-sm text-white/80 mt-1">
            Audit up to 50 generated questions for factual accuracy, inspect the system pipeline, and export your study report.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            exportStudyReadme(activeSet, {
              totalRated,
              accurate: accurateCount,
              partial: partialCount,
              inaccurate: inaccurateCount,
              accuracyPct,
            })
          }
          className="px-4 py-2 text-xs font-medium text-white liquid-btn-primary rounded-xl transition-all flex items-center gap-2 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export README Report</span>
        </button>
      </div>

      {/* 50-Question Evaluation KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="liquid-glass rounded-2xl p-5">
          <p className="text-xs text-slate-500">50-Question Audit Progress</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {totalRated} / 50
          </p>
          <div className="mt-3 h-1.5 bg-white/70 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-700 transition-transform"
              style={{ width: `${benchmarkProgress}%` }}
            />
          </div>
        </div>

        <div className="liquid-glass rounded-2xl p-5">
          <p className="text-xs text-slate-500">Weighted Accuracy</p>
          <p className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums mt-1">
            {accuracyPct.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Accurate = 1.0, Partial = 0.5
          </p>
        </div>

        <div className="liquid-glass rounded-2xl p-5">
          <p className="text-xs text-slate-500">Verified Accurate</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {accurateCount}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {partialCount} partial matches
          </p>
        </div>

        <div className="liquid-glass rounded-2xl p-5">
          <p className="text-xs text-slate-500">Flagged Inaccurate</p>
          <p className="text-2xl font-semibold text-red-700 font-mono tabular-nums mt-1">
            {inaccurateCount}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Hallucination or ambiguity count
          </p>
        </div>
      </div>

      {/* System Architecture Diagram (Clean Inline SVG) */}
      <div className="liquid-glass rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            System Architecture Pipeline
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            End-to-end flow from PDF/OCR ingestion and deterministic chunking through AI generation, vector RAG, and weak-topic feedback.
          </p>
        </div>

        <div className="overflow-x-auto py-2">
          <svg
            viewBox="0 0 960 210"
            className="w-full min-w-[720px] h-auto"
            role="img"
            aria-label="AI Study Buddy system architecture diagram"
          >
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
              </marker>
            </defs>

            {/* Stage 1 */}
            <rect x="16" y="24" width="160" height="96" rx="10" fill="#F8FAFC" stroke="#CBD5E1" />
            <text x="96" y="52" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0F172A">1. Input & OCR</text>
            <text x="96" y="74" textAnchor="middle" fontSize="11" fill="#475569">PDF Text Layer</text>
            <text x="96" y="92" textAnchor="middle" fontSize="11" fill="#475569">Vision OCR Fallback</text>

            <line x1="176" y1="72" x2="206" y2="72" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Stage 2 */}
            <rect x="208" y="24" width="160" height="96" rx="10" fill="#F8FAFC" stroke="#CBD5E1" />
            <text x="288" y="52" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0F172A">2. Clean & Chunk</text>
            <text x="288" y="74" textAnchor="middle" fontSize="11" fill="#475569">Strip Headers & Pages</text>
            <text x="288" y="92" textAnchor="middle" fontSize="11" fill="#475569">Overlapping Chunks</text>

            <line x1="368" y1="72" x2="398" y2="72" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Stage 3 */}
            <rect x="400" y="24" width="175" height="96" rx="10" fill="#F0F9FF" stroke="#0284C7" />
            <text x="487" y="52" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0369A1">3. AI Engine</text>
            <text x="487" y="74" textAnchor="middle" fontSize="11" fill="#0F172A">Structured JSON Schema</text>
            <text x="487" y="92" textAnchor="middle" fontSize="11" fill="#0F172A">Vector Embeddings RAG</text>

            <line x1="575" y1="72" x2="605" y2="72" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Stage 4 */}
            <rect x="607" y="24" width="165" height="96" rx="10" fill="#F8FAFC" stroke="#CBD5E1" />
            <text x="689" y="52" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0F172A">4. Study Tabs</text>
            <text x="689" y="74" textAnchor="middle" fontSize="11" fill="#475569">Summary, Flip Cards</text>
            <text x="689" y="92" textAnchor="middle" fontSize="11" fill="#475569">Quiz & Anki CSV</text>

            <line x1="772" y1="72" x2="802" y2="72" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Stage 5 */}
            <rect x="804" y="24" width="140" height="96" rx="10" fill="#FFFBEB" stroke="#D97706" />
            <text x="874" y="52" textAnchor="middle" fontSize="13" fontWeight="600" fill="#92400E">5. Feedback</text>
            <text x="874" y="74" textAnchor="middle" fontSize="11" fill="#78350F">Weak Topic Loop</text>
            <text x="874" y="92" textAnchor="middle" fontSize="11" fill="#78350F">50-Q Accuracy Audit</text>

            {/* Feedback Loop Arrow */}
            <path d="M 874 120 L 874 168 L 487 168 L 487 124" fill="none" stroke="#D97706" strokeWidth="1.5" strokeDasharray="4 4" markerEnd="url(#arrow)" />
            <text x="680" y="188" textAnchor="middle" fontSize="11" fill="#92400E">
              Wrong answers trigger targeted remedial quiz generation
            </text>
          </svg>
        </div>
      </div>

      {/* Question Accuracy Audit Queue */}
      <div className="liquid-glass rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Generated Question Accuracy Audit
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Inspect generated quiz items and flashcards against your source material and record accuracy ratings.
          </p>
        </div>

        {reviewableItems.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Generate a study set in the Workspace first to audit questions.
          </p>
        ) : (
          <div className="divide-y divide-white/60 max-h-[460px] overflow-y-auto pr-1">
            {reviewableItems.slice(0, 50).map((item) => {
              const current = ratings.find(
                (r) =>
                  r.questionId === item.id && r.studySetId === item.studySetId
              );
              return (
                <div key={`${item.studySetId}_${item.id}`} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {item.setTitle} · {item.type}
                    </span>
                    {current && (
                      <span className="font-medium capitalize text-slate-700">
                        Rated: {current.rating}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900">
                    {item.prompt}
                  </p>
                  <p className="text-xs text-slate-600">
                    <span className="font-semibold">Answer: </span>
                    {item.answer}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={notesById[item.id] ?? current?.note ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional evaluation note (e.g. unsupported claim)..."
                      className="flex-1 min-w-[220px] px-3 py-1.5 text-xs bg-white/65 border border-white/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void onRateQuestion(
                          item.studySetId,
                          item.id,
                          item.prompt,
                          'accurate',
                          notesById[item.id] ?? current?.note ?? ''
                        )
                      }
                      className={`px-2.5 py-1.5 text-xs rounded-lg border flex items-center gap-1 ${
                        current?.rating === 'accurate'
                          ? 'bg-emerald-50/95 border-emerald-300 text-emerald-800 font-medium'
                          : 'bg-white/75 border-white/85 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>Accurate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onRateQuestion(
                          item.studySetId,
                          item.id,
                          item.prompt,
                          'partial',
                          notesById[item.id] ?? current?.note ?? ''
                        )
                      }
                      className={`px-2.5 py-1.5 text-xs rounded-lg border flex items-center gap-1 ${
                        current?.rating === 'partial'
                          ? 'bg-amber-50/95 border-amber-300 text-amber-800 font-medium'
                          : 'bg-white/75 border-white/85 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <MinusCircle className="w-3 h-3" />
                      <span>Partial</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onRateQuestion(
                          item.studySetId,
                          item.id,
                          item.prompt,
                          'inaccurate',
                          notesById[item.id] ?? current?.note ?? ''
                        )
                      }
                      className={`px-2.5 py-1.5 text-xs rounded-lg border flex items-center gap-1 ${
                        current?.rating === 'inaccurate'
                          ? 'bg-red-50/95 border-red-300 text-red-800 font-medium'
                          : 'bg-white/75 border-white/85 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <ThumbsDown className="w-3 h-3" />
                      <span>Inaccurate</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Limitations Documentation */}
      <div className="liquid-glass rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          Known System Limitations
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
          <div>
            <h4 className="font-semibold text-slate-900 mb-1">
              Messy & Handwritten Notes
            </h4>
            <p className="text-slate-600 leading-relaxed text-xs">
              Low-resolution scans, slanted margins, or illegible handwriting can cause OCR transcription drift, reducing downstream flashcard precision.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-slate-900 mb-1">
              Model Hallucinations
            </h4>
            <p className="text-slate-600 leading-relaxed text-xs">
              Although prompts constrain answers to retrieved chunks, open-ended questions can occasionally pull general prior knowledge not explicitly stated in your PDF.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-slate-900 mb-1">
              Chunk Boundary Splits
            </h4>
            <p className="text-slate-600 leading-relaxed text-xs">
              Long proofs or multi-page tables split across chunk boundaries may lose partial context unless chunk overlap covers the transition.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
