// Keep the Python snapshots authoritative. Derive only the series needed for display.
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function calendarDate(value) {
  const date = new Date(value);
  // Date.parse can silently carry February 30 into March.
  check(
    typeof value === 'string' && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value,
    'Invalid calendar date.',
  );
  return date;
}

function checkTimestamp(value) {
  const timeWithZone = /^T(?:[01]\d|2[0-3]):\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
  check(
    typeof value === 'string' && timeWithZone.test(value.slice(10)) && Number.isFinite(Date.parse(value)),
    'Invalid snapshot date or time.',
  );
  calendarDate(value.slice(0, 10));
}

function peak(rows, key) {
  return rows.reduce((best, row, i) => (row[key] > rows[best][key] ? i : best), 0);
}

function calendar(source) {
  check(Array.isArray(source.days) && source.days.length, 'Empty contribution snapshot.');
  if ('generated_at' in source) checkTimestamp(source.generated_at);
  const days = [],
    weekly = [],
    months = [];
  let previous,
    total = 0,
    active = 0,
    run = 0,
    longest = 0;
  for (const raw of source.days) {
    const { date, count, level } = raw ?? {};
    const current = calendarDate(date);
    check(!previous || current - previous === 86_400_000, 'Contribution dates must be consecutive and in order.');
    check(isCount(count), 'Invalid contribution count.');
    check(level === undefined || (isCount(level) && level <= 4), 'Invalid contribution level.');
    previous = current;
    const day = { date, count };
    days.push(day);
    if (!weekly.length || current.getUTCDay() === 0) {
      weekly.push({ start: date, end: date, total: 0, days: [] });
    }
    const week = weekly.at(-1);
    week.end = date;
    week.total += count;
    week.days.push(day);

    const month = date.slice(0, 7);
    if (months.at(-1)?.month !== month) months.push({ month, total: 0 });
    months.at(-1).total += count;
    total += count;
    if (count) {
      active++;
      run++;
      longest = Math.max(longest, run);
    } else if (days.length < source.days.length) {
      run = 0; // The Python collector leaves the last day open.
    }
  }

  const peakDay = peak(days, 'count');
  const weekOfDay = weekly.findIndex((week) => week.days.includes(days[peakDay]));
  if ('range' in source) {
    check(
      source.range?.start === days[0].date && source.range.end === days.at(-1).date,
      'Invalid contribution range.',
    );
  }
  if ('best_day' in source) {
    check(
      source.best_day?.date === days[peakDay].date && source.best_day.count === days[peakDay].count,
      'Inconsistent best contribution day.',
    );
  }
  check(
    isCount(total) && total === source.total_contributions && active === source.active_days,
    'Inconsistent contribution totals.',
  );
  for (const [streak, expected] of [
    [source.current_streak, run],
    [source.longest_streak, longest],
  ]) {
    check(
      typeof streak === 'object' && !Array.isArray(streak) && streak?.length === expected,
      'Inconsistent streak length.',
    );
  }
  // Compare in tenths so Python's half-even rounding remains valid.
  const average = source.avg_per_active_day;
  check(
    Number.isFinite(average) &&
      Number.isInteger(average * 10) &&
      Math.abs(average * 10 - (active ? (total * 10) / active : 0)) <= 0.5,
    'Inconsistent contribution average.',
  );
  check(
    Array.isArray(source.monthly) &&
      source.monthly.length === months.length &&
      months.every(
        ({ month, total }, i) => source.monthly[i]?.month === month && source.monthly[i].total === total,
      ),
    'Inconsistent monthly contribution totals.',
  );
  return {
    weekly,
    months,
    days,
    peakDay,
    peakWeek: peak(weekly, 'total'),
    weekOfDay,
    peakMonth: peak(months, 'total'),
  };
}

function languageShares(profile) {
  const {
    repository_count: repos,
    public_count: publicCount,
    private_count: privateCount,
    repositories_with_code: code,
    includes_private: includesPrivate = privateCount !== null,
  } = profile;
  check(
    isCount(repos) &&
      isCount(publicCount) &&
      (privateCount === null || isCount(privateCount)) &&
      includesPrivate === (privateCount !== null) &&
      publicCount + (privateCount ?? 0) === repos &&
      isCount(code) &&
      code <= repos,
    'Inconsistent profile repository counts.',
  );
  for (const field of ['fork_count', 'archived_count']) {
    if (field in profile) check(isCount(profile[field]) && profile[field] <= repos, 'Invalid repository count.');
  }
  check(Array.isArray(profile.languages), 'Missing profile languages.');
  const names = new Set();
  let bytes = 0,
    coverage = 0;
  for (const entry of profile.languages) {
    const { name, bytes: size, repositories } = entry ?? {};
    check(typeof name === 'string' && name.trim() && !names.has(name), 'Invalid or duplicate language name.');
    check(isCount(size) && size > 0, 'Invalid language byte count.');
    check(
      repositories === undefined ||
        (isCount(repositories) && repositories > 0 && repositories <= code && repositories <= size),
      'Invalid language repository count.',
    );
    names.add(name);
    bytes += size;
    // Counts can overlap. Without a repository count, one byte per repo is an upper bound.
    coverage += repositories ?? size;
  }
  check(
    isCount(bytes) && bytes === profile.total_bytes && bytes > 0 === code > 0 && code <= coverage,
    'Inconsistent profile language totals.',
  );

  // TeX is part of the raw aggregate but excluded from both displayed percentages and Other.
  const visible = profile.languages
    .filter((lang) => lang.name !== 'TeX')
    .sort((a, b) => b.bytes - a.bytes || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const sum = (rows) => rows.reduce((total, item) => total + item.bytes, 0);
  const total = sum(visible);
  const languages = visible.map((lang) => [lang.name, (lang.bytes / total) * 100]);
  const list = languages.slice(0, 5);
  if (visible.length > 5) list.push(['Other', (sum(visible.slice(5)) / total) * 100]);
  return { languages, list };
}

export function prepare(contrib, profile, username = 'Chi-An-Chen') {
  check(typeof username === 'string' && username.trim(), 'Missing account name.');
  for (const source of [contrib, profile]) {
    check(
      typeof source?.username === 'string' && source.username.toLowerCase() === username.toLowerCase(),
      'Missing snapshot or different account.',
    );
  }
  checkTimestamp(profile.generated_at);
  const activity = calendar(contrib);
  const stats = {
    total: contrib.total_contributions,
    days: contrib.active_days,
    streak: contrib.current_streak.length,
    longest: contrib.longest_streak.length,
    average: contrib.avg_per_active_day,
    repos: profile.repository_count,
    public: profile.public_count,
    private: profile.private_count,
    code: profile.repositories_with_code,
    updated: profile.generated_at,
  };
  return { ...activity, stats, ...languageShares(profile) };
}
