import assert from 'node:assert/strict';
import test from 'node:test';
import { themes } from './widget_theme.mjs';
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

test('every palette keeps the same readable data in the boards and expanded charts', () => {
  const day = { length: 1, start: '2026-01-03', end: '2026-01-03' };
  const active = {
    ...empty,
    days: [{ date: day.start, count: 8 }],
    monthly: [{ month: '2026-01', total: 8 }],
    total_contributions: 8,
    active_days: 1,
    avg_per_active_day: 8,
    current_streak: day,
    longest_streak: day,
  };
  const code = { ...profile, languages: [{ name: 'Python', bytes: 50 }] };
  const expected = generate(active, code, block);
  const labels = (svg) =>
    Array.from(svg.matchAll(/<(text|title|desc)\b[^>]*>(.*?)<\/\1>/gs), (m) => m[2].replace(/<[^>]+>/g, ''));
  for (const theme of Object.values(themes)) {
    const { files, readme } = generate(active, code, block, theme);
    assert.equal(readme, expected.readme);
    for (const [name, svg] of Object.entries(files)) {
      assert.deepEqual(labels(svg), labels(expected.files[name]), name);
      for (const color of theme.week) assert.ok(svg.includes(color), name);
      if (name.includes('-static')) assert.doesNotMatch(svg, /@keyframes/);
    }
  }
});

test('ink, annotations and legend markers contrast with each glass base in both modes', () => {
  function luminance(hex) {
    const [r, g, b] = hex
      .slice(1)
      .match(/../g)
      .map((pair) => {
        const v = parseInt(pair, 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  for (const [name, theme] of Object.entries(themes)) {
    const labels = [theme.ink, theme.muted, theme.week, theme.day];
    for (const i of [0, 1]) {
      assert.equal(new Set(theme.code.map((pair) => pair[i])).size, 6);
      for (const bg of theme.pane) {
        for (const fg of [...labels, theme.wave, ...theme.code]) {
          const a = luminance(bg[i]),
            b = luminance(fg[i]);
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          assert.ok(
            ratio >= (labels.includes(fg) ? 4.5 : 3),
            name + ' ' + fg[i] + ' on ' + bg[i] + ' ' + ratio,
          );
        }
      }
    }
  }
});
