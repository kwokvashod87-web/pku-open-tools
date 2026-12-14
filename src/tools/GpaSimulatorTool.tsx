import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ClipboardPaste,
  Download,
  ExternalLink,
  HelpCircle,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { downloadTextFile, trackEvent } from '../utils/analytics';
import type { BuiltInToolProps } from '../types';
import {
  DEFAULT_GPA_OPTIONS,
  SPECIAL_GRADE_LIST,
  SPECIAL_GRADE_META,
  calculateGpaSummary,
  computeCourseGpaImpact,
  createSamplePkuCourses,
  evaluateCourseGrade,
  exportGpaCoursesCsv,
  parsePastedGrades,
  scoreToPkuGpa,
  solveTargetGpa,
} from './pku/gpaMath';
import type {
  CourseGradeKind,
  GpaCalcOptions,
  GpaCourse,
  SpecialGrade,
} from './pku/gpaMath';

const STORAGE_KEY = 'pku_openbox_gpa_state_v1';

interface PersistedGpaState {
  courses: GpaCourse[];
  options: GpaCalcOptions;
  isUsingSample: boolean;
}

const SAMPLE_PASTE_EXAMPLE = `2025-2026学年 第1学期\t02531180\t宏观经济学\t专业必修\t4.0\t91\t3.85
2025-2026学年 第1学期\t02430010\t政治学原理\t专业必修\t3.0\t88\t3.73
2025-2026学年 第1学期\t02031020\t中国古代文学史（上）\t通识核心\t3.0\t93\t3.91
2025-2026学年 第1学期\t00131420\t高等数学 B（一）\t全校必修\t4.0\t82\t3.39
2025-2026学年 第1学期\t03930110\t太极拳\t体育\t1.0\tP\t-`;

const SCORE_REFERENCE_TABLE = [100, 95, 90, 85, 80, 75, 70, 60] as const;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function loadInitialState(): PersistedGpaState {
  if (typeof window === 'undefined') {
    return {
      courses: createSamplePkuCourses(),
      options: { ...DEFAULT_GPA_OPTIONS },
      isUsingSample: true,
    };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        courses: createSamplePkuCourses(),
        options: { ...DEFAULT_GPA_OPTIONS },
        isUsingSample: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedGpaState>;
    if (!Array.isArray(parsed.courses)) {
      return {
        courses: createSamplePkuCourses(),
        options: { ...DEFAULT_GPA_OPTIONS },
        isUsingSample: true,
      };
    }
    const validCourses: GpaCourse[] = parsed.courses
      .filter((c): c is GpaCourse => Boolean(c && typeof c.id === 'string' && typeof c.name === 'string'))
      .map((c) => ({
        id: c.id,
        name: c.name,
        semester: typeof c.semester === 'string' && c.semester ? c.semester : '未分组学期',
        credits: Number.isFinite(c.credits) && c.credits > 0 ? c.credits : 2,
        gradeKind:
          c.gradeKind === 'numeric' ||
          SPECIAL_GRADE_LIST.includes(c.gradeKind as SpecialGrade)
            ? c.gradeKind
            : 'numeric',
        score: Number.isFinite(c.score) ? Math.min(100, Math.max(0, c.score)) : 85,
        isSimulated: Boolean(c.isSimulated),
        included: c.included !== false,
      }));
    return {
      courses: validCourses,
      options: {
        includeFailInGpaDenominator:
          parsed.options?.includeFailInGpaDenominator ??
          DEFAULT_GPA_OPTIONS.includeFailInGpaDenominator,
      },
      isUsingSample: Boolean(parsed.isUsingSample),
    };
  } catch {
    return {
      courses: createSamplePkuCourses(),
      options: { ...DEFAULT_GPA_OPTIONS },
      isUsingSample: true,
    };
  }
}

function formatDelta(delta: number): string {
  const sign = delta >= 0 ? '+' : '';
  return `${sign}${delta.toFixed(3)}`;
}

export function GpaSimulatorTool({ onBack, onNavigateTool }: BuiltInToolProps) {
  const initial = useMemo(() => loadInitialState(), []);
  const [courses, setCourses] = useState<GpaCourse[]>(initial.courses);
  const [options, setOptions] = useState<GpaCalcOptions>(initial.options);
  const [isUsingSample, setIsUsingSample] = useState<boolean>(initial.isUsingSample);
  const [toast, setToast] = useState<string | null>(null);
  const [showRuleTooltip, setShowRuleTooltip] = useState(false);

  // Add-course form state
  const [newName, setNewName] = useState('');
  const [newSemester, setNewSemester] = useState('2026-2027 秋季（期末估分）');
  const [newCredits, setNewCredits] = useState('3');
  const [newGradeKind, setNewGradeKind] = useState<CourseGradeKind>('numeric');
  const [newScore, setNewScore] = useState('88');
  const [newIsSimulated, setNewIsSimulated] = useState(true);

  // Target GPA reverse solver state
  const [targetCurrentGpa, setTargetCurrentGpa] = useState('');
  const [targetCurrentCredits, setTargetCurrentCredits] = useState('');
  const [targetRemainingCredits, setTargetRemainingCredits] = useState('9');
  const [targetGoalGpa, setTargetGoalGpa] = useState('3.75');
  const [solverAutoSynced, setSolverAutoSynced] = useState(true);

  // Smart paste importer modal state
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteDefaultSemester, setPasteDefaultSemester] = useState('2025-2026 秋季');
  const [pasteMarkSimulated, setPasteMarkSimulated] = useState(false);

  const summary = useMemo(
    () => calculateGpaSummary(courses, options),
    [courses, options],
  );

  // Persist to localStorage automatically
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: PersistedGpaState = { courses, options, isUsingSample };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }, [courses, options, isUsingSample]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Sync solver defaults from current official (or overall) GPA when auto-sync is enabled
  const effectiveSolverCurrentGpa = useMemo(() => {
    if (!solverAutoSynced) return Number(targetCurrentGpa);
    if (summary.officialOnlyGpa !== null && summary.officialOnlyCredits > 0) {
      return Number(summary.officialOnlyGpa.toFixed(4));
    }
    return Number(summary.overallGpa.toFixed(4));
  }, [solverAutoSynced, targetCurrentGpa, summary.officialOnlyGpa, summary.officialOnlyCredits, summary.overallGpa]);

  const effectiveSolverCurrentCredits = useMemo(() => {
    if (!solverAutoSynced) return Number(targetCurrentCredits);
    if (summary.officialOnlyCredits > 0) return summary.officialOnlyCredits;
    return summary.gpaCredits;
  }, [solverAutoSynced, targetCurrentCredits, summary.officialOnlyCredits, summary.gpaCredits]);

  const simulatedTotalCredits = useMemo(
    () =>
      courses
        .filter((c) => c.included && c.isSimulated && c.gradeKind === 'numeric')
        .reduce((acc, c) => acc + c.credits, 0),
    [courses],
  );

  const solverResult = useMemo(
    () =>
      solveTargetGpa({
        currentGpa: effectiveSolverCurrentGpa,
        currentCredits: effectiveSolverCurrentCredits,
        remainingCredits: Number(targetRemainingCredits),
        targetGpa: Number(targetGoalGpa),
      }),
    [
      effectiveSolverCurrentGpa,
      effectiveSolverCurrentCredits,
      targetRemainingCredits,
      targetGoalGpa,
    ],
  );

  // Group courses by semester preserving order
  const groupedCourses = useMemo(() => {
    const map = new Map<string, GpaCourse[]>();
    for (const c of courses) {
      const key = c.semester.trim() || '未分组学期';
      const arr = map.get(key);
      if (arr) arr.push(c);
      else map.set(key, [c]);
    }
    return Array.from(map.entries());
  }, [courses]);

  const existingSemesters = useMemo(
    () => Array.from(new Set(courses.map((c) => c.semester.trim()).filter(Boolean))),
    [courses],
  );

  const pastePreview = useMemo(
    () => parsePastedGrades(pasteText, pasteDefaultSemester),
    [pasteText, pasteDefaultSemester],
  );

  function showToast(msg: string) {
    setToast(msg);
  }

  function handleLoadSample() {
    const sample = createSamplePkuCourses();
    setCourses(sample);
    setIsUsingSample(true);
    setSolverAutoSynced(true);
    setTargetRemainingCredits('9');
    setTargetGoalGpa('3.75');
    trackEvent('tool_complete', 'gpa', '加载北大示例成绩单', { count: sample.length });
    showToast('已加载北大文社经管示例成绩单（含 3 门期末模拟估分课）');
  }

  function handleClearAll() {
    setCourses([]);
    setIsUsingSample(false);
    showToast('已清空当前课程列表，可直接粘贴导入或加载示例');
  }

  function handleAddCourse(e: React.FormEvent) {
    e.preventDefault();
    const creditsNum = Number(newCredits);
    const scoreNum = Number(newScore);
    if (!newName.trim()) {
      showToast('请先填写课程名称');
      return;
    }
    if (!Number.isFinite(creditsNum) || creditsNum <= 0 || creditsNum > 20) {
      showToast('请输入合法学分（0.5–20）');
      return;
    }
    if (
      newGradeKind === 'numeric' &&
      (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > 100)
    ) {
      showToast('百分制成绩需在 0–100 之间');
      return;
    }

    const created: GpaCourse = {
      id: makeId('course'),
      name: newName.trim(),
      semester: newSemester.trim() || '2026-2027 秋季',
      credits: creditsNum,
      gradeKind: newGradeKind,
      score: newGradeKind === 'numeric' ? Math.round(scoreNum * 10) / 10 : 0,
      isSimulated: newIsSimulated,
      included: true,
    };

    setCourses((prev) => [...prev, created]);
    setIsUsingSample(false);
    setNewName('');
    showToast(`已添加「${created.name}」`);
  }

  function updateCourse(id: string, patch: Partial<GpaCourse>) {
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setIsUsingSample(false);
  }

  function removeCourse(id: string) {
    setCourses((prev) => prev.filter((c) => c.id !== id));
    setIsUsingSample(false);
  }

  function handleApplyPaste(mode: 'append' | 'replace') {
    if (pastePreview.rows.length === 0) {
      showToast('还没有可导入的成绩行，请检查粘贴内容格式');
      return;
    }
    const imported: GpaCourse[] = pastePreview.rows.map((row) => ({
      id: makeId('imp'),
      name: row.name,
      semester: row.semester,
      credits: row.credits,
      gradeKind: row.gradeKind,
      score: row.score,
      isSimulated: pasteMarkSimulated,
      included: true,
    }));

    setCourses((prev) => (mode === 'replace' ? imported : [...prev, ...imported]));
    setIsUsingSample(false);
    setPasteModalOpen(false);
    setPasteText('');
    trackEvent('tool_complete', 'gpa', '粘贴导入成绩单', {
      count: imported.length,
      mode,
    });
    showToast(
      `成功${mode === 'replace' ? '替换并' : ''}导入 ${imported.length} 门课程`,
    );
  }

  function handleExportCsv() {
    if (courses.length === 0) {
      showToast('当前没有可导出的课程数据');
      return;
    }
    const csv = exportGpaCoursesCsv(courses, summary, options);
    const today = new Date().toISOString().slice(0, 10);
    downloadTextFile(`pku-gpa-${today}.csv`, csv, 'text/csv;charset=utf-8');
    trackEvent('tool_complete', 'gpa', '导出绩点 CSV', {
      courses: courses.length,
      gpa: Number(summary.overallGpa.toFixed(4)),
    });
    showToast('已下载 UTF-8 CSV 成绩单（可直接用 Excel / WPS 打开）');
  }

  function handleConfirmTargetCalc() {
    trackEvent('tool_complete', 'gpa', '目标绩点反推', {
      targetGpa: Number(targetGoalGpa) || 0,
      status: solverResult.status,
    });
    showToast('已更新目标绩点反推结果');
  }

  function handleSyncSolverFromTable() {
    setSolverAutoSynced(true);
    if (simulatedTotalCredits > 0) {
      setTargetRemainingCredits(String(simulatedTotalCredits));
    }
    showToast('已同步当前已出分绩点与待估分学分');
  }

  function handleSwitchSolverManual() {
    if (solverAutoSynced) {
      setTargetCurrentGpa(effectiveSolverCurrentGpa.toFixed(3));
      setTargetCurrentCredits(String(effectiveSolverCurrentCredits));
      setSolverAutoSynced(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="pku-surface rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="pku-badge-a inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
                <Calculator className="h-3.5 w-3.5" />
                A 类即用 · 纯本地计算 · 0 登录
              </span>
            </div>
            <h1 className="font-serif text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              北大绩点计算与出分模拟器
            </h1>
            <p className="max-w-2xl text-sm text-ink-secondary">
              严格遵循北京大学官方二次方公式{' '}
              <code className="rounded bg-paper-subtle px-1.5 py-0.5 font-mono text-xs text-pku">
                GPA = 4 − 3 × (100 − x)² / 1600 (x ≥ 60)
              </code>
              ，支持多学期趋势对比、期末估分滑块试算、P/NP 策略排查与目标绩点精确反推。所有成绩仅保存在你的浏览器本地。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pku px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-pku-hover"
            >
              <Sparkles className="h-3.5 w-3.5" />
              加载北大示例成绩单
            </button>
            <button
              type="button"
              onClick={() => setPasteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-tier-a-border bg-tier-a-soft px-3.5 py-2 text-xs font-medium text-tier-a transition hover:border-tier-a"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              粘贴导入门户 / Excel
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-ink transition hover:border-border-strong hover:bg-paper"
            >
              <Download className="h-3.5 w-3.5" />
              导出 CSV
            </button>
            {courses.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-ink-muted transition hover:border-pku-border hover:bg-pku-soft hover:text-pku"
                title="清空当前列表"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                清空
              </button>
            )}
          </div>
        </div>

        {isUsingSample && courses.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft/70 px-3.5 py-2 text-xs text-tier-a">
            <span>
              当前载入的是<strong>北大文社经管示例成绩单</strong>，你可以直接拖动最下方「期末估分」滑块看总绩点实时变化，或点击「粘贴导入」换上自己的成绩。
            </span>
            <button
              type="button"
              onClick={handleClearAll}
              className="shrink-0 font-medium underline underline-offset-2 hover:text-ink"
            >
              清空并从零录入
            </button>
          </div>
        )}
      </section>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-2.5 text-sm font-medium text-tier-a shadow-xs"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top KPI Cards */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="pku-surface rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">总平均学分绩点 (GPA)</span>
            {summary.simulatedDelta !== null && (
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  summary.simulatedDelta >= 0
                    ? 'bg-tier-a-soft text-tier-a'
                    : 'bg-pku-soft text-pku'
                }`}
              >
                估分 {formatDelta(summary.simulatedDelta)}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-serif text-3xl font-bold tabular-nums text-pku">
              {summary.gpaCredits > 0 ? summary.overallGpa.toFixed(3) : '0.000'}
            </span>
            <span className="text-xs text-ink-muted">/ 4.000</span>
          </div>
          <p className="mt-1.5 text-xs text-ink-secondary">
            {summary.officialOnlyGpa !== null && summary.simulatedCount > 0
              ? `不含 ${summary.simulatedCount} 门估分课：${summary.officialOnlyGpa.toFixed(3)}`
              : `已纳入 ${summary.includedCourseCount} 门有效课程`}
          </p>
        </div>

        <div className="pku-surface rounded-2xl p-4">
          <span className="text-xs font-medium text-ink-muted">百分制加权均分</span>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-serif text-3xl font-bold tabular-nums text-ink">
              {summary.weightedAverageScore !== null
                ? summary.weightedAverageScore.toFixed(2)
                : '--'}
            </span>
            <span className="text-xs text-ink-muted">分</span>
          </div>
          <p className="mt-1.5 text-xs text-ink-secondary">
            仅统计纳入 GPA 计算的百分制课程
          </p>
        </div>

        <div className="pku-surface rounded-2xl p-4">
          <span className="text-xs font-medium text-ink-muted">计绩点学分 / 已获总学分</span>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-serif text-3xl font-bold tabular-nums text-tier-a">
              {summary.gpaCredits}
            </span>
            <span className="text-sm text-ink-muted">/ {summary.earnedCredits} 学分</span>
          </div>
          <p className="mt-1.5 text-xs text-ink-secondary">
            含 P/NP 学分 {summary.pnpCredits}（P 计入已获学分、不进分母）
          </p>
        </div>

        <div className="pku-surface relative rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">不及格（F / &lt;60）规则</span>
            <button
              type="button"
              onClick={() => setShowRuleTooltip((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-pku"
              aria-label="查看北大绩点规则说明"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              说明
            </button>
          </div>
          <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-paper px-3 py-2">
            <span className="text-xs font-medium text-ink">
              {options.includeFailInGpaDenominator
                ? 'F 计入分母（按 0 绩点）'
                : 'F 不计入 GPA 分母'}
            </span>
            <input
              type="checkbox"
              checked={options.includeFailInGpaDenominator}
              onChange={(e) =>
                setOptions((prev) => ({
                  ...prev,
                  includeFailInGpaDenominator: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-pku"
            />
          </label>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">
            P / NP / W / I / EX 始终不进入 GPA 分母
          </p>

          {showRuleTooltip && (
            <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-xl border border-border-strong bg-card p-3.5 text-xs leading-relaxed text-ink-secondary shadow-lg">
              <div className="mb-1 flex items-center justify-between font-semibold text-ink">
                <span>北大特殊成绩计算说明</span>
                <button
                  type="button"
                  onClick={() => setShowRuleTooltip(false)}
                  className="text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong>P / EX</strong>：获得相应学分，不计入 GPA 分母。
                </li>
                <li>
                  <strong>NP / W / I</strong>：不获得学分，不计入 GPA 分母。
                </li>
                <li>
                  <strong>F / &lt;60 分</strong>：勾选时按 0 绩点计入分母（严格估算/外申常用）；取消勾选则按北大教务规则「不及格不计入平均学分绩点」。
                </li>
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Main Two-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Add Form & Multi-Semester Course Lists */}
        <div className="space-y-5 lg:col-span-8">
          {/* Quick Add Course Form */}
          <form
            onSubmit={handleAddCourse}
            className="pku-surface rounded-2xl p-4 sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Plus className="h-4 w-4 text-pku" />
                添加单门课程 / 期末估分课
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={newIsSimulated}
                  onChange={(e) => setNewIsSimulated(e.target.checked)}
                  className="h-3.5 w-3.5 accent-pku"
                />
                <span>设为「模拟估分」（开启实时滑块）</span>
              </label>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  课程名称
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="如：宏观经济学"
                  className="w-full rounded-xl border border-border bg-paper px-3 py-2 text-sm text-ink outline-none transition focus:border-pku focus:bg-card"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  所属学期
                </label>
                <input
                  type="text"
                  list="pku-gpa-semesters"
                  value={newSemester}
                  onChange={(e) => setNewSemester(e.target.value)}
                  placeholder="2026-2027 秋季"
                  className="w-full rounded-xl border border-border bg-paper px-3 py-2 text-sm text-ink outline-none transition focus:border-pku focus:bg-card"
                />
                <datalist id="pku-gpa-semesters">
                  {existingSemesters.map((s) => (
                    <option key={s} value={s} />
                  ))}
                  <option value="2025-2026 秋季" />
                  <option value="2025-2026 春季" />
                  <option value="2026-2027 秋季（期末估分）" />
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:col-span-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                    学分
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="20"
                    value={newCredits}
                    onChange={(e) => setNewCredits(e.target.value)}
                    className="w-full rounded-xl border border-border bg-paper px-2.5 py-2 text-sm tabular-nums text-ink outline-none transition focus:border-pku focus:bg-card"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                    计分方式
                  </label>
                  <select
                    value={newGradeKind}
                    onChange={(e) => setNewGradeKind(e.target.value as CourseGradeKind)}
                    className="w-full rounded-xl border border-border bg-paper px-2 py-2 text-sm text-ink outline-none transition focus:border-pku focus:bg-card"
                  >
                    <option value="numeric">百分制</option>
                    {SPECIAL_GRADE_LIST.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-end gap-2 sm:col-span-2">
                {newGradeKind === 'numeric' ? (
                  <div className="flex-1">
                    <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                      分数
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={newScore}
                      onChange={(e) => setNewScore(e.target.value)}
                      className="w-full rounded-xl border border-border bg-paper px-2.5 py-2 text-sm tabular-nums text-ink outline-none transition focus:border-pku focus:bg-card"
                    />
                  </div>
                ) : (
                  <div className="flex-1 rounded-xl border border-dashed border-border-strong bg-paper px-2 py-2 text-center text-xs font-medium text-ink-secondary">
                    {newGradeKind}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-ink-muted">
                {newGradeKind === 'numeric'
                  ? `预览单科绩点：${scoreToPkuGpa(Number(newScore)).toFixed(3)}`
                  : SPECIAL_GRADE_META[newGradeKind].shortDesc}
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-pku px-4 py-2 text-xs font-medium text-white transition hover:bg-pku-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                加入成绩单
              </button>
            </div>
          </form>

          {/* Multi-Semester Course Groups */}
          {groupedCourses.length === 0 ? (
            <div className="pku-surface flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
              <Calculator className="h-10 w-10 text-ink-muted/60" />
              <h3 className="mt-3 font-serif text-lg font-semibold text-ink">
                还没有录入课程成绩
              </h3>
              <p className="mt-1 max-w-md text-xs text-ink-secondary">
                你可以一键载入北大示例成绩单体验估分滑块，或者直接从校内门户 / ISOP / Excel 复制成绩表粘贴导入。
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pku px-4 py-2 text-xs font-medium text-white hover:bg-pku-hover"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  加载北大示例成绩单
                </button>
                <button
                  type="button"
                  onClick={() => setPasteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-2 text-xs font-medium text-tier-a hover:border-tier-a"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  粘贴导入成绩单
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedCourses.map(([semesterName, semCourses]) => {
                const semStat = summary.semesters.find(
                  (s) => s.semester === semesterName,
                );
                return (
                  <section
                    key={semesterName}
                    className="pku-surface overflow-hidden rounded-2xl"
                  >
                    {/* Semester Group Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-paper-subtle/75 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif text-base font-bold text-ink">
                          {semesterName}
                        </h3>
                        {semStat?.hasSimulated && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-pku-border bg-pku-soft px-2 py-0.5 text-[11px] font-medium text-pku">
                            <Sliders className="h-3 w-3" />
                            含模拟估分
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
                        <span>
                          学期绩点{' '}
                          <strong className="font-mono text-sm text-pku">
                            {semStat && semStat.gpaCredits > 0
                              ? semStat.gpa.toFixed(3)
                              : '--'}
                          </strong>
                        </span>
                        <span className="text-border-strong">|</span>
                        <span>
                          计绩点 {semStat?.gpaCredits ?? 0} 学分 · 已获{' '}
                          {semStat?.earnedCredits ?? 0} 学分
                        </span>
                      </div>
                    </div>

                    {/* Courses inside Semester */}
                    <div className="divide-y divide-border">
                      {semCourses.map((course) => {
                        const evalResult = evaluateCourseGrade(course, options);
                        const impact = computeCourseGpaImpact(
                          courses,
                          course.id,
                          options,
                        );

                        return (
                          <div
                            key={course.id}
                            className={`px-4 py-3 transition ${
                              !course.included
                                ? 'bg-paper-subtle/40 opacity-60'
                                : course.isSimulated
                                  ? 'bg-pku-soft/25'
                                  : 'bg-card'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
                              {/* Include toggle */}
                              <input
                                type="checkbox"
                                checked={course.included}
                                onChange={(e) =>
                                  updateCourse(course.id, {
                                    included: e.target.checked,
                                  })
                                }
                                title="取消勾选可暂时从总绩点中排除此课（方便试算）"
                                className="h-4 w-4 shrink-0 accent-pku"
                              />

                              {/* Course Name */}
                              <input
                                type="text"
                                value={course.name}
                                onChange={(e) =>
                                  updateCourse(course.id, { name: e.target.value })
                                }
                                aria-label="课程名称"
                                className="min-w-[140px] flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium text-ink outline-none transition hover:border-border focus:border-pku focus:bg-card"
                              />

                              {/* Credits */}
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0.5"
                                  max="20"
                                  value={course.credits}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    if (Number.isFinite(val) && val > 0) {
                                      updateCourse(course.id, { credits: val });
                                    }
                                  }}
                                  aria-label="学分"
                                  className="w-14 rounded-lg border border-border bg-paper px-2 py-1 text-center text-xs font-medium tabular-nums text-ink outline-none focus:border-pku focus:bg-card"
                                />
                                <span className="text-[11px] text-ink-muted">学分</span>
                              </div>

                              {/* Grade kind & score */}
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={course.gradeKind}
                                  onChange={(e) =>
                                    updateCourse(course.id, {
                                      gradeKind: e.target.value as CourseGradeKind,
                                      score:
                                        e.target.value === 'numeric' && course.score === 0
                                          ? 85
                                          : course.score,
                                    })
                                  }
                                  aria-label="成绩类型"
                                  className="rounded-lg border border-border bg-paper px-2 py-1 text-xs font-medium text-ink outline-none focus:border-pku focus:bg-card"
                                >
                                  <option value="numeric">百分</option>
                                  {SPECIAL_GRADE_LIST.map((g) => (
                                    <option key={g} value={g}>
                                      {g}
                                    </option>
                                  ))}
                                </select>

                                {course.gradeKind === 'numeric' ? (
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.5"
                                    value={course.score}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      if (Number.isFinite(val)) {
                                        updateCourse(course.id, {
                                          score: Math.min(100, Math.max(0, val)),
                                        });
                                      }
                                    }}
                                    aria-label="分数"
                                    className="w-16 rounded-lg border border-border bg-paper px-2 py-1 text-center text-xs font-semibold tabular-nums text-ink outline-none focus:border-pku focus:bg-card"
                                  />
                                ) : (
                                  <span className="inline-flex w-16 items-center justify-center rounded-lg border border-border bg-paper-subtle px-2 py-1 text-xs font-semibold text-ink-secondary">
                                    {course.gradeKind}
                                  </span>
                                )}
                              </div>

                              {/* Computed Single GPA + Overall Impact */}
                              <div className="flex min-w-[116px] items-center justify-end gap-1.5">
                                <span
                                  className={`font-mono text-xs font-semibold tabular-nums ${
                                    evalResult.gpa === null
                                      ? 'text-ink-muted'
                                      : evalResult.isFailing
                                        ? 'text-pku'
                                        : 'text-ink'
                                  }`}
                                >
                                  {evalResult.gpa !== null
                                    ? evalResult.gpa.toFixed(3)
                                    : '不计GPA'}
                                </span>
                                {impact !== null && (
                                  <span
                                    title="该课程对当前总绩点的拉动/拖累值"
                                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                                      impact >= 0
                                        ? 'bg-tier-a-soft text-tier-a'
                                        : 'bg-pku-soft text-pku'
                                    }`}
                                  >
                                    {impact >= 0 ? '+' : ''}
                                    {impact.toFixed(2)}
                                  </span>
                                )}
                              </div>

                              {/* Toggle simulated slider & Delete */}
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCourse(course.id, {
                                      isSimulated: !course.isSimulated,
                                    })
                                  }
                                  title={
                                    course.isSimulated
                                      ? '关闭估分滑块（转为已出分）'
                                      : '开启估分滑块试算'
                                  }
                                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                    course.isSimulated
                                      ? 'border-pku-border bg-pku-soft text-pku'
                                      : 'border-border bg-card text-ink-muted hover:border-border-strong hover:text-ink'
                                  }`}
                                >
                                  估分
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeCourse(course.id)}
                                  aria-label={`删除 ${course.name}`}
                                  className="rounded-lg p-1.5 text-ink-muted transition hover:bg-pku-soft hover:text-pku"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Live Simulation Slider Row */}
                            {course.isSimulated &&
                              course.gradeKind === 'numeric' &&
                              course.included && (
                                <div className="mt-2.5 flex flex-wrap items-center gap-3 rounded-xl border border-pku-border/80 bg-card px-3 py-2">
                                  <div className="flex items-center gap-1.5 text-xs font-medium text-pku">
                                    <Sliders className="h-3.5 w-3.5" />
                                    <span>模拟出分</span>
                                    <span className="font-mono text-sm font-bold tabular-nums">
                                      {course.score} 分
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={60}
                                    max={100}
                                    step={1}
                                    value={Math.max(60, Math.min(100, Math.round(course.score)))}
                                    onChange={(e) =>
                                      updateCourse(course.id, {
                                        score: Number(e.target.value),
                                      })
                                    }
                                    aria-label={`${course.name} 模拟分数滑块`}
                                    className="h-1.5 min-w-[140px] flex-1 cursor-pointer accent-pku"
                                  />
                                  <div className="flex items-center gap-1">
                                    {[75, 80, 85, 90, 95].map((preset) => (
                                      <button
                                        key={preset}
                                        type="button"
                                        onClick={() =>
                                          updateCourse(course.id, { score: preset })
                                        }
                                        className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] transition ${
                                          Math.round(course.score) === preset
                                            ? 'bg-pku text-white'
                                            : 'bg-paper text-ink-secondary hover:bg-paper-subtle'
                                        }`}
                                      >
                                        {preset}
                                      </button>
                                    ))}
                                  </div>
                                  {impact !== null && (
                                    <span
                                      className={`ml-auto font-mono text-xs font-semibold tabular-nums ${
                                        impact >= 0 ? 'text-tier-a' : 'text-pku'
                                      }`}
                                    >
                                      对总绩点 {formatDelta(impact)}
                                    </span>
                                  )}
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Sidebar: Target GPA Reverse Solver + Semester Trend Bar Chart + Formula Ref */}
        <aside className="space-y-5 lg:col-span-4">
          {/* Reverse Target GPA Solver */}
          <section className="pku-surface rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-serif text-base font-bold text-ink">
                <Target className="h-4 w-4 text-pku" />
                目标绩点精确反推
              </h2>
              <button
                type="button"
                onClick={handleSyncSolverFromTable}
                className="text-[11px] font-medium text-tier-a underline underline-offset-2 hover:text-ink"
              >
                同步左侧成绩
              </button>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              算清「剩余学分平均考到多少分，才能稳住或冲上目标总绩点」。
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  当前已有绩点
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  max="4"
                  value={
                    solverAutoSynced
                      ? effectiveSolverCurrentGpa.toFixed(3)
                      : targetCurrentGpa
                  }
                  onFocus={handleSwitchSolverManual}
                  onChange={(e) => {
                    setSolverAutoSynced(false);
                    setTargetCurrentGpa(e.target.value);
                  }}
                  className="w-full rounded-xl border border-border bg-paper px-3 py-2 font-mono text-sm tabular-nums text-ink outline-none focus:border-pku focus:bg-card"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  已有计绩点学分
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={
                    solverAutoSynced
                      ? String(effectiveSolverCurrentCredits)
                      : targetCurrentCredits
                  }
                  onFocus={handleSwitchSolverManual}
                  onChange={(e) => {
                    setSolverAutoSynced(false);
                    setTargetCurrentCredits(e.target.value);
                  }}
                  className="w-full rounded-xl border border-border bg-paper px-3 py-2 font-mono text-sm tabular-nums text-ink outline-none focus:border-pku focus:bg-card"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  待出分 / 剩余学分
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={targetRemainingCredits}
                  onChange={(e) => setTargetRemainingCredits(e.target.value)}
                  className="w-full rounded-xl border border-border bg-paper px-3 py-2 font-mono text-sm tabular-nums text-ink outline-none focus:border-pku focus:bg-card"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  目标总绩点
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max="4"
                  value={targetGoalGpa}
                  onChange={(e) => setTargetGoalGpa(e.target.value)}
                  className="w-full rounded-xl border border-border bg-paper px-3 py-2 font-mono text-sm font-semibold tabular-nums text-pku outline-none focus:border-pku focus:bg-card"
                />
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-ink-muted">常用目标：</span>
              {['3.50', '3.65', '3.75', '3.85'].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setTargetGoalGpa(g)}
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] transition ${
                    targetGoalGpa === g
                      ? 'bg-pku text-white'
                      : 'border border-border bg-paper text-ink-secondary hover:border-border-strong'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleConfirmTargetCalc}
              className="mt-3.5 w-full rounded-xl bg-pku py-2 text-xs font-medium text-white transition hover:bg-pku-hover"
            >
              确认反推并记录测算
            </button>

            {/* Solver Result Callout */}
            <div
              className={`mt-4 rounded-xl border p-3.5 ${
                solverResult.status === 'achievable'
                  ? 'border-tier-a-border bg-tier-a-soft/80'
                  : solverResult.status === 'already_met'
                    ? 'border-tier-a-border bg-tier-a-soft'
                    : solverResult.status === 'impossible'
                      ? 'border-pku-border bg-pku-soft'
                      : 'border-border bg-paper'
              }`}
            >
              {solverResult.status === 'achievable' &&
                solverResult.neededScore !== null &&
                solverResult.neededGpa !== null && (
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-medium text-tier-a">
                        待出分课程所需百分制均分
                      </span>
                      <div className="font-serif text-2xl font-bold tabular-nums text-ink">
                        {solverResult.neededScore.toFixed(1)}{' '}
                        <span className="text-xs font-normal text-ink-secondary">
                          分（建议 ≥ {solverResult.recommendedIntScore} 分）
                        </span>
                      </div>
                    </div>
                    <span className="rounded-lg bg-card px-2 py-1 font-mono text-xs font-semibold text-tier-a shadow-2xs">
                      GPA {solverResult.neededGpa.toFixed(3)}
                    </span>
                  </div>
                )}

              {solverResult.status === 'already_met' && (
                <div className="mb-1 text-xs font-semibold text-tier-a">
                  及格即稳超目标（最低 60 分）
                </div>
              )}

              {solverResult.status === 'impossible' &&
                solverResult.maxAchievableGpa !== null && (
                  <div className="mb-1 text-xs font-semibold text-pku">
                    满绩上限：{solverResult.maxAchievableGpa.toFixed(3)}（暂无法达到）
                  </div>
                )}

              <p className="text-xs leading-relaxed text-ink-secondary">
                {solverResult.message}
              </p>
            </div>
          </section>

          {/* Visual Semester GPA Trend Bar Chart (SVG) */}
          <section className="pku-surface rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-serif text-base font-bold text-ink">
                <TrendingUp className="h-4 w-4 text-tier-a" />
                各学期绩点趋势
              </h2>
              <span className="text-[11px] text-ink-muted">满分 4.000</span>
            </div>

            {summary.semesters.filter((s) => s.gpaCredits > 0).length === 0 ? (
              <p className="mt-4 rounded-xl bg-paper py-6 text-center text-xs text-ink-muted">
                录入至少一门百分制课程后显示学期趋势图
              </p>
            ) : (
              <div className="mt-4">
                <svg
                  viewBox="0 0 320 185"
                  className="h-44 w-full overflow-visible"
                  role="img"
                  aria-label="各学期绩点柱状图"
                >
                  {/* Reference horizontal lines */}
                  {[4.0, 3.5, 3.0, 2.0].map((tick) => {
                    const y = 140 - (tick / 4) * 116;
                    return (
                      <g key={tick}>
                        <line
                          x1={28}
                          y1={y}
                          x2={312}
                          y2={y}
                          stroke="#E7E5E0"
                          strokeDasharray={tick === 4.0 ? undefined : '3 3'}
                          strokeWidth={1}
                        />
                        <text
                          x={22}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="9"
                          fill="#71717A"
                          fontFamily="var(--font-mono)"
                        >
                          {tick.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Baseline */}
                  <line
                    x1={28}
                    y1={140}
                    x2={312}
                    y2={140}
                    stroke="#D4D0C8"
                    strokeWidth={1.2}
                  />

                  {/* Bars */}
                  {(() => {
                    const visible = summary.semesters.filter((s) => s.gpaCredits > 0);
                    const slotWidth = 280 / Math.max(visible.length, 1);
                    const barWidth = Math.min(44, Math.max(20, slotWidth * 0.52));

                    return visible.map((sem, idx) => {
                      const cx = 30 + slotWidth * idx + slotWidth / 2;
                      const barHeight = Math.max(4, (sem.gpa / 4) * 116);
                      const y = 140 - barHeight;
                      const shortLabel =
                        sem.semester.length > 10
                          ? `${sem.semester.slice(0, 9)}…`
                          : sem.semester;
                      const fillColor = sem.hasSimulated ? '#8B1A1A' : '#0F766E';

                      return (
                        <g key={sem.semester}>
                          <rect
                            x={cx - barWidth / 2}
                            y={y}
                            width={barWidth}
                            height={barHeight}
                            rx={5}
                            fill={fillColor}
                            opacity={sem.hasSimulated ? 0.88 : 0.92}
                          />
                          <text
                            x={cx}
                            y={y - 5}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight="600"
                            fill={fillColor}
                            fontFamily="var(--font-mono)"
                          >
                            {sem.gpa.toFixed(2)}
                          </text>
                          <text
                            x={cx}
                            y={155}
                            textAnchor="middle"
                            fontSize="9.5"
                            fill="#52525B"
                          >
                            {shortLabel}
                          </text>
                          <text
                            x={cx}
                            y={169}
                            textAnchor="middle"
                            fontSize="8.5"
                            fill="#71717A"
                          >
                            {sem.gpaCredits} 学分
                          </text>
                        </g>
                      );
                    });
                  })()}
                </svg>

                <div className="mt-1 flex items-center justify-center gap-4 text-[11px] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-tier-a" />
                    已出分学期
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-pku" />
                    含模拟估分
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* PKU Formula Quick Reference */}
          <section className="pku-surface rounded-2xl p-5">
            <h2 className="font-serif text-sm font-bold text-ink">
              北大百分制 ↔ 绩点速查
            </h2>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {SCORE_REFERENCE_TABLE.map((sc) => (
                <div
                  key={sc}
                  className="rounded-lg border border-border bg-paper px-2 py-1.5 text-center"
                >
                  <div className="text-[11px] text-ink-muted">{sc} 分</div>
                  <div className="font-mono text-xs font-semibold tabular-nums text-ink">
                    {scoreToPkuGpa(sc).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-ink-muted">
              提示：90 分以上每提高 1 分仅增约 0.03–0.05 绩点；80 分以下丢分掉绩点最陡峭，优先保住薄弱课更划算。
            </p>
          </section>
        </aside>
      </div>

      {/* Open-Source Credit & Cross-Tool Footer */}
      <footer className="pku-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-xs text-ink-secondary">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            公式与交互灵感致敬开源项目{' '}
            <a
              href="https://github.com/PkuCuipy/gpa-simulator"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-pku underline decoration-pku-border underline-offset-2 hover:text-pku-hover"
            >
              PkuCuipy/gpa-simulator
              <ExternalLink className="h-3 w-3" />
            </a>
            ，并在本工具中补充了目标反推、多学期趋势图与门户表格粘贴解析。
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 font-medium text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回首页
            </button>
          )}
          {onNavigateTool && (
            <button
              type="button"
              onClick={() => onNavigateTool('ics')}
              className="inline-flex items-center gap-1 font-medium text-tier-a hover:underline"
            >
              去整理课表并导出手机日历
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </footer>

      {/* Smart Portal / ISOP / Excel Paste Importer Modal */}
      {pasteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="粘贴导入北大成绩单"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPasteModalOpen(false);
          }}
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border bg-paper px-5 py-4">
              <div>
                <h3 className="font-serif text-lg font-bold text-ink">
                  智能粘贴导入（门户 / ISOP / Excel）
                </h3>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  直接从校内门户成绩表或 Excel 选中多行复制粘贴，自动识别课程名、学分、数字成绩与 P/NP/W/F。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                aria-label="关闭弹窗"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-paper-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-ink-secondary">
                    <span>默认归属学期：</span>
                    <input
                      type="text"
                      value={pasteDefaultSemester}
                      onChange={(e) => setPasteDefaultSemester(e.target.value)}
                      className="w-40 rounded-lg border border-border bg-paper px-2.5 py-1 text-xs text-ink outline-none focus:border-pku"
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={pasteMarkSimulated}
                      onChange={(e) => setPasteMarkSimulated(e.target.checked)}
                      className="h-3.5 w-3.5 accent-pku"
                    />
                    <span>导入为模拟估分课</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => setPasteText(SAMPLE_PASTE_EXAMPLE)}
                  className="text-xs font-medium text-pku underline underline-offset-2 hover:text-pku-hover"
                >
                  填入北大门户格式示例
                </button>
              </div>

              <textarea
                rows={6}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`支持制表符 / 逗号 / 空格分隔，例如：\n宏观经济学\t4\t91\n政治学原理, 3, 88\n太极拳 1 P`}
                className="w-full rounded-xl border border-border bg-paper p-3 font-mono text-xs leading-relaxed text-ink outline-none focus:border-pku focus:bg-card"
              />

              {/* Live Parse Preview */}
              <div className="rounded-xl border border-border bg-paper/60 p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    实时识别预览（已识别{' '}
                    <strong className="text-tier-a">{pastePreview.rows.length}</strong>{' '}
                    门课程）
                  </span>
                  {pastePreview.skipped.length > 0 && (
                    <span className="text-ink-muted">
                      跳过 {pastePreview.skipped.length} 行非成绩/表头行
                    </span>
                  )}
                </div>

                {pastePreview.rows.length === 0 ? (
                  <p className="py-4 text-center text-xs text-ink-muted">
                    在上方粘贴成绩后，这里会立刻列出识别结果供你核对。
                  </p>
                ) : (
                  <div className="max-h-48 overflow-auto rounded-lg border border-border bg-card">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-paper-subtle text-ink-muted">
                        <tr>
                          <th className="px-3 py-2 font-medium">学期</th>
                          <th className="px-3 py-2 font-medium">课程名</th>
                          <th className="px-3 py-2 font-medium">学分</th>
                          <th className="px-3 py-2 font-medium">成绩</th>
                          <th className="px-3 py-2 font-medium">绩点</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {pastePreview.rows.map((r) => (
                          <tr key={`${r.lineNumber}-${r.name}`}>
                            <td className="px-3 py-1.5 text-ink-secondary">{r.semester}</td>
                            <td className="px-3 py-1.5 font-medium text-ink">{r.name}</td>
                            <td className="px-3 py-1.5 font-mono tabular-nums">{r.credits}</td>
                            <td className="px-3 py-1.5 font-mono tabular-nums">
                              {r.gradeKind === 'numeric' ? r.score : r.gradeKind}
                            </td>
                            <td className="px-3 py-1.5 font-mono tabular-nums text-tier-a">
                              {r.gradeKind === 'numeric'
                                ? scoreToPkuGpa(r.score).toFixed(3)
                                : '不计GPA'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {pastePreview.skipped.length > 0 && (
                  <details className="mt-2 text-[11px] text-ink-muted">
                    <summary className="cursor-pointer hover:text-ink">
                      查看已跳过的 {pastePreview.skipped.length} 行
                    </summary>
                    <ul className="mt-1 space-y-0.5 pl-4">
                      {pastePreview.skipped.map((s) => (
                        <li key={s.lineNumber}>
                          第 {s.lineNumber} 行：{s.reason}（{s.text.slice(0, 42)}）
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-paper px-5 py-3.5">
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-paper-subtle"
              >
                取消
              </button>
              <button
                type="button"
                disabled={pastePreview.rows.length === 0}
                onClick={() => handleApplyPaste('replace')}
                className="rounded-xl border border-pku-border bg-pku-soft px-4 py-2 text-xs font-medium text-pku transition hover:bg-pku hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                替换当前列表 ({pastePreview.rows.length})
              </button>
              <button
                type="button"
                disabled={pastePreview.rows.length === 0}
                onClick={() => handleApplyPaste('append')}
                className="rounded-xl bg-pku px-4 py-2 text-xs font-medium text-white transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-45"
              >
                追加导入 ({pastePreview.rows.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
