import {
  AppSettings,
  DEFAULT_SETTINGS,
  RecordsMap,
  createSeedRecords,
  getLocalDateString,
  isValidEntry,
  normalizeEntry,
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

export async function uploadReportToGas(
  url: string,
  filename: string,
  content: string
): Promise<{ ok: boolean; message: string }> {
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

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return { ok: false, message: '只支援 https:// 開頭的 Google Apps Script Web App 網址。' };
  }

  const payload = JSON.stringify({ filename, content });

  try {
    const res = await fetch(trimmed, {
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
        message: `已送出「${filename}」至 Google 雲端硬碟！`,
      };
    }
    return { ok: false, message: `上傳失敗（狀態碼 ${res.status}），請檢查腳本權限設定。` };
  } catch {
    return { ok: false, message: '網路連線或網址無法存取，請稍後再試一次。' };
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

export const APPS_SCRIPT_SAMPLE = `function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var folderName = '暖暖身心日記週報';
  var folders = DriveApp.getFoldersByName(folderName);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
  var file = folder.createFile(data.filename, data.content, MimeType.PLAIN_TEXT);
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, id: file.getId() }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
