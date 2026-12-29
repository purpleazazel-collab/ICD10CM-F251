import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGasGetUrl,
  buildWeeklyReport,
  calculateCheckCount,
  createEmptyEntry,
  createSeedRecords,
  getLightInfo,
  maskGasUrl,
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

test('shouldAutoUploadWeekly checks toggle, URL, Sunday, and 7-day cadence', () => {
  const sunday = new Date(2026, 11, 27, 10, 0, 0); // Sunday
  const tuesday = new Date(2026, 11, 29, 10, 0, 0); // Tuesday

  assert.equal(
    shouldAutoUploadWeekly(
      {
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        gasToken: '',
        autoUploadWeekly: false,
        lastUploadAt: null,
        lastUploadFilename: null,
        lastUploadDateKey: null,
      },
      sunday
    ),
    false
  );

  assert.equal(
    shouldAutoUploadWeekly(
      {
        gasWebAppUrl: '',
        gasToken: '',
        autoUploadWeekly: true,
        lastUploadAt: null,
        lastUploadFilename: null,
        lastUploadDateKey: null,
      },
      sunday
    ),
    false
  );

  // Sunday and not uploaded today -> true
  assert.equal(
    shouldAutoUploadWeekly(
      {
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        gasToken: '',
        autoUploadWeekly: true,
        lastUploadAt: new Date(2026, 11, 25, 10, 0, 0).toISOString(),
        lastUploadFilename: 'a.md',
        lastUploadDateKey: '2026-12-25',
      },
      sunday
    ),
    true
  );

  // Already uploaded today -> false
  assert.equal(
    shouldAutoUploadWeekly(
      {
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        gasToken: '',
        autoUploadWeekly: true,
        lastUploadAt: sunday.toISOString(),
        lastUploadFilename: 'a.md',
        lastUploadDateKey: '2026-12-27',
      },
      sunday
    ),
    false
  );

  // Weekday and 8 days elapsed -> true
  assert.equal(
    shouldAutoUploadWeekly(
      {
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        gasToken: '',
        autoUploadWeekly: true,
        lastUploadAt: new Date(2026, 11, 20, 10, 0, 0).toISOString(),
        lastUploadFilename: 'a.md',
        lastUploadDateKey: '2026-12-20',
      },
      tuesday
    ),
    true
  );

  // Weekday and only 2 days elapsed -> false
  assert.equal(
    shouldAutoUploadWeekly(
      {
        gasWebAppUrl: 'https://script.google.com/macros/s/abc/exec',
        gasToken: '',
        autoUploadWeekly: true,
        lastUploadAt: new Date(2026, 11, 27, 10, 0, 0).toISOString(),
        lastUploadFilename: 'a.md',
        lastUploadDateKey: '2026-12-27',
      },
      tuesday
    ),
    false
  );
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
