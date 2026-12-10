export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type SourceType = 'pdf' | 'text' | 'ocr' | 'sample';

export interface TextChunk {
  index: number;
  text: string;
}

export interface KeyTerm {
  term: string;
  definition: string;
}

export interface StudySummary {
  executiveOverview: string;
  keyPoints: string[];
  keyTerms: KeyTerm[];
  pitfalls: string[];
}

export interface FlashcardItem {
  id: string;
  question: string;
  answer: string;
  topic: string;
  difficulty: DifficultyLevel;
  sourceChunkIndex: number;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: DifficultyLevel;
  sourceChunkIndex: number;
}

export interface StudySet {
  id: string;
  ownerId: string;
  title: string;
  sourceType: SourceType;
  difficulty: DifficultyLevel;
  cleanedText: string;
  chunkCount: number;
  chunks: TextChunk[];
  summary: StudySummary;
  flashcards: FlashcardItem[];
  quizQuestions: QuizQuestion[];
  knownFlashcardIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
  localCreatedAt?: string;
  localUpdatedAt?: string;
}

export interface WeakTopicRecord {
  id: string;
  ownerId: string;
  studySetId: string;
  studySetTitle: string;
  topic: string;
  question: string;
  correctAnswer: string;
  userAnswer: string;
  explanation: string;
  missCount: number;
  resolved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  localUpdatedAt?: string;
}

export type AccuracyRatingValue = 'accurate' | 'partial' | 'inaccurate';

export interface QuestionRatingRecord {
  id: string;
  ownerId: string;
  studySetId: string;
  questionId: string;
  questionText: string;
  rating: AccuracyRatingValue;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  localUpdatedAt?: string;
}

export interface RagCitation {
  chunkIndex: number;
  similarity: number;
  excerpt: string;
}

export interface RagMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: RagCitation[];
}

export interface TextCleaningStats {
  originalChars: number;
  cleanedChars: number;
  removedLines: number;
  removedPageMarkers: number;
  chunkCount: number;
}
