import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  Flame,
  LayoutGrid,
  MessageSquare,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type { AnalyticsState, ScenarioTag } from '../types';
import {
  downloadTextFile,
  exportAnalyticsCsv,
  exportAnalyticsJson,
  getAnalyticsState,
  getValidationSummary,
  resetAnalytics,
  seedDemoAnalytics,
  subscribeAnalytics,
} from '../utils/analytics';

export interface ValidationDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SCENARIO_LABEL_MAP: Record<ScenarioTag | 'other', string> = {
  finals: '期末冲刺',
  'course-selection': '选课排课',
  paper: '论文作业',
  campus: '教学网与效率',
  other: '其他校园痛点',
};

function formatShortTime(iso: string | null): string {
  if (!iso) return '尚无记录';
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  } catch {
    return iso;
  }
}

export function ValidationDashboardModal({
  isOpen,
  onClose,
}: ValidationDashboardModalProps) {
  const [activeTab, setActiveTab] = useState<'metrics' | 'canvas'>('metrics');
  const [analyticsState, setAnalyticsState] = useState<AnalyticsState>(() =>
    getAnalyticsState(),
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAnalyticsState(getAnalyticsState());
    setConfirmReset(false);
    const unsub = subscribeAnalytics((nextState) => {
      setAnalyticsState(nextState);
    });
    return unsub;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const summary = useMemo(
    () => getValidationSummary(analyticsState),
    [analyticsState],
  );

  if (!isOpen) return null;

  const maxToolActivity = Math.max(
    1,
    ...summary.topTools.map((t) => Math.max(t.opens + t.guideOpens, t.completions + t.externalClicks)),
  );
  const maxFakeDoorVotes = Math.max(
    1,
    ...summary.fakeDoorRanking.map((item) => item.votes),
  );
  const leadingFakeDoor = summary.fakeDoorRanking[0];

  const handleSeedDemo = () => {
    const seeded = seedDemoAnalytics();
    setAnalyticsState(seeded);
    setConfirmReset(false);
    setActionFeedback('已注入 7 天校园试运行演示样本，便于课堂展示与复盘演示。');
  };

  const handleExportCsv = () => {
    const csv = exportAnalyticsCsv();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `pku-openbox-validation-${stamp}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
    setActionFeedback('已导出 UTF-8 CSV 数据表（Windows Excel 可直接打开中文）。');
  };

  const handleExportJson = () => {
    const json = exportAnalyticsJson();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `pku-openbox-validation-${stamp}.json`,
      json,
      'application/json;charset=utf-8',
    );
    setActionFeedback('已导出完整 JSON 验证数据包。');
  };

  const handleConfirmReset = () => {
    const clean = resetAnalytics();
    setAnalyticsState(clean);
    setConfirmReset(false);
    setActionFeedback('已清空本机全部验证埋点与投票记录。');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="validation-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-paper shadow-2xl">
        {/* Modal Header */}
        <div className="border-b border-border bg-card px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-pku-border bg-pku-soft px-2.5 py-0.5 text-[11px] font-semibold text-pku">
                  <BarChart3 className="h-3.5 w-3.5" />
                  《创业思维》课程验证看板
                </span>
                {summary.isSeededDemo ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-tier-c-border bg-tier-c-soft px-2.5 py-0.5 text-[11px] font-semibold text-tier-c">
                    <Sparkles className="h-3 w-3" />
                    当前包含课堂演示模拟样本
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-tier-a-border bg-tier-a-soft px-2.5 py-0.5 text-[11px] font-semibold text-tier-a">
                    <Database className="h-3 w-3" />
                    当前为本机真实交互数据
                  </span>
                )}
              </div>
              <h2
                id="validation-modal-title"
                className="mt-1.5 font-serif text-lg font-bold text-ink sm:text-xl"
              >
                未名工具箱 · MVP 验证指标与课程画布
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                全部事件实时记录于当前浏览器 localStorage，零服务器隐私负担，支持一键导出用于课程汇报与两轮迭代分析。
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭验证看板"
              className="rounded-xl border border-border bg-paper p-2 text-ink-muted transition-colors hover:border-border-strong hover:bg-paper-subtle hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Tabs + Action toolbar */}
          <div className="mt-4 flex flex-col gap-3 border-t border-border/70 pt-3.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Switch tabs */}
            <div
              role="tablist"
              aria-label="验证看板视图切换"
              className="inline-flex self-start rounded-xl border border-border bg-paper p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'metrics'}
                onClick={() => setActiveTab('metrics')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'metrics'
                    ? 'bg-pku text-white shadow-2xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                实时验证数据
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'canvas'}
                onClick={() => setActiveTab('canvas')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'canvas'
                    ? 'bg-pku text-white shadow-2xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                《创业思维》MVP 验证画布
              </button>
            </div>

            {/* Action toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSeedDemo}
                className="inline-flex items-center gap-1.5 rounded-xl border border-pku-border bg-pku-soft px-3 py-1.5 text-xs font-semibold text-pku transition-colors hover:bg-pku hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                注入模拟验证数据（课堂演示用）
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-border-strong hover:bg-paper-subtle"
              >
                <Download className="h-3.5 w-3.5 text-tier-a" />
                导出 CSV 数据表
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
              >
                <FileJson className="h-3.5 w-3.5" />
                导出 JSON
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-border bg-paper px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清空本地数据
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 text-xs">
                  <span className="font-medium text-red-800">确认清空？</span>
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="rounded-md bg-red-700 px-2 py-0.5 font-semibold text-white hover:bg-red-800"
                  >
                    确认
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-md px-1.5 py-0.5 text-red-700 hover:bg-red-100"
                  >
                    取消
                  </button>
                </div>
              )}
            </div>
          </div>

          {actionFeedback && (
            <div
              role="status"
              className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft px-3.5 py-2 text-xs font-medium text-tier-a"
            >
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {actionFeedback}
              </span>
              <button
                type="button"
                onClick={() => setActionFeedback(null)}
                aria-label="关闭提示"
                className="text-tier-a/70 hover:text-tier-a"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {activeTab === 'metrics' ? (
            <div className="space-y-6">
              {/* Top KPI Strip */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="pku-surface rounded-2xl p-4">
                  <span className="text-xs font-medium text-ink-muted">
                    总交互事件
                  </span>
                  <p className="mt-1 font-serif text-2xl font-bold text-ink">
                    {summary.totalEvents}
                  </p>
                  <p className="mt-1 m-0 text-[11px] text-ink-muted">
                    更新：{formatShortTime(summary.lastUpdatedAt)}
                  </p>
                </div>

                <div className="pku-surface rounded-2xl p-4">
                  <span className="text-xs font-medium text-tier-a">
                    A 类即用工具完成率
                  </span>
                  <p className="mt-1 font-serif text-2xl font-bold text-tier-a">
                    {(summary.builtinCompletionRate * 100).toFixed(1)}%
                  </p>
                  <p className="mt-1 m-0 text-[11px] text-ink-muted">
                    打开 {summary.totalToolOpens} 次 · 完成{' '}
                    {summary.totalToolCompletions} 次
                  </p>
                </div>

                <div className="pku-surface rounded-2xl p-4">
                  <span className="text-xs font-medium text-tier-c">
                    C 类指南外链转化率
                  </span>
                  <p className="mt-1 font-serif text-2xl font-bold text-tier-c">
                    {(summary.guideOutboundRate * 100).toFixed(1)}%
                  </p>
                  <p className="mt-1 m-0 text-[11px] text-ink-muted">
                    看指南 {summary.totalGuideOpens} 次 · 点直链{' '}
                    {summary.totalExternalClicks} 次
                  </p>
                </div>

                <div className="pku-surface rounded-2xl p-4">
                  <span className="text-xs font-medium text-pku">
                    伪门投票 &amp; 痛点反馈
                  </span>
                  <p className="mt-1 font-serif text-2xl font-bold text-pku">
                    {summary.totalFakeDoorVotes} 票
                  </p>
                  <p className="mt-1 m-0 text-[11px] text-ink-muted">
                    已征集 {summary.totalPainPoints} 条同学痛点
                  </p>
                </div>
              </div>

              {/* 2-Column Visual Bar Charts */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Tool Engagement Ranking */}
                <section className="pku-surface rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                      <BarChart3 className="h-4 w-4 text-tier-a" />
                      工具热度与转化排行
                    </h3>
                    <span className="text-[11px] text-ink-muted">
                      浅色：打开 / 深色：完成或外链
                    </span>
                  </div>

                  {summary.topTools.length === 0 ? (
                    <div className="mt-5 rounded-xl border border-dashed border-border bg-paper p-6 text-center">
                      <p className="m-0 text-xs font-medium text-ink-secondary">
                        当前本机尚无工具交互记录
                      </p>
                      <p className="mt-1 m-0 text-[11px] text-ink-muted">
                        点击首页任意工具，或点击上方「注入模拟验证数据」立即预览图表效果。
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3.5">
                      {summary.topTools.slice(0, 10).map((item) => {
                        const totalEntry = item.opens + item.guideOpens;
                        const totalAction =
                          item.completions + item.externalClicks;
                        const entryWidth = Math.max(
                          6,
                          Math.round((totalEntry / maxToolActivity) * 100),
                        );
                        const actionWidth =
                          totalAction > 0
                            ? Math.max(
                                4,
                                Math.round(
                                  (totalAction / maxToolActivity) * 100,
                                ),
                              )
                            : 0;
                        const isBuiltInStat = item.opens >= item.guideOpens;

                        return (
                          <div key={item.toolId}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-semibold text-ink">
                                {item.label}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                                {isBuiltInStat
                                  ? `开 ${item.opens} / 完 ${item.completions}`
                                  : `看 ${item.guideOpens} / 链 ${item.externalClicks}`}
                                {' · '}
                                <strong className="text-ink-secondary">
                                  {(item.conversionRate * 100).toFixed(0)}%
                                </strong>
                              </span>
                            </div>
                            <div className="relative mt-1.5 h-3 w-full overflow-hidden rounded-full bg-paper-subtle">
                              <div
                                className={`absolute inset-y-0 left-0 rounded-full ${
                                  isBuiltInStat
                                    ? 'bg-teal-200'
                                    : 'bg-amber-200'
                                }`}
                                style={{ width: `${entryWidth}%` }}
                              />
                              <div
                                className={`absolute inset-y-0 left-0 rounded-full transition-all duration-300 ${
                                  isBuiltInStat ? 'bg-tier-a' : 'bg-tier-c'
                                }`}
                                style={{ width: `${actionWidth}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Fake-Door Demand Ranking */}
                <section className="pku-surface flex flex-col rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                      <Flame className="h-4 w-4 text-pku" />
                      v2 伪门需求投票排行
                    </h3>
                    <span className="text-[11px] text-ink-muted">
                      共 {summary.totalFakeDoorVotes} 票
                    </span>
                  </div>

                  <div className="mt-4 space-y-4">
                    {summary.fakeDoorRanking.map((item, idx) => {
                      const barWidth =
                        item.votes > 0
                          ? Math.max(
                              8,
                              Math.round((item.votes / maxFakeDoorVotes) * 100),
                            )
                          : 0;
                      return (
                        <div key={item.id}>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                                  idx === 0 && item.votes > 0
                                    ? 'bg-pku text-white'
                                    : 'bg-paper-subtle text-ink-muted'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <span className="truncate font-semibold text-ink">
                                {item.title}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-pku">
                              {item.votes} 票 (
                              {(item.share * 100).toFixed(0)}%)
                            </span>
                          </div>
                          <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-paper-subtle">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                idx === 0
                                  ? 'bg-pku'
                                  : idx === 1
                                    ? 'bg-pku/75'
                                    : 'bg-pku/50'
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-auto pt-5">
                    <div className="rounded-xl border border-pku-border bg-pku-soft/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
                      {leadingFakeDoor && leadingFakeDoor.votes > 0 ? (
                        <>
                          <strong className="font-semibold text-pku">
                            数据结论提示：
                          </strong>
                          当前需求票选第 1 为「
                          <strong className="text-ink">
                            {leadingFakeDoor.title}
                          </strong>
                          」（{leadingFakeDoor.votes} 票，占比{' '}
                          {(leadingFakeDoor.share * 100).toFixed(1)}
                          %），可作为 v2 阶段首个优先立项的增量功能。
                        </>
                      ) : (
                        <>
                          暂无投票数据。回到首页底部「需求测温」投出几票，或点击上方注入课堂演示样本查看排行结论。
                        </>
                      )}
                    </div>
                  </div>
                </section>
              </div>

              {/* Submitted Student Pain Points Feed */}
              <section className="pku-surface rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                    <MessageSquare className="h-4 w-4 text-pku" />
                    同学提交的真实校园痛点（{analyticsState.painPoints.length} 条）
                  </h3>
                  <span className="text-[11px] text-ink-muted">
                    来自首页底部痛点征集栏
                  </span>
                </div>

                {analyticsState.painPoints.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-border bg-paper p-5 text-center text-xs text-ink-muted">
                    暂未收到新提交的痛点记录。可在首页底部的痛点表单中提交一条试试，提交后会立刻出现在这里。
                  </p>
                ) : (
                  <div className="mt-3.5 grid gap-3 md:grid-cols-2">
                    {analyticsState.painPoints.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-border bg-paper p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-full border border-pku-border bg-pku-soft px-2 py-0.5 font-semibold text-pku">
                              {entry.facultyOrMajor}
                            </span>
                            <span className="rounded-full bg-card px-2 py-0.5 text-ink-secondary border border-border">
                              {SCENARIO_LABEL_MAP[entry.scenario] ?? '其他'}
                            </span>
                          </div>
                          <span className="text-ink-muted">
                            {formatShortTime(entry.createdAt)}
                          </span>
                        </div>
                        <p className="mt-2 m-0 text-xs leading-relaxed text-ink">
                          {entry.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            /* Tab 2: Entrepreneurship Thinking MVP Validation Canvas */
            <div className="space-y-4">
              <div className="rounded-2xl border border-pku-border bg-pku-soft/45 p-4 text-xs leading-relaxed text-ink-secondary">
                <div className="flex items-center gap-2 font-bold text-pku">
                  <BookOpen className="h-4 w-4" />
                  <span>
                    产品定位：未名工具箱（PKU OpenBox）—— 解决 GitHub 校园开源工具「有好项目、非 CS 同学用不起来」的最后一公里
                  </span>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="pku-surface rounded-2xl p-5">
                  <h3 className="text-sm font-bold text-ink">
                    1. 目标用户与真实痛点
                  </h3>
                  <ul className="mt-2.5 space-y-2 pl-4 text-xs leading-relaxed text-ink-secondary">
                    <li>
                      <strong className="text-ink">核心画像：</strong>
                      北大文、社、经、管及大一非 CS 本科生，期末周、出分季、选课季高频面临绩点测算、课表导入、课件/录播保存、论文国标引文与 PDF 处理需求。
                    </li>
                    <li>
                      <strong className="text-ink">断层痛点：</strong>
                      GitHub 上已有数十个高星校园与学习开源工具，但全英文页面、配 Python/Node 环境、Chrome 开发者模式、手改 JS 变量以及对陌生网站上传文件的隐私担忧，将大多数非技术同学拦在门外。
                    </li>
                  </ul>
                </div>

                <div className="pku-surface rounded-2xl p-5">
                  <h3 className="text-sm font-bold text-ink">
                    2. 核心价值假设（待两轮实测检验）
                  </h3>
                  <ul className="mt-2.5 space-y-2 pl-4 text-xs leading-relaxed text-ink-secondary">
                    <li>
                      <strong className="text-ink">假设 H1（即用转化）：</strong>
                      把高频痛点改造成零登录、纯浏览器本地运行的 A 类工具后，同学「打开 → 完成一次真实任务」转化率可达到 ≥ 60%。
                    </li>
                    <li>
                      <strong className="text-ink">假设 H2（避坑引导有效）：</strong>
                      对必须装脚本或桌面端的 C 类口碑项目，提供 3–5 步中文避坑图解与「零代码配置生成器」，能显著提升安装直达点击率（目标 ≥ 50%）。
                    </li>
                    <li>
                      <strong className="text-ink">假设 H3（需求排序）：</strong>
                      通过 4 个伪门需求卡片与开放痛点表单，可低成本识别 v2 最值得投入服务器算力的单一功能。
                    </li>
                  </ul>
                </div>

                <div className="pku-surface rounded-2xl p-5">
                  <h3 className="text-sm font-bold text-ink">
                    3. A / B / C 三层技术选品纪律（3 天零后端 MVP）
                  </h3>
                  <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-secondary">
                    <p className="m-0">
                      <span className="mr-1.5 inline-block rounded px-1.5 py-0.5 font-semibold pku-badge-a">
                        A类 · 5款内置
                      </span>
                      纯前端算法 / WASM（绩点、校历 ICS、PDF 4 合 1、论文急救台、大纲导图），零后端零账密，GitHub Pages 秒开。
                    </p>
                    <p className="m-0">
                      <span className="mr-1.5 inline-block rounded px-1.5 py-0.5 font-semibold pku-badge-c">
                        C类 · 5款引导
                      </span>
                      强依赖本机教学网/选课网登录态的口碑工具（PKU-Art、PKU-Get、DeskCal、PKUElectiveHelper 等），不代管账密，专注中文降门槛。
                    </p>
                    <p className="m-0">
                      <span className="mr-1.5 inline-block rounded px-1.5 py-0.5 font-semibold pku-badge-b">
                        B类 · 0自建后端
                      </span>
                      拼好课与 PDFMathTranslate 直连已有稳定在线站；Stirling-PDF 等重运维方向暂不建服，挂伪门投票先验真需。
                    </p>
                  </div>
                </div>

                <div className="pku-surface rounded-2xl p-5">
                  <h3 className="text-sm font-bold text-ink">
                    4. 两轮校园用户验证与迭代闭环
                  </h3>
                  <ul className="mt-2.5 space-y-2 pl-4 text-xs leading-relaxed text-ink-secondary">
                    <li>
                      <strong className="text-ink">第一轮（可用性走查 · 15–20 人）：</strong>
                      邀请不同院系非 CS 同学试用 5 款内置工具与 PKU-Art / PKUElectiveHelper 指南，排查卡点与表述歧义，迭代文案与默认示例。
                    </li>
                    <li>
                      <strong className="text-ink">第二轮（场景化分发 · 期末/选课周）：</strong>
                      在班级群/院系社群定向投放，汇总各卡打开率、完成率、外链点击率与 4 项伪门投票，导出 CSV 作为《创业思维》课程结项汇报依据并确定 v2 研发优先级。
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
