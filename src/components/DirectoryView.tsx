import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Code2,
  ExternalLink,
  Lightbulb,
  Search,
  Star,
  X,
} from 'lucide-react';
import { ALL_25_TOOLS, FEATURED_TOOLS } from '../data/toolsCatalog';
import type {
  BuiltInToolId,
  DirectoryToolItem,
  GuideToolId,
  ToolScope,
  ToolTier,
} from '../types';
import { trackEvent } from '../utils/analytics';

export interface DirectoryViewProps {
  onBackHome: () => void;
  onOpenBuiltIn: (id: BuiltInToolId) => void;
  onOpenGuide: (id: GuideToolId) => void;
}

const BUILTIN_IDS = new Set<string>([
  'gpa',
  'ics',
  'pdf',
  'paper',
  'mindmap',
  'yanyuan-shilu',
  'pku-baoyan',
]);

function isBuiltInToolId(id: string | undefined): id is BuiltInToolId {
  return typeof id === 'string' && BUILTIN_IDS.has(id);
}

export function DirectoryView({
  onBackHome,
  onOpenBuiltIn,
  onOpenGuide,
}: DirectoryViewProps) {
  const [scopeFilter, setScopeFilter] = useState<'all' | ToolScope>('all');
  const [tierFilter, setTierFilter] = useState<'all' | ToolTier>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isProductNoteOpen, setIsProductNoteOpen] = useState(false);

  const scopeCounts = useMemo(() => {
    const pku = ALL_25_TOOLS.filter((t) => t.scope === 'pku').length;
    const general = ALL_25_TOOLS.filter((t) => t.scope === 'general').length;
    return { all: ALL_25_TOOLS.length, pku, general };
  }, []);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ALL_25_TOOLS.filter((item) => {
      if (scopeFilter !== 'all' && item.scope !== scopeFilter) return false;
      if (tierFilter !== 'all' && item.tier !== tierFilter) return false;
      if (!q) return true;
      const haystack = [
        item.name,
        item.repoFullName,
        item.summary,
        item.painPoint,
        item.integrationNote,
        item.tierLabel,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [scopeFilter, tierFilter, searchQuery]);

  const isFiltered =
    scopeFilter !== 'all' ||
    tierFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setScopeFilter('all');
    setTierFilter('all');
    setSearchQuery('');
  };

  const renderPrimaryAction = (tool: DirectoryToolItem) => {
    if (tool.v1Role === 'builtin' && isBuiltInToolId(tool.featuredToolId)) {
      const targetId = tool.featuredToolId;
      return (
        <button
          type="button"
          onClick={() => {
            trackEvent('directory_click', tool.id, tool.name, {
              action: 'builtin',
              targetId,
            });
            onOpenBuiltIn(targetId);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-pku px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-pku-hover"
        >
          打开本站内置版
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      );
    }

    if (tool.v1Role === 'guide' && tool.featuredToolId) {
      const guideId = tool.featuredToolId as GuideToolId;
      return (
        <button
          type="button"
          onClick={() => {
            trackEvent('directory_click', tool.id, tool.name, {
              action: 'guide',
              targetId: guideId,
            });
            onOpenGuide(guideId);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-tier-c-border bg-tier-c-soft px-3.5 py-2 text-xs font-semibold text-tier-c transition-colors hover:bg-amber-100/80"
        >
          <BookOpen className="h-3.5 w-3.5" />
          打开本站小白指南
        </button>
      );
    }

    if (tool.siteUrl) {
      return (
        <a
          href={tool.siteUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent('directory_click', tool.id, tool.name, {
              action: 'site',
              url: tool.siteUrl!,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-3.5 py-2 text-xs font-semibold text-paper transition-colors hover:bg-pku"
        >
          <span>
            {tool.siteLabel ? `新标签打开 (${tool.siteLabel})` : '新标签打开官方网页'}
          </span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      );
    }

    return null;
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Back breadcrumb & Title */}
      <div>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-ink-secondary transition-colors hover:text-pku"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回首页精选 ({FEATURED_TOOLS.length})
        </button>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              全部 {ALL_25_TOOLS.length} 款实测开源工具库
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">
              全部仓库均于{' '}
              <span className="font-mono font-medium text-ink">2026-12-14</span>{' '}
              经 GitHub 实时核验（HTTP 200 · 非归档 · 零虚构项目），涵盖{' '}
              {scopeCounts.pku} 款北大专属与 {scopeCounts.general} 款大学生通用开源神器。
            </p>
          </div>
          <span className="inline-flex self-start rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-ink-secondary sm:self-auto">
            当前显示 {filteredTools.length} / {ALL_25_TOOLS.length} 款
          </span>
        </div>
      </div>

      {/* Collapsible Entrepreneurship Product Note */}
      <div className="mt-5 overflow-hidden rounded-2xl border border-pku-border/80 bg-pku-soft/45">
        <button
          type="button"
          aria-expanded={isProductNoteOpen}
          onClick={() => setIsProductNoteOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-pku-soft/80 sm:px-5"
        >
          <span className="flex items-center gap-2 text-sm font-bold text-pku">
            <Lightbulb className="h-4 w-4 shrink-0" />
            <span>
              产品思考：为什么首页只放 {FEATURED_TOOLS.length} 款，而不是把 {ALL_25_TOOLS.length} 款全堆上去？
            </span>
          </span>
          {isProductNoteOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-pku" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-pku" />
          )}
        </button>

        {isProductNoteOpen && (
          <div className="border-t border-pku-border/60 bg-card/85 px-4 py-4 text-xs leading-relaxed text-ink-secondary sm:px-5">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-border bg-paper p-3.5">
                <p className="m-0 font-bold text-ink">
                  1. 降低非 CS 同学的认知负荷
                </p>
                <p className="mt-1.5 m-0">
                  把 {ALL_25_TOOLS.length} 个仓库一股脑铺满首页会退化成传统书签黄页。首页聚焦「7 款打开即用（含同学共创）+ 6 款避坑引导」，让文社经管同学 5 秒内就能分辨能直接点什么、需要装什么。
                </p>
              </div>
              <div className="rounded-xl border border-border bg-paper p-3.5">
                <p className="m-0 font-bold text-ink">
                  2. 3 天 MVP 的零后端纪律
                </p>
                <p className="mt-1.5 m-0">
                  对需要云服务器/Docker 运维的 B 类项目（如 Stirling-PDF、自建外刊翻译），v1 绝不过早烧时间搭后端，而是先用外链和伪门投票验证真实高频需求。
                </p>
              </div>
              <div className="rounded-xl border border-border bg-paper p-3.5">
                <p className="m-0 font-bold text-ink">
                  3. 让两轮用户验证更有统计区分度
                </p>
                <p className="mt-1.5 m-0">
                  校园早期内测样本量有限，流量聚焦在 {FEATURED_TOOLS.length} 张核心卡片上，才能跑出有统计意义的点击率、完成率与外链转化率，用于《创业思维》两轮迭代决策；其余 14 款宝藏则完整沉淀在此库供按需探索。
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filters bar */}
      <div className="pku-surface mt-5 rounded-2xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {/* Scope filter */}
            <div
              role="group"
              aria-label="按适用范围筛选"
              className="inline-flex rounded-xl border border-border bg-paper p-1"
            >
              {(
                [
                  { id: 'all', label: `全部 ${scopeCounts.all}` },
                  { id: 'pku', label: `北大专属 ${scopeCounts.pku}` },
                  { id: 'general', label: `大学生通用 ${scopeCounts.general}` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScopeFilter(opt.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    scopeFilter === opt.id
                      ? 'bg-pku text-white shadow-2xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Tier filter */}
            <div
              role="group"
              aria-label="按技术分级筛选"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-paper p-1"
            >
              {(
                [
                  { id: 'all', label: '全部分级' },
                  { id: 'A', label: 'A类 纯前端即用' },
                  { id: 'B', label: 'B类 需后端' },
                  { id: 'C', label: 'C类 插件/桌面/模板' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTierFilter(opt.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    tierFilter === opt.id
                      ? 'bg-ink text-paper shadow-2xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search box */}
          <div className="relative w-full lg:w-72">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索仓库名、痛点或关键词..."
              aria-label="在 25 款工具库中搜索"
              className="w-full rounded-xl border border-border bg-paper py-1.5 pr-8 pl-9 text-sm text-ink placeholder:text-ink-muted focus:border-pku focus:bg-card focus:outline-none"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清空搜索"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {isFiltered && (
          <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5 text-xs text-ink-muted">
            <span>
              已筛选出 <strong className="text-ink">{filteredTools.length}</strong> 款开源项目
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-pku hover:underline"
            >
              清空全部筛选
            </button>
          </div>
        )}
      </div>

      {/* 25-tool Directory Grid */}
      {filteredTools.length === 0 ? (
        <div className="pku-surface mt-8 rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-ink">
            没有找到符合当前筛选条件的开源工具
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            试试切换分级筛选，或者清空搜索词浏览全部 25 款实测项目。
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-xl bg-pku px-4 py-2 text-xs font-semibold text-white hover:bg-pku-hover"
          >
            重置筛选
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredTools.map((tool) => {
            const tierBadgeClass =
              tool.tier === 'A'
                ? 'pku-badge-a'
                : tool.tier === 'B'
                  ? 'pku-badge-b'
                  : 'pku-badge-c';

            return (
              <article
                key={tool.id}
                className="pku-surface flex flex-col rounded-2xl p-5"
              >
                {/* Top badges row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-ink-muted">
                      #{String(tool.rank).padStart(2, '0')}
                    </span>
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
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tierBadgeClass}`}
                    >
                      {tool.tierLabel}
                    </span>
                    {tool.v1Role === 'builtin' && (
                      <span className="rounded-full bg-tier-a px-2 py-0.5 text-[11px] font-semibold text-white">
                        本站内置
                      </span>
                    )}
                    {tool.v1Role === 'guide' && (
                      <span className="rounded-full bg-pku px-2 py-0.5 text-[11px] font-semibold text-white">
                        本站指南
                      </span>
                    )}
                  </div>

                  <span className="rounded-md bg-paper-subtle px-2 py-0.5 text-[11px] font-semibold text-ink-secondary">
                    推荐 {tool.rating}
                  </span>
                </div>

                {/* Title */}
                <h2 className="mt-3 text-base font-bold text-ink">
                  {tool.name}
                </h2>

                {/* Verified GitHub provenance */}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                  <a
                    href={tool.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent('directory_click', tool.id, tool.repoFullName, {
                        action: 'github_inline',
                        url: tool.githubUrl,
                      })
                    }
                    className="inline-flex items-center gap-1 font-mono font-medium text-ink-secondary hover:text-pku hover:underline"
                  >
                    {tool.repoFullName}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                    {tool.starsDisplay}
                  </span>
                  <span>提交 {tool.lastCommitDate}</span>
                  <span>核验 {tool.verifiedDate}</span>
                </div>

                {tool.secondaryRepo && (
                  <div className="mt-1 text-[11px] text-ink-muted">
                    配套仓库：
                    <a
                      href={tool.secondaryRepo.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-1 font-mono text-ink-secondary hover:text-pku hover:underline"
                    >
                      {tool.secondaryRepo.repoFullName} (
                      {tool.secondaryRepo.starsDisplay})
                    </a>
                  </div>
                )}

                {/* Early-stage honest badge */}
                {tool.earlyStageWarning && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 self-start rounded-lg border border-tier-c-border bg-tier-c-soft px-2.5 py-1 text-[11px] font-medium text-tier-c">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>早期小众开源项目（Star 较少，建议按说明核对适用范围）</span>
                  </div>
                )}

                {/* Pain point & summary */}
                <div className="mt-3 space-y-1.5 rounded-xl border border-border/80 bg-paper px-3.5 py-2.5 text-xs leading-relaxed">
                  <p className="m-0 text-ink">
                    <strong className="font-semibold text-pku">痛点：</strong>
                    {tool.painPoint}
                  </p>
                  <p className="m-0 text-ink-secondary">{tool.summary}</p>
                </div>

                {/* Integration note */}
                <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
                  <strong className="font-semibold text-ink-secondary">
                    接入说明：
                  </strong>
                  {tool.integrationNote}
                </p>

                {/* Bottom Actions */}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  {renderPrimaryAction(tool)}
                  <a
                    href={tool.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent('directory_click', tool.id, tool.name, {
                        action: 'github',
                        url: tool.githubUrl,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-paper px-3.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    GitHub 仓库
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
