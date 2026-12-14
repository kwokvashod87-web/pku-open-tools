import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookMarked,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  FileCode2,
  Globe,
  Loader2,
  PencilLine,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { BuiltInToolProps } from '../types';
import { trackEvent } from '../utils/analytics';
import {
  CITATION_STYLE_LABELS,
  REFERENCE_TYPE_LABELS,
  SAMPLE_CN_REFERENCE,
  SAMPLE_DOI,
  SAMPLE_EN_BIBTEX,
  fetchReferenceByDoi,
  formatBibliography,
  formatCitation,
  generateReferenceId,
  parseBibtex,
} from './study/citationEngine';
import type {
  CitationStyle,
  ReferenceEntry,
  ReferenceType,
} from './study/citationEngine';
import {
  DEFAULT_TYPOGRAPHY_OPTIONS,
  SAMPLE_MESSY_ABSTRACT,
  fixTypography,
} from './study/typographyEngine';
import type { TypographyOptions } from './study/typographyEngine';

type PaperTabId = 'citation' | 'typography';
type CitationInputMode = 'doi' | 'bibtex' | 'manual';

interface ManualFormState {
  type: ReferenceType;
  authorsText: string;
  title: string;
  containerTitle: string;
  publisher: string;
  publishPlace: string;
  year: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  url: string;
  accessDate: string;
}

const EMPTY_MANUAL_FORM: ManualFormState = {
  type: 'journal',
  authorsText: '',
  title: '',
  containerTitle: '',
  publisher: '',
  publishPlace: '',
  year: '',
  volume: '',
  issue: '',
  pages: '',
  doi: '',
  url: '',
  accessDate: '',
};

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function parseManualAuthors(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  // Prefer newline / semicolon / Chinese pause mark / " and " split so "Smith, John" stays intact
  if (/[\n;；、]|\s+and\s+/i.test(trimmed)) {
    return trimmed
      .split(/(?:[\n;；、]+|\s+and\s+)/i)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  // If purely CJK names separated by commas
  if (/[\u4E00-\u9FFF]/.test(trimmed) && /[,，]/.test(trimmed)) {
    return trimmed
      .split(/[,，]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [trimmed];
}

export function PaperRescueTool({ onBack }: BuiltInToolProps) {
  const [activeTab, setActiveTab] = useState<PaperTabId>('citation');

  // ==================== TAB 1: CITATION STATE ====================
  const [inputMode, setInputMode] = useState<CitationInputMode>('doi');
  const [style, setStyle] = useState<CitationStyle>('gbt-numeric');
  const [includeDoiOrUrl, setIncludeDoiOrUrl] = useState<boolean>(false);

  const [doiInput, setDoiInput] = useState<string>('');
  const [doiLoading, setDoiLoading] = useState<boolean>(false);
  const [bibtexInput, setBibtexInput] = useState<string>('');
  const [manualForm, setManualForm] = useState<ManualFormState>(EMPTY_MANUAL_FORM);

  const [entries, setEntries] = useState<ReferenceEntry[]>([]);
  const [citationNotice, setCitationNotice] = useState<string | null>(null);
  const [citationError, setCitationError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // ==================== TAB 2: TYPOGRAPHY STATE ====================
  const [typoInput, setTypoInput] = useState<string>('');
  const [typoOptions, setTypoOptions] = useState<TypographyOptions>(
    DEFAULT_TYPOGRAPHY_OPTIONS,
  );
  const [typoViewMode, setTypoViewMode] = useState<'diff' | 'clean'>('diff');
  const [typoCopied, setTypoCopied] = useState<boolean>(false);

  const flashCopied = (key: string) => {
    setCopiedId(key);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  // Citation handlers
  const handleFetchDoi = async () => {
    setCitationError(null);
    setCitationNotice(null);
    setDoiLoading(true);
    try {
      const entry = await fetchReferenceByDoi(doiInput);
      setEntries((prev) => [...prev, entry]);
      setCitationNotice(`已从 Crossref 拉取《${entry.title}》并加入参考文献列表。`);
      setDoiInput('');
    } catch (err) {
      setCitationError(err instanceof Error ? err.message : '拉取 DOI 失败。');
    } finally {
      setDoiLoading(false);
    }
  };

  const handleParseBibtex = () => {
    setCitationError(null);
    setCitationNotice(null);
    const parsed = parseBibtex(bibtexInput);
    if (parsed.length === 0) {
      setCitationError(
        '未解析到有效的 BibTeX 条目，请检查是否包含完整的 @article{...} / @book{...} 格式。',
      );
      return;
    }
    setEntries((prev) => [...prev, ...parsed]);
    setCitationNotice(`成功解析 ${parsed.length} 条 BibTeX 文献并加入列表。`);
  };

  const handleAddManual = () => {
    setCitationError(null);
    setCitationNotice(null);
    if (!manualForm.title.trim()) {
      setCitationError('请至少填写“文献题名”再加入列表。');
      return;
    }
    const entry: ReferenceEntry = {
      id: generateReferenceId(),
      type: manualForm.type,
      authors: parseManualAuthors(manualForm.authorsText),
      title: manualForm.title.trim(),
      containerTitle: manualForm.containerTitle.trim() || undefined,
      publisher: manualForm.publisher.trim() || undefined,
      publishPlace: manualForm.publishPlace.trim() || undefined,
      year: manualForm.year.trim(),
      volume: manualForm.volume.trim() || undefined,
      issue: manualForm.issue.trim() || undefined,
      pages: manualForm.pages.trim() || undefined,
      doi: manualForm.doi.trim() || undefined,
      url: manualForm.url.trim() || undefined,
      accessDate: manualForm.accessDate.trim() || undefined,
    };
    setEntries((prev) => [...prev, entry]);
    setManualForm(EMPTY_MANUAL_FORM);
    setCitationNotice(`已将《${entry.title}》加入参考文献列表。`);
  };

  const handleLoadCnSample = () => {
    setCitationError(null);
    setInputMode('manual');
    setManualForm({
      type: SAMPLE_CN_REFERENCE.type,
      authorsText: SAMPLE_CN_REFERENCE.authors.join('、'),
      title: SAMPLE_CN_REFERENCE.title,
      containerTitle: SAMPLE_CN_REFERENCE.containerTitle ?? '',
      publisher: SAMPLE_CN_REFERENCE.publisher ?? '',
      publishPlace: SAMPLE_CN_REFERENCE.publishPlace ?? '',
      year: SAMPLE_CN_REFERENCE.year,
      volume: SAMPLE_CN_REFERENCE.volume ?? '',
      issue: SAMPLE_CN_REFERENCE.issue ?? '',
      pages: SAMPLE_CN_REFERENCE.pages ?? '',
      doi: SAMPLE_CN_REFERENCE.doi ?? '',
      url: SAMPLE_CN_REFERENCE.url ?? '',
      accessDate: '',
    });
    setCitationNotice('已填入中文社科期刊示例（含 4 位作者以演示 GB/T 7714 自动加“等”），点击“加入文献列表”即可生成。');
  };

  const handleLoadMixedSamplesDirectly = () => {
    setCitationError(null);
    const bibSamples = parseBibtex(SAMPLE_EN_BIBTEX);
    const cnCopy: ReferenceEntry = {
      ...SAMPLE_CN_REFERENCE,
      id: generateReferenceId(),
    };
    setEntries((prev) => [...prev, cnCopy, ...bibSamples]);
    setCitationNotice(
      '已一键填入 3 条中英文混合示例文献（含中文 4 作者“等”与英文 5 作者“et al”），可直接切换国标/APA/MLA 预览！',
    );
  };

  const moveEntry = (idx: number, delta: -1 | 1) => {
    setEntries((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeEntry = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const fullBibliographyText = useMemo(
    () => formatBibliography(entries, style, { includeDoiOrUrl }),
    [entries, style, includeDoiOrUrl],
  );

  const handleCopySingle = async (entry: ReferenceEntry, idx: number) => {
    const formatted = formatCitation(entry, style, {
      index: style === 'gbt-numeric' ? idx + 1 : undefined,
      includeDoiOrUrl,
    });
    const ok = await copyTextToClipboard(formatted);
    if (ok) {
      flashCopied(entry.id);
      trackEvent('tool_complete', 'paper', '复制单条参考文献', {
        action: 'copy_single_citation',
        style,
      });
    }
  };

  const handleCopyAllBibliography = async () => {
    if (!fullBibliographyText) return;
    const ok = await copyTextToClipboard(fullBibliographyText);
    if (ok) {
      flashCopied('all');
      trackEvent('tool_complete', 'paper', '复制完整参考文献列表', {
        action: 'copy_all_citations',
        style,
        count: entries.length,
      });
    }
  };

  // Typography computation
  const typoResult = useMemo(
    () => fixTypography(typoInput, typoOptions),
    [typoInput, typoOptions],
  );

  const handleCopyCleanedText = async () => {
    if (!typoResult.cleaned) return;
    const ok = await copyTextToClipboard(typoResult.cleaned);
    if (ok) {
      setTypoCopied(true);
      trackEvent('tool_complete', 'paper', '复制排版纠错后正文', {
        action: 'copy_typography',
        fixes: typoResult.counts.total,
        cjkChars: typoResult.stats.cjkChars,
      });
      window.setTimeout(() => setTypoCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pku-surface rounded-2xl p-6 sm:p-7">
        <div className="space-y-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition hover:text-pku"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回未名工具箱首页
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium pku-badge-a">
              <BookOpenCheck className="h-3.5 w-3.5" />
              A 类 · 浏览器即点即用
            </span>
            <span className="rounded-full border border-border bg-paper px-3 py-1 text-xs text-ink-secondary">
              排版纠错与字数统计 100% 本地离线完成 · DOI 查询直连 Crossref 开放接口
            </span>
          </div>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            论文交稿急救台
          </h1>
          <p className="max-w-2xl text-sm text-ink-secondary">
            专为期末课程论文交稿前 10 分钟设计：一键出 GB/T 7714-2015 国标参考文献，顺手过一遍中英混排空格、标点纠错与精准字数统计。
          </p>
        </div>

        <div className="pku-editorial-rule my-5" />

        {/* Two Main Mode Tabs */}
        <div
          role="tablist"
          aria-label="论文急救功能切换"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'citation'}
            onClick={() => setActiveTab('citation')}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-left transition ${
              activeTab === 'citation'
                ? 'border-pku bg-pku-soft/70 shadow-xs'
                : 'border-border bg-paper/70 hover:border-border-strong hover:bg-white'
            }`}
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                activeTab === 'citation'
                  ? 'bg-pku text-white'
                  : 'bg-paper-subtle text-ink-secondary'
              }`}
            >
              <BookMarked className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-ink">国标参考文献一键生成</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                DOI 拉取 / BibTeX 解析 / 手动录入 → GB/T 7714、APA 7、MLA 9
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'typography'}
            onClick={() => setActiveTab('typography')}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-left transition ${
              activeTab === 'typography'
                ? 'border-pku bg-pku-soft/70 shadow-xs'
                : 'border-border bg-paper/70 hover:border-border-strong hover:bg-white'
            }`}
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                activeTab === 'typography'
                  ? 'bg-pku text-white'
                  : 'bg-paper-subtle text-ink-secondary'
              }`}
            >
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-ink">中英混排一键纠错 + 学术字数统计</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                中英/数字加空格、误用半角标点修复、PDF 断行清理与改动对比高亮
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: CITATION GENERATOR                                         */}
      {/* ================================================================= */}
      {activeTab === 'citation' && (
        <div className="space-y-6">
          {/* Input Workbench */}
          <section className="pku-surface rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-border bg-paper p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('doi');
                    setCitationError(null);
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    inputMode === 'doi'
                      ? 'bg-white font-semibold text-pku shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  DOI 实时拉取
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('bibtex');
                    setCitationError(null);
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    inputMode === 'bibtex'
                      ? 'bg-white font-semibold text-pku shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  粘贴 BibTeX
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('manual');
                    setCitationError(null);
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    inputMode === 'manual'
                      ? 'bg-white font-semibold text-pku shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <PencilLine className="h-3.5 w-3.5" />
                  极简手动填写
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadMixedSamplesDirectly}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-pku-border bg-pku-soft px-3.5 py-1.5 text-xs font-semibold text-pku transition hover:bg-pku hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  一键填入中英文示例文献
                </button>
              </div>
            </div>

            {citationError && (
              <div className="flex items-start gap-2 rounded-xl border border-pku-border bg-pku-soft px-4 py-3 text-xs text-pku">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{citationError}</span>
              </div>
            )}
            {citationNotice && !citationError && (
              <div className="flex items-start gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-3 text-xs text-tier-a">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{citationNotice}</span>
              </div>
            )}

            {/* MODE A: DOI */}
            {inputMode === 'doi' && (
              <div className="space-y-3">
                <label className="block text-sm font-semibold text-ink" htmlFor="doi-input">
                  输入外文论文 DOI 号（支持直接粘贴 https://doi.org/... 链接）
                </label>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    id="doi-input"
                    type="text"
                    value={doiInput}
                    onChange={(e) => setDoiInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && doiInput.trim() && !doiLoading) {
                        void handleFetchDoi();
                      }
                    }}
                    placeholder="例如：10.1038/nature12373 或 https://doi.org/10.1126/science.1234567"
                    className="flex-1 rounded-xl border border-border-strong bg-white px-4 py-2.5 font-mono text-sm text-ink focus:border-pku focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleFetchDoi()}
                    disabled={!doiInput.trim() || doiLoading}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-pku px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {doiLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        查询中...
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        拉取并加入列表
                      </>
                    )}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  <span>试试真实外刊 DOI：</span>
                  <button
                    type="button"
                    onClick={() => setDoiInput(SAMPLE_DOI)}
                    className="cursor-pointer rounded-full border border-border bg-paper px-3 py-1 font-mono text-ink-secondary hover:border-pku hover:text-pku"
                  >
                    填入 {SAMPLE_DOI}
                  </button>
                  <span className="text-[11px]">
                    （中文知网文献若无 Crossref DOI，建议切到「粘贴 BibTeX」直接导入）
                  </span>
                </div>
              </div>
            )}

            {/* MODE B: BIBTEX */}
            {inputMode === 'bibtex' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-ink" htmlFor="bibtex-textarea">
                    粘贴来自 Google Scholar / 知网 CNKI / Zotero 的 BibTeX（支持一次粘贴多条）
                  </label>
                  <button
                    type="button"
                    onClick={() => setBibtexInput(SAMPLE_EN_BIBTEX)}
                    className="cursor-pointer rounded-full border border-border bg-paper px-3 py-1 text-xs font-medium text-ink-secondary hover:border-pku hover:text-pku"
                  >
                    填入中英文 BibTeX 示例
                  </button>
                </div>
                <textarea
                  id="bibtex-textarea"
                  rows={7}
                  value={bibtexInput}
                  onChange={(e) => setBibtexInput(e.target.value)}
                  placeholder="@article{key2025,&#10;  title={论文题名},&#10;  author={张三 and 李四},&#10;  journal={期刊名},&#10;  year={2025},&#10;  volume={12},&#10;  number={3},&#10;  pages={10--25}&#10;}"
                  className="w-full rounded-xl border border-border-strong bg-white p-3.5 font-mono text-xs leading-relaxed text-ink focus:border-pku focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleParseBibtex}
                    disabled={!bibtexInput.trim()}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-pku px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    解析并批量加入列表
                  </button>
                </div>
              </div>
            )}

            {/* MODE C: MANUAL FORM */}
            {inputMode === 'manual' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    填好关键项即可自动拼接规范标点（留空项自动省略，不会出现多余逗号）
                  </p>
                  <button
                    type="button"
                    onClick={handleLoadCnSample}
                    className="cursor-pointer rounded-full border border-border bg-paper px-3 py-1 text-xs font-medium text-ink-secondary hover:border-pku hover:text-pku"
                  >
                    填入中文社科期刊示例
                  </button>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      文献类型
                    </label>
                    <select
                      value={manualForm.type}
                      onChange={(e) =>
                        setManualForm((prev) => ({
                          ...prev,
                          type: e.target.value as ReferenceType,
                        }))
                      }
                      className="w-full rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                    >
                      {(Object.keys(REFERENCE_TYPE_LABELS) as ReferenceType[]).map((t) => (
                        <option key={t} value={t}>
                          {REFERENCE_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      作者（多位中文作者用顿号/分号隔开；英文作者用分号或 and 隔开）
                    </label>
                    <input
                      type="text"
                      value={manualForm.authorsText}
                      onChange={(e) =>
                        setManualForm((prev) => ({ ...prev, authorsText: e.target.value }))
                      }
                      placeholder="例如：张静、李明、陈晓峰 或 Smith, John; Doe, Jane"
                      className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      文献题名 / 书名 *
                    </label>
                    <input
                      type="text"
                      value={manualForm.title}
                      onChange={(e) =>
                        setManualForm((prev) => ({ ...prev, title: e.target.value }))
                      }
                      placeholder="输入论文或专著标题"
                      className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      {manualForm.type === 'book'
                        ? '出版社'
                        : manualForm.type === 'thesis'
                          ? '学位授予单位'
                          : manualForm.type === 'conference'
                            ? '会议录名称'
                            : manualForm.type === 'web'
                              ? '网站名称'
                              : '期刊名称'}
                    </label>
                    <input
                      type="text"
                      value={
                        manualForm.type === 'book' || manualForm.type === 'thesis'
                          ? manualForm.publisher
                          : manualForm.containerTitle
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setManualForm((prev) =>
                          prev.type === 'book' || prev.type === 'thesis'
                            ? { ...prev, publisher: val }
                            : { ...prev, containerTitle: val },
                        );
                      }}
                      placeholder={
                        manualForm.type === 'book'
                          ? '例如：北京大学出版社'
                          : manualForm.type === 'thesis'
                            ? '例如：北京大学'
                            : '例如：社会学研究 / Nature'
                      }
                      className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      出版年份
                    </label>
                    <input
                      type="text"
                      value={manualForm.year}
                      onChange={(e) =>
                        setManualForm((prev) => ({ ...prev, year: e.target.value }))
                      }
                      placeholder="例如：2025"
                      className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                    />
                  </div>

                  {manualForm.type === 'book' ||
                  manualForm.type === 'thesis' ||
                  manualForm.type === 'conference' ? (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink-secondary">
                        出版地 / 保存地（选填）
                      </label>
                      <input
                        type="text"
                        value={manualForm.publishPlace}
                        onChange={(e) =>
                          setManualForm((prev) => ({ ...prev, publishPlace: e.target.value }))
                        }
                        placeholder="例如：北京"
                        className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-ink-secondary">
                          卷 (Volume)
                        </label>
                        <input
                          type="text"
                          value={manualForm.volume}
                          onChange={(e) =>
                            setManualForm((prev) => ({ ...prev, volume: e.target.value }))
                          }
                          placeholder="如 40"
                          className="w-full rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-ink-secondary">
                          期 (Issue)
                        </label>
                        <input
                          type="text"
                          value={manualForm.issue}
                          onChange={(e) =>
                            setManualForm((prev) => ({ ...prev, issue: e.target.value }))
                          }
                          placeholder="如 3"
                          className="w-full rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      起止页码（选填）
                    </label>
                    <input
                      type="text"
                      value={manualForm.pages}
                      onChange={(e) =>
                        setManualForm((prev) => ({ ...prev, pages: e.target.value }))
                      }
                      placeholder="例如：45-68"
                      className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      DOI（选填）
                    </label>
                    <input
                      type="text"
                      value={manualForm.doi}
                      onChange={(e) =>
                        setManualForm((prev) => ({ ...prev, doi: e.target.value }))
                      }
                      placeholder="10.xxxx/..."
                      className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      {manualForm.type === 'web' ? '网页 URL *' : '网页链接（选填）'}
                    </label>
                    <input
                      type="text"
                      value={manualForm.url}
                      onChange={(e) =>
                        setManualForm((prev) => ({ ...prev, url: e.target.value }))
                      }
                      placeholder="https://..."
                      className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 text-sm text-ink focus:border-pku focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddManual}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-pku px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-pku-hover"
                  >
                    <Plus className="h-4 w-4" />
                    加入参考文献列表
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Formatted Bibliography Output */}
          <section className="pku-surface rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">
                  已生成的参考文献列表（{entries.length} 条）
                </h2>
                <p className="text-xs text-ink-muted">
                  中文超 3 位作者自动标「等」，英文超 3 位作者自动标「et al」，可随时切换格式。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-paper px-3 py-1.5 text-xs text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={includeDoiOrUrl}
                    onChange={(e) => setIncludeDoiOrUrl(e.target.checked)}
                    className="accent-pku"
                  />
                  附带 DOI / 链接
                </label>

                {entries.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopyAllBibliography()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-pku px-4 py-2 text-xs font-semibold text-white transition hover:bg-pku-hover"
                    >
                      {copiedId === 'all' ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          已复制全部
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="h-3.5 w-3.5" />
                          一键复制完整文献表
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntries([])}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-border bg-white px-3 py-2 text-xs text-ink-muted hover:border-pku-border hover:text-pku"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      清空
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Style Selector Pills */}
            <div className="flex flex-wrap gap-2">
              {(Object.keys(CITATION_STYLE_LABELS) as CitationStyle[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStyle(s)}
                  className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    style === s
                      ? 'border-pku bg-pku text-white'
                      : 'border-border bg-paper text-ink-secondary hover:border-border-strong hover:text-ink'
                  }`}
                >
                  {CITATION_STYLE_LABELS[s]}
                </button>
              ))}
            </div>

            {entries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border-strong bg-paper px-5 py-10 text-center">
                <p className="text-sm font-medium text-ink-secondary">
                  参考文献列表暂时为空
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  你可以在上方输入 DOI、粘贴 BibTeX，或直接点击右上角「一键填入中英文示例文献」立即预览效果。
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {entries.map((entry, idx) => {
                  const formatted = formatCitation(entry, style, {
                    index: style === 'gbt-numeric' ? idx + 1 : undefined,
                    includeDoiOrUrl,
                  });
                  return (
                    <div
                      key={entry.id}
                      className="group rounded-xl border border-border bg-paper/60 p-4 transition hover:border-border-strong hover:bg-white"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <p className="font-serif text-sm leading-relaxed text-ink select-all">
                          {formatted}
                        </p>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleCopySingle(entry, idx)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium text-ink-secondary transition hover:border-pku hover:text-pku"
                          >
                            {copiedId === entry.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-tier-a" />
                                已复制
                              </>
                            ) : (
                              <>
                                <ClipboardCopy className="h-3.5 w-3.5" />
                                复制
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => moveEntry(idx, -1)}
                            disabled={idx === 0}
                            aria-label="上移文献"
                            className="rounded-lg border border-border bg-white p-1.5 text-ink-secondary hover:bg-paper-subtle disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveEntry(idx, 1)}
                            disabled={idx === entries.length - 1}
                            aria-label="下移文献"
                            className="rounded-lg border border-border bg-white p-1.5 text-ink-secondary hover:bg-paper-subtle disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeEntry(entry.id)}
                            aria-label="删除文献"
                            className="rounded-lg border border-border bg-white p-1.5 text-ink-muted hover:border-pku-border hover:text-pku"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Long-Paper Zotero Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-tier-c-border bg-tier-c-soft px-5 py-3.5 text-xs text-tier-c">
            <span>
              💡 长论文引用 20 篇以上？推荐看全部工具库里的 Zotero +{' '}
              <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px]">
                zotero-chinese/styles
              </code>{' '}
              5 分钟小白指南，可在 Word 中自动联动正文序号。
            </span>
            <div className="flex items-center gap-3">
              <a
                href="#/directory"
                className="font-semibold underline underline-offset-2 hover:opacity-80"
              >
                前往全部工具库
              </a>
              <a
                href="https://github.com/zotero-chinese/styles"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:opacity-80"
              >
                查看中文国标样式库
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: TYPOGRAPHY FIXER & WORD STATS                              */}
      {/* ================================================================= */}
      {activeTab === 'typography' && (
        <div className="space-y-6">
          {/* Options & Sample Toolbar */}
          <section className="pku-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">排版规则开关</h2>
                <p className="text-xs text-ink-muted">
                  参考{' '}
                  <a
                    href="https://github.com/huacnlee/autocorrect"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-border-strong underline-offset-2 hover:text-pku"
                  >
                    huacnlee/autocorrect
                  </a>{' '}
                  规范，自动保护小数（3.14）、时间（08:30）、URL、DOI 与纯英文引文。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTypoInput(SAMPLE_MESSY_ABSTRACT)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-pku-border bg-pku-soft px-3.5 py-2 text-xs font-semibold text-pku transition hover:bg-pku hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                填入一段含典型排版毛病的论文摘要
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-paper/70 p-3 text-xs hover:border-border-strong">
                <input
                  type="checkbox"
                  checked={typoOptions.spaceBetweenCjkAndLatin}
                  onChange={(e) =>
                    setTypoOptions((prev) => ({
                      ...prev,
                      spaceBetweenCjkAndLatin: e.target.checked,
                    }))
                  }
                  className="mt-0.5 accent-pku"
                />
                <span>
                  <strong className="block text-ink">中英文间自动加空格</strong>
                  <span className="text-ink-muted">例如「非CS专业」→「非 CS 专业」</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-paper/70 p-3 text-xs hover:border-border-strong">
                <input
                  type="checkbox"
                  checked={typoOptions.spaceBetweenCjkAndNumber}
                  onChange={(e) =>
                    setTypoOptions((prev) => ({
                      ...prev,
                      spaceBetweenCjkAndNumber: e.target.checked,
                    }))
                  }
                  className="mt-0.5 accent-pku"
                />
                <span>
                  <strong className="block text-ink">中文与数字间自动加空格</strong>
                  <span className="text-ink-muted">
                    文史哲同学如偏好「2026年」不加空格可随时取消勾选
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-paper/70 p-3 text-xs hover:border-border-strong">
                <input
                  type="checkbox"
                  checked={typoOptions.fixChinesePunctuation}
                  onChange={(e) =>
                    setTypoOptions((prev) => ({
                      ...prev,
                      fixChinesePunctuation: e.target.checked,
                    }))
                  }
                  className="mt-0.5 accent-pku"
                />
                <span>
                  <strong className="block text-ink">
                    修正中文语境误用半角标点 (, ; : ? ! ( ))
                  </strong>
                  <span className="text-ink-muted">
                    智能跳过 3.14、08:30、https:// 链接、DOI 与英文完整句子
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-paper/70 p-3 text-xs hover:border-border-strong">
                <input
                  type="checkbox"
                  checked={typoOptions.normalizeWhitespace}
                  onChange={(e) =>
                    setTypoOptions((prev) => ({
                      ...prev,
                      normalizeWhitespace: e.target.checked,
                    }))
                  }
                  className="mt-0.5 accent-pku"
                />
                <span>
                  <strong className="block text-ink">
                    合并 PDF 复制产生的多余换行与连续空格
                  </strong>
                  <span className="text-ink-muted">
                    保留正常段落和列表，清理段内意外断行和连续空格
                  </span>
                </span>
              </label>
            </div>
          </section>

          {/* Academic Word Stats Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              { label: '中文汉字数', value: typoResult.stats.cjkChars, accent: true },
              { label: '英文单词数', value: typoResult.stats.englishWords },
              { label: '数字块数', value: typoResult.stats.numberBlocks },
              { label: '不含标点净字数', value: typoResult.stats.netCharsNoPunct, accent: true },
              { label: '含标点总字符', value: typoResult.stats.totalCharsWithPunct },
              { label: '段落数', value: typoResult.stats.paragraphs },
              {
                label: '预估阅读时间',
                value:
                  typoResult.stats.estimatedReadMinutes === 0
                    ? '0 分钟'
                    : `约 ${typoResult.stats.estimatedReadMinutes} 分钟`,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="pku-surface rounded-xl px-3.5 py-3 text-center"
              >
                <p
                  className={`font-mono text-lg font-bold ${
                    stat.accent ? 'text-pku' : 'text-ink'
                  }`}
                >
                  {stat.value}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">{stat.label}</p>
              </div>
            ))}
          </div>

          {/* Dual Pane Editor & Diff Preview */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Input */}
            <div className="pku-surface flex flex-col rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">原文粘贴区</h3>
                {typoInput && (
                  <button
                    type="button"
                    onClick={() => setTypoInput('')}
                    className="cursor-pointer text-xs text-ink-muted hover:text-pku"
                  >
                    清空原文
                  </button>
                )}
              </div>
              <textarea
                rows={12}
                value={typoInput}
                onChange={(e) => setTypoInput(e.target.value)}
                placeholder="把论文摘要、正文或从 PDF 复制过来的段落粘贴到这里，右侧会实时给出纠错结果、改动高亮与字数统计..."
                className="min-h-[260px] flex-1 resize-y rounded-xl border border-border-strong bg-paper/40 p-3.5 text-sm leading-relaxed text-ink focus:border-pku focus:bg-white focus:outline-none"
              />
            </div>

            {/* Output + Diff Preview */}
            <div className="pku-surface flex flex-col rounded-2xl p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-ink">
                    纠错结果
                  </h3>
                  <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold pku-badge-a">
                    共修正 {typoResult.counts.total} 处
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-lg border border-border bg-paper p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setTypoViewMode('diff')}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                        typoViewMode === 'diff'
                          ? 'bg-white text-pku shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      改动高亮
                    </button>
                    <button
                      type="button"
                      onClick={() => setTypoViewMode('clean')}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                        typoViewMode === 'clean'
                          ? 'bg-white text-pku shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      纯净正文
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyCleanedText()}
                    disabled={!typoResult.cleaned}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-pku px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {typoCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        已复制
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        一键复制纠错后正文
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Fix Breakdown Chips */}
              <div className="mb-3 flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-md bg-paper-subtle px-2 py-0.5 text-ink-secondary">
                  中英空格：<strong>{typoResult.counts.cjkLatinSpaces}</strong>
                </span>
                <span className="rounded-md bg-paper-subtle px-2 py-0.5 text-ink-secondary">
                  中数空格：<strong>{typoResult.counts.cjkNumberSpaces}</strong>
                </span>
                <span className="rounded-md bg-paper-subtle px-2 py-0.5 text-ink-secondary">
                  标点修正：<strong>{typoResult.counts.punctuationFixes}</strong>
                </span>
                <span className="rounded-md bg-paper-subtle px-2 py-0.5 text-ink-secondary">
                  换行/空格清理：<strong>{typoResult.counts.whitespaceFixes}</strong>
                </span>
              </div>

              {!typoInput ? (
                <div className="flex min-h-[240px] flex-1 items-center justify-center rounded-xl border border-dashed border-border bg-paper/60 p-6 text-center text-xs text-ink-muted">
                  在左侧粘贴论文段落，或点右上角「填入一段含典型排版毛病的论文摘要」查看实时高亮对比。
                </div>
              ) : typoViewMode === 'diff' ? (
                <div className="min-h-[240px] flex-1 overflow-auto whitespace-pre-wrap rounded-xl border border-border bg-paper/40 p-3.5 text-sm leading-relaxed text-ink">
                  {typoResult.segments.map((seg, idx) => {
                    if (seg.type === 'same') {
                      return <span key={idx}>{seg.text}</span>;
                    }
                    if (seg.type === 'removed') {
                      return (
                        <del
                          key={idx}
                          className="mx-0.5 rounded bg-pku-soft px-0.5 text-pku line-through decoration-pku/60"
                          title="原文本（已修正）"
                        >
                          {seg.text === '\n' ? '↵' : seg.text}
                        </del>
                      );
                    }
                    return (
                      <ins
                        key={idx}
                        className="mx-0.5 rounded bg-tier-a-soft px-0.5 font-medium text-tier-a no-underline ring-1 ring-tier-a-border"
                        title="修正后新增/替换内容"
                      >
                        {seg.text === ' ' ? '␣' : seg.text}
                      </ins>
                    );
                  })}
                </div>
              ) : (
                <textarea
                  readOnly
                  rows={12}
                  value={typoResult.cleaned}
                  className="min-h-[240px] flex-1 resize-y rounded-xl border border-border bg-white p-3.5 text-sm leading-relaxed text-ink focus:outline-none"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
