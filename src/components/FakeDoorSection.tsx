import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  MessageSquarePlus,
  Send,
  ThumbsUp,
} from 'lucide-react';
import { FAKE_DOOR_ITEMS } from '../data/toolsCatalog';
import type {
  AnalyticsState,
  FakeDoorId,
  FeaturedToolId,
  ScenarioTag,
} from '../types';
import {
  hasVotedFakeDoor,
  submitPainPoint,
  voteFakeDoor,
} from '../utils/analytics';

export interface FakeDoorSectionProps {
  analyticsState: AnalyticsState;
  onOpenRelatedTool?: (toolId: FeaturedToolId) => void;
  onOpenValidation: () => void;
}

const SCENARIO_OPTIONS: readonly { value: ScenarioTag | 'other'; label: string }[] = [
  { value: 'finals', label: '期末冲刺与复习' },
  { value: 'course-selection', label: '选课排课与评课' },
  { value: 'paper', label: '论文排版与文献' },
  { value: 'campus', label: '教学网与校园效率' },
  { value: 'other', label: '其他校园痛点' },
];

export function FakeDoorSection({
  analyticsState,
  onOpenRelatedTool,
  onOpenValidation,
}: FakeDoorSectionProps) {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [facultyOrMajor, setFacultyOrMajor] = useState('');
  const [scenario, setScenario] = useState<ScenarioTag | 'other'>('finals');
  const [painContent, setPainContent] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const voteCounts = analyticsState.fakeDoorVotes;
  const totalVotes = FAKE_DOOR_ITEMS.reduce(
    (sum, item) => sum + (voteCounts[item.id] ?? 0),
    0,
  );
  const maxVotes = Math.max(
    1,
    ...FAKE_DOOR_ITEMS.map((item) => voteCounts[item.id] ?? 0),
  );

  const handleVote = (id: FakeDoorId, title: string) => {
    const result = voteFakeDoor(id);
    if (result.added) {
      setToastMessage(`已为「${title}」投出 1 票！可在顶部「创业验证看板」查看实时需求排行。`);
    } else {
      setToastMessage(`你已经为「${title}」投过票啦，感谢参与 v2 需求测温！`);
    }
  };

  const handleSubmitPainPoint = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const res = submitPainPoint({
      facultyOrMajor,
      scenario,
      content: painContent,
    });
    if (!res.ok) {
      setFormError(res.error ?? '提交失败，请补充你的需求描述');
      return;
    }

    setPainContent('');
    setFormSuccess('已记录到本机验证数据！点击右侧「查看验证看板」可立即看到你的反馈。');
  };

  return (
    <section
      id="fake-door-section"
      className="mt-14 scroll-mt-24 border-t border-border pt-12"
    >
      {/* Section Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-pku-border bg-pku-soft px-3 py-1 text-xs font-semibold text-pku">
            <Flame className="h-3.5 w-3.5" />
            创业小组需求测温 · 伪门实验
          </span>
          <h2 className="mt-3 font-serif text-xl font-bold text-ink sm:text-2xl">
            下一期你想先用上什么？（创业小组需求测温）
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
            v1 坚持零后端先交付最刚需的 11 个场景；下面 4 个进阶方向需要服务器或深度打包，哪一个票数最高，下一期就优先做哪一个。
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenValidation}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:border-pku-border hover:bg-pku-soft hover:text-pku sm:self-auto"
        >
          查看全部投票统计 ({totalVotes} 票)
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live vote feedback toast */}
      {toastMessage && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-2.5 text-xs font-medium text-tier-a"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toastMessage}
          </span>
          <button
            type="button"
            onClick={onOpenValidation}
            className="font-semibold underline underline-offset-2 hover:opacity-80"
          >
            打开验证看板 →
          </button>
        </div>
      )}

      {/* 4 Fake-Door Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {FAKE_DOOR_ITEMS.map((item) => {
          const votes = voteCounts[item.id] ?? 0;
          const voted =
            analyticsState.userVotedFakeDoors.includes(item.id) ||
            hasVotedFakeDoor(item.id);
          const sharePercent =
            totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          const barWidth =
            votes > 0 ? Math.max(8, Math.round((votes / maxVotes) * 100)) : 0;

          return (
            <div
              key={item.id}
              className="pku-surface flex flex-col rounded-2xl p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="rounded-full border border-border bg-paper px-2.5 py-0.5 text-[11px] font-semibold text-ink-secondary">
                  {item.badge}
                </span>
                <span className="text-xs font-semibold text-pku">
                  {votes} 票
                  {totalVotes > 0 && (
                    <span className="ml-1 font-normal text-ink-muted">
                      ({sharePercent}%)
                    </span>
                  )}
                </span>
              </div>

              <h3 className="mt-3 text-base font-bold text-ink">
                {item.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                {item.subtitle}
              </p>

              <div className="mt-3 space-y-1.5 rounded-xl bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
                <p className="m-0">
                  <strong className="font-semibold text-ink">现状痛点：</strong>
                  {item.painPoint}
                </p>
                <p className="m-0">
                  <strong className="font-semibold text-ink">v2 思路：</strong>
                  {item.plannedApproach}
                </p>
              </div>

              {/* Relative vote bar */}
              <div className="mt-3.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-paper-subtle">
                  <div
                    className="h-full rounded-full bg-pku transition-all duration-300"
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>

              {/* Footer actions */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
                  {item.backedByRepo && item.backedByUrl && (
                    <a
                      href={item.backedByUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono hover:text-pku hover:underline"
                    >
                      {item.backedByRepo}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {item.relatedToolId && onOpenRelatedTool && (
                    <button
                      type="button"
                      onClick={() => onOpenRelatedTool(item.relatedToolId!)}
                      className="font-medium text-tier-a hover:underline"
                    >
                      先用现有工具 →
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={voted}
                  onClick={() => handleVote(item.id, item.title)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                    voted
                      ? 'cursor-default border border-tier-a-border bg-tier-a-soft text-tier-a'
                      : 'bg-pku text-white shadow-2xs hover:bg-pku-hover'
                  }`}
                >
                  {voted ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      已投票 ✓
                    </>
                  ) : (
                    <>
                      <ThumbsUp className="h-3.5 w-3.5" />
                      我也需要
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline Pain Point Submission Form */}
      <div className="pku-surface mt-6 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-pku" />
            <h3 className="text-base font-bold text-ink">
              还有更折磨你的校园 / 学习痛点？
            </h3>
          </div>
          <span className="rounded-full bg-paper-subtle px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
            已收录 {analyticsState.painPoints.length} 条同学反馈
          </span>
        </div>
        <p className="mt-1 text-xs text-ink-secondary">
          告诉我们哪个选课、写论文、复习或日常校园流程最让你抓狂，提交后将实时汇总进「创业验证看板」作为小组下轮选题依据。
        </p>

        <form
          onSubmit={handleSubmitPainPoint}
          className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[180px_180px_1fr_auto]"
        >
          <input
            type="text"
            value={facultyOrMajor}
            onChange={(e) => setFacultyOrMajor(e.target.value)}
            placeholder="院系/年级（选填，如 经院大二）"
            aria-label="院系或年级（选填）"
            className="rounded-xl border border-border bg-paper px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-pku focus:bg-card focus:outline-none sm:text-sm"
          />

          <select
            value={scenario}
            onChange={(e) =>
              setScenario(e.target.value as ScenarioTag | 'other')
            }
            aria-label="痛点所属场景"
            className="rounded-xl border border-border bg-paper px-3 py-2 text-xs text-ink focus:border-pku focus:bg-card focus:outline-none sm:text-sm"
          >
            {SCENARIO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={painContent}
            onChange={(e) => {
              setPainContent(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="一句话写下你的痛点或想找的开源工具（至少 4 个字）..."
            aria-label="痛点描述"
            className="rounded-xl border border-border bg-paper px-3.5 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-pku focus:bg-card focus:outline-none sm:text-sm"
          />

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-xs font-semibold text-paper transition-colors hover:bg-pku sm:text-sm"
          >
            <Send className="h-3.5 w-3.5" />
            提交痛点
          </button>
        </form>

        {formError && (
          <p role="alert" className="mt-2.5 m-0 text-xs font-medium text-red-700">
            {formError}
          </p>
        )}

        {formSuccess && (
          <div
            role="status"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft px-3.5 py-2 text-xs font-medium text-tier-a"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {formSuccess}
            </span>
            <button
              type="button"
              onClick={onOpenValidation}
              className="font-semibold underline underline-offset-2"
            >
              查看验证看板 →
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
