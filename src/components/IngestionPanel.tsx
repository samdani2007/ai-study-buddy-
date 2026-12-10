import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  ScanText,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type {
  DifficultyLevel,
  SourceType,
  TextChunk,
  TextCleaningStats,
} from '../types/study';
import {
  chunkStudyText,
  cleanStudyText,
  extractTextFromPdf,
  fileToBase64,
} from '../lib/textProcessor';
import { SAMPLE_STUDY_PACKS } from '../data/sampleNotes';

interface IngestionPanelProps {
  onGenerateStudySet: (payload: {
    title: string;
    sourceType: SourceType;
    difficulty: DifficultyLevel;
    cleanedText: string;
    chunks: TextChunk[];
  }) => Promise<void>;
  isGenerating: boolean;
  generationStage: string;
}

export const IngestionPanel: React.FC<IngestionPanelProps> = ({
  onGenerateStudySet,
  isGenerating,
  generationStage,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [ocrEnabled, setOcrEnabled] = useState(false);
  const [title, setTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [pages, setPages] = useState<string[] | undefined>(undefined);
  const [sourceType, setSourceType] = useState<SourceType>('text');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [chunkSize, setChunkSize] = useState<number>(1200);
  const [showChunks, setShowChunks] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionNote, setExtractionNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const cleanedResult = cleanStudyText(rawText, pages);
  const chunks = chunkStudyText(cleanedResult.cleanedText, chunkSize, 150);
  const stats: TextCleaningStats = {
    ...cleanedResult.stats,
    chunkCount: chunks.length,
  };

  async function runServerOcr(file: File): Promise<string> {
    const fileBase64 = await fileToBase64(file);
    const res = await fetch('/api/study/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileBase64,
        mimeType: file.type || 'application/pdf',
        fileName: file.name,
      }),
    });
    const data = (await res.json()) as { text?: string; error?: string };
    if (!res.ok || !data.text) {
      throw new Error(data.error || 'OCR extraction failed.');
    }
    return data.text;
  }

  async function handleFileSelected(file: File) {
    setErrorMsg('');
    setExtractionNote('');
    setIsExtracting(true);

    try {
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      if (!title.trim()) {
        setTitle(cleanName);
      }

      const isPdf =
        file.type === 'application/pdf' ||
        file.name.toLowerCase().endsWith('.pdf');
      const isImage = file.type.startsWith('image/');

      if (isImage) {
        setExtractionNote('Running vision OCR on uploaded note image...');
        const ocrText = await runServerOcr(file);
        setRawText(ocrText);
        setPages(undefined);
        setSourceType('ocr');
        setExtractionNote(`Extracted text via OCR from ${file.name}.`);
        return;
      }

      if (isPdf) {
        if (ocrEnabled) {
          setExtractionNote('Running OCR mode on PDF document...');
          const ocrText = await runServerOcr(file);
          setRawText(ocrText);
          setPages(undefined);
          setSourceType('ocr');
          setExtractionNote(`Extracted text via OCR from ${file.name}.`);
          return;
        }

        const pdfRes = await extractTextFromPdf(file);
        if (pdfRes.isLikelyScanned) {
          setExtractionNote(
            'Low text yield detected (scanned PDF). Automatically running vision OCR...'
          );
          const ocrText = await runServerOcr(file);
          setRawText(ocrText);
          setPages(undefined);
          setSourceType('ocr');
          setExtractionNote(
            `Scanned PDF detected (${pdfRes.pageCount} pages) — extracted text via OCR.`
          );
        } else {
          setRawText(pdfRes.rawText);
          setPages(pdfRes.pages);
          setSourceType('pdf');
          setExtractionNote(
            `Extracted ${pdfRes.pageCount} page${pdfRes.pageCount === 1 ? '' : 's'} from ${file.name}.`
          );
        }
        return;
      }

      const text = await file.text();
      setRawText(text);
      setPages(undefined);
      setSourceType('text');
      setExtractionNote(`Loaded text from ${file.name}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process uploaded file.'
      );
    } finally {
      setIsExtracting(false);
    }
  }

  function handleLoadSample(sampleId: string) {
    const sample = SAMPLE_STUDY_PACKS.find((s) => s.id === sampleId);
    if (!sample) return;
    setErrorMsg('');
    setTitle(sample.title);
    setRawText(sample.rawText);
    setPages(sample.rawText.split(/Page \d+/));
    setSourceType('sample');
    setExtractionNote(`Loaded sample notes: ${sample.subject}.`);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (!cleanedResult.cleanedText.trim() || chunks.length === 0) {
      setErrorMsg('Please upload a PDF/image or paste study notes first.');
      return;
    }
    try {
      await onGenerateStudySet({
        title: title.trim() || 'Untitled Study Notes',
        sourceType,
        difficulty,
        cleanedText: cleanedResult.cleanedText,
        chunks,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Generation failed. Please try again.'
      );
    }
  }

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
      {/* Left Column: Input & Extraction */}
      <div className="lg:col-span-7 liquid-glass rounded-2xl p-6 lg:p-8 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
                Import Study Material
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Upload lecture PDFs, photographed notes, or paste raw text.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 liquid-segmented rounded-xl">
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  inputMode === 'upload'
                    ? 'bg-white/95 text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upload File
              </button>
              <button
                type="button"
                onClick={() => setInputMode('paste')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  inputMode === 'paste'
                    ? 'bg-white/95 text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Paste Notes
              </button>
            </div>
          </div>

          <div className="mb-5">
            <label
              htmlFor="study-title"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Study Set Title
            </label>
            <input
              id="study-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Organic Chemistry — Stereochemistry Lecture 4"
              maxLength={160}
              className="w-full px-3.5 py-2.5 text-sm bg-white/65 border border-white/80 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white/90 transition-colors"
            />
          </div>

          {inputMode === 'upload' ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFileSelected(file);
                }}
                className="border border-dashed border-sky-300/80 rounded-2xl p-8 text-center bg-white/40 hover:bg-white/60 transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileSelected(file);
                  }}
                />
                <div className="mx-auto w-11 h-11 rounded-xl liquid-glass-subtle flex items-center justify-center text-sky-700 mb-3">
                  {isExtracting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Upload className="w-5 h-5" />
                  )}
                </div>
                <p className="text-sm font-medium text-slate-900">
                  {isExtracting
                    ? 'Extracting text from document...'
                    : 'Drop a PDF, image of notes, or text file here'}
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Supports PDF, PNG, JPG, WEBP, TXT, MD
                </p>
                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-medium text-slate-800 bg-white/85 border border-white/90 rounded-xl shadow-xs hover:bg-white transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  Choose File
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 py-2 border-t border-white/60">
                <div className="flex items-center gap-2.5">
                  <ScanText className="w-4 h-4 text-slate-500 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-slate-800">
                      Force Vision OCR for PDFs
                    </p>
                    <p className="text-xs text-slate-500">
                      Use AI transcription even if the PDF has an embedded text layer.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ocrEnabled}
                  onClick={() => setOcrEnabled((v) => !v)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    ocrEnabled
                      ? 'bg-sky-700 text-white border-sky-600 shadow-xs'
                      : 'bg-white/75 text-slate-700 border-white/85 hover:bg-white'
                  }`}
                >
                  {ocrEnabled ? 'OCR Enabled' : 'Auto Detect'}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="raw-notes-textarea"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Raw Notes Text
              </label>
              <textarea
                id="raw-notes-textarea"
                rows={9}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setPages(undefined);
                  setSourceType('text');
                }}
                placeholder="Paste lecture transcripts, textbook excerpts, or study outlines..."
                className="w-full px-3.5 py-2.5 text-sm bg-white/65 border border-white/80 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white/90 transition-colors"
              />
            </div>
          )}

          {extractionNote && (
            <p className="mt-3 text-xs text-sky-800 font-medium flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{extractionNote}</span>
            </p>
          )}
        </div>

        <div className="pt-5 mt-6 border-t border-white/60 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Try a sample lecture deck:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {SAMPLE_STUDY_PACKS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleLoadSample(sample.id)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white/70 hover:bg-white border border-white/80 rounded-lg transition-colors whitespace-nowrap"
              >
                {sample.subject}: {sample.title.split('&')[0].trim()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Column: Processing Pipeline & Generation Controls */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 liquid-glass rounded-2xl p-6 lg:p-8 flex flex-col justify-between"
      >
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              Text Processing & AI Settings
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Strips page numbers and running headers, then chunks notes for generation and RAG retrieval.
            </p>
          </div>

          {/* Cleaning & Chunk Metrics */}
          <div className="grid grid-cols-2 gap-4 py-4 border-y border-white/60">
            <div>
              <p className="text-xs text-slate-500">Cleaned Length</p>
              <p className="text-lg font-mono font-medium text-slate-900 tabular-nums mt-0.5">
                {stats.cleanedChars.toLocaleString()} chars
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Noise Removed</p>
              <p className="text-lg font-mono font-medium text-slate-900 tabular-nums mt-0.5">
                {stats.removedLines} lines
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Page Markers Stripped</p>
              <p className="text-lg font-mono font-medium text-slate-900 tabular-nums mt-0.5">
                {stats.removedPageMarkers}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Context Chunks</p>
              <p className="text-lg font-mono font-medium text-sky-700 tabular-nums mt-0.5">
                {stats.chunkCount}
              </p>
            </div>
          </div>

          {/* Chunk Size Slider */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label
                htmlFor="chunk-size-slider"
                className="font-medium text-slate-700 flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                <span>Chunk Size Target</span>
              </label>
              <span className="font-mono text-slate-700 tabular-nums">
                {chunkSize} chars
              </span>
            </div>
            <input
              id="chunk-size-slider"
              type="range"
              min={600}
              max={2400}
              step={200}
              value={chunkSize}
              onChange={(e) => setChunkSize(Number(e.target.value))}
              className="w-full accent-sky-700 cursor-pointer"
            />
          </div>

          {/* Difficulty Selector */}
          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">
              Question & Flashcard Difficulty
            </p>
            <div className="grid grid-cols-3 gap-1.5 p-1 liquid-segmented rounded-xl">
              {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  className={`py-2 text-xs font-medium rounded-lg capitalize transition-all whitespace-nowrap ${
                    difficulty === lvl
                      ? 'bg-white/95 text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Chunk Preview Toggle */}
          {chunks.length > 0 && (
            <div className="border-t border-white/60 pt-4">
              <button
                type="button"
                onClick={() => setShowChunks((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-medium text-slate-700 hover:text-slate-900"
              >
                <span>Inspect Cleaned Text Chunks ({chunks.length})</span>
                {showChunks ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
              {showChunks && (
                <div className="mt-3 max-h-44 overflow-y-auto space-y-2 pr-1">
                  {chunks.slice(0, 6).map((c) => (
                    <div
                      key={c.index}
                      className="p-2.5 liquid-glass-subtle rounded-xl text-xs text-slate-600"
                    >
                      <span className="font-mono text-slate-500 block mb-1">
                        Chunk {c.index + 1} · {c.text.length} chars
                      </span>
                      <p className="line-clamp-3 leading-relaxed">{c.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50/90 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="pt-6 mt-6 border-t border-white/60">
          <button
            type="submit"
            disabled={isGenerating || isExtracting || chunks.length === 0}
            className="w-full py-3 px-4 text-sm font-medium text-white liquid-btn-primary rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{generationStage || 'Generating Study Materials...'}</span>
              </>
            ) : (
              <span>Generate Summary, Flashcards & Quiz</span>
            )}
          </button>
        </div>
      </form>
    </section>
  );
};
