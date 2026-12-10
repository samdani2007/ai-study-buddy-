import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCw,
  Loader2,
  AlertTriangle,
  ThumbsUp,
  MinusCircle,
  ThumbsDown,
} from 'lucide-react';
import type {
  AccuracyRatingValue,
  DifficultyLevel,
  QuestionRatingRecord,
  QuizQuestion,
  StudySet,
  WeakTopicRecord,
} from '../types/study';

interface QuizViewProps {
  studySet: StudySet;
  weakTopics: WeakTopicRecord[];
  ratings: QuestionRatingRecord[];
  onRecordWrongAnswer: (
    question: QuizQuestion,
    userAnswer: string
  ) => Promise<void>;
  onRegenerateQuiz: (
    difficulty: DifficultyLevel,
    focusTopics?: string[]
  ) => Promise<void>;
  onRateQuestion: (
    questionId: string,
    questionText: string,
    rating: AccuracyRatingValue
  ) => Promise<void>;
}

export const QuizView: React.FC<QuizViewProps> = ({
  studySet,
  weakTopics,
  ratings,
  onRecordWrongAnswer,
  onRegenerateQuiz,
  onRateQuestion,
}) => {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(studySet.difficulty);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isWeakMode, setIsWeakMode] = useState(false);

  const questions = studySet.quizQuestions;
  const setWeakTopics = weakTopics.filter(
    (w) => w.studySetId === studySet.id && !w.resolved
  );
  const uniqueWeakTopicNames = Array.from(
    new Set(setWeakTopics.map((w) => w.topic))
  );

  const answeredCount = questions.filter(
    (q) => selectedAnswers[q.id] !== undefined
  ).length;

  const correctCount = questions.filter(
    (q) => selectedAnswers[q.id] === q.correctIndex
  ).length;

  const scorePct =
    questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;

  async function handleSubmitQuiz() {
    setSubmitted(true);
    const missed = questions.filter(
      (q) => selectedAnswers[q.id] !== q.correctIndex
    );
    for (const q of missed) {
      const idx = selectedAnswers[q.id];
      const userAnswer =
        idx !== undefined && q.options[idx] ? q.options[idx] : 'No answer';
      await onRecordWrongAnswer(q, userAnswer);
    }
  }

  function handleResetAttempt() {
    setSelectedAnswers({});
    setSubmitted(false);
  }

  async function handleRegenerate(focusTopics?: string[]) {
    setIsGenerating(true);
    try {
      setIsWeakMode(Boolean(focusTopics?.length));
      await onRegenerateQuiz(difficulty, focusTopics);
      setSelectedAnswers({});
      setSubmitted(false);
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Quiz Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/60">
        <div>
          <p className="text-xs text-white/85 tabular-nums">
            {isWeakMode ? 'Weak-Topic Revision Drill' : 'Practice Quiz'} ·{' '}
            {questions.length} Questions ·{' '}
            <span className="capitalize">{studySet.difficulty}</span> Difficulty
          </p>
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
            disabled={isGenerating}
            onClick={() => handleRegenerate(undefined)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white/80 border border-white/90 rounded-xl shadow-xs hover:bg-white transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            {isGenerating && !isWeakMode ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCw className="w-3.5 h-3.5" />
            )}
            <span>New Quiz</span>
          </button>

          {uniqueWeakTopicNames.length > 0 && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => handleRegenerate(uniqueWeakTopicNames)}
              className="px-3.5 py-2 text-xs font-medium text-white bg-amber-600/95 hover:bg-amber-700 rounded-xl shadow-sm transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              {isGenerating && isWeakMode ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>
                Revise Weak Topics ({uniqueWeakTopicNames.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* End-of-Quiz Score Summary */}
      {submitted && (
        <div className="liquid-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-slate-500">Quiz Score</p>
            <div className="flex items-baseline gap-3 mt-1">
              <span className="text-3xl font-semibold text-slate-900 tabular-nums">
                {correctCount} / {questions.length}
              </span>
              <span
                className={`text-sm font-medium tabular-nums ${
                  scorePct >= 75 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {scorePct}% Accuracy
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              {correctCount === questions.length
                ? 'Full score achieved across all concepts in this quiz.'
                : `${questions.length - correctCount} missed question(s) added to Weak Topics for targeted revision.`}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleResetAttempt}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white/80 border border-white/90 rounded-xl shadow-xs hover:bg-white transition-colors"
            >
              Retake Quiz
            </button>
            {uniqueWeakTopicNames.length > 0 && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => handleRegenerate(uniqueWeakTopicNames)}
                className="px-4 py-2 text-xs font-medium text-white liquid-btn-primary rounded-xl transition-all"
              >
                Drill Weak Topics
              </button>
            )}
          </div>
        </div>
      )}

      {/* Question List */}
      <div className="space-y-5">
        {questions.map((q, qIdx) => {
          const chosen = selectedAnswers[q.id];
          const isCorrect = submitted && chosen === q.correctIndex;
          const existingRating = ratings.find(
            (r) => r.questionId === q.id && r.studySetId === studySet.id
          );

          return (
            <div
              key={q.id}
              className="liquid-glass rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Question {qIdx + 1} · {q.topic} · Chunk {q.sourceChunkIndex + 1}
                </span>
                {submitted && (
                  <span
                    className={`font-medium flex items-center gap-1 ${
                      isCorrect ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Incorrect</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              <h4 className="text-base font-medium text-slate-900 leading-relaxed">
                {q.question}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {q.options.map((opt, optIdx) => {
                  const isSelected = chosen === optIdx;
                  const isRightAnswer = q.correctIndex === optIdx;

                  let style =
                    'bg-white/60 border-white/80 text-slate-800 hover:bg-white/90';
                  if (submitted) {
                    if (isRightAnswer) {
                      style =
                        'bg-emerald-50/90 border-emerald-300 text-emerald-900 font-medium';
                    } else if (isSelected && !isRightAnswer) {
                      style = 'bg-red-50/90 border-red-300 text-red-900';
                    } else {
                      style = 'bg-white/40 border-white/60 text-slate-500';
                    }
                  } else if (isSelected) {
                    style =
                      'bg-sky-50/95 border-sky-600 text-sky-950 font-medium shadow-xs';
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={submitted}
                      onClick={() =>
                        setSelectedAnswers((prev) => ({
                          ...prev,
                          [q.id]: optIdx,
                        }))
                      }
                      className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors flex items-start gap-2.5 ${style}`}
                    >
                      <span className="font-mono text-xs pt-0.5 shrink-0 opacity-70">
                        {String.fromCharCode(65 + optIdx)}.
                      </span>
                      <span className="leading-snug">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <div className="pt-3 border-t border-white/60 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                    <span className="font-semibold text-slate-800">
                      Explanation:{' '}
                    </span>
                    {q.explanation}
                  </p>

                  {/* Accuracy Evaluation Rating */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-500 mr-1">
                      Rate question:
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void onRateQuestion(q.id, q.question, 'accurate')
                      }
                      className={`px-2 py-1 text-xs rounded-lg border flex items-center gap-1 transition-colors ${
                        existingRating?.rating === 'accurate'
                          ? 'bg-emerald-50/95 border-emerald-300 text-emerald-800'
                          : 'bg-white/75 border-white/85 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>Accurate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onRateQuestion(q.id, q.question, 'partial')
                      }
                      className={`px-2 py-1 text-xs rounded-lg border flex items-center gap-1 transition-colors ${
                        existingRating?.rating === 'partial'
                          ? 'bg-amber-50/95 border-amber-300 text-amber-800'
                          : 'bg-white/75 border-white/85 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <MinusCircle className="w-3 h-3" />
                      <span>Partial</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onRateQuestion(q.id, q.question, 'inaccurate')
                      }
                      className={`px-2 py-1 text-xs rounded-lg border flex items-center gap-1 transition-colors ${
                        existingRating?.rating === 'inaccurate'
                          ? 'bg-red-50/95 border-red-300 text-red-800'
                          : 'bg-white/75 border-white/85 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <ThumbsDown className="w-3 h-3" />
                      <span>Inaccurate</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Submit Footer */}
      {!submitted && questions.length > 0 && (
        <div className="flex items-center justify-between pt-4 border-t border-white/25">
          <span className="text-xs text-white/85 tabular-nums">
            {answeredCount} of {questions.length} answered
          </span>
          <button
            type="button"
            disabled={answeredCount === 0}
            onClick={() => void handleSubmitQuiz()}
            className="px-5 py-2.5 text-sm font-medium text-white liquid-btn-primary rounded-xl transition-all disabled:opacity-40 whitespace-nowrap"
          >
            Submit Quiz & Grade
          </button>
        </div>
      )}
    </div>
  );
};
