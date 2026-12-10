import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  DifficultyLevel,
  FlashcardItem,
  QuizQuestion,
  StudySummary,
  TextChunk,
} from './src/types/study.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('429') ||
        msg.includes('ECONNRESET');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function parseErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message:
        'Gemini API key is missing or invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'API rate limit reached. Please wait a moment and try again.',
    };
  }
  return { status: 500, message: raw || 'AI processing failed.' };
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function difficultyGuidance(difficulty: DifficultyLevel): string {
  switch (difficulty) {
    case 'easy':
      return 'Target foundational understanding: clear definitions, core facts, direct recall, and straightforward distractors.';
    case 'hard':
      return 'Target deep mastery: multi-step synthesis, edge cases, causal reasoning, subtle technical distinctions, and plausible high-rigor distractors.';
    case 'medium':
    default:
      return 'Target applied comprehension: conceptual relationships, mechanisms, compare/contrast questions, and realistic distractors.';
  }
}

function formatChunksForPrompt(chunks: TextChunk[], maxChars = 42000): string {
  let out = '';
  for (const chunk of chunks) {
    const block = `[Chunk ${chunk.index}]\n${chunk.text}\n\n`;
    if (out.length + block.length > maxChars) break;
    out += block;
  }
  return out.trim();
}

async function generateSummary(
  ai: GoogleGenAI,
  title: string,
  chunksText: string
): Promise<StudySummary> {
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Study Material Title: ${title}\n\nNotes:\n${chunksText}\n\nSummarize these notes into a clear, accurate academic study guide strictly grounded in the text above.`,
      config: {
        systemInstruction:
          'You are a scholarly academic tutor. Summarize the provided notes in crisp key points, core terms, and common misconceptions. Never invent facts not present in the notes.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveOverview: {
              type: Type.STRING,
              description: '2-3 sentence cohesive overview of the study notes.',
            },
            keyPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '6-10 concise bullet takeaways.',
            },
            keyTerms: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                },
                required: ['term', 'definition'],
              },
              description: '5-8 essential definitions or formulas.',
            },
            pitfalls: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3-5 common mistakes or exam traps related to these notes.',
            },
          },
          required: ['executiveOverview', 'keyPoints', 'keyTerms', 'pitfalls'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as StudySummary;
  return {
    executiveOverview: parsed.executiveOverview || '',
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.slice(0, 12) : [],
    keyTerms: Array.isArray(parsed.keyTerms) ? parsed.keyTerms.slice(0, 12) : [],
    pitfalls: Array.isArray(parsed.pitfalls) ? parsed.pitfalls.slice(0, 8) : [],
  };
}

async function generateFlashcards(
  ai: GoogleGenAI,
  title: string,
  chunksText: string,
  difficulty: DifficultyLevel,
  focusTopics?: string[]
): Promise<FlashcardItem[]> {
  const focusClause = focusTopics?.length
    ? `\nPrioritize these weak topics: ${focusTopics.join(', ')}.`
    : '';

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Study Material Title: ${title}\nDifficulty: ${difficulty}\n${difficultyGuidance(difficulty)}${focusClause}\n\nNotes:\n${chunksText}\n\nGenerate 10 high-utility study flashcards strictly grounded in these notes.`,
      config: {
        systemInstruction:
          'You create concise, Anki-quality flashcards. Each front question tests one clear concept, and each back answer is accurate, memorable, and grounded in the source chunk.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              answer: { type: Type.STRING },
              topic: { type: Type.STRING },
              sourceChunkIndex: { type: Type.INTEGER },
            },
            required: ['question', 'answer', 'topic', 'sourceChunkIndex'],
          },
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const raw = JSON.parse((response.text ?? '[]').trim()) as Array<{
    question: string;
    answer: string;
    topic: string;
    sourceChunkIndex: number;
  }>;

  return (Array.isArray(raw) ? raw : []).slice(0, 15).map((item, idx) => ({
    id: `fc_${Date.now()}_${idx}`,
    question: String(item.question || '').trim(),
    answer: String(item.answer || '').trim(),
    topic: String(item.topic || 'General').trim(),
    difficulty,
    sourceChunkIndex: Number.isFinite(item.sourceChunkIndex) ? item.sourceChunkIndex : 0,
  }));
}

async function generateQuiz(
  ai: GoogleGenAI,
  title: string,
  chunksText: string,
  difficulty: DifficultyLevel,
  focusTopics?: string[]
): Promise<QuizQuestion[]> {
  const focusClause = focusTopics?.length
    ? `\nGenerate remedial practice questions specifically targeting these weak topics: ${focusTopics.join(', ')}.`
    : '';

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Study Material Title: ${title}\nDifficulty: ${difficulty}\n${difficultyGuidance(difficulty)}${focusClause}\n\nNotes:\n${chunksText}\n\nGenerate 8 multiple-choice questions with exactly 4 options each, a 0-based correctIndex (0..3), and a concise explanation citing why the correct answer is right.`,
      config: {
        systemInstruction:
          'You write rigorous, unambiguous multiple-choice assessment items strictly from the provided notes. Every question must have exactly 4 distinct options and a clear explanation.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
              topic: { type: Type.STRING },
              sourceChunkIndex: { type: Type.INTEGER },
            },
            required: [
              'question',
              'options',
              'correctIndex',
              'explanation',
              'topic',
              'sourceChunkIndex',
            ],
          },
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const raw = JSON.parse((response.text ?? '[]').trim()) as Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    topic: string;
    sourceChunkIndex: number;
  }>;

  return (Array.isArray(raw) ? raw : [])
    .filter((q) => Array.isArray(q.options) && q.options.length >= 4)
    .slice(0, 12)
    .map((item, idx) => {
      const options = item.options.slice(0, 4).map((o) => String(o).trim());
      const safeIndex =
        Number.isInteger(item.correctIndex) &&
        item.correctIndex >= 0 &&
        item.correctIndex < 4
          ? item.correctIndex
          : 0;
      return {
        id: `qz_${Date.now()}_${idx}`,
        question: String(item.question || '').trim(),
        options,
        correctIndex: safeIndex,
        explanation: String(item.explanation || '').trim(),
        topic: String(item.topic || 'Core Concept').trim(),
        difficulty,
        sourceChunkIndex: Number.isFinite(item.sourceChunkIndex)
          ? item.sourceChunkIndex
          : 0,
      };
    });
}

async function embedTexts(ai: GoogleGenAI, texts: string[]): Promise<number[][]> {
  const vectors: number[][] = [];
  const batchSize = 20;
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const res = await withRetry(() =>
      ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: batch,
      })
    );
    const embeddings = res.embeddings ?? [];
    for (const emb of embeddings) {
      vectors.push(emb.values ?? []);
    }
  }
  return vectors;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/study/ocr', async (req: Request, res: Response) => {
    try {
      const { fileBase64, mimeType, fileName } = req.body as {
        fileBase64?: string;
        mimeType?: string;
        fileName?: string;
      };

      if (!fileBase64 || !mimeType) {
        res.status(400).json({ error: 'Missing file payload or MIME type.' });
        return;
      }

      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: fileBase64,
                },
              },
              {
                text: `Perform accurate OCR transcription on this uploaded study document (${fileName || 'notes'}). Preserve headings, formulas, bullet lists, and definitions cleanly. Exclude decorative page numbers or running headers/footers. Output plain readable text only.`,
              },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(422).json({
          error: 'No readable text could be extracted from this file.',
        });
        return;
      }

      res.json({ text });
    } catch (err) {
      const { status, message } = parseErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/study/generate', async (req: Request, res: Response) => {
    try {
      const { title, chunks, difficulty, mode, focusTopics } = req.body as {
        title?: string;
        chunks?: TextChunk[];
        difficulty?: DifficultyLevel;
        mode?: 'all' | 'summary' | 'flashcards' | 'quiz' | 'weak_drill';
        focusTopics?: string[];
      };

      if (!Array.isArray(chunks) || chunks.length === 0) {
        res.status(400).json({ error: 'Study chunks are required.' });
        return;
      }

      const safeTitle = (title || 'Untitled Study Notes').slice(0, 160);
      const safeDifficulty: DifficultyLevel =
        difficulty === 'easy' || difficulty === 'hard' ? difficulty : 'medium';
      const chunksText = formatChunksForPrompt(chunks);
      const ai = getAiClient();

      if (mode === 'summary') {
        const summary = await generateSummary(ai, safeTitle, chunksText);
        res.json({ summary });
        return;
      }

      if (mode === 'flashcards') {
        const flashcards = await generateFlashcards(
          ai,
          safeTitle,
          chunksText,
          safeDifficulty,
          focusTopics
        );
        res.json({ flashcards });
        return;
      }

      if (mode === 'quiz' || mode === 'weak_drill') {
        const quizQuestions = await generateQuiz(
          ai,
          safeTitle,
          chunksText,
          safeDifficulty,
          focusTopics
        );
        res.json({ quizQuestions });
        return;
      }

      const [summary, flashcards, quizQuestions] = await Promise.all([
        generateSummary(ai, safeTitle, chunksText),
        generateFlashcards(ai, safeTitle, chunksText, safeDifficulty),
        generateQuiz(ai, safeTitle, chunksText, safeDifficulty),
      ]);

      res.json({ summary, flashcards, quizQuestions });
    } catch (err) {
      const { status, message } = parseErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/study/embed-chunks', async (req: Request, res: Response) => {
    try {
      const { chunks } = req.body as { chunks?: TextChunk[] };
      if (!Array.isArray(chunks) || chunks.length === 0) {
        res.status(400).json({ error: 'Chunks array is required.' });
        return;
      }
      const ai = getAiClient();
      const embeddings = await embedTexts(
        ai,
        chunks.slice(0, 50).map((c) => c.text)
      );
      res.json({ embeddings });
    } catch (err) {
      const { status, message } = parseErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/study/rag', async (req: Request, res: Response) => {
    try {
      const { question, chunks, chunkEmbeddings } = req.body as {
        question?: string;
        chunks?: TextChunk[];
        chunkEmbeddings?: number[][];
      };

      if (!question?.trim() || !Array.isArray(chunks) || chunks.length === 0) {
        res.status(400).json({ error: 'Question and study chunks are required.' });
        return;
      }

      const ai = getAiClient();
      const safeChunks = chunks.slice(0, 50);

      let vectors = chunkEmbeddings;
      let newlyComputedEmbeddings: number[][] | undefined;

      if (!Array.isArray(vectors) || vectors.length !== safeChunks.length) {
        vectors = await embedTexts(
          ai,
          safeChunks.map((c) => c.text)
        );
        newlyComputedEmbeddings = vectors;
      }

      const [queryVector] = await embedTexts(ai, [question.trim()]);

      const scored = safeChunks
        .map((chunk, i) => ({
          chunk,
          similarity: cosineSimilarity(queryVector ?? [], vectors![i] ?? []),
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 4);

      const retrievedContext = scored
        .map(
          (item) =>
            `[Chunk ${item.chunk.index + 1}] (relevance ${(item.similarity * 100).toFixed(1)}%)\n${item.chunk.text}`
        )
        .join('\n\n');

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Retrieved Study Note Excerpts:\n${retrievedContext}\n\nStudent Question: ${question.trim()}\n\nAnswer the student's question accurately using the retrieved excerpts above. Cite chunk numbers inline like [Chunk 1] whenever referencing information. If the retrieved notes do not contain the answer, clearly say so rather than guessing.`,
          config: {
            systemInstruction:
              'You are a grounded study assistant performing Retrieval-Augmented Generation. Only state facts supported by the retrieved chunks and always include [Chunk N] citations.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      res.json({
        answer: (response.text ?? '').trim(),
        citations: scored.map((s) => ({
          chunkIndex: s.chunk.index,
          similarity: Number(s.similarity.toFixed(4)),
          excerpt:
            s.chunk.text.length > 220
              ? `${s.chunk.text.slice(0, 220).trim()}...`
              : s.chunk.text,
        })),
        embeddings: newlyComputedEmbeddings,
      });
    } catch (err) {
      const { status, message } = parseErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Study Buddy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
