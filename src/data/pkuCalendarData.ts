import type { PkuPeriod, PkuSemesterConfig, PkuTimetable } from '../types';

/**
 * Verified PKU Main Campus (校本部) 12-period bell schedule.
 * Fetched verbatim from:
 * https://raw.githubusercontent.com/Untergang1/pku2cal/HEAD/config/timetables/pku-main.json
 * Verified date: 2026-12-14.
 *
 * Note: Upstream config/pku-main-2026-2027-1.json mistakenly points "timetable" to "pku-ss"
 * (Software & Microelectronics campus, 08:30 start). We explicitly bind PKU Main Campus
 * schedules to this verified 08:00-start pku-main timetable.
 */
export const PKU_MAIN_TIMETABLE: PkuTimetable = {
  id: 'pku-main',
  label: '北京大学校本部（燕园）',
  sourceUrl:
    'https://raw.githubusercontent.com/Untergang1/pku2cal/HEAD/config/timetables/pku-main.json',
  verifiedDate: '2026-12-14',
  periods: [
    { period: 1, start: '08:00', end: '08:50', segment: 'morning' },
    { period: 2, start: '09:00', end: '09:50', segment: 'morning' },
    { period: 3, start: '10:10', end: '11:00', segment: 'morning' },
    { period: 4, start: '11:10', end: '12:00', segment: 'morning' },
    { period: 5, start: '13:00', end: '13:50', segment: 'afternoon' },
    { period: 6, start: '14:00', end: '14:50', segment: 'afternoon' },
    { period: 7, start: '15:10', end: '16:00', segment: 'afternoon' },
    { period: 8, start: '16:10', end: '17:00', segment: 'afternoon' },
    { period: 9, start: '17:10', end: '18:00', segment: 'afternoon' },
    { period: 10, start: '18:40', end: '19:30', segment: 'evening' },
    { period: 11, start: '19:40', end: '20:30', segment: 'evening' },
    { period: 12, start: '20:40', end: '21:30', segment: 'evening' },
  ],
};

/**
 * Verified 2026-2027-1 Fall semester config fetched from:
 * https://raw.githubusercontent.com/Untergang1/pku2cal/HEAD/config/pku-main-2026-2027-1.json
 * Plus an editable 2026-2027-2 Spring semester preset whose first Monday & holiday rules
 * are clearly marked as user-adjustable until official PKU spring calendar release.
 */
export const PKU_SEMESTER_PRESETS: readonly PkuSemesterConfig[] = [
  {
    id: '2026-2027-1',
    namespace: 'pku-main-calendar',
    semester: '2026-2027-1',
    label: '2026–2027 学年第 1 学期（秋季 · 已核验校历）',
    firstMonday: '2026-09-07',
    teachingWeeks: 16,
    holidays: [
      '2026-09-25',
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
      '2026-10-04',
      '2026-10-05',
      '2026-10-06',
      '2026-10-07',
    ],
    holidayNotes: [
      { date: '2026-09-25', name: '中秋节停课' },
      { date: '2026-10-01', name: '国庆节停课' },
      { date: '2026-10-02', name: '国庆节停课' },
      { date: '2026-10-03', name: '国庆节停课' },
      { date: '2026-10-04', name: '国庆节停课' },
      { date: '2026-10-05', name: '国庆节停课' },
      { date: '2026-10-06', name: '国庆节停课' },
      { date: '2026-10-07', name: '国庆节停课' },
    ],
    makeups: [],
    timetableId: 'pku-main',
    isVerifiedOfficial: true,
    isFirstMondayEditable: true,
    sourceNote:
      '开学首周一（2026-09-07）、16 教学周及停课日期取自 Untergang1/pku2cal 实测配置，并已修正其误指软微作息表的问题，绑定校本部 08:00 起 12 节作息。',
  },
  {
    id: '2026-2027-2',
    namespace: 'pku-main-calendar',
    semester: '2026-2027-2',
    label: '2026–2027 学年第 2 学期（春季 · 可自行调整首周一）',
    firstMonday: '2027-02-22',
    teachingWeeks: 16,
    holidays: [],
    holidayNotes: [],
    makeups: [],
    timetableId: 'pku-main',
    isVerifiedOfficial: false,
    isFirstMondayEditable: true,
    sourceNote:
      '春季学期预设：开学首周一（默认 2027-02-22）与清明/五一/端午停补课日期请以北大教务部正式校历为准，可在下方直接修改首周一与停补课规则。',
  },
];

export const WEEKDAY_LABELS: Readonly<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, string>> = {
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六',
  7: '周日',
};

export function getPeriodByNumber(period: number): PkuPeriod | undefined {
  return PKU_MAIN_TIMETABLE.periods.find((p) => p.period === period);
}

export function getTimeRangeForPeriods(
  startPeriod: number,
  endPeriod: number,
): { start: string; end: string } | null {
  const first = getPeriodByNumber(Math.min(startPeriod, endPeriod));
  const last = getPeriodByNumber(Math.max(startPeriod, endPeriod));
  if (!first || !last) return null;
  return { start: first.start, end: last.end };
}
