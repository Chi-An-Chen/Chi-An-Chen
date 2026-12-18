import assert from 'node:assert/strict';
import test from 'node:test';
import { generate, layouts } from './render_widgets.mjs';

const block = '<!-- profile-widgets:start -->\n<!-- profile-widgets:end -->';
const profile = {
  username: 'Chi-An-Chen',
  generated_at: '2026-01-03T19:05:00Z',
  repository_count: 1,
  public_count: 1,
  private_count: null,
  repositories_with_code: 1,
  total_bytes: 50,
  languages: [{ name: 'TeX', bytes: 50 }],
};
const empty = {
  username: 'Chi-An-Chen',
  days: [{ date: '2026-01-03', count: 0 }],
  monthly: [{ month: '2026-01', total: 0 }],
  total_contributions: 0,
  active_days: 0,
  avg_per_active_day: 0,
  current_streak: { length: 0 },
  longest_streak: { length: 0 },
};

test('regeneration is deterministic and only touches the marked README region', () => {
  const model = generate(empty, profile, 'before\n' + block + '\nafter');
  assert.ok(model.readme.startsWith('before\n'));
  assert.ok(model.readme.endsWith('\nafter'));
  assert.deepEqual(generate(empty, profile, model.readme), model);
  assert.equal(Object.keys(model.files).length, 12);
  for (const file of Object.keys(model.files)) {
    assert.equal(model.readme.split('/widgets/' + file + '"').length, 2);
  }
  for (const malformed of ['', block + block, block.split('\n').reverse().join('\n')]) {
    assert.throws(() => generate(empty, profile, malformed), /widget block/);
  }
});

test('a quiet day and a public-only TeX snapshot still produce a readable board', () => {
  const { readme, files } = generate(empty, profile, block);
  assert.match(readme, /No contributions were recorded/);
  assert.match(readme, /Jan 4, 2026 · 03:05 UTC\+8/);
  for (const [name] of layouts) {
    const moving = files[name + '.svg'];
    const still = files[name + '-static.svg'];
    assert.doesNotMatch(moving, /class="beacon|class="ribbons/);
    assert.doesNotMatch(still, /animation-name|@keyframes/);
    for (const svg of [moving, still]) {
      assert.match(svg, /Public only/);
      assert.match(svg, /No non-TeX code/);
      assert.doesNotMatch(svg, /null private|NaN|Infinity/);
    }
  }
});

test('shared day and week peaks use one marker and report actual dates across New Year', () => {
  const streak = { length: 2, start: '2025-12-31', end: '2026-01-01' };
  const crossYear = {
    ...empty,
    days: [
      { date: '2025-12-31', count: 9 },
      { date: '2026-01-01', count: 9 },
    ],
    monthly: [
      { month: '2025-12', total: 9 },
      { month: '2026-01', total: 9 },
    ],
    total_contributions: 18,
    active_days: 2,
    avg_per_active_day: 9,
    current_streak: streak,
    longest_streak: streak,
  };
  const { readme, files } = generate(crossYear, profile, block);
  assert.match(readme, /Dec 31, 2025 – Jan 1, 2026/);
  assert.match(readme, /Ties use the earliest date/);
  assert.equal(files['profile.svg'].match(/class="beacon /g).length, 1);
  assert.match(files['weeks.svg'], /Wed 9, Thu 9/);
  assert.doesNotMatch(files['weeks.svg'], /class="day"/);
  const stale = { ...crossYear, current_streak: { ...streak, end: '2026-01-02' } };
  assert.throws(() => generate(stale, profile, block), /streak dates/);
});

test('language labels in charts and HTML cannot inject markup', () => {
  const special = { ...profile, languages: [{ name: 'C & <test>', bytes: 50 }] };
  const { readme, files } = generate(empty, special, block);
  assert.match(readme, /C &amp; &lt;test&gt;/);
  assert.match(files['profile.svg'], /C &amp; &lt;test&gt;/);
  assert.doesNotMatch(readme + Object.values(files).join(''), /<test>/);
});
