import { ChartNoAxesColumn, LibraryBig, LayoutGrid } from 'lucide-react';
import { ALL_25_TOOLS, FEATURED_TOOLS } from '../data/toolsCatalog';

export interface HeaderProps {
  activeView: 'home' | 'tool' | 'directory';
  eventCount: number;
  isSeededDemo: boolean;
  onNavigateHome: () => void;
  onNavigateDirectory: () => void;
  onOpenValidation: () => void;
}

export function Header({
  activeView,
  eventCount,
  isSeededDemo,
  onNavigateHome,
  onNavigateDirectory,
  onOpenValidation,
}: HeaderProps) {
  const isHomeActive = activeView === 'home' || activeView === 'tool';
  const isDirectoryActive = activeView === 'directory';

  return (
    <header className="masthead">
      <div className="page-width masthead-inner">
        <button type="button" className="brand" onClick={onNavigateHome}>
          <span className="seal" aria-hidden="true">未</span>
          <span className="brand-type">
            未名工具箱
            <span className="brand-en">PKU OpenBox</span>
          </span>
        </button>
        <nav aria-label="主导航">
          <button type="button" aria-current={isHomeActive ? 'page' : undefined} onClick={onNavigateHome}>
            <LayoutGrid />
            <span><span className="hidden sm:inline">首页</span>精选</span>
            <small>{FEATURED_TOOLS.length}</small>
          </button>
          <button type="button" aria-current={isDirectoryActive ? 'page' : undefined} onClick={onNavigateDirectory}>
            <LibraryBig />
            <span><span className="hidden sm:inline">全部</span>开源库</span>
            <small>{ALL_25_TOOLS.length}</small>
          </button>
          <button
            type="button"
            className="dashboard-link"
            onClick={onOpenValidation}
            aria-label="创业验证看板"
            title={`创业验证看板 · ${eventCount} 条${isSeededDemo ? '（含演示）' : '本机'}记录`}
          >
            <ChartNoAxesColumn />
            <span><span className="hidden md:inline">验证</span>看板</span>
            <small className={isSeededDemo ? 'text-tier-c' : ''}>{eventCount}</small>
          </button>
        </nav>
      </div>
    </header>
  );
}
