/**
 * fileExtract — safe, cross-platform (native + web) extraction of readable
 * text/metadata from picked PDFs and images. Never throws: on any failure it
 * returns partial metadata so the AI parser can still produce a structured
 * outline. PDFs cannot be reliably parsed as raw text on device, so we
 * extract what is readable (metadata + any plain-text streams) and let
 * storyAi fall back to a NotebookLM-style chapter outline when little or no
 * text is recovered.
 */

export interface ExtractedFile {
  /** Best-effort readable text (may be ''). */
  text: string;
  /** Display info, e.g. "report.pdf · 1.2 MB · 12 pages". */
  description: string;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** Strip binary noise and pull human-readable runs out of PDF byte soup. */
function readableRunsFromPdf(raw: string): string {
  // Keep printable ASCII runs of 4+ chars (words inside text operators,
  // metadata values, bookmark titles) and drop the rest of the binary.
  const runs = raw.match(/[\x20-\x7E]{4,}/g) ?? [];
  return runs
    .filter((r) => !/^[A-Za-z]{0,3}\d{3,}$/.test(r)) // drop object refs like "obj 12 0"
    .slice(0, 4000)
    .join('\n');
}

/** Count "/Type /Page" occurrences for a page estimate. */
function estimatePdfPages(raw: string): number {
  const matches = raw.match(/\/Type\s*\/Page[^s]/g);
  return matches ? matches.length : 0;
}

/**
 * Read a picked PDF asset into text. Uses fetch() on the file:// / content://
 * URI (works on native via expo-file-system's fetch polyfill and on web via
 * blob URL) and decodes as latin1 so binary structure survives.
 */
export async function extractPdf(asset: { uri: string; name?: string; size?: number }): Promise<ExtractedFile> {
  const name = asset.name ?? 'textbook.pdf';
  try {
    const res = await fetch(asset.uri);
    const raw = await res.text();
    const pages = estimatePdfPages(raw);
    const sizePart = asset.size ? ` · ${formatBytes(asset.size)}` : '';
    const description = `${name}${sizePart}${pages ? ` · ~${pages} pages` : ''}`;
    const text = readableRunsFromPdf(raw);
    return { text, description };
  } catch {
    return { text: '', description: `${name} (could not read contents — outline mode)` };
  }
}

/**
 * Pull structured hints (chapter headings, numbered lessons) from whatever
 * text was recovered. Returns [] when nothing usable — the AI/fallback parser
 * then invents a clean outline sized by document heuristics.
 */
export function detectChapterHints(text: string): string[] {
  if (!text) return [];
  const lines = text.split('\n');
  const hints = new Set<string>();
  for (const line of lines) {
    const t = line.trim();
    if (t.length < 4 || t.length > 80) continue;
    // "Chapter 3", "Ch. 3", "Unit 2", "第3课", "Lesson 5"
    if (/^(chapter|ch\.?|unit|lesson|module|part)\s*[0-9一二三四五六七八九十]+/i.test(t)) {
      hints.add(t.replace(/\s+/g, ' ').slice(0, 60));
    }
  }
  return Array.from(hints).slice(0, 12);
}
