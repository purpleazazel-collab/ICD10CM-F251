import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_UPLOAD_COOLDOWN_MS,
  DEFAULT_SETTINGS,
  LEGACY_UPDATED_AT,
  appendQuickTag,
  buildGasGetUrl,
  buildGasRecordsGetUrl,
  buildSyncRecordsPostPayload,
  buildWeeklyReport,
  calculateCheckCount,
  calculateRawCheckCount,
  canUploadRecords,
  createEmptyEntry,
  createSeedRecords,
  extractRecordsMapFromRaw,
  formatResponseSnippet,
  getLightInfo,
  getSundayKey,
  isEntryBlank,
  isPlaceholderGasUrl,
  maskGasUrl,
  maybeAutoUploadWeeklyReport,
  mergeRecordsByDate,
  mergeRecordsWithForceOverwrite,
  normalizeDateKey,
  normalizeEntry,
  parseCloudSyncResponse,
  parseRecordsSyncResponse,
  parseRecordsUploadResponse,
  resolveEffectiveGasUrl,
  setSleepNormal,
  shouldAutoUploadWeekly,
  summarizeEntryBrief,
  toggleSleepIssue,
  upsertSingleRecord,
  validateBackupPayload,
  validateCloudDownloadRecords,
} from './wellness';

test('calculateCheckCount sums mood, behavior, and abnormal sleep while ignoring hours and medication', () => {
  const entry = createEmptyEntry('2026-12-29');
  assert.equal(calculateCheckCount(entry), 0);

  entry.mood = 'low';
  assert.equal(calculateCheckCount(entry), 1);

  entry.mood = 'crisis';
  assert.equal(calculateCheckCount(entry), 2);

  entry.behaviors.fear.checked = true;
  entry.behaviors.spending.checked = true;
  entry.behaviors.spending.amount = '1200';
  entry.behaviors.otherAnomaly.checked = true;
  assert.equal(calculateCheckCount(entry), 5);

  entry.sleep = toggleSleepIssue(entry.sleep, 'insomnia');
  entry.sleep = toggleSleepIssue(entry.sleep, 'earlyWake');
  entry.sleep.hours = 3.5;
  entry.medication = 'missed';
  assert.equal(calculateCheckCount(entry), 7);
});

test('getLightInfo maps check counts to exact traffic light levels', () => {
  assert.equal(getLightInfo(0).level, 'calm');
  assert.equal(getLightInfo(1).level, 'green');
  assert.equal(getLightInfo(2).level, 'green');
  assert.equal(getLightInfo(3).level, 'orange');
  assert.equal(getLightInfo(4).level, 'red');
  assert.equal(getLightInfo(8).level, 'red');
});

test('sleep normal and abnormal toggles stay mutually exclusive', () => {
  const entry = createEmptyEntry('2026-12-29');
  assert.equal(entry.sleep.normal, true);

  let sleep = toggleSleepIssue(entry.sleep, 'interrupted');
  assert.equal(sleep.normal, false);
  assert.equal(sleep.issues.interrupted, true);

  sleep = setSleepNormal(sleep);
  assert.equal(sleep.normal, true);
  assert.equal(sleep.issues.interrupted, false);

  sleep = toggleSleepIssue(sleep, 'earlyWake');
  sleep = toggleSleepIssue(sleep, 'earlyWake');
  assert.equal(sleep.normal, true);
});

test('buildWeeklyReport generates exact filename, stats, and escaped Markdown table', () => {
  const records = createSeedRecords('2026-12-29');
  records['2026-12-29'] = {
    ...createEmptyEntry('2026-12-29'),
    mood: 'crisis',
    moodTrigger: '突如其來|吵架\n很累',
    sleep: {
      normal: false,
      issues: { earlyWake: false, insomnia: true, interrupted: false },
      hours: 5,
    },
    medication: 'sideEffect',
    notes: '記得告訴醫生|頭暈',
  };

  const report = buildWeeklyReport(records, '2026-12-29');
  assert.equal(report.filename, '身心紀錄週報_2026-12-23_至_2026-12-29.md');
  assert.equal(report.stats.recordedDays, 7);
  assert.equal(report.stats.maxChecks, 4); // 2026-12-26 has 4 checks (low + fear + avoid + earlyWake)
  assert.equal(report.stats.lightCounts.calm, 1);
  assert.equal(report.stats.lightCounts.green, 3);
  assert.equal(report.stats.lightCounts.orange, 2);
  assert.equal(report.stats.lightCounts.red, 1);
  assert.match(report.content, /\| 2026-12-29 \| 3 \| 橘燈 \| 否 \|/);
  assert.match(report.content, /突如其來｜吵架 \/ 很累/);
  assert.match(report.content, /記得告訴醫生｜頭暈/);
});

test('exercised offsets abnormal check count by -1 and clamps at 0', () => {
  const entry = createEmptyEntry('2026-12-29');
  entry.exercised = true;
  assert.equal(calculateRawCheckCount(entry), 0);
  assert.equal(calculateCheckCount(entry), 0);
  assert.equal(getLightInfo(calculateCheckCount(entry)).level, 'calm');

  entry.mood = 'low'; // raw 1 -> final 0
  assert.equal(calculateRawCheckCount(entry), 1);
  assert.equal(calculateCheckCount(entry), 0);
  assert.equal(getLightInfo(calculateCheckCount(entry)).level, 'calm');

  entry.mood = 'crisis'; // raw 2
  entry.behaviors.fear.checked = true; // raw 3
  entry.sleep = toggleSleepIssue(entry.sleep, 'insomnia'); // raw 4 -> final 3 (orange)
  assert.equal(calculateRawCheckCount(entry), 4);
  assert.equal(calculateCheckCount(entry), 3);
  assert.equal(getLightInfo(calculateCheckCount(entry)).level, 'orange');
  assert.match(summarizeEntryBrief(entry), /含運動 -1 抵消/);

  const report = buildWeeklyReport({ '2026-12-29': entry }, '2026-12-29');
  assert.match(report.content, /\| 2026-12-29 \| 3（含運動 -1 抵消） \| 橘燈 \| 是 \|/);
});

test('appendQuickTag appends tags without duplicating existing ones', () => {
  assert.equal(appendQuickTag('', '鏡子'), '鏡子');
  assert.equal(appendQuickTag('鏡子', '鏡子'), '鏡子');
  assert.equal(appendQuickTag('鏡子', '人群'), '鏡子、人群');
  assert.equal(appendQuickTag('鏡子、人群', '人群'), '鏡子、人群');
  assert.equal(appendQuickTag('今天看到鏡子好緊張', '鏡子'), '今天看到鏡子好緊張');
});

test('normalizeEntry defaults missing exercised field on legacy records to false', () => {
  const legacy = {
    date: '2026-12-20',
    mood: 'low' as const,
    sleep: { normal: true, issues: { earlyWake: false, insomnia: false, interrupted: false }, hours: 7 },
  };
  const normalized = normalizeEntry(legacy);
  assert.equal(normalized.exercised, false);
});

test('getSundayKey uses exact Asia/Taipei calendar Sunday date without UTC off-by-one shift', () => {
  // 2026-12-27 00:30+08:00 (Sunday in Taipei, 2026-12-26T16:30Z Saturday in UTC)
  const taipeiSundayEarly = new Date('2026-12-26T16:30:00.000Z');
  assert.equal(getSundayKey(taipeiSundayEarly), '2026-12-27');

  // 2026-12-28 00:30+08:00 (Monday in Taipei, 2026-12-27T16:30Z Sunday in UTC)
  const taipeiMondayEarly = new Date('2026-12-27T16:30:00.000Z');
  assert.equal(getSundayKey(taipeiMondayEarly), '2026-12-27');

  // 2026-12-29 22:00+08:00 (Tuesday in Taipei)
  const taipeiTuesday = new Date('2026-12-29T14:00:00.000Z');
  assert.equal(getSundayKey(taipeiTuesday), '2026-12-27');

  // 2026-12-26 23:59+08:00 (Saturday in Taipei -> previous Sunday 2026-12-20)
  const taipeiSaturdayLate = new Date('2026-12-26T15:59:00.000Z');
  assert.equal(getSundayKey(taipeiSaturdayLate), '2026-12-20');
});

test('shouldAutoUploadWeekly checks toggle, URL, Sunday key, pending period, and 30-min cooldown', () => {
  const tuesday = new Date('2026-12-29T10:00:00+08:00'); // Sunday key = 2026-12-27

  assert.equal(
    shouldAutoUploadWeekly(
      {
        ...DEFAULT_SETTINGS,
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        autoUploadWeekly: false,
      },
      tuesday
    ),
    false
  );

  assert.equal(
    shouldAutoUploadWeekly(
      {
        ...DEFAULT_SETTINGS,
        gasWebAppUrl: '',
        autoUploadWeekly: true,
      },
      tuesday
    ),
    false
  );

  // Already uploaded current Sunday key -> false
  assert.equal(
    shouldAutoUploadWeekly(
      {
        ...DEFAULT_SETTINGS,
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        autoUploadWeekly: true,
        lastSuccessPeriodKey: '2026-12-27',
      },
      tuesday
    ),
    false
  );

  // Missed current Sunday key -> true
  assert.equal(
    shouldAutoUploadWeekly(
      {
        ...DEFAULT_SETTINGS,
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        autoUploadWeekly: true,
        lastSuccessPeriodKey: '2026-12-20',
      },
      tuesday
    ),
    true
  );

  // In 30-min cooldown -> false
  assert.equal(
    shouldAutoUploadWeekly(
      {
        ...DEFAULT_SETTINGS,
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        autoUploadWeekly: true,
        pendingPeriodKey: '2026-12-20',
        lastFailAt: tuesday.getTime() - 10 * 60 * 1000,
      },
      tuesday
    ),
    false
  );

  // Cooldown expired -> true
  assert.equal(
    shouldAutoUploadWeekly(
      {
        ...DEFAULT_SETTINGS,
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        autoUploadWeekly: true,
        pendingPeriodKey: '2026-12-20',
        lastFailAt: tuesday.getTime() - AUTO_UPLOAD_COOLDOWN_MS - 1,
      },
      tuesday
    ),
    true
  );
});

test('maybeAutoUploadWeeklyReport prioritizes pending retry, records cooldown on failure, and clears on success', async () => {
  const now = new Date('2026-12-29T10:00:00+08:00');
  const seenKeys: string[] = [];

  // 1. Failure keeps pendingPeriodKey and sets lastFailAt
  const failed = await maybeAutoUploadWeeklyReport(
    {
      ...DEFAULT_SETTINGS,
      gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
      autoUploadWeekly: true,
      pendingPeriodKey: '2026-12-20',
    },
    (key) => {
      seenKeys.push(key);
      return { filename: `身心紀錄週報_${key}.md`, content: '# test' };
    },
    async () => {
      throw new Error('network down');
    },
    { now }
  );

  assert.equal(failed.attempted, true);
  assert.equal(failed.succeeded, false);
  assert.equal(failed.targetKey, '2026-12-20');
  assert.equal(failed.nextSettings.pendingPeriodKey, '2026-12-20');
  assert.equal(failed.nextSettings.lastFailAt, now.getTime());
  assert.deepEqual(seenKeys, ['2026-12-20']);

  // 2. Retry within 30 minutes is skipped by cooldown
  const skipped = await maybeAutoUploadWeeklyReport(
    failed.nextSettings,
    (key) => ({ filename: `身心紀錄週報_${key}.md`, content: '# test' }),
    async () => ({ ok: true }),
    { now: new Date(now.getTime() + 5 * 60 * 1000) }
  );
  assert.equal(skipped.attempted, false);

  // 3. Retry after cooldown succeeds and clears pendingPeriodKey & lastFailAt
  const later = new Date(now.getTime() + AUTO_UPLOAD_COOLDOWN_MS + 1000);
  const succeeded = await maybeAutoUploadWeeklyReport(
    failed.nextSettings,
    (key) => ({ filename: `身心紀錄週報_${key}.md`, content: '# test' }),
    async () => ({ ok: true }),
    { now: later }
  );
  assert.equal(succeeded.attempted, true);
  assert.equal(succeeded.succeeded, true);
  assert.equal(succeeded.targetKey, '2026-12-20');
  assert.equal(succeeded.nextSettings.lastSuccessPeriodKey, '2026-12-20');
  assert.equal(succeeded.nextSettings.pendingPeriodKey, null);
  assert.equal(succeeded.nextSettings.lastFailAt, null);
  assert.equal(succeeded.nextSettings.lastUploadAt, later.toISOString());
});

test('validateBackupPayload accepts valid backups and rejects malformed JSON', () => {
  const seed = createSeedRecords('2026-12-29');
  const valid = validateBackupPayload({
    records: seed,
    settings: { gasWebAppUrl: 'https://example.com/exec', autoUploadWeekly: true },
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.count, 6);
  assert.equal(valid.settings?.autoUploadWeekly, true);

  const invalid = validateBackupPayload({ hello: 'world' });
  assert.equal(invalid.valid, false);
});

test('maskGasUrl masks deployment id while keeping origin and exec suffix', () => {
  const url =
    'https://script.google.com/macros/s/AKfycbz1234567890abcdefXYZ/exec';
  const masked = maskGasUrl(url);
  assert.equal(
    masked,
    'https://script.google.com/macros/s/AKfy••••••XYZ/exec'
  );
  assert.equal(maskGasUrl(''), '');
});

test('buildGasGetUrl always appends cache-busting timestamp and optional token', () => {
  const clean = buildGasGetUrl(
    'https://script.google.com/macros/s/demo123/exec',
    1700000000000
  );
  assert.equal(
    clean,
    'https://script.google.com/macros/s/demo123/exec?t=1700000000000'
  );

  const withQuery = buildGasGetUrl(
    'https://script.google.com/macros/s/demo123/exec?mode=status',
    1700000000123,
    'my-token'
  );
  assert.equal(
    withQuery,
    'https://script.google.com/macros/s/demo123/exec?mode=status&t=1700000000123&token=my-token'
  );
});

test('parseCloudSyncResponse validates remote payload and optional records', () => {
  const errRes = parseCloudSyncResponse({ ok: false, error: 'token invalid' });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.message, 'token invalid');

  const seed = createSeedRecords('2026-12-29');
  const okRes = parseCloudSyncResponse({
    ok: true,
    lastUploadAt: '2026-12-28T10:00:00.000Z',
    lastUploadFilename: '身心紀錄週報_2026-12-22_至_2026-12-28.md',
    fileCount: 4,
    records: seed,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.fileCount, 4);
  assert.equal(okRes.importedCount, 6);
});

test('normalizeEntry defaults missing or invalid updatedAt to LEGACY_UPDATED_AT', () => {
  const missing = normalizeEntry({
    date: '2026-12-20',
    mood: 'normal',
    updatedAt: '',
  });
  assert.equal(missing.updatedAt, LEGACY_UPDATED_AT);

  const invalid = normalizeEntry({
    date: '2026-12-21',
    mood: 'low',
    updatedAt: 'not-a-timestamp',
  });
  assert.equal(invalid.updatedAt, LEGACY_UPDATED_AT);

  const valid = normalizeEntry({
    date: '2026-12-22',
    mood: 'low',
    updatedAt: '2026-12-22T12:00:00.000Z',
  });
  assert.equal(valid.updatedAt, '2026-12-22T12:00:00.000Z');
});

test('buildGasRecordsGetUrl appends action=get_records, cache-busting t, and optional token', () => {
  const url = buildGasRecordsGetUrl(
    'https://script.google.com/macros/s/demo123/exec',
    1700000000999
  );
  assert.equal(
    url,
    'https://script.google.com/macros/s/demo123/exec?action=get_records&t=1700000000999'
  );

  const withToken = buildGasRecordsGetUrl(
    'https://script.google.com/macros/s/demo123/exec?foo=bar',
    1700000001000,
    'secret'
  );
  assert.equal(
    withToken,
    'https://script.google.com/macros/s/demo123/exec?foo=bar&action=get_records&t=1700000001000&token=secret'
  );
});

test('mergeRecordsByDate preserves unique dates and picks newer updatedAt without losing data', () => {
  const localOnly = normalizeEntry({
    ...createEmptyEntry('2026-12-01'),
    notes: 'only local',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });
  const remoteOnly = normalizeEntry({
    ...createEmptyEntry('2026-12-02'),
    notes: 'only remote',
    updatedAt: '2026-12-02T10:00:00.000Z',
  });
  const localNewer = normalizeEntry({
    ...createEmptyEntry('2026-12-03'),
    notes: 'local newer',
    updatedAt: '2026-12-03T12:00:00.000Z',
  });
  const remoteOlder = normalizeEntry({
    ...createEmptyEntry('2026-12-03'),
    notes: 'remote older',
    updatedAt: '2026-12-03T08:00:00.000Z',
  });
  const localLegacy = normalizeEntry({
    ...createEmptyEntry('2026-12-04'),
    notes: 'legacy local',
    updatedAt: '',
  });
  const remoteNewer = normalizeEntry({
    ...createEmptyEntry('2026-12-04'),
    notes: 'remote newer',
    updatedAt: '2026-12-04T09:00:00.000Z',
  });
  const localTie = normalizeEntry({
    ...createEmptyEntry('2026-12-05'),
    notes: 'local tie',
    updatedAt: '2026-12-05T10:00:00.000Z',
  });
  const remoteTie = normalizeEntry({
    ...createEmptyEntry('2026-12-05'),
    notes: 'remote tie',
    updatedAt: '2026-12-05T10:00:00.000Z',
  });

  const result = mergeRecordsByDate(
    {
      '2026-12-01': localOnly,
      '2026-12-03': localNewer,
      '2026-12-04': localLegacy,
      '2026-12-05': localTie,
    },
    {
      '2026-12-02': remoteOnly,
      '2026-12-03': remoteOlder,
      '2026-12-04': remoteNewer,
      '2026-12-05': remoteTie,
    }
  );

  assert.equal(result.merged['2026-12-01'].notes, 'only local');
  assert.equal(result.merged['2026-12-02'].notes, 'only remote');
  assert.equal(result.merged['2026-12-03'].notes, 'local newer');
  assert.equal(result.merged['2026-12-04'].notes, 'remote newer');
  assert.equal(result.merged['2026-12-05'].notes, 'local tie');
  assert.equal(result.localNeedsPush, true);
  assert.deepEqual(result.localNewerKeys, ['2026-12-01', '2026-12-03']);
  assert.deepEqual(result.remoteUpdatedKeys, ['2026-12-02', '2026-12-04']);
});

test('parseRecordsSyncResponse supports status ok contract and rejects invalid payloads', () => {
  const okRes = parseRecordsSyncResponse({
    status: 'ok',
    updatedAt: '2026-12-29T08:00:00.000Z',
    records: {
      '2026-12-29': {
        ...createEmptyEntry('2026-12-29'),
        mood: 'low',
        updatedAt: '2026-12-29T07:55:00.000Z',
      },
      'bad-key': { foo: 'bar' },
    },
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.updatedAt, '2026-12-29T08:00:00.000Z');
  assert.deepEqual(Object.keys(okRes.records ?? {}), ['2026-12-29']);

  const failRes = parseRecordsSyncResponse({ status: 'error', error: 'unauthorized' });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.message, 'unauthorized');

  const malformed = parseRecordsSyncResponse(null);
  assert.equal(malformed.ok, false);
});

test('parseRecordsSyncResponse rejects null, array, or empty-array records payload', () => {
  assert.equal(parseRecordsSyncResponse({ status: 'ok', records: null }).ok, false);
  assert.equal(parseRecordsSyncResponse({ status: 'ok', records: [] }).ok, false);
  assert.equal(parseRecordsSyncResponse([]).ok, false);
});

test('parseRecordsSyncResponse accepts { updatedAt, records } without status/ok when records is non-empty', () => {
  const parsed = parseRecordsSyncResponse({
    updatedAt: '2026-12-29T08:30:00.000Z',
    records: {
      '2026-12-29': {
        mood: 'low',
        notes: '今天有點累',
      },
      '2026-12-28': {
        ...createEmptyEntry('2026-12-28'),
        exercised: true,
      },
    },
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.updatedAt, '2026-12-29T08:30:00.000Z');
  assert.deepEqual(Object.keys(parsed.records ?? {}).sort(), ['2026-12-28', '2026-12-29']);
  assert.equal(parsed.records?.['2026-12-29'].date, '2026-12-29');
  assert.equal(parsed.records?.['2026-12-29'].mood, 'low');
  assert.equal(parsed.records?.['2026-12-29'].updatedAt, LEGACY_UPDATED_AT);

  // Empty records without status/ok is still rejected (anti-wipe)
  assert.equal(
    parseRecordsSyncResponse({ updatedAt: '2026-12-29T08:30:00.000Z', records: {} }).ok,
    false
  );
  // Explicit error is still rejected even if records is present
  assert.equal(
    parseRecordsSyncResponse({
      status: 'error',
      error: 'bad token',
      records: { '2026-12-29': createEmptyEntry('2026-12-29') },
    }).ok,
    false
  );
});

test('parseRecordsSyncResponse detects latestFilename weekly status endpoint and accepts get_records contract', () => {
  const wrongEndpoint = parseRecordsSyncResponse({
    status: 'ok',
    latestFilename: '身心紀錄週報_2026-12-22_至_2026-12-28.md',
    fileCount: 3,
  });
  assert.equal(wrongEndpoint.ok, false);
  assert.equal(wrongEndpoint.message, '打到週報狀態端點，未帶 get_records');

  const exactContract = parseRecordsSyncResponse({
    status: 'ok',
    action: 'get_records',
    records: {
      '2026-12-29': {
        ...createEmptyEntry('2026-12-29'),
        mood: 'normal',
        notes: 'ok',
        updatedAt: '2026-12-29T09:00:00.000Z',
      },
    },
    updatedAt: '2026-12-29T09:00:00.000Z',
  });
  assert.equal(exactContract.ok, true);
  assert.equal(Object.keys(exactContract.records ?? {}).length, 1);

  const longText = `  <html>\n<body>${'A'.repeat(200)}</body></html>  `;
  const snippet = formatResponseSnippet(longText, 120);
  assert.ok(snippet.startsWith('<html> <body>'));
  assert.equal(snippet.length, 121); // 120 chars + ellipsis
});

test('parseRecordsSyncResponse distinguishes weekly upload response from empty/malformed records error', () => {
  const weeklyUploadResp = parseRecordsSyncResponse({
    status: 'ok',
    action: 'updated',
    filename: '身心紀錄週報_2026-12-29.md',
  });
  assert.equal(weeklyUploadResp.ok, false);
  assert.match(weeklyUploadResp.message ?? '', /upload_weekly_md/);
  assert.match(weeklyUploadResp.message ?? '', /sync_records/);
  assert.doesNotMatch(weeklyUploadResp.message ?? '', /雲端紀錄內容為空或格式異常/);
});

test('parseRecordsUploadResponse displays explicit summary for filename/action: updated without rejecting as malformed records', () => {
  const parsed = parseRecordsUploadResponse({
    status: 'ok',
    action: 'updated',
    filename: '身心紀錄週報_2026-12-29.md',
    fileId: '1Ov-o6Q-PgqG_rs3vNy7g9vpBjVxmXgRK',
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.isWeeklyReportResponse, true);
  assert.equal(parsed.filename, '身心紀錄週報_2026-12-29.md');
  assert.match(parsed.message ?? '', /action: updated/);
  assert.match(parsed.message ?? '', /身心紀錄週報_2026-12-29\.md/);
  assert.match(parsed.message ?? '', /1Ov-o6Q-PgqG_rs3vNy7g9vpBjVxmXgRK/);
  assert.doesNotMatch(parsed.message ?? '', /雲端紀錄內容為空或格式異常/);

  const validAck = parseRecordsUploadResponse({ status: 'ok', updatedAt: '2026-12-29T09:30:00.000Z' });
  assert.equal(validAck.ok, true);
  assert.equal(validAck.isWeeklyReportResponse, undefined);

  const errAck = parseRecordsUploadResponse({ status: 'error', error: 'Unauthorized' });
  assert.equal(errAck.ok, false);
  assert.equal(errAck.message, 'Unauthorized');
});

test('validateCloudDownloadRecords prevents wiping local data when cloud fails or returns empty', () => {
  const local = createSeedRecords('2026-12-29');

  const emptyCloud = validateCloudDownloadRecords(local, { ok: true, records: {} });
  assert.equal(emptyCloud.ok, false);
  assert.match(emptyCloud.message, /避免洗白/);
  assert.equal(emptyCloud.merged, undefined);

  const failedCloud = validateCloudDownloadRecords(local, {
    ok: false,
    message: '連線逾時',
  });
  assert.equal(failedCloud.ok, false);
  assert.match(failedCloud.message, /連線逾時/);

  const validRemote = {
    '2026-12-29': normalizeEntry({
      ...createEmptyEntry('2026-12-29'),
      mood: 'low',
      updatedAt: '2026-12-29T10:00:00.000Z',
    }),
  };
  const okMerge = validateCloudDownloadRecords(local, {
    ok: true,
    records: validRemote,
  });
  assert.equal(okMerge.ok, true);
  assert.equal(Object.keys(okMerge.merged ?? {}).length, 7);
});

test('canUploadRecords blocks empty local records and upsertSingleRecord preserves other dates', () => {
  const blocked = canUploadRecords({});
  assert.equal(blocked.ok, false);
  assert.equal(blocked.message, '目前無任何資料可上傳');

  const existing = {
    '2026-12-28': normalizeEntry({
      ...createEmptyEntry('2026-12-28'),
      notes: 'keep yesterday',
      updatedAt: '2026-12-28T10:00:00.000Z',
    }),
  };
  assert.equal(canUploadRecords(existing).ok, true);

  const today = normalizeEntry({
    ...createEmptyEntry('2026-12-29'),
    notes: 'only today',
    updatedAt: '2026-12-29T12:00:00.000Z',
  });
  const next = upsertSingleRecord(existing, today);
  assert.equal(next['2026-12-28'].notes, 'keep yesterday');
  assert.equal(next['2026-12-29'].notes, 'only today');
});

test('resolveEffectiveGasUrl falls back to default URL and ignores placeholder string', () => {
  const placeholder = '[貼上你的 GAS /exec 網址]';
  const validDefault = 'https://script.google.com/macros/s/default/exec';
  const custom = 'https://script.google.com/macros/s/custom/exec';

  assert.equal(isPlaceholderGasUrl(placeholder), true);
  assert.equal(isPlaceholderGasUrl(validDefault), false);
  assert.equal(resolveEffectiveGasUrl('', placeholder), '');
  assert.equal(resolveEffectiveGasUrl('', validDefault), validDefault);
  assert.equal(resolveEffectiveGasUrl(custom, validDefault), custom);
});

test('normalizeDateKey trims/normalizes YYYY-MM-DD and isEntryBlank detects empty forms accurately', () => {
  assert.equal(normalizeDateKey(' 2026-12-29 '), '2026-12-29');
  assert.equal(normalizeDateKey('2026/12/9'), '2026-12-09');
  assert.equal(normalizeDateKey('2026-12-29T10:00:00Z'), '2026-12-29');
  assert.equal(normalizeDateKey('invalid'), '');

  const blank = createEmptyEntry('2026-12-29');
  assert.equal(isEntryBlank(blank), true);

  const withHeadache = { ...blank, moodHeadacheImpact: true };
  assert.equal(isEntryBlank(withHeadache), false);

  const withNote = { ...blank, notes: '有點累' };
  assert.equal(isEntryBlank(withNote), false);
});

test('normalizeEntry preserves legacy compatibility for moodHeadacheImpact and includes it in summary/report', () => {
  const legacy = normalizeEntry({
    date: '2026-12-24',
    mood: 'low',
  });
  assert.equal(legacy.moodHeadacheImpact, false);

  const active = normalizeEntry({
    date: '2026-12-29',
    mood: 'low',
    moodHeadacheImpact: true,
  });
  assert.equal(active.moodHeadacheImpact, true);
  assert.match(summarizeEntryBrief(active), /頭痛影響情緒/);

  const report = buildWeeklyReport({ '2026-12-29': active }, '2026-12-29');
  assert.match(report.content, /頭痛強度影響情緒/);
});

test('extractRecordsMapFromRaw supports both wrapped { updatedAt, records } and flat date maps', () => {
  const wrapped = {
    updatedAt: '2026-12-29T05:00:00.000Z',
    records: {
      ' 2026-12-23 ': { mood: 'low', notes: 'wrapped entry' },
      '2026/12/24': { mood: 'normal', moodHeadacheImpact: true },
    },
  };
  const fromWrapped = extractRecordsMapFromRaw(wrapped);
  assert.equal(Object.keys(fromWrapped).length, 2);
  assert.equal(fromWrapped['2026-12-23'].notes, 'wrapped entry');
  assert.equal(fromWrapped['2026-12-24'].moodHeadacheImpact, true);

  const flat = {
    '2026-12-25': { mood: 'crisis', notes: 'flat entry' },
  };
  const fromFlat = extractRecordsMapFromRaw(flat);
  assert.equal(Object.keys(fromFlat).length, 1);
  assert.equal(fromFlat['2026-12-25'].mood, 'crisis');
  assert.equal(fromFlat['2026-12-25'].moodHeadacheImpact, false);
});

test('mergeRecordsWithForceOverwrite overrides only specified dates even if remote is newer', () => {
  const local = {
    '2026-12-28': normalizeEntry({
      ...createEmptyEntry('2026-12-28'),
      mood: 'low',
      moodHeadacheImpact: true,
      notes: 'local force overwrite',
      updatedAt: '2026-12-28T08:00:00.000Z',
    }),
    '2026-12-27': normalizeEntry({
      ...createEmptyEntry('2026-12-27'),
      notes: 'older local',
      updatedAt: '2026-12-27T08:00:00.000Z',
    }),
  };
  const remote = {
    '2026-12-28': normalizeEntry({
      ...createEmptyEntry('2026-12-28'),
      mood: 'normal',
      notes: 'newer remote',
      updatedAt: '2026-12-29T10:00:00.000Z',
    }),
    '2026-12-27': normalizeEntry({
      ...createEmptyEntry('2026-12-27'),
      notes: 'newer remote 27',
      updatedAt: '2026-12-29T10:00:00.000Z',
    }),
    '2026-12-26': normalizeEntry({
      ...createEmptyEntry('2026-12-26'),
      notes: 'keep untouched remote',
      updatedAt: '2026-12-26T10:00:00.000Z',
    }),
  };

  const result = mergeRecordsWithForceOverwrite(local, remote, [' 2026-12-28 ']);
  assert.equal(result.merged['2026-12-28'].notes, 'local force overwrite');
  assert.equal(result.merged['2026-12-28'].moodHeadacheImpact, true);
  assert.equal(result.merged['2026-12-27'].notes, 'newer remote 27');
  assert.equal(result.merged['2026-12-26'].notes, 'keep untouched remote');
});

test('buildSyncRecordsPostPayload always includes action, mode, targetDate, forceOverwriteDates, and records', () => {
  const rec = {
    '2026-12-28': normalizeEntry({
      ...createEmptyEntry('2026-12-28'),
      mood: 'low',
      moodHeadacheImpact: true,
    }),
  };
  const payload = buildSyncRecordsPostPayload({
    mode: 'overwrite_past',
    targetDate: ' 2026/12/28 ',
    forceOverwriteDates: ['2026-12-28', '2026/12/28', 'invalid'],
    records: rec,
    token: ' test-token ',
  });

  assert.equal(payload.action, 'sync_records');
  assert.equal(payload.mode, 'overwrite_past');
  assert.equal(payload.targetDate, '2026-12-28');
  assert.deepEqual(payload.forceOverwriteDates, ['2026-12-28']);
  assert.equal(payload.records['2026-12-28'].moodHeadacheImpact, true);
  assert.equal(payload.token, 'test-token');
  assert.equal('filename' in payload, false);
});

test('validateBackupPayload accepts wrapped partial legacy JSON with normalized date keys', () => {
  const parsed = validateBackupPayload({
    updatedAt: '2026-12-29T00:00:00.000Z',
    records: {
      ' 2026-12-23 ': { mood: 'low', notes: 'legacy row' },
      '2026/12/29': { mood: 'normal', moodHeadacheImpact: true },
    },
  });
  assert.equal(parsed.valid, true);
  assert.equal(parsed.count, 2);
  assert.equal(parsed.records?.['2026-12-23'].moodHeadacheImpact, false);
  assert.equal(parsed.records?.['2026-12-29'].moodHeadacheImpact, true);
});
