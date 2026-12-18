// All dates in GitHub's calendar are civil dates, never viewer-local instants.
const short = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parts = (date) => date.split('-').map(Number);
const month = (date) => short[parts(date)[1] - 1];
export const dayLabel = (date) => month(date) + ' ' + parts(date)[2];

export function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function periodLabel(days, width = 846) {
  function format(date) {
    const [year, , day] = parts(date);
    if (width < 280) return month(date) + ' ' + year;
    return day + ' ' + month(date) + ' ' + (width < 318 ? '’' + String(year).slice(2) : year);
  }
  const start = days[0].date,
    end = days.at(-1).date;
  return start === end ? format(start) : format(start) + ' – ' + format(end);
}

export function languageLabel(name, index, languages, width) {
  if (index === 5) return 'Other (' + (languages.length - 5) + ')';
  const chars = Array.from(name);
  const limit = width < 290 ? 15 : 22;
  return escapeXml(chars.length <= limit ? name : chars.slice(0, limit - 1).join('') + '…');
}

function weekLabel({ start, end }) {
  if (start === end) return dayLabel(start);
  const right = start.slice(0, 7) === end.slice(0, 7) ? parts(end)[2] : dayLabel(end);
  return dayLabel(start) + '–' + right;
}

export function describe({ stats, days, list }) {
  const shares = list.map(([name, percent]) => name + ' ' + percent.toFixed(2) + '%').join(', ');
  return [
    periodLabel(days) +
      '. ' +
      stats.total.toLocaleString('en-US') +
      ' contributions, ' +
      stats.days +
      ' active days.',
    'Current streak ' + stats.streak + ' days, longest ' + stats.longest + ' days.',
    'LLMs (VeriTool), VLMs (CROP), computer vision, edge and backend.',
    stats.repos +
      ' repositories (' +
      (stats.private === null ? 'public only' : stats.public + ' public, ' + stats.private + ' private') +
      ').',
    shares ? 'Code bytes excluding TeX: ' + shares + '.' : 'No non-TeX language data.',
  ].join(' ');
}

// Start with the two most informative weeks. Never place a label across another
// peak or the widget edge. If both events share a week, emit only one marker.
export function annotations(model, points, width, size) {
  const { weekly, months, days, peakDay, peakMonth, peakWeek, weekOfDay, stats } = model;
  if (!stats.total) return [];
  const mobile = width < 460;
  const result = [];
  for (const index of new Set([peakWeek, weekOfDay])) {
    const first = index === peakWeek;
    const [x, y] = points[index];
    const { start, end, total } = weekly[index];
    const peak = months[peakMonth];
    const day = days[peakDay];
    // The month detail must refer to a month touched by the labelled week.
    const monthNote = [start, end].some((t) => t.startsWith(peak.month))
      ? peak.total +
        ' in ' +
        new Date(peak.month + '-01T00:00Z').toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
      : '';
    const detail = width <= 585 ? '' : index === weekOfDay ? day.count + ' on ' + dayLabel(day.date) : monthNote;
    const title = weekLabel(weekly[index]);
    const labelWidth = Math.ceil(size * 0.56 * Math.max((title + ' · ' + total).length, detail.length));
    const gap = mobile ? 15 : 30;
    const choices = first ? [1, -1] : [-1, 1];
    let placed = null;
    for (const lift of [0, 19, 37]) {
      for (const side of choices) {
        const textX = x + side * gap,
          baseline = y - (mobile ? 11 : 12) - lift;
        const left = side === 1 ? textX : textX - labelWidth;
        const right = left + labelWidth;
        const top = baseline - size,
          bottom = baseline + (detail ? 22 : 4);
        if (left < 8 || right > width - 8 || top < (mobile ? 93 : 75)) continue;
        if (
          result.some(
            (b) =>
              b.box &&
              left < b.box.right + 5 &&
              right > b.box.left - 5 &&
              top < b.box.bottom + 4 &&
              bottom > b.box.top - 4,
          )
        )
          continue;
        if (points.some(([px, py]) => px >= left - 3 && px <= right + 3 && py < bottom + 3)) continue;
        placed = { side, textX, baseline, box: { left, right, top, bottom } };
        break;
      }
      if (placed) break;
    }
    result.push({ first, x, y, title, total, detail, ...placed });
  }
  return result;
}
