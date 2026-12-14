import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Info,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BuiltInToolId,
  PlatformId,
  ToolActionLink,
  ToolItem,
} from '../types';
import { trackEvent } from '../utils/analytics';
import { ToolIcon } from './ToolCard';

export interface GuideModalProps {
  tool: ToolItem | null;
  onClose: () => void;
  onNavigateTool?: (id: BuiltInToolId) => void;
  onJumpToFakeDoor?: () => void;
}

interface CourseRow {
  id: string;
  courseName: string;
  classNumbers: string;
}

const PLATFORM_LABELS: Record<PlatformId, string> = {
  web: '网页浏览器',
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  ios: 'iOS',
  android: 'Android',
};

const INITIAL_ELECTIVE_ROWS: CourseRow[] = [
  { id: 'sample-1', courseName: '创业思维', classNumbers: '1' },
  { id: 'sample-2', courseName: '社会学导论', classNumbers: '2, 5' },
];

function parseClassNumbers(raw: string): number[] {
  const matches = raw.match(/\d+/g);
  if (!matches) return [];
  const nums = matches
    .map((token) => Number.parseInt(token, 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  return Array.from(new Set(nums)).sort((a, b) => a - b);
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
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

function ActionLinkIcon({ kind }: { kind: ToolActionLink['kind'] }) {
  switch (kind) {
    case 'download':
      return <Download className="h-4 w-4 shrink-0" />;
    case 'script':
      return <FileCode2 className="h-4 w-4 shrink-0" />;
    case 'docs':
      return <BookOpen className="h-4 w-4 shrink-0" />;
    case 'github':
      return <Code2 className="h-4 w-4 shrink-0" />;
    default:
      return <ExternalLink className="h-4 w-4 shrink-0" />;
  }
}

function ElectiveConfigGenerator() {
  const [rows, setRows] = useState<CourseRow[]>(INITIAL_ELECTIVE_ROWS);
  const [copiedMessage, setCopiedMessage] = useState<string | null>(null);

  const generated = useMemo(() => {
    const merged = new Map<string, Set<number>>();
    for (const row of rows) {
      const name = row.courseName.trim();
      const nums = parseClassNumbers(row.classNumbers);
      if (!name || nums.length === 0) continue;
      const existing = merged.get(name) ?? new Set<number>();
      for (const n of nums) {
        existing.add(n);
      }
      merged.set(name, existing);
    }

    const entries = Array.from(merged.entries()).map(([name, numSet]) => ({
      name,
      nums: Array.from(numSet).sort((a, b) => a - b),
    }));

    if (entries.length === 0) {
      return {
        courseCount: 0,
        code: `const allowedCourses = {\n    // 请在上方至少填写一门课程名与数字班号\n};`,
      };
    }

    const bodyLines = entries.map(
      ({ name, nums }) => `    ${JSON.stringify(name)}: [${nums.join(', ')}],`,
    );
    return {
      courseCount: entries.length,
      code: `const allowedCourses = {\n${bodyLines.join('\n')}\n};`,
    };
  }, [rows]);

  const handleRowChange = (
    id: string,
    field: 'courseName' | 'classNumbers',
    value: string,
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
    setCopiedMessage(null);
  };

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        courseName: '',
        classNumbers: '',
      },
    ]);
    setCopiedMessage(null);
  };

  const handleRemoveRow = (id: string) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        return [{ id: prev[0].id, courseName: '', classNumbers: '' }];
      }
      return prev.filter((row) => row.id !== id);
    });
    setCopiedMessage(null);
  };

  const handleResetSamples = () => {
    setRows(INITIAL_ELECTIVE_ROWS);
    setCopiedMessage(null);
  };

  const handleCopy = async () => {
    if (generated.courseCount === 0) return;
    const ok = await copyTextSafe(generated.code);
    trackEvent(
      'config_copy',
      'pku-elective',
      '复制 PKUElectiveHelper 配置',
      { courseCount: generated.courseCount },
    );
    if (ok) {
      setCopiedMessage(
        '已复制！打开篡改猴脚本编辑器，整段替换原来的 const allowedCourses = { ... }; 即可（约第 25 行）',
      );
    } else {
      setCopiedMessage('浏览器限制了自动复制，请手动全选下方代码块复制。');
    }
  };

  return (
    <section className="rounded-2xl border border-pku-border bg-pku-soft/45 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-ink">
              零代码 allowedCourses 配置生成器
            </h3>
            <span className="rounded-full bg-pku px-2 py-0.5 text-[11px] font-semibold text-white">
              文社经管友好 · 免手改 JS
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-secondary">
            填好选课网显示的「课程名」和想蹲的「班号」（支持写多个，如{' '}
            <code className="rounded bg-card px-1 py-0.5 font-mono text-[11px]">
              1, 3
            </code>{' '}
            或{' '}
            <code className="rounded bg-card px-1 py-0.5 font-mono text-[11px]">
              2班
            </code>
            ），下方自动生成脚本可直接粘贴的规范代码。
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetSamples}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-ink-secondary hover:border-border-strong hover:text-ink"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          恢复示例
        </button>
      </div>

      {/* Explicit free-use / skip paid captcha notice */}
      <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-tier-a-border bg-tier-a-soft px-3.5 py-2.5 text-xs text-tier-a">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="m-0 leading-relaxed">
          <strong className="font-semibold">
            过滤无关课与余量醒目高亮 100% 免费：
          </strong>
          脚本源码下方的第三方「一键识图」为付费可选项，新手直接跳过不要充值，照常手动输入验证码就能免费用全部过滤与高亮功能！
        </p>
      </div>

      {/* Editable rows */}
      <div className="mt-4 space-y-2.5">
        {rows.map((row, index) => {
          const parsedNums = parseClassNumbers(row.classNumbers);
          return (
            <div
              key={row.id}
              className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-[1fr_180px_auto] sm:items-center"
            >
              <div>
                <label
                  htmlFor={`elective-course-${row.id}`}
                  className="block text-[11px] font-medium text-ink-muted"
                >
                  目标课程 #{index + 1}（与选课网课程名一致）
                </label>
                <input
                  id={`elective-course-${row.id}`}
                  type="text"
                  value={row.courseName}
                  onChange={(e) =>
                    handleRowChange(row.id, 'courseName', e.target.value)
                  }
                  placeholder="例如：创业思维、社会学导论"
                  className="mt-1 w-full rounded-lg border border-border bg-paper px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-pku focus:bg-card focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`elective-class-${row.id}`}
                  className="flex items-center justify-between text-[11px] font-medium text-ink-muted"
                >
                  <span>班号（支持多班）</span>
                  {parsedNums.length > 0 && (
                    <span className="font-mono text-[10px] text-tier-a">
                      [{parsedNums.join(', ')}]
                    </span>
                  )}
                </label>
                <input
                  id={`elective-class-${row.id}`}
                  type="text"
                  value={row.classNumbers}
                  onChange={(e) =>
                    handleRowChange(row.id, 'classNumbers', e.target.value)
                  }
                  placeholder="如 1 或 2, 5"
                  className="mt-1 w-full rounded-lg border border-border bg-paper px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-pku focus:bg-card focus:outline-none"
                />
              </div>

              <div className="flex justify-end sm:pt-4">
                <button
                  type="button"
                  onClick={() => handleRemoveRow(row.id)}
                  aria-label={`删除第 ${index + 1} 行课程`}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs text-ink-muted transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="sm:hidden">删除</span>
                </button>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleAddRow}
          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-pku-border bg-card px-3.5 py-2 text-xs font-semibold text-pku transition-colors hover:bg-pku-soft"
        >
          <Plus className="h-3.5 w-3.5" />
          添加一门目标课程
        </button>
      </div>

      {/* Live code preview + 1-click Copy */}
      <div className="mt-4 overflow-hidden rounded-xl border border-ink/15 bg-[#1C1917] text-[#FAF9F6]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2 text-xs">
          <span className="font-mono text-stone-300">
            PKUElectiveHelper · allowedCourses（已生成 {generated.courseCount} 门）
          </span>
          <button
            type="button"
            disabled={generated.courseCount === 0}
            onClick={() => {
              void handleCopy();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
              generated.courseCount === 0
                ? 'cursor-not-allowed bg-stone-700 text-stone-400'
                : 'bg-pku text-white hover:bg-pku-hover'
            }`}
          >
            {copiedMessage ? (
              <>
                <Check className="h-3.5 w-3.5" />
                已复制代码
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                一键复制配置代码
              </>
            )}
          </button>
        </div>
        <pre className="m-0 overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-amber-100 sm:text-[13px]">
          <code>{generated.code}</code>
        </pre>
      </div>

      {copiedMessage && (
        <div
          role="status"
          className="mt-3 flex items-center gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft px-3.5 py-2 text-xs font-medium text-tier-a"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{copiedMessage}</span>
        </div>
      )}
    </section>
  );
}

export function GuideModal({
  tool,
  onClose,
  onNavigateTool,
  onJumpToFakeDoor,
}: GuideModalProps) {
  useEffect(() => {
    if (!tool) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [tool, onClose]);

  if (!tool) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-paper shadow-2xl">
        {/* Sticky modal header */}
        <div className="flex items-start justify-between gap-4 border-b border-border bg-card px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-tier-c-border bg-tier-c-soft text-tier-c">
              <ToolIcon name={tool.iconName} className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    tool.scope === 'pku'
                      ? 'border border-pku-border bg-pku-soft text-pku'
                      : 'border border-border bg-paper-subtle text-ink-secondary'
                  }`}
                >
                  {tool.scope === 'pku' ? '北大专属' : '大学生通用'}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    tool.tier === 'B' ? 'pku-badge-b' : 'pku-badge-c'
                  }`}
                >
                  {tool.tierLabel}
                </span>
                {tool.platforms.map((platform) => (
                  <span
                    key={platform}
                    className="rounded-full border border-border bg-paper px-2 py-0.5 text-[11px] text-ink-muted"
                  >
                    {PLATFORM_LABELS[platform]}
                  </span>
                ))}
              </div>

              <h2
                id="guide-modal-title"
                className="mt-1.5 font-serif text-lg font-bold text-ink sm:text-xl"
              >
                {tool.name}
              </h2>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                <a
                  href={tool.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent('external_click', tool.id, 'GitHub 开源仓库', {
                      url: tool.githubUrl,
                    })
                  }
                  className="inline-flex items-center gap-1 font-mono text-ink-secondary hover:text-pku hover:underline"
                >
                  {tool.repoFullName}
                  <ExternalLink className="h-3 w-3" />
                </a>
                <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                  {tool.starsDisplay}
                </span>
                <span>最近提交 {tool.lastCommitDate}</span>
                <span>实测核验 {tool.verifiedDate}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭指南窗口"
            className="rounded-xl border border-border bg-paper p-2 text-ink-muted transition-colors hover:border-border-strong hover:bg-paper-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Pain point + highlights */}
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="m-0 text-sm font-semibold text-ink">
              {tool.tagline}
            </p>
            <p className="mt-2 rounded-xl bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
              <strong className="font-semibold text-ink">为什么推荐：</strong>
              {tool.painPoint}
            </p>
            <ul className="mt-3 space-y-1.5 pl-0 list-none">
              {tool.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-xs leading-relaxed text-ink-secondary"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-tier-a" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-start gap-2 border-t border-border/70 pt-3 text-xs text-ink-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-tier-a" />
              <span>{tool.privacyNote}</span>
            </div>
          </div>

          {/* Verified direct action links */}
          <section>
            <h3 className="text-xs font-bold tracking-wide text-ink-muted uppercase">
              实测可用直达链接（新标签打开）
            </h3>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {tool.links.map((link, idx) => {
                const isPrimary = idx === 0;
                return (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent('external_click', tool.id, link.label, {
                        url: link.url,
                        kind: link.kind,
                      })
                    }
                    className={`group flex flex-col justify-between rounded-xl border px-4 py-3 transition-all ${
                      isPrimary
                        ? 'border-pku bg-pku text-white shadow-xs hover:bg-pku-hover sm:col-span-2'
                        : 'border-border bg-card text-ink hover:border-pku-border hover:bg-pku-soft/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold">
                        <ActionLinkIcon kind={link.kind} />
                        <span>{link.label}</span>
                      </span>
                      <ExternalLink
                        className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                          isPrimary ? 'text-white/90' : 'text-ink-muted'
                        }`}
                      />
                    </div>
                    {link.note && (
                      <span
                        className={`mt-1 text-xs ${
                          isPrimary ? 'text-white/85' : 'text-ink-muted'
                        }`}
                      >
                        {link.note}
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          </section>

          {/* Interactive PKUElectiveHelper Config Generator */}
          {tool.hasConfigGenerator && <ElectiveConfigGenerator />}

          {/* Numbered beginner guide steps */}
          {tool.guideSteps && tool.guideSteps.length > 0 && (
            <section>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">
                  小白照做步骤（共 {tool.guideSteps.length} 步）
                </h3>
                <span className="text-xs text-ink-muted">
                  预计耗时：{tool.timeEstimate}
                </span>
              </div>
              <ol className="mt-3 space-y-3 pl-0 list-none">
                {tool.guideSteps.map((step) => (
                  <li
                    key={step.step}
                    className="flex gap-3.5 rounded-2xl border border-border bg-card p-4"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pku-soft font-serif text-sm font-bold text-pku ring-1 ring-pku-border">
                      {step.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-ink">
                        {step.title}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                        {step.detail}
                      </p>
                      {step.tip && (
                        <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-tier-a-soft px-2.5 py-1 text-[11px] font-medium text-tier-a">
                          <Info className="h-3.5 w-3.5 shrink-0" />
                          小贴士：{step.tip}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Pitfall warnings & info callouts */}
          {tool.pitfalls && tool.pitfalls.length > 0 && (
            <section>
              <h3 className="text-sm font-bold text-ink">避坑提醒</h3>
              <div className="mt-2.5 space-y-2.5">
                {tool.pitfalls.map((pitfall) => {
                  const isWarning = pitfall.severity === 'warning';
                  return (
                    <div
                      key={pitfall.title}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 ${
                        isWarning
                          ? 'border-tier-c-border bg-tier-c-soft text-amber-950'
                          : 'border-border bg-paper-subtle/75 text-ink'
                      }`}
                    >
                      {isWarning ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-tier-c" />
                      ) : (
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" />
                      )}
                      <div className="text-xs leading-relaxed">
                        <p className="m-0 font-bold">{pitfall.title}</p>
                        <p className="mt-1 m-0 text-ink-secondary">
                          {pitfall.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Contextual helpful jump-outs */}
          {tool.id === 'deskcal' && onNavigateTool && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-3 text-xs">
              <span className="font-medium text-tier-a">
                使用 Mac 电脑？免安装直接用本站内置「北大校历课表转 ICS」导出到 Apple 日历。
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateTool('ics');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-tier-a px-3 py-1.5 font-semibold text-white hover:opacity-90"
              >
                打开课表转 ICS
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {tool.id === 'pdf-math-translate' && onJumpToFakeDoor && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-pku-border bg-pku-soft px-4 py-3 text-xs">
              <span className="font-medium text-pku">
                希望下一期上线「免排队、不限页数」的校园专用双语 PDF 翻译？
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onJumpToFakeDoor();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-pku px-3 py-1.5 font-semibold text-white hover:bg-pku-hover"
              >
                去为 v2 投一票
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
