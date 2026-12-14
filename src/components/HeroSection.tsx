import {
  BookOpen, CalendarDays, FilePenLine, GraduationCap, LayoutGrid, Monitor, ShieldCheck,
} from 'lucide-react';
import { SearchBox } from './SearchBox';
import lake from '../weiming.svg';
import { SCENARIO_FILTERS } from '../data/toolsCatalog';
import type { ScenarioFilter } from '../types';

const scenarioIcons = {
  all: LayoutGrid, finals: GraduationCap, 'course-selection': CalendarDays,
  paper: FilePenLine, campus: Monitor,
};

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
  const isFiltered = activeScenario !== 'all' || searchQuery.trim().length > 0;

  return (
    <section className="page-width">
      <div className="hero">
        <img src={lake} alt="" className="lake" />
        <div className="hero-copy">
          <div className="kicker">燕园书桌<span>2026 – 2027 学年</span></div>
          <h1>北大同学的<em>开源工具箱</em></h1>
          <p>从选课排课到期末复习，<br className="sm:hidden" />常用工具打开就能用。</p>
          <div className="hero-notes">
            <span><ShieldCheck />无需提交校园账号</span>
            <span><BookOpen />附中文上手指南</span>
          </div>
        </div>
      </div>

      <div className="pku-surface filter-bar">
        <div role="group" aria-label="按校园场景筛选" className="scenarios">
          {SCENARIO_FILTERS.map((scenario) => {
            const Icon = scenarioIcons[scenario.id];
            return (
              <button
                key={scenario.id}
                type="button"
                aria-pressed={activeScenario === scenario.id}
                aria-label={scenario.label}
                title={scenario.description}
                onClick={() => onScenarioChange(scenario.id)}
              >
                <Icon />
                <span className="hidden sm:inline">{scenario.label}</span>
                <span className="sm:hidden">{scenario.shortLabel}</span>
              </button>
            );
          })}
        </div>
        <SearchBox
          value={searchQuery}
          onChange={onSearchChange}
          label="搜索工具或校园痛点"
          placeholder="搜索工具、场景或关键词"
        />
      </div>
      {isFiltered && (
        <div role="status" className="mt-3 flex items-center justify-between gap-2 text-xs text-ink-secondary">
          <span>匹配 {matchCount} / {totalCount} 款精选工具</span>
          <button type="button" onClick={onClearFilters} className="font-medium text-pku hover:underline">
            重置筛选
          </button>
        </div>
      )}
    </section>
  );
}
