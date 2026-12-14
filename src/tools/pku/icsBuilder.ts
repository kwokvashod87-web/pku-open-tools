import {
  PKU_MAIN_TIMETABLE,
  PKU_SEMESTER_PRESETS,
  WEEKDAY_LABELS,
  getTimeRangeForPeriods,
} from '../../data/pkuCalendarData';
import type { PkuHolidayNote, PkuMakeupRule, PkuSemesterConfig } from '../../types';

export type WeekParity = 'all' | 'odd' | 'even';
export type WeekdayNum = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface ScheduleCourse {
  id: string;
  name: string;
  weekday: WeekdayNum;
  startPeriod: number;
  endPeriod: number;
  startWeek: number;
  endWeek: number;
  parity: WeekParity;
  location: string;
  teacher: string;
  colorIndex?: number;
}

export interface EditableSemesterCalendar {
  presetId: string;
  label: string;
  semesterCode: string;
  firstMonday: string; // YYYY-MM-DD
  teachingWeeks: number;
  holidays: PkuHolidayNote[];
  makeups: PkuMakeupRule[];
  isVerifiedOfficial: boolean;
  sourceNote: string;
}

export interface ScheduleConflict {
  courseAId: string;
  courseBId: string;
  courseAName: string;
  courseBName: string;
  weekday: WeekdayNum;
  overlapStartPeriod: number;
  overlapEndPeriod: number;
  overlapWeeks: number[];
}

export interface ClassOccurrence {
  uid: string;
  courseId: string;
  courseName: string;
  date: string; // YYYY-MM-DD
  weekNumber: number;
  weekday: WeekdayNum;
  startPeriod: number;
  endPeriod: number;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  location: string;
  teacher: string;
  isMakeup: boolean;
  makeupNote?: string;
}

export interface ScheduleExpansionResult {
  occurrences: ClassOccurrence[];
  skippedHolidayClassCount: number;
  skippedHolidayDates: string[];
  configuredHolidayCount: number;
  makeupEventCount: number;
  effectiveWeek1Monday: string;
  firstMondayWasAdjusted: boolean;
  warnings: string[];
}

export interface IcsBuildOptions {
  calendarName?: string;
  enableReminder?: boolean;
  reminderMinutes?: number;
  /** Optional deterministic UTC timestamp (YYYYMMDDTHHMMSSZ) for reproducible output/tests */
  dtstampUtc?: string;
}

export interface IcsBuildResult extends ScheduleExpansionResult {
  icsText: string;
  filename: string;
}

export interface ParsedCourseRow {
  lineNumber: number;
  name: string;
  weekday: WeekdayNum;
  startPeriod: number;
  endPeriod: number;
  startWeek: number;
  endWeek: number;
  parity: WeekParity;
  location: string;
  teacher: string;
  rawLine: string;
}

export interface SkippedCourseLine {
  lineNumber: number;
  text: string;
  reason: string;
}

export interface ParsedCoursesPreview {
  rows: ParsedCourseRow[];
  skipped: SkippedCourseLine[];
}

export const PARITY_LABELS: Readonly<Record<WeekParity, string>> = {
  all: '全周',
  odd: '单周',
  even: '双周',
};

export const WEEKDAY_NUMS: readonly WeekdayNum[] = [1, 2, 3, 4, 5, 6, 7];

/* ==================== Pure Calendar Date Helpers (Timezone-Safe UTC Math) ==================== */

export function parseIsoDate(
  iso: string,
): { year: number; month: number; day: number } | null {
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function isValidIsoDate(iso: string): boolean {
  return parseIsoDate(iso) !== null;
}

export function formatIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** ISO weekday: 1 = Monday ... 7 = Sunday */
export function getIsoWeekday(iso: string): WeekdayNum | null {
  const parsed = parseIsoDate(iso);
  if (!parsed) return null;
  const day = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay();
  return (day === 0 ? 7 : day) as WeekdayNum;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  if (!a || !b) return 0;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

/* ==================== Preset Helpers ==================== */

export function getSemesterPresetById(id: string): PkuSemesterConfig {
  return (
    PKU_SEMESTER_PRESETS.find((p) => p.id === id) ?? PKU_SEMESTER_PRESETS[0]
  );
}

export function createEditableCalendarFromPreset(
  preset: PkuSemesterConfig,
): EditableSemesterCalendar {
  const noteMap = new Map(preset.holidayNotes.map((h) => [h.date, h.name]));
  const mergedHolidays: PkuHolidayNote[] = Array.from(
    new Set([...preset.holidays, ...preset.holidayNotes.map((h) => h.date)]),
  )
    .sort()
    .map((date) => ({
      date,
      name: noteMap.get(date) ?? '节假日停课',
    }));

  return {
    presetId: preset.id,
    label: preset.label,
    semesterCode: preset.semester,
    firstMonday: preset.firstMonday,
    teachingWeeks: preset.teachingWeeks,
    holidays: mergedHolidays,
    makeups: preset.makeups.map((m) => ({ ...m })),
    isVerifiedOfficial: preset.isVerifiedOfficial,
    sourceNote: preset.sourceNote,
  };
}

/* ==================== Week Parity & Conflict Detection ==================== */

export function weekMatchesParity(week: number, parity: WeekParity): boolean {
  if (parity === 'odd') return week % 2 === 1;
  if (parity === 'even') return week % 2 === 0;
  return true;
}

export function detectScheduleConflicts(
  courses: readonly ScheduleCourse[],
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];

  for (let i = 0; i < courses.length; i += 1) {
    const a = courses[i];
    const aStartP = Math.min(a.startPeriod, a.endPeriod);
    const aEndP = Math.max(a.startPeriod, a.endPeriod);
    const aStartW = Math.min(a.startWeek, a.endWeek);
    const aEndW = Math.max(a.startWeek, a.endWeek);

    for (let j = i + 1; j < courses.length; j += 1) {
      const b = courses[j];
      if (a.weekday !== b.weekday) continue;

      const bStartP = Math.min(b.startPeriod, b.endPeriod);
      const bEndP = Math.max(b.startPeriod, b.endPeriod);
      const overlapStartPeriod = Math.max(aStartP, bStartP);
      const overlapEndPeriod = Math.min(aEndP, bEndP);
      if (overlapStartPeriod > overlapEndPeriod) continue;

      const bStartW = Math.min(b.startWeek, b.endWeek);
      const bEndW = Math.max(b.startWeek, b.endWeek);
      const wStart = Math.max(aStartW, bStartW);
      const wEnd = Math.min(aEndW, bEndW);
      if (wStart > wEnd) continue;

      const overlapWeeks: number[] = [];
      for (let w = wStart; w <= wEnd; w += 1) {
        if (weekMatchesParity(w, a.parity) && weekMatchesParity(w, b.parity)) {
          overlapWeeks.push(w);
        }
      }

      if (overlapWeeks.length > 0) {
        conflicts.push({
          courseAId: a.id,
          courseBId: b.id,
          courseAName: a.name,
          courseBName: b.name,
          weekday: a.weekday,
          overlapStartPeriod,
          overlapEndPeriod,
          overlapWeeks,
        });
      }
    }
  }

  return conflicts;
}

/* ==================== Concrete Occurrence Expansion ==================== */

function sanitizeUidPart(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, '');
  return cleaned || 'course';
}

export function expandScheduleOccurrences(
  courses: readonly ScheduleCourse[],
  calendar: EditableSemesterCalendar,
): ScheduleExpansionResult {
  const warnings: string[] = [];
  const maxPeriod = PKU_MAIN_TIMETABLE.periods.length;
  const teachingWeeks = Math.max(1, Math.min(24, Math.floor(calendar.teachingWeeks || 16)));

  const parsedFirst = parseIsoDate(calendar.firstMonday);
  if (!parsedFirst) {
    return {
      occurrences: [],
      skippedHolidayClassCount: 0,
      skippedHolidayDates: [],
      configuredHolidayCount: calendar.holidays.length,
      makeupEventCount: 0,
      effectiveWeek1Monday: calendar.firstMonday,
      firstMondayWasAdjusted: false,
      warnings: ['开学首周一日期格式无效，请使用 YYYY-MM-DD 格式。'],
    };
  }

  const firstWeekday = getIsoWeekday(calendar.firstMonday) ?? 1;
  const firstMondayWasAdjusted = firstWeekday !== 1;
  const effectiveWeek1Monday = firstMondayWasAdjusted
    ? addDaysIso(calendar.firstMonday, -(firstWeekday - 1))
    : calendar.firstMonday;

  if (firstMondayWasAdjusted) {
    warnings.push(
      `填写的开学首日（${calendar.firstMonday}）为${WEEKDAY_LABELS[firstWeekday]}，已自动对齐至当周周一（${effectiveWeek1Monday}）推算课表。`,
    );
  }

  const holidaySet = new Set<string>();
  for (const h of calendar.holidays) {
    if (isValidIsoDate(h.date)) {
      holidaySet.add(h.date);
    }
  }

  const makeupMap = new Map<string, PkuMakeupRule>();
  for (const m of calendar.makeups) {
    if (isValidIsoDate(m.makeupDate)) {
      makeupMap.set(m.makeupDate, m);
    }
  }

  const occurrences: ClassOccurrence[] = [];
  const skippedHolidayDateSet = new Set<string>();
  let skippedHolidayClassCount = 0;
  let makeupEventCount = 0;

  const normalizedCourses = courses
    .map((c, idx) => {
      const startP = Math.max(1, Math.min(maxPeriod, Math.min(c.startPeriod, c.endPeriod)));
      const endP = Math.max(1, Math.min(maxPeriod, Math.max(c.startPeriod, c.endPeriod)));
      const startW = Math.max(1, Math.min(teachingWeeks, Math.min(c.startWeek, c.endWeek)));
      const endW = Math.max(1, Math.min(teachingWeeks, Math.max(c.startWeek, c.endWeek)));
      const timeRange = getTimeRangeForPeriods(startP, endP);
      if (!timeRange) return null;
      return {
        course: c,
        idx,
        startP,
        endP,
        startW,
        endW,
        startTime: timeRange.start,
        endTime: timeRange.end,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // 1. Expand regular weekly classes
  for (const item of normalizedCourses) {
    const { course, idx, startP, endP, startW, endW, startTime, endTime } = item;
    for (let week = startW; week <= endW; week += 1) {
      if (!weekMatchesParity(week, course.parity)) continue;

      const dateIso = addDaysIso(
        effectiveWeek1Monday,
        (week - 1) * 7 + (course.weekday - 1),
      );

      // Makeup days override regular weekend/weekday schedule for that date
      if (makeupMap.has(dateIso)) {
        continue;
      }

      if (holidaySet.has(dateIso)) {
        skippedHolidayClassCount += 1;
        skippedHolidayDateSet.add(dateIso);
        continue;
      }

      const compactDate = dateIso.replace(/-/g, '');
      occurrences.push({
        uid: `pku-${sanitizeUidPart(calendar.semesterCode)}-${sanitizeUidPart(course.id)}-${idx}-${compactDate}-p${startP}@pku-openbox.local`,
        courseId: course.id,
        courseName: course.name.trim() || '未命名课程',
        date: dateIso,
        weekNumber: week,
        weekday: course.weekday,
        startPeriod: startP,
        endPeriod: endP,
        startTime,
        endTime,
        location: course.location.trim(),
        teacher: course.teacher.trim(),
        isMakeup: false,
      });
    }
  }

  // 2. Expand makeup-class rules
  for (const makeup of makeupMap.values()) {
    const deltaDays = diffDaysIso(effectiveWeek1Monday, makeup.makeupDate);
    const weekNumber = Math.floor(deltaDays / 7) + 1;

    if (weekNumber < 1 || weekNumber > teachingWeeks) {
      warnings.push(
        `调休补课日期 ${makeup.makeupDate} 位于第 ${weekNumber} 周，超出当前设置的 1–${teachingWeeks} 教学周范围，未生成该日补课日程。`,
      );
      continue;
    }

    const compactDate = makeup.makeupDate.replace(/-/g, '');
    const noteText =
      makeup.note.trim() || `按${WEEKDAY_LABELS[makeup.followWeekday]}课表补课`;

    for (const item of normalizedCourses) {
      const { course, idx, startP, endP, startW, endW, startTime, endTime } = item;
      if (course.weekday !== makeup.followWeekday) continue;
      if (weekNumber < startW || weekNumber > endW) continue;
      if (!weekMatchesParity(weekNumber, course.parity)) continue;

      makeupEventCount += 1;
      occurrences.push({
        uid: `pku-makeup-${sanitizeUidPart(calendar.semesterCode)}-${sanitizeUidPart(course.id)}-${idx}-${compactDate}-p${startP}@pku-openbox.local`,
        courseId: course.id,
        courseName: course.name.trim() || '未命名课程',
        date: makeup.makeupDate,
        weekNumber,
        weekday: makeup.followWeekday,
        startPeriod: startP,
        endPeriod: endP,
        startTime,
        endTime,
        location: course.location.trim(),
        teacher: course.teacher.trim(),
        isMakeup: true,
        makeupNote: noteText,
      });
    }
  }

  occurrences.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.startTime !== b.startTime) return a.startTime.localeCompare(b.startTime);
    return a.courseName.localeCompare(b.courseName, 'zh-CN');
  });

  return {
    occurrences,
    skippedHolidayClassCount,
    skippedHolidayDates: Array.from(skippedHolidayDateSet).sort(),
    configuredHolidayCount: holidaySet.size,
    makeupEventCount,
    effectiveWeek1Monday,
    firstMondayWasAdjusted,
    warnings,
  };
}

/* ==================== RFC 5545 Escaping, Line Folding & Builder ==================== */

const utf8Encoder = new TextEncoder();

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * RFC 5545 Section 3.1 line folding:
 * Each physical line MUST NOT exceed 75 UTF-8 octets (excluding CRLF).
 * Continuation lines begin with a single space (0x20), which counts as 1 octet.
 */
export function foldIcsLine(line: string, maxOctets = 75): string {
  if (utf8Encoder.encode(line).length <= maxOctets) {
    return line;
  }

  const segments: string[] = [];
  let current = '';
  let currentOctets = 0;

  for (const ch of line) {
    const chOctets = utf8Encoder.encode(ch).length;
    const limit = segments.length === 0 ? maxOctets : maxOctets - 1;
    if (currentOctets + chOctets > limit && current.length > 0) {
      segments.push(segments.length === 0 ? current : ` ${current}`);
      current = ch;
      currentOctets = chOctets;
    } else {
      current += ch;
      currentOctets += chOctets;
    }
  }

  if (current.length > 0) {
    segments.push(segments.length === 0 ? current : ` ${current}`);
  }

  return segments.join('\r\n');
}

function formatUtcTimestamp(date: Date = new Date()): string {
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function formatLocalIcsDateTime(dateIso: string, hhmm: string): string {
  const compactDate = dateIso.replace(/-/g, '');
  const [hh, mm] = hhmm.split(':');
  return `${compactDate}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
}

export function buildIcsContent(
  courses: readonly ScheduleCourse[],
  calendar: EditableSemesterCalendar,
  options: IcsBuildOptions = {},
): IcsBuildResult {
  const expansion = expandScheduleOccurrences(courses, calendar);
  const enableReminder = options.enableReminder ?? true;
  const reminderMinutes = Math.max(
    1,
    Math.min(180, Math.floor(options.reminderMinutes ?? 15)),
  );
  const dtstamp = options.dtstampUtc ?? formatUtcTimestamp();
  const calName =
    options.calendarName?.trim() ||
    `北大课表 ${calendar.semesterCode}（${PKU_MAIN_TIMETABLE.label}）`;

  const rawLines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PKU OpenBox//PKU Main Campus Timetable//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    'X-WR-TIMEZONE:Asia/Shanghai',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Shanghai',
    'X-LIC-LOCATION:Asia/Shanghai',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800',
    'TZNAME:CST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const occ of expansion.occurrences) {
    const summaryText = occ.isMakeup
      ? `[补课] ${occ.courseName}`
      : occ.courseName;
    const periodLabel =
      occ.startPeriod === occ.endPeriod
        ? `第 ${occ.startPeriod} 节`
        : `第 ${occ.startPeriod}–${occ.endPeriod} 节`;
    const descParts: string[] = [
      `第 ${occ.weekNumber} 周 · ${WEEKDAY_LABELS[occ.weekday]} ${periodLabel}（${occ.startTime}–${occ.endTime}）`,
    ];
    if (occ.teacher) {
      descParts.push(`授课教师：${occ.teacher}`);
    }
    if (occ.location) {
      descParts.push(`上课地点：${occ.location}`);
    }
    if (occ.isMakeup && occ.makeupNote) {
      descParts.push(`调休说明：${occ.makeupNote}`);
    }
    descParts.push(`作息标准：${PKU_MAIN_TIMETABLE.label} 12 节作息（未名工具箱生成）`);

    rawLines.push('BEGIN:VEVENT');
    rawLines.push(`UID:${occ.uid}`);
    rawLines.push(`DTSTAMP:${dtstamp}`);
    rawLines.push(
      `DTSTART;TZID=Asia/Shanghai:${formatLocalIcsDateTime(occ.date, occ.startTime)}`,
    );
    rawLines.push(
      `DTEND;TZID=Asia/Shanghai:${formatLocalIcsDateTime(occ.date, occ.endTime)}`,
    );
    rawLines.push(`SUMMARY:${escapeIcsText(summaryText)}`);
    if (occ.location) {
      rawLines.push(`LOCATION:${escapeIcsText(occ.location)}`);
    }
    rawLines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);

    if (enableReminder) {
      const alarmDesc = occ.location
        ? `即将上课：${occ.courseName}（${occ.location}）`
        : `即将上课：${occ.courseName}`;
      rawLines.push('BEGIN:VALARM');
      rawLines.push('ACTION:DISPLAY');
      rawLines.push(`TRIGGER:-PT${reminderMinutes}M`);
      rawLines.push(`DESCRIPTION:${escapeIcsText(alarmDesc)}`);
      rawLines.push('END:VALARM');
    }

    rawLines.push('END:VEVENT');
  }

  rawLines.push('END:VCALENDAR');

  const foldedLines = rawLines.map((line) => foldIcsLine(line));
  const icsText = `${foldedLines.join('\r\n')}\r\n`;
  const filename = `pku-schedule-${sanitizeUidPart(calendar.semesterCode)}.ics`;

  return {
    ...expansion,
    icsText,
    filename,
  };
}

/* ==================== Batch Text Course Importer ==================== */

function parseWeekdayToken(token: string): WeekdayNum | null {
  const t = token.trim().toLowerCase();
  const map: Record<string, WeekdayNum> = {
    周一: 1,
    星期一: 1,
    礼拜一: 1,
    周1: 1,
    mon: 1,
    monday: 1,
    周二: 2,
    星期二: 2,
    礼拜二: 2,
    周2: 2,
    tue: 2,
    tuesday: 2,
    周三: 3,
    星期三: 3,
    礼拜三: 3,
    周3: 3,
    wed: 3,
    wednesday: 3,
    周四: 4,
    星期四: 4,
    礼拜四: 4,
    周4: 4,
    thu: 4,
    thursday: 4,
    周五: 5,
    星期五: 5,
    礼拜五: 5,
    周5: 5,
    fri: 5,
    friday: 5,
    周六: 6,
    星期六: 6,
    礼拜六: 6,
    周6: 6,
    sat: 6,
    saturday: 6,
    周日: 7,
    周天: 7,
    星期日: 7,
    星期天: 7,
    礼拜日: 7,
    礼拜天: 7,
    周7: 7,
    sun: 7,
    sunday: 7,
  };
  if (map[t]) return map[t];

  // Match embedded e.g. "周二(3-4节)" -> handled separately if split, or prefix
  return null;
}

function parsePeriodRangeToken(
  token: string,
): { startPeriod: number; endPeriod: number } | null {
  const t = token.trim();
  const rangeMatch = t.match(/^第?\s*(\d{1,2})\s*[-–—~至到]\s*(\d{1,2})\s*节?$/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (a >= 1 && a <= 12 && b >= 1 && b <= 12) {
      return { startPeriod: Math.min(a, b), endPeriod: Math.max(a, b) };
    }
  }
  const singleMatch = t.match(/^第?\s*(\d{1,2})\s*节$/);
  if (singleMatch) {
    const a = Number(singleMatch[1]);
    if (a >= 1 && a <= 12) {
      return { startPeriod: a, endPeriod: a };
    }
  }
  return null;
}

function parseWeekRangeToken(
  token: string,
  maxWeeks: number,
): { startWeek: number; endWeek: number; parity?: WeekParity } | null {
  const t = token.trim();
  const match = t.match(
    /^第?\s*(\d{1,2})\s*[-–—~至到]\s*(\d{1,2})\s*周(?:\s*[（(]?(单周|双周|单|双|全周|odd|even)[）)]?)?$/i,
  );
  if (!match) return null;

  const a = Number(match[1]);
  const b = Number(match[2]);
  if (a < 1 || b < 1 || a > 24 || b > 24) return null;

  let parity: WeekParity | undefined;
  const pRaw = (match[3] ?? '').toLowerCase();
  if (pRaw === '单' || pRaw === '单周' || pRaw === 'odd') parity = 'odd';
  else if (pRaw === '双' || pRaw === '双周' || pRaw === 'even') parity = 'even';
  else if (pRaw === '全周') parity = 'all';

  return {
    startWeek: Math.min(a, b, maxWeeks),
    endWeek: Math.min(Math.max(a, b), maxWeeks),
    parity,
  };
}

function parseStandaloneParity(token: string): WeekParity | null {
  const t = token.trim().toLowerCase();
  if (t === '单' || t === '单周' || t === 'odd') return 'odd';
  if (t === '双' || t === '双周' || t === 'even') return 'even';
  if (t === '全周' || t === '每周' || t === 'all') return 'all';
  return null;
}

export function parsePastedCourses(
  rawText: string,
  defaultTeachingWeeks = 16,
): ParsedCoursesPreview {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rows: ParsedCourseRow[] = [];
  const skipped: SkippedCourseLine[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    let parts: string[];
    if (rawLine.includes('\t')) {
      parts = rawLine.split('\t').map((s) => s.trim()).filter(Boolean);
    } else if (rawLine.includes('|')) {
      parts = rawLine.split('|').map((s) => s.trim()).filter(Boolean);
    } else if (rawLine.includes('，') || rawLine.includes(',')) {
      parts = rawLine.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    } else {
      parts = rawLine.split(/\s+/).map((s) => s.trim()).filter(Boolean);
    }

    // Skip header row
    const lower = rawLine.toLowerCase();
    if (
      (lower.includes('课程') && (lower.includes('星期') || lower.includes('节次'))) ||
      (lower.includes('course') && lower.includes('weekday'))
    ) {
      skipped.push({ lineNumber, text: rawLine, reason: '识别为表头行，已跳过' });
      continue;
    }

    let weekday: WeekdayNum | null = null;
    let startPeriod: number | null = null;
    let endPeriod: number | null = null;
    let startWeek = 1;
    let endWeek = defaultTeachingWeeks;
    let parity: WeekParity = 'all';
    const remainingTexts: string[] = [];

    for (const tok of parts) {
      if (weekday === null) {
        const wd = parseWeekdayToken(tok);
        if (wd !== null) {
          weekday = wd;
          continue;
        }
      }

      if (startPeriod === null) {
        const pr = parsePeriodRangeToken(tok);
        if (pr !== null) {
          startPeriod = pr.startPeriod;
          endPeriod = pr.endPeriod;
          continue;
        }
      }

      const wr = parseWeekRangeToken(tok, defaultTeachingWeeks);
      if (wr !== null) {
        startWeek = wr.startWeek;
        endWeek = wr.endWeek;
        if (wr.parity) parity = wr.parity;
        continue;
      }

      const sp = parseStandaloneParity(tok);
      if (sp !== null) {
        parity = sp;
        continue;
      }

      remainingTexts.push(tok);
    }

    if (weekday === null || startPeriod === null || endPeriod === null) {
      skipped.push({
        lineNumber,
        text: rawLine,
        reason: '需包含星期（如 周二）与节次（如 3-4节）',
      });
      continue;
    }

    const name = remainingTexts[0] ?? `未命名课程 #${rows.length + 1}`;
    const location = remainingTexts[1] ?? '';
    const teacher = remainingTexts[2] ?? '';

    rows.push({
      lineNumber,
      name,
      weekday,
      startPeriod,
      endPeriod,
      startWeek,
      endWeek,
      parity,
      location,
      teacher,
      rawLine,
    });
  }

  return { rows, skipped };
}

/* ==================== Sample PKU Schedule ==================== */

export function createSamplePkuSchedule(): ScheduleCourse[] {
  return [
    {
      id: 'pku_macro',
      name: '宏观经济学',
      weekday: 1,
      startPeriod: 1,
      endPeriod: 2,
      startWeek: 1,
      endWeek: 16,
      parity: 'all',
      location: '二教 101',
      teacher: '厉老师',
      colorIndex: 0,
    },
    {
      id: 'pku_lit',
      name: '中国古代文学史（上）',
      weekday: 2,
      startPeriod: 3,
      endPeriod: 4,
      startWeek: 1,
      endWeek: 16,
      parity: 'all',
      location: '理教 108',
      teacher: '程老师',
      colorIndex: 1,
    },
    {
      id: 'pku_pol',
      name: '政治学原理',
      weekday: 3,
      startPeriod: 5,
      endPeriod: 6,
      startWeek: 1,
      endWeek: 16,
      parity: 'all',
      location: '三教 103',
      teacher: '燕老师',
      colorIndex: 2,
    },
    {
      id: 'pku_eng',
      name: '大学英语（四）',
      weekday: 4,
      startPeriod: 3,
      endPeriod: 4,
      startWeek: 1,
      endWeek: 16,
      parity: 'all',
      location: '二教 407',
      teacher: '林老师',
      colorIndex: 3,
    },
    {
      id: 'pku_method_odd',
      name: '社会调查与研究方法',
      weekday: 5,
      startPeriod: 7,
      endPeriod: 8,
      startWeek: 1,
      endWeek: 16,
      parity: 'odd',
      location: '文史楼 201',
      teacher: '周老师',
      colorIndex: 4,
    },
    {
      id: 'pku_writing_even',
      name: '学术写作工作坊',
      weekday: 5,
      startPeriod: 7,
      endPeriod: 8,
      startWeek: 1,
      endWeek: 16,
      parity: 'even',
      location: '文史楼 201',
      teacher: '周老师',
      colorIndex: 5,
    },
    {
      id: 'pku_music',
      name: '西方古典音乐赏析（通选）',
      weekday: 3,
      startPeriod: 10,
      endPeriod: 12,
      startWeek: 1,
      endWeek: 12,
      parity: 'all',
      location: '理教 207',
      teacher: '陈老师',
      colorIndex: 1,
    },
  ];
}
