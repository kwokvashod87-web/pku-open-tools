import { useRef, useState } from 'react';
import { ExternalLink, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import type { ToolItem } from '../types';
import { trackEvent } from '../utils/analytics';

export interface EmbeddedToolFrameProps {
  tool: ToolItem;
}

export function EmbeddedToolFrame({ tool }: EmbeddedToolFrameProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const trackedCompletionRef = useRef(false);

  const targetUrl = tool.primaryUrl ?? tool.githubUrl;

  const handleLoad = () => {
    setIsLoaded(true);
    if (!trackedCompletionRef.current) {
      trackedCompletionRef.current = true;
      trackEvent('tool_complete', tool.id, `${tool.shortName} 页面加载完成`, {
        url: targetUrl,
      });
    }
  };

  const handleReload = () => {
    setIsLoaded(false);
    setReloadKey((k) => k + 1);
  };

  return (
    <section className="pku-surface overflow-hidden rounded-2xl">
      <div className="flex flex-col gap-3 border-b border-border bg-paper/75 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="m-0 font-serif text-lg font-bold tracking-tight text-ink sm:text-xl">
              {tool.name}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-pku-border bg-pku-soft px-2.5 py-0.5 text-[11px] font-semibold text-pku">
              <Sparkles className="h-3 w-3" />
              北大同学共创 · 纯静态即用
            </span>
          </div>
          <p className="mt-1 m-0 text-xs text-ink-secondary">{tool.tagline}</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReload}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            刷新页面
          </button>
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackEvent('external_click', tool.id, `${tool.shortName} 全屏新标签打开`, {
                url: targetUrl,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-pku px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-pku-hover"
          >
            <span>新标签全屏打开</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <div className="relative bg-white">
        {!isLoaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-paper/90 p-6 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-pku" />
            <p className="mt-2.5 text-xs font-semibold text-ink">
              正在加载「{tool.name}」...
            </p>
            <p className="mt-1 text-[11px] text-ink-muted">
              若当前网络加载较慢，可点右上角「新标签全屏打开」直接访问
            </p>
          </div>
        )}
        <iframe
          key={reloadKey}
          src={targetUrl}
          title={tool.name}
          onLoad={handleLoad}
          className="block h-[78vh] min-h-[640px] w-full border-0 bg-white"
          loading="eager"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </section>
  );
}
