import { profileTheme } from './widget_theme.mjs';
// The two expandable sections are plain GitHub HTML. The charts are standalone
// images because GitHub strips inline SVG and styles from repository READMEs.
const assets = 'https://raw.githubusercontent.com/Chi-An-Chen/Chi-An-Chen/main/widgets';
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const escape = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replace(/[\r\n]+/g, ' ');
const number = (n) => n.toLocaleString('en-US');
const contributions = (n) => `${number(n)} contribution${n === 1 ? '' : 's'}`;
const round = (n) => Math.round(n * 100) / 100;
const weekday = (date) => new Date(date).getUTCDay();
const monthName = (month, length = 'short') =>
  new Date(month + '-01').toLocaleDateString('en-US', { month: length, timeZone: 'UTC' });
const monthYear = (month) => `${monthName(month)} ${month.slice(0, 4)}`;
const dateLabel = (date, year = true) =>
  `${monthName(date.slice(0, 7))} ${Number(date.slice(8))}${year ? ', ' + date.slice(0, 4) : ''}`;

function dateRange(start, end, year = true) {
  if (start === end) return dateLabel(start, year);
  if (start.slice(0, 4) !== end.slice(0, 4)) return `${dateLabel(start)} – ${dateLabel(end)}`;
  if (start.slice(0, 7) !== end.slice(0, 7)) return `${dateLabel(start, false)} – ${dateLabel(end, year)}`;
  return `${dateLabel(start, false)}–${Number(end.slice(8))}${year ? ', ' + end.slice(0, 4) : ''}`;
}

function svg(width, height, title, content, theme) {
  const colors = (i) => {
    const { ink, muted, week, day, contour } = theme;
    return `svg{background:${i ? '#fff' : '#0d1117'}}text{fill:${ink[i]}}.weekday{fill:${muted[i]}}.axis{stroke:${muted[i]}}
.week{fill:${week[i]}}.day{fill:${day[i]}}.month{fill:${contour[i]}}`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">
<title id="title">${escape(title)}</title>
<style>
text{font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums}
.number,.heading{font-weight:600}.heading{font-size:15px}.weekday{font-size:12px}
.axis{stroke-opacity:.45}
${colors(0)}
@media(prefers-color-scheme:light){${colors(1)}}
</style>
${content}
</svg>\n`;
}

function label(x, y, text, style = '', anchor = 'start') {
  return `<text x="${round(x)}" y="${round(y)}" class="${style}" text-anchor="${anchor}">${escape(text)}</text>`;
}

function weekChart(weeks, max, alt, mobile, theme) {
  const width = mobile ? 344 : 840;
  const panel = mobile ? width : (width - 32) / 2;
  const height = 144;
  const charts = weeks.map(({ start, end, total, days }, i) => {
    const x = mobile ? 0 : weeks.length === 1 ? (width - panel) / 2 : i * (panel + 32);
    const y = mobile ? i * (height + 20) : 0;
    const top = Math.max(...days.map((d) => d.count));
    const step = panel / 7;
    const bars = days.map(({ count, date }) => {
      // Keep the same Sunday-first calendar and vertical scale on both panels.
      const center = (weekday(date) + 0.5) * step;
      const h = max ? (68 * count) / max : 0;
      const bar = count
        ? `<rect x="${round(center - 0.27 * step)}" y="${round(118 - h)}" width="${round(step * 0.54)}" height="${round(h)}" rx="3" opacity="${count === top ? 1 : 0.68}"/>`
        : '';
      return (
        bar +
        label(center, 111 - h, number(count), 'number', 'middle') +
        label(center, 137, weekdays[weekday(date)], 'weekday', 'middle')
      );
    });
    return `<g transform="translate(${x} ${y})" class="${i ? 'day' : 'week'}">
${label(3, 17, dateRange(start, end), 'heading')}
${label(panel - 3, 17, contributions(total), 'heading', 'end')}
<path class="axis" d="M3 119H${panel - 3}"/>
${bars.join('\n')}
</g>`;
  });
  return svg(width, mobile && weeks.length === 2 ? height * 2 + 20 : height, alt, charts.join('\n'), theme);
}

function monthChart(months, max, alt, mobile, theme) {
  const width = mobile ? 344 : 840;
  const row = 22;
  const barWidth = width - 100 - Math.max(34, number(max).length * 9);
  const bars = months.map(({ month, total }, i) => {
    const y = row * i;
    const w = max ? round((barWidth * total) / max) : 0;
    return (
      label(3, y + 16, monthYear(month)) +
      `<rect x="87" y="${y + 6}" width="${w}" height="10" rx="2" class="month"/>` +
      label(width - 3, y + 16, number(total), 'number', 'end')
    );
  });
  return svg(width, months.length * row, alt, bars.join('\n'), theme);
}

function picture(name, alt) {
  // GitHub's profile sidebar takes space from the README starting at 768px.
  return `<p>
  <picture>
    <source media="(max-width: 700px), (min-width: 768px) and (max-width: 919px)" srcset="${assets}/${name}-mobile.svg">
    <img src="${assets}/${name}.svg" width="100%" alt="${escape(alt)}">
  </picture>
</p>`;
}

function comparison({ days, weekly, months, peakDay, peakWeek, peakMonth, weekOfDay, stats }) {
  if (!stats.total) return 'No contributions were recorded in this period.';
  const day = days[peakDay],
    week = weekly[peakWeek],
    month = months[peakMonth];
  if (days.length === 1)
    return `GitHub recorded ${contributions(day.count)} on ${dateLabel(day.date)}, the only date in this snapshot.`;
  const total = weekly[weekOfDay].total;
  const active = week.days.filter((d) => d.count).length;
  const repeated = (date) =>
    months.some((m) => m.month.endsWith(date.slice(4, 7)) && m.month !== date.slice(0, 7));
  const dayName = dateLabel(day.date, repeated(day.date));
  const period = dateRange(week.start, week.end, repeated(week.start) || repeated(week.end));
  const name = monthName(month.month, 'long') + (repeated(month.month) ? ' ' + month.month.slice(0, 4) : '');
  const tied = weekly.filter((w) => w.total === week.total).length > 1;
  const which = tied ? 'one of my busiest weeks' : 'my busiest week';
  const on =
    active === 7
      ? 'all seven days'
      : active === week.days.length
        ? `all ${active} days shown`
        : `${active} of the ${week.days.length} days shown`;
  const summary =
    day.count === total
      ? `${dayName} accounted for ${total === 1 ? 'the only contribution' : 'all ' + contributions(total)} recorded that week.`
      : `${dayName} accounted for ${number(day.count)} of the week’s ${contributions(total)}.`;
  const weekSummary =
    week.days.length === 1
      ? 'Only one day of that week falls within the snapshot.'
      : weekOfDay === peakWeek
        ? `My busiest day fell in ${which} (${period}), with activity on ${on}.`
        : `In ${which}, ${period}, I contributed on ${on}.`;
  const monthTie = months.filter((m) => m.total === month.total).length > 1;
  const dayTie = days.filter((d) => d.count === day.count).length > 1;
  const tieNote = dayTie || tied || monthTie ? ' Ties use the earliest date.' : '';
  return `${summary} ${weekSummary} ${name} ${monthTie ? 'tied for' : 'was'} the busiest month with ${contributions(month.total)}.${tieNote}`;
}

function streaks({ contrib, stats, days }) {
  if (!stats.longest) return '';
  function describe(length, dates) {
    const start = days.findIndex((d) => d.date === dates?.start);
    let range = '';
    if (dates?.start || dates?.end) {
      if (
        start < 0 ||
        days[start + length - 1]?.date !== dates.end ||
        days.slice(start, start + length).some((d) => !d.count)
      )
        throw new Error('Inconsistent streak dates.');
      range = ` (${dateRange(dates.start, dates.end)})`;
    }
    return `${number(length)} day${length === 1 ? '' : 's'}${range}`;
  }
  const longest = describe(stats.longest, contrib?.longest_streak);
  if (!stats.streak) return ` There is no current streak. My longest streak was ${longest}.`;
  const current = describe(stats.streak, contrib?.current_streak);
  if (current === longest) return ` My current streak of ${current} is also my longest.`;
  return ` My current streak is ${current}. My longest streak was ${longest}.`;
}

function languageLegend({ list, stats }) {
  const scope = !stats.private ? 'public' : !stats.public ? 'private' : 'public and private';
  if (!stats.repos)
    return `<p>No ${stats.private === null ? 'public ' : ''}repositories were available for this snapshot.</p>`;
  const coverage =
    stats.repos === 1
      ? `The ${scope} repository in this snapshot ${stats.code ? 'contains code' : 'has no detected code'}.`
      : `${number(stats.code)} of ${number(stats.repos)} ${stats.private === null ? 'public ' : ''}repositories ${stats.code === 1 ? 'contains' : 'contain'} code.`;
  if (!list.length) return `<p>${coverage} No language data is available after excluding TeX.</p>`;
  const items = list.map(([name, share]) => `${escape(name)}&nbsp;<strong>${share.toFixed(2)}%</strong>`);
  return `<p>${coverage} Percentages use bytes from the default branches of my ${scope} repositories, excluding TeX.</p>
<p>${items.join(' · ')}</p>`;
}

export function details(model, theme = profileTheme) {
  const { days, weekly, months, stats, peakDay, peakWeek, weekOfDay, peakMonth } = model;
  const weeks = [weekly[peakWeek]];
  if (weekOfDay !== peakWeek) weeks.push(weekly[weekOfDay]);
  const weekAlt = weeks
    .map(
      (w) =>
        `${dateRange(w.start, w.end)}, ${contributions(w.total)}. ` +
        w.days.map((d) => `${weekdays[weekday(d.date)]} ${number(d.count)}`).join(', ') +
        '.',
    )
    .join(' ');
  const monthAlt =
    'Monthly contributions. ' +
    months.map((m) => `${monthYear(m.month)} ${number(m.total)}`).join(', ') +
    '.';
  const files = {};
  for (const mobile of [false, true]) {
    const suffix = mobile ? '-mobile.svg' : '.svg';
    files['weeks' + suffix] = weekChart(weeks, days[peakDay].count, weekAlt, mobile, theme);
    files['months' + suffix] = monthChart(months, months[peakMonth].total, monthAlt, mobile, theme);
  }
  const range = dateRange(days[0].date, days.at(-1).date);
  const active =
    days.length === 1
      ? stats.days
        ? '1 active day'
        : 'No active days'
      : `${number(stats.days)} of ${number(days.length)} days active`;
  const average = stats.days
    ? ` · ${stats.average.toFixed(1)} contribution${stats.average === 1 ? '' : 's'} per active day`
    : '';
  const updated = new Date(Date.parse(stats.updated) + 8 * 3600_000).toISOString();
  const markdown = `<details>
<summary>My busiest day vs. my busiest week</summary>
${picture('weeks', weekAlt)}
<p>${comparison(model)}</p>
</details>

<details>
<summary>Monthly totals, languages &amp; tools</summary>
<h4>GitHub contributions</h4>
<p>${range} · ${active}${average}.</p>
${picture('months', monthAlt)}
<p>Weeks start on Sunday. Totals for partial weeks and months cover only the dates shown.${streaks(model)}</p>
<h4>Languages by code size</h4>
${languageLegend(model)}
<h4>Projects &amp; tools</h4>
<p><strong>Vision</strong> · Face ID, presentation attack detection, segmentation, object detection and <a href="https://github.com/Chi-An-Chen/CAFANet">virtual try-on</a>.</p>
<p><strong>Applied AI</strong> · <a href="https://chi-an-chen.github.io/personal-website/work/#detail-retrieval">Admissions Q&amp;A</a> with retrieval, SQL and APIs on Cloud Run. Separate <a href="https://github.com/Chi-An-Chen/LangChain_RAG">LangChain / LangGraph demo</a>.</p>
<p><a href="https://github.com/Chi-An-Chen/Chi-An-Chen/tree/main/data">Data snapshot</a> · ${dateLabel(updated.slice(0, 10))} · ${updated.slice(11, 16)} UTC+8</p>
</details>`;
  return { markdown, files };
}
