import {
  AppSettings,
  CloudSyncSummary,
  DEFAULT_SETTINGS,
  RecordsMap,
  RecordsSyncApiResponse,
  buildGasGetUrl,
  buildGasRecordsGetUrl,
  createSeedRecords,
  getLocalDateString,
  isValidEntry,
  normalizeEntry,
  parseCloudSyncResponse,
  parseRecordsSyncResponse,
} from './wellness';

const RECORDS_STORAGE_KEY = 'warm_wellness_diary_records_v1';
const SETTINGS_STORAGE_KEY = 'warm_wellness_diary_settings_v1';
const SEEDED_FLAG_KEY = 'warm_wellness_diary_seeded_v1';

export function loadRecords(): RecordsMap {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const valid: RecordsMap = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && isValidEntry(v)) {
          valid[k] = normalizeEntry({ ...v, date: k });
        }
      }
      return valid;
    }

    // Seed gentle sample entries on very first visit so the trend chart & weekly report are ready to explore
    if (!localStorage.getItem(SEEDED_FLAG_KEY)) {
      const seed = createSeedRecords(getLocalDateString());
      localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(seed));
      localStorage.setItem(SEEDED_FLAG_KEY, '1');
      return seed;
    }
  } catch {
    // Fallback to empty map when storage is unavailable
  }
  return {};
}

export function saveRecords(records: RecordsMap): void {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
    localStorage.setItem(SEEDED_FLAG_KEY, '1');
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        gasWebAppUrl:
          typeof parsed.gasWebAppUrl === 'string' ? parsed.gasWebAppUrl : '',
        gasToken: typeof parsed.gasToken === 'string' ? parsed.gasToken : '',
        autoUploadWeekly: Boolean(parsed.autoUploadWeekly),
        lastUploadAt:
          typeof parsed.lastUploadAt === 'string' ? parsed.lastUploadAt : null,
        lastUploadFilename:
          typeof parsed.lastUploadFilename === 'string'
            ? parsed.lastUploadFilename
            : null,
        lastUploadDateKey:
          typeof parsed.lastUploadDateKey === 'string'
            ? parsed.lastUploadDateKey
            : null,
        lastSuccessPeriodKey:
          typeof parsed.lastSuccessPeriodKey === 'string'
            ? parsed.lastSuccessPeriodKey
            : null,
        pendingPeriodKey:
          typeof parsed.pendingPeriodKey === 'string'
            ? parsed.pendingPeriodKey
            : null,
        lastFailAt:
          typeof parsed.lastFailAt === 'number' && Number.isFinite(parsed.lastFailAt)
            ? parsed.lastFailAt
            : null,
        lastSyncedAt:
          typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      };
    }
  } catch {
    // Fallback to default settings
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function validateGasEndpoint(
  url: string
): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = url.trim();
  if (!trimmed) {
    return { ok: false, message: '請先在右上角「設定」中填入 Google Apps Script 網址喔。' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return { ok: false, message: '網址格式看起來不正確，請確認是否為完整的 https:// 網址。' };
  }

  if (parsedUrl.protocol !== 'https:') {
    return { ok: false, message: '為了保護個人資料傳輸安全，只支援 https:// 開頭的 GAS Web App 網址。' };
  }

  return { ok: true, value: trimmed };
}

export async function uploadReportToGas(
  url: string,
  token: string,
  filename: string,
  content: string
): Promise<{ ok: boolean; message: string }> {
  const check = validateGasEndpoint(url);
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  // Match the 5-layer architecture contract using text/plain to avoid CORS preflight
  const payload = JSON.stringify({
    action: 'upload_weekly_md',
    token: token.trim(),
    filename,
    content,
  });

  try {
    const res = await fetch(check.value, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: payload,
    });

    if (res.type === 'opaque' || res.ok) {
      return {
        ok: true,
        message: `已送出「${filename}」至 Google 雲端硬碟！（action: upload_weekly_md）`,
      };
    }
    return { ok: false, message: `上傳失敗（狀態碼 ${res.status}），請檢查腳本權限設定。` };
  } catch {
    return { ok: false, message: '網路連線或網址無法存取，請稍後再試一次。' };
  }
}

/**
 * Pull remote daily records JSON via GET ?action=get_records&t=${Date.now()}
 */
export async function fetchCloudRecordsFromGas(
  url: string,
  token: string
): Promise<RecordsSyncApiResponse> {
  const check = validateGasEndpoint(url);
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  const targetUrl = buildGasRecordsGetUrl(check.value, Date.now(), token);

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!res.ok) {
      return { ok: false, message: `拉取雲端紀錄失敗（狀態碼 ${res.status}）。` };
    }

    const data = (await res.json()) as unknown;
    return parseRecordsSyncResponse(data);
  } catch {
    return { ok: false, message: '離線或無法連線至雲端，暫時使用本機快取。' };
  }
}

/**
 * Push local records to GAS for server-side merge via POST text/plain
 * body: { action: "sync_records", records: localRecords }
 */
export async function pushSyncRecordsToGas(
  url: string,
  localRecords: RecordsMap,
  token: string
): Promise<RecordsSyncApiResponse> {
  const check = validateGasEndpoint(url);
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  const trimmedToken = token.trim();
  const payload = JSON.stringify({
    action: 'sync_records',
    records: localRecords,
    ...(trimmedToken ? { token: trimmedToken } : {}),
  });

  try {
    const res = await fetch(check.value, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: payload,
    });

    if (!res.ok) {
      return { ok: false, message: `雙向同步失敗（狀態碼 ${res.status}）。` };
    }

    const data = (await res.json()) as unknown;
    return parseRecordsSyncResponse(data);
  } catch {
    return { ok: false, message: '離線或無法連線至雲端，暫時使用本機快取。' };
  }
}

export async function fetchCloudStatusFromGas(
  url: string,
  token: string
): Promise<CloudSyncSummary> {
  const check = validateGasEndpoint(url);
  if (!check.ok) {
    return {
      ok: false,
      lastUploadAt: null,
      lastUploadFilename: null,
      fileCount: null,
      message: check.message,
    };
  }

  // Always append ?t=${Date.now()} to bypass browser and Cloudflare edge caches
  const targetUrl = buildGasGetUrl(check.value, Date.now(), token);

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!res.ok) {
      return {
        ok: false,
        lastUploadAt: null,
        lastUploadFilename: null,
        fileCount: null,
        message: `拉取失敗（狀態碼 ${res.status}），請確認 GAS 已實作 doGet 並設為「所有人可存取」。`,
      };
    }

    const data = (await res.json()) as unknown;
    return parseCloudSyncResponse(data);
  } catch {
    return {
      ok: false,
      lastUploadAt: null,
      lastUploadFilename: null,
      fileCount: null,
      message: '無法讀取雲端狀態（可能未實作 doGet 或受到瀏覽器跨域限制），但 POST 上傳不受影響。',
    };
  }
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const APPS_SCRIPT_SAMPLE = `// 請在「專案設定 > 指令碼屬性」新增 SYNC_TOKEN（不要把金鑰寫死在程式碼裡）
var FOLDER_NAME = '暖暖身心日記週報';
var RECORDS_FILENAME = '暖暖身心日記_sync.json';
var LEGACY_UPDATED_AT = '1970-01-01T00:00:00.000Z';

function getOrCreateFolder_() {
  var folders = DriveApp.getFoldersByName(FOLDER_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(FOLDER_NAME);
}

function checkToken_(token) {
  var expected = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');
  if (!expected) return true;
  return token === expected;
}

function readRecordsFile_(folder) {
  var files = folder.getFilesByName(RECORDS_FILENAME);
  if (!files.hasNext()) return {};
  try {
    var content = files.next().getBlob().getDataAsString('UTF-8');
    return JSON.parse(content || '{}') || {};
  } catch (err) {
    return {};
  }
}

function writeRecordsFile_(folder, records) {
  var json = JSON.stringify(records);
  var files = folder.getFilesByName(RECORDS_FILENAME);
  if (files.hasNext()) {
    files.next().setContent(json);
  } else {
    folder.createFile(RECORDS_FILENAME, json, MimeType.PLAIN_TEXT);
  }
}

function mergeRecords_(a, b) {
  var merged = {};
  var keys = {};
  Object.keys(a || {}).forEach(function(k) { keys[k] = true; });
  Object.keys(b || {}).forEach(function(k) { keys[k] = true; });
  Object.keys(keys).forEach(function(k) {
    var ra = a && a[k];
    var rb = b && b[k];
    if (ra && !rb) { merged[k] = ra; return; }
    if (!ra && rb) { merged[k] = rb; return; }
    var ta = Date.parse(ra.updatedAt || LEGACY_UPDATED_AT) || 0;
    var tb = Date.parse(rb.updatedAt || LEGACY_UPDATED_AT) || 0;
    merged[k] = tb >= ta ? rb : ra;
  });
  return merged;
}

function doPost(e) {
  var data = JSON.parse(e.postData.contents || '{}');
  if (!checkToken_(data.token || '')) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', error: 'Unauthorized' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var folder = getOrCreateFolder_();

  if (data.action === 'sync_records') {
    var current = readRecordsFile_(folder);
    var merged = mergeRecords_(current, data.records || {});
    writeRecordsFile_(folder, merged);
    var nowIso = new Date().toISOString();
    PropertiesService.getScriptProperties().setProperty('LAST_SYNC_AT', nowIso);
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'ok', records: merged, updatedAt: nowIso }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (data.action === 'upload_weekly_md') {
    var file = folder.createFile(data.filename, data.content, MimeType.PLAIN_TEXT);
    var props = PropertiesService.getScriptProperties();
    props.setProperty('LAST_UPLOAD_AT', new Date().toISOString());
    props.setProperty('LAST_UPLOAD_FILENAME', data.filename);
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, id: file.getId() }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  return ContentService
    .createTextOutput(JSON.stringify({ status: 'error', error: 'Unknown action' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (!checkToken_(params.token || '')) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', error: '同步金鑰不符' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var folder = getOrCreateFolder_();
  var props = PropertiesService.getScriptProperties();

  if (params.action === 'get_records') {
    var records = readRecordsFile_(folder);
    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'ok',
        records: records,
        updatedAt: props.getProperty('LAST_SYNC_AT') || null
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var files = folder.getFiles();
  var count = 0;
  while (files.hasNext()) { files.next(); count++; }
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      lastUploadAt: props.getProperty('LAST_UPLOAD_AT') || null,
      lastUploadFilename: props.getProperty('LAST_UPLOAD_FILENAME') || null,
      fileCount: count
    }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
