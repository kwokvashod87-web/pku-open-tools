import type {
  AnalyticsEvent,
  AnalyticsEventType,
  AnalyticsState,
  FakeDoorId,
  PainPointSubmission,
  ScenarioTag,
  ToolUsageStat,
  ValidationSummary,
} from '../types';

const STORAGE_KEY = 'pku_openbox_analytics_v1';
const ANALYTICS_CHANGE_EVENT = 'pku-openbox:analytics-changed';
const STATE_VERSION = 1;
const MAX_STORED_EVENTS = 2000;

const FAKE_DOOR_TITLES: Record<FakeDoorId, string> = {
  'pdf-to-word': 'PDF 转可编辑 Word / PPT',
  'empty-classroom': '一教二教空教室实时查询',
  'instant-bilingual-pdf': '一键免排队外刊双语翻译',
  'zotero-pku-pack': 'Zotero + 北大论文国标 5 分钟配置包',
};

const ALL_FAKE_DOOR_IDS: readonly FakeDoorId[] = [
  'pdf-to-word',
  'empty-classroom',
  'instant-bilingual-pdf',
  'zotero-pku-pack',
];

function createEmptyVotes(): Record<FakeDoorId, number> {
  return {
    'pdf-to-word': 0,
    'empty-classroom': 0,
    'instant-bilingual-pdf': 0,
    'zotero-pku-pack': 0,
  };
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function createInitialState(): AnalyticsState {
  return {
    version: STATE_VERSION,
    sessionId: generateId('sess'),
    isSeededDemo: false,
    createdAt: new Date().toISOString(),
    events: [],
    fakeDoorVotes: createEmptyVotes(),
    userVotedFakeDoors: [],
    painPoints: [],
  };
}

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function sanitizeState(raw: unknown): AnalyticsState {
  if (!raw || typeof raw !== 'object') {
    return createInitialState();
  }
  const candidate = raw as Partial<AnalyticsState>;
  const votes = createEmptyVotes();
  if (candidate.fakeDoorVotes && typeof candidate.fakeDoorVotes === 'object') {
    for (const id of ALL_FAKE_DOOR_IDS) {
      const val = (candidate.fakeDoorVotes as Record<string, unknown>)[id];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        votes[id] = Math.floor(val);
      }
    }
  }

  const userVoted: FakeDoorId[] = Array.isArray(candidate.userVotedFakeDoors)
    ? candidate.userVotedFakeDoors.filter((id): id is FakeDoorId =>
        ALL_FAKE_DOOR_IDS.includes(id as FakeDoorId),
      )
    : [];

  const events: AnalyticsEvent[] = Array.isArray(candidate.events)
    ? candidate.events.filter(
        (e): e is AnalyticsEvent =>
          Boolean(
            e &&
              typeof e === 'object' &&
              typeof e.id === 'string' &&
              typeof e.timestamp === 'string' &&
              typeof e.type === 'string' &&
              typeof e.targetId === 'string' &&
              typeof e.label === 'string',
          ),
      )
    : [];

  const painPoints: PainPointSubmission[] = Array.isArray(candidate.painPoints)
    ? candidate.painPoints.filter(
        (p): p is PainPointSubmission =>
          Boolean(
            p &&
              typeof p === 'object' &&
              typeof p.id === 'string' &&
              typeof p.content === 'string',
          ),
      )
    : [];

  return {
    version: STATE_VERSION,
    sessionId:
      typeof candidate.sessionId === 'string' && candidate.sessionId
        ? candidate.sessionId
        : generateId('sess'),
    isSeededDemo: Boolean(candidate.isSeededDemo),
    createdAt:
      typeof candidate.createdAt === 'string' && candidate.createdAt
        ? candidate.createdAt
        : new Date().toISOString(),
    events: events.slice(-MAX_STORED_EVENTS),
    fakeDoorVotes: votes,
    userVotedFakeDoors: Array.from(new Set(userVoted)),
    painPoints,
  };
}

function saveState(state: AnalyticsState): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(ANALYTICS_CHANGE_EVENT, { detail: state }));
  } catch {
    // Ignore storage quota or private-mode write errors gracefully
  }
}

export function getAnalyticsState(): AnalyticsState {
  if (!hasStorage()) {
    return createInitialState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialState();
      saveState(fresh);
      return fresh;
    }
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createInitialState();
  }
}

export function subscribeAnalytics(
  listener: (state: AnalyticsState) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const handleCustom = () => listener(getAnalyticsState());
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      listener(getAnalyticsState());
    }
  };
  window.addEventListener(ANALYTICS_CHANGE_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(ANALYTICS_CHANGE_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

export function trackEvent(
  type: AnalyticsEventType,
  targetId: string,
  label: string,
  meta?: Record<string, string | number | boolean>,
): AnalyticsEvent {
  const state = getAnalyticsState();
  const event: AnalyticsEvent = {
    id: generateId('evt'),
    timestamp: new Date().toISOString(),
    type,
    targetId,
    label,
    ...(meta ? { meta } : {}),
  };
  const nextEvents = [...state.events, event].slice(-MAX_STORED_EVENTS);
  saveState({
    ...state,
    events: nextEvents,
  });
  return event;
}

export function hasVotedFakeDoor(id: FakeDoorId): boolean {
  return getAnalyticsState().userVotedFakeDoors.includes(id);
}

export function voteFakeDoor(
  id: FakeDoorId,
  options?: { allowMultiple?: boolean },
): { added: boolean; count: number; state: AnalyticsState } {
  const state = getAnalyticsState();
  const alreadyVoted = state.userVotedFakeDoors.includes(id);

  if (alreadyVoted && !options?.allowMultiple) {
    return {
      added: false,
      count: state.fakeDoorVotes[id] ?? 0,
      state,
    };
  }

  const nextCount = (state.fakeDoorVotes[id] ?? 0) + 1;
  const nextVoted = alreadyVoted
    ? state.userVotedFakeDoors
    : [...state.userVotedFakeDoors, id];

  const event: AnalyticsEvent = {
    id: generateId('evt'),
    timestamp: new Date().toISOString(),
    type: 'fake_door_vote',
    targetId: id,
    label: FAKE_DOOR_TITLES[id],
  };

  const nextState: AnalyticsState = {
    ...state,
    fakeDoorVotes: {
      ...state.fakeDoorVotes,
      [id]: nextCount,
    },
    userVotedFakeDoors: nextVoted,
    events: [...state.events, event].slice(-MAX_STORED_EVENTS),
  };

  saveState(nextState);
  return { added: true, count: nextCount, state: nextState };
}

export function submitPainPoint(input: {
  content: string;
  facultyOrMajor?: string;
  scenario?: ScenarioTag | 'other';
  contact?: string;
}): {
  ok: boolean;
  submission?: PainPointSubmission;
  error?: string;
  state: AnalyticsState;
} {
  const state = getAnalyticsState();
  const trimmed = input.content.trim();
  if (trimmed.length < 4) {
    return {
      ok: false,
      error: '请至少写 4 个字描述你遇到的痛点或想找的工具',
      state,
    };
  }

  const submission: PainPointSubmission = {
    id: generateId('pp'),
    createdAt: new Date().toISOString(),
    facultyOrMajor: (input.facultyOrMajor ?? '').trim() || '未填写院系',
    scenario: input.scenario ?? 'other',
    content: trimmed.slice(0, 500),
    ...(input.contact && input.contact.trim()
      ? { contact: input.contact.trim().slice(0, 80) }
      : {}),
  };

  const event: AnalyticsEvent = {
    id: generateId('evt'),
    timestamp: submission.createdAt,
    type: 'pain_point_submit',
    targetId: submission.scenario,
    label: `${submission.facultyOrMajor} 提交需求`,
  };

  const nextState: AnalyticsState = {
    ...state,
    painPoints: [submission, ...state.painPoints].slice(0, 200),
    events: [...state.events, event].slice(-MAX_STORED_EVENTS),
  };

  saveState(nextState);
  return { ok: true, submission, state: nextState };
}

export function getValidationSummary(
  providedState?: AnalyticsState,
): ValidationSummary {
  const state = providedState ?? getAnalyticsState();

  let totalToolOpens = 0;
  let totalToolCompletions = 0;
  let totalGuideOpens = 0;
  let totalExternalClicks = 0;

  const toolMap = new Map<
    string,
    {
      toolId: string;
      label: string;
      opens: number;
      completions: number;
      guideOpens: number;
      externalClicks: number;
    }
  >();

  const ensureEntry = (toolId: string, label: string) => {
    const existing = toolMap.get(toolId);
    if (existing) return existing;
    const created = {
      toolId,
      label,
      opens: 0,
      completions: 0,
      guideOpens: 0,
      externalClicks: 0,
    };
    toolMap.set(toolId, created);
    return created;
  };

  for (const evt of state.events) {
    if (evt.type === 'tool_open') {
      totalToolOpens += 1;
      ensureEntry(evt.targetId, evt.label).opens += 1;
    } else if (evt.type === 'tool_complete') {
      totalToolCompletions += 1;
      ensureEntry(evt.targetId, evt.label).completions += 1;
    } else if (evt.type === 'guide_open') {
      totalGuideOpens += 1;
      ensureEntry(evt.targetId, evt.label).guideOpens += 1;
    } else if (evt.type === 'external_click') {
      totalExternalClicks += 1;
      ensureEntry(evt.targetId, evt.label).externalClicks += 1;
    }
  }

  const topTools: ToolUsageStat[] = Array.from(toolMap.values())
    .map((item) => {
      const denom = item.opens + item.guideOpens;
      const num = item.completions + item.externalClicks;
      return {
        ...item,
        conversionRate: denom > 0 ? Math.min(1, num / denom) : 0,
      };
    })
    .sort(
      (a, b) =>
        b.opens +
        b.guideOpens +
        b.completions -
        (a.opens + a.guideOpens + a.completions),
    );

  const totalFakeDoorVotes = ALL_FAKE_DOOR_IDS.reduce(
    (sum, id) => sum + (state.fakeDoorVotes[id] ?? 0),
    0,
  );

  const fakeDoorRanking = ALL_FAKE_DOOR_IDS.map((id) => {
    const votes = state.fakeDoorVotes[id] ?? 0;
    return {
      id,
      title: FAKE_DOOR_TITLES[id],
      votes,
      share: totalFakeDoorVotes > 0 ? votes / totalFakeDoorVotes : 0,
    };
  }).sort((a, b) => b.votes - a.votes);

  const lastEvent = state.events[state.events.length - 1];

  return {
    totalEvents: state.events.length,
    totalToolOpens,
    totalToolCompletions,
    totalGuideOpens,
    totalExternalClicks,
    totalFakeDoorVotes,
    totalPainPoints: state.painPoints.length,
    builtinCompletionRate:
      totalToolOpens > 0 ? Math.min(1, totalToolCompletions / totalToolOpens) : 0,
    guideOutboundRate:
      totalGuideOpens > 0 ? Math.min(1, totalExternalClicks / totalGuideOpens) : 0,
    topTools,
    fakeDoorRanking,
    isSeededDemo: state.isSeededDemo,
    lastUpdatedAt: lastEvent?.timestamp ?? null,
  };
}

/**
 * Populates clearly labeled classroom presentation demo data (representative of
 * a 7-day campus pilot test) so the Entrepreneurship Validation Dashboard can
 * be demonstrated live without mutating real server state.
 */
export function seedDemoAnalytics(): AnalyticsState {
  const now = Date.now();
  const hourMs = 3600 * 1000;
  const events: AnalyticsEvent[] = [];

  const pushBatch = (
    count: number,
    type: AnalyticsEventType,
    targetId: string,
    label: string,
    spreadHours: number,
  ) => {
    for (let i = 0; i < count; i += 1) {
      const offset = Math.floor(((i + 1) / (count + 1)) * spreadHours * hourMs);
      events.push({
        id: generateId('demo'),
        timestamp: new Date(now - offset).toISOString(),
        type,
        targetId,
        label,
        meta: { demo: true },
      });
    }
  };

  // Built-in A-class tools pilot usage
  pushBatch(46, 'tool_open', 'gpa', '北大绩点模拟器', 144);
  pushBatch(39, 'tool_complete', 'gpa', '北大绩点模拟器', 142);

  pushBatch(38, 'tool_open', 'pdf', '本地 PDF 轻处理（4合1）', 140);
  pushBatch(31, 'tool_complete', 'pdf', '本地 PDF 轻处理（4合1）', 138);

  pushBatch(33, 'tool_open', 'paper', '论文交稿急救台', 136);
  pushBatch(27, 'tool_complete', 'paper', '论文交稿急救台', 134);

  pushBatch(29, 'tool_open', 'ics', '北大校历课表转 ICS', 132);
  pushBatch(23, 'tool_complete', 'ics', '北大校历课表转 ICS', 130);

  pushBatch(24, 'tool_open', 'mindmap', 'AI 复习大纲秒变导图', 128);
  pushBatch(19, 'tool_complete', 'mindmap', 'AI 复习大纲秒变导图', 126);

  // Beginner-guide C/B-class cards pilot usage
  pushBatch(41, 'guide_open', 'pku-art', 'PKU-Art 教学网美化与录播', 144);
  pushBatch(32, 'external_click', 'pku-art', 'PKU-Art 教学网美化与录播', 143);

  pushBatch(36, 'guide_open', 'pku-get', 'PKU-Get 批量下课件', 140);
  pushBatch(28, 'external_click', 'pku-get', 'PKU-Get 批量下课件', 139);

  pushBatch(31, 'guide_open', 'pinhaoke', '拼好课查课与评课', 138);
  pushBatch(26, 'external_click', 'pinhaoke', '拼好课查课与评课', 137);

  pushBatch(25, 'guide_open', 'deskcal', 'DeskCal 桌面课表与倒计时', 135);
  pushBatch(18, 'external_click', 'deskcal', 'DeskCal 桌面课表与倒计时', 134);

  pushBatch(22, 'guide_open', 'pdf-math-translate', 'PDFMathTranslate 双语外刊翻译', 130);
  pushBatch(17, 'external_click', 'pdf-math-translate', 'PDFMathTranslate 双语外刊翻译', 129);

  pushBatch(19, 'guide_open', 'pku-elective', 'PKUElectiveHelper 补退选高亮', 125);
  pushBatch(13, 'external_click', 'pku-elective', 'PKUElectiveHelper 补退选高亮', 124);

  const demoVotes: Record<FakeDoorId, number> = {
    'empty-classroom': 34,
    'pdf-to-word': 29,
    'instant-bilingual-pdf': 26,
    'zotero-pku-pack': 18,
  };

  for (const id of ALL_FAKE_DOOR_IDS) {
    pushBatch(demoVotes[id], 'fake_door_vote', id, FAKE_DOOR_TITLES[id], 144);
  }

  events.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const demoPainPoints: PainPointSubmission[] = [
    {
      id: generateId('pp_demo'),
      createdAt: new Date(now - 6 * hourMs).toISOString(),
      facultyOrMajor: '国际关系学院 · 大二',
      scenario: 'paper',
      content:
        '期末三篇外刊文献综述要读，希望有不用折腾 API Key 就能保留双栏排版的免费 PDF 双语翻译。',
    },
    {
      id: generateId('pp_demo'),
      createdAt: new Date(now - 19 * hourMs).toISOString(),
      facultyOrMajor: '经济学院 · 大三',
      scenario: 'finals',
      content:
        '期末周理教和二教经常跑空，如果打开网页就能直接看接下来两节课哪间教室空着会非常省时间。',
    },
    {
      id: generateId('pp_demo'),
      createdAt: new Date(now - 42 * hourMs).toISOString(),
      facultyOrMajor: '中文系 · 大一',
      scenario: 'paper',
      content:
        '老师发的扫描版古籍和论文 PDF 没法复制引文，刚试了这里的本地工具很顺手，希望能加一个免安装的 PDF 转可编辑 Word。',
    },
    {
      id: generateId('pp_demo'),
      createdAt: new Date(now - 74 * hourMs).toISOString(),
      facultyOrMajor: '社会学系 · 大二',
      scenario: 'course-selection',
      content:
        '之前看 GitHub 上 PKU-Art 的安装教程被 Chrome 开发者模式劝退了，这里的 5 步避坑卡照着点两分钟就搞定了！',
    },
  ];

  const seededState: AnalyticsState = {
    version: STATE_VERSION,
    sessionId: getAnalyticsState().sessionId,
    isSeededDemo: true,
    createdAt: new Date(now - 150 * hourMs).toISOString(),
    events: events.slice(-MAX_STORED_EVENTS),
    fakeDoorVotes: demoVotes,
    userVotedFakeDoors: [],
    painPoints: demoPainPoints,
  };

  saveState(seededState);
  return seededState;
}

export function resetAnalytics(): AnalyticsState {
  const clean = createInitialState();
  saveState(clean);
  return clean;
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAnalyticsCsv(): string {
  const state = getAnalyticsState();
  const summary = getValidationSummary(state);
  const lines: string[] = [];

  lines.push('# PKU OpenBox 创业验证埋点汇总');
  lines.push(
    ['指标', '数值'].map(escapeCsvCell).join(','),
  );
  lines.push(['是否包含演示样本', state.isSeededDemo ? '是（演示数据）' : '否（仅本机真实记录）'].map(escapeCsvCell).join(','));
  lines.push(['总交互事件数', summary.totalEvents].map(escapeCsvCell).join(','));
  lines.push(['A类工具打开次数', summary.totalToolOpens].map(escapeCsvCell).join(','));
  lines.push(['A类工具完成使用次数', summary.totalToolCompletions].map(escapeCsvCell).join(','));
  lines.push(['A类使用转化率', `${(summary.builtinCompletionRate * 100).toFixed(1)}%`].map(escapeCsvCell).join(','));
  lines.push(['引导卡打开次数', summary.totalGuideOpens].map(escapeCsvCell).join(','));
  lines.push(['外链/安装包直达点击次数', summary.totalExternalClicks].map(escapeCsvCell).join(','));
  lines.push(['伪门测试总投票数', summary.totalFakeDoorVotes].map(escapeCsvCell).join(','));
  lines.push(['痛点需求征集条数', summary.totalPainPoints].map(escapeCsvCell).join(','));
  lines.push('');

  lines.push('# v2 伪门需求投票排行');
  lines.push(['需求ID', '需求名称', '票数', '占比'].map(escapeCsvCell).join(','));
  for (const item of summary.fakeDoorRanking) {
    lines.push(
      [item.id, item.title, item.votes, `${(item.share * 100).toFixed(1)}%`]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  lines.push('');

  lines.push('# 工具交互明细');
  lines.push(['工具ID', '名称', '工具打开', '工具完成', '引导打开', '外链点击', '转化率'].map(escapeCsvCell).join(','));
  for (const row of summary.topTools) {
    lines.push(
      [
        row.toolId,
        row.label,
        row.opens,
        row.completions,
        row.guideOpens,
        row.externalClicks,
        `${(row.conversionRate * 100).toFixed(1)}%`,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  lines.push('');

  lines.push('# 原始事件日志');
  lines.push(['事件ID', '时间', '事件类型', '目标ID', '标签'].map(escapeCsvCell).join(','));
  for (const evt of state.events) {
    lines.push(
      [evt.id, evt.timestamp, evt.type, evt.targetId, evt.label]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  // Prefix UTF-8 BOM so Windows Excel opens Chinese text cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function exportAnalyticsJson(): string {
  const state = getAnalyticsState();
  const summary = getValidationSummary(state);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      product: '未名工具箱 · PKU OpenBox',
      summary,
      state,
    },
    null,
    2,
  );
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
