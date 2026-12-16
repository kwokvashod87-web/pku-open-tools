import {
  ArrowRight,
  Bookmark,
  BookOpenCheck,
  Calculator,
  CalendarDays,
  Clock,
  FileText,
  FolderDown,
  GraduationCap,
  Highlighter,
  Languages,
  Monitor,
  MonitorCheck,
  Network,
  SearchCheck,
  Sparkles,
  UsersRound,
  TrendingUp,
  Utensils,
  Wrench,
} from 'lucide-react';
import { DeskIcon } from './DeskIcon';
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
  guideNumber?: number;
  onOpen: (tool: ToolItem) => void;
}

export function ToolCard({ tool, clickCount, guideNumber, onOpen }: ToolCardProps) {
  const isBuiltIn = tool.mode === 'builtin';
  const coCreated = tool.id === 'yanyuan-shilu' || tool.id === 'pku-baoyan';
  const action = isBuiltIn ? '立即打开使用' : '查看小白避坑指南';
  const scope = tool.scope === 'pku' ? '北大专属' : '学生通用';

  return (
    <article className={isBuiltIn ? 'tool-card' : 'tool-card guide-card'}>
      <div className="card-top">
        <span className="tool-symbol" aria-hidden="true">
          {isBuiltIn ? <DeskIcon id={tool.id} /> : (
            <><Bookmark size={18} />指南 {String(guideNumber).padStart(2, '0')}</>
          )}
        </span>
        {clickCount > 0 && (
          <span className="open-count" title="本机打开次数"><TrendingUp size={13} />{clickCount}</span>
        )}
        {!isBuiltIn && tool.desktopRecommended && (
          <span className="desktop-hint" title={tool.desktopTip ?? '建议在电脑端操作'}>
            <Monitor size={12} aria-hidden="true" />
            建议电脑端
          </span>
        )}
        {coCreated ? (
          <span className="collab"><UsersRound size={13} />同学共创</span>
        ) : (
          <span className={tool.scope === 'pku' ? 'scope campus' : 'scope'}>
            {tool.hasConfigGenerator ? '附配置生成器' : tool.isDemandProbe ? '需求测温中' : scope}
          </span>
        )}
      </div>
      <h3>
        <button
          type="button"
          aria-label={`${tool.name} — ${action}`}
          aria-describedby={`summary-${tool.id}`}
          onClick={() => onOpen(tool)}
          title={tool.painPoint}
        >
          {tool.name}
        </button>
      </h3>
      <p id={`summary-${tool.id}`}>{tool.tagline}</p>
      <div className="card-meta">
        <span title={`${tool.timeEstimate} · ${tool.privacyNote}`}>
          <Clock />{isBuiltIn && !coCreated ? tool.timeEstimate.split(' · ')[0] : tool.timeEstimate}
        </span>
        {!coCreated && <span className="stars" title={tool.repoFullName}>{tool.starsDisplay}</span>}
        <span className="card-go">
          {!isBuiltIn && (tool.tier === 'B' ? '直达指南' : '阅读指南')}
          <ArrowRight />
        </span>
      </div>
    </article>
  );
}
