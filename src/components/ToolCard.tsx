import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Calculator,
  CalendarDays,
  Clock,
  FileText,
  FolderDown,
  GraduationCap,
  Highlighter,
  Languages,
  MonitorCheck,
  Network,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Utensils,
  Wrench,
} from 'lucide-react';
import type { ToolItem } from '../types';

export function ToolIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: string;
  className?: string;
}) {
  switch (name) {
    case 'Calculator':
      return <Calculator className={className} />;
    case 'CalendarDays':
      return <CalendarDays className={className} />;
    case 'FileText':
      return <FileText className={className} />;
    case 'BookOpenCheck':
      return <BookOpenCheck className={className} />;
    case 'Network':
      return <Network className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'FolderDown':
      return <FolderDown className={className} />;
    case 'MonitorCheck':
      return <MonitorCheck className={className} />;
    case 'SearchCheck':
      return <SearchCheck className={className} />;
    case 'Highlighter':
      return <Highlighter className={className} />;
    case 'Languages':
      return <Languages className={className} />;
    case 'Utensils':
      return <Utensils className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    default:
      return <Wrench className={className} />;
  }
}

export interface ToolCardProps {
  tool: ToolItem;
  clickCount: number;
  onOpen: (tool: ToolItem) => void;
}

export function ToolCard({ tool, clickCount, onOpen }: ToolCardProps) {
  const isBuiltIn = tool.mode === 'builtin';

  const iconContainerClass = isBuiltIn
    ? 'bg-tier-a-soft text-tier-a border-tier-a-border'
    : 'bg-tier-c-soft text-tier-c border-tier-c-border';

  const tierPillClass = isBuiltIn
    ? 'pku-badge-a'
    : tool.tier === 'B'
      ? 'pku-badge-b'
      : 'pku-badge-c';

  const tierShortText = isBuiltIn
    ? 'A类 · 网页即点即用'
    : tool.tier === 'B'
      ? '外链直达 · 免后端'
      : 'C类 · 小白避坑通道';

  return (
    <article
      onClick={() => onOpen(tool)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(tool);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${tool.name} — ${isBuiltIn ? '立即打开使用' : '查看小白避坑指南'}`}
      className="group pku-surface pku-surface-hover flex h-full cursor-pointer flex-col rounded-2xl p-5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-pku focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
    >
      {/* Card Header: Icon + Tags + Live click count */}
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${iconContainerClass}`}
        >
          <ToolIcon name={tool.iconName} className="h-5 w-5" />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {clickCount > 0 && (
            <span
              title="本机记录的打开次数"
              className="inline-flex items-center gap-1 rounded-full border border-border bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
            >
              <TrendingUp className="h-3 w-3 text-pku" />
              {clickCount} 次
            </span>
          )}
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
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tierPillClass}`}
          >
            {tierShortText}
          </span>
        </div>
      </div>

      {/* Tool title & tagline */}
      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[17px] leading-snug font-bold text-ink transition-colors group-hover:text-pku">
            {tool.name}
          </h3>
          {tool.hasConfigGenerator && (
            <span className="rounded-md border border-pku-border bg-pku-soft px-1.5 py-0.5 text-[11px] font-semibold text-pku">
              附零代码生成器
            </span>
          )}
          {tool.isDemandProbe && (
            <span className="rounded-md border border-tier-b-border bg-tier-b-soft px-1.5 py-0.5 text-[11px] font-semibold text-tier-b">
              v2 测需中
            </span>
          )}
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
          {tool.tagline}
        </p>
      </div>

      {/* Plain-language pain point callout */}
      <div className="mt-3.5 rounded-xl border border-border/80 bg-paper px-3.5 py-2.5">
        <span className="text-[11px] font-semibold tracking-wide text-ink-muted">
          解决痛点
        </span>
        <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-ink-secondary">
          {tool.painPoint}
        </p>
      </div>

      {/* Compact provenance & privacy strip */}
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 text-ink-muted/80" />
          {tool.timeEstimate}
        </span>
        <span className="inline-flex items-center gap-1">
          <ShieldCheck
            className={`h-3.5 w-3.5 ${
              tool.requiresPkuLogin ? 'text-tier-c' : 'text-tier-a'
            }`}
          />
          {tool.requiresPkuLogin ? '仅在你本机登录' : '零登录 · 本地处理'}
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
          {tool.starsDisplay}
        </span>
      </div>

      {/* Unambiguous bottom CTA */}
      <div className="mt-auto pt-4">
        <div
          className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
            isBuiltIn
              ? 'bg-pku text-white group-hover:bg-pku-hover'
              : 'border border-tier-c-border bg-tier-c-soft text-tier-c group-hover:bg-amber-100/80'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {!isBuiltIn && <BookOpen className="h-4 w-4" />}
            {isBuiltIn
              ? '立即打开使用'
              : tool.hasConfigGenerator
                ? '查看避坑指南与生成器'
                : '查看小白避坑指南'}
          </span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </article>
  );
}
