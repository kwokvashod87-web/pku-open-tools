import { BarChart3, Compass, Layers, ShieldCheck } from 'lucide-react';
import { ALL_25_TOOLS, FEATURED_TOOLS } from '../data/toolsCatalog';

export interface FooterProps {
  onNavigateHome: () => void;
  onNavigateDirectory: () => void;
  onOpenValidation: () => void;
}

export function Footer({
  onNavigateHome,
  onNavigateDirectory,
  onOpenValidation,
}: FooterProps) {
  return (
    <footer className="mt-16 border-t border-border bg-card/70">
      <div className="page-width py-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xl">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="seal"
              >
                未
              </span>
              <span className="font-serif text-base font-bold text-ink">
                未名工具箱 · PKU OpenBox
              </span>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
              为北大同学整理的开源工具集，收录 {ALL_25_TOOLS.length} 款项目。首页精选 {FEATURED_TOOLS.length} 款，包含同学共创项目与中文上手指南。
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-tier-a">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>
                无需提交 IAAA 账号密码 · 仓库核验于 2026-12-14
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
            >
              <Layers className="h-3.5 w-3.5" />
              首页精选 ({FEATURED_TOOLS.length})
            </button>
            <button
              type="button"
              onClick={onNavigateDirectory}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
            >
              <Compass className="h-3.5 w-3.5" />
              全部开源库 ({ALL_25_TOOLS.length})
            </button>
            <button
              type="button"
              onClick={onOpenValidation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-pku-border bg-pku-soft px-3 py-2 text-xs font-medium text-pku transition-colors hover:bg-pku hover:text-white"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              创业验证看板
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 border-t border-border/70 pt-5 text-[11px] text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0">
            向所有持续维护北大与大学生开源生态的同学与开发者致敬。每个工具均保留原仓库署名与直达链接。
          </p>
          <p className="m-0">
            《创业思维》课程 MVP 验证版本 · 数据仅存本机浏览器 localStorage
          </p>
        </div>
      </div>
    </footer>
  );
}
