/**
 * storyGeneration — background generation jobs for Story map uploads.
 * Jobs run asynchronously (never blocking the UI); ChooseMapScreen renders
 * each job as a "downloading app" style tile with a sweeping clock progress
 * overlay and unlocks the tile when the job finishes. Errors surface as a
 * retry badge on the tile instead of crashing.
 */

import { GenerationJob } from '../types/story';
import { isGeminiConfigured, PdfUploadSource, prepareTextbookChapters } from './storyAi';
import { appendChapters, createSubjectMap } from './storyService';

type Listener = (jobs: GenerationJob[]) => void;

/** Exported alias used by UI screens subscribing to the job list. */
export type GenerationJobList = GenerationJob[];

/** Inputs kept in-memory (not on the exported job record) for Retry. */
interface JobInputs {
  subject: string;
  targetMapId: string | null;
  typedNotes: string;
  photoBase64?: string;
  photoBase64s?: string[];
  photoLabels?: string[];
  pdfUri?: string;
  pdfFileName?: string;
  pdfSizeBytes?: number;
  pdfBase64?: string;
  pdfDescription?: string;
  chapterHints?: string[];
}

const jobInputs = new Map<string, JobInputs>();
const jobs = new Map<string, GenerationJob>();
const listeners = new Set<Listener>();

function emit(): void {
  const list = Array.from(jobs.values());
  listeners.forEach((l) => l(list));
}

export function subscribeGenerationJobs(listener: Listener): () => void {
  listeners.add(listener);
  listener(Array.from(jobs.values()));
  return () => listeners.delete(listener);
}

function updateJob(id: string, patch: Partial<GenerationJob>): void {
  const job = jobs.get(id);
  if (!job) return;
  jobs.set(id, { ...job, ...patch });
  emit();
}

/**
 * Kick off a background generation. Immediately creates the job (so the
 * placeholder tile appears), then parses and persists chapters off the UI
 * path. Progress ticks on an interval toward 90% until the real work
 * resolves; 100% on success, error badge on failure. Never throws.
 */
export function startGenerationJob(input: JobInputs): string {
  const id = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  jobInputs.set(id, input);
  const hasPdfForGemini = Boolean((input.pdfUri || input.pdfBase64) && isGeminiConfigured());
  const photoCount = input.photoBase64s?.length ?? (input.photoBase64 ? 1 : 0);
  jobs.set(id, {
    id,
    subject: input.subject,
    targetMapId: input.targetMapId,
    status: 'processing',
    progress: 4,
    statusText: hasPdfForGemini
      ? 'Preparing textbook for Gemini AI…'
      : photoCount > 1
        ? `Scanning ${photoCount} textbook photos…`
        : photoCount === 1
          ? 'Scanning textbook photo…'
          : input.pdfDescription
            ? `Reading ${input.pdfDescription}`
            : 'Reading textbook…',
  });
  emit();

  // Track whether real progress callbacks (upload %, batch chapters) have taken over.
  let hasLiveProgress = false;
  const hintCount = Math.max(1, input.chapterHints?.length ?? 0);
  const ticker = setInterval(() => {
    const job = jobs.get(id);
    if (!job || job.status !== 'processing') {
      clearInterval(ticker);
      return;
    }
    // Don't overwrite real upload/chapter progress with fake ticks.
    if (hasLiveProgress) return;
    if (job.progress < 90) {
      updateJob(id, {
        progress: Math.min(90, job.progress + Math.max(0.5, Math.round(((90 - job.progress) / (hintCount * 4)) * 10) / 10)),
        statusText: job.progress < 20
          ? hasPdfForGemini
            ? 'Scanning PDF pages with Gemini…'
            : 'Scanning full document…'
          : job.progress < 45
            ? hasPdfForGemini
              ? 'Creating NotebookLM-style chapter notes…'
              : `Extracting chapters (0/${hintCount} detected)…`
            : job.progress < 70
              ? 'Writing kid explanations & visuals…'
              : 'Building boss quizzes…',
      });
    }
  }, 700);

  // Run the actual generation asynchronously — errors are contained.
  void (async () => {
    try {
      const pdfSource: PdfUploadSource | undefined =
        input.pdfUri || input.pdfBase64
          ? {
              uri: input.pdfUri,
              fileName: input.pdfFileName,
              sizeBytes: input.pdfSizeBytes,
              base64: input.pdfBase64,
            }
          : undefined;
      const photoInput = input.photoBase64s?.length ? input.photoBase64s : input.photoBase64;
      const parsed = await prepareTextbookChapters(
        input.subject,
        input.typedNotes,
        photoInput,
        input.pdfDescription,
        input.chapterHints ?? [],
        pdfSource,
        (pct, text) => {
          hasLiveProgress = true;
          updateJob(id, {
            progress: Math.max(4, Math.min(98, pct)),
            statusText: text,
          });
        },
        input.photoLabels,
      );
      // Zero chapters = nothing usable was extracted (e.g. non-text photo or
      // unreadable PDF). Surface the honest reason + which photos had no text.
      if (parsed.chapters.length === 0) {
        clearInterval(ticker);
        updateJob(id, {
          status: 'error',
          progress: 100,
          statusText: parsed.failureReason ?? 'No readable text found.',
          errorMessage: parsed.failureReason ?? 'No readable text found.',
          noTextPhotos: parsed.noTextPhotos,
          noTextPdf: parsed.noTextPdf,
        });
        return;
      }
      let mapId = input.targetMapId;
      if (!mapId) {
        mapId = (await createSubjectMap(input.subject)).id;
      }
      await appendChapters(mapId, parsed.chapters);
      clearInterval(ticker);
      updateJob(id, {
        status: 'done',
        progress: 100,
        statusText: `${parsed.chapters.length} chapters ready${parsed.usedAi ? '' : ' (offline mode)'}`,
        chapterCount: parsed.chapters.length,
        noTextPhotos: parsed.noTextPhotos,
        noTextPdf: parsed.noTextPdf,
      });
      // Auto-dismiss the finished tile after a short victory moment.
      setTimeout(() => {
        jobs.delete(id);
        emit();
      }, 2600);
    } catch (err) {
      clearInterval(ticker);
      updateJob(id, {
        status: 'error',
        statusText: 'Generation failed',
        errorMessage: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  })();

  return id;
}

/** Retry a failed job with the same inputs (kept in-memory). */
export function retryGenerationJob(id: string): void {
  const inputs = jobInputs.get(id);
  if (!inputs) return;
  jobs.delete(id);
  jobInputs.delete(id);
  emit();
  startGenerationJob(inputs);
}

export function dismissGenerationJob(id: string): void {
  jobs.delete(id);
  jobInputs.delete(id);
  emit();
}
