/**
 * fileExtract — safe, cross-platform (iOS, Android, Web) PDF inspector & text
 * extractor designed for full-length school textbooks (up to 500+ MB / 1,000 pages).
 * Never throws and never loads huge PDFs into JS memory.
 *
 * Strategy:
 * 1. Small PDFs (<= 8 MB) with Gemini configured: reads base64 inline for fast
 *    single-request scanning AND keeps `pdfUri` for Files API fallback.
 * 2. Large textbook PDFs (> 8 MB, e.g. 99 MB / 300 pages) with Gemini configured:
 *    skips reading bytes into JS RAM completely and returns `pdfUri` + exact
 *    `sizeBytes` immediately so `storyAi` can stream the file straight from disk
 *    to the Gemini Files API (supports up to 2 GB / 1,000 pages).
 * 3. Without Gemini (ILMU fallback): decompresses FlateDecode streams locally
 *    (for PDFs <= 20 MB) and extracts readable text runs.
 */

import { Platform } from 'react-native';
import { File } from 'expo-file-system';

export interface ExtractedFile {
  /** Readable sanitized text in document order ('' when none recoverable locally). */
  text: string;
  /** Display info, e.g. "textbook.pdf · 99.0 MB · ready for Gemini textbook scan". */
  description: string;
  /** 0..1 estimate of how much locally recovered text is genuinely readable. */
  readability: number;
  /** Original picked file URI (used to stream large PDFs directly to Gemini Files API). */
  pdfUri?: string;
  /** Original display file name. */
  fileName?: string;
  /** Base64-encoded PDF bytes (only populated for small PDFs <= 8 MB). */
  pdfBase64?: string;
  /** Exact file size in bytes when known. */
  sizeBytes?: number;
}

/** Inline base64 threshold: larger PDFs stream straight from disk via Gemini Files API. */
const INLINE_PDF_MAX_BYTES = 8 * 1024 * 1024;
/** Max PDF size to attempt local JS-memory text extraction when Gemini is not configured. */
const LOCAL_EXTRACT_MAX_BYTES = 20 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const len = bytes.length;
  const STEP = 12288;
  for (let offset = 0; offset < len; offset += STEP) {
    const end = Math.min(len, offset + STEP);
    let out = '';
    for (let i = offset; i < end; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < end ? bytes[i + 1] : 0;
      const b2 = i + 2 < end ? bytes[i + 2] : 0;
      const triple = (b0 << 16) | (b1 << 8) | b2;
      out += BASE64_CHARS[(triple >> 18) & 0x3f];
      out += BASE64_CHARS[(triple >> 12) & 0x3f];
      out += i + 1 < end ? BASE64_CHARS[(triple >> 6) & 0x3f] : '=';
      out += i + 2 < end ? BASE64_CHARS[triple & 0x3f] : '=';
    }
    chunks.push(out);
  }
  return chunks.join('');
}

function bytesToLatin1(bytes: Uint8Array, maxBytes = 4 * 1024 * 1024): string {
  const limit = Math.min(bytes.length, maxBytes);
  const chunks: string[] = [];
  const STEP = 16384;
  for (let i = 0; i < limit; i += STEP) {
    const slice = bytes.subarray(i, Math.min(limit, i + STEP));
    let s = '';
    for (let j = 0; j < slice.length; j++) {
      s += String.fromCharCode(slice[j]);
    }
    chunks.push(s);
  }
  return chunks.join('');
}

/** Query exact file byte size without reading file contents into RAM. */
async function probeFileSize(uri: string, knownSize?: number): Promise<number> {
  if (typeof knownSize === 'number' && knownSize > 0) return knownSize;
  if (Platform.OS !== 'web') {
    try {
      const file = new File(uri);
      const rawSize = Number(file.size);
      if (Number.isFinite(rawSize) && rawSize > 0) return rawSize;
    } catch {
      // ignore
    }
  } else {
    try {
      const res = await fetch(uri);
      const blob = await res.blob();
      if (blob.size > 0) return blob.size;
    } catch {
      // ignore
    }
  }
  return 0;
}

async function readSmallAssetBytesAndBase64(
  uri: string,
  includeBase64: boolean,
): Promise<{ bytes: Uint8Array | null; base64?: string }> {
  if (Platform.OS !== 'web') {
    try {
      const file = new File(uri);
      const bytes = await file.bytes();
      let base64: string | undefined;
      if (includeBase64 && bytes.length > 0 && bytes.length <= INLINE_PDF_MAX_BYTES) {
        try {
          base64 = await file.base64();
        } catch {
          base64 = bytesToBase64(bytes);
        }
      }
      return { bytes, base64 };
    } catch {
      // Fall through to fetch() below.
    }
  }

  try {
    const res = await fetch(uri);
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const base64 =
      includeBase64 && bytes.length > 0 && bytes.length <= INLINE_PDF_MAX_BYTES
        ? bytesToBase64(bytes)
        : undefined;
    return { bytes, base64 };
  } catch {
    return { bytes: null };
  }
}

const COMMON_WORDS = new Set(
  (
    'the of and to in is was are for that with as this on by it or from at be not have has had they you he she we their there these those which will would can could should about into over under after before between during through more most other some any each what when where who how than then them his her its all also may such because while if only very much many no nor so too just now new one two three number part chapter unit lesson page school student students learn learning book example examples answer write read text use used using find first next last time year day water plant plants animal animals matter energy force earth science math mathematics equation number fraction decimal grammar sentence word words story reading sound light heat'
  ).split(' '),
);

const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;

function isReadableRun(run: string): boolean {
  const t = run.trim();
  if (t.length < 6) return false;
  if (CJK_RE.test(t)) {
    const cjkChars = (t.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) ?? []).length;
    return cjkChars >= 2;
  }
  if (t.length < 8) return false;
  if (
    /^(obj|endobj|xref|trailer|startxref|stream|endstream|FlateDecode|DCTDecode|ASCII85Decode|RunLengthDecode|Type1|TrueType|FontFile\d?|MediaBox|CropBox|Contents|Parent|Resources|ProcSet|Annots|Names|Outlines|Pages|Page|Catalog|Info|Root|Encrypt|ID\b|Filter|DecodeParms|Length\d*|Width|Height|Subtype|Encoding|BaseFont|ToUnicode|CharProcs|BBox|FormXObject|Image|Pattern|Shading|ExtGState|XObject|FontDescriptor|FontBBox|Ascender|Descender|CapitalHeight|StdHW|StdVW|MissingWidth|MaxWidth|MinWidth)\b/i.test(
      t,
    )
  ) {
    return false;
  }
  const symbols = (t.match(/[^A-Za-z0-9 .,;:'"()?!-]/g) ?? []).length;
  if (symbols / t.length > 0.1) return false;
  const letters = (t.match(/[A-Za-z]/g) ?? []).length;
  if (letters / t.length < 0.58) return false;
  const words = t
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0) return false;
  const vowelless = words.filter((w) => !/[aeiouy]/.test(w)).length;
  if (vowelless / words.length > 0.28) return false;
  const dictHit = words.some((w) => COMMON_WORDS.has(w));
  const wellFormed = words.filter(
    (w) => /^[a-z]+$/.test(w) && w.length >= 3 && /[aeiouy]/.test(w),
  ).length;
  return dictHit || wellFormed >= 3;
}

function readabilityScore(text: string): number {
  if (!text) return 0;
  const lines = text.split('\n').filter((l) => l.trim().length >= 6);
  if (lines.length === 0) return 0;
  const readable = lines.filter((l) => isReadableRun(l)).length;
  return readable / lines.length;
}

function estimatePdfPages(raw: string): string {
  const matches = raw.match(/\/Type\s*\/Page[^s]/g);
  return matches ? ` · ~${matches.length} pages` : '';
}

function unescapePdfLiteral(s: string): string {
  return s
    .replace(/\\(\r\n|\r|\n)/g, '')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, ' ')
    .replace(/\\([()\\])/g, '$1')
    .replace(/\\([0-7]{1,3})/g, (_m, oct: string) => String.fromCharCode(parseInt(oct, 8)));
}

function extractPdfTextOperators(content: string): string[] {
  const out: string[] = [];
  const tjMatches = content.match(/\((?:\\.|[^\\()])+\)\s*Tj|\[(?:[^[\]]|\([^)]*\))*\]\s*TJ/g);
  if (!tjMatches) return out;

  let lineBuf = '';
  const flush = () => {
    const cleaned = lineBuf.replace(/\s+/g, ' ').trim();
    lineBuf = '';
    if (cleaned && isReadableRun(cleaned)) {
      out.push(cleaned);
    }
  };

  for (const op of tjMatches) {
    const literals = op.match(/\((?:\\.|[^\\()])+\)/g);
    if (!literals) continue;
    const pieces = literals.map((lit) => unescapePdfLiteral(lit.slice(1, -1))).join('');
    if (!pieces.trim()) continue;
    lineBuf = lineBuf ? `${lineBuf} ${pieces}` : pieces;
    if (lineBuf.length >= 120 || /[.!?]\s*$/.test(lineBuf)) {
      flush();
    }
  }
  flush();
  return out;
}

async function tryInflateFlateStream(streamBytes: Uint8Array): Promise<string | null> {
  const DecompCtor = (
    globalThis as unknown as {
      DecompressionStream?: new (format: string) => {
        readable: ReadableStream<Uint8Array>;
        writable: WritableStream<Uint8Array>;
      };
    }
  ).DecompressionStream;
  if (!DecompCtor) return null;

  for (const format of ['deflate', 'deflate-raw']) {
    try {
      const ds = new DecompCtor(format);
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(streamBytes.byteLength);
      copy.set(streamBytes);
      void writer.write(copy);
      void writer.close();
      const reader = ds.readable.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      const MAX_STREAM_OUT = 256 * 1024;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.length;
          if (total >= MAX_STREAM_OUT) break;
        }
      }
      const merged = new Uint8Array(total);
      let pos = 0;
      for (const c of chunks) {
        const take = Math.min(c.length, total - pos);
        merged.set(c.subarray(0, take), pos);
        pos += take;
      }
      return bytesToLatin1(merged, MAX_STREAM_OUT);
    } catch {
      // Try next format.
    }
  }
  return null;
}

async function extractCompressedPdfText(bytes: Uint8Array, rawLatin1: string): Promise<string[]> {
  const collected: string[] = [];
  const streamRe = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  let inspected = 0;
  const MAX_STREAMS = 180;

  while ((match = streamRe.exec(rawLatin1)) !== null && inspected < MAX_STREAMS) {
    const bodyStart = match.index + match[0].length;
    const endIdx = rawLatin1.indexOf('endstream', bodyStart);
    if (endIdx === -1) break;
    inspected++;

    const bodyLen = endIdx - bodyStart;
    if (bodyLen < 16 || bodyLen > 180 * 1024 || endIdx > bytes.length) continue;

    const dictWindow = rawLatin1.slice(Math.max(0, match.index - 240), match.index);
    if (/\/(DCTDecode|JPXDecode|JBIG2Decode|CCITTFaxDecode)\b/.test(dictWindow)) continue;

    if (/\/FlateDecode\b/.test(dictWindow)) {
      const inflated = await tryInflateFlateStream(bytes.subarray(bodyStart, endIdx));
      if (inflated) {
        const lines = extractPdfTextOperators(inflated);
        if (lines.length > 0) collected.push(...lines);
      }
    } else {
      const plain = rawLatin1.slice(bodyStart, endIdx);
      const lines = extractPdfTextOperators(plain);
      if (lines.length > 0) collected.push(...lines);
    }
  }
  return collected;
}

function stripCompressedStreams(chunk: string): string {
  return chunk
    .replace(/stream\r?\n[\s\S]*?endstream/g, ' ')
    .replace(/<<[\s\S]{0,400}?>>/g, ' ')
    .replace(/\b\d+\s+\d+\s+(obj|R)\b/g, ' ');
}

/**
 * Inspect a picked PDF safely without crashing mobile memory on 100+ MB textbooks:
 * - For large PDFs (> 8 MB) with Gemini configured: returns `pdfUri` + `sizeBytes`
 *   immediately so `storyAi` streams the file directly to Gemini Files API.
 * - For small PDFs (<= 8 MB): also reads `pdfBase64` + local text hints.
 */
export async function extractPdf(asset: {
  uri: string;
  name?: string;
  size?: number;
}): Promise<ExtractedFile> {
  const name = asset.name ?? 'textbook.pdf';
  const hasGemini = Boolean((process.env.EXPO_PUBLIC_GEMINI_API_KEY || '').trim());

  try {
    const sizeBytes = await probeFileSize(asset.uri, asset.size);
    const sizePart = sizeBytes ? ` · ${formatBytes(sizeBytes)}` : '';

    // Large textbook PDF (> 8 MB, e.g. 99 MB / 300 pages): NEVER load the whole
    // file into JS RAM. Stream it directly from disk via the Gemini Files API!
    if (sizeBytes > INLINE_PDF_MAX_BYTES) {
      if (hasGemini) {
        return {
          text: '',
          readability: 1,
          pdfUri: asset.uri,
          fileName: name,
          sizeBytes,
          description: `${name}${sizePart} · ready for Gemini large-textbook cloud scan`,
        };
      }
      if (sizeBytes > LOCAL_EXTRACT_MAX_BYTES) {
        return {
          text: '',
          readability: 0,
          pdfUri: asset.uri,
          fileName: name,
          sizeBytes,
          description: `${name}${sizePart} · large textbook PDF — add EXPO_PUBLIC_GEMINI_API_KEY in .env to scan full textbooks`,
        };
      }
    }

    // Small/medium PDF: safe to inspect in memory for inline base64 + local text.
    const { bytes, base64 } = await readSmallAssetBytesAndBase64(
      asset.uri,
      sizeBytes === 0 || sizeBytes <= INLINE_PDF_MAX_BYTES,
    );
    const effectiveSize = bytes?.length || sizeBytes;
    const effectiveSizePart = effectiveSize ? ` · ${formatBytes(effectiveSize)}` : '';

    if (!bytes || bytes.length === 0) {
      // Even if JS byte reading failed, keep `pdfUri` so native Files API upload can still stream it!
      return {
        text: '',
        readability: hasGemini ? 1 : 0,
        pdfUri: asset.uri,
        fileName: name,
        sizeBytes: effectiveSize,
        description: hasGemini
          ? `${name}${effectiveSizePart} · ready for Gemini cloud PDF scan`
          : `${name}${effectiveSizePart} · could not read file bytes locally`,
      };
    }

    const raw = bytesToLatin1(bytes);
    const pagesPart = estimatePdfPages(raw);

    const parts: string[] = await extractCompressedPdfText(bytes, raw);
    let total = parts.reduce((acc, s) => acc + s.length + 1, 0);

    const CHUNK = 512 * 1024;
    const MAX_TEXT = 1_600_000;
    if (total < 400) {
      for (let start = 0; start < raw.length; start += CHUNK) {
        const chunk = stripCompressedStreams(
          raw.slice(start, start + CHUNK) +
            (start + CHUNK < raw.length ? raw.slice(start + CHUNK, start + CHUNK + 64) : ''),
        );
        const runs = (chunk.match(/[\x20-\x7E]{8,}/g) ?? []).filter(isReadableRun);
        for (const run of runs) {
          if (total >= MAX_TEXT) break;
          parts.push(run.trim());
          total += run.length + 1;
        }
        if (total >= MAX_TEXT) break;
      }
    }

    const text = parts.join('\n');
    const readability = readabilityScore(text);
    const hasLocalText = readability >= 0.35 && text.length >= 200;

    if (hasGemini) {
      return {
        text: hasLocalText ? text : '',
        readability: hasLocalText ? readability : 1,
        pdfUri: asset.uri,
        fileName: name,
        pdfBase64: base64,
        sizeBytes: effectiveSize,
        description: `${name}${effectiveSizePart}${pagesPart} · ready for Gemini AI PDF scan`,
      };
    }

    if (!hasLocalText) {
      return {
        text: '',
        readability,
        pdfUri: asset.uri,
        fileName: name,
        pdfBase64: base64,
        sizeBytes: effectiveSize,
        description: `${name}${effectiveSizePart}${pagesPart} · scanned/compressed PDF — add EXPO_PUBLIC_GEMINI_API_KEY in .env for full AI scanning`,
      };
    }

    return {
      text,
      readability,
      pdfUri: asset.uri,
      fileName: name,
      pdfBase64: base64,
      sizeBytes: effectiveSize,
      description: `${name}${effectiveSizePart}${pagesPart}${readability < 0.7 ? ' · partially readable' : ''}`,
    };
  } catch {
    return {
      text: '',
      readability: hasGemini ? 1 : 0,
      pdfUri: asset.uri,
      fileName: name,
      sizeBytes: asset.size,
      description: hasGemini
        ? `${name} · ready for Gemini cloud PDF scan`
        : `${name} (could not read contents)`,
    };
  }
}

/**
 * Pull structured chapter-heading hints from recovered text, in TRUE document
 * order, deduplicated by chapter NUMBER.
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
    const m = /^(chapter|ch\.?|unit|lesson|module|part|bab)\s*[.-]?\s*(\d+)/i.exec(t);
    if (!m) continue;
    if (!isReadableRun(t)) continue;
    const num = parseInt(m[2], 10);
    const title = t.slice(0, 60);
    if (!Number.isNaN(num)) {
      if (!byNumber.has(num)) byNumber.set(num, title);
    } else if (!seenTitles.has(title.toLowerCase())) {
      seenTitles.add(title.toLowerCase());
      unordered.push(title);
    }
  }
  const numbered = Array.from(byNumber.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, title]) => title);
  return [
    ...numbered,
    ...unordered.filter((u) => !numbered.some((n) => n.toLowerCase() === u.toLowerCase())),
  ];
}
