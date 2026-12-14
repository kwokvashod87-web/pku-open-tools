import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  ExternalLink,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { DirectoryView } from './components/DirectoryView';
import { EmbeddedToolFrame } from './components/EmbeddedToolFrame';
import { FakeDoorSection } from './components/FakeDoorSection';
import { Footer } from './components/Footer';
import { GuideModal } from './components/GuideModal';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ToolCard, ToolIcon } from './components/ToolCard';
import { ValidationDashboardModal } from './components/ValidationDashboardModal';
import {
  ALL_25_TOOLS,
  FEATURED_TOOLS,
  FEATURED_TOOLS_BY_ID,
} from './data/toolsCatalog';
import type {
  AnalyticsState,
  BuiltInToolId,
  FeaturedToolId,
  GuideToolId,
  ScenarioFilter,
  ToolItem,
} from './types';
import {
  getAnalyticsState,
  subscribeAnalytics,
  trackEvent,
} from './utils/analytics';

/* Lazy-loaded 5 A-class built-in tools (keeps homepage initial bundle tiny) */
const GpaSimulatorTool = lazy(() =>
  import('./tools/GpaSimulatorTool').then((m) => ({
    default: m.GpaSimulatorTool,
  })),
);
const IcsGeneratorTool = lazy(() =>
  import('./tools/IcsGeneratorTool').then((m) => ({
    default: m.IcsGeneratorTool,
  })),
);
const PdfWorkbenchTool = lazy(() =>
  import('./tools/PdfWorkbenchTool').then((m) => ({
    default: m.PdfWorkbenchTool,
  })),
);
const PaperRescueTool = lazy(() =>
  import('./tools/PaperRescueTool').then((m) => ({
    default: m.PaperRescueTool,
  })),
);
const MindmapTool = lazy(() =>
  import('./tools/MindmapTool').then((m) => ({
    default: m.MindmapTool,
  })),
);

type ParsedRoute =
  | { view: 'home' }
  | { view: 'directory' }
  | { view: 'tool'; toolId: BuiltInToolId };

const BUILTIN_TOOL_IDS: readonly BuiltInToolId[] = [
  'gpa',
  'ics',
  'pdf',
  'paper',
  'mindmap',
  'yanyuan-shilu',
  'pku-baoyan',
];

function isBuiltInId(value: string): value is BuiltInToolId {
  return (BUILTIN_TOOL_IDS as readonly string[]).includes(value);
}

function parseHashRoute(hash: string): ParsedRoute {
  const cleaned = hash.replace(/^#/, '').trim();
  if (!cleaned || cleaned === '/') {
    return { view: 'home' };
  }
  if (cleaned === '/directory' || cleaned.startsWith('/directory?')) {
    return { view: 'directory' };
  }
  const toolMatch = cleaned.match(/^\/tool\/([a-z0-9-]+)(?:[/?#].*)?$/i);
  if (toolMatch && isBuiltInId(toolMatch[1].toLowerCase())) {
    return {
      view: 'tool',
      toolId: toolMatch[1].toLowerCase() as BuiltInToolId,
    };
  }
  return { view: 'home' };
}

function buildHashForRoute(route: ParsedRoute): string {
  if (route.view === 'directory') return '#/directory';
  if (route.view === 'tool') return `#/tool/${route.toolId}`;
  return '#/';
}

interface ToolErrorBoundaryProps {
  toolName: string;
  onBack: () => void;
  children: ReactNode;
}

interface ToolErrorBoundaryState {
  hasError: boolean;
}

class ToolErrorBoundary extends Component<
  ToolErrorBoundaryProps,
  ToolErrorBoundaryState
> {
  constructor(props: ToolErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ToolErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error boundary isolates tool runtime failures cleanly
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="pku-surface rounded-2xl p-8 text-center">
          <p className="font-serif text-lg font-bold text-ink">
            「{this.props.toolName}」加载遇到意外情况
          </p>
          <p className="mt-2 text-xs text-ink-secondary">
            可能是网络波动导致模块加载中断，你可以重试或返回首页使用其他工具。
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pku px-4 py-2 text-xs font-semibold text-white hover:bg-pku-hover"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重新加载
            </button>
            <button
              type="button"
              onClick={this.props.onBack}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-paper px-4 py-2 text-xs font-medium text-ink-secondary hover:text-ink"
            >
              返回首页
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [route, setRoute] = useState<ParsedRoute>(() =>
    typeof window !== 'undefined'
      ? parseHashRoute(window.location.hash)
      : { view: 'home' },
  );
  const [activeScenario, setActiveScenario] = useState<ScenarioFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGuideId, setActiveGuideId] = useState<GuideToolId | null>(null);
  const [isValidationOpen, setIsValidationOpen] = useState(false);
  const [analyticsState, setAnalyticsState] = useState<AnalyticsState>(() =>
    getAnalyticsState(),
  );

  const lastTrackedRouteRef = useRef<string | null>(null);

  /* Subscribe to live analytics updates */
  useEffect(() => {
    setAnalyticsState(getAnalyticsState());
    return subscribeAnalytics((nextState) => {
      setAnalyticsState(nextState);
    });
  }, []);

  /* Sync state with browser hash navigation (Back / Forward / deep links) */
  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  /* Track page views & built-in tool opens cleanly once per route transition */
  useEffect(() => {
    const routeKey = buildHashForRoute(route);
    if (lastTrackedRouteRef.current === routeKey) return;
    lastTrackedRouteRef.current = routeKey;

    if (route.view === 'home') {
      trackEvent('page_view', 'home', '未名工具箱首页');
    } else if (route.view === 'directory') {
      trackEvent('page_view', 'directory', `全部 ${ALL_25_TOOLS.length} 款开源工具库`);
    } else if (route.view === 'tool') {
      const meta = FEATURED_TOOLS_BY_ID[route.toolId];
      trackEvent('tool_open', route.toolId, meta?.name ?? route.toolId);
    }
  }, [route]);

  const navigateTo = useCallback((nextRoute: ParsedRoute) => {
    const targetHash = buildHashForRoute(nextRoute);
    setRoute(nextRoute);
    if (typeof window !== 'undefined') {
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const navigateHome = useCallback(() => {
    navigateTo({ view: 'home' });
  }, [navigateTo]);

  const navigateDirectory = useCallback(() => {
    navigateTo({ view: 'directory' });
  }, [navigateTo]);

  const openBuiltInTool = useCallback(
    (id: BuiltInToolId) => {
      setActiveGuideId(null);
      navigateTo({ view: 'tool', toolId: id });
    },
    [navigateTo],
  );

  const openGuideById = useCallback((id: GuideToolId) => {
    const tool = FEATURED_TOOLS_BY_ID[id];
    if (tool) {
      trackEvent('guide_open', tool.id, tool.name);
    }
    setActiveGuideId(id);
  }, []);

  const handleOpenToolCard = useCallback(
    (tool: ToolItem) => {
      if (tool.mode === 'builtin' && tool.builtInId) {
        openBuiltInTool(tool.builtInId);
      } else {
        openGuideById(tool.id as GuideToolId);
      }
    },
    [openBuiltInTool, openGuideById],
  );

  const handleOpenRelatedTool = useCallback(
    (toolId: FeaturedToolId) => {
      const tool = FEATURED_TOOLS_BY_ID[toolId];
      if (!tool) return;
      handleOpenToolCard(tool);
    },
    [handleOpenToolCard],
  );

  const handleJumpToFakeDoor = useCallback(() => {
    if (route.view !== 'home') {
      navigateTo({ view: 'home' });
      window.setTimeout(() => {
        document
          .getElementById('fake-door-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } else {
      document
        .getElementById('fake-door-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [route.view, navigateTo]);

  /* Compute per-tool local click counts from analytics events */
  const toolClickCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const evt of analyticsState.events) {
      if (evt.type === 'tool_open' || evt.type === 'guide_open') {
        map[evt.targetId] = (map[evt.targetId] ?? 0) + 1;
      }
    }
    return map;
  }, [analyticsState.events]);

  /* Partition & filter the 11 featured homepage tools */
  const { builtInAll, filteredBuiltIn, filteredGuides } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesTool = (tool: ToolItem) => {
      if (
        activeScenario !== 'all' &&
        !tool.scenarios.includes(activeScenario)
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        tool.name,
        tool.shortName,
        tool.tagline,
        tool.painPoint,
        tool.repoFullName,
        ...tool.highlights,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    };

    const allBuiltIn = FEATURED_TOOLS.filter((t) => t.mode === 'builtin');
    const allGuides = FEATURED_TOOLS.filter((t) => t.mode === 'guide');
    return {
      builtInAll: allBuiltIn,
      filteredBuiltIn: allBuiltIn.filter(matchesTool),
      filteredGuides: allGuides.filter(matchesTool),
    };
  }, [activeScenario, searchQuery]);

  const totalMatched = filteredBuiltIn.length + filteredGuides.length;
  const activeGuideTool = activeGuideId
    ? FEATURED_TOOLS_BY_ID[activeGuideId] ?? null
    : null;

  const activeBuiltInMeta =
    route.view === 'tool' ? FEATURED_TOOLS_BY_ID[route.toolId] : null;

  const renderBuiltInTool = (toolId: BuiltInToolId) => {
    const toolProps = {
      onBack: navigateHome,
      onNavigateTool: openBuiltInTool,
    };
    switch (toolId) {
      case 'gpa':
        return <GpaSimulatorTool {...toolProps} />;
      case 'ics':
        return <IcsGeneratorTool {...toolProps} />;
      case 'pdf':
        return <PdfWorkbenchTool {...toolProps} />;
      case 'paper':
        return <PaperRescueTool {...toolProps} />;
      case 'mindmap':
        return <MindmapTool {...toolProps} />;
      case 'yanyuan-shilu':
      case 'pku-baoyan': {
        const meta = FEATURED_TOOLS_BY_ID[toolId];
        return meta ? <EmbeddedToolFrame tool={meta} /> : null;
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <Header
        activeView={route.view}
        eventCount={analyticsState.events.length}
        isSeededDemo={analyticsState.isSeededDemo}
        onNavigateHome={navigateHome}
        onNavigateDirectory={navigateDirectory}
        onOpenValidation={() => setIsValidationOpen(true)}
      />

      {/* VIEW 1: HOMEPAGE */}
      {route.view === 'home' && (
        <>
          <HeroSection
            activeScenario={activeScenario}
            searchQuery={searchQuery}
            matchCount={totalMatched}
            totalCount={FEATURED_TOOLS.length}
            onScenarioChange={setActiveScenario}
            onSearchChange={setSearchQuery}
            onClearFilters={() => {
              setActiveScenario('all');
              setSearchQuery('');
            }}
          />

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
            {totalMatched === 0 ? (
              <div className="pku-surface rounded-2xl p-10 text-center">
                <p className="font-serif text-lg font-bold text-ink">
                  首页 {FEATURED_TOOLS.length} 款精选工具里暂未匹配到「{searchQuery}」
                </p>
                <p className="mt-1.5 text-xs text-ink-secondary">
                  你可以重置筛选，或者去完整 {ALL_25_TOOLS.length} 款实测开源库里继续淘一淘。
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveScenario('all');
                      setSearchQuery('');
                    }}
                    className="rounded-xl bg-pku px-4 py-2 text-xs font-semibold text-white hover:bg-pku-hover"
                  >
                    重置筛选条件
                  </button>
                  <button
                    type="button"
                    onClick={navigateDirectory}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-paper px-4 py-2 text-xs font-semibold text-ink hover:border-pku-border hover:text-pku"
                  >
                    探索全部 {ALL_25_TOOLS.length} 款开源工具库
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-12">
                {/* ZONE 1: 5 A-Class Built-in Browser Tools */}
                {filteredBuiltIn.length > 0 && (
                  <section aria-labelledby="zone-builtin-heading">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold pku-badge-a">
                            <Zap className="h-3.5 w-3.5" />
                            第一区 · A类 网页即点即用
                          </span>
                          <span className="text-xs text-ink-muted">
                            显示 {filteredBuiltIn.length} / {builtInAll.length} 款即用工具
                          </span>
                        </div>
                        <h2
                          id="zone-builtin-heading"
                          className="mt-2 font-serif text-xl font-bold tracking-tight text-ink sm:text-2xl"
                        >
                          网页即点即用（零安装 · 零账密 · 纯本地运行）
                        </h2>
                      </div>
                      <p className="m-0 text-xs text-ink-muted">
                        点击卡片直接在本站打开使用，含 5 款自研本地工具 + 2 款北大同学共创工具
                      </p>
                    </div>

                    <div className="pku-editorial-rule mt-3.5 mb-5" />

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {filteredBuiltIn.map((tool) => (
                        <ToolCard
                          key={tool.id}
                          tool={tool}
                          clickCount={toolClickCounts[tool.id] ?? 0}
                          onOpen={handleOpenToolCard}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {/* ZONE 2: 6 C-Class / Zero-Backend Beginner Guide Cards */}
                {filteredGuides.length > 0 && (
                  <section aria-labelledby="zone-guides-heading">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold pku-badge-c">
                            <BookOpen className="h-3.5 w-3.5" />
                            第二区 · C类 / 外链 小白避坑通道
                          </span>
                          <span className="text-xs text-ink-muted">
                            显示 {filteredGuides.length} / 6 款精选引导
                          </span>
                        </div>
                        <h2
                          id="zone-guides-heading"
                          className="mt-2 font-serif text-xl font-bold tracking-tight text-ink sm:text-2xl"
                        >
                          小白避坑通道 &amp; 精选直达（含脚本配置生成器）
                        </h2>
                      </div>
                      <p className="m-0 text-xs text-ink-muted">
                        精选高口碑北大与外刊工具，配好直链与避坑步骤
                      </p>
                    </div>

                    <div className="pku-editorial-rule mt-3.5 mb-5" />

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {filteredGuides.map((tool) => (
                        <ToolCard
                          key={tool.id}
                          tool={tool}
                          clickCount={toolClickCounts[tool.id] ?? 0}
                          onOpen={handleOpenToolCard}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* Editorial Banner CTA to full 25-tool verified directory */}
            <section className="mt-12">
              <div className="relative overflow-hidden rounded-2xl border border-pku-border bg-gradient-to-r from-card via-pku-soft/45 to-card p-6 shadow-xs sm:p-7">
                <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                  <div className="max-w-2xl">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-pku-border bg-card px-2.5 py-0.5 text-[11px] font-semibold text-pku">
                      <Sparkles className="h-3 w-3" />
                      完整实测开源库 · 全部于 2026-12-14 核验存活
                    </span>
                    <h2 className="mt-2.5 font-serif text-lg font-bold text-ink sm:text-xl">
                      想找更多宝藏？探索完整 {ALL_25_TOOLS.length}{' '}
                      款实测开源工具库
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary sm:text-sm">
                      还收录了北大论文 Typst / Beamer 模板、Umi-OCR 离线识字、Zotero 中文国标样式、RAWGraphs 零代码科研画图、图小小本地压缩等 14 款实测好物，并附「为什么首页不把全部工具堆上去」的产品取舍说明。
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={navigateDirectory}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-pku px-5 py-3 text-sm font-semibold text-white shadow-xs transition-all hover:bg-pku-hover"
                  >
                    <Compass className="h-4 w-4" />
                    <span>探索完整 {ALL_25_TOOLS.length} 款实测开源工具库 →</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Fake-Door Demand Test & Pain Point Submission */}
            <FakeDoorSection
              analyticsState={analyticsState}
              onOpenRelatedTool={handleOpenRelatedTool}
              onOpenValidation={() => setIsValidationOpen(true)}
            />
          </main>
        </>
      )}

      {/* VIEW 2: BUILT-IN TOOL WORKBENCH (#/tool/<id>) */}
      {route.view === 'tool' && (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {/* Workbench top bar + Quick Switcher between the 5 A-class tools */}
          <div className="pku-surface mb-6 rounded-2xl p-3 sm:p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <button
                type="button"
                onClick={navigateHome}
                className="inline-flex items-center gap-1.5 self-start rounded-xl border border-border bg-paper px-3 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:border-pku-border hover:bg-pku-soft hover:text-pku"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回首页精选
              </button>

              <div
                role="tablist"
                aria-label="快速切换 5 款内置工具"
                className="flex flex-wrap items-center gap-1.5"
              >
                {builtInAll.map((item) => {
                  const isCurrent = item.builtInId === route.toolId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      onClick={() => {
                        if (item.builtInId) {
                          openBuiltInTool(item.builtInId);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                        isCurrent
                          ? 'bg-pku text-white shadow-2xs'
                          : 'border border-border bg-paper text-ink-secondary hover:border-border-strong hover:text-ink'
                      }`}
                    >
                      <ToolIcon name={item.iconName} className="h-3.5 w-3.5" />
                      <span>{item.shortName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Lazy-loaded active built-in tool */}
          <ToolErrorBoundary
            key={route.toolId}
            toolName={activeBuiltInMeta?.name ?? route.toolId}
            onBack={navigateHome}
          >
            <Suspense
              fallback={
                <div className="pku-surface flex min-h-[320px] flex-col items-center justify-center rounded-2xl p-10 text-center">
                  <Loader2 className="h-7 w-7 animate-spin text-pku" />
                  <p className="mt-3 text-sm font-semibold text-ink">
                    正在本地加载「{activeBuiltInMeta?.name ?? '工具'}」...
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    全部计算与文件解析均在你的浏览器内完成，不上传服务器
                  </p>
                </div>
              }
            >
              {renderBuiltInTool(route.toolId)}
            </Suspense>
          </ToolErrorBoundary>

          {/* Compact provenance strip below workbench */}
          {activeBuiltInMeta && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/80 px-4 py-3 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-tier-a" />
                <span>{activeBuiltInMeta.privacyNote}</span>
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={activeBuiltInMeta.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent(
                      'external_click',
                      activeBuiltInMeta.id,
                      activeBuiltInMeta.repoFullName,
                      { url: activeBuiltInMeta.githubUrl },
                    )
                  }
                  className="inline-flex items-center gap-1 font-mono text-ink-secondary hover:text-pku hover:underline"
                >
                  开源参考：{activeBuiltInMeta.repoFullName} (
                  {activeBuiltInMeta.starsDisplay})
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}
        </main>
      )}

      {/* VIEW 3: FULL 25-TOOL VERIFIED DIRECTORY (#/directory) */}
      {route.view === 'directory' && (
        <div className="flex-1">
          <DirectoryView
            onBackHome={navigateHome}
            onOpenBuiltIn={openBuiltInTool}
            onOpenGuide={openGuideById}
          />
        </div>
      )}

      <Footer
        onNavigateHome={navigateHome}
        onNavigateDirectory={navigateDirectory}
        onOpenValidation={() => setIsValidationOpen(true)}
      />

      {/* Beginner Guide Modal (6 C-class / external cards + interactive PKUElectiveHelper generator) */}
      <GuideModal
        tool={activeGuideTool}
        onClose={() => setActiveGuideId(null)}
        onNavigateTool={openBuiltInTool}
        onJumpToFakeDoor={handleJumpToFakeDoor}
      />

      {/* Entrepreneurship Validation Dashboard Modal */}
      <ValidationDashboardModal
        isOpen={isValidationOpen}
        onClose={() => setIsValidationOpen(false)}
      />
    </div>
  );
}
