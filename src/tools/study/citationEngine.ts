export type ReferenceType = 'journal' | 'book' | 'thesis' | 'conference' | 'web';

export type CitationStyle =
  | 'gbt-numeric'
  | 'gbt-author-year'
  | 'apa7'
  | 'mla9';

export interface ReferenceEntry {
  id: string;
  type: ReferenceType;
  authors: string[];
  title: string;
  containerTitle?: string;
  publisher?: string;
  publishPlace?: string;
  year: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  accessDate?: string;
}

export interface FormatCitationOptions {
  index?: number;
  includeDoiOrUrl?: boolean;
}

interface ParsedAuthor {
  raw: string;
  isCjk: boolean;
  family: string;
  givenParts: string[];
}

const CJK_REGEX = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/;
const NOBILIARY_PARTICLES = new Set([
  'van',
  'von',
  'de',
  'del',
  'della',
  'di',
  'da',
  'le',
  'la',
  'du',
  'st',
  'st.',
]);

const GBT_TYPE_MARKER: Record<ReferenceType, string> = {
  journal: '[J]',
  book: '[M]',
  thesis: '[D]',
  conference: '[C]',
  web: '[EB/OL]',
};

export const REFERENCE_TYPE_LABELS: Record<ReferenceType, string> = {
  journal: '期刊论文 [J]',
  book: '专著 / 教材 [M]',
  thesis: '学位论文 [D]',
  conference: '会议论文 [C]',
  web: '网页 / 电子资源 [EB/OL]',
};

export const CITATION_STYLE_LABELS: Record<CitationStyle, string> = {
  'gbt-numeric': 'GB/T 7714-2015（顺序编码）',
  'gbt-author-year': 'GB/T 7714-2015（著者-出版年）',
  apa7: 'APA 7th',
  mla9: 'MLA 9th',
};

export function generateReferenceId(): string {
  return `ref_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function hasCjk(text: string): boolean {
  return CJK_REGEX.test(text);
}

export function cleanDoiInput(input: string): string {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/[.,;)\]]+$/, '')
    .trim();
  return cleaned;
}

export function isValidDoi(doi: string): boolean {
  return /^10\.\d{4,9}\/[^\s]+$/.test(doi);
}

function stripHtmlTags(input: string): string {
  return input
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanLatexText(raw: string): string {
  let text = raw.trim();
  // Remove matching outer braces repeatedly
  while (
    text.length >= 2 &&
    ((text.startsWith('{') && text.endsWith('}') && isBalancedWrapped(text, '{', '}')) ||
      (text.startsWith('"') && text.endsWith('"')))
  ) {
    text = text.slice(1, -1).trim();
  }

  text = text
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\_/g, '_')
    .replace(/\\#/g, '#')
    .replace(/\\textendash\b/g, '-')
    .replace(/\\textemdash\b/g, '—')
    .replace(/--+/g, '-')
    .replace(/~/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

function isBalancedWrapped(text: string, open: string, close: string): boolean {
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === open) depth += 1;
    else if (ch === close) depth -= 1;
    if (depth === 0 && i < text.length - 1) return false;
  }
  return depth === 0;
}

export function parseAuthorName(rawInput: string): ParsedAuthor {
  const raw = rawInput.trim().replace(/\s+/g, ' ');
  if (!raw) {
    return { raw: '', isCjk: false, family: '', givenParts: [] };
  }
  if (hasCjk(raw)) {
    const compact = raw.replace(/\s+/g, '');
    return { raw: compact, isCjk: true, family: compact, givenParts: [] };
  }

  if (raw.includes(',')) {
    const [familyPart, ...rest] = raw.split(',');
    const family = familyPart.trim();
    const givenStr = rest.join(' ').trim();
    const givenParts = givenStr
      .split(/[\s.]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return { raw, isCjk: false, family, givenParts };
  }

  const tokens = raw.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    return { raw, isCjk: false, family: tokens[0], givenParts: [] };
  }

  // Handle particles like "van der Waals" or "de Vries"
  let familyStart = tokens.length - 1;
  while (
    familyStart > 1 &&
    NOBILIARY_PARTICLES.has(tokens[familyStart - 1].toLowerCase())
  ) {
    familyStart -= 1;
  }

  const family = tokens.slice(familyStart).join(' ');
  const givenParts = tokens
    .slice(0, familyStart)
    .flatMap((t) => t.split('.'))
    .map((s) => s.trim())
    .filter(Boolean);

  return { raw, isCjk: false, family, givenParts };
}

function formatGbtAuthor(author: ParsedAuthor): string {
  if (author.isCjk) return author.family;
  const surname = author.family.toUpperCase();
  const initials = author.givenParts
    .map((part) => {
      // Preserve hyphenated given name initials like "Jean-Luc" -> "J L"
      return part
        .split('-')
        .filter(Boolean)
        .map((sub) => sub[0]?.toUpperCase() ?? '')
        .join(' ');
    })
    .filter(Boolean)
    .join(' ');
  return initials ? `${surname} ${initials}` : surname;
}

function formatApaAuthor(author: ParsedAuthor): string {
  if (author.isCjk) return author.family;
  const initials = author.givenParts
    .map((part) =>
      part
        .split('-')
        .filter(Boolean)
        .map((sub) => `${sub[0]?.toUpperCase() ?? ''}.`)
        .join('-'),
    )
    .filter(Boolean)
    .join(' ');
  return initials ? `${author.family}, ${initials}` : author.family;
}

function formatMlaFirstAuthor(author: ParsedAuthor): string {
  if (author.isCjk) return author.family;
  const given = author.givenParts.join(' ');
  return given ? `${author.family}, ${given}` : author.family;
}

function formatMlaSubsequentAuthor(author: ParsedAuthor): string {
  if (author.isCjk) return author.family;
  const given = author.givenParts.join(' ');
  return given ? `${given} ${author.family}` : author.family;
}

function isEntryCjk(entry: ReferenceEntry, parsedAuthors: ParsedAuthor[]): boolean {
  if (parsedAuthors.length > 0) {
    return parsedAuthors.some((a) => a.isCjk);
  }
  return hasCjk(entry.title) || hasCjk(entry.containerTitle ?? '');
}

function trimTrailingDot(text: string): string {
  return text.trim().replace(/[.。]+$/, '');
}

function normalizePages(pages?: string): string {
  if (!pages) return '';
  return pages.trim().replace(/--+/g, '-').replace(/[–—]/g, '-');
}

function formatGbtAuthorList(
  parsedAuthors: ParsedAuthor[],
  entryIsCjk: boolean,
): string {
  if (parsedAuthors.length === 0) return '';
  if (parsedAuthors.length <= 3) {
    return parsedAuthors.map(formatGbtAuthor).join(', ');
  }
  const firstThree = parsedAuthors.slice(0, 3).map(formatGbtAuthor).join(', ');
  return entryIsCjk ? `${firstThree}, 等` : `${firstThree}, et al`;
}

function formatGbtCore(
  entry: ReferenceEntry,
  authorYearMode: boolean,
  options: FormatCitationOptions = {},
): string {
  const parsedAuthors = entry.authors
    .map(parseAuthorName)
    .filter((a) => a.family.length > 0);
  const cjk = isEntryCjk(entry, parsedAuthors);
  const authorsStr = formatGbtAuthorList(parsedAuthors, cjk);
  const title = trimTrailingDot(entry.title || '无题名');
  const marker = GBT_TYPE_MARKER[entry.type];
  const year = entry.year.trim() || '出版年不详';
  const container = trimTrailingDot(entry.containerTitle ?? '');
  const publisher = trimTrailingDot(entry.publisher ?? '');
  const place = trimTrailingDot(entry.publishPlace ?? '');
  const vol = (entry.volume ?? '').trim();
  const issue = (entry.issue ?? '').trim();
  const pages = normalizePages(entry.pages);
  const doi = cleanDoiInput(entry.doi ?? '');
  const url = (entry.url ?? '').trim();
  const accessDate = (entry.accessDate ?? '').trim();

  const segments: string[] = [];

  if (authorYearMode) {
    if (authorsStr) {
      segments.push(`${authorsStr}, ${year}.`);
    } else {
      segments.push(`${year}.`);
    }
  } else if (authorsStr) {
    segments.push(`${authorsStr}.`);
  }

  if (entry.type === 'journal') {
    segments.push(`${title}${marker}.`);
    let pubTail = '';
    if (container) {
      pubTail += container;
    }
    if (!authorYearMode) {
      pubTail += pubTail ? `, ${year}` : year;
    }
    if (vol && issue) {
      pubTail += pubTail ? `, ${vol}(${issue})` : `${vol}(${issue})`;
    } else if (vol) {
      pubTail += pubTail ? `, ${vol}` : vol;
    } else if (issue) {
      pubTail += `(${issue})`;
    }
    if (pages) {
      pubTail += `: ${pages}`;
    }
    if (pubTail) {
      segments.push(`${pubTail}.`);
    }
    if (options.includeDoiOrUrl && doi) {
      segments.push(`DOI: ${doi}.`);
    } else if (options.includeDoiOrUrl && url) {
      segments.push(`${url}.`);
    }
  } else if (entry.type === 'book') {
    segments.push(`${title}${marker}.`);
    const pubPrefix = [place, publisher].filter(Boolean).join(': ');
    let tail = '';
    if (pubPrefix && !authorYearMode) {
      tail = `${pubPrefix}, ${year}`;
    } else if (pubPrefix) {
      tail = pubPrefix;
    } else if (!authorYearMode) {
      tail = year;
    }
    if (pages) {
      tail = tail ? `${tail}: ${pages}` : pages;
    }
    if (tail) {
      segments.push(`${tail}.`);
    }
  } else if (entry.type === 'thesis') {
    segments.push(`${title}${marker}.`);
    const instPrefix = [place, publisher || container].filter(Boolean).join(': ');
    const tail = authorYearMode
      ? instPrefix
      : [instPrefix, year].filter(Boolean).join(', ');
    if (tail) {
      segments.push(`${tail}.`);
    }
  } else if (entry.type === 'conference') {
    const confTitle = container ? `${title}${marker}//${container}.` : `${title}${marker}.`;
    segments.push(confTitle);
    const pubPrefix = [place, publisher].filter(Boolean).join(': ');
    let tail = authorYearMode
      ? pubPrefix
      : [pubPrefix, year].filter(Boolean).join(', ');
    if (pages) {
      tail = tail ? `${tail}: ${pages}` : pages;
    }
    if (tail) {
      segments.push(`${tail}.`);
    }
  } else {
    // web [EB/OL]
    segments.push(`${title}${marker}.`);
    if (container) {
      segments.push(`${container},`);
    }
    const dateBlock = !authorYearMode
      ? `(${year})${accessDate ? `[${accessDate}]` : ''}.`
      : accessDate
        ? `[${accessDate}].`
        : '';
    if (dateBlock) {
      segments.push(dateBlock);
    }
    if (url) {
      segments.push(`${url}.`);
    } else if (doi) {
      segments.push(`https://doi.org/${doi}.`);
    }
  }

  const body = segments.join(' ').replace(/\s+/g, ' ').trim();
  if (!authorYearMode && typeof options.index === 'number') {
    return `[${options.index}] ${body}`;
  }
  return body;
}

function formatApa7(
  entry: ReferenceEntry,
  options: FormatCitationOptions = {},
): string {
  const parsedAuthors = entry.authors
    .map(parseAuthorName)
    .filter((a) => a.family.length > 0);
  const formattedAuthors = parsedAuthors.map(formatApaAuthor);

  let authorsStr = '';
  if (formattedAuthors.length === 1) {
    authorsStr = formattedAuthors[0];
  } else if (formattedAuthors.length === 2) {
    authorsStr = `${formattedAuthors[0]}, & ${formattedAuthors[1]}`;
  } else if (formattedAuthors.length > 2 && formattedAuthors.length <= 20) {
    authorsStr = `${formattedAuthors.slice(0, -1).join(', ')}, & ${formattedAuthors[formattedAuthors.length - 1]}`;
  } else if (formattedAuthors.length > 20) {
    authorsStr = `${formattedAuthors.slice(0, 19).join(', ')}, ... ${formattedAuthors[formattedAuthors.length - 1]}`;
  }

  const year = entry.year.trim() || 'n.d.';
  const title = trimTrailingDot(entry.title || 'Untitled');
  const container = trimTrailingDot(entry.containerTitle ?? '');
  const publisher = trimTrailingDot(entry.publisher ?? '');
  const vol = (entry.volume ?? '').trim();
  const issue = (entry.issue ?? '').trim();
  const pages = normalizePages(entry.pages);
  const doi = cleanDoiInput(entry.doi ?? '');
  const url = (entry.url ?? '').trim();

  const parts: string[] = [];
  if (authorsStr) {
    parts.push(`${authorsStr} (${year}).`);
  } else {
    parts.push(`${title}. (${year}).`);
  }

  if (authorsStr) {
    if (entry.type === 'thesis') {
      const inst = publisher || container;
      parts.push(
        inst ? `${title} [Dissertation/Thesis, ${inst}].` : `${title} [Dissertation/Thesis].`,
      );
    } else {
      parts.push(`${title}.`);
    }
  }

  if (entry.type === 'journal') {
    const volIssue = vol && issue ? `${vol}(${issue})` : vol || (issue ? `(${issue})` : '');
    const venueParts = [container, volIssue, pages].filter(Boolean);
    if (venueParts.length > 0) {
      parts.push(`${venueParts.join(', ')}.`);
    }
  } else if (entry.type === 'book') {
    if (publisher) parts.push(`${publisher}.`);
  } else if (entry.type === 'conference') {
    if (container) {
      parts.push(pages ? `In ${container} (pp. ${pages}).` : `In ${container}.`);
    }
    if (publisher) parts.push(`${publisher}.`);
  } else if (entry.type === 'web') {
    if (container) parts.push(`${container}.`);
  }

  if (options.includeDoiOrUrl !== false) {
    if (doi) {
      parts.push(`https://doi.org/${doi}`);
    } else if (url) {
      parts.push(url);
    }
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function formatMla9(
  entry: ReferenceEntry,
  options: FormatCitationOptions = {},
): string {
  const parsedAuthors = entry.authors
    .map(parseAuthorName)
    .filter((a) => a.family.length > 0);
  const cjk = isEntryCjk(entry, parsedAuthors);

  let authorsStr = '';
  if (parsedAuthors.length === 1) {
    authorsStr = formatMlaFirstAuthor(parsedAuthors[0]);
  } else if (parsedAuthors.length === 2) {
    authorsStr = `${formatMlaFirstAuthor(parsedAuthors[0])}, and ${formatMlaSubsequentAuthor(parsedAuthors[1])}`;
  } else if (parsedAuthors.length >= 3) {
    authorsStr = `${formatMlaFirstAuthor(parsedAuthors[0])}, ${cjk ? '等' : 'et al.'}`;
  }

  const year = entry.year.trim();
  const title = trimTrailingDot(entry.title || 'Untitled');
  const container = trimTrailingDot(entry.containerTitle ?? '');
  const publisher = trimTrailingDot(entry.publisher ?? '');
  const vol = (entry.volume ?? '').trim();
  const issue = (entry.issue ?? '').trim();
  const pages = normalizePages(entry.pages);
  const doi = cleanDoiInput(entry.doi ?? '');
  const url = (entry.url ?? '').trim();

  const parts: string[] = [];
  if (authorsStr) {
    parts.push(`${trimTrailingDot(authorsStr)}.`);
  }

  if (entry.type === 'book' || entry.type === 'thesis') {
    parts.push(`${title}.`);
  } else {
    parts.push(`"${title}."`);
  }

  const tailItems: string[] = [];
  if (container) tailItems.push(container);
  if (entry.type === 'journal') {
    if (vol) tailItems.push(`vol. ${vol}`);
    if (issue) tailItems.push(`no. ${issue}`);
  } else if (publisher) {
    tailItems.push(publisher);
  }
  if (year) tailItems.push(year);
  if (pages) tailItems.push(`pp. ${pages}`);

  if (options.includeDoiOrUrl !== false) {
    if (doi) tailItems.push(`https://doi.org/${doi}`);
    else if (url) tailItems.push(url);
  }

  if (tailItems.length > 0) {
    parts.push(`${tailItems.join(', ')}.`);
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function formatCitation(
  entry: ReferenceEntry,
  style: CitationStyle,
  options: FormatCitationOptions = {},
): string {
  switch (style) {
    case 'gbt-numeric':
      return formatGbtCore(entry, false, options);
    case 'gbt-author-year':
      return formatGbtCore(entry, true, options);
    case 'apa7':
      return formatApa7(entry, options);
    case 'mla9':
      return formatMla9(entry, options);
  }
}

export function formatBibliography(
  entries: ReferenceEntry[],
  style: CitationStyle,
  options: Omit<FormatCitationOptions, 'index'> = {},
): string {
  return entries
    .map((entry, idx) =>
      formatCitation(entry, style, {
        ...options,
        index: style === 'gbt-numeric' ? idx + 1 : undefined,
      }),
    )
    .join('\n');
}

function splitBibtexAuthors(rawAuthorField: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < rawAuthorField.length; i += 1) {
    const ch = rawAuthorField[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const slice = rawAuthorField.slice(i);
      const andMatch = /^\s+and\s+/i.exec(slice);
      if (andMatch) {
        parts.push(rawAuthorField.slice(start, i));
        i += andMatch[0].length - 1;
        start = i + 1;
      }
    }
  }
  parts.push(rawAuthorField.slice(start));

  const cleaned = parts
    .map((part) => cleanLatexText(part))
    .filter(Boolean);

  // Handle CNKI exports that occasionally join Chinese authors with ；/、/; inside one string
  if (cleaned.length === 1 && hasCjk(cleaned[0]) && /[;；、]/.test(cleaned[0])) {
    return cleaned[0]
      .split(/[;；、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return cleaned;
}

function mapBibtexType(rawType: string): ReferenceType {
  const normalized = rawType.toLowerCase();
  if (normalized === 'article') return 'journal';
  if (
    normalized === 'book' ||
    normalized === 'inbook' ||
    normalized === 'incollection' ||
    normalized === 'booklet'
  ) {
    return 'book';
  }
  if (normalized === 'phdthesis' || normalized === 'mastersthesis') {
    return 'thesis';
  }
  if (
    normalized === 'inproceedings' ||
    normalized === 'conference' ||
    normalized === 'proceedings'
  ) {
    return 'conference';
  }
  return 'web';
}

/**
 * Parses one or more BibTeX entries (CNKI, Google Scholar, Zotero, Crossref)
 * into unified ReferenceEntry objects, supporting nested braces and quoted values.
 */
export function parseBibtex(input: string): ReferenceEntry[] {
  const entries: ReferenceEntry[] = [];
  const len = input.length;
  let pos = 0;

  while (pos < len) {
    const atIndex = input.indexOf('@', pos);
    if (atIndex === -1) break;

    let i = atIndex + 1;
    while (i < len && /\s/.test(input[i])) i += 1;
    const typeStart = i;
    while (i < len && /[A-Za-z]/.test(input[i])) i += 1;
    const entryTypeRaw = input.slice(typeStart, i).toLowerCase();

    while (i < len && /\s/.test(input[i])) i += 1;
    if (i >= len || (input[i] !== '{' && input[i] !== '(')) {
      pos = i + 1;
      continue;
    }

    const openDelim = input[i];
    const closeDelim = openDelim === '{' ? '}' : ')';
    let depth = 1;
    const bodyStart = i + 1;
    i += 1;
    while (i < len && depth > 0) {
      if (input[i] === '\\') {
        i += 2;
        continue;
      }
      if (input[i] === openDelim) depth += 1;
      else if (input[i] === closeDelim) depth -= 1;
      i += 1;
    }

    const body = input.slice(bodyStart, depth === 0 ? i - 1 : i);
    pos = i;

    if (
      !entryTypeRaw ||
      entryTypeRaw === 'comment' ||
      entryTypeRaw === 'preamble' ||
      entryTypeRaw === 'string'
    ) {
      continue;
    }

    const fields = parseBibtexFields(body);
    const title = cleanLatexText(fields.title ?? '');
    if (!title && !fields.author && !fields.journal && !fields.booktitle) {
      continue;
    }

    const rawAuthors = fields.author ?? fields.editor ?? '';
    const authors = rawAuthors ? splitBibtexAuthors(rawAuthors) : [];
    const type = mapBibtexType(entryTypeRaw);

    entries.push({
      id: generateReferenceId(),
      type,
      authors,
      title: title || '未命名文献',
      containerTitle: cleanLatexText(
        fields.journal ?? fields.booktitle ?? fields.howpublished ?? '',
      ) || undefined,
      publisher: cleanLatexText(
        fields.publisher ?? fields.school ?? fields.institution ?? '',
      ) || undefined,
      publishPlace: cleanLatexText(fields.address ?? fields.location ?? '') || undefined,
      year: cleanLatexText(fields.year ?? '').replace(/[^\d]/g, '').slice(0, 4),
      volume: cleanLatexText(fields.volume ?? '') || undefined,
      issue: cleanLatexText(fields.number ?? fields.issue ?? '') || undefined,
      pages: normalizePages(cleanLatexText(fields.pages ?? '')) || undefined,
      doi: cleanDoiInput(cleanLatexText(fields.doi ?? '')) || undefined,
      url: cleanLatexText(fields.url ?? '') || undefined,
      accessDate: cleanLatexText(fields.urldate ?? '') || undefined,
    });
  }

  return entries;
}

function parseBibtexFields(body: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const len = body.length;
  // Skip citation key up to first comma
  let i = 0;
  while (i < len && body[i] !== ',') i += 1;
  if (i < len && body[i] === ',') i += 1;

  while (i < len) {
    while (i < len && /[\s,]/.test(body[i])) i += 1;
    if (i >= len) break;

    const keyStart = i;
    while (i < len && /[A-Za-z0-9_-]/.test(body[i])) i += 1;
    const key = body.slice(keyStart, i).toLowerCase();
    if (!key) {
      i += 1;
      continue;
    }

    while (i < len && /\s/.test(body[i])) i += 1;
    if (i >= len || body[i] !== '=') {
      while (i < len && body[i] !== ',') i += 1;
      continue;
    }
    i += 1; // skip '='
    while (i < len && /\s/.test(body[i])) i += 1;
    if (i >= len) break;

    const valueParts: string[] = [];
    // Support BibTeX string concatenation with '#'
    let readingValue = true;
    while (readingValue && i < len) {
      while (i < len && /\s/.test(body[i])) i += 1;
      if (i >= len) break;

      if (body[i] === '{') {
        const valStart = i;
        let depth = 1;
        i += 1;
        while (i < len && depth > 0) {
          if (body[i] === '\\') {
            i += 2;
            continue;
          }
          if (body[i] === '{') depth += 1;
          else if (body[i] === '}') depth -= 1;
          i += 1;
        }
        valueParts.push(body.slice(valStart, i));
      } else if (body[i] === '"') {
        const valStart = i;
        let depth = 0;
        i += 1;
        while (i < len) {
          if (body[i] === '\\') {
            i += 2;
            continue;
          }
          if (body[i] === '{') depth += 1;
          else if (body[i] === '}') depth = Math.max(0, depth - 1);
          else if (body[i] === '"' && depth === 0) {
            i += 1;
            break;
          }
          i += 1;
        }
        valueParts.push(body.slice(valStart, i));
      } else {
        const valStart = i;
        while (i < len && body[i] !== ',' && body[i] !== '#') i += 1;
        valueParts.push(body.slice(valStart, i).trim());
      }

      while (i < len && /\s/.test(body[i])) i += 1;
      if (i < len && body[i] === '#') {
        i += 1;
      } else {
        readingValue = false;
      }
    }

    fields[key] = valueParts
      .map((part) => {
        if (
          (part.startsWith('{') && part.endsWith('}')) ||
          (part.startsWith('"') && part.endsWith('"'))
        ) {
          return part.slice(1, -1);
        }
        return part;
      })
      .join('');
  }

  return fields;
}

interface CrossrefAuthor {
  family?: string;
  given?: string;
  name?: string;
}

interface CrossrefDateField {
  'date-parts'?: number[][];
}

interface CrossrefWorkMessage {
  type?: string;
  title?: string[];
  author?: CrossrefAuthor[];
  'container-title'?: string[];
  publisher?: string;
  'publisher-location'?: string;
  volume?: string;
  issue?: string;
  page?: string;
  DOI?: string;
  URL?: string;
  'published-print'?: CrossrefDateField;
  'published-online'?: CrossrefDateField;
  issued?: CrossrefDateField;
  created?: CrossrefDateField;
}

export function parseCrossrefWork(payload: unknown): ReferenceEntry {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Crossref 返回的数据结构异常。');
  }
  const envelope = payload as { message?: CrossrefWorkMessage };
  const msg: CrossrefWorkMessage =
    envelope.message && typeof envelope.message === 'object'
      ? envelope.message
      : (payload as CrossrefWorkMessage);

  const rawType = (msg.type ?? '').toLowerCase();
  let type: ReferenceType = 'journal';
  if (rawType.includes('book') || rawType === 'monograph') {
    type = 'book';
  } else if (rawType.includes('proceedings')) {
    type = 'conference';
  } else if (rawType.includes('dissertation') || rawType.includes('thesis')) {
    type = 'thesis';
  } else if (!msg['container-title']?.[0] && !msg.publisher && msg.URL) {
    type = 'web';
  }

  const authors: string[] = Array.isArray(msg.author)
    ? msg.author
        .map((a) => {
          if (a.name) return a.name.trim();
          const family = (a.family ?? '').trim();
          const given = (a.given ?? '').trim();
          if (!family && !given) return '';
          if (hasCjk(family) || hasCjk(given)) {
            return `${family}${given}`;
          }
          return given ? `${family}, ${given}` : family;
        })
        .filter(Boolean)
    : [];

  const yearNumber =
    msg['published-print']?.['date-parts']?.[0]?.[0] ??
    msg['published-online']?.['date-parts']?.[0]?.[0] ??
    msg.issued?.['date-parts']?.[0]?.[0] ??
    msg.created?.['date-parts']?.[0]?.[0];

  const title = stripHtmlTags(msg.title?.[0] ?? '');
  const containerTitle = stripHtmlTags(msg['container-title']?.[0] ?? '');

  return {
    id: generateReferenceId(),
    type,
    authors,
    title: title || 'Untitled Work',
    containerTitle: containerTitle || undefined,
    publisher: msg.publisher?.trim() || undefined,
    publishPlace: msg['publisher-location']?.trim() || undefined,
    year: typeof yearNumber === 'number' && Number.isFinite(yearNumber) ? String(yearNumber) : '',
    volume: msg.volume?.trim() || undefined,
    issue: msg.issue?.trim() || undefined,
    pages: normalizePages(msg.page) || undefined,
    doi: cleanDoiInput(msg.DOI ?? '') || undefined,
    url: msg.URL?.trim() || undefined,
  };
}

export async function fetchReferenceByDoi(
  doiInput: string,
  timeoutMs = 10000,
): Promise<ReferenceEntry> {
  const cleanDoi = cleanDoiInput(doiInput);
  if (!isValidDoi(cleanDoi)) {
    throw new Error('DOI 格式不正确，示例：10.1038/nature12373（可带 https://doi.org/ 前缀）。');
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(
      `https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      },
    );

    if (response.status === 404) {
      throw new Error(
        `Crossref 未收录该 DOI（${cleanDoi}）。如果是知网中文文献，请改用上方“粘贴 BibTeX”或手动填写。`,
      );
    }
    if (!response.ok) {
      throw new Error(`Crossref 接口返回状态码 ${response.status}，请稍后再试。`);
    }

    const data: unknown = await response.json();
    return parseCrossrefWork(data);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('拉取 Crossref 超时（10 秒），当前网络较慢或离线，可先改用 BibTeX 或手动录入。');
    }
    if (err instanceof TypeError) {
      throw new Error('无法连接 Crossref 接口（可能处于断网或校园网拦截环境），请检查网络或改用 BibTeX 粘贴。');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export const SAMPLE_DOI = '10.1038/nature12373';

export const SAMPLE_CN_REFERENCE: ReferenceEntry = {
  id: 'sample_cn_1',
  type: 'journal',
  authors: ['张静', '李明', '陈晓峰', '赵婉宁'],
  title: '数字基础设施建设与高校人文社科科研范式转型研究',
  containerTitle: '社会学研究',
  year: '2025',
  volume: '40',
  issue: '3',
  pages: '45-68',
};

export const SAMPLE_EN_BIBTEX = `@article{vaswani2017attention,
  title={Attention Is All You Need},
  author={Vaswani, Ashish and Shazeer, Noam and Parmar, Niki and Uszkoreit, Jakob and Jones, Llion},
  journal={Advances in Neural Information Processing Systems},
  volume={30},
  pages={5998--6008},
  year={2017}
}

@article{fei2024cnki,
  title={乡土社会与当代基层治理现代化},
  author={费孝通 and 周雪光},
  journal={北京大学学报(哲学社会科学版)},
  year={2024},
  volume={61},
  number={2},
  pages={12--23}
}`;
