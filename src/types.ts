export type ActiveView = 'home' | 'tool' | 'directory' | 'validation';

export type BuiltInToolId =
  | 'gpa'
  | 'ics'
  | 'pdf'
  | 'paper'
  | 'mindmap'
  | 'yanyuan-shilu'
  | 'pku-baoyan';

export type GuideToolId =
  | 'pku-art'
  | 'pku-get'
  | 'deskcal'
  | 'pinhaoke'
  | 'pku-elective'
  | 'pdf-math-translate';

export type FeaturedToolId = BuiltInToolId | GuideToolId;

export type ToolId = FeaturedToolId | (string & {});

export type ToolTier = 'A' | 'B' | 'C';

export type ToolMode = 'builtin' | 'guide';

export type ToolScope = 'pku' | 'general';

export type ScenarioFilter =
  | 'all'
  | 'finals'
  | 'course-selection'
  | 'paper'
  | 'campus';

export type ScenarioTag = Exclude<ScenarioFilter, 'all'>;

export type PlatformId =
  | 'web'
  | 'windows'
  | 'macos'
  | 'linux'
  | 'ios'
  | 'android';

export interface ScenarioMeta {
  id: ScenarioFilter;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ToolActionLink {
  label: string;
  url: string;
  kind: 'download' | 'script' | 'site' | 'github' | 'docs';
  platform?: PlatformId | 'all';
  note?: string;
}

export interface BeginnerGuideStep {
  step: number;
  title: string;
  detail: string;
  tip?: string;
}

export interface PitfallWarning {
  title: string;
  detail: string;
  severity: 'warning' | 'info';
}

export interface SecondaryRepoInfo {
  repoFullName: string;
  githubUrl: string;
  stars: number;
  starsDisplay: string;
  lastCommitDate: string;
}

export interface ToolItem {
  id: FeaturedToolId;
  name: string;
  shortName: string;
  tagline: string;
  painPoint: string;
  tier: ToolTier;
  tierLabel: string;
  mode: ToolMode;
  builtInId?: BuiltInToolId;
  scope: ToolScope;
  scenarios: ScenarioTag[];
  iconName: string;
  badge?: string;
  timeEstimate: string;
  requiresPkuLogin: boolean;
  privacyNote: string;
  platforms: PlatformId[];
  repoFullName: string;
  githubUrl: string;
  stars: number;
  starsDisplay: string;
  lastCommitDate: string;
  verifiedDate: '2026-12-14';
  secondaryRepo?: SecondaryRepoInfo;
  primaryUrl?: string;
  primaryUrlLabel?: string;
  links: ToolActionLink[];
  highlights: string[];
  guideSteps?: BeginnerGuideStep[];
  pitfalls?: PitfallWarning[];
  hasConfigGenerator?: boolean;
  isDemandProbe?: boolean;
  desktopRecommended?: boolean;
  desktopTip?: string;
}

export interface DirectoryToolItem {
  rank: number;
  id: string;
  name: string;
  repoFullName: string;
  githubUrl: string;
  stars: number;
  starsDisplay: string;
  lastCommitDate: string;
  verifiedDate: '2026-12-14';
  secondaryRepo?: SecondaryRepoInfo;
  scope: ToolScope;
  tier: ToolTier;
  tierLabel: string;
  v1Role: 'builtin' | 'guide' | 'directory-only';
  featuredToolId?: FeaturedToolId;
  scenarios: ScenarioTag[];
  summary: string;
  painPoint: string;
  integrationNote: string;
  siteUrl?: string;
  siteLabel?: string;
  rating: string;
  iframeSafe?: boolean;
  earlyStageWarning?: boolean;
}

export type FakeDoorId =
  | 'pdf-to-word'
  | 'empty-classroom'
  | 'instant-bilingual-pdf'
  | 'zotero-pku-pack';

export interface FakeDoorItem {
  id: FakeDoorId;
  title: string;
  subtitle: string;
  painPoint: string;
  plannedApproach: string;
  badge: string;
  backedByRepo?: string;
  backedByUrl?: string;
  relatedToolId?: FeaturedToolId;
}

export type AnalyticsEventType =
  | 'page_view'
  | 'tool_open'
  | 'tool_complete'
  | 'guide_open'
  | 'external_click'
  | 'fake_door_vote'
  | 'pain_point_submit'
  | 'directory_click'
  | 'config_copy';

export interface AnalyticsEvent {
  id: string;
  timestamp: string;
  type: AnalyticsEventType;
  targetId: string;
  label: string;
  meta?: Record<string, string | number | boolean>;
}

export interface PainPointSubmission {
  id: string;
  createdAt: string;
  facultyOrMajor: string;
  scenario: ScenarioTag | 'other';
  content: string;
  contact?: string;
}

export interface AnalyticsState {
  version: number;
  sessionId: string;
  isSeededDemo: boolean;
  createdAt: string;
  events: AnalyticsEvent[];
  fakeDoorVotes: Record<FakeDoorId, number>;
  userVotedFakeDoors: FakeDoorId[];
  painPoints: PainPointSubmission[];
}

export interface ToolUsageStat {
  toolId: string;
  label: string;
  opens: number;
  completions: number;
  guideOpens: number;
  externalClicks: number;
  conversionRate: number;
}

export interface FakeDoorRankingItem {
  id: FakeDoorId;
  title: string;
  votes: number;
  share: number;
}

export interface ValidationSummary {
  totalEvents: number;
  totalToolOpens: number;
  totalToolCompletions: number;
  totalGuideOpens: number;
  totalExternalClicks: number;
  totalFakeDoorVotes: number;
  totalPainPoints: number;
  builtinCompletionRate: number;
  guideOutboundRate: number;
  topTools: ToolUsageStat[];
  fakeDoorRanking: FakeDoorRankingItem[];
  isSeededDemo: boolean;
  lastUpdatedAt: string | null;
}

/* PKU Timetable & Calendar Data Contracts */
export interface PkuPeriod {
  period: number;
  start: string;
  end: string;
  segment: 'morning' | 'afternoon' | 'evening';
}

export interface PkuTimetable {
  id: 'pku-main';
  label: string;
  sourceUrl: string;
  verifiedDate: '2026-12-14';
  periods: readonly PkuPeriod[];
}

export interface PkuHolidayNote {
  date: string; // YYYY-MM-DD
  name: string;
}

export interface PkuMakeupRule {
  /** YYYY-MM-DD date when classes actually take place (usually Sat/Sun) */
  makeupDate: string;
  /** YYYY-MM-DD original date whose weekday schedule is followed, or weekday number 1-7 */
  followWeekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  note: string;
}

export interface PkuSemesterConfig {
  id: string;
  namespace: string;
  semester: string;
  label: string;
  firstMonday: string; // YYYY-MM-DD
  teachingWeeks: number;
  holidays: readonly string[];
  holidayNotes: readonly PkuHolidayNote[];
  makeups: readonly PkuMakeupRule[];
  timetableId: 'pku-main';
  isVerifiedOfficial: boolean;
  isFirstMondayEditable: boolean;
  sourceNote: string;
}

export interface BuiltInToolProps {
  onBack?: () => void;
  onNavigateTool?: (id: BuiltInToolId) => void;
}
