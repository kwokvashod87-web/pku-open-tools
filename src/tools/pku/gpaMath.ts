export type SpecialGrade = 'P' | 'NP' | 'W' | 'I' | 'EX' | 'F';

export type CourseGradeKind = 'numeric' | SpecialGrade;

export interface GpaCourse {
  id: string;
  name: string;
  semester: string;
  credits: number;
  gradeKind: CourseGradeKind;
  /** Numeric score on 0-100 scale, used when gradeKind === 'numeric' */
  score: number;
  /** True when the course is a pending / simulated grade with an interactive slider */
  isSimulated: boolean;
  /** Allows temporarily excluding a course for what-if comparisons */
  included: boolean;
}

export interface GpaCalcOptions {
  /**
   * Whether failing grades (F or numeric < 60) count as 0 GPA in the denominator.
   * - true (default): Strict mode — F / <60 counts as 0 GPA in denominator (used by many
   *   scholarship / overseas applications and conservative estimates).
   * - false: PKU official transcript rule — failing courses do not enter the GPA denominator
   *   ("不及格课程不计入平均学分绩点", 0 earned credits).
   */
  includeFailInGpaDenominator: boolean;
}

export const DEFAULT_GPA_OPTIONS: GpaCalcOptions = {
  includeFailInGpaDenominator: true,
};

export interface SpecialGradeMeta {
  code: SpecialGrade;
  label: string;
  shortDesc: string;
  countsInEarnedCredits: boolean;
  countsInGpaDefault: boolean;
}

export const SPECIAL_GRADE_META: Readonly<Record<SpecialGrade, SpecialGradeMeta>> = {
  P: {
    code: 'P',
    label: 'P（合格 / 记P）',
    shortDesc: '计入已获学分，不计入 GPA 分母',
    countsInEarnedCredits: true,
    countsInGpaDefault: false,
  },
  NP: {
    code: 'NP',
    label: 'NP（不合格）',
    shortDesc: '不计入已获学分，不计入 GPA 分母',
    countsInEarnedCredits: false,
    countsInGpaDefault: false,
  },
  W: {
    code: 'W',
    label: 'W（退课）',
    shortDesc: '不计入已获学分，不计入 GPA 分母',
    countsInEarnedCredits: false,
    countsInGpaDefault: false,
  },
  I: {
    code: 'I',
    label: 'I（缓考）',
    shortDesc: '暂不计入已获学分与 GPA 分母',
    countsInEarnedCredits: false,
    countsInGpaDefault: false,
  },
  EX: {
    code: 'EX',
    label: 'EX（免修）',
    shortDesc: '计入已获学分，不计入 GPA 分母',
    countsInEarnedCredits: true,
    countsInGpaDefault: false,
  },
  F: {
    code: 'F',
    label: 'F（不及格）',
    shortDesc: '不计入已获学分；默认按 0 绩点计入分母（可切换）',
    countsInEarnedCredits: false,
    countsInGpaDefault: true,
  },
};

export const SPECIAL_GRADE_LIST: readonly SpecialGrade[] = ['P', 'NP', 'W', 'I', 'EX', 'F'];

export interface CourseGradeEvaluation {
  gpa: number | null;
  countsInGpa: boolean;
  countsAsEarnedCredits: boolean;
  isFailing: boolean;
  displayGrade: string;
}

export interface SemesterSummary {
  semester: string;
  gpa: number;
  weightedScore: number | null;
  gpaCredits: number;
  earnedCredits: number;
  totalCredits: number;
  courseCount: number;
  hasSimulated: boolean;
}

export interface GpaSummary {
  overallGpa: number;
  weightedAverageScore: number | null;
  gpaCredits: number;
  earnedCredits: number;
  totalCredits: number;
  pnpCredits: number;
  failedCredits: number;
  includedCourseCount: number;
  simulatedCount: number;
  officialOnlyGpa: number | null;
  officialOnlyCredits: number;
  /** overallGpa - officialOnlyGpa when both simulated and official courses have GPA credits */
  simulatedDelta: number | null;
  semesters: SemesterSummary[];
}

export interface TargetGpaInput {
  currentGpa: number;
  currentCredits: number;
  remainingCredits: number;
  targetGpa: number;
}

export type TargetGpaStatus = 'invalid' | 'already_met' | 'achievable' | 'impossible';

export interface TargetGpaResult {
  status: TargetGpaStatus;
  neededGpa: number | null;
  neededScore: number | null;
  /** Integer score ceiling (PKU portal reports integer scores) */
  recommendedIntScore: number | null;
  maxAchievableGpa: number | null;
  gpaAt60: number | null;
  message: string;
}

export interface ParsedGradeRow {
  lineNumber: number;
  name: string;
  semester: string;
  credits: number;
  gradeKind: CourseGradeKind;
  score: number;
  rawLine: string;
}

export interface SkippedPasteLine {
  lineNumber: number;
  text: string;
  reason: string;
}

export interface ParsedGradePreview {
  rows: ParsedGradeRow[];
  skipped: SkippedPasteLine[];
}

const EPS = 1e-9;

/**
 * Verified PKU official GPA formula:
 * - score >= 60: 4 - 3 * (100 - score)^2 / 1600
 * - score < 60:  0
 */
export function scoreToPkuGpa(score: number): number {
  if (!Number.isFinite(score) || score < 60) {
    return 0;
  }
  const clamped = Math.min(100, score);
  const diff = 100 - clamped;
  return 4 - (3 * diff * diff) / 1600;
}

/**
 * Exact inverse of the PKU official GPA formula on [1.0, 4.0]:
 * score = 100 - sqrt((4 - gpa) * 1600 / 3)
 * Returns null if gpa is outside [1.0, 4.0] (PKU GPA is discontinuous on (0, 1)).
 */
export function gpaToPkuScore(gpa: number): number | null {
  if (!Number.isFinite(gpa) || gpa < 1 - EPS || gpa > 4 + EPS) {
    return null;
  }
  const clamped = Math.min(4, Math.max(1, gpa));
  const raw = 100 - Math.sqrt(((4 - clamped) * 1600) / 3);
  return Math.min(100, Math.max(60, raw));
}

export function evaluateCourseGrade(
  course: GpaCourse,
  options: GpaCalcOptions = DEFAULT_GPA_OPTIONS,
): CourseGradeEvaluation {
  const validCredits = Number.isFinite(course.credits) && course.credits > 0;

  if (!course.included || !validCredits) {
    return {
      gpa: null,
      countsInGpa: false,
      countsAsEarnedCredits: false,
      isFailing: false,
      displayGrade: course.gradeKind === 'numeric' ? String(course.score) : course.gradeKind,
    };
  }

  if (course.gradeKind === 'P' || course.gradeKind === 'EX') {
    return {
      gpa: null,
      countsInGpa: false,
      countsAsEarnedCredits: true,
      isFailing: false,
      displayGrade: course.gradeKind,
    };
  }

  if (course.gradeKind === 'NP' || course.gradeKind === 'W' || course.gradeKind === 'I') {
    return {
      gpa: null,
      countsInGpa: false,
      countsAsEarnedCredits: false,
      isFailing: course.gradeKind === 'NP',
      displayGrade: course.gradeKind,
    };
  }

  if (course.gradeKind === 'F') {
    return {
      gpa: 0,
      countsInGpa: options.includeFailInGpaDenominator,
      countsAsEarnedCredits: false,
      isFailing: true,
      displayGrade: 'F',
    };
  }

  // Numeric score
  const score = Number.isFinite(course.score) ? Math.min(100, Math.max(0, course.score)) : 0;
  if (score < 60) {
    return {
      gpa: 0,
      countsInGpa: options.includeFailInGpaDenominator,
      countsAsEarnedCredits: false,
      isFailing: true,
      displayGrade: `${score}`,
    };
  }

  return {
    gpa: scoreToPkuGpa(score),
    countsInGpa: true,
    countsAsEarnedCredits: true,
    isFailing: false,
    displayGrade: `${score}`,
  };
}

export function calculateGpaSummary(
  courses: readonly GpaCourse[],
  options: GpaCalcOptions = DEFAULT_GPA_OPTIONS,
): GpaSummary {
  let totalGradePoints = 0;
  let gpaCredits = 0;
  let numericScoreSum = 0;
  let numericScoreCredits = 0;
  let earnedCredits = 0;
  let totalCredits = 0;
  let pnpCredits = 0;
  let failedCredits = 0;
  let includedCourseCount = 0;
  let simulatedCount = 0;

  let officialPoints = 0;
  let officialCredits = 0;

  const semesterOrder: string[] = [];
  const semesterBuckets = new Map<
    string,
    {
      points: number;
      gpaCredits: number;
      numericSum: number;
      numericCredits: number;
      earnedCredits: number;
      totalCredits: number;
      courseCount: number;
      hasSimulated: boolean;
    }
  >();

  for (const course of courses) {
    const semKey = course.semester.trim() || '未分组学期';
    if (!semesterBuckets.has(semKey)) {
      semesterOrder.push(semKey);
      semesterBuckets.set(semKey, {
        points: 0,
        gpaCredits: 0,
        numericSum: 0,
        numericCredits: 0,
        earnedCredits: 0,
        totalCredits: 0,
        courseCount: 0,
        hasSimulated: false,
      });
    }
    const bucket = semesterBuckets.get(semKey)!;
    bucket.courseCount += 1;
    if (course.isSimulated) {
      bucket.hasSimulated = true;
    }

    const credits = Number.isFinite(course.credits) && course.credits > 0 ? course.credits : 0;
    if (!course.included || credits <= 0) {
      continue;
    }

    includedCourseCount += 1;
    totalCredits += credits;
    bucket.totalCredits += credits;

    if (course.isSimulated) {
      simulatedCount += 1;
    }

    if (course.gradeKind === 'P' || course.gradeKind === 'NP') {
      pnpCredits += credits;
    }

    const evalResult = evaluateCourseGrade(course, options);
    if (evalResult.countsAsEarnedCredits) {
      earnedCredits += credits;
      bucket.earnedCredits += credits;
    }
    if (evalResult.isFailing) {
      failedCredits += credits;
    }

    if (evalResult.countsInGpa && evalResult.gpa !== null) {
      const pts = evalResult.gpa * credits;
      totalGradePoints += pts;
      gpaCredits += credits;
      bucket.points += pts;
      bucket.gpaCredits += credits;

      if (!course.isSimulated) {
        officialPoints += pts;
        officialCredits += credits;
      }

      if (course.gradeKind === 'numeric' && Number.isFinite(course.score)) {
        const clampedScore = Math.min(100, Math.max(0, course.score));
        numericScoreSum += clampedScore * credits;
        numericScoreCredits += credits;
        bucket.numericSum += clampedScore * credits;
        bucket.numericCredits += credits;
      }
    }
  }

  const overallGpa = gpaCredits > 0 ? totalGradePoints / gpaCredits : 0;
  const weightedAverageScore =
    numericScoreCredits > 0 ? numericScoreSum / numericScoreCredits : null;
  const officialOnlyGpa = officialCredits > 0 ? officialPoints / officialCredits : null;
  const simulatedDelta =
    simulatedCount > 0 && gpaCredits > 0 && officialOnlyGpa !== null
      ? overallGpa - officialOnlyGpa
      : null;

  const semesters: SemesterSummary[] = semesterOrder.map((sem) => {
    const b = semesterBuckets.get(sem)!;
    return {
      semester: sem,
      gpa: b.gpaCredits > 0 ? b.points / b.gpaCredits : 0,
      weightedScore: b.numericCredits > 0 ? b.numericSum / b.numericCredits : null,
      gpaCredits: b.gpaCredits,
      earnedCredits: b.earnedCredits,
      totalCredits: b.totalCredits,
      courseCount: b.courseCount,
      hasSimulated: b.hasSimulated,
    };
  });

  return {
    overallGpa,
    weightedAverageScore,
    gpaCredits,
    earnedCredits,
    totalCredits,
    pnpCredits,
    failedCredits,
    includedCourseCount,
    simulatedCount,
    officialOnlyGpa,
    officialOnlyCredits: officialCredits,
    simulatedDelta,
    semesters,
  };
}

/**
 * Computes how much a single course raises or lowers overall GPA:
 *   overallGpa(with course) - overallGpa(without course)
 * Returns null if the course does not enter GPA or if no other GPA courses exist.
 */
export function computeCourseGpaImpact(
  courses: readonly GpaCourse[],
  courseId: string,
  options: GpaCalcOptions = DEFAULT_GPA_OPTIONS,
): number | null {
  const target = courses.find((c) => c.id === courseId);
  if (!target) return null;
  const targetEval = evaluateCourseGrade(target, options);
  if (!targetEval.countsInGpa || targetEval.gpa === null) return null;

  const withSummary = calculateGpaSummary(courses, options);
  const withoutSummary = calculateGpaSummary(
    courses.filter((c) => c.id !== courseId),
    options,
  );

  if (withSummary.gpaCredits <= 0 || withoutSummary.gpaCredits <= 0) {
    return null;
  }
  return withSummary.overallGpa - withoutSummary.overallGpa;
}

/**
 * Exact reverse solver: given current overall GPA, current GPA credits,
 * remaining credits, and desired target GPA, computes the needed average GPA
 * and corresponding PKU numeric score.
 */
export function solveTargetGpa(input: TargetGpaInput): TargetGpaResult {
  const { currentGpa, currentCredits, remainingCredits, targetGpa } = input;

  if (
    !Number.isFinite(currentGpa) ||
    !Number.isFinite(currentCredits) ||
    !Number.isFinite(remainingCredits) ||
    !Number.isFinite(targetGpa) ||
    currentCredits < 0 ||
    remainingCredits <= 0 ||
    currentGpa < 0 ||
    currentGpa > 4 ||
    targetGpa < 0 ||
    targetGpa > 4
  ) {
    return {
      status: 'invalid',
      neededGpa: null,
      neededScore: null,
      recommendedIntScore: null,
      maxAchievableGpa: null,
      gpaAt60: null,
      message: '请填写合法数值：绩点范围 0.00–4.00，已修学分 ≥ 0，待修学分 > 0。',
    };
  }

  const totalCredits = currentCredits + remainingCredits;
  const currentPoints = currentGpa * currentCredits;
  const maxAchievableGpa = (currentPoints + 4 * remainingCredits) / totalCredits;
  const gpaAt60 = (currentPoints + 1 * remainingCredits) / totalCredits;
  const neededGpa = (targetGpa * totalCredits - currentPoints) / remainingCredits;

  if (neededGpa > 4 + EPS) {
    return {
      status: 'impossible',
      neededGpa,
      neededScore: null,
      recommendedIntScore: null,
      maxAchievableGpa,
      gpaAt60,
      message: `即使待出分的 ${remainingCredits} 学分全部拿满绩（100 分 / 4.000），总绩点最高也只能达到 ${maxAchievableGpa.toFixed(3)}，暂无法达到目标 ${targetGpa.toFixed(2)}。`,
    };
  }

  if (neededGpa <= 1 + EPS) {
    return {
      status: 'already_met',
      neededGpa: Math.max(0, neededGpa),
      neededScore: 60,
      recommendedIntScore: 60,
      maxAchievableGpa,
      gpaAt60,
      message: `已稳稳达标！只要剩余 ${remainingCredits} 学分全部及格（≥ 60 分），总绩点至少可达到 ${gpaAt60.toFixed(3)}，超过目标 ${targetGpa.toFixed(2)}。`,
    };
  }

  const clampedGpa = Math.min(4, neededGpa);
  const rawScore = 100 - Math.sqrt(((4 - clampedGpa) * 1600) / 3);
  const snappedInt =
    Math.abs(rawScore - Math.round(rawScore)) < 1e-7
      ? Math.round(rawScore)
      : Math.ceil(rawScore);
  const recommendedIntScore = Math.min(100, Math.max(60, snappedInt));

  return {
    status: 'achievable',
    neededGpa: clampedGpa,
    neededScore: rawScore,
    recommendedIntScore,
    maxAchievableGpa,
    gpaAt60,
    message: `待出分的 ${remainingCredits} 学分需要平均达到 ${clampedGpa.toFixed(3)} 绩点，折合北大百分制均分 ${rawScore.toFixed(1)} 分（按整数成绩建议考到 ${recommendedIntScore} 分及以上）。`,
  };
}

/* ==================== Smart Portal / ISOP / Excel Paste Parser ==================== */

const HEADER_KEYWORDS = [
  '课程名',
  '课程名称',
  '课程号',
  '学分',
  '成绩',
  '绩点',
  '总评',
  'course',
  'credit',
  'score',
  'grade',
];

const COURSE_CATEGORY_WORDS = new Set([
  '必修',
  '选修',
  '限选',
  '任选',
  '通选',
  '公选',
  '全校必修',
  '专业必修',
  '专业核心',
  '专业选修',
  '平台必修',
  '平台课',
  '通识核心',
  '核心课',
  '体育',
  '英语',
  '政治',
  '全校任选',
  '大类平台',
  '毕业论文',
  '实验',
  '实践',
  '有效',
  '正常',
  '初修',
  '重修',
]);

function normalizeSemesterToken(token: string): string | null {
  const t = token.trim();
  if (!t) return null;

  // Match e.g. "2025-2026学年 第1学期", "2025-2026-1", "2025-2026 秋季", "25-26-1", "25-26学年第2学期"
  const fullMatch = t.match(
    /^(?:20)?(\d{2})\s*[-–—/]\s*(?:20)?(\d{2})(?:学年)?(?:[\s\-_]+(?:第?\s*([123一二三])(?:\s*学期)?|(秋季|春季|暑期|秋|春|暑))|\s*(?:第\s*([123一二三])\s*学期|(秋季|春季|暑期|秋|春|暑)))?$/,
  );
  if (fullMatch) {
    const y1 = `20${fullMatch[1]}`;
    const y2 = `20${fullMatch[2]}`;
    const termRaw = fullMatch[3] || fullMatch[4] || fullMatch[5] || fullMatch[6] || '';
    if (termRaw === '1' || termRaw === '一' || termRaw === '秋' || termRaw === '秋季') {
      return `${y1}-${y2} 秋季`;
    }
    if (termRaw === '2' || termRaw === '二' || termRaw === '春' || termRaw === '春季') {
      return `${y1}-${y2} 春季`;
    }
    if (termRaw === '3' || termRaw === '三' || termRaw === '暑' || termRaw === '暑期') {
      return `${y1}-${y2} 暑期`;
    }
    return `${y1}-${y2}`;
  }

  // Match e.g. "2025秋", "2026春"
  const shortMatch = t.match(/^(20\d{2})\s*(秋季|春季|暑期|秋|春|暑)$/);
  if (shortMatch) {
    const year = Number(shortMatch[1]);
    const term = shortMatch[2];
    if (term.startsWith('秋')) return `${year}-${year + 1} 秋季`;
    if (term.startsWith('春')) return `${year - 1}-${year} 春季`;
    return `${year - 1}-${year} 暑期`;
  }

  return null;
}

function parseSpecialGradeToken(token: string): SpecialGrade | null {
  const upper = token.trim().toUpperCase();
  if (
    upper === 'P' ||
    upper === 'NP' ||
    upper === 'W' ||
    upper === 'I' ||
    upper === 'EX' ||
    upper === 'F'
  ) {
    return upper;
  }
  const t = token.trim();
  if (t === '合格' || t === '通过' || t === '记P') return 'P';
  if (t === '不合格' || t === '不通过') return 'NP';
  if (t === '退课' || t === '中期退课') return 'W';
  if (t === '缓考') return 'I';
  if (t === '免修') return 'EX';
  if (t === '不及格' || t === '挂科') return 'F';
  return null;
}

function isLikelyCourseCode(token: string): boolean {
  // PKU course codes are typically 8 digits (e.g. 02531180) or alphanumeric code like 00131420
  return /^\d{6,10}$/.test(token) || /^[A-Za-z]{2,4}\d{4,6}$/.test(token);
}

function parseNumberToken(token: string): number | null {
  const cleaned = token.trim().replace(/(?:学分|分)$/u, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : null;
}

function splitPasteLine(line: string): string[] {
  if (line.includes('\t')) {
    return line
      .split('\t')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (line.includes('|')) {
    return line
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (line.includes(',') || line.includes('，')) {
    return line
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return line
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parsePastedGrades(
  rawText: string,
  defaultSemester = '2025-2026 秋季',
): ParsedGradePreview {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rows: ParsedGradeRow[] = [];
  const skipped: SkippedPasteLine[] = [];

  let activeSemester = defaultSemester;

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    // Standalone semester heading line (e.g. "2025-2026 秋季" or "2025-2026学年 第1学期")
    const standaloneSem = normalizeSemesterToken(rawLine);
    if (standaloneSem) {
      activeSemester = standaloneSem;
      continue;
    }

    const tokens = splitPasteLine(rawLine);
    if (tokens.length < 2) {
      skipped.push({
        lineNumber,
        text: rawLine,
        reason: '字段过少（至少需要课程名、学分与成绩）',
      });
      continue;
    }

    // Detect table header row
    const lowerLine = rawLine.toLowerCase();
    const headerHitCount = HEADER_KEYWORDS.filter((kw) => lowerLine.includes(kw)).length;
    if (headerHitCount >= 2) {
      skipped.push({
        lineNumber,
        text: rawLine,
        reason: '识别为表头行，已自动跳过',
      });
      continue;
    }

    let semester = activeSemester;
    let specialGrade: SpecialGrade | null = null;
    const numericCandidates: { index: number; value: number; raw: string }[] = [];
    const textCandidates: { index: number; text: string }[] = [];

    for (let idx = 0; idx < tokens.length; idx += 1) {
      const tok = tokens[idx];

      // Check semester token
      const normSem = normalizeSemesterToken(tok);
      if (normSem) {
        semester = normSem;
        continue;
      }

      // Skip pure row index at column 0 when row has >= 4 columns (common in PKU portal tables)
      if (idx === 0 && tokens.length >= 4 && /^\d{1,3}\.?$/.test(tok)) {
        continue;
      }

      // Skip 6-10 digit course codes
      if (isLikelyCourseCode(tok)) {
        continue;
      }

      // Check special grade
      const sg = parseSpecialGradeToken(tok);
      if (sg && specialGrade === null) {
        specialGrade = sg;
        continue;
      }

      // Check numeric value
      const num = parseNumberToken(tok);
      if (num !== null) {
        numericCandidates.push({ index: idx, value: num, raw: tok });
        continue;
      }

      // Ignore standard PKU course type labels
      if (COURSE_CATEGORY_WORDS.has(tok)) {
        continue;
      }

      textCandidates.push({ index: idx, text: tok });
    }

    let credits: number | null = null;
    let gradeKind: CourseGradeKind = 'numeric';
    let score = 0;

    if (specialGrade !== null) {
      gradeKind = specialGrade;
      const creditCand = numericCandidates.find((c) => c.value >= 0.5 && c.value <= 16);
      if (creditCand) {
        credits = creditCand.value;
      }
    } else if (numericCandidates.length >= 2) {
      const first = numericCandidates[0].value;
      const second = numericCandidates[1].value;

      if (first >= 0.5 && first <= 16 && second >= 0 && second <= 100) {
        // Standard order: credit then score (extra trailing number like GPA is safely ignored)
        credits = first;
        score = second;
      } else if (first > 16 && first <= 100 && second >= 0.5 && second <= 16) {
        // Reversed order: score then credit
        score = first;
        credits = second;
      } else {
        // Fallback search for a valid (credit, score) pair
        const scoreCand = numericCandidates.find((c) => c.value >= 17 && c.value <= 100);
        const creditCand = numericCandidates.find(
          (c) => c !== scoreCand && c.value >= 0.5 && c.value <= 16,
        );
        if (scoreCand && creditCand) {
          credits = creditCand.value;
          score = scoreCand.value;
        }
      }
    }

    if (credits === null) {
      skipped.push({
        lineNumber,
        text: rawLine,
        reason: '未能同时识别有效的学分与成绩（支持数字分数或 P/NP/W/I/EX/F）',
      });
      continue;
    }

    // Pick course name: prefer earliest substantial text token, or join leading text tokens if whitespace-split
    let name = '';
    if (textCandidates.length === 1) {
      name = textCandidates[0].text;
    } else if (textCandidates.length > 1) {
      // If whitespace-split, join consecutive text tokens before the first numeric token
      const firstNumIdx = numericCandidates[0]?.index ?? tokens.length;
      const leadingTexts = textCandidates.filter((t) => t.index < firstNumIdx);
      if (leadingTexts.length > 0 && !rawLine.includes('\t') && !rawLine.includes('|') && !rawLine.includes(',')) {
        name = leadingTexts.map((t) => t.text).join(' ');
      } else {
        // Tab/CSV/pipe structured table: pick the first substantial text column (usually course title)
        name = leadingTexts[0]?.text ?? textCandidates[0].text;
      }
    }

    if (!name) {
      name = `未命名课程 #${rows.length + 1}`;
    }

    rows.push({
      lineNumber,
      name,
      semester,
      credits,
      gradeKind,
      score,
      rawLine,
    });
  }

  return { rows, skipped };
}

/* ==================== Sample Data & CSV Export ==================== */

export function createSamplePkuCourses(): GpaCourse[] {
  return [
    {
      id: 'sample_macro',
      name: '宏观经济学',
      semester: '2025-2026 秋季',
      credits: 4,
      gradeKind: 'numeric',
      score: 91,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_politics',
      name: '政治学原理',
      semester: '2025-2026 秋季',
      credits: 3,
      gradeKind: 'numeric',
      score: 88,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_lit',
      name: '中国古代文学史（上）',
      semester: '2025-2026 秋季',
      credits: 3,
      gradeKind: 'numeric',
      score: 93,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_mathb',
      name: '高等数学 B（一）',
      semester: '2025-2026 秋季',
      credits: 4,
      gradeKind: 'numeric',
      score: 82,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_pe',
      name: '太极拳（体育）',
      semester: '2025-2026 秋季',
      credits: 1,
      gradeKind: 'P',
      score: 0,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_micro',
      name: '微观经济学',
      semester: '2025-2026 春季',
      credits: 4,
      gradeKind: 'numeric',
      score: 89,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_eng',
      name: '大学英语（四）',
      semester: '2025-2026 春季',
      credits: 2,
      gradeKind: 'numeric',
      score: 94,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_soc',
      name: '社会学导论',
      semester: '2025-2026 春季',
      credits: 3,
      gradeKind: 'numeric',
      score: 86,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_la',
      name: '线性代数 B',
      semester: '2025-2026 春季',
      credits: 4,
      gradeKind: 'numeric',
      score: 84,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_film',
      name: '电影艺术概论（通选）',
      semester: '2025-2026 春季',
      credits: 2,
      gradeKind: 'P',
      score: 0,
      isSimulated: false,
      included: true,
    },
    {
      id: 'sample_sim_econometrics',
      name: '计量经济学',
      semester: '2026-2027 秋季（期末估分）',
      credits: 3,
      gradeKind: 'numeric',
      score: 88,
      isSimulated: true,
      included: true,
    },
    {
      id: 'sample_sim_ipe',
      name: '国际政治经济学',
      semester: '2026-2027 秋季（期末估分）',
      credits: 3,
      gradeKind: 'numeric',
      score: 91,
      isSimulated: true,
      included: true,
    },
    {
      id: 'sample_sim_history',
      name: '中国近现代史纲要',
      semester: '2026-2027 秋季（期末估分）',
      credits: 3,
      gradeKind: 'numeric',
      score: 85,
      isSimulated: true,
      included: true,
    },
  ];
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportGpaCoursesCsv(
  courses: readonly GpaCourse[],
  summary: GpaSummary,
  options: GpaCalcOptions = DEFAULT_GPA_OPTIONS,
): string {
  const lines: string[] = [];
  lines.push('# 未名工具箱 · 北大绩点计算与模拟导出');
  lines.push(
    ['总绩点 (GPA)', summary.overallGpa.toFixed(4), '计绩点学分', summary.gpaCredits, '已获总学分', summary.earnedCredits]
      .map(escapeCsvCell)
      .join(','),
  );
  lines.push(
    [
      '不及格处理规则',
      options.includeFailInGpaDenominator
        ? 'F/<60 按 0 绩点计入分母（严格模式）'
        : '不及格不计入平均学分绩点（教务规则）',
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  lines.push('');
  lines.push(
    ['学期', '课程名称', '学分', '成绩', '单科绩点', '是否模拟估分', '是否纳入计算']
      .map(escapeCsvCell)
      .join(','),
  );

  for (const course of courses) {
    const evalResult = evaluateCourseGrade(course, options);
    lines.push(
      [
        course.semester,
        course.name,
        course.credits,
        evalResult.displayGrade,
        evalResult.gpa !== null ? evalResult.gpa.toFixed(4) : '不计绩点',
        course.isSimulated ? '模拟估分' : '已出分',
        course.included ? '是' : '已排除',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
