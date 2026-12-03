/**
 * fileExtract — safe, cross-platform (native + web) extraction of readable
 * text/metadata from picked PDFs and images. Never throws.
 *
 * Root cause of garbled scrolls (fixed): Flate-compressed streams and
 * CID-encoded text in PDFs are still *printable ASCII*, so a naive
 * "printable run" filter passes compressed garbage (e.g. `#Gx" e'RzU`)
 * straight through as content. Extraction now applies a readability gate —
 * English-word-shaped runs only — and reports an overall readability score
 * so scanned/no-text-layer PDFs are detected instead of feeding gibberish
 * into study material.
 *
 * Large PDFs are processed in ordered chunks across the WHOLE document.
 */

export interface ExtractedFile {
  /** Readable sanitized text in document order ('' when none recoverable). */
  text: string;
  /** Display info, e.g. "report.pdf · 1.2 MB · 12 pages". */
  description: string;
  /** 0..1 estimate of how much recovered text is genuinely readable English. */
  readability: number;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

const COMMON_WORDS = new Set(
  ('the of and to in is was are for that with as this on by it or from at be not have has had they you he she we their there these those which will would can could should about into over under after before between during through more most other some any each what when where who how than then them his her its all also may such because while if only very much many no nor so too just now new one two three number part chapter unit lesson page school student students learn learning book example examples answer write read text use used using find first next last time year day water plant plants animal animals matter energy force earth science math mathematics equation number fraction decimal grammar sentence word words story reading sound light heat'
    .split(' ')),
);

/**
 * Readability gate for one extracted run. A run passes only when it looks
 * like real English prose: ≥70% letters/spaces, no PDF-syntax operators,
 * low punctuation-symbol density, and either a common word or normal
 * English vowel/consonant structure. This is what filters compressed-stream
 * garbage like `#Gx" e'RzU yeKKZou x^t&` (printable but unreadable).
 */
function isReadableRun(run: string): boolean {
  const t = run.trim();
  if (t.length < 8) return false;
  // PDF structural operators and object syntax — always noise.
  if (/^(obj|endobj|xref|trailer|startxref|stream|endstream|FlateDecode|DCTDecode|ASCII85Decode|RunLengthDecode|Type1|TrueType|FontFile\d?|MediaBox|CropBox|Contents|Parent|Resources|ProcSet|Annots|Names|Outlines|Pages|Page|Catalog|Info|Root|Encrypt|ID\b|Filter|DecodeParms|Length\d*|Width|Height|Subtype|Encoding|BaseFont|ToUnicode|CharProcs|BBox|FormXObject|Image|Pattern|Shading|ExtGState|XObject|FontDescriptor|FontBBox|Ascender|Descender|CapitalHeight|StdHW|StdVW|MissingWidth|MaxWidth|MinWidth)\b/i.test(t)) {
    return false;
  }
  // Symbol density: garbage streams are full of quotes/brackets/math signs.
  const symbols = (t.match(/[^A-Za-z0-9 .,;:'"()?!-]/g) ?? []).length;
  if (symbols / t.length > 0.08) return false;
  // Letter ratio.
  const letters = (t.match(/[A-Za-z]/g) ?? []).length;
  if (letters / t.length < 0.62) return false;
  // Vowel presence per long word (CID garbage often lacks vowels).
  const words = t.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3);
  if (words.length === 0) return false;
  const vowelless = words.filter((w) => !/[aeiou]/.test(w)).length;
  if (vowelless / words.length > 0.25) return false;
  // Real-word anchor: at least one dictionary word OR several 3+ letter
  // words with normal alternation. Handles clean prose fragments.
  const dictHit = words.some((w) => COMMON_WORDS.has(w));
  const wellFormed = words.filter((w) => /^[a-z]+$/.test(w) && w.length >= 3 && /[aeiou]/.test(w)).length;
  return dictHit || wellFormed >= 3;
}

/** Overall readability of a recovered text block (0..1). */
function readabilityScore(text: string): number {
  if (!text) return 0;
  const lines = text.split('\n').filter((l) => l.trim().length >= 8);
  if (lines.length === 0) return 0;
  const readable = lines.filter((l) => isReadableRun(l)).length;
  return readable / lines.length;
}

/** Count "/Type /Page" occurrences for a page estimate. */
function estimatePdfPages(raw: string): string {
  const matches = raw.match(/\/Type\s*\/Page[^s]/g);
  return matches ? ` · ~${matches.length} pages` : '';
}

/** Flate-compressed stream bodies — capture and drop so their bytes never leak. */
function stripCompressedStreams(chunk: string): string {
  return chunk
    .replace(/stream\r?\n[\s\S]*?endstream/g, ' ')
    .replace(/<<[\s\S]{0,400}?>>/g, ' ') // inline dictionaries (font/encoding data)
    .replace(/\b\d+\s+\d+\s+(obj|R)\b/g, ' ');
}

/**
 * Read a picked PDF into sanitized, document-ordered readable text. Chunks
 * are scanned front-to-back; each run must pass the readability gate, so
 * compressed/encoded garbage is dropped rather than emitted. When the text
 * layer is broken (scanned pages), `readability` comes back low and `text`
 * is empty — the caller then states that clearly instead of inventing
 * content.
 */
export async function extractPdf(asset: { uri: string; name?: string; size?: number }): Promise<ExtractedFile> {
  const name = asset.name ?? 'textbook.pdf';
  try {
    const res = await fetch(asset.uri);
    const raw = await res.text();
    const sizePart = asset.size ? ` · ${formatBytes(asset.size)}` : '';
    const pagesPart = estimatePdfPages(raw);

    const CHUNK = 512 * 1024;
    const MAX_TEXT = 1_600_000;
    const parts: string[] = [];
    let total = 0;
    for (let start = 0; start < raw.length; start += CHUNK) {
      const chunk = stripCompressedStreams(
        raw.slice(start, start + CHUNK) + (start + CHUNK < raw.length ? raw.slice(start + CHUNK, start + CHUNK + 64) : ''),
      );
      // Re-pull readable runs AFTER stream stripping so compressed bodies
      // can't leak through as pseudo-text.
      const runs = (chunk.match(/[\x20-\x7E]{8,}/g) ?? []).filter(isReadableRun);
      for (const run of runs) {
        if (total >= MAX_TEXT) break;
        parts.push(run.trim());
        total += run.length + 1;
      }
      if (total >= MAX_TEXT) break;
    }
    const text = parts.join('\n');
    const readability = readabilityScore(text);
    // Keep every readable run — even when most of the PDF is scanned images,
    // the text-layer pages (or headings) we DID recover are valuable real
    // content for the AI. Only bail out when there is essentially nothing.
    if (readability < 0.35 || text.length < 200) {
      // Scanned / broken text layer — say so plainly, never guess.
      return {
        text: '',
        readability,
        description: `${name}${sizePart}${pagesPart} · scanned or no readable text layer — add typed notes or a photo of the pages instead`,
      };
    }
    return {
      text,
      readability,
      description: `${name}${sizePart}${pagesPart}${readability < 0.7 ? ' · partially readable (some pages are scanned images)' : ''}`,
    };
  } catch {
    return { text: '', readability: 0, description: `${name} (could not read contents — outline mode)` };
  }
}

/**
 * Pull structured chapter-heading hints from recovered text, in TRUE document
 * order, deduplicated by chapter NUMBER so TOC + body appearances of the same
 * "Chapter 1" merge into one hint (the duplicate-Chapter-1 root cause).
 */
export function detectChapterHints(text: string): string[] {
  if (!text) return [];
  const lines = text.split('\n');
  const byNumber = new Map<number, string>();
  const unordered: string[] = [];
  const seenTitles = new Set<string>();
  for (const line of lines) {
    const t = line.replace(/\s+/g, ' ').trim();
    if (t.length < 4 || t.length > 80) continue;
    const m = /^(chapter|ch\.?|unit|lesson|module|part)\s*[.-]?\s*(\d+)/i.exec(t);
    if (!m) continue;
    if (!isReadableRun(t)) continue; // a heading must itself be readable
    const num = parseInt(m[2], 10);
    const title = t.slice(0, 60);
    if (!Number.isNaN(num)) {
      // First readable title wins per chapter number (TOC usually first).
      if (!byNumber.has(num)) byNumber.set(num, title);
    } else if (!seenTitles.has(title.toLowerCase())) {
      seenTitles.add(title.toLowerCase());
      unordered.push(title);
    }
  }
  // Ascending chapter-number order (1, 2, ... 9), then un-numbered extras.
  const numbered = Array.from(byNumber.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, title]) => title);
  return [...numbered, ...unordered.filter((u) => !numbered.some((n) => n.toLowerCase() === u.toLowerCase()))];
}
