import { BarChart3, Compass, Layers } from 'lucide-react';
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
    <header className="sticky top-0 z-40 border-b border-border/90 bg-paper/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand mark */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="group flex min-w-0 items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-pku focus-visible:ring-offset-2 focus-visible:ring-offset-paper rounded-xl"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pku font-serif text-lg font-bold text-paper shadow-xs ring-1 ring-inset ring-white/20 transition-colors group-hover:bg-pku-hover"
          >
            未
          </span>
          <span className="min-w-0">
            <span className="flex items-baseline gap-1.5">
              <span className="truncate font-serif text-base font-bold tracking-tight text-ink sm:text-lg">
                未名工具箱
              </span>
              <span className="hidden text-xs font-medium text-ink-muted sm:inline">
                · PKU OpenBox
              </span>
            </span>
            <span className="hidden text-[11px] leading-tight text-ink-muted md:block">
              燕园书桌 · 零门槛开源校园工具站
            </span>
          </span>
        </button>

        {/* Primary navigation pills */}
        <nav
          aria-label="主导航"
          className="flex items-center gap-1.5 sm:gap-2"
        >
          <button
            type="button"
            onClick={onNavigateHome}
            aria-current={isHomeActive ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all sm:px-3.5 sm:text-sm ${
              isHomeActive
                ? 'bg-pku text-white shadow-xs'
                : 'border border-transparent text-ink-secondary hover:border-border hover:bg-card hover:text-ink'
            }`}
          >
            <Layers className="hidden h-3.5 w-3.5 sm:inline-block" />
            <span>首页精选</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none font-semibold ${
                isHomeActive
                  ? 'bg-white/20 text-white'
                  : 'bg-paper-subtle text-ink-muted'
              }`}
            >
              {FEATURED_TOOLS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onNavigateDirectory}
            aria-current={isDirectoryActive ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all sm:px-3.5 sm:text-sm ${
              isDirectoryActive
                ? 'bg-pku text-white shadow-xs'
                : 'border border-transparent text-ink-secondary hover:border-border hover:bg-card hover:text-ink'
            }`}
          >
            <Compass className="hidden h-3.5 w-3.5 sm:inline-block" />
            <span className="hidden sm:inline">全部开源库</span>
            <span className="sm:hidden">开源库</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none font-semibold ${
                isDirectoryActive
                  ? 'bg-white/20 text-white'
                  : 'bg-paper-subtle text-ink-muted'
              }`}
            >
              {ALL_25_TOOLS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenValidation}
            title="查看创业思维课程验证数据与画布"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-ink-secondary shadow-2xs transition-all hover:border-pku-border hover:bg-pku-soft hover:text-pku sm:px-3.5 sm:text-sm"
          >
            <BarChart3 className="h-3.5 w-3.5 text-pku" />
            <span className="hidden md:inline">创业验证看板</span>
            <span className="md:hidden">验证</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] leading-none font-semibold ${
                isSeededDemo
                  ? 'bg-tier-c-soft text-tier-c border border-tier-c-border'
                  : 'bg-paper-subtle text-ink-secondary'
              }`}
            >
              {isSeededDemo && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-tier-c"
                />
              )}
              {eventCount}
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
}
