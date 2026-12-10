import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  FlashcardItem,
  StudySet,
  TextChunk,
  TextCleaningStats,
} from '../types/study';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfExtractionResult {
  rawText: string;
  pageCount: number;
  isLikelyScanned: boolean;
  pages: string[];
}

export async function extractTextFromPdf(
  file: File
): Promise<PdfExtractionResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const pages: string[] = [];

  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let lastY: number | null = null;
    let currentLine = '';

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const transform = item.transform as number[] | undefined;
      const y = transform ? Math.round(transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += (currentLine && !currentLine.endsWith(' ') ? ' ' : '') + item.str;
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pages.push(lines.join('\n'));
  }

  const rawText = pages.join('\n\n');
  const charsPerPage = pageCount > 0 ? rawText.replace(/\s+/g, '').length / pageCount : 0;

  return {
    rawText,
    pageCount,
    isLikelyScanned: charsPerPage < 45,
    pages,
  };
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function cleanStudyText(
  rawText: string,
  pages?: string[]
): { cleanedText: string; stats: Omit<TextCleaningStats, 'chunkCount'> } {
  const originalChars = rawText.length;

  // Detect repeated running headers/footers if multi-page
  const repeatedLines = new Set<string>();
  if (pages && pages.length >= 3) {
    const edgeCounts = new Map<string, number>();
    for (const p of pages) {
      const pageLines = p
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const candidates = [pageLines[0], pageLines[pageLines.length - 1]].filter(
        Boolean
      );
      for (const c of candidates) {
        if (c.length <= 80) {
          edgeCounts.set(c, (edgeCounts.get(c) || 0) + 1);
        }
      }
    }
    for (const [line, count] of edgeCounts.entries()) {
      if (count >= Math.max(3, Math.floor(pages.length * 0.5))) {
        repeatedLines.add(line);
      }
    }
  }

  // Merge hyphenated line wraps before line-by-line filtering
  const dehyphenated = rawText.replace(/([a-zA-Z])-\s*\n\s*([a-zA-Z])/g, '$1$2');
  const lines = dehyphenated.split(/\r?\n/);

  let removedLines = 0;
  let removedPageMarkers = 0;
  const kept: string[] = [];

  const pageNumberRegex =
    /^(?:page\s*\d+(?:\s*(?:of|\/)\s*\d+)?|\d+\s*\/\s*\d+|[-–—]\s*\d+\s*[-–—]|\d{1,4})$/i;

  for (const line of lines) {
    const trimmed = line.replace(/\s+/g, ' ').trim();
    if (!trimmed) {
      if (kept.length > 0 && kept[kept.length - 1] !== '') {
        kept.push('');
      }
      continue;
    }
    if (pageNumberRegex.test(trimmed)) {
      removedPageMarkers++;
      removedLines++;
      continue;
    }
    if (repeatedLines.has(trimmed)) {
      removedLines++;
      continue;
    }
    kept.push(trimmed);
  }

  let cleanedText = kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (cleanedText.length > 78000) {
    cleanedText = cleanedText.slice(0, 78000);
  }

  return {
    cleanedText,
    stats: {
      originalChars,
      cleanedChars: cleanedText.length,
      removedLines,
      removedPageMarkers,
    },
  };
}

export function chunkStudyText(
  cleanedText: string,
  targetChunkSize = 1200,
  overlap = 150
): TextChunk[] {
  const normalized = cleanedText.trim();
  if (!normalized) return [];

  const paragraphs = normalized.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  const chunks: TextChunk[] = [];
  let buffer = '';

  const pushBuffer = (text: string) => {
    const trimmed = text.trim();
    if (trimmed) {
      chunks.push({ index: chunks.length, text: trimmed });
    }
  };

  for (const para of paragraphs) {
    if (para.length > targetChunkSize) {
      if (buffer.trim()) {
        pushBuffer(buffer);
        buffer = '';
      }
      const sentences = para.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [para];
      let sentenceBuf = '';
      for (const s of sentences) {
        if ((sentenceBuf + ' ' + s).length > targetChunkSize && sentenceBuf.trim()) {
          pushBuffer(sentenceBuf);
          const tail = sentenceBuf.slice(-overlap).trim();
          sentenceBuf = tail ? `${tail} ${s.trim()}` : s.trim();
        } else {
          sentenceBuf = sentenceBuf ? `${sentenceBuf} ${s.trim()}` : s.trim();
        }
      }
      if (sentenceBuf.trim()) {
        buffer = sentenceBuf.trim();
      }
      continue;
    }

    if ((buffer + '\n\n' + para).length > targetChunkSize && buffer.trim()) {
      pushBuffer(buffer);
      const tail = buffer.slice(-overlap).trim();
      buffer = tail ? `${tail}\n\n${para}` : para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }

    if (chunks.length >= 49) break;
  }

  if (buffer.trim() && chunks.length < 50) {
    pushBuffer(buffer);
  }

  return chunks.slice(0, 50);
}

function escapeCsvCell(value: string): string {
  const cleaned = value.replace(/\r?\n/g, '<br>');
  if (/[",]/.test(cleaned)) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

export function exportFlashcardsToAnkiCsv(
  title: string,
  flashcards: FlashcardItem[]
): void {
  const header = 'Front,Back,Tags';
  const rows = flashcards.map((card) => {
    const tag = `${title}_${card.topic}_${card.difficulty}`
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_');
    return [
      escapeCsvCell(card.question),
      escapeCsvCell(card.answer),
      escapeCsvCell(tag),
    ].join(',');
  });
  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-anki.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportStudyReadme(
  activeSet: StudySet | null,
  metrics: {
    totalRated: number;
    accurate: number;
    partial: number;
    inaccurate: number;
    accuracyPct: number;
  }
): void {
  const content = `# AI Study Buddy — Architecture & Evaluation Report

## 1. Pipeline Overview
1. **Input & Extraction**: Browser PDF extraction via \`pdfjs-dist\` with automatic sparse-text detection and optional multimodal OCR via \`gemini-4-hydrogen\`.
2. **Processing**: Deterministic text cleaning (removes running headers/footers, isolated page numbers, hyphenated line wraps) and overlapping paragraph/sentence chunking.
3. **AI Engine**:
   - Structured Summary Generation (\`gemini-4-hydrogen\`)
   - Difficulty-Controlled Flashcard & Quiz Generation (\`easy\` | \`medium\` | \`hard\`) via JSON schema
   - Semantic Q&A via \`gemini-embedding-2\` vector similarity + citation-grounded synthesis
4. **Adaptive Study Loop**: Tracks missed quiz questions into Weak Topics and generates targeted remedial drills.
5. **Interoperability**: One-click Anki CSV flashcard export.

## 2. Evaluation Benchmark (Target: 50 Questions)
- **Questions Rated**: ${metrics.totalRated} / 50
- **Accurate**: ${metrics.accurate}
- **Partially Accurate**: ${metrics.partial}
- **Inaccurate / Hallucinated**: ${metrics.inaccurate}
- **Overall Accuracy Score**: ${metrics.accuracyPct.toFixed(1)}%
${
  activeSet
    ? `\n## 3. Active Study Deck Snapshot\n- **Title**: ${activeSet.title}\n- **Difficulty**: ${activeSet.difficulty}\n- **Chunks**: ${activeSet.chunkCount}\n- **Executive Overview**: ${activeSet.summary.executiveOverview}\n`
    : ''
}
## 4. Known Limitations
- **Messy / Handwritten Notes**: Low-contrast scans or overlapping handwriting can introduce OCR character errors.
- **Chunk Boundary Splits**: Context split across two non-adjacent chunks may require multi-chunk retrieval.
- **Model Hallucinations**: Complex inferential prompts outside the uploaded notes can occasionally generalize beyond source text.
`;

  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ai-study-buddy-report.md';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
