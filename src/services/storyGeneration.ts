/**
 * storyGeneration — background generation jobs for Story map uploads.
 * Jobs run asynchronously (never blocking the UI); ChooseMapScreen renders
 * each job as a "downloading app" style tile with a sweeping clock progress
 * overlay and unlocks the tile when the job finishes. Errors surface as a
 * retry badge on the tile instead of crashing.
 */

import { GenerationJob } from '../types/story';
import { prepareTextbookChapters } from './storyAi';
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
  jobs.set(id, {
    id,
    subject: input.subject,
    targetMapId: input.targetMapId,
    status: 'processing',
    progress: 4,
    statusText: input.pdfDescription ? `Reading ${input.pdfDescription}` : 'Reading textbook…',
  });
  emit();

  // Smooth progress toward 90% while generation runs. Chapter-by-chapter
  // parsing of large PDFs is intentionally slow (accuracy over speed), so the
  // ticker advances slowly and NEVER times out the job — only real success
  // or failure ends it.
  const hintCount = Math.max(1, input.chapterHints?.length ?? 0);
  const ticker = setInterval(() => {
    const job = jobs.get(id);
    if (!job || job.status !== 'processing') {
      clearInterval(ticker);
      return;
    }
    if (job.progress < 90) {
      updateJob(id, {
        progress: Math.min(90, job.progress + Math.max(0.5, Math.round(((90 - job.progress) / (hintCount * 4)) * 10) / 10)),
        statusText: job.progress < 20
          ? 'Scanning full document…'
          : job.progress < 45
            ? `Extracting chapters (0/${hintCount} detected)…`
            : job.progress < 70
              ? 'Writing kid explanations & visuals…'
              : 'Building boss quizzes…',
      });
    }
  }, 700);

  // Run the actual generation asynchronously — errors are contained.
  void (async () => {
    try {
      const parsed = await prepareTextbookChapters(
        input.subject,
        input.typedNotes,
        input.photoBase64,
        input.pdfDescription,
        input.chapterHints ?? [],
      );
      // Zero chapters = nothing usable was extracted (e.g. scanned PDF with
      // no text layer). Surface the honest reason instead of a fake success.
      if (parsed.chapters.length === 0) {
        clearInterval(ticker);
        updateJob(id, {
          status: 'error',
          progress: 100,
          statusText: parsed.failureReason ?? 'No readable content found.',
          errorMessage: parsed.failureReason ?? 'No readable content found.',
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
