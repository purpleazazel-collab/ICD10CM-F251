import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudUpload,
  Download,
  FileJson,
  FileText,
  Settings,
  Upload,
} from 'lucide-react';
import {
  AppSettings,
  DailyEntry,
  RecordsMap,
  SyncDebugInfo,
  SyncMode,
  buildWeeklyReport,
  calculateCheckCount,
  canUploadRecords,
  createEmptyEntry,
  formatChineseDate,
  getDateRangeEndingAt,
  getLightInfo,
  getLocalDateString,
  getSundayKey,
  getWeekdayLabel,
  isEntryBlank,
  maybeAutoUploadWeeklyReport,
  mergeRecordsByDate,
  mergeRecordsWithForceOverwrite,
  normalizeDateKey,
  normalizeEntry,
  normalizeRecordsMap,
  shiftDateString,
  validateBackupPayload,
  validateCloudDownloadRecords,
} from './utils/wellness';
import {
  STORAGE_KEY,
  downloadTextFile,
  fetchCloudRecordsFromGas,
  getEffectiveGasUrl,
  loadRecords,
  loadSettings,
  pushSingleRecordToGas,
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
import { ConfirmOverwriteModal } from './components/ConfirmOverwriteModal';

const SYNC_STATUS_LABELS: Record<SyncStatus, string> = {
  idle: '尚未同步',
  downloading: '讀取雲端中',
  uploading: '上傳雲端中',
  synced: '已同步',
  offline: '已保留本機資料',
};

export default function App() {
  const todayStr = useMemo(() => getLocalDateString(), []);
  const [records, setRecords] = useState<RecordsMap>(() => loadRecords());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeDateRaw, setActiveDateRaw] = useState<string>(todayStr);
  const [saveHint, setSaveHint] = useState<string>('已自動儲存於本機');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    loadSettings().lastSyncedAt ? 'synced' : 'idle'
  );
  const [syncBanner, setSyncBanner] = useState<{ ok: boolean; message: string } | null>(null);
  const [uploadNotice, setUploadNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [autoBanner, setAutoBanner] = useState<string | null>(null);
  const [dirtyDates, setDirtyDates] = useState<Record<string, true>>({});
  const [overwriteTarget, setOverwriteTarget] = useState<DailyEntry | null>(null);
  const [formRevision, setFormRevision] = useState(0);
  const [showDebug, setShowDebug] = useState(false);
  const [debugInfo, setDebugInfo] = useState<SyncDebugInfo | null>(() => {
    const initial = loadRecords();
    const entry = initial[todayStr];
    return {
      source: 'init_load',
      timestamp: new Date().toISOString(),
      storageKey: STORAGE_KEY,
      activeDate: todayStr,
      totalCount: Object.keys(initial).length,
      activeEntryExists: Boolean(entry),
      activeMood: entry?.mood ?? null,
      activeMoodHeadacheImpact: Boolean(entry?.moodHeadacheImpact),
      activeCheckCount: entry ? calculateCheckCount(entry) : null,
      note: '已從單一資料來源載入本機紀錄',
    };
  });

  const autoUploadTriggeredRef = useRef(false);
  const recordsRef = useRef<RecordsMap>(records);
  recordsRef.current = records;
  const headerImportInputRef = useRef<HTMLInputElement | null>(null);

  const activeDate = useMemo(
    () => normalizeDateKey(activeDateRaw) || todayStr,
    [activeDateRaw, todayStr]
  );

  const setActiveDate = useCallback(
    (next: string | ((prev: string) => string)) => {
      setActiveDateRaw((prev) => {
        const currentNorm = normalizeDateKey(prev) || todayStr;
        const rawValue = typeof next === 'function' ? next(currentNorm) : next;
        return normalizeDateKey(rawValue) || currentNorm;
      });
    },
    [todayStr]
  );

  const currentEntry: DailyEntry = useMemo(
    () =>
      records[activeDate]
        ? normalizeEntry({ ...records[activeDate], date: activeDate })
        : createEmptyEntry(activeDate),
    [records, activeDate]
  );

  const checkCount = useMemo(() => calculateCheckCount(currentEntry), [currentEntry]);
  const lightInfo = useMemo(() => getLightInfo(checkCount), [checkCount]);

  // Weekly report covers the most recent 7 days ending today (or activeDate if viewing ahead)
  const reportEndDate = activeDate > todayStr ? activeDate : todayStr;
  const weeklyReport = useMemo(
    () => buildWeeklyReport(records, reportEndDate),
    [records, reportEndDate]
  );

  const quickDates = useMemo(
    () => getDateRangeEndingAt(todayStr, 7),
    [todayStr]
  );

  /**
   * 單一資料更新入口：所有儲存、下載、覆蓋、匯入皆經過這裡，
   * 保證 localStorage (STORAGE_KEY)、recordsRef、React state、表單與除錯資訊一致。
   */
  const onRecordsUpdated = useCallback(
    (
      nextRecords: RecordsMap,
      meta: {
        source: string;
        targetDate?: string | null;
        forceRemount?: boolean;
        httpStatus?: number | null;
        action?: string | null;
        mode?: SyncMode | null;
        forceOverwriteDates?: string[];
        note?: string;
      }
    ): RecordsMap => {
      const normalized = normalizeRecordsMap(nextRecords);
      recordsRef.current = normalized;
      saveRecords(normalized);
      setRecords(normalized);
      if (meta.forceRemount) {
        setFormRevision((r) => r + 1);
      }

      const inspectDate = normalizeDateKey(meta.targetDate ?? activeDate) || activeDate;
      const inspectedEntry = normalized[inspectDate];
      setDebugInfo({
        source: meta.source,
        timestamp: new Date().toISOString(),
        storageKey: STORAGE_KEY,
        activeDate: inspectDate,
        totalCount: Object.keys(normalized).length,
        activeEntryExists: Boolean(inspectedEntry),
        activeMood: inspectedEntry?.mood ?? null,
        activeMoodHeadacheImpact: Boolean(inspectedEntry?.moodHeadacheImpact),
        activeCheckCount: inspectedEntry ? calculateCheckCount(inspectedEntry) : null,
        httpStatus: meta.httpStatus ?? null,
        action: meta.action ?? null,
        mode: meta.mode ?? null,
        targetDate: meta.targetDate ?? null,
        forceOverwriteDates: meta.forceOverwriteDates ?? [],
        note: meta.note,
      });

      return normalized;
    },
    [activeDate]
  );

  // Persist form changes with normalized YYYY-MM-DD key and track dirty state
  const handleEntryChange = useCallback(
    (next: DailyEntry) => {
      const targetKey = normalizeDateKey(next.date);
      if (!targetKey) return;
      const stamped: DailyEntry = normalizeEntry({
        ...next,
        date: targetKey,
        updatedAt: new Date().toISOString(),
      });
      const updated = { ...recordsRef.current, [targetKey]: stamped };
      onRecordsUpdated(updated, {
        source: 'local_edit',
        targetDate: targetKey,
        forceRemount: false,
        note: '表單欄位已即時儲存至本機',
      });
      setDirtyDates((prev) => ({ ...prev, [targetKey]: true }));
      setSaveHint('已自動儲存於本機');
    },
    [onRecordsUpdated]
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

  // Safe single-direction Download from GAS (?action=get_records&t=...) with strict anti-wipe guards
  const handleDownloadCloud = useCallback(
    async (overrideUrl?: string, overrideToken?: string): Promise<{ ok: boolean; message: string }> => {
      const targetUrl = overrideUrl ?? settings.gasWebAppUrl;
      const targetToken = overrideToken ?? settings.gasToken;

      setSyncing(true);
      setSyncStatus('downloading');
      setSyncBanner(null);

      const pullRes = await fetchCloudRecordsFromGas(targetUrl, targetToken);
      const checked = validateCloudDownloadRecords(recordsRef.current, pullRes);
      setSyncing(false);

      if (!checked.ok || !checked.merged) {
        setSyncStatus('offline');
        setDebugInfo((prev) => ({
          source: 'cloud_download_blocked',
          timestamp: new Date().toISOString(),
          storageKey: STORAGE_KEY,
          activeDate,
          totalCount: Object.keys(recordsRef.current).length,
          activeEntryExists: Boolean(recordsRef.current[activeDate]),
          activeMood: recordsRef.current[activeDate]?.mood ?? null,
          activeMoodHeadacheImpact: Boolean(recordsRef.current[activeDate]?.moodHeadacheImpact),
          activeCheckCount: recordsRef.current[activeDate]
            ? calculateCheckCount(recordsRef.current[activeDate])
            : null,
          httpStatus: pullRes.httpStatus ?? null,
          action: 'get_records',
          note: checked.message || prev?.note,
        }));
        const err = { ok: false, message: checked.message };
        setSyncBanner(err);
        return err;
      }

      onRecordsUpdated(checked.merged, {
        source: 'cloud_download',
        targetDate: activeDate,
        forceRemount: true,
        httpStatus: pullRes.httpStatus ?? 200,
        action: 'get_records',
        note: checked.message,
      });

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

      const okResult = { ok: true, message: checked.message };
      setSyncBanner(okResult);
      return okResult;
    },
    [settings.gasWebAppUrl, settings.gasToken, activeDate, onRecordsUpdated]
  );

  // Safe single-direction Upload (full date-level merge via action: "sync_records")
  const handleUploadCloud = useCallback(
    async (overrideUrl?: string, overrideToken?: string): Promise<{ ok: boolean; message: string }> => {
      const uploadGuard = canUploadRecords(recordsRef.current);
      if (!uploadGuard.ok) {
        const blocked = { ok: false, message: uploadGuard.message };
        setSyncBanner(blocked);
        return blocked;
      }

      const targetUrl = overrideUrl ?? settings.gasWebAppUrl;
      const targetToken = overrideToken ?? settings.gasToken;

      setSyncing(true);
      setSyncStatus('uploading');
      setSyncBanner(null);

      // 上傳前先讀取雲端現有紀錄，確認端點正確且按 YYYY-MM-DD 單位合併
      const preRead = await fetchCloudRecordsFromGas(targetUrl, targetToken);
      if (!preRead.ok) {
        setSyncing(false);
        setSyncStatus('offline');
        const err = {
          ok: false,
          message: `上傳前讀取失敗，已中止上傳並保留本機資料：${preRead.message ?? '格式異常'}`,
        };
        setSyncBanner(err);
        return err;
      }

      const remoteBefore = preRead.records ?? {};
      const payloadToPush =
        Object.keys(remoteBefore).length > 0
          ? mergeRecordsByDate(recordsRef.current, remoteBefore).merged
          : recordsRef.current;

      const res = await pushSyncRecordsToGas(targetUrl, payloadToPush, targetToken, {
        mode: 'full',
        targetDate: null,
        forceOverwriteDates: [],
      });
      setSyncing(false);

      if (!res.ok) {
        setSyncStatus('offline');
        const err = { ok: false, message: res.message ?? '上傳失敗，資料已安全保留於本機。' };
        setSyncBanner(err);
        return err;
      }

      if (res.isWeeklyReportResponse) {
        setSyncStatus('synced');
        const infoResult = {
          ok: true,
          message: res.message ?? '已收到雲端回應，已保留本機紀錄未被覆蓋。',
        };
        setSyncBanner(infoResult);
        return infoResult;
      }

      const merged =
        res.records && Object.keys(res.records).length > 0
          ? mergeRecordsByDate(payloadToPush, res.records).merged
          : payloadToPush;
      onRecordsUpdated(merged, {
        source: 'cloud_upload_full',
        targetDate: activeDate,
        forceRemount: true,
        httpStatus: res.httpStatus ?? 200,
        action: 'sync_records',
        mode: 'full',
        forceOverwriteDates: [],
        note: `已按日期合併並同步 ${Object.keys(merged).length} 天紀錄`,
      });
      setDirtyDates({});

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

      const okResult = {
        ok: true,
        message:
          res.message ??
          `已安全上傳並按日期合併 ${Object.keys(merged).length} 天紀錄（雲端其他日期已完整保留）。`,
      };
      setSyncBanner(okResult);
      return okResult;
    },
    [settings.gasWebAppUrl, settings.gasToken, activeDate, onRecordsUpdated]
  );

  // Single-date upload / overwrite flow with explicit mode, targetDate, forceOverwriteDates & blank-form guard
  const handleUpsertSingleDate = useCallback(
    async (targetEntry: DailyEntry, overwrite: boolean): Promise<{ ok: boolean; message: string }> => {
      const targetKey = normalizeDateKey(targetEntry.date);
      if (!targetKey) {
        const badDate = { ok: false, message: '日期格式不正確（需為 YYYY-MM-DD），已中止上傳。' };
        setSyncBanner(badDate);
        return badDate;
      }

      // 空值防呆：禁止用完全空白的表單覆蓋原本已有內容的紀錄
      const existingLocal = recordsRef.current[targetKey];
      if (isEntryBlank(targetEntry) && existingLocal && !isEntryBlank(existingLocal)) {
        const blocked = {
          ok: false,
          message: `目前 ${targetKey} 表單的勾選與備註皆為空白，為防止洗白原本紀錄已攔截覆蓋上傳。`,
        };
        setSyncBanner(blocked);
        return blocked;
      }

      const stamped: DailyEntry = normalizeEntry({
        ...targetEntry,
        date: targetKey,
        updatedAt: new Date().toISOString(),
      });
      const mode: SyncMode = overwrite ? 'overwrite_past' : 'single_today';
      const forceOverwriteDates = overwrite ? [targetKey] : [];

      setSyncing(true);
      setSyncStatus('uploading');
      setSyncBanner(null);

      // 上傳前先讀取雲端現有紀錄，確認端點正確且不覆蓋其他日期
      const preRead = await fetchCloudRecordsFromGas(settings.gasWebAppUrl, settings.gasToken);
      if (!preRead.ok) {
        setSyncing(false);
        setSyncStatus('offline');
        const err = {
          ok: false,
          message: `上傳前讀取失敗，已中止上傳並保留本機資料：${preRead.message ?? '格式異常'}`,
        };
        setSyncBanner(err);
        return err;
      }

      // 若雲端原本已有該日非空內容，且送出的表單卻是空的，也攔截防止洗白雲端
      const existingRemote = preRead.records?.[targetKey];
      if (isEntryBlank(stamped) && existingRemote && !isEntryBlank(existingRemote)) {
        setSyncing(false);
        setSyncStatus('offline');
        const blocked = {
          ok: false,
          message: `雲端 ${targetKey} 已有紀錄內容，但目前表單為空白，已攔截覆蓋上傳以防資料遺失。`,
        };
        setSyncBanner(blocked);
        return blocked;
      }

      const res = await pushSingleRecordToGas(
        settings.gasWebAppUrl,
        stamped,
        settings.gasToken,
        overwrite,
        preRead.records ?? {}
      );
      setSyncing(false);

      if (!res.ok) {
        setSyncStatus('offline');
        const err = {
          ok: false,
          message: res.message ?? '單日上傳失敗，內容仍安全儲存在本機。',
        };
        setSyncBanner(err);
        return err;
      }

      if (res.isWeeklyReportResponse) {
        setSyncStatus('synced');
        const infoResult = {
          ok: true,
          message: res.message ?? '已收到雲端回應，已保留本機紀錄未被覆蓋。',
        };
        setSyncBanner(infoResult);
        return infoResult;
      }

      // 以 forceOverwriteDates 合併，並用伺服器回傳 records 強制同步 localStorage 與表單畫面
      const localWithTarget = { ...recordsRef.current, [targetKey]: stamped };
      let nextRecords = mergeRecordsWithForceOverwrite(
        localWithTarget,
        preRead.records ?? {},
        forceOverwriteDates
      ).merged;

      if (res.records && Object.keys(res.records).length > 0) {
        nextRecords = mergeRecordsWithForceOverwrite(
          nextRecords,
          res.records,
          []
        ).merged;
        const serverTarget = res.records[targetKey];
        if (serverTarget && !isEntryBlank(serverTarget)) {
          nextRecords[targetKey] = normalizeEntry({ ...serverTarget, date: targetKey });
        } else if (!isEntryBlank(stamped)) {
          // 防呆：若伺服器回傳該日異常為空，仍保留剛剛實際上傳的非空 stamped
          nextRecords[targetKey] = stamped;
        }
      }

      onRecordsUpdated(nextRecords, {
        source: overwrite ? 'cloud_overwrite_past' : 'cloud_upload_today',
        targetDate: targetKey,
        forceRemount: true,
        httpStatus: res.httpStatus ?? 200,
        action: 'sync_records',
        mode,
        forceOverwriteDates,
        note: overwrite
          ? `已覆蓋雲端 ${targetKey} 並重新同步表單`
          : `已僅上傳當日 ${targetKey} 並重新同步表單`,
      });
      setDirtyDates((prev) => {
        const copy = { ...prev };
        delete copy[targetKey];
        return copy;
      });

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

      const okResult = {
        ok: true,
        message:
          res.message ??
          (overwrite
            ? `已覆蓋雲端 ${targetKey} 的紀錄，其他日期皆完整保留並已重新載入畫面。`
            : `已僅上傳當日（${targetKey}）內容至雲端合併並已重新載入畫面！`),
      };
      setSyncBanner(okResult);
      return okResult;
    },
    [settings.gasWebAppUrl, settings.gasToken, onRecordsUpdated]
  );

  // Auto-trigger weekly Markdown report upload using fixed Asia/Taipei Sunday period key
  useEffect(() => {
    if (autoUploadTriggeredRef.current) return;
    if (!settings.autoUploadWeekly || !getEffectiveGasUrl(settings.gasWebAppUrl)) return;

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
      const { merged } = mergeRecordsByDate(recordsRef.current, importedRecords);
      onRecordsUpdated(merged, {
        source: 'json_import',
        targetDate: activeDate,
        forceRemount: true,
        note: `已匯入 ${Object.keys(importedRecords).length} 天 JSON 紀錄並按日期合併`,
      });
      if (importedSettings) {
        setSettings((prev) => {
          const next = { ...prev, ...importedSettings };
          saveSettings(next);
          return next;
        });
      }
    },
    [activeDate, onRecordsUpdated]
  );

  // Independent header "匯入 JSON" handler — never checks GAS URL
  const handleHeaderImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const result = validateBackupPayload(parsed);
      if (!result.valid || !result.records) {
        setSyncBanner({ ok: false, message: result.error ?? '無法匯入此 JSON 檔案。' });
        return;
      }
      handleImportBackup(result.records, result.settings);
      setSyncBanner({
        ok: true,
        message: `已成功匯入 ${result.count} 天的紀錄並更新畫面！（無需設定 GAS 網址）`,
      });
    } catch {
      setSyncBanner({
        ok: false,
        message: '檔案不是有效的 JSON 格式，請重新確認。',
      });
    }
  };

  const handleClearAllRecords = useCallback(() => {
    onRecordsUpdated({}, {
      source: 'clear_all',
      targetDate: activeDate,
      forceRemount: true,
      note: '已清除本機全部紀錄',
    });
    setDirtyDates({});
    setSaveHint('已清除全部紀錄');
  }, [activeDate, onRecordsUpdated]);

  const isToday = activeDate === todayStr;
  const isPastDate = activeDate < todayStr;
  const isCurrentDirty = Boolean(dirtyDates[activeDate]);
  const localRecordCount = Object.keys(records).length;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Compact sticky top status header (<= 15% mobile viewport height) */}
      <header className="sticky top-0 z-30 bg-[#FFF9F0]/92 backdrop-blur-md border-b-2 border-[#EADBC8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[74px] sm:h-[82px] flex items-center justify-between gap-2.5 sm:gap-3">
          {/* Left: Mascot + Brand/Status */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <MoodMascot
              level={lightInfo.level}
              className="w-11 h-11 sm:w-14 sm:h-14 shrink-0"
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

          {/* Right: Exactly 3 independent action buttons — 下載、上傳、匯入 JSON */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <input
              ref={headerImportInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleHeaderImportFile(e)}
              className="sr-only"
              aria-hidden="true"
              tabIndex={-1}
              data-testid="header-import-json-input"
            />

            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleDownloadCloud()}
              aria-label="下載"
              title="下載（從雲端讀取 mind_tracker_records.json）"
              data-testid="btn-header-download"
              className="btn-bouncy choice-lip min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 py-2 rounded-2xl bg-[#DCEFFA] border-2 border-[#8DC9EA] hover:bg-[#CBE6F7] text-[#235F80] font-bold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Download
                className={`w-4 h-4 ${syncStatus === 'downloading' ? 'animate-pulse' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">下載</span>
            </button>

            <button
              type="button"
              disabled={syncing || localRecordCount === 0}
              onClick={() => void handleUploadCloud()}
              aria-label="上傳"
              title={
                localRecordCount === 0
                  ? '目前無任何資料可上傳'
                  : '上傳（按日期合併至雲端 mind_tracker_records.json）'
              }
              data-testid="btn-header-upload"
              className="btn-bouncy choice-lip min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 py-2 rounded-2xl bg-[#B8E6D0] border-2 border-[#76C9A2] hover:bg-[#A6DFC4] text-[#1E5C3E] font-bold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Upload
                className={`w-4 h-4 ${syncStatus === 'uploading' ? 'animate-pulse' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">上傳</span>
            </button>

            <button
              type="button"
              onClick={() => headerImportInputRef.current?.click()}
              aria-label="匯入 JSON"
              title="匯入 JSON 備份（不需設定 GAS 網址）"
              data-testid="btn-header-import-json"
              className="btn-bouncy choice-lip min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 py-2 rounded-2xl bg-[#FFF0C2] border-2 border-[#E6C56B] hover:bg-[#FDE7A6] text-[#6B5215] font-bold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileJson className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">匯入 JSON</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Explicit cloud Download/Upload/Import result banner (including anti-wipe errors) */}
        {syncBanner && (
          <div
            role={syncBanner.ok ? 'status' : 'alert'}
            data-testid="sync-feedback-banner"
            className={`animate-pop-in rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-3 text-sm font-bold ${
              syncBanner.ok
                ? 'bg-[#E8F8F0] border-[#96DAB8] text-[#236B4A]'
                : 'bg-[#FFEBF0] border-[#F2A3B8] text-[#942B49]'
            }`}
          >
            <span className="min-w-0 break-words">{syncBanner.message}</span>
            <button
              type="button"
              onClick={() => setSyncBanner(null)}
              className={`btn-bouncy px-2.5 py-1 rounded-lg bg-[#FFFDFA] text-xs whitespace-nowrap shrink-0 ${
                syncBanner.ok ? 'text-[#236B4A]' : 'text-[#942B49]'
              }`}
            >
              關閉
            </button>
          </div>
        )}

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
                onClick={() => setActiveDate((d) => shiftDateString(d, -1))}
                className="btn-bouncy choice-lip min-h-[44px] min-w-[44px] rounded-xl bg-[#FAF4EC] border-2 border-[#E5D3BC] hover:bg-[#F3E7D8] text-[#5C4B3B] flex items-center justify-center shrink-0"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="min-w-0 px-1">
                <p className="text-base sm:text-lg font-black text-[#5C4B3B] leading-tight whitespace-nowrap">
                  {formatChineseDate(activeDate)}
                </p>
                <p className="text-xs text-[#7E6B58] mt-0.5 tabular-nums">
                  {isToday ? '今天' : '補記日期'} · {saveHint} ·{' '}
                  <span
                    data-testid="header-sync-status"
                    className={`inline-block whitespace-nowrap ${
                      syncStatus === 'synced'
                        ? 'text-[#236B4A] font-bold'
                        : syncStatus === 'offline'
                          ? 'text-[#964912] font-bold'
                          : syncStatus === 'downloading' || syncStatus === 'uploading'
                            ? 'text-[#235F80] font-bold'
                            : 'text-[#7E6B58]'
                    }`}
                  >
                    {SYNC_STATUS_LABELS[syncStatus]}
                  </span>
                </p>
              </div>

              <button
                type="button"
                aria-label="後一天"
                onClick={() => setActiveDate((d) => shiftDateString(d, 1))}
                className="btn-bouncy choice-lip min-h-[44px] min-w-[44px] rounded-xl bg-[#FAF4EC] border-2 border-[#E5D3BC] hover:bg-[#F3E7D8] text-[#5C4B3B] flex items-center justify-center shrink-0"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="選擇紀錄日期"
                value={activeDate}
                onChange={(e) => {
                  const normalized = normalizeDateKey(e.target.value);
                  if (normalized) {
                    setActiveDate(normalized);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#FAF4EC] border-2 border-[#E5D3BC] px-3 py-1.5 text-sm font-bold text-[#5C4B3B] tabular-nums focus:bg-[#FFFDFA] focus:border-[#75B9DE] focus:outline-none"
              />
              {!isToday && (
                <button
                  type="button"
                  onClick={() => setActiveDate(todayStr)}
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
              const active = dateStr === activeDate;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setActiveDate(dateStr)}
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

        {/* Dynamic prompt bar after editing: today vs past date */}
        {isCurrentDirty && isToday && (
          <div
            data-testid="today-upload-prompt"
            className="animate-pop-in rounded-2xl bg-[#E8F8F0] border-2 border-[#84CAA7] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-black text-[#1E5C3E]">
                今日紀錄已儲存於本機
              </p>
              <p className="text-xs text-[#236B4A] mt-0.5">
                只會將今天（{activeDate}）合併至雲端，不影響其他日期紀錄
              </p>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleUpsertSingleDate(currentEntry, false)}
              data-testid="btn-upload-today-only"
              className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#B8E6D0] border-2 border-[#5BB68B] text-[#1E5C3E] font-black text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
              {syncStatus === 'uploading' ? '上傳中……' : '僅上傳當日內容'}
            </button>
          </div>
        )}

        {isCurrentDirty && isPastDate && (
          <div
            data-testid="past-overwrite-prompt"
            className="animate-pop-in rounded-2xl bg-[#FFF0E2] border-2 border-[#E69B5C] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle
                className="w-5 h-5 text-[#B0561B] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-black text-[#964912]">
                  您剛修改了歷史紀錄（{activeDate}）
                </p>
                <p className="text-xs text-[#7D3A0C] mt-0.5">
                  上傳前會先顯示二次確認視窗，只覆蓋這一天、保留雲端其他日期
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={() => setOverwriteTarget(currentEntry)}
              data-testid="btn-overwrite-past-date"
              className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#FFD3B0] border-2 border-[#E08944] text-[#7D3A0C] font-black text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              上傳並覆蓋舊檔案
            </button>
          </div>
        )}

        {/* Main 2-column desktop layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(420px,0.95fr)] gap-5 items-start">
          {/* Left column: Daily Check-in Form (forced remount on activeDate or cloud sync revision) */}
          <DailyForm
            key={`${activeDate}-${formRevision}`}
            entry={currentEntry}
            onChange={handleEntryChange}
          />

          {/* Right column: Trend Chart & Weekly Markdown Report */}
          <div className="min-w-0 space-y-5 lg:sticky lg:top-[102px]">
            <TrendChartCard
              records={records}
              endDate={reportEndDate}
              selectedDate={activeDate}
              onSelectDate={setActiveDate}
            />

            {/* Weekly Report Card */}
            <section className="storybook-card p-5 sm:p-6 space-y-4" aria-labelledby="report-heading">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 id="report-heading" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
                    每週 Markdown 報表
                  </h2>
                  <p className="text-xs sm:text-sm text-[#7E6B58] mt-0.5 tabular-nums">
                    {weeklyReport.startDate} 至 {weeklyReport.endDate} · 已紀錄 {weeklyReport.stats.recordedDays} 天
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="開啟設定"
                  data-testid="btn-open-settings"
                  className="btn-bouncy choice-lip min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FFFDFA] border-2 border-[#DEC9B1] hover:border-[#C9AC8E] text-[#5C4B3B] font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  設定
                </button>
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

      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-3 text-center text-xs text-[#9C8269]">
        <p>暖暖身心日記 · 資料僅儲存在您的裝置瀏覽器中，需要幫忙時隨時可以撥打台灣安心專線 1925</p>

        {/* Collapsible lightweight sync/save debug inspector (off by default) */}
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="underline underline-offset-2 hover:text-[#5C4B3B] font-bold"
            >
              雲端與備份設定
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setShowDebug((v) => !v)}
              aria-expanded={showDebug}
              data-testid="toggle-debug-info"
              className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-[#5C4B3B] font-bold"
            >
              同步／儲存除錯資訊
              {showDebug ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {showDebug && debugInfo && (
            <pre
              data-testid="debug-info-panel"
              className="w-full max-w-2xl text-left text-[11px] leading-relaxed font-mono bg-[#FAF4EC] border border-[#E5D3BC] text-[#5C4B3B] rounded-2xl p-3.5 overflow-x-auto"
            >
              {JSON.stringify(
                {
                  ...debugInfo,
                  currentActiveDate: activeDate,
                  currentRecordExists: Boolean(records[activeDate]),
                  formRevision,
                },
                null,
                2
              )}
            </pre>
          )}
        </div>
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

      <ConfirmOverwriteModal
        open={Boolean(overwriteTarget)}
        entry={overwriteTarget}
        submitting={syncStatus === 'uploading'}
        onCancel={() => setOverwriteTarget(null)}
        onConfirm={() => {
          if (!overwriteTarget) return;
          const target = overwriteTarget;
          void handleUpsertSingleDate(target, true).then(() => {
            setOverwriteTarget(null);
          });
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        records={records}
        onImportBackup={handleImportBackup}
        onClearAllRecords={handleClearAllRecords}
        onDownloadCloud={handleDownloadCloud}
        onUploadCloud={handleUploadCloud}
        syncing={syncing}
        syncStatus={syncStatus}
      />
    </div>
  );
}
