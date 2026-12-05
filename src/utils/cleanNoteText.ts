/**
 * cleanNoteText — converts raw LaTeX / TeX commands (such as `\text{...}`,
 * `\frac{a}{b}`, `\times`, `\rightarrow`, `$...$`, etc.) into clean,
 * kid-readable plain text with Unicode math symbols so raw markup never
 * appears inside parchment study scrolls or boss quizzes.
 */

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  'n': 'ⁿ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
};

const SYMBOL_REPLACEMENTS: [RegExp, string][] = [
  [/\\(?:times|ast)\b/g, '×'],
  [/\\(?:cdot|bullet)\b/g, '·'],
  [/\\div\b/g, '÷'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\(?:leq|le)\b/g, '≤'],
  [/\\(?:geq|ge)\b/g, '≥'],
  [/\\(?:neq|ne)\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\equiv\b/g, '≡'],
  [/\\propto\b/g, '∝'],
  [/\\(?:Rightarrow|implies)\b/g, '⇒'],
  [/\\(?:Leftarrow)\b/g, '⇐'],
  [/\\(?:Leftrightarrow|iff)\b/g, '⇔'],
  [/\\(?:rightarrow|to|longrightarrow)\b/g, '→'],
  [/\\(?:leftarrow|longleftarrow)\b/g, '←'],
  [/\\(?:leftrightarrow|longleftrightarrow)\b/g, '↔'],
  [/\\infty\b/g, '∞'],
  [/\\(?:degree|circ)\b/g, '°'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\theta\b/g, 'θ'],
  [/\\lambda\b/g, 'λ'],
  [/\\mu\b/g, 'μ'],
  [/\\pi\b/g, 'π'],
  [/\\sigma\b/g, 'σ'],
  [/\\Sigma\b/g, 'Σ'],
  [/\\omega\b/g, 'ω'],
  [/\\Omega\b/g, 'Ω'],
  [/\\phi\b/g, 'φ'],
  [/\\rho\b/g, 'ρ'],
  [/\\sum\b/g, '∑'],
  [/\\prod\b/g, '∏'],
  [/\\int\b/g, '∫'],
  [/\\angle\b/g, '∠'],
  [/\\perp\b/g, '⊥'],
  [/\\parallel\b/g, '∥'],
  [/\\therefore\b/g, '∴'],
  [/\\because\b/g, '∵'],
  [/\\ldots|\\cdots|\\dots\b/g, '...'],
  [/\\(?:quad|qquad)\b/g, ' '],
  [/\\(?:left|right|big|Big|bigg|Bigg|displaystyle|textstyle|limits)\b/g, ''],
  [/\\[,;:! ]/g, ' '],
  [/\\%/g, '%'],
  [/\\&/g, '&'],
  [/\\_/g, '_'],
  [/\\#/g, '#'],
  [/\\\$/g, '$'],
  [/\\\{/g, '{'],
  [/\\\}/g, '}'],
];

function toMappedChars(str: string, map: Record<string, string>): string | null {
  let out = '';
  for (const ch of str) {
    if (!map[ch]) return null;
    out += map[ch];
  }
  return out;
}

/**
 * Strip LaTeX wrappers (`\text{...}`, `\mathrm{...}`, `\frac{a}{b}`, `$...$`, etc.)
 * and convert math commands to clean readable Unicode text.
 */
export function cleanNoteText(raw: string): string {
  if (!raw) return '';
  let text = raw;

  // 1) Strip display/inline math delimiters: \(...\), \[...\], $$...$$, and math $...$
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, '$1');
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, '$1');
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
  // Strip single-$ inline math when inner expression contains LaTeX/math syntax (preserves "$5" prices).
  text = text.replace(/\$([^$\n]+?)\$/g, (match, inner: string) => {
    if (/[\\^_{}=<>×÷±]|^[A-Za-z0-9\s+\-*/().,]+$/.test(inner.trim()) && !/^\d[\d,.]*$/.test(inner.trim())) {
      return inner;
    }
    return match;
  });

  // 2) Unwrap \text{...}, /text{...}, \mathrm{...}, \textbf{...}, \boxed{...}, etc. (handle nesting)
  const wrapperRe =
    /[/\\](?:text(?:rm|bf|it|tt|sf|normal)?|math(?:rm|bf|it|sf|tt|cal|bb|frak)|operatorname|mbox|hbox|boxed|underline|overline|hat|bar|vec|tilde|dot)\s*\{([^{}]*)\}/g;
  for (let pass = 0; pass < 5; pass++) {
    const next = text.replace(wrapperRe, '$1');
    if (next === text) break;
    text = next;
  }

  // 3) Convert ^{\circ} / ^\circ and superscripts ^{...} / subscripts _{...} BEFORE
  //    \frac and \sqrt so nested powers like \sqrt{c^{2}} unwrap cleanly.
  text = text.replace(/\^\s*\{\s*\\circ\s*\}|\^\s*\\circ\b/g, '°');
  text = text.replace(/\^\{([^{}]+)\}/g, (_m, inner: string) => {
    const clean = inner.trim();
    const mapped = toMappedChars(clean, SUPERSCRIPT_MAP);
    if (mapped) return mapped;
    return clean.length === 1 ? `^${clean}` : `^(${clean})`;
  });
  text = text.replace(/_\{([^{}]+)\}/g, (_m, inner: string) => {
    const clean = inner.trim();
    const mapped = toMappedChars(clean, SUBSCRIPT_MAP);
    if (mapped) return mapped;
    return `_${clean}`;
  });

  // 4) Convert \frac{a}{b}, \dfrac{a}{b}, \tfrac{a}{b} -> a/b or (a) / (b)
  const fracRe = /\\(?:d|t)?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g;
  for (let pass = 0; pass < 4; pass++) {
    const next = text.replace(fracRe, (_m, num: string, den: string) => {
      const n = num.trim();
      const d = den.trim();
      const simpleN = /^[A-Za-z0-9.⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]+$/.test(n);
      const simpleD = /^[A-Za-z0-9.⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]+$/.test(d);
      if (simpleN && simpleD) return `${n}/${d}`;
      return `${simpleN ? n : `(${n})`} / ${simpleD ? d : `(${d})`}`;
    });
    if (next === text) break;
    text = next;
  }

  // 5) Convert \sqrt[n]{x} and \sqrt{x}
  text = text.replace(/\\sqrt\s*\[([^\]]+)\]\s*\{([^{}]*)\}/g, '$1√($2)');
  text = text.replace(/\\sqrt\s*\{([^{}]*)\}/g, (_m, inner: string) => {
    const s = inner.trim();
    return /^[A-Za-z0-9.⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]+$/.test(s) ? `√${s}` : `√(${s})`;
  });

  // 6) Replace common LaTeX symbols & Greek letters
  for (const [pattern, replacement] of SYMBOL_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  // 8) Strip any remaining stray LaTeX commands like \text, /text, \mathrm, \newline, \\
  text = text.replace(/\\\\/g, ' ');
  text = text.replace(/(^|[\s(=+\-*/])[/\\]text(?:rm|bf|it|tt|sf)?\b/g, '$1');
  text = text.replace(/\\[a-zA-Z]+/g, '');

  // 9) Remove stray unescaped braces that came from LaTeX grouping (e.g. {FPGA} -> FPGA)
  // while keeping normal text intact.
  text = text.replace(/\{([^{}]*)\}/g, '$1');

  // 10) Tidy horizontal whitespace without breaking intentional line breaks.
  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
    .trim();

  return text;
}
