import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { prepare } from './widget_data.mjs';

const contrib = {
  username: 'Chi-An-Chen',
  days: [
    { date: '2024-02-29', count: 4 },
    { date: '2024-03-01', count: 0 },
    { date: '2024-03-02', count: 0 },
    { date: '2024-03-03', count: 4 },
    { date: '2024-03-04', count: 0 },
  ],
  monthly: [
    { month: '2024-02', total: 4 },
    { month: '2024-03', total: 4 },
  ],
  total_contributions: 8,
  active_days: 2,
  avg_per_active_day: 4,
  current_streak: { length: 1 },
  longest_streak: { length: 1 },
};
const profile = {
  username: 'chi-an-chen',
  generated_at: '2024-03-04T08:00:00+08:00',
  repository_count: 1,
  public_count: 1,
  private_count: null,
  includes_private: false,
  repositories_with_code: 0,
  languages: [],
  total_bytes: 0,
};

test('tracked snapshots agree with the widgets after each daily refresh', () => {
  const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const source = load('../data/contributions.json');
  const account = load('../data/profile-data.json');
  const data = prepare(source, account);
  assert.deepEqual(data.stats, {
    total: source.total_contributions,
    days: source.active_days,
    streak: source.current_streak.length,
    longest: source.longest_streak.length,
    average: source.avg_per_active_day,
    repos: account.repository_count,
    public: account.public_count,
    private: account.private_count,
    code: account.repositories_with_code,
    updated: account.generated_at,
  });
  assert.deepEqual(
    data.days,
    source.days.map(({ date, count }) => ({ date, count })),
  );
  assert.deepEqual(
    data.weekly.flatMap((week) => week.days),
    data.days,
  );
  assert.deepEqual(data.months, source.monthly);
  assert.deepEqual(data.days[data.peakDay], source.best_day);
  assert.ok(data.weekly[data.weekOfDay].days.includes(data.days[data.peakDay]));
  assert.equal(data.weekly[data.peakWeek].total, Math.max(...data.weekly.map((w) => w.total)));
  assert.equal(data.months[data.peakMonth].total, Math.max(...source.monthly.map((m) => m.total)));
  const visible = account.languages.filter((lang) => lang.name !== 'TeX');
  const total = visible.reduce((sum, lang) => sum + lang.bytes, 0);
  assert.deepEqual(
    data.languages,
    visible.map((lang) => [lang.name, (lang.bytes / total) * 100]),
  );
});

test('weeks clip to real dates, cross months and turn over on Sunday, with first ties winning', () => {
  const { days } = contrib;
  const data = prepare(contrib, profile, 'CHI-AN-CHEN');
  assert.deepEqual(data.weekly, [
    { start: '2024-02-29', end: '2024-03-02', total: 4, days: days.slice(0, 3) },
    { start: '2024-03-03', end: '2024-03-04', total: 4, days: days.slice(3) },
  ]);
  assert.deepEqual(data.months, contrib.monthly);
  assert.deepEqual([data.peakDay, data.peakWeek, data.weekOfDay, data.peakMonth], [0, 0, 0, 0]);
  assert.equal(data.stats.private, null);
  assert.deepEqual(data.languages, []);
  assert.deepEqual(data.list, []);
});

test('the best day can fall outside the busiest week, and a final zero leaves the streak open', () => {
  const counts = [1, 1, 1, 2, 0];
  const data = prepare(
    {
      ...contrib,
      days: contrib.days.map(({ date }, i) => ({ date, count: counts[i] })),
      monthly: [
        { month: '2024-02', total: 1 },
        { month: '2024-03', total: 4 },
      ],
      total_contributions: 5,
      active_days: 4,
      avg_per_active_day: 1.2, // Python rounds 1.25 to 1.2.
      current_streak: { length: 4 },
      longest_streak: { length: 4 },
    },
    profile,
  );
  assert.deepEqual([data.peakDay, data.peakWeek, data.weekOfDay, data.peakMonth], [3, 0, 1, 1]);
  assert.equal(data.stats.streak, 4);
  assert.equal(data.stats.average, 1.2);
});

test('zero activity, a single day, and only TeX still yield usable data', () => {
  const data = prepare(
    {
      ...contrib,
      days: [{ date: '2024-03-03', count: 0 }],
      monthly: [{ month: '2024-03', total: 0 }],
      total_contributions: 0,
      active_days: 0,
      avg_per_active_day: 0,
      current_streak: { length: 0 },
      longest_streak: { length: 0 },
    },
    {
      ...profile,
      repositories_with_code: 1,
      total_bytes: 123,
      languages: [{ name: 'TeX', bytes: 123, repositories: 1 }],
    },
  );
  assert.deepEqual([data.peakDay, data.peakWeek, data.weekOfDay, data.peakMonth], [0, 0, 0, 0]);
  assert.equal(data.weekly[0].total, 0);
  assert.equal(data.stats.code, 1);
  assert.deepEqual(data.languages, []);
  assert.deepEqual(data.list, []);
});

test('TeX is removed before ranking and grouping by byte share without mutating the snapshot', () => {
  const languages = [
    ['TeX', 900],
    ['Go', 5],
    ['Python', 25],
    ['Java', 20],
    ['C', 25],
    ['Ruby', 10],
    ['Shell', 8],
    ['CSS', 7],
  ].map(([name, bytes]) => ({ name, bytes }));
  const account = {
    ...profile,
    languages,
    total_bytes: 1000,
    repositories_with_code: 1,
    includes_private: true,
    private_count: 0,
  };
  const original = structuredClone(account);
  const data = prepare(contrib, account);
  assert.deepEqual(account, original);
  assert.equal(data.stats.private, 0);
  assert.deepEqual(
    data.languages.map(([name]) => name),
    ['C', 'Python', 'Java', 'Ruby', 'Shell', 'CSS', 'Go'],
  );
  assert.deepEqual(data.list, [
    ['C', 25],
    ['Python', 25],
    ['Java', 20],
    ['Ruby', 10],
    ['Shell', 8],
    ['Other', 12],
  ]);
});

test('rejects missing, repeated, reversed, skipped or impossible dates before aggregating', () => {
  const first = contrib.days[0];
  assert.throws(() => prepare(null, profile), /snapshot/i);
  assert.throws(() => prepare(contrib, undefined), /snapshot/i);
  for (const days of [
    [null],
    [{ date: '2023-02-29', count: 0 }],
    [{ date: '2024-3-1', count: 1 }],
    [first, ...contrib.days],
    [...contrib.days].reverse(),
    [first, ...contrib.days.slice(2)],
  ])
    assert.throws(() => prepare({ ...contrib, days }, profile), /date/i);
});

test('rejects malformed counts and inconsistent contribution aggregates', () => {
  const first = contrib.days[0];
  for (const count of [-1, 2.5, '4', null, NaN, 2 ** 53]) {
    const days = [{ ...first, count }, ...contrib.days.slice(1)];
    assert.throws(() => prepare({ ...contrib, days }, profile), /contribution count/i);
  }
  for (const patch of [
    { username: 'another-user' },
    { days: [] },
    { days: null },
    { days: [{ ...first, level: 5 }] },
    { total_contributions: 9 },
    { active_days: 3 },
    { avg_per_active_day: 4.1 },
    { current_streak: null },
    { current_streak: '1' },
    { longest_streak: { length: 7 } },
    { monthly: undefined },
    { monthly: [...contrib.monthly].reverse() },
    {
      monthly: [
        { month: '2024-02', total: 3 },
        { month: '2024-03', total: 5 },
      ],
    },
    { range: { start: first.date, end: first.date } },
    { best_day: contrib.days[3] },
  ])
    assert.throws(() => prepare({ ...contrib, ...patch }, profile), /contribution|date|account|streak|month/i);
});

test('rejects inconsistent public, private and language counts or invalid metadata', () => {
  const language = { name: 'C', bytes: 10, repositories: 1 };
  const account = { ...profile, languages: [language], total_bytes: 10, repositories_with_code: 1 };
  for (const patch of [
    { username: 'another-user' },
    { generated_at: '2024-02-30T12:00:00Z' },
    { generated_at: null },
    { repository_count: 0 },
    { public_count: -1 },
    { private_count: 0 },
    { includes_private: true },
    { repositories_with_code: 2 },
    { languages: null },
    { total_bytes: 9 },
    { repository_count: 2, public_count: 2, repositories_with_code: 2 },
    { languages: [language, language], total_bytes: 20 },
    { languages: [{ ...language, bytes: -1 }], total_bytes: -1 },
    { languages: [{ ...language, name: '' }] },
    { languages: [{ ...language, repositories: 2 }] },
  ])
    assert.throws(() => prepare(contrib, { ...account, ...patch }), /profile|account|date|repositor|language/i);
});
