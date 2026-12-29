// 請在此貼上您的 Google Apps Script Web App (/exec) 網址，手機與無痕視窗打開即可直接讀取雲端紀錄
export const DEFAULT_GAS_URL = '[貼上你的 GAS /exec 網址]';

import {
  AppSettings,
  CloudSyncSummary,
  DEFAULT_SETTINGS,
  DailyEntry,
  RecordsMap,
  RecordsSyncApiResponse,
  SyncMode,
  buildGasGetUrl,
  buildGasRecordsGetUrl,
  buildSyncRecordsPostPayload,
  canUploadRecords,
  createSeedRecords,
  extractRecordsMapFromRaw,
  formatResponseSnippet,
  getLocalDateString,
  isPlaceholderGasUrl,
  normalizeDateKey,
  normalizeEntry,
  normalizeRecordsMap,
  parseCloudSyncResponse,
  parseRecordsSyncResponse,
  parseRecordsUploadResponse,
  resolveEffectiveGasUrl,
} from './wellness';

export const STORAGE_KEY = 'mind_tracker_records_v1';
const LEGACY_RECORDS_STORAGE_KEY = 'warm_wellness_diary_records_v1';
const SETTINGS_STORAGE_KEY = 'warm_wellness_diary_settings_v1';
const SEEDED_FLAG_KEY = 'warm_wellness_diary_seeded_v1';

export function getEffectiveGasUrl(customUrl: string): string {
  return resolveEffectiveGasUrl(customUrl, DEFAULT_GAS_URL);
}

export function loadRecords(): RecordsMap {
  try {
    const rawPrimary = localStorage.getItem(STORAGE_KEY);
    if (rawPrimary) {
      const parsed = JSON.parse(rawPrimary) as unknown;
      return extractRecordsMapFromRaw(parsed);
    }

    // 無痛遷移舊版 storage key 至統一的 mind_tracker_records_v1
    const rawLegacy = localStorage.getItem(LEGACY_RECORDS_STORAGE_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy) as unknown;
      const migrated = extractRecordsMapFromRaw(parsed);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      localStorage.setItem(SEEDED_FLAG_KEY, '1');
      return migrated;
    }

    // Seed gentle sample entries on very first visit so the trend chart & weekly report are ready to explore
    if (!localStorage.getItem(SEEDED_FLAG_KEY)) {
      const seed = createSeedRecords(getLocalDateString());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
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
    const normalized = normalizeRecordsMap(records);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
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
  const effective = getEffectiveGasUrl(url);
  if (!effective) {
    const rawTrimmed = url.trim();
    if (isPlaceholderGasUrl(rawTrimmed) && isPlaceholderGasUrl(DEFAULT_GAS_URL)) {
      return {
        ok: false,
        message: '請先在「設定」中填入 GAS Web App 網址，或在 storage.ts 的 DEFAULT_GAS_URL 貼上您的 /exec 網址。',
      };
    }
    return { ok: false, message: '請先在右上角「設定」中填入 Google Apps Script 網址喔。' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(effective);
  } catch {
    return { ok: false, message: '網址格式看起來不正確，請確認是否為完整的 https:// 網址。' };
  }

  if (parsedUrl.protocol !== 'https:') {
    return { ok: false, message: '為了保護個人資料傳輸安全，只支援 https:// 開頭的 GAS Web App 網址。' };
  }

  return { ok: true, value: effective };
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

async function parseGasJsonResponse(
  res: Response,
  actionLabel: string
): Promise<RecordsSyncApiResponse> {
  const rawText = await res.text();
  const snippet = formatResponseSnippet(rawText, 120);

  if (res.status !== 200) {
    return {
      ok: false,
      httpStatus: res.status,
      message: `${actionLabel}失敗（HTTP ${res.status}）${snippet ? `：${snippet}` : ''}`,
    };
  }

  if (!rawText.trim()) {
    return {
      ok: false,
      httpStatus: res.status,
      message: `${actionLabel}失敗：雲端回傳為空（HTTP ${res.status}）`,
    };
  }

  let data: unknown;
  try {
    data = JSON.parse(rawText) as unknown;
  } catch {
    return {
      ok: false,
      httpStatus: res.status,
      message: `${actionLabel}失敗：雲端回傳非 JSON 格式（HTTP ${res.status}）：${snippet}`,
    };
  }

  const parsed = parseRecordsSyncResponse(data);
  if (!parsed.ok) {
    const baseMsg = parsed.message ?? '格式異常，已保留本機資料。';
    const detail = snippet ? `，回應前 120 字：${snippet}` : '';
    return {
      ok: false,
      httpStatus: res.status,
      message: `${baseMsg}（HTTP ${res.status}${detail}）`,
    };
  }

  return { ...parsed, httpStatus: res.status };
}

async function parseGasUploadResponse(
  res: Response,
  actionLabel: string
): Promise<RecordsSyncApiResponse> {
  const rawText = await res.text();
  const snippet = formatResponseSnippet(rawText, 120);

  if (!res.ok) {
    return {
      ok: false,
      httpStatus: res.status,
      message: `${actionLabel}失敗（HTTP ${res.status}）${snippet ? `：${snippet}` : ''}`,
    };
  }

  if (!rawText.trim()) {
    return {
      ok: false,
      httpStatus: res.status,
      message: `${actionLabel}失敗：雲端回傳為空（HTTP ${res.status}）`,
    };
  }

  let data: unknown;
  try {
    data = JSON.parse(rawText) as unknown;
  } catch {
    return {
      ok: false,
      httpStatus: res.status,
      message: `${actionLabel}失敗：雲端回傳非 JSON 格式（HTTP ${res.status}）：${snippet}`,
    };
  }

  const parsed = parseRecordsUploadResponse(data);
  if (!parsed.ok) {
    const baseMsg = parsed.message ?? '上傳回應異常，已保留本機資料。';
    const detail = snippet ? `，回應前 120 字：${snippet}` : '';
    return {
      ok: false,
      httpStatus: res.status,
      message: `${baseMsg}（HTTP ${res.status}${detail}）`,
    };
  }

  return { ...parsed, httpStatus: res.status };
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

    return await parseGasJsonResponse(res, '從雲端讀取');
  } catch (err) {
    const reason = err instanceof Error && err.message ? err.message : '網路連線失敗或受 CORS 限制';
    return { ok: false, message: `無法連線至雲端（${reason}），已保留本機資料。` };
  }
}

export interface PushSyncOptions {
  mode: SyncMode;
  targetDate?: string | null;
  forceOverwriteDates?: string[];
}

/**
 * Push a SINGLE date entry merged with existing cloud records via POST text/plain.
 * Always sends action: "sync_records", mode, targetDate, forceOverwriteDates, and records
 * (zero filename field) so GAS doPost never falls through to its weekly .md upload branch.
 */
export async function pushSingleRecordToGas(
  url: string,
  entry: DailyEntry,
  token: string,
  overwrite = false,
  existingCloudRecords: RecordsMap = {}
): Promise<RecordsSyncApiResponse> {
  const targetKey = normalizeDateKey(entry.date);
  if (!targetKey) {
    return { ok: false, message: '日期格式不正確，無法上傳單筆紀錄。' };
  }

  const check = validateGasEndpoint(url);
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  const normalizedExisting = normalizeRecordsMap(existingCloudRecords);
  const normalizedEntry = normalizeEntry({ ...entry, date: targetKey });
  const mergedRecords: RecordsMap = {
    ...normalizedExisting,
    [targetKey]: normalizedEntry,
  };

  const payloadObj = buildSyncRecordsPostPayload({
    mode: overwrite ? 'overwrite_past' : 'single_today',
    targetDate: targetKey,
    forceOverwriteDates: overwrite ? [targetKey] : [],
    records: mergedRecords,
    token,
  });

  try {
    const res = await fetch(check.value, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payloadObj),
    });

    return await parseGasUploadResponse(res, '上傳單日紀錄');
  } catch (err) {
    const reason = err instanceof Error && err.message ? err.message : '網路連線異常';
    return { ok: false, message: `上傳單日紀錄失敗（${reason}），資料已安全保留於本機。` };
  }
}

/**
 * Push local records to GAS for date-level merge via POST text/plain.
 * 防呆 2：禁止空資料上傳。
 * body: { action: "sync_records", mode, targetDate, forceOverwriteDates, records }
 */
export async function pushSyncRecordsToGas(
  url: string,
  localRecords: RecordsMap,
  token: string,
  options: PushSyncOptions = { mode: 'full', targetDate: null, forceOverwriteDates: [] }
): Promise<RecordsSyncApiResponse> {
  const uploadCheck = canUploadRecords(localRecords);
  if (!uploadCheck.ok) {
    return { ok: false, message: uploadCheck.message };
  }

  const check = validateGasEndpoint(url);
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  const payloadObj = buildSyncRecordsPostPayload({
    mode: options.mode,
    targetDate: options.targetDate ?? null,
    forceOverwriteDates: options.forceOverwriteDates ?? [],
    records: localRecords,
    token,
  });

  try {
    const res = await fetch(check.value, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payloadObj),
    });

    return await parseGasUploadResponse(res, '上傳至雲端');
  } catch (err) {
    const reason = err instanceof Error && err.message ? err.message : '網路連線異常';
    return { ok: false, message: `上傳至雲端失敗（${reason}），資料已安全保留於本機。` };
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
var RECORDS_FILENAME = 'mind_tracker_records.json';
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
    var parsed = JSON.parse(content || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch (err) {
    return {};
  }
}

function writeRecordsFile_(folder, records) {
  var json = JSON.stringify(records, null, 2);
  var files = folder.getFilesByName(RECORDS_FILENAME);
  if (files.hasNext()) {
    files.next().setContent(json);
  } else {
    folder.createFile(RECORDS_FILENAME, json, MimeType.PLAIN_TEXT);
  }
}

function mergeRecords_(existing, incoming) {
  var merged = {};
  var keys = {};
  Object.keys(existing || {}).forEach(function(k) { keys[k] = true; });
  Object.keys(incoming || {}).forEach(function(k) { keys[k] = true; });
  Object.keys(keys).forEach(function(k) {
    var ra = existing && existing[k];
    var rb = incoming && incoming[k];
    if (ra && !rb) { merged[k] = ra; return; }
    if (!ra && rb) { merged[k] = rb; return; }
    var ta = Date.parse(ra.updatedAt || LEGACY_UPDATED_AT) || 0;
    var tb = Date.parse(rb.updatedAt || LEGACY_UPDATED_AT) || 0;
    merged[k] = tb >= ta ? rb : ra;
  });
  return merged;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  if (!checkToken_(data.token || '')) {
    return jsonOut_({ status: 'error', error: 'Unauthorized' });
  }

  var folder = getOrCreateFolder_();
  var nowIso = new Date().toISOString();

  // 防呆 3：單日合併（只更新指定 YYYY-MM-DD，保留雲端其他所有日期）
  if (data.action === 'upsert_record') {
    var dateKey = String(data.date || '');
    var record = data.record;
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(dateKey) || !record || typeof record !== 'object' || Array.isArray(record)) {
      return jsonOut_({ status: 'error', error: '無效的單日紀錄資料' });
    }
    var existing = readRecordsFile_(folder);
    record.date = dateKey;
    record.updatedAt = record.updatedAt || nowIso;
    existing[dateKey] = record;
    writeRecordsFile_(folder, existing);
    PropertiesService.getScriptProperties().setProperty('LAST_SYNC_AT', nowIso);
    return jsonOut_({ status: 'ok', records: existing, updatedDate: dateKey, updatedAt: nowIso });
  }

  // 防呆 2 & 3：禁止空資料洗白，採日期單位合併保留雲端未修改的日期
  if (data.action === 'sync_records') {
    var incoming = data.records;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) || Object.keys(incoming).length === 0) {
      return jsonOut_({ status: 'error', error: '目前無任何資料可上傳（已防止雲端被清空）' });
    }
    var current = readRecordsFile_(folder);
    var merged = mergeRecords_(current, incoming);
    writeRecordsFile_(folder, merged);
    PropertiesService.getScriptProperties().setProperty('LAST_SYNC_AT', nowIso);
    return jsonOut_({ status: 'ok', records: merged, updatedAt: nowIso });
  }

  if (data.action === 'upload_weekly_md') {
    var file = folder.createFile(data.filename, data.content, MimeType.PLAIN_TEXT);
    var props = PropertiesService.getScriptProperties();
    props.setProperty('LAST_UPLOAD_AT', nowIso);
    props.setProperty('LAST_UPLOAD_FILENAME', data.filename);
    return jsonOut_({ ok: true, id: file.getId() });
  }

  return jsonOut_({ status: 'error', error: 'Unknown action' });
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (!checkToken_(params.token || '')) {
    return jsonOut_({ status: 'error', error: '同步金鑰不符' });
  }

  var folder = getOrCreateFolder_();
  var props = PropertiesService.getScriptProperties();

  if (params.action === 'get_records') {
    var records = readRecordsFile_(folder);
    return jsonOut_({
      status: 'ok',
      action: 'get_records',
      records: records,
      updatedAt: props.getProperty('LAST_SYNC_AT') || null
    });
  }

  var files = folder.getFiles();
  var count = 0;
  while (files.hasNext()) { files.next(); count++; }
  return jsonOut_({
    ok: true,
    lastUploadAt: props.getProperty('LAST_UPLOAD_AT') || null,
    lastUploadFilename: props.getProperty('LAST_UPLOAD_FILENAME') || null,
    fileCount: count
  });
}`;
