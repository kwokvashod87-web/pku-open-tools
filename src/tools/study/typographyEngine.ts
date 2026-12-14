export interface TypographyOptions {
  spaceBetweenCjkAndLatin: boolean;
  spaceBetweenCjkAndNumber: boolean;
  fixChinesePunctuation: boolean;
  normalizeWhitespace: boolean;
}

export const DEFAULT_TYPOGRAPHY_OPTIONS: TypographyOptions = {
  spaceBetweenCjkAndLatin: true,
  spaceBetweenCjkAndNumber: true,
  fixChinesePunctuation: true,
  normalizeWhitespace: true,
};

export interface TypographyFixCounts {
  cjkLatinSpaces: number;
  cjkNumberSpaces: number;
  punctuationFixes: number;
  whitespaceFixes: number;
  total: number;
}

export interface TextStats {
  cjkChars: number;
  englishWords: number;
  numberBlocks: number;
  academicWordCount: number;
  netCharsNoPunct: number;
  totalCharsWithPunct: number;
  totalCharsNoSpaces: number;
  paragraphs: number;
  estimatedReadMinutes: number;
}

export interface DiffSegment {
  type: 'same' | 'added' | 'removed';
  text: string;
}

export interface TypographyResult {
  cleaned: string;
  counts: TypographyFixCounts;
  stats: TextStats;
  segments: DiffSegment[];
}

interface ShieldToken {
  placeholder: string;
  original: string;
  kind: 'latin-like' | 'number-like' | 'neutral';
}

const CJK_CHAR = '[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]';
const CJK_CHAR_RE = new RegExp(CJK_CHAR);
const CJK_OPEN_OR_CLOSE = '[，。；：！？、（）《》【】“”‘’「」『』]';

function makePlaceholder(index: number): string {
  return `\uE000${index}\uE001`;
}

const SHIELD_PLACEHOLDER_RE = /\uE000(\d+)\uE001/g;

function shieldProtectedSpans(input: string): {
  masked: string;
  tokens: ShieldToken[];
} {
  const tokens: ShieldToken[] = [];
  const pushToken = (
    original: string,
    kind: ShieldToken['kind'],
  ): string => {
    const idx = tokens.length;
    const placeholder = makePlaceholder(idx);
    tokens.push({ placeholder, original, kind });
    return placeholder;
  };

  let text = input;

  // 1. Inline code spans (`...`)
  text = text.replace(/`[^`\r\n]+`/g, (m) => pushToken(m, 'latin-like'));

  // 2. URLs (strip trailing CJK or unbalanced closing punctuation)
  text = text.replace(
    /https?:\/\/[^\s\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF<>「」『』《》【】]+/g,
    (raw) => {
      let url = raw;
      let trailing = '';
      while (url.length > 0 && /[.,;:!?)]$/.test(url)) {
        const last = url[url.length - 1];
        if (last === ')' && (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)) {
          break;
        }
        trailing = last + trailing;
        url = url.slice(0, -1);
      }
      return pushToken(url, 'latin-like') + trailing;
    },
  );

  // 3. Emails
  text = text.replace(
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    (m) => pushToken(m, 'latin-like'),
  );

  // 4. DOIs (including optional "DOI:" prefix so the colon is preserved)
  text = text.replace(
    /(?:\bDOI\s*:\s*)?\b10\.\d{4,9}\/[^\s\u4E00-\u9FFF，。；：！？（）【】《》]+/gi,
    (raw) => {
      let doi = raw;
      let trailing = '';
      while (doi.length > 0 && /[.,;)]$/.test(doi)) {
        trailing = doi[doi.length - 1] + trailing;
        doi = doi.slice(0, -1);
      }
      return pushToken(doi, 'latin-like') + trailing;
    },
  );

  // 5. Timestamps (e.g. 08:30, 14:05:00)
  text = text.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, (m) =>
    pushToken(m, 'number-like'),
  );

  // 6. ISO/slash dates (e.g. 2026-12-14, 2026/09/07)
  text = text.replace(/\b\d{4}[-/]\d{1,2}(?:[-/]\d{1,2})?\b/g, (m) =>
    pushToken(m, 'number-like'),
  );

  // 7. Comma-formatted numbers and decimals (e.g. 1,234.56, 3.14, 98.5%)
  text = text.replace(
    /\b\d{1,3}(?:,\d{3})+(?:\.\d+)?%?(?!\d)|\b\d+\.\d+%?(?!\d)/g,
    (m) => pushToken(m, 'number-like'),
  );

  // 8. Ratios like 16:9 or 1:100
  text = text.replace(/\b\d+:\d+\b/g, (m) => pushToken(m, 'number-like'));

  return { masked: text, tokens };
}

function unshieldTokens(masked: string, tokens: ShieldToken[]): string {
  return masked.replace(SHIELD_PLACEHOLDER_RE, (_, idxStr: string) => {
    const idx = Number.parseInt(idxStr, 10);
    return tokens[idx]?.original ?? '';
  });
}

function isListOrHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  return /^(?:[#>*\-•·]|(?:\d+|[一二三四五六七八九十]+)[.、)）]|（\d+）|\(\d+\)|第[一二三四五六七八九十\d]+[章节条款部分])/.test(
    trimmed,
  );
}

function normalizeWhitespacePass(text: string): {
  output: string;
  count: number;
} {
  let count = 0;
  let current = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Trim trailing spaces on each line
  const trimmedLines = current.split('\n').map((line) => {
    const next = line.replace(/[ \t]+$/g, '');
    if (next !== line) count += 1;
    return next;
  });

  // Merge PDF copy-paste soft line breaks inside Chinese prose paragraphs
  const mergedLines: string[] = [];
  for (let i = 0; i < trimmedLines.length; i += 1) {
    const line = trimmedLines[i];
    if (mergedLines.length === 0) {
      mergedLines.push(line);
      continue;
    }

    const prev = mergedLines[mergedLines.length - 1];
    const prevTrim = prev.trim();
    const currTrim = line.trim();

    if (
      prevTrim.length > 0 &&
      currTrim.length > 0 &&
      !isListOrHeadingLine(prevTrim) &&
      !isListOrHeadingLine(currTrim)
    ) {
      const prevEndsHard = /[。！？!?：:；;……]$/.test(prevTrim);
      const prevEndsCjkOrSoft =
        new RegExp(`(?:${CJK_CHAR}|[，、；：（《“]|${CJK_CHAR}[,])$`).test(prevTrim);
      const currStartsCjk = new RegExp(`^${CJK_CHAR}`).test(currTrim);

      if (!prevEndsHard && prevEndsCjkOrSoft && currStartsCjk) {
        mergedLines[mergedLines.length - 1] = `${prevTrim}${currTrim}`;
        count += 1;
        continue;
      }
    }

    mergedLines.push(line);
  }

  current = mergedLines.join('\n');

  // Collapse 2+ horizontal spaces between two CJK characters completely (common PDF copy artifact)
  const cjkGapRe = new RegExp(`(${CJK_CHAR})[ \\t]{2,}(?=${CJK_CHAR})`, 'g');
  current = current.replace(cjkGapRe, (_m, lead: string) => {
    count += 1;
    return lead;
  });

  // Collapse remaining 2+ horizontal spaces inside lines into a single space
  current = current.replace(/([^\n])[ \t]{2,}/g, (_m, lead: string) => {
    count += 1;
    return `${lead} `;
  });

  // Collapse 3+ newlines into double newline
  current = current.replace(/\n{3,}/g, () => {
    count += 1;
    return '\n\n';
  });

  return { output: current, count };
}

function fixChinesePunctuationPass(text: string): {
  output: string;
  count: number;
} {
  let count = 0;
  let out = text;

  // 1. Paired half-width parentheses in Chinese context:
  // Convert (...) -> （...） when content contains CJK OR immediately touches CJK on either side.
  out = out.replace(
    /([^\s]?)\(([^()\n]{1,120})\)([^\s]?)/g,
    (match, left: string, inner: string, right: string) => {
      const hasCjkInside = CJK_CHAR_RE.test(inner);
      const touchesCjkLeft = CJK_CHAR_RE.test(left);
      const touchesCjkRight = CJK_CHAR_RE.test(right);
      if (hasCjkInside || touchesCjkLeft || touchesCjkRight) {
        count += 2;
        return `${left}（${inner.trim()}）${right}`;
      }
      return match;
    },
  );

  // 2. Single punctuation marks adjacent to CJK characters: , ; : ? !
  const punctMap: Record<string, string> = {
    ',': '，',
    ';': '；',
    ':': '：',
    '?': '？',
    '!': '！',
  };

  // Preceded by CJK or Chinese closing punctuation
  const afterCjkRe = new RegExp(
    `(${CJK_CHAR}|${CJK_OPEN_OR_CLOSE})[ \\t]*([,;:?!])[ \\t]*(?=${CJK_CHAR}|${CJK_OPEN_OR_CLOSE}|[A-Za-z0-9\\uE000\\n]|$)`,
    'g',
  );
  out = out.replace(
    afterCjkRe,
    (_m, left: string, p: string) => {
      count += 1;
      return `${left}${punctMap[p] ?? p}`;
    },
  );

  // Followed directly by CJK (e.g. "Python,人工智能" -> "Python，人工智能")
  const beforeCjkRe = new RegExp(
    `([A-Za-z0-9\\uE001])[ \\t]*([,;:?!])[ \\t]*(?=${CJK_CHAR})`,
    'g',
  );
  out = out.replace(
    beforeCjkRe,
    (match, left: string, p: string) => {
      // Do not convert trailing colon after Latin header labels like "Note:" or "DOI:" if English sentence
      if (p === ':' && /[A-Za-z]/.test(left)) {
        count += 1;
        return `${left}：`;
      }
      if (p in punctMap) {
        count += 1;
        return `${left}${punctMap[p]}`;
      }
      return match;
    },
  );

  // Strip stray spaces directly adjacent to full-width punctuation we care about
  out = out.replace(/[ \t]+([，。；：！？、）】》])/g, (_m, p: string) => {
    count += 1;
    return p;
  });
  out = out.replace(/([（【《])[ \t]+/g, (_m, p: string) => {
    count += 1;
    return p;
  });

  return { output: out, count };
}

function addBoundarySpacing(
  masked: string,
  tokens: ShieldToken[],
  options: TypographyOptions,
): { output: string; latinCount: number; numberCount: number } {
  let out = masked;
  let latinCount = 0;
  let numberCount = 0;

  if (options.spaceBetweenCjkAndLatin) {
    // CJK <-> ASCII Latin letters
    const cjkToLatin = new RegExp(`(${CJK_CHAR})([A-Za-z])`, 'g');
    const latinToCjk = new RegExp(`([A-Za-z])(${CJK_CHAR})`, 'g');

    out = out.replace(cjkToLatin, (_m, a: string, b: string) => {
      latinCount += 1;
      return `${a} ${b}`;
    });
    out = out.replace(latinToCjk, (_m, a: string, b: string) => {
      latinCount += 1;
      return `${a} ${b}`;
    });

    // CJK <-> shielded latin-like token (URL, DOI, email, inline code)
    const cjkToToken = new RegExp(`(${CJK_CHAR})(\\uE000(\\d+)\\uE001)`, 'g');
    const tokenToCjk = new RegExp(`(\\uE000(\\d+)\\uE001)(${CJK_CHAR})`, 'g');

    out = out.replace(cjkToToken, (match, a: string, tok: string, idxStr: string) => {
      const meta = tokens[Number.parseInt(idxStr, 10)];
      if (meta?.kind === 'latin-like') {
        latinCount += 1;
        return `${a} ${tok}`;
      }
      return match;
    });
    out = out.replace(tokenToCjk, (match, tok: string, idxStr: string, b: string) => {
      const meta = tokens[Number.parseInt(idxStr, 10)];
      if (meta?.kind === 'latin-like') {
        latinCount += 1;
        return `${tok} ${b}`;
      }
      return match;
    });
  }

  if (options.spaceBetweenCjkAndNumber) {
    // CJK <-> digits (and trailing % after digits)
    const cjkToNum = new RegExp(`(${CJK_CHAR})([0-9])`, 'g');
    const numToCjk = new RegExp(`([0-9]%?)(${CJK_CHAR})`, 'g');

    out = out.replace(cjkToNum, (_m, a: string, b: string) => {
      numberCount += 1;
      return `${a} ${b}`;
    });
    out = out.replace(numToCjk, (_m, a: string, b: string) => {
      numberCount += 1;
      return `${a} ${b}`;
    });

    // CJK <-> shielded number-like token (3.14, 08:30, 1,000, 16:9, 2026-12-14)
    const cjkToToken = new RegExp(`(${CJK_CHAR})(\\uE000(\\d+)\\uE001)`, 'g');
    const tokenToCjk = new RegExp(`(\\uE000(\\d+)\\uE001)(${CJK_CHAR})`, 'g');

    out = out.replace(cjkToToken, (match, a: string, tok: string, idxStr: string) => {
      const meta = tokens[Number.parseInt(idxStr, 10)];
      if (meta?.kind === 'number-like') {
        numberCount += 1;
        return `${a} ${tok}`;
      }
      return match;
    });
    out = out.replace(tokenToCjk, (match, tok: string, idxStr: string, b: string) => {
      const meta = tokens[Number.parseInt(idxStr, 10)];
      if (meta?.kind === 'number-like') {
        numberCount += 1;
        return `${tok} ${b}`;
      }
      return match;
    });
  }

  return { output: out, latinCount, numberCount };
}

export function computeTextStats(text: string): TextStats {
  if (!text) {
    return {
      cjkChars: 0,
      englishWords: 0,
      numberBlocks: 0,
      academicWordCount: 0,
      netCharsNoPunct: 0,
      totalCharsWithPunct: 0,
      totalCharsNoSpaces: 0,
      paragraphs: 0,
      estimatedReadMinutes: 0,
    };
  }

  const cjkChars = (
    text.match(/[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/g) ?? []
  ).length;
  const englishWords = (
    text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? []
  ).length;
  const numberBlocks = (text.match(/\d+(?:[.,]\d+)*%?/g) ?? []).length;

  const netCharsNoPunct = text.replace(/[\s\p{P}\p{S}]/gu, '').length;
  const totalCharsWithPunct = text.replace(/\r?\n/g, '').length;
  const totalCharsNoSpaces = text.replace(/\s/g, '').length;
  const paragraphs = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean).length;

  const academicWordCount = cjkChars + englishWords + numberBlocks;
  const estimatedReadMinutes =
    academicWordCount === 0
      ? 0
      : Math.max(1, Math.ceil(cjkChars / 400 + englishWords / 220));

  return {
    cjkChars,
    englishWords,
    numberBlocks,
    academicWordCount,
    netCharsNoPunct,
    totalCharsWithPunct,
    totalCharsNoSpaces,
    paragraphs,
    estimatedReadMinutes,
  };
}

function tokenizeForDiff(text: string): string[] {
  // Split into small readable chunks: CJK single chars, Latin/number runs, whitespace, or single punctuation
  return text.match(/[\u4E00-\u9FFF\u3400-\u4DBF]|[A-Za-z0-9_.:/-]+|[ \t]+|\n|./g) ?? [];
}

export function computeDiffSegments(
  original: string,
  cleaned: string,
): DiffSegment[] {
  if (original === cleaned) {
    return cleaned ? [{ type: 'same', text: cleaned }] : [];
  }

  const a = tokenizeForDiff(original);
  const b = tokenizeForDiff(cleaned);

  // Guard against quadratic blowup on very long manuscripts (>1800 tokens): line-by-line fallback
  if (a.length * b.length > 600_000) {
    return computeLineDiffFallback(original, cleaned);
  }

  const m = a.length;
  const n = b.length;
  const dp = new Int32Array((m + 1) * (n + 1));
  const stride = n + 1;

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1;
      } else {
        const down = dp[(i + 1) * stride + j];
        const right = dp[i * stride + (j + 1)];
        dp[i * stride + j] = down >= right ? down : right;
      }
    }
  }

  const rawSegments: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      rawSegments.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
      rawSegments.push({ type: 'removed', text: a[i] });
      i += 1;
    } else {
      rawSegments.push({ type: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    rawSegments.push({ type: 'removed', text: a[i] });
    i += 1;
  }
  while (j < n) {
    rawSegments.push({ type: 'added', text: b[j] });
    j += 1;
  }

  return mergeAdjacentSegments(rawSegments);
}

function computeLineDiffFallback(
  original: string,
  cleaned: string,
): DiffSegment[] {
  const origLines = original.split('\n');
  const cleanLines = cleaned.split('\n');
  const maxLen = Math.max(origLines.length, cleanLines.length);
  const segs: DiffSegment[] = [];

  for (let i = 0; i < maxLen; i += 1) {
    const o = origLines[i];
    const c = cleanLines[i];
    const sep = i < maxLen - 1 ? '\n' : '';
    if (o === c && o !== undefined) {
      segs.push({ type: 'same', text: o + sep });
    } else {
      if (o !== undefined) segs.push({ type: 'removed', text: o + sep });
      if (c !== undefined) segs.push({ type: 'added', text: c + sep });
    }
  }
  return mergeAdjacentSegments(segs);
}

function mergeAdjacentSegments(segments: DiffSegment[]): DiffSegment[] {
  const merged: DiffSegment[] = [];
  for (const seg of segments) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}

export function fixTypography(
  input: string,
  partialOptions: Partial<TypographyOptions> = {},
): TypographyResult {
  const options: TypographyOptions = {
    ...DEFAULT_TYPOGRAPHY_OPTIONS,
    ...partialOptions,
  };

  if (!input) {
    return {
      cleaned: '',
      counts: {
        cjkLatinSpaces: 0,
        cjkNumberSpaces: 0,
        punctuationFixes: 0,
        whitespaceFixes: 0,
        total: 0,
      },
      stats: computeTextStats(''),
      segments: [],
    };
  }

  let whitespaceFixes = 0;
  let punctuationFixes = 0;

  // Shield URLs, DOIs, emails, timestamps, decimals, and ratios before applying rules
  const { masked, tokens } = shieldProtectedSpans(input);
  let working = masked;

  if (options.normalizeWhitespace) {
    const res = normalizeWhitespacePass(working);
    working = res.output;
    whitespaceFixes = res.count;
  }

  if (options.fixChinesePunctuation) {
    const res = fixChinesePunctuationPass(working);
    working = res.output;
    punctuationFixes = res.count;
  }

  const spacingRes = addBoundarySpacing(working, tokens, options);
  working = spacingRes.output;

  const cleaned = unshieldTokens(working, tokens);
  const total =
    spacingRes.latinCount +
    spacingRes.numberCount +
    punctuationFixes +
    whitespaceFixes;

  return {
    cleaned,
    counts: {
      cjkLatinSpaces: spacingRes.latinCount,
      cjkNumberSpaces: spacingRes.numberCount,
      punctuationFixes,
      whitespaceFixes,
      total,
    },
    stats: computeTextStats(cleaned),
    segments: computeDiffSegments(input, cleaned),
  };
}

export const SAMPLE_MESSY_ABSTRACT = `本研究基于2025年北京大学人文社科本科生调研数据(样本量N=1,240),探讨开源工具在学术写作中的普及障碍。研究发现,超过78.5%的非CS专业同学在撰写期末论文时,曾在GitHub英文README与环境配置环节中途放弃;而将高频功能封装为纯前端Web工具后,任务完成率提升至3.14倍!
值得追问的是:为什么好用的开源项目很少触达普通同学?本系统在08:30至22:00高峰期均可离线运行,参考规范详见https://github.com/huacnlee/autocorrect与DOI: 10.1038/nature12373。
此外,从PDF直接复制的段落常常带有意外断行,
比如这里就莫名其妙断成两行,而且还夹杂着   多余的空格。However, as Smith (2024) noted: "clean formatting matters!"`;
