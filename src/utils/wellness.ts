export type MoodType = 'normal' | 'low' | 'crisis';

export type BehaviorKey =
  | 'fear'
  | 'avoid'
  | 'secret'
  | 'spending'
  | 'otherAnomaly';

export type SleepIssueKey = 'earlyWake' | 'insomnia' | 'interrupted';

export type MedicationStatus = 'unset' | 'onTime' | 'missed' | 'sideEffect';

export interface BehaviorItem {
  checked: boolean;
  note: string;
  amount?: string; // Used for 'spending'
}

export interface DailyEntry {
  date: string; // YYYY-MM-DD
  mood: MoodType;
  moodHeadacheImpact: boolean; // Toggle: 頭痛強度影響情緒
  moodTrigger: string; // Shown when mood === 'crisis'
  behaviors: Record<BehaviorKey, BehaviorItem>;
  sleep: {
    normal: boolean;
    issues: Record<SleepIssueKey, boolean>;
    hours: number | null;
  };
  medication: MedicationStatus;
  exercised: boolean;
  notes: string;
  updatedAt: string;
}

export type RecordsMap = Record<string, DailyEntry>;

export interface AppSettings {
  gasWebAppUrl: string;
  gasToken: string;
  autoUploadWeekly: boolean;
  lastUploadAt: string | null;
  lastUploadFilename: string | null;
  lastUploadDateKey: string | null; // YYYY-MM-DD when last uploaded
  lastSuccessPeriodKey: string | null; // Sunday YYYY-MM-DD (Asia/Taipei)
  pendingPeriodKey: string | null; // Failed or missed Sunday YYYY-MM-DD awaiting retry
  lastFailAt: number | null; // Epoch ms of last failed auto-upload
  lastSyncedAt: string | null; // ISO timestamp of last successful cross-device sync
}

export type LightLevel = 'calm' | 'green' | 'orange' | 'red';

export interface LightInfo {
  level: LightLevel;
  label: string;
  shortLabel: string;
  message: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  accentHex: string;
  softHex: string;
}

export interface WeeklyStats {
  totalDays: number;
  recordedDays: number;
  lightCounts: Record<LightLevel, number>;
  avgSleepHours: number | null;
  maxChecks: number;
  totalChecks: number;
}

export const MOOD_OPTIONS: Array<{
  value: MoodType;
  label: string;
  subtitle: string;
  points: number;
}> = [
  { value: 'normal', label: '正常', subtitle: '心情平穩', points: 0 },
  { value: 'low', label: '低（有哭泣）', subtitle: '覺得難過低落', points: 1 },
  { value: 'crisis', label: '危（想自傷）', subtitle: '需要被好好接住', points: 2 },
];

export const BEHAVIOR_OPTIONS: Array<{
  key: BehaviorKey;
  label: string;
  placeholder: string;
  hasAmount?: boolean;
  quickTags?: string[];
}> = [
  {
    key: 'fear',
    label: '害怕的東西',
    placeholder: '選填：寫下今天讓你感到害怕的事物或畫面',
    quickTags: ['鏡子', '人群', '面試', '帳單'],
  },
  {
    key: 'avoid',
    label: '不敢做的事',
    placeholder: '選填：寫下今天想逃避或不敢面對的事',
    quickTags: ['怕遭窺視影響私密行為'],
  },
  {
    key: 'secret',
    label: '不能說的事',
    placeholder: '選填：放在心裡、不太想說出口的事',
  },
  {
    key: 'spending',
    label: '亂花錢',
    placeholder: '選填：買了什麼東西或當時的想法',
    hasAmount: true,
  },
  {
    key: 'otherAnomaly',
    label: '其他異常／思覺相關症狀',
    placeholder: '選填：幻聽、多疑等備註',
    quickTags: ['逃跑', '大量唸經', '發呆'],
  },
];

export const SLEEP_ISSUE_OPTIONS: Array<{
  key: SleepIssueKey;
  label: string;
}> = [
  { key: 'earlyWake', label: '早起' },
  { key: 'insomnia', label: '失眠' },
  { key: 'interrupted', label: '睡眠中斷' },
];

export const MEDICATION_OPTIONS: Array<{
  value: MedicationStatus;
  label: string;
}> = [
  { value: 'onTime', label: '已按時' },
  { value: 'missed', label: '漏服' },
  { value: 'sideEffect', label: '自覺有副作用' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  gasWebAppUrl: '',
  gasToken: '',
  autoUploadWeekly: false,
  lastUploadAt: null,
  lastUploadFilename: null,
  lastUploadDateKey: null,
  lastSuccessPeriodKey: null,
  pendingPeriodKey: null,
  lastFailAt: null,
  lastSyncedAt: null,
};

export const AUTO_UPLOAD_COOLDOWN_MS = 30 * 60 * 1000;
export const LEGACY_UPDATED_AT = '1970-01-01T00:00:00.000Z';

export function normalizeDateKey(raw: string): string {
  const cleaned = raw.trim().replaceAll('/', '-');
  const match = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return '';
  const year = match[1];
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  const normalized = normalizeDateKey(dateStr) || getLocalDateString();
  const [y, m, d] = normalized.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function shiftDateString(dateStr: string, days: number): string {
  const date = parseLocalDate(dateStr);
  date.setDate(date.getDate() + days);
  return getLocalDateString(date);
}

export function getDateRangeEndingAt(endDateStr: string, count: number): string[] {
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    result.push(shiftDateString(endDateStr, -i));
  }
  return result;
}

export function formatShortDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}/${Number(d)}`;
}

export function formatChineseDate(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const w = weekdays[date.getDay()];
  return `${y} 年 ${m} 月 ${d} 日（週${w}）`;
}

export function getWeekdayLabel(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  return `週${weekdays[date.getDay()]}`;
}

export function createEmptyEntry(date: string): DailyEntry {
  const normalizedDate = normalizeDateKey(date) || date.trim();
  return {
    date: normalizedDate,
    mood: 'normal',
    moodHeadacheImpact: false,
    moodTrigger: '',
    behaviors: {
      fear: { checked: false, note: '' },
      avoid: { checked: false, note: '' },
      secret: { checked: false, note: '' },
      spending: { checked: false, note: '', amount: '' },
      otherAnomaly: { checked: false, note: '' },
    },
    sleep: {
      normal: true,
      issues: {
        earlyWake: false,
        insomnia: false,
        interrupted: false,
      },
      hours: 7,
    },
    medication: 'unset',
    exercised: false,
    notes: '',
    updatedAt: '',
  };
}

export function isEntryBlank(entry: DailyEntry | undefined): boolean {
  if (!entry) return true;
  if (entry.mood !== 'normal') return false;
  if (entry.moodHeadacheImpact) return false;
  if (entry.moodTrigger.trim()) return false;
  if (entry.exercised) return false;
  if (entry.medication !== 'unset') return false;
  if (entry.notes.trim()) return false;
  if (!entry.sleep.normal) return false;
  if (
    entry.sleep.issues.earlyWake ||
    entry.sleep.issues.insomnia ||
    entry.sleep.issues.interrupted
  ) {
    return false;
  }
  for (const opt of BEHAVIOR_OPTIONS) {
    const item = entry.behaviors[opt.key];
    if (item?.checked || item?.note?.trim() || item?.amount?.trim()) {
      return false;
    }
  }
  return true;
}

export function appendQuickTag(currentNote: string, tag: string): string {
  const cleanTag = tag.trim();
  if (!cleanTag) return currentNote;
  const trimmed = currentNote.trim();
  if (!trimmed) return cleanTag;

  const tokens = trimmed
    .split(/[、,，;；\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.includes(cleanTag)) {
    return currentNote;
  }

  // Also avoid duplicate substring when user already typed the exact phrase inline
  if (trimmed.includes(cleanTag)) {
    return currentNote;
  }

  const endsWithSeparator = /[、,，;；\s]$/.test(currentNote);
  return endsWithSeparator ? `${currentNote}${cleanTag}` : `${trimmed}、${cleanTag}`;
}

export function hasQuickTag(currentNote: string, tag: string): boolean {
  const cleanTag = tag.trim();
  if (!cleanTag || !currentNote.trim()) return false;
  return currentNote.includes(cleanTag);
}

export function setSleepNormal(sleep: DailyEntry['sleep']): DailyEntry['sleep'] {
  return {
    ...sleep,
    normal: true,
    issues: {
      earlyWake: false,
      insomnia: false,
      interrupted: false,
    },
  };
}

export function toggleSleepIssue(
  sleep: DailyEntry['sleep'],
  issue: SleepIssueKey
): DailyEntry['sleep'] {
  const nextIssues = {
    ...sleep.issues,
    [issue]: !sleep.issues[issue],
  };
  const hasAnyIssue =
    nextIssues.earlyWake || nextIssues.insomnia || nextIssues.interrupted;
  return {
    ...sleep,
    normal: !hasAnyIssue,
    issues: nextIssues,
  };
}

export function calculateRawCheckCount(entry: DailyEntry | undefined): number {
  if (!entry) return 0;
  let total = 0;

  if (entry.mood === 'low') total += 1;
  else if (entry.mood === 'crisis') total += 2;

  for (const opt of BEHAVIOR_OPTIONS) {
    if (entry.behaviors[opt.key]?.checked) {
      total += 1;
    }
  }

  if (!entry.sleep.normal) {
    for (const opt of SLEEP_ISSUE_OPTIONS) {
      if (entry.sleep.issues[opt.key]) {
        total += 1;
      }
    }
  }

  return total;
}

export function calculateCheckCount(entry: DailyEntry | undefined): number {
  if (!entry) return 0;
  const raw = calculateRawCheckCount(entry);
  return entry.exercised ? Math.max(0, raw - 1) : raw;
}

export function getLightInfo(count: number): LightInfo {
  if (count <= 0) {
    return {
      level: 'calm',
      label: '白/淺藍燈',
      shortLabel: '淺藍燈',
      message: '狀態平穩，很棒喔！',
      bgClass: 'bg-[#EBF7FD]',
      borderClass: 'border-[#9AD3F0]',
      textClass: 'text-[#235F80]',
      accentHex: '#4BA6D4',
      softHex: '#DCEFFA',
    };
  }
  if (count <= 2) {
    return {
      level: 'green',
      label: '綠燈',
      shortLabel: '綠燈',
      message: '輕微波動，記得多喝水休息',
      bgClass: 'bg-[#E8F8F0]',
      borderClass: 'border-[#96DAB8]',
      textClass: 'text-[#236B4A]',
      accentHex: '#44B582',
      softHex: '#D1F1E1',
    };
  }
  if (count === 3) {
    return {
      level: 'orange',
      label: '橘燈',
      shortLabel: '橘燈',
      message: '留意警訊，放慢腳步並多觀察',
      bgClass: 'bg-[#FFF0E2]',
      borderClass: 'border-[#F7BA86]',
      textClass: 'text-[#964912]',
      accentHex: '#E8853D',
      softHex: '#FFE2C7',
    };
  }
  return {
    level: 'red',
    label: '紅燈',
    shortLabel: '紅燈',
    message: '高度警戒，建議聯繫信任的家人或提早回診評估',
    bgClass: 'bg-[#FFEBF0]',
    borderClass: 'border-[#F2A3B8]',
    textClass: 'text-[#942B49]',
    accentHex: '#DE587C',
    softHex: '#FFD5E0',
  };
}

export function getMoodLabel(mood: MoodType): string {
  return MOOD_OPTIONS.find((m) => m.value === mood)?.label ?? '正常';
}

export function getMedicationLabel(status: MedicationStatus): string {
  if (status === 'unset') return '未填寫';
  return MEDICATION_OPTIONS.find((m) => m.value === status)?.label ?? '未填寫';
}

export function summarizeBehaviors(entry: DailyEntry): string {
  const parts: string[] = [];
  for (const opt of BEHAVIOR_OPTIONS) {
    const item = entry.behaviors[opt.key];
    if (item?.checked) {
      let text = opt.label;
      const details: string[] = [];
      if (item.note.trim()) details.push(item.note.trim());
      if (opt.hasAmount && item.amount?.trim()) {
        details.push(`約 ${item.amount.trim()} 元`);
      }
      if (details.length > 0) {
        text += `（${details.join('，')}）`;
      }
      parts.push(text);
    }
  }
  return parts.length > 0 ? parts.join('；') : '無';
}

export function summarizeSleep(entry: DailyEntry): string {
  const issues = entry.sleep.normal
    ? []
    : SLEEP_ISSUE_OPTIONS.filter((opt) => entry.sleep.issues[opt.key]).map(
        (opt) => opt.label
      );
  const statusText = issues.length > 0 ? `異常：${issues.join('、')}` : '正常';
  if (entry.sleep.hours !== null && Number.isFinite(entry.sleep.hours)) {
    return `${statusText}（約 ${entry.sleep.hours} 小時）`;
  }
  return statusText;
}

export function summarizeEntryBrief(entry: DailyEntry | undefined): string {
  if (!entry) return '尚未填寫紀錄';
  const count = calculateCheckCount(entry);
  const light = getLightInfo(count);
  const behaviorCount = BEHAVIOR_OPTIONS.filter(
    (opt) => entry.behaviors[opt.key]?.checked
  ).length;
  const countText = entry.exercised
    ? `${light.shortLabel}（${count} 勾，含運動 -1 抵消）`
    : `${light.shortLabel}（${count} 勾）`;
  const moodSummary = entry.moodHeadacheImpact
    ? `${getMoodLabel(entry.mood)}（頭痛影響情緒）`
    : getMoodLabel(entry.mood);
  const parts = [countText, `情緒：${moodSummary}`];
  if (behaviorCount > 0) parts.push(`行為：${behaviorCount} 項`);
  if (!entry.sleep.normal) {
    const issues = SLEEP_ISSUE_OPTIONS.filter((o) => entry.sleep.issues[o.key]).map(
      (o) => o.label
    );
    if (issues.length > 0) parts.push(`睡眠：${issues.join('、')}`);
  } else if (entry.sleep.hours !== null) {
    parts.push(`睡 ${entry.sleep.hours} 小時`);
  }
  return parts.join(' · ');
}

function escapeMarkdownCell(text: string): string {
  return text.replaceAll('|', '｜').replaceAll(/\r?\n/g, ' / ').trim() || '—';
}

export function buildWeeklyReport(
  records: RecordsMap,
  endDateStr: string
): {
  filename: string;
  content: string;
  stats: WeeklyStats;
  startDate: string;
  endDate: string;
} {
  const dates = getDateRangeEndingAt(endDateStr, 7);
  const startDate = dates[0];
  const endDate = dates[dates.length - 1];
  const filename = `身心紀錄週報_${startDate}_至_${endDate}.md`;

  const lightCounts: Record<LightLevel, number> = {
    calm: 0,
    green: 0,
    orange: 0,
    red: 0,
  };

  let recordedDays = 0;
  let sleepSum = 0;
  let sleepCount = 0;
  let maxChecks = 0;
  let totalChecks = 0;

  const rows: string[] = [];

  for (const date of dates) {
    const entry = records[date];
    if (entry) {
      recordedDays += 1;
      const checks = calculateCheckCount(entry);
      const light = getLightInfo(checks);
      lightCounts[light.level] += 1;
      totalChecks += checks;
      if (checks > maxChecks) maxChecks = checks;
      if (entry.sleep.hours !== null && Number.isFinite(entry.sleep.hours)) {
        sleepSum += entry.sleep.hours;
        sleepCount += 1;
      }

      const moodDetails: string[] = [];
      if (entry.moodHeadacheImpact) moodDetails.push('頭痛強度影響情緒');
      if (entry.mood === 'crisis' && entry.moodTrigger.trim()) {
        moodDetails.push(`觸發：${entry.moodTrigger.trim()}`);
      }
      const moodText =
        moodDetails.length > 0
          ? `${getMoodLabel(entry.mood)}（${moodDetails.join('，')}）`
          : getMoodLabel(entry.mood);

      const checkCell = entry.exercised ? `${checks}（含運動 -1 抵消）` : String(checks);
      const exerciseCell = entry.exercised ? '是' : '否';

      rows.push(
        `| ${date} | ${checkCell} | ${light.label} | ${exerciseCell} | ${escapeMarkdownCell(moodText)} | ${escapeMarkdownCell(summarizeBehaviors(entry))} | ${escapeMarkdownCell(summarizeSleep(entry))} | ${escapeMarkdownCell(getMedicationLabel(entry.medication))} | ${escapeMarkdownCell(entry.notes)} |`
      );
    } else {
      rows.push(`| ${date} | — | 未紀錄 | — | — | — | — | — | — |`);
    }
  }

  const avgSleepHours =
    sleepCount > 0 ? Math.round((sleepSum / sleepCount) * 10) / 10 : null;

  const stats: WeeklyStats = {
    totalDays: 7,
    recordedDays,
    lightCounts,
    avgSleepHours,
    maxChecks,
    totalChecks,
  };

  const lines = [
    `# 暖暖身心日記｜每週身心紀錄報表`,
    ``,
    `- 報表期間：${startDate} 至 ${endDate}`,
    `- 已紀錄天數：${recordedDays} / 7 天`,
    ``,
    `## 本週統計摘要`,
    ``,
    `| 指標 | 數值 |`,
    `| --- | --- |`,
    `| 白/淺藍燈天數（0 勾） | ${lightCounts.calm} 天 |`,
    `| 綠燈天數（1–2 勾） | ${lightCounts.green} 天 |`,
    `| 橘燈天數（3 勾） | ${lightCounts.orange} 天 |`,
    `| 紅燈天數（4 勾以上） | ${lightCounts.red} 天 |`,
    `| 平均睡眠時數 | ${avgSleepHours !== null ? `${avgSleepHours} 小時` : '尚無資料'} |`,
    `| 最高異常勾數 | ${recordedDays > 0 ? `${maxChecks} 勾` : '尚無資料'} |`,
    ``,
    `## 每日明細`,
    ``,
    `| 日期 | 異常勾數 | 燈號 | 運動 | 情緒 | 行為摘要 | 睡眠 | 服藥狀況 | 備註 |`,
    `| --- | :---: | --- | :---: | --- | --- | --- | --- | --- |`,
    ...rows,
    ``,
    `> 若近一週出現多次橘燈或紅燈，建議將此份紀錄帶去與信任的親友或醫師一起討論喔。`,
  ];

  return {
    filename,
    content: lines.join('\n'),
    stats,
    startDate,
    endDate,
  };
}

export function getSundayKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const year = Number(map.year);
  const month = Number(map.month);
  const dayNum = Number(map.day);

  // Use UTC midnight of the Asia/Taipei calendar date so getUTCDay() and toISOString()
  // never shift backward by one day due to the +08:00 offset.
  const base = new Date(Date.UTC(year, month - 1, dayNum));
  const diffToSunday = base.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const sunday = new Date(base.getTime() - diffToSunday * 86400000);
  return sunday.toISOString().slice(0, 10);
}

export interface AutoUploadOutcome<TReport = { filename: string; content: string }> {
  attempted: boolean;
  succeeded: boolean;
  targetKey: string | null;
  report: TReport | null;
  message?: string;
  nextSettings: AppSettings;
}

export async function maybeAutoUploadWeeklyReport<
  TReport extends { filename: string; content: string },
>(
  state: AppSettings,
  buildReport: (targetKey: string) => TReport,
  uploadToGas: (report: TReport) => Promise<{ ok: boolean; message?: string }>,
  options?: {
    now?: Date;
    onPendingChange?: (next: AppSettings) => void;
  }
): Promise<AutoUploadOutcome<TReport>> {
  if (!state.autoUploadWeekly || !state.gasWebAppUrl.trim()) {
    return {
      attempted: false,
      succeeded: false,
      targetKey: null,
      report: null,
      nextSettings: state,
    };
  }

  const nowDate = options?.now ?? new Date();
  const nowMs = nowDate.getTime();
  const currentSundayKey = getSundayKey(nowDate);
  const inCooldown =
    state.lastFailAt !== null &&
    Number.isFinite(state.lastFailAt) &&
    nowMs - state.lastFailAt < AUTO_UPLOAD_COOLDOWN_MS;

  // 1. Prioritize retrying the previously failed or missed Sunday period
  const targetKey =
    state.pendingPeriodKey ||
    (state.lastSuccessPeriodKey !== currentSundayKey ? currentSundayKey : null);

  if (!targetKey || inCooldown) {
    return {
      attempted: false,
      succeeded: false,
      targetKey,
      report: null,
      nextSettings: state,
    };
  }

  const report = buildReport(targetKey);
  const pendingState: AppSettings = {
    ...state,
    pendingPeriodKey: targetKey,
  };
  options?.onPendingChange?.(pendingState);

  try {
    const result = await uploadToGas(report);
    if (result.ok) {
      const nextSettings: AppSettings = {
        ...pendingState,
        lastSuccessPeriodKey: targetKey,
        pendingPeriodKey: null,
        lastFailAt: null,
        lastUploadAt: new Date(nowMs).toISOString(),
        lastUploadFilename: report.filename,
        lastUploadDateKey: getLocalDateString(nowDate),
      };
      return {
        attempted: true,
        succeeded: true,
        targetKey,
        report,
        message: result.message,
        nextSettings,
      };
    }

    return {
      attempted: true,
      succeeded: false,
      targetKey,
      report,
      message: result.message,
      nextSettings: {
        ...pendingState,
        lastFailAt: nowMs,
      },
    };
  } catch (err) {
    return {
      attempted: true,
      succeeded: false,
      targetKey,
      report,
      message: err instanceof Error ? err.message : '自動上傳失敗，將於稍後重試。',
      nextSettings: {
        ...pendingState,
        lastFailAt: nowMs,
      },
    };
  }
}

export function shouldAutoUploadWeekly(
  settings: AppSettings,
  now: Date = new Date()
): boolean {
  if (!settings.autoUploadWeekly || !settings.gasWebAppUrl.trim()) return false;
  const nowMs = now.getTime();
  const inCooldown =
    settings.lastFailAt !== null &&
    Number.isFinite(settings.lastFailAt) &&
    nowMs - settings.lastFailAt < AUTO_UPLOAD_COOLDOWN_MS;
  if (inCooldown) return false;
  const currentSundayKey = getSundayKey(now);
  return Boolean(
    settings.pendingPeriodKey ||
      settings.lastSuccessPeriodKey !== currentSundayKey
  );
}

export function isValidEntry(value: unknown): value is DailyEntry {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) {
    return false;
  }
  if (!['normal', 'low', 'crisis'].includes(v.mood as string)) return false;
  if (!v.behaviors || typeof v.behaviors !== 'object') return false;
  if (!v.sleep || typeof v.sleep !== 'object') return false;
  return true;
}

export function normalizeEntry(raw: Partial<DailyEntry> & { date: string }): DailyEntry {
  const base = createEmptyEntry(raw.date);
  const rawBehaviors = (raw.behaviors ?? {}) as Partial<DailyEntry['behaviors']>;
  const behaviors = { ...base.behaviors };
  for (const opt of BEHAVIOR_OPTIONS) {
    const item = rawBehaviors[opt.key];
    if (item && typeof item === 'object') {
      behaviors[opt.key] = {
        checked: Boolean(item.checked),
        note: typeof item.note === 'string' ? item.note : '',
        ...(opt.hasAmount
          ? { amount: typeof item.amount === 'string' ? item.amount : '' }
          : {}),
      };
    }
  }

  const rawSleep = raw.sleep ?? base.sleep;
  const rawIssues = (rawSleep.issues ?? {}) as Partial<DailyEntry['sleep']['issues']>;
  const issues = {
    earlyWake: Boolean(rawIssues.earlyWake),
    insomnia: Boolean(rawIssues.insomnia),
    interrupted: Boolean(rawIssues.interrupted),
  };
  const hasAnyIssue = issues.earlyWake || issues.insomnia || issues.interrupted;

  return {
    date: normalizeDateKey(raw.date) || raw.date.trim(),
    mood:
      raw.mood === 'low' || raw.mood === 'crisis' ? raw.mood : 'normal',
    moodHeadacheImpact: Boolean(raw.moodHeadacheImpact),
    moodTrigger: typeof raw.moodTrigger === 'string' ? raw.moodTrigger : '',
    behaviors,
    sleep: {
      normal: hasAnyIssue ? false : Boolean(rawSleep.normal ?? true),
      issues,
      hours:
        typeof rawSleep.hours === 'number' && Number.isFinite(rawSleep.hours)
          ? rawSleep.hours
          : null,
    },
    medication:
      raw.medication === 'onTime' ||
      raw.medication === 'missed' ||
      raw.medication === 'sideEffect'
        ? raw.medication
        : 'unset',
    exercised: Boolean(raw.exercised),
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    updatedAt:
      typeof raw.updatedAt === 'string' &&
      raw.updatedAt.trim() &&
      Number.isFinite(Date.parse(raw.updatedAt))
        ? raw.updatedAt
        : LEGACY_UPDATED_AT,
  };
}

export function maskGasUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const maskedSegments = segments.map((seg, idx) => {
      // Mask the long deployment ID inside /macros/s/<ID>/exec
      if (seg.length > 10 && idx > 0 && segments[idx - 1] === 's') {
        return `${seg.slice(0, 4)}••••••${seg.slice(-3)}`;
      }
      if (seg.length > 16) {
        return `${seg.slice(0, 4)}••••••${seg.slice(-3)}`;
      }
      return seg;
    });
    return `${parsed.origin}/${maskedSegments.join('/')}`;
  } catch {
    if (trimmed.length <= 12) return '••••••';
    return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
  }
}

export function buildGasGetUrl(
  baseUrl: string,
  timestamp: number = Date.now(),
  token?: string
): string {
  const parsed = new URL(baseUrl.trim());
  parsed.searchParams.set('t', String(timestamp));
  if (token && token.trim()) {
    parsed.searchParams.set('token', token.trim());
  }
  return parsed.toString();
}

export function buildGasRecordsGetUrl(
  baseUrl: string,
  timestamp: number = Date.now(),
  token?: string
): string {
  const parsed = new URL(baseUrl.trim());
  parsed.searchParams.set('action', 'get_records');
  parsed.searchParams.set('t', String(timestamp));
  if (token && token.trim()) {
    parsed.searchParams.set('token', token.trim());
  }
  return parsed.toString();
}

export function getRecordUpdatedAtMs(entry: Pick<DailyEntry, 'updatedAt'>): number {
  if (!entry.updatedAt || typeof entry.updatedAt !== 'string') return 0;
  const parsed = Date.parse(entry.updatedAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface MergeResult {
  merged: RecordsMap;
  localNeedsPush: boolean;
  remoteUpdatedKeys: string[];
  localNewerKeys: string[];
}

/**
 * Merges local and remote daily records keyed by YYYY-MM-DD.
 * Entries present on only one side are preserved.
 * Entries present on both sides keep whichever has the newer updatedAt timestamp
 * (missing/invalid updatedAt falls back to 1970-01-01T00:00:00.000Z).
 */
export function mergeRecordsByDate(
  localRecords: RecordsMap,
  remoteRecords: RecordsMap
): MergeResult {
  const normLocal = normalizeRecordsMap(localRecords);
  const normRemote = normalizeRecordsMap(remoteRecords);
  const allKeys = new Set([
    ...Object.keys(normLocal),
    ...Object.keys(normRemote),
  ]);
  const merged: RecordsMap = {};
  const remoteUpdatedKeys: string[] = [];
  const localNewerKeys: string[] = [];

  for (const key of allKeys) {
    const localEntry = normLocal[key];
    const remoteEntry = normRemote[key];

    if (localEntry && !remoteEntry) {
      merged[key] = localEntry;
      localNewerKeys.push(key);
    } else if (!localEntry && remoteEntry) {
      merged[key] = remoteEntry;
      remoteUpdatedKeys.push(key);
    } else if (localEntry && remoteEntry) {
      const localMs = getRecordUpdatedAtMs(localEntry);
      const remoteMs = getRecordUpdatedAtMs(remoteEntry);
      if (remoteMs > localMs) {
        merged[key] = remoteEntry;
        remoteUpdatedKeys.push(key);
      } else {
        merged[key] = localEntry;
        if (localMs > remoteMs) {
          localNewerKeys.push(key);
        }
      }
    }
  }

  return {
    merged,
    localNeedsPush: localNewerKeys.length > 0,
    remoteUpdatedKeys: remoteUpdatedKeys.sort(),
    localNewerKeys: localNewerKeys.sort(),
  };
}

export type SyncMode = 'full' | 'single_today' | 'overwrite_past';

export interface SyncDebugInfo {
  source: string;
  timestamp: string;
  storageKey: string;
  activeDate: string;
  totalCount: number;
  activeEntryExists: boolean;
  activeMood: MoodType | null;
  activeMoodHeadacheImpact: boolean;
  activeCheckCount: number | null;
  httpStatus?: number | null;
  action?: string | null;
  mode?: SyncMode | null;
  targetDate?: string | null;
  forceOverwriteDates?: string[];
  note?: string;
}

export interface RecordsSyncApiResponse {
  ok: boolean;
  records?: RecordsMap;
  updatedAt?: string | null;
  message?: string;
  isWeeklyReportResponse?: boolean;
  filename?: string | null;
  httpStatus?: number | null;
}

export function normalizeRecordsMap(raw: unknown): RecordsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const valid: RecordsMap = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const normalizedKey = normalizeDateKey(key);
    if (
      normalizedKey &&
      val &&
      typeof val === 'object' &&
      !Array.isArray(val)
    ) {
      valid[normalizedKey] = normalizeEntry({
        ...(val as Partial<DailyEntry>),
        date: normalizedKey,
      });
    }
  }
  return valid;
}

/**
 * 相容讀取 { updatedAt, records: { "YYYY-MM-DD": {...} } } 與扁平 { "YYYY-MM-DD": {...} }
 * 兩種儲存/備份結構，統一回傳正規化後的 RecordsMap。
 */
export function extractRecordsMapFromRaw(raw: unknown): RecordsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const source =
    obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)
      ? obj.records
      : obj;
  return normalizeRecordsMap(source);
}

/**
 * 合併本機與雲端紀錄：
 * - forceOverwriteDates 內指定的日期強制以本機版本覆蓋（即使雲端 updatedAt 較新）。
 * - 其餘日期一律保留兩端並以較新 updatedAt 為準，絕不誤刪其他日期。
 */
export function mergeRecordsWithForceOverwrite(
  localRecords: RecordsMap,
  remoteRecords: RecordsMap,
  forceOverwriteDates: string[] = []
): MergeResult {
  const normLocal = normalizeRecordsMap(localRecords);
  const normRemote = normalizeRecordsMap(remoteRecords);
  const baseMerge = mergeRecordsByDate(normLocal, normRemote);
  const forcedSet = new Set(
    forceOverwriteDates.map((d) => normalizeDateKey(d)).filter(Boolean)
  );
  if (forcedSet.size === 0) return baseMerge;

  const merged: RecordsMap = { ...baseMerge.merged };
  const localNewerSet = new Set(baseMerge.localNewerKeys);
  const remoteUpdatedSet = new Set(baseMerge.remoteUpdatedKeys);

  for (const key of forcedSet) {
    const localEntry = normLocal[key];
    if (localEntry) {
      merged[key] = normalizeEntry({ ...localEntry, date: key });
      localNewerSet.add(key);
      remoteUpdatedSet.delete(key);
    }
  }

  const localNewerKeys = Array.from(localNewerSet).sort();
  return {
    merged,
    localNeedsPush: localNewerKeys.length > 0,
    remoteUpdatedKeys: Array.from(remoteUpdatedSet).sort(),
    localNewerKeys,
  };
}

export interface SyncRecordsPostPayload {
  action: 'sync_records';
  mode: SyncMode;
  targetDate: string | null;
  forceOverwriteDates: string[];
  records: RecordsMap;
  token?: string;
}

export function buildSyncRecordsPostPayload(params: {
  mode: SyncMode;
  targetDate: string | null;
  forceOverwriteDates?: string[];
  records: RecordsMap;
  token?: string;
}): SyncRecordsPostPayload {
  const normalizedTarget = params.targetDate
    ? normalizeDateKey(params.targetDate) || null
    : null;
  const normalizedForced = Array.from(
    new Set(
      (params.forceOverwriteDates ?? [])
        .map((d) => normalizeDateKey(d))
        .filter(Boolean)
    )
  );
  const trimmedToken = (params.token ?? '').trim();
  return {
    action: 'sync_records',
    mode: params.mode,
    targetDate: normalizedTarget,
    forceOverwriteDates: normalizedForced,
    records: normalizeRecordsMap(params.records),
    ...(trimmedToken ? { token: trimmedToken } : {}),
  };
}

export function isPlaceholderGasUrl(url: string): boolean {
  const trimmed = url.trim();
  return !trimmed || trimmed === '[貼上你的 GAS /exec 網址]' || trimmed.includes('貼上你的 GAS');
}

export function resolveEffectiveGasUrl(customUrl: string, defaultUrl: string): string {
  const custom = customUrl.trim();
  if (custom) return custom;
  const fallback = defaultUrl.trim();
  if (!isPlaceholderGasUrl(fallback)) return fallback;
  return '';
}

export function canUploadRecords(
  records: RecordsMap
): { ok: true; count: number } | { ok: false; count: 0; message: string } {
  const count = Object.keys(records).filter((k) => Boolean(normalizeDateKey(k))).length;
  if (count === 0) {
    return { ok: false, count: 0, message: '目前無任何資料可上傳' };
  }
  return { ok: true, count };
}

export function upsertSingleRecord(
  existing: RecordsMap,
  entry: DailyEntry
): RecordsMap {
  const normalizedKey = normalizeDateKey(entry.date);
  if (!normalizedKey) return existing;
  return {
    ...existing,
    [normalizedKey]: normalizeEntry({ ...entry, date: normalizedKey }),
  };
}

export function formatResponseSnippet(rawText: string, maxLen = 120): string {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  return normalized.length > maxLen ? `${normalized.slice(0, maxLen)}…` : normalized;
}

export function parseRecordsSyncResponse(raw: unknown): RecordsSyncApiResponse {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, message: '雲端回傳格式錯誤或為空，已保留本機資料。' };
  }
  const obj = raw as Record<string, unknown>;

  // 偵測誤打到週報狀態端點（包含 latestFilename 且沒有 records）
  const hasValidRecordsObject =
    Boolean(obj.records) &&
    typeof obj.records === 'object' &&
    !Array.isArray(obj.records);
  if ('latestFilename' in obj && obj.latestFilename !== undefined && !hasValidRecordsObject) {
    return {
      ok: false,
      message: '打到週報狀態端點，未帶 get_records',
    };
  }

  // 偵測 POST 誤走到 GAS 的週報上傳分支（如 action: "updated" 或回傳 filename *.md 且沒有 records）
  if (
    !hasValidRecordsObject &&
    (obj.action === 'updated' ||
      (typeof obj.filename === 'string' && obj.filename.trim().length > 0))
  ) {
    const fname = typeof obj.filename === 'string' ? `（${obj.filename}）` : '';
    return {
      ok: false,
      message: `上傳請求走到了 GAS 的週報上傳（upload_weekly_md）${fname}，未執行 sync_records；請確認 GAS doPost 已正確分流 action === "sync_records"`,
    };
  }

  // 明確錯誤回應優先攔截
  const isExplicitError =
    obj.status === 'error' ||
    obj.ok === false ||
    (typeof obj.error === 'string' && obj.error.trim().length > 0);
  if (isExplicitError) {
    return {
      ok: false,
      message:
        typeof obj.error === 'string'
          ? obj.error
          : typeof obj.message === 'string'
            ? obj.message
            : '雲端拒絕同步請求，已保留本機資料。',
    };
  }

  // 防呆 1：禁止 null、undefined、陣列或非物件結構覆蓋本機資料
  if (!hasValidRecordsObject) {
    return {
      ok: false,
      message: '雲端紀錄內容為空或格式異常，已保留本機資料。',
    };
  }

  const rawRecordKeys = Object.keys(obj.records as Record<string, unknown>);
  const isExplicitOk = obj.status === 'ok' || obj.ok === true;

  // 相容 { updatedAt, records: { "YYYY-MM-DD": {...} } }（即使未帶 status / ok 欄位，只要 records 是非空物件即視為合法）
  if (!isExplicitOk && rawRecordKeys.length === 0) {
    return {
      ok: false,
      message: '雲端紀錄內容為空或格式異常，已保留本機資料。',
    };
  }

  const records = normalizeRecordsMap(obj.records);
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : null;

  return { ok: true, records, updatedAt };
}

/**
 * 解析 POST 上傳每日紀錄的 GAS 回應。
 * 只有在 GET ?action=get_records 下載時才嚴格驗證 records 結構；
 * POST 回應若包含 filename 或 action === "updated"（例如週報上傳回應），
 * 不當成紀錄格式異常攔截，改回傳明確摘要並保留本機資料。
 */
export function parseRecordsUploadResponse(raw: unknown): RecordsSyncApiResponse {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, message: '雲端回傳格式錯誤或為空，已保留本機資料。' };
  }
  const obj = raw as Record<string, unknown>;

  const isExplicitError =
    obj.status === 'error' ||
    obj.ok === false ||
    (typeof obj.error === 'string' && obj.error.trim().length > 0);
  if (isExplicitError) {
    return {
      ok: false,
      message:
        typeof obj.error === 'string'
          ? obj.error
          : typeof obj.message === 'string'
            ? obj.message
            : '雲端拒絕上傳請求，已保留本機資料。',
    };
  }

  const hasValidRecordsObject =
    Boolean(obj.records) &&
    typeof obj.records === 'object' &&
    !Array.isArray(obj.records);
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : null;

  if (hasValidRecordsObject) {
    return {
      ok: true,
      records: normalizeRecordsMap(obj.records),
      updatedAt,
    };
  }

  const action = typeof obj.action === 'string' ? obj.action : null;
  const filename = typeof obj.filename === 'string' && obj.filename.trim() ? obj.filename.trim() : null;
  const fileId = typeof obj.fileId === 'string' && obj.fileId.trim() ? obj.fileId.trim() : null;

  if (filename || action === 'updated') {
    const summaryParts: string[] = [];
    if (action) summaryParts.push(`action: ${action}`);
    if (filename) summaryParts.push(`檔名：${filename}`);
    if (fileId) summaryParts.push(`fileId：${fileId}`);
    return {
      ok: true,
      isWeeklyReportResponse: true,
      filename,
      updatedAt,
      message: `已收到雲端回應（${summaryParts.join(' · ')}）。此為 GAS 週報端點回應而非 sync_records 紀錄結構，已保留本機資料未被覆蓋。`,
    };
  }

  if (obj.status === 'ok' || obj.ok === true) {
    return {
      ok: true,
      updatedAt,
      message: '已收到雲端確認回應（HTTP 200），已保留本機紀錄。',
    };
  }

  return {
    ok: false,
    message: '雲端上傳回應無法辨識，已保留本機資料。',
  };
}

export interface SafeDownloadResult {
  ok: boolean;
  merged?: RecordsMap;
  remoteCount?: number;
  remoteUpdatedKeys?: string[];
  message: string;
}

/**
 * 防呆 1（下載防洗白）：
 * 若雲端回傳失敗、格式異常、null、空陣列或空物件，絕不覆蓋本機資料。
 * 有有效雲端資料時，採按日期安全合併，保留兩端各自獨有的日期並以較新 updatedAt 為準。
 */
export function validateCloudDownloadRecords(
  localRecords: RecordsMap,
  response: RecordsSyncApiResponse
): SafeDownloadResult {
  const localCount = Object.keys(localRecords).length;

  if (!response.ok) {
    return {
      ok: false,
      message: response.message ?? '從雲端讀取失敗，已完整保留本機資料。',
    };
  }

  const remoteRecords = response.records;
  if (!remoteRecords || typeof remoteRecords !== 'object' || Array.isArray(remoteRecords)) {
    return {
      ok: false,
      message: '雲端回傳資料格式錯誤或為空，已完整保留本機資料。',
    };
  }

  const remoteCount = Object.keys(remoteRecords).length;
  if (remoteCount === 0) {
    return {
      ok: false,
      message:
        localCount > 0
          ? `雲端目前回傳為空資料，為避免洗白已完整保留本機 ${localCount} 天紀錄！`
          : '雲端目前尚無任何紀錄資料可下載。',
    };
  }

  const { merged, remoteUpdatedKeys } = mergeRecordsByDate(localRecords, remoteRecords);
  const addedCount = remoteUpdatedKeys.filter((k) => !localRecords[k]).length;
  const updatedCount = remoteUpdatedKeys.length - addedCount;

  const details: string[] = [];
  if (addedCount > 0) details.push(`新增 ${addedCount} 天`);
  if (updatedCount > 0) details.push(`更新 ${updatedCount} 天`);
  const detailText = details.length > 0 ? `（${details.join('、')}）` : '（本機內容已是最新）';

  return {
    ok: true,
    merged,
    remoteCount,
    remoteUpdatedKeys,
    message: `已從雲端讀取 ${remoteCount} 天紀錄${detailText}。`,
  };
}

export interface CloudSyncSummary {
  ok: boolean;
  lastUploadAt: string | null;
  lastUploadFilename: string | null;
  fileCount: number | null;
  message?: string;
  records?: RecordsMap;
  importedCount?: number;
}

export function parseCloudSyncResponse(raw: unknown): CloudSyncSummary {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      lastUploadAt: null,
      lastUploadFilename: null,
      fileCount: null,
      message: '雲端回傳格式無法辨識。',
    };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.ok === false) {
    return {
      ok: false,
      lastUploadAt: null,
      lastUploadFilename: null,
      fileCount: null,
      message:
        typeof obj.error === 'string'
          ? obj.error
          : '雲端拒絕存取，請確認同步金鑰或腳本部署權限。',
    };
  }

  let records: RecordsMap | undefined;
  let importedCount = 0;
  if (obj.records && typeof obj.records === 'object') {
    const validated = validateBackupPayload({ records: obj.records });
    if (validated.valid && validated.records) {
      records = validated.records;
      importedCount = validated.count ?? 0;
    }
  }

  return {
    ok: true,
    lastUploadAt:
      typeof obj.lastUploadAt === 'string' ? obj.lastUploadAt : null,
    lastUploadFilename:
      typeof obj.lastUploadFilename === 'string'
        ? obj.lastUploadFilename
        : null,
    fileCount:
      typeof obj.fileCount === 'number' && Number.isFinite(obj.fileCount)
        ? obj.fileCount
        : null,
    message: typeof obj.message === 'string' ? obj.message : undefined,
    records,
    importedCount,
  };
}

export function validateBackupPayload(raw: unknown): {
  valid: boolean;
  records?: RecordsMap;
  settings?: Partial<AppSettings>;
  count?: number;
  error?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'JSON 格式不正確，請選擇本工具匯出的備份檔案。' };
  }
  const obj = raw as Record<string, unknown>;
  const sourceRecords =
    obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)
      ? (obj.records as Record<string, unknown>)
      : obj;

  const validRecords: RecordsMap = {};
  for (const [key, val] of Object.entries(sourceRecords)) {
    const normalizedKey = normalizeDateKey(key);
    if (
      normalizedKey &&
      val &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      (isValidEntry(val) ||
        'mood' in (val as Record<string, unknown>) ||
        'behaviors' in (val as Record<string, unknown>) ||
        'sleep' in (val as Record<string, unknown>) ||
        'notes' in (val as Record<string, unknown>))
    ) {
      validRecords[normalizedKey] = normalizeEntry({
        ...(val as Partial<DailyEntry>),
        date: normalizedKey,
      });
    }
  }

  const count = Object.keys(validRecords).length;
  if (count === 0) {
    return {
      valid: false,
      error: '備份檔中找不到有效的每日紀錄資料。',
    };
  }

  let settings: Partial<AppSettings> | undefined;
  if (obj.settings && typeof obj.settings === 'object') {
    const s = obj.settings as Record<string, unknown>;
    settings = {
      ...(typeof s.gasWebAppUrl === 'string' ? { gasWebAppUrl: s.gasWebAppUrl } : {}),
      ...(typeof s.gasToken === 'string' ? { gasToken: s.gasToken } : {}),
      ...(typeof s.autoUploadWeekly === 'boolean'
        ? { autoUploadWeekly: s.autoUploadWeekly }
        : {}),
      ...(typeof s.lastUploadAt === 'string' || s.lastUploadAt === null
        ? { lastUploadAt: s.lastUploadAt as string | null }
        : {}),
      ...(typeof s.lastUploadFilename === 'string' || s.lastUploadFilename === null
        ? { lastUploadFilename: s.lastUploadFilename as string | null }
        : {}),
      ...(typeof s.lastUploadDateKey === 'string' || s.lastUploadDateKey === null
        ? { lastUploadDateKey: s.lastUploadDateKey as string | null }
        : {}),
      ...(typeof s.lastSuccessPeriodKey === 'string' || s.lastSuccessPeriodKey === null
        ? { lastSuccessPeriodKey: s.lastSuccessPeriodKey as string | null }
        : {}),
      ...(typeof s.pendingPeriodKey === 'string' || s.pendingPeriodKey === null
        ? { pendingPeriodKey: s.pendingPeriodKey as string | null }
        : {}),
      ...(typeof s.lastFailAt === 'number' || s.lastFailAt === null
        ? { lastFailAt: s.lastFailAt as number | null }
        : {}),
      ...(typeof s.lastSyncedAt === 'string' || s.lastSyncedAt === null
        ? { lastSyncedAt: s.lastSyncedAt as string | null }
        : {}),
    };
  }

  return { valid: true, records: validRecords, settings, count };
}

export function createSeedRecords(todayStr: string = getLocalDateString()): RecordsMap {
  const mk = (
    offset: number,
    overrides: Partial<Omit<DailyEntry, 'date'>>
  ): DailyEntry => {
    const date = shiftDateString(todayStr, offset);
    const base = createEmptyEntry(date);
    return normalizeEntry({
      ...base,
      ...overrides,
      date,
      updatedAt: `${date}T21:30:00.000Z`,
    });
  };

  const entries: DailyEntry[] = [
    mk(-6, {
      mood: 'normal',
      sleep: { normal: true, issues: { earlyWake: false, insomnia: false, interrupted: false }, hours: 7.5 },
      medication: 'onTime',
      notes: '去公園散步二十分鐘，感覺還不錯。',
    }),
    mk(-5, {
      mood: 'low',
      behaviors: {
        ...createEmptyEntry('').behaviors,
        avoid: { checked: true, note: '不想回朋友的訊息' },
      },
      sleep: { normal: false, issues: { earlyWake: false, insomnia: false, interrupted: true }, hours: 6 },
      medication: 'onTime',
      notes: '下午稍微低落，晚上有泡熱茶喝。',
    }),
    mk(-4, {
      mood: 'normal',
      behaviors: {
        ...createEmptyEntry('').behaviors,
        spending: { checked: true, note: '晚上滑手機買了小夜燈', amount: '680' },
      },
      sleep: { normal: true, issues: { earlyWake: false, insomnia: false, interrupted: false }, hours: 7 },
      medication: 'onTime',
      notes: '精神尚可。',
    }),
    mk(-3, {
      mood: 'low',
      behaviors: {
        ...createEmptyEntry('').behaviors,
        fear: { checked: true, note: '搭捷運人很多有點緊繃' },
        avoid: { checked: true, note: '提早兩站下車走路' },
      },
      sleep: { normal: false, issues: { earlyWake: true, insomnia: false, interrupted: false }, hours: 5.5 },
      medication: 'onTime',
      notes: '想問醫生如果白天容易緊張可以怎麼調整。',
    }),
    mk(-2, {
      mood: 'low',
      behaviors: {
        ...createEmptyEntry('').behaviors,
        secret: { checked: true, note: '最近比較不敢和家人提工作壓力' },
      },
      sleep: { normal: true, issues: { earlyWake: false, insomnia: false, interrupted: false }, hours: 7 },
      medication: 'onTime',
      notes: '有比前一天舒服一點。',
    }),
    mk(-1, {
      mood: 'normal',
      sleep: { normal: false, issues: { earlyWake: false, insomnia: true, interrupted: false }, hours: 6.5 },
      medication: 'onTime',
      notes: '睡前聽輕音樂比較好入睡。',
    }),
  ];

  const map: RecordsMap = {};
  for (const e of entries) {
    map[e.date] = e;
  }
  return map;
}
