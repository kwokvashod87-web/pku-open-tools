import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Code2,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  RotateCcw,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  PKU_MAIN_TIMETABLE,
  PKU_SEMESTER_PRESETS,
  WEEKDAY_LABELS,
  getTimeRangeForPeriods,
} from '../data/pkuCalendarData';
import { downloadTextFile, trackEvent } from '../utils/analytics';
import type { BuiltInToolProps } from '../types';
import {
  PARITY_LABELS,
  WEEKDAY_NUMS,
  buildIcsContent,
  createEditableCalendarFromPreset,
  createSamplePkuSchedule,
  detectScheduleConflicts,
  getSemesterPresetById,
  isValidIsoDate,
  parsePastedCourses,
  weekMatchesParity,
} from './pku/icsBuilder';
import type {
  EditableSemesterCalendar,
  ScheduleCourse,
  WeekParity,
  WeekdayNum,
} from './pku/icsBuilder';

const STORAGE_KEY = 'pku_openbox_ics_state_v1';

interface PersistedIcsState {
  courses: ScheduleCourse[];
  calendar: EditableSemesterCalendar;
  enableReminder: boolean;
  reminderMinutes: number;
  isUsingSample: boolean;
}

const SAMPLE_PASTE_COURSES = `宏观经济学 | 周一 | 1-2节 | 1-16周 | 二教101 | 厉老师
微观经济学 | 周二 | 3-4节 | 1-16周 | 理教108 | 张老师
政治学原理 | 周三 | 5-6节 | 1-16周 | 三教103 | 燕老师
社会调查方法 | 周五 | 7-8节 | 1-16周(单) | 文史楼201 | 周老师
学术写作课 | 周五 | 7-8节 | 1-16周(双) | 文史楼201 | 周老师`;

const COURSE_CARD_PALETTES = [
  'border-teal-200 bg-teal-50/90 text-teal-950',
  'border-amber-200 bg-amber-50/90 text-amber-950',
  'border-indigo-200 bg-indigo-50/90 text-indigo-950',
  'border-emerald-200 bg-emerald-50/90 text-emerald-950',
  'border-sky-200 bg-sky-50/90 text-sky-950',
  'border-stone-300 bg-stone-100/90 text-stone-900',
] as const;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function loadInitialIcsState(): PersistedIcsState {
  const defaultPreset = PKU_SEMESTER_PRESETS[0];
  const fallback: PersistedIcsState = {
    courses: createSamplePkuSchedule(),
    calendar: createEditableCalendarFromPreset(defaultPreset),
    enableReminder: true,
    reminderMinutes: 15,
    isUsingSample: true,
  };

  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedIcsState>;
    if (!Array.isArray(parsed.courses) || !parsed.calendar) {
      return fallback;
    }
    const cal = parsed.calendar;
    const preset = getSemesterPresetById(cal.presetId || defaultPreset.id);
    const sanitizedCal: EditableSemesterCalendar = {
      presetId: preset.id,
      label: typeof cal.label === 'string' && cal.label ? cal.label : preset.label,
      semesterCode:
        typeof cal.semesterCode === 'string' && cal.semesterCode
          ? cal.semesterCode
          : preset.semester,
      firstMonday:
        typeof cal.firstMonday === 'string' && isValidIsoDate(cal.firstMonday)
          ? cal.firstMonday
          : preset.firstMonday,
      teachingWeeks:
        Number.isFinite(cal.teachingWeeks) && cal.teachingWeeks >= 1 && cal.teachingWeeks <= 24
          ? Math.floor(cal.teachingWeeks)
          : preset.teachingWeeks,
      holidays: Array.isArray(cal.holidays)
        ? cal.holidays.filter((h) => h && typeof h.date === 'string' && isValidIsoDate(h.date))
        : createEditableCalendarFromPreset(preset).holidays,
      makeups: Array.isArray(cal.makeups)
        ? cal.makeups.filter(
            (m) =>
              m &&
              typeof m.makeupDate === 'string' &&
              isValidIsoDate(m.makeupDate) &&
              m.followWeekday >= 1 &&
              m.followWeekday <= 7,
          )
        : [],
      isVerifiedOfficial: preset.isVerifiedOfficial,
      sourceNote: preset.sourceNote,
    };

    const validCourses: ScheduleCourse[] = parsed.courses
      .filter((c): c is ScheduleCourse => Boolean(c && typeof c.id === 'string' && typeof c.name === 'string'))
      .map((c, idx) => ({
        id: c.id,
        name: c.name,
        weekday: (c.weekday >= 1 && c.weekday <= 7 ? c.weekday : 1) as WeekdayNum,
        startPeriod: Math.max(1, Math.min(12, Math.floor(c.startPeriod || 1))),
        endPeriod: Math.max(1, Math.min(12, Math.floor(c.endPeriod || 2))),
        startWeek: Math.max(1, Math.min(24, Math.floor(c.startWeek || 1))),
        endWeek: Math.max(1, Math.min(24, Math.floor(c.endWeek || 16))),
        parity: c.parity === 'odd' || c.parity === 'even' ? c.parity : 'all',
        location: typeof c.location === 'string' ? c.location : '',
        teacher: typeof c.teacher === 'string' ? c.teacher : '',
        colorIndex: typeof c.colorIndex === 'number' ? c.colorIndex : idx % COURSE_CARD_PALETTES.length,
      }));

    return {
      courses: validCourses,
      calendar: sanitizedCal,
      enableReminder: parsed.enableReminder !== false,
      reminderMinutes:
        Number.isFinite(parsed.reminderMinutes) && (parsed.reminderMinutes ?? 0) > 0
          ? Number(parsed.reminderMinutes)
          : 15,
      isUsingSample: Boolean(parsed.isUsingSample),
    };
  } catch {
    return fallback;
  }
}

export function IcsGeneratorTool({ onBack, onNavigateTool }: BuiltInToolProps) {
  const initial = useMemo(() => loadInitialIcsState(), []);
  const [courses, setCourses] = useState<ScheduleCourse[]>(initial.courses);
  const [calendar, setCalendar] = useState<EditableSemesterCalendar>(initial.calendar);
  const [enableReminder, setEnableReminder] = useState<boolean>(initial.enableReminder);
  const [reminderMinutes, setReminderMinutes] = useState<number>(initial.reminderMinutes);
  const [isUsingSample, setIsUsingSample] = useState<boolean>(initial.isUsingSample);
  const [toast, setToast] = useState<string | null>(null);

  // Course editor form state (supports both adding new and editing existing)
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formWeekday, setFormWeekday] = useState<WeekdayNum>(1);
  const [formStartPeriod, setFormStartPeriod] = useState(1);
  const [formEndPeriod, setFormEndPeriod] = useState(2);
  const [formStartWeek, setFormStartWeek] = useState(1);
  const [formEndWeek, setFormEndWeek] = useState(initial.calendar.teachingWeeks);
  const [formParity, setFormParity] = useState<WeekParity>('all');
  const [formLocation, setFormLocation] = useState('');
  const [formTeacher, setFormTeacher] = useState('');

  // Holiday & makeup inline inputs
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('节假日停课');
  const [newMakeupDate, setNewMakeupDate] = useState('');
  const [newMakeupWeekday, setNewMakeupWeekday] = useState<WeekdayNum>(3);
  const [newMakeupNote, setNewMakeupNote] = useState('');

  // Preview week filter for timetable grid ('all' or 1..teachingWeeks)
  const [previewWeek, setPreviewWeek] = useState<'all' | number>('all');

  // Paste modal & ICS raw preview toggle
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [showRawIcs, setShowRawIcs] = useState(false);

  // Persist to localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: PersistedIcsState = {
        courses,
        calendar,
        enableReminder,
        reminderMinutes,
        isUsingSample,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private mode
    }
  }, [courses, calendar, enableReminder, reminderMinutes, isUsingSample]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const conflicts = useMemo(() => detectScheduleConflicts(courses), [courses]);

  const conflictingCourseIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      ids.add(c.courseAId);
      ids.add(c.courseBId);
    }
    return ids;
  }, [conflicts]);

  const icsResult = useMemo(
    () =>
      buildIcsContent(courses, calendar, {
        enableReminder,
        reminderMinutes,
      }),
    [courses, calendar, enableReminder, reminderMinutes],
  );

  const pastePreview = useMemo(
    () => parsePastedCourses(pasteText, calendar.teachingWeeks),
    [pasteText, calendar.teachingWeeks],
  );

  const formTimeRange = useMemo(
    () => getTimeRangeForPeriods(formStartPeriod, formEndPeriod),
    [formStartPeriod, formEndPeriod],
  );

  function showToast(msg: string) {
    setToast(msg);
  }

  function handleSelectPreset(presetId: string) {
    const preset = getSemesterPresetById(presetId);
    const nextCal = createEditableCalendarFromPreset(preset);
    setCalendar(nextCal);
    setFormEndWeek(nextCal.teachingWeeks);
    setPreviewWeek('all');
    showToast(`已切换至「${preset.semester}」校历预设`);
  }

  function handleResetCalendarPreset() {
    const preset = getSemesterPresetById(calendar.presetId);
    setCalendar(createEditableCalendarFromPreset(preset));
    showToast('已恢复当前学期默认校历设置');
  }

  function handleLoadSample() {
    const sample = createSamplePkuSchedule();
    setCourses(sample);
    setIsUsingSample(true);
    setEditingCourseId(null);
    trackEvent('tool_complete', 'ics', '加载北大示例课表', { count: sample.length });
    showToast('已载入 7 门燕园示例课程（含早八 08:00 与单双周交替课）');
  }

  function handleClearCourses() {
    setCourses([]);
    setIsUsingSample(false);
    setEditingCourseId(null);
    showToast('已清空当前课表，可以手动添加或批量文本导入');
  }

  function resetCourseForm() {
    setEditingCourseId(null);
    setFormName('');
    setFormWeekday(1);
    setFormStartPeriod(1);
    setFormEndPeriod(2);
    setFormStartWeek(1);
    setFormEndWeek(calendar.teachingWeeks);
    setFormParity('all');
    setFormLocation('');
    setFormTeacher('');
  }

  function startEditCourse(course: ScheduleCourse) {
    setEditingCourseId(course.id);
    setFormName(course.name);
    setFormWeekday(course.weekday);
    setFormStartPeriod(course.startPeriod);
    setFormEndPeriod(course.endPeriod);
    setFormStartWeek(course.startWeek);
    setFormEndWeek(course.endWeek);
    setFormParity(course.parity);
    setFormLocation(course.location);
    setFormTeacher(course.teacher);
  }

  function handleSaveCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim()) {
      showToast('请填写课程名称');
      return;
    }

    const normStartP = Math.min(formStartPeriod, formEndPeriod);
    const normEndP = Math.max(formStartPeriod, formEndPeriod);
    const normStartW = Math.max(1, Math.min(formStartWeek, formEndWeek));
    const normEndW = Math.min(calendar.teachingWeeks, Math.max(formStartWeek, formEndWeek));

    if (editingCourseId) {
      setCourses((prev) =>
        prev.map((c) =>
          c.id === editingCourseId
            ? {
                ...c,
                name: formName.trim(),
                weekday: formWeekday,
                startPeriod: normStartP,
                endPeriod: normEndP,
                startWeek: normStartW,
                endWeek: normEndW,
                parity: formParity,
                location: formLocation.trim(),
                teacher: formTeacher.trim(),
              }
            : c,
        ),
      );
      setIsUsingSample(false);
      showToast(`已更新课程「${formName.trim()}」`);
      resetCourseForm();
      return;
    }

    const nextCourse: ScheduleCourse = {
      id: makeId('cls'),
      name: formName.trim(),
      weekday: formWeekday,
      startPeriod: normStartP,
      endPeriod: normEndP,
      startWeek: normStartW,
      endWeek: normEndW,
      parity: formParity,
      location: formLocation.trim(),
      teacher: formTeacher.trim(),
      colorIndex: courses.length % COURSE_CARD_PALETTES.length,
    };
    setCourses((prev) => [...prev, nextCourse]);
    setIsUsingSample(false);
    showToast(`已添加课程「${nextCourse.name}」`);
    setFormName('');
    setFormLocation('');
    setFormTeacher('');
  }

  function handleDeleteCourse(id: string) {
    setCourses((prev) => prev.filter((c) => c.id !== id));
    if (editingCourseId === id) {
      resetCourseForm();
    }
    setIsUsingSample(false);
  }

  function handleAddHoliday() {
    if (!isValidIsoDate(newHolidayDate)) {
      showToast('请选择合法的停课日期');
      return;
    }
    if (calendar.holidays.some((h) => h.date === newHolidayDate)) {
      showToast('该日期已在停课列表中');
      return;
    }
    const nextHolidays = [
      ...calendar.holidays,
      { date: newHolidayDate, name: newHolidayName.trim() || '节假日停课' },
    ].sort((a, b) => a.date.localeCompare(b.date));
    setCalendar((prev) => ({ ...prev, holidays: nextHolidays }));
    setNewHolidayDate('');
    showToast(`已添加停课日 ${newHolidayDate}`);
  }

  function handleRemoveHoliday(date: string) {
    setCalendar((prev) => ({
      ...prev,
      holidays: prev.holidays.filter((h) => h.date !== date),
    }));
  }

  function handleAddMakeup() {
    if (!isValidIsoDate(newMakeupDate)) {
      showToast('请选择合法的补课日期');
      return;
    }
    const note =
      newMakeupNote.trim() || `按${WEEKDAY_LABELS[newMakeupWeekday]}课表补课`;
    const filtered = calendar.makeups.filter((m) => m.makeupDate !== newMakeupDate);
    const nextMakeups = [
      ...filtered,
      {
        makeupDate: newMakeupDate,
        followWeekday: newMakeupWeekday,
        note,
      },
    ].sort((a, b) => a.makeupDate.localeCompare(b.makeupDate));
    setCalendar((prev) => ({ ...prev, makeups: nextMakeups }));
    setNewMakeupDate('');
    setNewMakeupNote('');
    showToast(`已添加补课规则：${newMakeupDate} 按${WEEKDAY_LABELS[newMakeupWeekday]}课表`);
  }

  function handleRemoveMakeup(makeupDate: string) {
    setCalendar((prev) => ({
      ...prev,
      makeups: prev.makeups.filter((m) => m.makeupDate !== makeupDate),
    }));
  }

  function handleApplyPasteCourses(mode: 'append' | 'replace') {
    if (pastePreview.rows.length === 0) {
      showToast('还没有可导入的课程行，请检查粘贴格式');
      return;
    }
    const imported: ScheduleCourse[] = pastePreview.rows.map((r, i) => ({
      id: makeId('impcls'),
      name: r.name,
      weekday: r.weekday,
      startPeriod: r.startPeriod,
      endPeriod: r.endPeriod,
      startWeek: r.startWeek,
      endWeek: r.endWeek,
      parity: r.parity,
      location: r.location,
      teacher: r.teacher,
      colorIndex: (courses.length + i) % COURSE_CARD_PALETTES.length,
    }));

    setCourses((prev) => (mode === 'replace' ? imported : [...prev, ...imported]));
    setIsUsingSample(false);
    setPasteModalOpen(false);
    setPasteText('');
    trackEvent('tool_complete', 'ics', '批量粘贴导入课表', {
      count: imported.length,
      mode,
    });
    showToast(`成功${mode === 'replace' ? '替换并' : ''}导入 ${imported.length} 门课程`);
  }

  function handleDownloadIcs() {
    if (icsResult.occurrences.length === 0) {
      showToast('当前没有可导出的具体上课日程，请先添加课程或检查校历日期');
      return;
    }
    downloadTextFile(
      icsResult.filename,
      icsResult.icsText,
      'text/calendar;charset=utf-8',
    );
    trackEvent('tool_complete', 'ics', '下载北大课表 ICS 日历', {
      events: icsResult.occurrences.length,
      skippedHolidayDays: icsResult.skippedHolidayDates.length,
      semester: calendar.semesterCode,
    });
    showToast(`已生成并下载 ${icsResult.filename}（共 ${icsResult.occurrences.length} 节日程）`);
  }

  // Filter courses for visual timetable grid if user selected a specific week
  const visibleGridCourses = useMemo(() => {
    if (previewWeek === 'all') return courses;
    return courses.filter(
      (c) =>
        previewWeek >= Math.min(c.startWeek, c.endWeek) &&
        previewWeek <= Math.max(c.startWeek, c.endWeek) &&
        weekMatchesParity(previewWeek, c.parity),
    );
  }, [courses, previewWeek]);

  // Quick lookup for courses that start at (weekday, period)
  const gridCellsMap = useMemo(() => {
    const startMap = new Map<string, ScheduleCourse[]>();
    const coveredSet = new Set<string>();

    for (const c of visibleGridCourses) {
      const sp = Math.min(c.startPeriod, c.endPeriod);
      const ep = Math.max(c.startPeriod, c.endPeriod);
      const key = `${c.weekday}-${sp}`;
      const existing = startMap.get(key);
      if (existing) existing.push(c);
      else startMap.set(key, [c]);

      for (let p = sp; p <= ep; p += 1) {
        coveredSet.add(`${c.weekday}-${p}`);
      }
    }
    return { startMap, coveredSet };
  }, [visibleGridCourses]);

  // Identify per-slot conflicts for visual red badge
  const conflictSlotSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of conflicts) {
      for (let p = c.overlapStartPeriod; p <= c.overlapEndPeriod; p += 1) {
        set.add(`${c.weekday}-${p}`);
      }
    }
    return set;
  }, [conflicts]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="pku-surface rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="pku-badge-a inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
                <CalendarDays className="h-3.5 w-3.5" />
                A 类即用 · 燕园 08:00 12 节作息 · 0 账密
              </span>
            </div>
            <h1 className="font-serif text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              北大校历课表转 <span className="font-mono">.ics</span> 日历生成器
            </h1>
            <p className="max-w-2xl text-sm text-ink-secondary">
              内置已核验的<strong>北京大学校本部（燕园）12 节作息（08:00–21:30）</strong>与{' '}
              <strong>2026–2027 校历停课/调休规则</strong>（已修正上游{' '}
              <code className="rounded bg-paper-subtle px-1 py-0.5 font-mono text-xs">
                pku2cal
              </code>{' '}
              误用软微 08:30 作息表的问题），无需输入 IAAA 学号密码，一键导出标准日历导入手机。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-ink transition hover:border-border-strong hover:bg-paper"
            >
              <Sparkles className="h-3.5 w-3.5 text-pku" />
              加载示例北大课表
            </button>
            <button
              type="button"
              onClick={() => setPasteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-tier-a-border bg-tier-a-soft px-3.5 py-2 text-xs font-medium text-tier-a transition hover:border-tier-a"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              批量文本导入
            </button>
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pku px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-pku-hover"
            >
              <Download className="h-3.5 w-3.5" />
              下载 .ics 日历文件
            </button>
            {courses.length > 0 && (
              <button
                type="button"
                onClick={handleClearCourses}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-ink-muted transition hover:border-pku-border hover:bg-pku-soft hover:text-pku"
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
              当前为<strong>燕园示例课表</strong>（含早八 08:00 课与单双周交替课），点击下方课表块可直接修改，或直接点右上角「下载 .ics」试用。
            </span>
            <button
              type="button"
              onClick={handleClearCourses}
              className="shrink-0 font-medium underline underline-offset-2 hover:text-ink"
            >
              清空并录入我的课表
            </button>
          </div>
        )}
      </section>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-2.5 text-sm font-medium text-tier-a shadow-xs"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Event Summary & Primary Download Strip */}
      <section className="pku-surface rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-serif text-lg font-bold text-ink">
                共生成{' '}
                <span className="font-mono text-xl text-pku">
                  {icsResult.occurrences.length}
                </span>{' '}
                节具体日程，已自动跳过{' '}
                <span className="font-mono text-xl text-tier-a">
                  {icsResult.skippedHolidayDates.length > 0
                    ? icsResult.skippedHolidayDates.length
                    : icsResult.configuredHolidayCount}
                </span>{' '}
                天节假日停课
              </span>
            </div>
            <p className="text-xs text-ink-secondary">
              当前校历：{calendar.semesterCode}（首周一 {calendar.firstMonday}，共{' '}
              {calendar.teachingWeeks} 教学周）
              {icsResult.skippedHolidayClassCount > 0 && (
                <> · 已避开 {icsResult.skippedHolidayClassCount} 节假期原定课程</>
              )}
              {icsResult.makeupEventCount > 0 && (
                <> · 含 {icsResult.makeupEventCount} 节调休补课日程</>
              )}
              {' · '}
              {enableReminder ? `每节课前 ${reminderMinutes} 分钟弹窗提醒` : '不设课前提醒'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRawIcs((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-2 text-xs font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
            >
              <Code2 className="h-3.5 w-3.5" />
              {showRawIcs ? '收起 .ics 预览' : '预览 .ics 文本'}
            </button>
            <button
              type="button"
              onClick={handleDownloadIcs}
              disabled={icsResult.occurrences.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pku px-4 py-2 text-xs font-semibold text-white transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              导出 {icsResult.filename}
            </button>
          </div>
        </div>

        {/* Conflict Alerts */}
        {conflicts.length > 0 && (
          <div className="mt-3.5 rounded-xl border border-pku-border bg-pku-soft p-3.5 text-xs text-pku">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>检测到 {conflicts.length} 处课表时间冲突（已用北大红在下表标出）：</span>
            </div>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-pku-dark">
              {conflicts.map((cf, i) => (
                <li key={`${cf.courseAId}-${cf.courseBId}-${i}`}>
                  <strong>{cf.courseAName}</strong> 与 <strong>{cf.courseBName}</strong> 在{' '}
                  {WEEKDAY_LABELS[cf.weekday]} 第 {cf.overlapStartPeriod}–{cf.overlapEndPeriod}{' '}
                  节重叠（第 {cf.overlapWeeks.slice(0, 6).join('、')}
                  {cf.overlapWeeks.length > 6 ? '…' : ''} 周，共 {cf.overlapWeeks.length} 周）
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Warnings */}
        {icsResult.warnings.length > 0 && (
          <div className="mt-3 rounded-xl border border-tier-c-border bg-tier-c-soft px-3.5 py-2.5 text-xs text-tier-c">
            {icsResult.warnings.map((w, idx) => (
              <p key={idx}>提示：{w}</p>
            ))}
          </div>
        )}

        {/* Optional Raw RFC 5545 Preview */}
        {showRawIcs && (
          <div className="mt-3.5">
            <pre className="max-h-60 overflow-auto rounded-xl border border-border bg-paper p-3 font-mono text-[11px] leading-relaxed text-ink-secondary">
              {icsResult.icsText.slice(0, 4500)}
              {icsResult.icsText.length > 4500
                ? `\n...（已折叠其余 ${icsResult.icsText.length - 4500} 字符，点击下载获取完整文件）`
                : ''}
            </pre>
          </div>
        )}
      </section>

      {/* Semester Calendar Config Card */}
      <section className="pku-surface rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-serif text-base font-bold text-ink">
            <Clock className="h-4 w-4 text-pku" />
            第一步：确认学期校历、节假日停课与调休补课
          </h2>
          <button
            type="button"
            onClick={handleResetCalendarPreset}
            className="text-xs font-medium text-ink-muted hover:text-pku"
          >
            恢复本学期预设
          </button>
        </div>

        {/* Preset Selector Cards */}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {PKU_SEMESTER_PRESETS.map((preset) => {
            const active = calendar.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-pku bg-pku-soft/45 shadow-2xs'
                    : 'border-border bg-paper/60 hover:border-border-strong hover:bg-card'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">{preset.semester}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      preset.isVerifiedOfficial ? 'pku-badge-a' : 'pku-badge-c'
                    }`}
                  >
                    {preset.isVerifiedOfficial ? '已核验校历' : '可自调校历'}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-ink-secondary">{preset.label}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  首周一：{preset.firstMonday} · {preset.teachingWeeks} 教学周 · 预设停课{' '}
                  {preset.holidays.length} 天
                </p>
              </button>
            );
          })}
        </div>

        <p className="mt-2.5 text-xs text-ink-muted">{calendar.sourceNote}</p>

        {/* First Monday + Teaching Weeks + Reminder */}
        <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              第 1 教学周周一（firstMonday）
            </label>
            <input
              type="date"
              value={calendar.firstMonday}
              onChange={(e) =>
                setCalendar((prev) => ({ ...prev, firstMonday: e.target.value }))
              }
              className="w-full rounded-xl border border-border bg-paper px-3 py-2 font-mono text-xs text-ink outline-none focus:border-pku focus:bg-card"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              总教学周数
            </label>
            <input
              type="number"
              min={1}
              max={24}
              value={calendar.teachingWeeks}
              onChange={(e) => {
                const v = Math.max(1, Math.min(24, Number(e.target.value) || 16));
                setCalendar((prev) => ({ ...prev, teachingWeeks: v }));
              }}
              className="w-full rounded-xl border border-border bg-paper px-3 py-2 font-mono text-xs tabular-nums text-ink outline-none focus:border-pku focus:bg-card"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-ink-secondary">
              <Bell className="h-3.5 w-3.5 text-tier-a" />
              课前日历提醒（VALARM）
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-border bg-paper px-3 py-1.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={enableReminder}
                  onChange={(e) => setEnableReminder(e.target.checked)}
                  className="h-3.5 w-3.5 accent-pku"
                />
                <span>开启</span>
              </label>
              <select
                disabled={!enableReminder}
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(Number(e.target.value))}
                className="ml-auto rounded-lg border border-border bg-card px-2 py-1 text-xs text-ink outline-none disabled:opacity-50"
              >
                <option value={10}>提前 10 分钟</option>
                <option value={15}>提前 15 分钟</option>
                <option value={30}>提前 30 分钟</option>
              </select>
            </div>
          </div>
        </div>

        {/* Holidays & Makeups Editor */}
        <div className="mt-4 grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
          {/* Suspended Holidays */}
          <div className="rounded-xl border border-border bg-paper/60 p-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink">
                节假日停课日期（共 {calendar.holidays.length} 天，导出时自动跳过）
              </h3>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {calendar.holidays.length === 0 ? (
                <span className="text-xs text-ink-muted">
                  暂无停课日期，可在下方添加清明 / 五一 / 端午停课日。
                </span>
              ) : (
                calendar.holidays.map((h) => (
                  <span
                    key={h.date}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-ink-secondary"
                  >
                    <span className="font-mono font-medium text-ink">{h.date}</span>
                    <span>{h.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveHoliday(h.date)}
                      aria-label={`移除停课日期 ${h.date}`}
                      className="ml-0.5 rounded-full p-0.5 text-ink-muted hover:bg-pku-soft hover:text-pku"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
                aria-label="新增停课日期"
                className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-pku"
              />
              <input
                type="text"
                value={newHolidayName}
                onChange={(e) => setNewHolidayName(e.target.value)}
                placeholder="停课说明（如清明停课）"
                className="min-w-[110px] flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-ink outline-none focus:border-pku"
              />
              <button
                type="button"
                onClick={handleAddHoliday}
                className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-card px-2.5 py-1.5 text-xs font-medium text-ink hover:border-pku hover:text-pku"
              >
                <Plus className="h-3.5 w-3.5" />
                加停课
              </button>
            </div>
          </div>

          {/* Makeup Rules */}
          <div className="rounded-xl border border-border bg-paper/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3 className="text-xs font-semibold text-ink">
                调休补课规则（共 {calendar.makeups.length} 条）
              </h3>
              <button
                type="button"
                onClick={() => {
                  const sampleDate =
                    calendar.presetId === '2026-2027-2' ? '2027-05-08' : '2026-10-10';
                  setNewMakeupDate(sampleDate);
                  setNewMakeupWeekday(3);
                  setNewMakeupNote(
                    calendar.presetId === '2026-2027-2'
                      ? '五一调休按周三补课'
                      : '国庆调休按周三补课',
                  );
                }}
                className="text-[11px] font-medium text-tier-a underline underline-offset-2 hover:text-ink"
              >
                填入补课示例
              </button>
            </div>
            <div className="mt-2 space-y-1.5">
              {calendar.makeups.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  若教务通知某周末调休补课（如 2027-05-08 按周三课表上课），可在此添加。
                </p>
              ) : (
                calendar.makeups.map((m) => (
                  <div
                    key={m.makeupDate}
                    className="flex items-center justify-between gap-2 rounded-lg border border-tier-a-border bg-card px-2.5 py-1.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-ink">
                        {m.makeupDate}
                      </span>{' '}
                      <span className="text-tier-a">
                        → 按{WEEKDAY_LABELS[m.followWeekday]}课表
                      </span>
                      {m.note && (
                        <span className="ml-1.5 text-ink-muted">（{m.note}）</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveMakeup(m.makeupDate)}
                      aria-label={`移除补课日期 ${m.makeupDate}`}
                      className="rounded p-0.5 text-ink-muted hover:bg-pku-soft hover:text-pku"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={newMakeupDate}
                onChange={(e) => setNewMakeupDate(e.target.value)}
                aria-label="补课日期"
                className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-pku"
              />
              <select
                value={newMakeupWeekday}
                onChange={(e) => setNewMakeupWeekday(Number(e.target.value) as WeekdayNum)}
                aria-label="按星期几补课"
                className="rounded-lg border border-border bg-card px-2 py-1.5 text-xs text-ink outline-none focus:border-pku"
              >
                {WEEKDAY_NUMS.map((d) => (
                  <option key={d} value={d}>
                    按{WEEKDAY_LABELS[d]}课表
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newMakeupNote}
                onChange={(e) => setNewMakeupNote(e.target.value)}
                placeholder="备注（可选）"
                className="min-w-[90px] flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-ink outline-none focus:border-pku"
              />
              <button
                type="button"
                onClick={handleAddMakeup}
                className="inline-flex items-center gap-1 rounded-lg border border-tier-a-border bg-tier-a-soft px-2.5 py-1.5 text-xs font-medium text-tier-a hover:border-tier-a"
              >
                <Plus className="h-3.5 w-3.5" />
                加补课
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Step 2: Course Editor & Course List */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Course Form */}
        <form
          onSubmit={handleSaveCourse}
          className="pku-surface rounded-2xl p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-ink">
              {editingCourseId ? (
                <>
                  <Pencil className="h-4 w-4 text-pku" />
                  编辑课程信息
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 text-pku" />
                  第二步：添加 / 编辑课程
                </>
              )}
            </h2>
            {editingCourseId && (
              <button
                type="button"
                onClick={resetCourseForm}
                className="text-xs font-medium text-ink-muted hover:text-pku"
              >
                取消编辑
              </button>
            )}
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                课程名称
              </label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="如：宏观经济学"
                className="w-full rounded-xl border border-border bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-pku focus:bg-card"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  星期
                </label>
                <select
                  value={formWeekday}
                  onChange={(e) => setFormWeekday(Number(e.target.value) as WeekdayNum)}
                  className="w-full rounded-xl border border-border bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-pku focus:bg-card"
                >
                  {WEEKDAY_NUMS.map((d) => (
                    <option key={d} value={d}>
                      {WEEKDAY_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  开始节次
                </label>
                <select
                  value={formStartPeriod}
                  onChange={(e) => {
                    const p = Number(e.target.value);
                    setFormStartPeriod(p);
                    if (p > formEndPeriod) setFormEndPeriod(p);
                  }}
                  className="w-full rounded-xl border border-border bg-paper px-2 py-2 text-xs text-ink outline-none focus:border-pku focus:bg-card"
                >
                  {PKU_MAIN_TIMETABLE.periods.map((p) => (
                    <option key={p.period} value={p.period}>
                      第{p.period}节 ({p.start})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  结束节次
                </label>
                <select
                  value={formEndPeriod}
                  onChange={(e) => {
                    const p = Number(e.target.value);
                    setFormEndPeriod(p);
                    if (p < formStartPeriod) setFormStartPeriod(p);
                  }}
                  className="w-full rounded-xl border border-border bg-paper px-2 py-2 text-xs text-ink outline-none focus:border-pku focus:bg-card"
                >
                  {PKU_MAIN_TIMETABLE.periods.map((p) => (
                    <option key={p.period} value={p.period}>
                      第{p.period}节 ({p.end})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {formTimeRange && (
              <div className="rounded-xl border border-tier-a-border bg-tier-a-soft/60 px-3 py-1.5 text-xs text-tier-a">
                对应燕园校本部时间：
                <strong className="font-mono">
                  {formTimeRange.start} – {formTimeRange.end}
                </strong>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  起始周
                </label>
                <input
                  type="number"
                  min={1}
                  max={calendar.teachingWeeks}
                  value={formStartWeek}
                  onChange={(e) => setFormStartWeek(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-border bg-paper px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-pku focus:bg-card"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  结束周
                </label>
                <input
                  type="number"
                  min={1}
                  max={calendar.teachingWeeks}
                  value={formEndWeek}
                  onChange={(e) =>
                    setFormEndWeek(Number(e.target.value) || calendar.teachingWeeks)
                  }
                  className="w-full rounded-xl border border-border bg-paper px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-pku focus:bg-card"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  单双周
                </label>
                <select
                  value={formParity}
                  onChange={(e) => setFormParity(e.target.value as WeekParity)}
                  className="w-full rounded-xl border border-border bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-pku focus:bg-card"
                >
                  <option value="all">全周</option>
                  <option value="odd">仅单周</option>
                  <option value="even">仅双周</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  教室地点（可选）
                </label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="如：二教 101"
                  className="w-full rounded-xl border border-border bg-paper px-3 py-2 text-xs text-ink outline-none focus:border-pku focus:bg-card"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  授课教师（可选）
                </label>
                <input
                  type="text"
                  value={formTeacher}
                  onChange={(e) => setFormTeacher(e.target.value)}
                  placeholder="如：厉老师"
                  className="w-full rounded-xl border border-border bg-paper px-3 py-2 text-xs text-ink outline-none focus:border-pku focus:bg-card"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-pku py-2.5 text-xs font-semibold text-white transition hover:bg-pku-hover"
            >
              {editingCourseId ? '保存课程修改' : '添加到课表'}
            </button>
          </div>
        </form>

        {/* Course List Panel */}
        <section className="pku-surface flex flex-col rounded-2xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-base font-bold text-ink">
              已录入课程清单（{courses.length} 门）
            </h2>
            <button
              type="button"
              onClick={() => setPasteModalOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-tier-a hover:underline"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              批量文本粘贴添加
            </button>
          </div>

          {courses.length === 0 ? (
            <div className="my-auto flex flex-col items-center justify-center py-10 text-center">
              <CalendarDays className="h-9 w-9 text-ink-muted/50" />
              <p className="mt-2 text-sm font-medium text-ink">课表还是空的</p>
              <p className="mt-1 text-xs text-ink-muted">
                可在左侧手动添加，或点击「加载示例北大课表」/「批量文本导入」。
              </p>
            </div>
          ) : (
            <div className="mt-3 max-h-[360px] divide-y divide-border overflow-y-auto pr-1">
              {courses.map((course) => {
                const tr = getTimeRangeForPeriods(course.startPeriod, course.endPeriod);
                const hasConflict = conflictingCourseIds.has(course.id);
                const isEditing = editingCourseId === course.id;
                return (
                  <div
                    key={course.id}
                    className={`flex items-center justify-between gap-3 py-2.5 ${
                      isEditing ? 'rounded-xl bg-pku-soft/45 px-2.5' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-ink">
                          {course.name}
                        </span>
                        {course.parity !== 'all' && (
                          <span className="rounded-full bg-paper-subtle px-2 py-0.5 text-[10px] font-medium text-ink-secondary">
                            {PARITY_LABELS[course.parity]}
                          </span>
                        )}
                        {hasConflict && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-pku-soft px-2 py-0.5 text-[10px] font-semibold text-pku">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            时间冲突
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {WEEKDAY_LABELS[course.weekday]} 第 {course.startPeriod}–
                        {course.endPeriod} 节（
                        <span className="font-mono">
                          {tr ? `${tr.start}–${tr.end}` : '--'}
                        </span>
                        ）· {course.startWeek}–{course.endWeek}周
                        {course.location ? ` · ${course.location}` : ''}
                        {course.teacher ? ` · ${course.teacher}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditCourse(course)}
                        className="rounded-lg border border-border bg-card px-2 py-1 text-xs text-ink-secondary hover:border-border-strong hover:text-ink"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCourse(course.id)}
                        aria-label={`删除 ${course.name}`}
                        className="rounded-lg p-1.5 text-ink-muted hover:bg-pku-soft hover:text-pku"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Interactive Weekly Timetable Visual Grid (Mon-Sun x 12 Periods) */}
      <section className="pku-surface rounded-2xl p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-base font-bold text-ink">
              燕园校本部 12 节可视化周课表（08:00–21:30）
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              点击任意课程卡片可快速修改；若出现时间冲突将自动以北大红高亮提醒。
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="text-ink-secondary">查看周次：</label>
            <select
              value={previewWeek}
              onChange={(e) =>
                setPreviewWeek(
                  e.target.value === 'all' ? 'all' : Number(e.target.value),
                )
              }
              className="rounded-lg border border-border bg-paper px-2.5 py-1.5 text-xs font-medium text-ink outline-none focus:border-pku"
            >
              <option value="all">全部周次汇总</option>
              {Array.from({ length: calendar.teachingWeeks }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>
                  第 {w} 周（{w % 2 === 1 ? '单周' : '双周'}）
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-paper-subtle/75 text-ink-secondary">
                <th className="w-24 border-r border-border px-2 py-2.5 text-center font-semibold">
                  节次 / 时间
                </th>
                {WEEKDAY_NUMS.map((wd) => (
                  <th
                    key={wd}
                    className="w-[12.5%] border-r border-border px-2 py-2.5 text-center font-semibold last:border-r-0"
                  >
                    {WEEKDAY_LABELS[wd]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PKU_MAIN_TIMETABLE.periods.map((period) => {
                const isSegmentBreak = period.period === 5 || period.period === 10;
                return (
                  <tr
                    key={period.period}
                    className={`border-b border-border/80 ${
                      isSegmentBreak ? 'border-t-2 border-t-border-strong' : ''
                    }`}
                  >
                    <td className="border-r border-border bg-paper/75 px-2 py-2 text-center align-middle">
                      <div className="font-semibold text-ink">第 {period.period} 节</div>
                      <div className="font-mono text-[10px] text-ink-muted">
                        {period.start}–{period.end}
                      </div>
                    </td>

                    {WEEKDAY_NUMS.map((wd) => {
                      const slotKey = `${wd}-${period.period}`;
                      const startingHere = gridCellsMap.startMap.get(slotKey) ?? [];
                      const isCoveredByEarlier =
                        startingHere.length === 0 &&
                        visibleGridCourses.some(
                          (c) =>
                            c.weekday === wd &&
                            Math.min(c.startPeriod, c.endPeriod) < period.period &&
                            Math.max(c.startPeriod, c.endPeriod) >= period.period,
                        );
                      const slotHasConflict = conflictSlotSet.has(slotKey);

                      return (
                        <td
                          key={slotKey}
                          className={`relative border-r border-border/70 p-1 align-top last:border-r-0 ${
                            slotHasConflict
                              ? 'bg-pku-soft/45'
                              : isCoveredByEarlier
                                ? 'bg-paper/40'
                                : 'bg-card'
                          }`}
                        >
                          {startingHere.length > 0 ? (
                            <div className="space-y-1">
                              {startingHere.map((course) => {
                                const isConf = conflictingCourseIds.has(course.id);
                                const palette =
                                  COURSE_CARD_PALETTES[
                                    (course.colorIndex ?? 0) % COURSE_CARD_PALETTES.length
                                  ];
                                const spanPeriods =
                                  Math.max(course.startPeriod, course.endPeriod) -
                                  Math.min(course.startPeriod, course.endPeriod) +
                                  1;
                                return (
                                  <button
                                    key={course.id}
                                    type="button"
                                    onClick={() => startEditCourse(course)}
                                    className={`block w-full rounded-lg border p-1.5 text-left transition hover:shadow-xs ${
                                      isConf
                                        ? 'border-pku bg-pku-soft text-pku-dark'
                                        : palette
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-1">
                                      <span className="line-clamp-2 font-semibold leading-tight">
                                        {course.name}
                                      </span>
                                      {isConf && (
                                        <span className="shrink-0 rounded bg-pku px-1 py-0.5 text-[9px] font-bold text-white">
                                          冲突
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] opacity-85">
                                      <span className="font-mono">
                                        {course.startPeriod}–{course.endPeriod}节
                                      </span>
                                      {spanPeriods > 1 && <span>({spanPeriods}节连)</span>}
                                      {course.parity !== 'all' && (
                                        <span className="rounded bg-white/75 px-1 font-semibold">
                                          {PARITY_LABELS[course.parity]}
                                        </span>
                                      )}
                                    </div>
                                    {course.location && (
                                      <div className="mt-0.5 truncate text-[10px] opacity-80">
                                        {course.location}
                                      </div>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          ) : isCoveredByEarlier ? (
                            <div className="flex h-full min-h-[34px] items-center justify-center text-[10px] text-ink-muted/70">
                              {slotHasConflict ? (
                                <span className="rounded bg-pku-soft px-1.5 py-0.5 font-medium text-pku">
                                  冲突延续
                                </span>
                              ) : (
                                '↑ 连堂'
                              )}
                            </div>
                          ) : (
                            <div className="min-h-[34px]" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3-Step Import Guide for Apple / Google / Outlook */}
      <section className="pku-surface rounded-2xl p-5">
        <h2 className="flex items-center gap-2 font-serif text-base font-bold text-ink">
          <Smartphone className="h-4 w-4 text-tier-a" />
          导出后 30 秒导入手机 / 电脑日历（3 步指南）
        </h2>
        <div className="mt-3.5 grid gap-3.5 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-paper/70 p-3.5">
            <div className="text-xs font-bold text-pku">1. Apple 日历（iPhone / iPad / Mac）</div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
              iPhone 建议用 <strong>Safari</strong> 下载后直接点开「添加到日历」；Mac 双击{' '}
              <code className="font-mono">.ics</code> 文件即可。推荐新建独立日历（如「北大课表」），学期结束后可一键整组隐藏或删除。
            </p>
          </div>
          <div className="rounded-xl border border-border bg-paper/70 p-3.5">
            <div className="text-xs font-bold text-tier-a">2. Google 日历</div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
              在电脑浏览器打开 Google Calendar → 右上角齿轮「设置」→ 左侧栏「导入和导出」→ 选择刚下载的{' '}
              <code className="font-mono">.ics</code> 文件即可自动同步到手机端。
            </p>
          </div>
          <div className="rounded-xl border border-border bg-paper/70 p-3.5">
            <div className="text-xs font-bold text-ink">3. Outlook / 安卓系统日历</div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
              Outlook 网页版进入「日历 → 添加日历 → 从文件上传」；华为 / 小米 / 三星手机在文件管理中点开{' '}
              <code className="font-mono">.ics</code>，选择系统「日历」应用打开即可批量导入。
            </p>
          </div>
        </div>
      </section>

      {/* Open-Source Credit Footer */}
      <footer className="pku-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-xs text-ink-secondary">
        <span>
          燕园校历配置与作息数据参考自开源项目{' '}
          <a
            href="https://github.com/Untergang1/pku2cal"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-pku underline decoration-pku-border underline-offset-2 hover:text-pku-hover"
          >
            Untergang1/pku2cal
            <ExternalLink className="h-3 w-3" />
          </a>
          ，已修正上游误指软微 08:30 作息表的问题并改写为免登录纯浏览器 RFC 5545 生成器。
        </span>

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
              onClick={() => onNavigateTool('gpa')}
              className="inline-flex items-center gap-1 font-medium text-tier-a hover:underline"
            >
              去估算本学期绩点与目标分数
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </footer>

      {/* Batch Text Paste Modal */}
      {pasteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="批量粘贴导入课表"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPasteModalOpen(false);
          }}
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border bg-paper px-5 py-4">
              <div>
                <h3 className="font-serif text-lg font-bold text-ink">
                  批量文本快速粘贴导入课表
                </h3>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  每行一门课，支持竖线 <code className="font-mono">|</code>、制表符（Excel 复制）或逗号分隔，自动识别星期、节次、周次与单双周。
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
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted">
                  推荐格式：<code className="font-mono text-ink">微观经济学 | 周二 | 3-4节 | 1-16周 | 二教101</code>
                </span>
                <button
                  type="button"
                  onClick={() => setPasteText(SAMPLE_PASTE_COURSES)}
                  className="font-medium text-pku underline underline-offset-2 hover:text-pku-hover"
                >
                  填入示例课表文本
                </button>
              </div>

              <textarea
                rows={6}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`微观经济学 | 周二 | 3-4节 | 1-16周 | 二教101\n社会调查方法 | 周五 | 7-8节 | 1-16周(单) | 文史楼201 | 周老师`}
                className="w-full rounded-xl border border-border bg-paper p-3 font-mono text-xs leading-relaxed text-ink outline-none focus:border-pku focus:bg-card"
              />

              <div className="rounded-xl border border-border bg-paper/60 p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    实时识别预览（已识别{' '}
                    <strong className="text-tier-a">{pastePreview.rows.length}</strong>{' '}
                    门课）
                  </span>
                  {pastePreview.skipped.length > 0 && (
                    <span className="text-ink-muted">
                      跳过 {pastePreview.skipped.length} 行
                    </span>
                  )}
                </div>

                {pastePreview.rows.length === 0 ? (
                  <p className="py-4 text-center text-xs text-ink-muted">
                    在上方粘贴课表文本后，这里会立刻显示识别出的上课时间与教室。
                  </p>
                ) : (
                  <div className="max-h-48 overflow-auto rounded-lg border border-border bg-card">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-paper-subtle text-ink-muted">
                        <tr>
                          <th className="px-3 py-2 font-medium">课程名</th>
                          <th className="px-3 py-2 font-medium">时间</th>
                          <th className="px-3 py-2 font-medium">周次</th>
                          <th className="px-3 py-2 font-medium">地点 / 教师</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {pastePreview.rows.map((r) => {
                          const tr = getTimeRangeForPeriods(r.startPeriod, r.endPeriod);
                          return (
                            <tr key={`${r.lineNumber}-${r.name}`}>
                              <td className="px-3 py-1.5 font-medium text-ink">{r.name}</td>
                              <td className="px-3 py-1.5 text-ink-secondary">
                                {WEEKDAY_LABELS[r.weekday]} {r.startPeriod}–{r.endPeriod}节
                                {tr ? ` (${tr.start}–${tr.end})` : ''}
                              </td>
                              <td className="px-3 py-1.5 text-ink-secondary">
                                {r.startWeek}–{r.endWeek}周 · {PARITY_LABELS[r.parity]}
                              </td>
                              <td className="px-3 py-1.5 text-ink-muted">
                                {[r.location, r.teacher].filter(Boolean).join(' / ') || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {pastePreview.skipped.length > 0 && (
                  <details className="mt-2 text-[11px] text-ink-muted">
                    <summary className="cursor-pointer hover:text-ink">
                      查看未识别的 {pastePreview.skipped.length} 行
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
                onClick={() => handleApplyPasteCourses('replace')}
                className="rounded-xl border border-pku-border bg-pku-soft px-4 py-2 text-xs font-medium text-pku transition hover:bg-pku hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                替换当前课表 ({pastePreview.rows.length})
              </button>
              <button
                type="button"
                disabled={pastePreview.rows.length === 0}
                onClick={() => handleApplyPasteCourses('append')}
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
