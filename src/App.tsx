import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Download,
  FileText,
  RefreshCw,
  Settings,
} from 'lucide-react';
import {
  AppSettings,
  DailyEntry,
  RecordsMap,
  buildWeeklyReport,
  calculateCheckCount,
  createEmptyEntry,
  formatChineseDate,
  getDateRangeEndingAt,
  getLightInfo,
  getLocalDateString,
  getSundayKey,
  getWeekdayLabel,
  maybeAutoUploadWeeklyReport,
  mergeRecordsByDate,
  shiftDateString,
} from './utils/wellness';
import {
  downloadTextFile,
  fetchCloudRecordsFromGas,
  fetchCloudStatusFromGas,
  loadRecords,
  loadSettings,
  pushSyncRecordsToGas,
  saveRecords,
  saveSettings,
  uploadReportToGas,
} from './utils/storage';
import { MoodMascot } from './components/CuteIllustrations';
import { DailyForm } from './components/DailyForm';
import { TrendChartCard } from './components/TrendChartCard';
import { MarkdownPreviewModal } from './components/MarkdownPreviewModal';
import { SettingsModal, SyncStatus } from './components/SettingsModal';

const SYNC_STATUS_LABELS: Record<SyncStatus, string> = {
  idle: '尚未同步',
  syncing: '同步中',
  synced: '已同步',
  offline: '離線模式使用本機快取',
};

export default function App() {
  const todayStr = useMemo(() => getLocalDateString(), []);
  const [records, setRecords] = useState<RecordsMap>(() => loadRecords());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [saveHint, setSaveHint] = useState<string>('已自動儲存於本機');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    loadSettings().lastSyncedAt ? 'synced' : 'idle'
  );
  const [uploadNotice, setUploadNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [autoBanner, setAutoBanner] = useState<string | null>(null);
  const autoUploadTriggeredRef = useRef(false);
  const bootSyncDoneRef = useRef(false);
  const recordsRef = useRef<RecordsMap>(records);
  recordsRef.current = records;

  const currentEntry: DailyEntry = useMemo(
    () => records[selectedDate] ?? createEmptyEntry(selectedDate),
    [records, selectedDate]
  );

  const checkCount = useMemo(() => calculateCheckCount(currentEntry), [currentEntry]);
  const lightInfo = useMemo(() => getLightInfo(checkCount), [checkCount]);

  // Weekly report covers the most recent 7 days ending today (or selectedDate if viewing ahead)
  const reportEndDate = selectedDate > todayStr ? selectedDate : todayStr;
  const weeklyReport = useMemo(
    () => buildWeeklyReport(records, reportEndDate),
    [records, reportEndDate]
  );

  const quickDates = useMemo(
    () => getDateRangeEndingAt(todayStr, 7),
    [todayStr]
  );

  // Persist records changes
  const handleEntryChange = useCallback(
    (next: DailyEntry) => {
      const stamped: DailyEntry = {
        ...next,
        updatedAt: new Date().toISOString(),
      };
      setRecords((prev) => {
        const updated = { ...prev, [stamped.date]: stamped };
        saveRecords(updated);
        return updated;
      });
      setSaveHint('已自動儲存');
    },
    []
  );

  const handleSaveSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleUploadWeekly = useCallback(
    async (isAuto = false) => {
      setUploading(true);
      setUploadNotice(null);
      const result = await uploadReportToGas(
        settings.gasWebAppUrl,
        settings.gasToken,
        weeklyReport.filename,
        weeklyReport.content
      );
      setUploading(false);
      setUploadNotice(result);

      if (result.ok) {
        const now = new Date();
        const currentSundayKey = getSundayKey(now);
        const nextSettings: AppSettings = {
          ...settings,
          lastUploadAt: now.toISOString(),
          lastUploadFilename: weeklyReport.filename,
          lastUploadDateKey: getLocalDateString(now),
          lastSuccessPeriodKey: currentSundayKey,
          pendingPeriodKey: null,
          lastFailAt: null,
        };
        setSettings(nextSettings);
        saveSettings(nextSettings);
        if (isAuto) {
          setAutoBanner(`已自動上傳本週報表「${weeklyReport.filename}」至 Google 雲端硬碟。`);
        }
      } else if (isAuto) {
        setAutoBanner(`每週自動上傳未完成：${result.message}`);
      }
    },
    [settings, weeklyReport.content, weeklyReport.filename]
  );

  const handleSyncCloud = useCallback(
    async (overrideUrl?: string, overrideToken?: string): Promise<{ ok: boolean; message: string }> => {
      setSyncing(true);
      const targetUrl = overrideUrl ?? settings.gasWebAppUrl;
      const targetToken = overrideToken ?? settings.gasToken;
      const summary = await fetchCloudStatusFromGas(targetUrl, targetToken);
      setSyncing(false);

      if (!summary.ok) {
        const err = { ok: false, message: summary.message ?? '拉取雲端狀態失敗。' };
        setUploadNotice(err);
        return err;
      }

      if (summary.lastUploadAt || summary.lastUploadFilename) {
        setSettings((prev) => {
          const next: AppSettings = {
            ...prev,
            lastUploadAt: summary.lastUploadAt ?? prev.lastUploadAt,
            lastUploadFilename: summary.lastUploadFilename ?? prev.lastUploadFilename,
          };
          saveSettings(next);
          return next;
        });
      }

      if (summary.records && summary.importedCount && summary.importedCount > 0) {
        setRecords((prev) => {
          const { merged } = mergeRecordsByDate(prev, summary.records!);
          saveRecords(merged);
          return merged;
        });
      }

      const parts: string[] = ['已更新雲端狀態'];
      if (summary.fileCount !== null) parts.push(`週報共 ${summary.fileCount} 份`);
      if (summary.importedCount && summary.importedCount > 0) {
        parts.push(`已同步 ${summary.importedCount} 天紀錄`);
      }
      const okResult = { ok: true, message: `${parts.join(' · ')}。` };
      setUploadNotice(okResult);
      return okResult;
    },
    [settings.gasWebAppUrl, settings.gasToken]
  );

  const handleBidirectionalSync = useCallback(
    async (overrideUrl?: string, overrideToken?: string): Promise<{ ok: boolean; message: string }> => {
      const targetUrl = (overrideUrl ?? settings.gasWebAppUrl).trim();
      const targetToken = (overrideToken ?? settings.gasToken).trim();
      if (!targetUrl) {
        const missing = { ok: false, message: '請先在「設定」中填入 Google Apps Script 網址喔。' };
        setUploadNotice(missing);
        return missing;
      }

      setSyncing(true);
      setSyncStatus('syncing');

      const res = await pushSyncRecordsToGas(targetUrl, recordsRef.current, targetToken);
      setSyncing(false);

      if (!res.ok) {
        setSyncStatus('offline');
        const err = { ok: false, message: res.message ?? '離線模式使用本機快取。' };
        setUploadNotice(err);
        return err;
      }

      const remoteRecords = res.records ?? {};
      const latestLocal = recordsRef.current;
      const { merged, remoteUpdatedKeys } = mergeRecordsByDate(latestLocal, remoteRecords);
      setRecords(merged);
      saveRecords(merged);

      const syncedAt =
        res.updatedAt && Number.isFinite(Date.parse(res.updatedAt))
          ? res.updatedAt
          : new Date().toISOString();

      setSettings((prev) => {
        const next: AppSettings = { ...prev, lastSyncedAt: syncedAt };
        saveSettings(next);
        return next;
      });
      setSyncStatus('synced');

      const okMsg =
        remoteUpdatedKeys.length > 0
          ? `已完成雙向同步，共整合 ${Object.keys(merged).length} 天紀錄（更新了 ${remoteUpdatedKeys.length} 天雲端較新內容）。`
          : `已完成雙向同步，共 ${Object.keys(merged).length} 天紀錄皆為最新！`;
      const okResult = { ok: true, message: okMsg };
      setUploadNotice(okResult);
      return okResult;
    },
    [settings.gasWebAppUrl, settings.gasToken]
  );

  // Silent background cross-device sync on page load (never shows disruptive popups)
  useEffect(() => {
    if (bootSyncDoneRef.current) return;
    const url = settings.gasWebAppUrl.trim();
    if (!url) return;

    bootSyncDoneRef.current = true;
    const token = settings.gasToken.trim();

    void (async () => {
      setSyncStatus('syncing');
      const pullRes = await fetchCloudRecordsFromGas(url, token);
      if (!pullRes.ok) {
        setSyncStatus('offline');
        return;
      }

      const remoteRecords = pullRes.records ?? {};
      const { merged, localNeedsPush, remoteUpdatedKeys } = mergeRecordsByDate(
        recordsRef.current,
        remoteRecords
      );

      if (remoteUpdatedKeys.length > 0) {
        setRecords(merged);
        saveRecords(merged);
      }

      if (localNeedsPush) {
        const pushRes = await pushSyncRecordsToGas(url, merged, token);
        if (!pushRes.ok) {
          setSyncStatus('offline');
          return;
        }
        if (pushRes.records) {
          const finalMerge = mergeRecordsByDate(recordsRef.current, pushRes.records);
          setRecords(finalMerge.merged);
          saveRecords(finalMerge.merged);
        }
        const syncedAt =
          pushRes.updatedAt && Number.isFinite(Date.parse(pushRes.updatedAt))
            ? pushRes.updatedAt
            : new Date().toISOString();
        setSettings((prev) => {
          const next: AppSettings = { ...prev, lastSyncedAt: syncedAt };
          saveSettings(next);
          return next;
        });
        setSyncStatus('synced');
        return;
      }

      const syncedAt =
        pullRes.updatedAt && Number.isFinite(Date.parse(pullRes.updatedAt))
          ? pullRes.updatedAt
          : new Date().toISOString();
      setSettings((prev) => {
        const next: AppSettings = { ...prev, lastSyncedAt: syncedAt };
        saveSettings(next);
        return next;
      });
      setSyncStatus('synced');
    })();
  }, [settings.gasWebAppUrl, settings.gasToken]);

  // Auto-trigger weekly upload using fixed Asia/Taipei Sunday period key with retry & 30-min cooldown
  useEffect(() => {
    if (autoUploadTriggeredRef.current) return;
    if (!settings.autoUploadWeekly || !settings.gasWebAppUrl.trim()) return;

    autoUploadTriggeredRef.current = true;
    void (async () => {
      const outcome = await maybeAutoUploadWeeklyReport(
        settings,
        (targetKey) => buildWeeklyReport(records, targetKey),
        (report) =>
          uploadReportToGas(
            settings.gasWebAppUrl,
            settings.gasToken,
            report.filename,
            report.content
          ),
        {
          onPendingChange: (pendingState) => {
            setSettings(pendingState);
            saveSettings(pendingState);
          },
        }
      );

      if (!outcome.attempted) return;

      setSettings(outcome.nextSettings);
      saveSettings(outcome.nextSettings);

      if (outcome.succeeded && outcome.report) {
        setAutoBanner(
          `已自動上傳週期 ${outcome.targetKey} 報表「${outcome.report.filename}」至 Google 雲端硬碟。`
        );
      } else {
        setAutoBanner(
          `週期 ${outcome.targetKey} 自動上傳未完成（將於 30 分鐘冷卻後補傳）：${outcome.message ?? ''}`
        );
      }
    })();
  }, [records, settings]);

  const handleDownloadWeekly = useCallback(() => {
    downloadTextFile(
      weeklyReport.filename,
      weeklyReport.content,
      'text/markdown;charset=utf-8'
    );
  }, [weeklyReport.filename, weeklyReport.content]);

  const handleImportBackup = useCallback(
    (importedRecords: RecordsMap, importedSettings?: Partial<AppSettings>) => {
      setRecords((prev) => {
        const { merged } = mergeRecordsByDate(prev, importedRecords);
        saveRecords(merged);
        return merged;
      });
      if (importedSettings) {
        setSettings((prev) => {
          const merged = { ...prev, ...importedSettings };
          saveSettings(merged);
          return merged;
        });
      }
    },
    []
  );

  const handleClearAllRecords = useCallback(() => {
    const empty: RecordsMap = {};
    setRecords(empty);
    saveRecords(empty);
    setSaveHint('已清除全部紀錄');
  }, []);

  const isToday = selectedDate === todayStr;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Compact sticky top status header (<= 15% mobile viewport height) */}
      <header className="sticky top-0 z-30 bg-[#FFF9F0]/92 backdrop-blur-md border-b-2 border-[#EADBC8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[74px] sm:h-[82px] flex items-center justify-between gap-3">
          {/* Left: Mascot + Brand/Status */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <MoodMascot
              level={lightInfo.level}
              className="w-12 h-12 sm:w-14 sm:h-14 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-base sm:text-xl font-black text-[#5C4B3B] tracking-tight whitespace-nowrap truncate">
                  暖暖身心日記
                </h1>
                <span
                  data-testid="status-light-badge"
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border-2 text-xs font-bold whitespace-nowrap shrink-0 tabular-nums ${lightInfo.bgClass} ${lightInfo.borderClass} ${lightInfo.textClass}`}
                >
                  {lightInfo.label} · {checkCount} 勾
                  {currentEntry.exercised ? '（含運動 -1 抵消）' : ''}
                </span>
              </div>
              <p
                data-testid="status-message"
                className={`text-xs sm:text-sm font-bold truncate ${lightInfo.textClass}`}
              >
                <span className="sm:hidden tabular-nums">
                  {lightInfo.shortLabel} {checkCount} 勾
                  {currentEntry.exercised ? '（運動-1）' : ''} ·{' '}
                </span>
                {lightInfo.message}
              </p>
            </div>
          </div>

          {/* Right: Sync + Settings Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleBidirectionalSync()}
              aria-label="立即雙向同步"
              title={`跨裝置雙向同步（${SYNC_STATUS_LABELS[syncStatus]}）`}
              className="btn-bouncy choice-lip min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 py-2 rounded-2xl bg-[#DCEFFA] border-2 border-[#8DC9EA] hover:bg-[#CBE6F7] text-[#235F80] font-bold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">立即雙向同步</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="設定"
              className="btn-bouncy choice-lip min-h-[44px] px-3 sm:px-4 py-2 rounded-2xl bg-[#FFFDFA] border-2 border-[#DEC9B1] hover:border-[#C9AC8E] text-[#5C4B3B] font-bold text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span>設定</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Auto-upload notification banner */}
        {autoBanner && (
          <div
            role="status"
            className="animate-pop-in rounded-2xl bg-[#E8F8F0] border-2 border-[#96DAB8] px-4 py-3 flex items-center justify-between gap-3 text-sm font-bold text-[#236B4A]"
          >
            <span>{autoBanner}</span>
            <button
              type="button"
              onClick={() => setAutoBanner(null)}
              className="btn-bouncy px-2.5 py-1 rounded-lg bg-[#FFFDFA] text-[#236B4A] text-xs whitespace-nowrap shrink-0"
            >
              知道了
            </button>
          </div>
        )}

        {/* Date Picker & Quick 7-Day Strip */}
        <section className="storybook-card p-4 sm:p-5 space-y-3.5" aria-label="日期選擇">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                aria-label="前一天"
                onClick={() => setSelectedDate((d) => shiftDateString(d, -1))}
                className="btn-bouncy choice-lip min-h-[44px] min-w-[44px] rounded-xl bg-[#FAF4EC] border-2 border-[#E5D3BC] hover:bg-[#F3E7D8] text-[#5C4B3B] flex items-center justify-center shrink-0"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="min-w-0 px-1">
                <p className="text-base sm:text-lg font-black text-[#5C4B3B] leading-tight whitespace-nowrap">
                  {formatChineseDate(selectedDate)}
                </p>
                <p className="text-xs text-[#7E6B58] mt-0.5 tabular-nums">
                  {isToday ? '今天' : '補記日期'} · {saveHint} ·{' '}
                  <span
                    data-testid="header-sync-status"
                    className={
                      syncStatus === 'synced'
                        ? 'text-[#236B4A] font-bold'
                        : syncStatus === 'offline'
                          ? 'text-[#964912] font-bold'
                          : syncStatus === 'syncing'
                            ? 'text-[#235F80] font-bold'
                            : 'text-[#7E6B58]'
                    }
                  >
                    {SYNC_STATUS_LABELS[syncStatus]}
                  </span>
                </p>
              </div>

              <button
                type="button"
                aria-label="後一天"
                onClick={() => setSelectedDate((d) => shiftDateString(d, 1))}
                className="btn-bouncy choice-lip min-h-[44px] min-w-[44px] rounded-xl bg-[#FAF4EC] border-2 border-[#E5D3BC] hover:bg-[#F3E7D8] text-[#5C4B3B] flex items-center justify-center shrink-0"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="選擇紀錄日期"
                value={selectedDate}
                onChange={(e) => {
                  if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                    setSelectedDate(e.target.value);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#FAF4EC] border-2 border-[#E5D3BC] px-3 py-1.5 text-sm font-bold text-[#5C4B3B] tabular-nums focus:bg-[#FFFDFA] focus:border-[#75B9DE] focus:outline-none"
              />
              {!isToday && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="btn-bouncy choice-lip min-h-[44px] px-3.5 py-2 rounded-xl bg-[#DCEFFA] border-2 border-[#9AD3F0] text-[#235F80] text-sm font-bold whitespace-nowrap shrink-0"
                >
                  回到今天
                </button>
              )}
            </div>
          </div>

          {/* 7-day quick selector */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {quickDates.map((dateStr) => {
              const entry = records[dateStr];
              const count = entry ? calculateCheckCount(entry) : null;
              const info = count !== null ? getLightInfo(count) : null;
              const active = dateStr === selectedDate;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  aria-label={`${formatChineseDate(dateStr)}${count !== null ? `，${count} 勾` : '，未紀錄'}`}
                  aria-current={active ? 'date' : undefined}
                  className={`btn-bouncy min-h-[58px] px-1 py-1.5 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 tabular-nums ${
                    active
                      ? 'bg-[#5C4B3B] border-[#4A3B2D] text-[#FFF9F0] shadow-[0_3px_0_rgba(74,59,45,0.35)]'
                      : 'bg-[#FAF4EC] border-[#EAE0D2] text-[#5C4B3B] hover:border-[#D4BE9F]'
                  }`}
                >
                  <span className="text-[11px] opacity-80 whitespace-nowrap">
                    {dateStr === todayStr ? '今天' : getWeekdayLabel(dateStr)}
                  </span>
                  <span className="text-sm font-black leading-none">
                    {Number(dateStr.slice(8, 10))}
                  </span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full mt-0.5 border ${
                      info
                        ? 'border-white/70'
                        : active
                          ? 'bg-transparent border-[#FFF9F0]/40'
                          : 'bg-transparent border-[#CDB9A2]'
                    }`}
                    style={info ? { backgroundColor: info.accentHex } : undefined}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Main 2-column desktop layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(420px,0.95fr)] gap-5 items-start">
          {/* Left column: Daily Check-in Form */}
          <DailyForm entry={currentEntry} onChange={handleEntryChange} />

          {/* Right column: Trend Chart & Weekly Markdown Report */}
          <div className="min-w-0 space-y-5 lg:sticky lg:top-[102px]">
            <TrendChartCard
              records={records}
              endDate={reportEndDate}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />

            {/* Weekly Report Card */}
            <section className="storybook-card p-5 sm:p-6 space-y-4" aria-labelledby="report-heading">
              <div>
                <h2 id="report-heading" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
                  每週 Markdown 報表
                </h2>
                <p className="text-xs sm:text-sm text-[#7E6B58] mt-0.5 tabular-nums">
                  {weeklyReport.startDate} 至 {weeklyReport.endDate} · 已紀錄 {weeklyReport.stats.recordedDays} 天
                </p>
              </div>

              {/* Compact summary grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 text-sm tabular-nums">
                <div className="rounded-2xl bg-[#EBF7FD] px-3.5 py-2.5">
                  <p className="text-xs text-[#235F80]">淺藍 / 綠燈天數</p>
                  <p className="text-lg font-black text-[#235F80]">
                    {weeklyReport.stats.lightCounts.calm + weeklyReport.stats.lightCounts.green} 天
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FFF0E2] px-3.5 py-2.5">
                  <p className="text-xs text-[#964912]">橘 / 紅燈天數</p>
                  <p className="text-lg font-black text-[#964912]">
                    {weeklyReport.stats.lightCounts.orange + weeklyReport.stats.lightCounts.red} 天
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F5EBDE] px-3.5 py-2.5">
                  <p className="text-xs text-[#7E6B58]">平均睡眠時數</p>
                  <p className="text-lg font-black text-[#5C4B3B]">
                    {weeklyReport.stats.avgSleepHours !== null
                      ? `${weeklyReport.stats.avgSleepHours} 小時`
                      : '尚無資料'}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FFEBF0] px-3.5 py-2.5">
                  <p className="text-xs text-[#942B49]">最高異常勾數</p>
                  <p className="text-lg font-black text-[#942B49]">
                    {weeklyReport.stats.recordedDays > 0
                      ? `${weeklyReport.stats.maxChecks} 勾`
                      : '尚無資料'}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setUploadNotice(null);
                    setPreviewOpen(true);
                  }}
                  className="btn-bouncy choice-lip w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#FFF0C2] border-2 border-[#E6C56B] text-[#6B5215] font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  預覽與複製 Markdown
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadWeekly}
                    className="btn-bouncy choice-lip min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#DCEFFA] border-2 border-[#8DC9EA] text-[#235F80] font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    下載 .md 檔案
                  </button>

                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => void handleUploadWeekly(false)}
                    className="btn-bouncy choice-lip min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#B8E6D0] border-2 border-[#76C9A2] text-[#1E5C3E] font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
                  >
                    <CloudUpload className="w-4 h-4" aria-hidden="true" />
                    {uploading ? '上傳中……' : '上傳至 Google 雲端硬碟'}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void handleSyncCloud()}
                  className="btn-bouncy w-full min-h-[42px] px-4 py-2 rounded-2xl bg-[#FAF4EC] border border-[#E5D3BC] hover:bg-[#F2E7D8] text-[#5C4B3B] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  {syncing ? '拉取雲端狀態中……' : '拉取雲端狀態／同步紀錄'}
                </button>
              </div>

              {uploadNotice && !previewOpen && (
                <p
                  role="status"
                  className={`text-sm font-bold px-3.5 py-2.5 rounded-xl ${
                    uploadNotice.ok
                      ? 'bg-[#E8F8F0] text-[#236B4A] border border-[#96DAB8]'
                      : 'bg-[#FFEBF0] text-[#942B49] border border-[#F2A3B8]'
                  }`}
                >
                  {uploadNotice.message}
                </p>
              )}
            </section>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 text-center text-xs text-[#9C8269]">
        暖暖身心日記 · 資料僅儲存在您的裝置瀏覽器中，需要幫忙時隨時可以撥打台灣安心專線 1925
      </footer>

      <MarkdownPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        filename={weeklyReport.filename}
        content={weeklyReport.content}
        stats={weeklyReport.stats}
        startDate={weeklyReport.startDate}
        endDate={weeklyReport.endDate}
        onDownload={handleDownloadWeekly}
        onUpload={() => void handleUploadWeekly(false)}
        uploading={uploading}
        uploadNotice={uploadNotice}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        records={records}
        onImportBackup={handleImportBackup}
        onClearAllRecords={handleClearAllRecords}
        onSyncCloud={handleSyncCloud}
        onBidirectionalSync={handleBidirectionalSync}
        syncing={syncing}
        syncStatus={syncStatus}
      />
    </div>
  );
}
