import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export interface ParsedPageRangesOk {
  ok: true;
  pages: number[];
  normalized: string;
}

export interface ParsedPageRangesErr {
  ok: false;
  error: string;
  pages: number[];
}

export type ParsedPageRangesResult = ParsedPageRangesOk | ParsedPageRangesErr;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Parses human page-range expressions like "1-3, 5, 7-8" (also accepts Chinese comma/semicolon
 * and "all"/"全部") into deduplicated 1-based page numbers in user-specified order.
 */
export function parsePageRanges(
  input: string,
  maxPages: number,
): ParsedPageRangesResult {
  if (!Number.isInteger(maxPages) || maxPages <= 0) {
    return { ok: false, error: '当前 PDF 没有可处理的页面。', pages: [] };
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: `请输入页码范围（例如 1-${Math.min(3, maxPages)} 或 1, 3, 5）。`,
      pages: [],
    };
  }

  if (/^(all|全部)$/i.test(trimmed)) {
    const allPages = Array.from({ length: maxPages }, (_, idx) => idx + 1);
    return {
      ok: true,
      pages: allPages,
      normalized: maxPages === 1 ? '1' : `1-${maxPages}`,
    };
  }

  const parts = trimmed
    .replace(/[，、；;]+/g, ',')
    .replace(/[～~—–]+/g, '-')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return { ok: false, error: '未识别到有效页码，请按“1-3, 5”格式输入。', pages: [] };
  }

  const seen = new Set<number>();
  const pages: number[] = [];

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const pageNum = Number.parseInt(part, 10);
      if (pageNum < 1 || pageNum > maxPages) {
        return {
          ok: false,
          error: `第 ${pageNum} 页超出范围（当前文件共 ${maxPages} 页）。`,
          pages: [],
        };
      }
      if (!seen.has(pageNum)) {
        seen.add(pageNum);
        pages.push(pageNum);
      }
      continue;
    }

    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1], 10);
      const end = Number.parseInt(rangeMatch[2], 10);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
        return {
          ok: false,
          error: `范围 ${start}-${end} 超出页数上限（当前文件共 ${maxPages} 页）。`,
          pages: [],
        };
      }
      if (start > end) {
        return {
          ok: false,
          error: `范围 ${start}-${end} 起始页大于结束页，请改为 ${end}-${start}。`,
          pages: [],
        };
      }
      for (let p = start; p <= end; p += 1) {
        if (!seen.has(p)) {
          seen.add(p);
          pages.push(p);
        }
      }
      continue;
    }

    return {
      ok: false,
      error: `无法识别片段“${part}”，请仅使用数字、短横线和逗号（如 1-3, 5）。`,
      pages: [],
    };
  }

  if (pages.length === 0) {
    return { ok: false, error: '未解析出有效页码。', pages: [] };
  }

  return {
    ok: true,
    pages,
    normalized: compressPageNumbers(pages),
  };
}

function compressPageNumbers(pages: number[]): string {
  if (pages.length === 0) return '';
  const groups: string[] = [];
  let start = pages[0];
  let prev = pages[0];

  for (let i = 1; i < pages.length; i += 1) {
    const curr = pages[i];
    if (curr === prev + 1) {
      prev = curr;
    } else {
      groups.push(start === prev ? String(start) : `${start}-${prev}`);
      start = curr;
      prev = curr;
    }
  }
  groups.push(start === prev ? String(start) : `${start}-${prev}`);
  return groups.join(', ');
}

function toFriendlyPdfError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (/encrypt/i.test(msg)) {
    return new Error('该 PDF 带有打开密码或加密保护，请先解除加密后再处理。');
  }
  if (/header|invalid|corrupt|xref/i.test(msg)) {
    return new Error('无法解析该文件，请确认它是未损坏的标准 PDF 文档。');
  }
  return new Error(`PDF 处理失败：${msg}`);
}

export async function inspectPdfBuffer(
  buffer: ArrayBuffer,
): Promise<{ pageCount: number }> {
  try {
    const doc = await PDFDocument.load(buffer.slice(0));
    return { pageCount: doc.getPageCount() };
  } catch (err) {
    throw toFriendlyPdfError(err);
  }
}

export async function mergePdfBuffers(
  buffers: ArrayBuffer[],
): Promise<{ bytes: Uint8Array; totalPages: number }> {
  if (buffers.length === 0) {
    throw new Error('请至少添加一份 PDF 文件后再合并。');
  }
  try {
    const merged = await PDFDocument.create();
    let totalPages = 0;
    for (const buf of buffers) {
      const src = await PDFDocument.load(buf.slice(0));
      const indices = src.getPageIndices();
      const copied = await merged.copyPages(src, indices);
      for (const page of copied) {
        merged.addPage(page);
        totalPages += 1;
      }
    }
    const bytes = await merged.save();
    return { bytes, totalPages };
  } catch (err) {
    throw toFriendlyPdfError(err);
  }
}

export async function extractPdfPages(
  buffer: ArrayBuffer,
  pagesOneBased: number[],
): Promise<Uint8Array> {
  if (pagesOneBased.length === 0) {
    throw new Error('请至少选择 1 个要提取的页码。');
  }
  try {
    const src = await PDFDocument.load(buffer.slice(0));
    const maxPages = src.getPageCount();
    const zeroBased = pagesOneBased.map((p) => {
      if (!Number.isInteger(p) || p < 1 || p > maxPages) {
        throw new Error(`页码 ${p} 超出范围（共 ${maxPages} 页）。`);
      }
      return p - 1;
    });
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, zeroBased);
    for (const page of copied) {
      out.addPage(page);
    }
    return await out.save();
  } catch (err) {
    throw toFriendlyPdfError(err);
  }
}

export async function rotatePdfPages(
  buffer: ArrayBuffer,
  angleDegrees: 90 | 180 | 270,
  targetPages: 'all' | number[],
): Promise<Uint8Array> {
  try {
    const doc = await PDFDocument.load(buffer.slice(0));
    const total = doc.getPageCount();
    const indices =
      targetPages === 'all'
        ? doc.getPageIndices()
        : targetPages.map((p) => {
            if (!Number.isInteger(p) || p < 1 || p > total) {
              throw new Error(`页码 ${p} 超出范围（共 ${total} 页）。`);
            }
            return p - 1;
          });

    for (const idx of indices) {
      const page = doc.getPage(idx);
      const current = page.getRotation().angle;
      const nextAngle = ((current + angleDegrees) % 360 + 360) % 360;
      page.setRotation(degrees(nextAngle));
    }
    return await doc.save();
  } catch (err) {
    throw toFriendlyPdfError(err);
  }
}

/**
 * Synthesizes a crisp 3-page A4 sample PDF completely inside browser memory using
 * StandardFonts Helvetica (pure WinAnsi ASCII text to avoid encoding issues).
 */
export async function createSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const crimson = rgb(0.545, 0.102, 0.102); // #8B1A1A
  const teal = rgb(0.059, 0.463, 0.431); // #0F766E
  const ink = rgb(0.094, 0.094, 0.106); // #18181B
  const muted = rgb(0.443, 0.443, 0.478); // #71717A
  const border = rgb(0.89, 0.88, 0.86);
  const paperTint = rgb(0.98, 0.976, 0.965);

  const pagesMeta = [
    {
      label: 'Page 1 / 3',
      badge: 'SAMPLE PAGE 1',
      heading: 'Page 1 - PKU OpenBox Sample',
      subtitle: 'Finals Week Lecture Notes & Cover Sheet',
      accent: crimson,
      bullets: [
        '1. Use this 3-page PDF to test Merge, Split/Extract, Rotate, and PNG export.',
        '2. Try extracting "1, 3" or rotating Page 2 by 90 degrees clockwise.',
        '3. Every operation executes 100% locally inside your browser memory.',
        '4. Sensitive drafts, student IDs, and scanned homework never touch any server.',
      ],
    },
    {
      label: 'Page 2 / 3',
      badge: 'SAMPLE PAGE 2',
      heading: 'Page 2 - PKU OpenBox Sample',
      subtitle: 'Course Reading Summary & Key Formulas',
      accent: teal,
      bullets: [
        'Section A: Supply & Demand Elasticity (Microeconomics Review)',
        'Section B: PKU GPA Formula: 4 - 3 * (100 - score)^2 / 1600 (score >= 60)',
        'Section C: Citation Check - GB/T 7714-2015, APA 7th, MLA 9th',
        'Tip: Switch to "PDF to PNG" tab to preview crisp rendered pages and ZIP export.',
      ],
    },
    {
      label: 'Page 3 / 3',
      badge: 'SAMPLE PAGE 3',
      heading: 'Page 3 - PKU OpenBox Sample',
      subtitle: 'Submission Checklist & Appendix',
      accent: crimson,
      bullets: [
        '[x] Combine course handouts into a single tidy PDF before printing.',
        '[x] Split only the required assignment pages from a thick textbook scan.',
        '[x] Fix sideways scanned pages with 90 / 180 / 270 degree rotation.',
        '[x] Export high-DPI PNG slides for GoodNotes, Notability, or WeChat sharing.',
      ],
    },
  ];

  for (const meta of pagesMeta) {
    const page = doc.addPage([595.28, 841.89]); // A4
    const { width, height } = page.getSize();

    // Subtle paper background
    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: paperTint,
    });

    // Top crimson bar
    page.drawRectangle({
      x: 0,
      y: height - 18,
      width,
      height: 18,
      color: meta.accent,
    });

    // White editorial card
    page.drawRectangle({
      x: 48,
      y: 96,
      width: width - 96,
      height: height - 160,
      color: rgb(1, 1, 1),
      borderColor: border,
      borderWidth: 1,
    });

    // Badge
    page.drawRectangle({
      x: 78,
      y: height - 134,
      width: 118,
      height: 24,
      color: meta.accent,
    });
    page.drawText(meta.badge, {
      x: 90,
      y: height - 126,
      size: 10,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    // Page counter top-right
    page.drawText(meta.label, {
      x: width - 138,
      y: height - 126,
      size: 11,
      font: fontBold,
      color: muted,
    });

    // Main title
    page.drawText(meta.heading, {
      x: 78,
      y: height - 188,
      size: 24,
      font: fontBold,
      color: ink,
    });

    // Subtitle
    page.drawText(meta.subtitle, {
      x: 78,
      y: height - 218,
      size: 13,
      font: fontRegular,
      color: muted,
    });

    // Divider line
    page.drawLine({
      start: { x: 78, y: height - 242 },
      end: { x: width - 78, y: height - 242 },
      thickness: 1.5,
      color: meta.accent,
    });

    // Large visual watermark number in the center-right for easy rotation verification
    page.drawText(meta.label.slice(0, 6).toUpperCase(), {
      x: 78,
      y: height - 315,
      size: 46,
      font: fontBold,
      color: rgb(0.94, 0.93, 0.91),
    });

    // Bullet lines
    let cursorY = height - 365;
    for (const line of meta.bullets) {
      page.drawText(line, {
        x: 78,
        y: cursorY,
        size: 11.5,
        font: fontRegular,
        color: ink,
        maxWidth: width - 156,
        lineHeight: 18,
      });
      cursorY -= 44;
    }

    // Footer inside card
    page.drawLine({
      start: { x: 78, y: 152 },
      end: { x: width - 78, y: 152 },
      thickness: 0.75,
      color: border,
    });

    page.drawText(
      'PKU OpenBox - 100% Client-Side Local PDF Workbench (No Server Upload)',
      {
        x: 78,
        y: 126,
        size: 9.5,
        font: fontRegular,
        color: muted,
      },
    );
  }

  return await doc.save();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
