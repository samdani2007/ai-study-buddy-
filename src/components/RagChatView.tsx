import React, { useState } from 'react';
import { Send, Loader2, BookMarked, AlertCircle } from 'lucide-react';
import type { RagMessage, StudySet } from '../types/study';
import {
  loadCachedEmbeddings,
  saveCachedEmbeddings,
} from '../lib/storage';

interface RagChatViewProps {
  studySet: StudySet;
}

export const RagChatView: React.FC<RagChatViewProps> = ({ studySet }) => {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<RagMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [embeddingsIndexed, setEmbeddingsIndexed] = useState(() =>
    Boolean(loadCachedEmbeddings(studySet.id))
  );

  const starterPrompts = [
    `What are the most critical mechanisms or concepts in ${studySet.title}?`,
    'Explain any common misconceptions or edge cases mentioned in these notes.',
    'Summarize the key quantitative steps, formulas, or properties.',
  ];

  async function askQuestion(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || isLoading) return;

    setErrorMsg('');
    setQuestion('');
    const userMsg: RagMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const cached = loadCachedEmbeddings(studySet.id);
      const res = await fetch('/api/study/rag', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          chunks: studySet.chunks,
          chunkEmbeddings: cached,
        }),
      });

      const data = (await res.json()) as {
        answer?: string;
        citations?: RagMessage['citations'];
        embeddings?: number[][];
        error?: string;
      };

      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'Failed to retrieve grounded answer.');
      }

      if (Array.isArray(data.embeddings) && data.embeddings.length > 0) {
        saveCachedEmbeddings(studySet.id, data.embeddings);
        setEmbeddingsIndexed(true);
      }

      const assistantMsg: RagMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: data.answer,
        citations: data.citations || [],
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to query notes right now.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Q&A Thread */}
      <div className="lg:col-span-8 liquid-glass rounded-2xl p-6 flex flex-col min-h-[480px] justify-between">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/60 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Ask Questions About Your Notes
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Semantic retrieval over {studySet.chunkCount} chunks ·{' '}
                {embeddingsIndexed
                  ? 'Vector embeddings cached'
                  : 'Embeddings indexed on first query'}
              </p>
            </div>
          </div>

          {messages.length === 0 ? (
            <div className="py-10 space-y-4">
              <p className="text-sm text-slate-600">
                Ask any specific question. Relevant note chunks are retrieved via cosine similarity and cited inline.
              </p>
              <div className="space-y-2">
                {starterPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void askQuestion(prompt)}
                    className="block w-full text-left px-4 py-2.5 text-xs font-medium text-slate-700 liquid-glass-subtle hover:bg-white/85 rounded-xl transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5 max-h-[420px] overflow-y-auto pr-1">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === 'user'
                      ? 'flex justify-end'
                      : 'flex justify-start'
                  }
                >
                  <div
                    className={`max-w-[90%] rounded-2xl p-4 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'liquid-btn-primary text-white'
                        : 'liquid-glass-subtle text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-white/60 space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Retrieved Source Chunks
                        </p>
                        {msg.citations.map((cit, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-2.5 bg-white/75 border border-white/85 rounded-xl text-xs text-slate-600"
                          >
                            <div className="flex items-center justify-between font-mono text-slate-500 mb-1">
                              <span>Chunk {cit.chunkIndex + 1}</span>
                              <span className="tabular-nums">
                                {(cit.similarity * 100).toFixed(1)}% match
                              </span>
                            </div>
                            <p className="leading-relaxed">{cit.excerpt}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-sky-700" />
                  <span>Retrieving matching chunks and synthesizing answer...</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pt-4 mt-4 border-t border-white/60 space-y-3">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50/90 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(question);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question grounded in your uploaded notes..."
              className="flex-1 px-4 py-2.5 text-sm bg-white/65 border border-white/80 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white/95"
            />
            <button
              type="submit"
              disabled={isLoading || !question.trim()}
              className="px-4 py-2.5 text-sm font-medium text-white liquid-btn-primary rounded-xl transition-all disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>Ask</span>
            </button>
          </form>
        </div>
      </div>

      {/* Right: Indexed Chunks Reference */}
      <div className="lg:col-span-4 liquid-glass rounded-2xl p-6 space-y-4">
        <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <BookMarked className="w-4 h-4 text-sky-700" />
          <span>Indexed Note Chunks ({studySet.chunks.length})</span>
        </h4>
        <div className="max-h-[400px] overflow-y-auto space-y-2.5 pr-1">
          {studySet.chunks.map((c) => (
            <div
              key={c.index}
              className="p-3 liquid-glass-subtle rounded-xl text-xs text-slate-600"
            >
              <p className="font-mono text-slate-500 mb-1 tabular-nums">
                Chunk {c.index + 1} · {c.text.length} chars
              </p>
              <p className="line-clamp-3 leading-relaxed">{c.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
