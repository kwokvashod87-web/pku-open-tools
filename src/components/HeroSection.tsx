import { Search, X } from 'lucide-react';
import { SCENARIO_FILTERS } from '../data/toolsCatalog';
import type { ScenarioFilter } from '../types';

export interface HeroSectionProps {
  activeScenario: ScenarioFilter;
  searchQuery: string;
  matchCount: number;
  totalCount: number;
  onScenarioChange: (scenario: ScenarioFilter) => void;
  onSearchChange: (query: string) => void;
  onClearFilters: () => void;
}

export function HeroSection({
  activeScenario,
  searchQuery,
  matchCount,
  totalCount,
  onScenarioChange,
  onSearchChange,
  onClearFilters,
}: HeroSectionProps) {
  const currentScenarioMeta = SCENARIO_FILTERS.find(
    (item) => item.id === activeScenario,
  );
  const isFiltered = activeScenario !== 'all' || searchQuery.trim().length > 0;

  return (
    <section className="relative overflow-hidden border-b border-border/80 bg-gradient-to-b from-card via-paper to-paper">
      {/* Subtle decorative crimson editorial accent line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-pku via-pku-hover/70 to-transparent"
      />

      <div className="mx-auto max-w-6xl px-4 pt-8 pb-7 sm:px-6 sm:pt-11 sm:pb-9">
        {/* Eyebrow tag */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-pku-border bg-pku-soft px-3 py-1 font-medium text-pku">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-pku"
            />
            2026–2027 期末周 &amp; 选课季实测收录
          </span>
          <span className="text-ink-muted">
            专为文社经管与非 CS 北大同学整理的开源工具台
          </span>
        </div>

        {/* Main editorial headline */}
        <h1 className="mt-4 max-w-4xl font-serif text-2xl leading-snug font-bold tracking-tight text-ink sm:text-4xl sm:leading-tight">
          把 GitHub 上好用的校园开源工具，变成北大同学打开网页就能用的工具箱
        </h1>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-secondary sm:text-base">
          不用啃全英文 README，不用配 Python / Node 环境。高频刚需做成网页即开即用，高口碑插件与桌面软件配齐中文避坑步骤与配置生成器。
        </p>

        {/* 3 concise zero-barrier trust pills */}
        <div className="mt-5 flex flex-wrap gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-ink shadow-2xs sm:text-[13px]">
            <span>🔒 零校园账密提交</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-tier-a-border bg-tier-a-soft px-3.5 py-1.5 text-xs font-medium text-tier-a shadow-2xs sm:text-[13px]">
            <span>⚡ 浏览器本地运行，文件不上传</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-tier-c-border bg-tier-c-soft px-3.5 py-1.5 text-xs font-medium text-tier-c shadow-2xs sm:text-[13px]">
            <span>📖 专治英文 README 与配环境劝退</span>
          </div>
        </div>

        {/* Scenario filter bar + plain-language instant search */}
        <div className="pku-surface mt-6 rounded-2xl p-3 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Scenario pills */}
            <div
              role="tablist"
              aria-label="按校园场景筛选"
              className="flex flex-wrap items-center gap-1.5"
            >
              {SCENARIO_FILTERS.map((scenario) => {
                const isActive = activeScenario === scenario.id;
                return (
                  <button
                    key={scenario.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onScenarioChange(scenario.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-all sm:px-3.5 sm:text-sm ${
                      isActive
                        ? 'bg-pku text-white shadow-xs'
                        : 'bg-paper text-ink-secondary hover:bg-paper-subtle hover:text-ink'
                    }`}
                  >
                    {scenario.label}
                  </button>
                );
              })}
            </div>

            {/* Instant plain-language search */}
            <div className="relative w-full lg:w-80 xl:w-96">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜痛点或关键词：绩点、课表、PDF、录播、国标..."
                aria-label="搜索工具或校园痛点"
                className="w-full rounded-xl border border-border bg-paper py-2 pr-9 pl-10 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-pku focus:bg-card focus:outline-none focus:ring-2 focus:ring-pku/15"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="清空搜索词"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-ink-muted hover:bg-paper-subtle hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Scenario caption + active filter summary */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs text-ink-muted">
            <p className="m-0">
              {currentScenarioMeta?.description ?? ''}
            </p>
            {isFiltered && (
              <div className="flex items-center gap-2">
                <span className="font-medium text-ink-secondary">
                  已匹配 {matchCount} / {totalCount} 款首发工具
                </span>
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="rounded-md bg-paper-subtle px-2 py-0.5 font-medium text-pku hover:bg-pku-soft"
                >
                  重置筛选
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
