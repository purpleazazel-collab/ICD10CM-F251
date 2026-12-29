import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_UPLOAD_COOLDOWN_MS,
  DEFAULT_SETTINGS,
  buildGasGetUrl,
  buildWeeklyReport,
  calculateCheckCount,
  createEmptyEntry,
  createSeedRecords,
  getLightInfo,
  getSundayKey,
  maskGasUrl,
  maybeAutoUploadWeeklyReport,
  parseCloudSyncResponse,
  setSleepNormal,
  shouldAutoUploadWeekly,
  toggleSleepIssue,
  validateBackupPayload,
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
  assert.match(report.content, /\| 2026-12-29 \| 3 \| 橘燈 \|/);
  assert.match(report.content, /突如其來｜吵架 \/ 很累/);
  assert.match(report.content, /記得告訴醫生｜頭暈/);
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
