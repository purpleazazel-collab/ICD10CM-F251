import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AppSettings,
  RecordsMap,
  isPlaceholderGasUrl,
  maskGasUrl,
  validateBackupPayload,
} from '../utils/wellness';
import {
  APPS_SCRIPT_SAMPLE,
  DEFAULT_GAS_URL,
  downloadTextFile,
} from '../utils/storage';

export type SyncStatus = 'idle' | 'downloading' | 'uploading' | 'synced' | 'offline';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  records: RecordsMap;
  onImportBackup: (records: RecordsMap, settings?: Partial<AppSettings>) => void;
  onClearAllRecords: () => void;
  onDownloadCloud: (overrideUrl?: string, overrideToken?: string) => Promise<{ ok: boolean; message: string }>;
  onUploadCloud: (overrideUrl?: string, overrideToken?: string) => Promise<{ ok: boolean; message: string }>;
  syncing: boolean;
  syncStatus: SyncStatus;
}

export function SettingsModal({
  open,
  onClose,
  settings,
  onSaveSettings,
  records,
  onImportBackup,
  onClearAllRecords,
  onDownloadCloud,
  onUploadCloud,
  syncing,
  syncStatus,
}: SettingsModalProps) {
  const [urlInput, setUrlInput] = useState(settings.gasWebAppUrl);
  const [tokenInput, setTokenInput] = useState(settings.gasToken);
  const [autoUpload, setAutoUpload] = useState(settings.autoUploadWeekly);
  const [revealUrl, setRevealUrl] = useState(false);
  const [revealToken, setRevealToken] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setUrlInput(settings.gasWebAppUrl);
      setTokenInput(settings.gasToken);
      setAutoUpload(settings.autoUploadWeekly);
      // Keep saved endpoint masked by default on modal open
      setRevealUrl(!settings.gasWebAppUrl);
      setRevealToken(false);
      setSavedToast(false);
      setSyncNotice(null);
      setBackupMessage(null);
      setConfirmClear(false);
    }
  }, [open, settings.gasWebAppUrl, settings.gasToken, settings.autoUploadWeekly]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = () => {
    const trimmedUrl = urlInput.trim();
    const nextSettings: AppSettings = {
      ...settings,
      gasWebAppUrl: trimmedUrl,
      gasToken: tokenInput.trim(),
      autoUploadWeekly: autoUpload,
    };
    onSaveSettings(nextSettings);
    if (trimmedUrl) {
      setRevealUrl(false);
    }
    setRevealToken(false);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleDownloadClick = async () => {
    setSyncNotice(null);
    const result = await onDownloadCloud(urlInput.trim(), tokenInput.trim());
    setSyncNotice(result);
  };

  const handleUploadClick = async () => {
    setSyncNotice(null);
    const result = await onUploadCloud(urlInput.trim(), tokenInput.trim());
    setSyncNotice(result);
  };

  const handleExportJson = () => {
    // Exclude sensitive GAS endpoint & token from exported backup files
    const payload = {
      exportedAt: new Date().toISOString(),
      app: '暖暖身心日記',
      records,
      settings: {
        autoUploadWeekly: settings.autoUploadWeekly,
        lastUploadAt: settings.lastUploadAt,
        lastUploadFilename: settings.lastUploadFilename,
        lastUploadDateKey: settings.lastUploadDateKey,
        lastSuccessPeriodKey: settings.lastSuccessPeriodKey,
        pendingPeriodKey: settings.pendingPeriodKey,
        lastFailAt: settings.lastFailAt,
        lastSyncedAt: settings.lastSyncedAt,
      },
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `暖暖身心日記_完整備份_${dateStamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    setBackupMessage({
      ok: true,
      text: `已匯出 ${Object.keys(records).length} 天紀錄（已自動排除 GAS 端點與金鑰）。`,
    });
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const result = validateBackupPayload(parsed);
      if (!result.valid || !result.records) {
        setBackupMessage({ ok: false, text: result.error ?? '無法匯入此檔案。' });
        return;
      }
      onImportBackup(result.records, result.settings);
      setBackupMessage({
        ok: true,
        text: `已成功匯入 ${result.count} 天的紀錄！`,
      });
    } catch {
      setBackupMessage({
        ok: false,
        text: '檔案不是有效的 JSON 格式，請重新確認。',
      });
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_SAMPLE);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  const formattedLastUpload = settings.lastUploadAt
    ? new Date(settings.lastUploadAt).toLocaleString('zh-TW', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '尚未上傳過';

  const formattedLastSynced = settings.lastSyncedAt
    ? new Date(settings.lastSyncedAt).toLocaleString('zh-TW', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '尚未同步';

  const syncStatusMeta: Record<
    SyncStatus,
    { label: string; className: string }
  > = {
    idle: {
      label: '尚未同步',
      className: 'bg-[#F5EBDE] text-[#7E6B58] border-[#E5D3BC]',
    },
    downloading: {
      label: '讀取雲端中',
      className: 'bg-[#DCEFFA] text-[#235F80] border-[#8DC9EA]',
    },
    uploading: {
      label: '上傳雲端中',
      className: 'bg-[#E8F8F0] text-[#236B4A] border-[#96DAB8]',
    },
    synced: {
      label: '已同步',
      className: 'bg-[#E8F8F0] text-[#236B4A] border-[#96DAB8]',
    },
    offline: {
      label: '保留本機資料（離線或讀取失敗）',
      className: 'bg-[#FFF0E2] text-[#964912] border-[#F0C195]',
    },
  };

  const hasSavedUrl = Boolean(urlInput.trim());
  const hasDefaultUrl = !isPlaceholderGasUrl(DEFAULT_GAS_URL);
  const localRecordCount = Object.keys(records).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#5C4B3B]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-pop-in storybook-card w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 p-5 border-b border-[#EFE3D3]">
          <h2 id="settings-modal-title" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
            設定與雲端同步
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉設定視窗"
            className="btn-bouncy min-h-[44px] min-w-[44px] rounded-xl bg-[#F5EBDE] hover:bg-[#EADBC8] text-[#5C4B3B] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-5 space-y-6">
          {/* Google Drive Apps Script Upload Section */}
          <div className="space-y-3.5">
            <h3 className="text-base font-bold text-[#5C4B3B]">
              Google 雲端硬碟 / GAS 同步設定
            </h3>

            {/* Masked GAS Endpoint URL */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="gas-url-input"
                  className="text-sm font-bold text-[#7E6B58]"
                >
                  GAS Web App 網址（僅存於本機）
                </label>
                {hasSavedUrl && (
                  <button
                    type="button"
                    onClick={() => setRevealUrl((prev) => !prev)}
                    className="text-xs font-bold text-[#27688A] hover:underline inline-flex items-center gap-1"
                  >
                    {revealUrl ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        遮罩顯示
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        顯示／編輯
                      </>
                    )}
                  </button>
                )}
              </div>

              {!revealUrl && hasSavedUrl ? (
                <div
                  data-testid="masked-gas-url"
                  className="w-full min-h-[44px] rounded-xl bg-[#FAF4EC] border border-[#E5D3BC] px-3.5 py-2.5 text-sm font-mono text-[#5C4B3B] flex items-center justify-between gap-2 overflow-hidden"
                >
                  <span className="truncate">{maskGasUrl(urlInput)}</span>
                  <span className="text-xs font-sans font-bold text-[#236B4A] whitespace-nowrap shrink-0">
                    已遮罩保護
                  </span>
                </div>
              ) : (
                <input
                  id="gas-url-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/....../exec"
                  autoComplete="off"
                  className="w-full min-h-[44px] rounded-xl bg-[#FAF4EC] border border-[#E5D3BC] px-3.5 py-2 text-sm text-[#5C4B3B] placeholder:text-[#A48F7C] focus:bg-[#FFFDFA] focus:border-[#74BA99] focus:outline-none"
                />
              )}
            </div>

            {/* Optional Sync Token */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="gas-token-input"
                  className="text-sm font-bold text-[#7E6B58]"
                >
                  同步金鑰 Token（選填，對應 GAS 指令碼屬性 SYNC_TOKEN）
                </label>
              </div>
              <div className="relative flex items-center">
                <input
                  id="gas-token-input"
                  type={revealToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="若 GAS 有設定驗證金鑰，請在此填入"
                  autoComplete="off"
                  className="w-full min-h-[44px] rounded-xl bg-[#FAF4EC] border border-[#E5D3BC] pl-3.5 pr-12 py-2 text-sm text-[#5C4B3B] placeholder:text-[#A48F7C] focus:bg-[#FFFDFA] focus:border-[#74BA99] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setRevealToken((prev) => !prev)}
                  aria-label={revealToken ? '隱藏同步金鑰' : '顯示同步金鑰'}
                  className="absolute right-1.5 min-h-[36px] min-w-[36px] rounded-lg text-[#7E6B58] hover:text-[#5C4B3B] flex items-center justify-center"
                >
                  {revealToken ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Auto upload weekly switch */}
            <div className="flex items-start justify-between gap-3 pt-1">
              <div className="min-w-0">
                <label
                  htmlFor="auto-upload-toggle"
                  className="text-sm font-bold text-[#5C4B3B] cursor-pointer block"
                >
                  每週日（台北時間固定週期鍵）自動上傳本週報表，失敗會於 30 分鐘後自動補傳
                </label>
                <p className="text-xs text-[#7E6B58] mt-1 tabular-nums">
                  上次上傳時間：{formattedLastUpload}
                  {settings.lastUploadFilename ? `（${settings.lastUploadFilename}）` : ''}
                </p>
                {(settings.lastSuccessPeriodKey || settings.pendingPeriodKey) && (
                  <p className="text-xs text-[#7E6B58] mt-0.5 tabular-nums">
                    {settings.lastSuccessPeriodKey
                      ? `已完成週期：${settings.lastSuccessPeriodKey}`
                      : '尚未完成任何週期'}
                    {settings.pendingPeriodKey
                      ? ` · 待補傳週期：${settings.pendingPeriodKey}`
                      : ''}
                  </p>
                )}
              </div>
              <button
                id="auto-upload-toggle"
                type="button"
                role="switch"
                aria-checked={autoUpload}
                onClick={() => setAutoUpload((prev) => !prev)}
                className={`btn-bouncy relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors ${
                  autoUpload
                    ? 'bg-[#8FD4B3] border-[#5BB68B]'
                    : 'bg-[#E9DDD0] border-[#D3C0AA]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-[#FFFDFA] shadow-sm transition-transform ${
                    autoUpload ? 'translate-x-7' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Safe single-direction Download / Upload controls */}
            <div className="rounded-2xl bg-[#FAF4EC] border border-[#E5D3BC] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#5C4B3B]">
                    單向雲端讀寫（防洗白合併模式）
                  </p>
                  <p
                    data-testid="settings-last-synced"
                    className="text-xs text-[#7E6B58] mt-0.5 tabular-nums"
                  >
                    上次同步時間：{formattedLastSynced}
                  </p>
                  {!hasSavedUrl && (
                    <p className="text-xs text-[#7E6B58] mt-0.5">
                      {hasDefaultUrl
                        ? '目前將自動使用預設的 DEFAULT_GAS_URL（適合手機與無痕視窗）'
                        : '留白時會自動讀取 storage.ts 中的 DEFAULT_GAS_URL 預設網址'}
                    </p>
                  )}
                </div>
                <span
                  data-testid="settings-sync-status"
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-bold whitespace-nowrap ${syncStatusMeta[syncStatus].className}`}
                >
                  {syncStatusMeta[syncStatus].label}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void handleDownloadClick()}
                  className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#DCEFFA] border-2 border-[#8DC9EA] text-[#235F80] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Download
                    className={`w-4 h-4 ${syncStatus === 'downloading' ? 'animate-pulse' : ''}`}
                    aria-hidden="true"
                  />
                  {syncStatus === 'downloading' ? '讀取中……' : '下載（從雲端讀取）'}
                </button>

                <button
                  type="button"
                  disabled={syncing || localRecordCount === 0}
                  onClick={() => void handleUploadClick()}
                  className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#B8E6D0] border-2 border-[#76C9A2] text-[#1E5C3E] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Upload
                    className={`w-4 h-4 ${syncStatus === 'uploading' ? 'animate-pulse' : ''}`}
                    aria-hidden="true"
                  />
                  {syncStatus === 'uploading' ? '上傳中……' : '上傳（同步至雲端）'}
                </button>
              </div>

              {localRecordCount === 0 && (
                <p className="text-xs font-bold text-[#964912]">
                  目前無任何資料可上傳（已停用上傳按鈕，避免空資料覆蓋雲端）
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleSave}
                className="btn-bouncy choice-lip min-h-[44px] px-5 py-2 rounded-2xl bg-[#B8E6D0] border-2 border-[#76C9A2] text-[#1E5C3E] font-bold text-sm inline-flex items-center gap-2"
              >
                {savedToast ? <Check className="w-4 h-4" aria-hidden="true" /> : null}
                {savedToast ? '已儲存設定' : '儲存上傳設定'}
              </button>

              <button
                type="button"
                onClick={() => setShowGuide((prev) => !prev)}
                className="btn-bouncy min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold text-[#7E6B58] hover:text-[#5C4B3B] hover:bg-[#F5EBDE] inline-flex items-center gap-1"
              >
                Apps Script 範例
                {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>

            {syncNotice && (
              <p
                role="status"
                className={`text-sm font-bold px-3.5 py-2 rounded-xl ${
                  syncNotice.ok
                    ? 'bg-[#E8F8F0] text-[#236B4A] border border-[#96DAB8]'
                    : 'bg-[#FFEBF0] text-[#942B49] border border-[#F2A3B8]'
                }`}
              >
                {syncNotice.message}
              </p>
            )}

            {showGuide && (
              <div className="animate-pop-in rounded-2xl bg-[#FAF4EC] border border-[#E5D3BC] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#5C4B3B]">
                    mind_tracker_records.json · 支援 get_records、upsert_record（單日合併）、sync_records
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="btn-bouncy px-2.5 py-1 rounded-lg bg-[#FFFDFA] border border-[#DEC9B1] text-xs font-bold text-[#5C4B3B] inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCode ? '已複製' : '複製程式碼'}
                  </button>
                </div>
                <pre className="text-[11px] leading-relaxed font-mono text-[#5C4B3B] overflow-x-auto bg-[#FFFDFA] p-2.5 rounded-xl border border-[#EDE0D0]">
                  {APPS_SCRIPT_SAMPLE}
                </pre>
              </div>
            )}
          </div>

          <hr className="border-[#EFE3D3]" />

          {/* JSON Backup & Restore Section */}
          <div className="space-y-3">
            <div>
              <h3 className="text-base font-bold text-[#5C4B3B]">備份與還原</h3>
              <p className="text-xs sm:text-sm text-[#7E6B58] mt-0.5">
                所有紀錄都儲存在這台裝置的瀏覽器中。匯出 JSON 時會自動排除 GAS 網址與金鑰，請勿將個人備份檔上傳至公開 GitHub 儲存庫。
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportJson}
                className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#DCEFFA] border-2 border-[#8DC9EA] text-[#235F80] font-bold text-sm inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                匯出全部資料 (JSON)
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#FFF0C2] border-2 border-[#E6C56B] text-[#6B5215] font-bold text-sm inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                匯入備份 (JSON)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
                aria-label="選擇 JSON 備份檔案"
              />
            </div>

            {backupMessage && (
              <p
                role="status"
                className={`text-sm font-bold px-3.5 py-2 rounded-xl ${
                  backupMessage.ok
                    ? 'bg-[#E8F8F0] text-[#236B4A] border border-[#96DAB8]'
                    : 'bg-[#FFEBF0] text-[#942B49] border border-[#F2A3B8]'
                }`}
              >
                {backupMessage.text}
              </p>
            )}
          </div>

          <hr className="border-[#EFE3D3]" />

          {/* Clear records (with inline confirmation, no window.confirm) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#7E6B58]">
              目前共有 <strong className="text-[#5C4B3B] tabular-nums">{Object.keys(records).length}</strong> 天紀錄
            </p>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="btn-bouncy min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold text-[#A63455] hover:bg-[#FFEBF0] inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                清除全部紀錄
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="btn-bouncy min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold text-[#7E6B58] bg-[#F5EBDE]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllRecords();
                    setConfirmClear(false);
                    setBackupMessage({ ok: true, text: '已清除全部紀錄，現在可以重新開始喔。' });
                  }}
                  className="btn-bouncy min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold text-white bg-[#D95378]"
                >
                  確定清除
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
