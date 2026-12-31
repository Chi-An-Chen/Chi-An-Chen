import { readFileSync } from 'node:fs';
import { profileTheme } from './widget_theme.mjs';
import { escapeXml, languageLabel, periodLabel, describe, annotations } from './widget_labels.mjs';
const MOTION = readFileSync(new URL('./widget_motion.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/ *([:;,{}]) */g, '$1')
  .trim();
const BASE_STYLE =
  "text{font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;font-variant-numeric:tabular-nums}.trace,.light,.beacon,.sf-event{opacity:0}.sf-event,.sf-base{transform-origin:50% 50%;transform-box:fill-box;animation-fill-mode:both;animation-timing-function:linear}";
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const round = (x) => Math.round(x * 100) / 100,
  seq = (n, fn) => range(n, fn).join('');
// Geometric helpers only accept trusted markup. Snapshot labels are escaped
// before insertion, and external resources are deliberately not supported.
const path = (d, color, attrs = '') => `<path d="${d}" fill="${color}" ${attrs}/>`;
const circle = (x, y, r, color, attrs = '') =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${r}" fill="${color}" ${attrs}/>`;
const rect = (x, y, w, h, color, r = 0, attrs = '') =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${r}" fill="${color}" ${attrs}/>`;
const rule = (x, y, x2, y2, color, z = 1, attrs = '') =>
  path(
    `M${round(x)} ${round(y)}L${round(x2)} ${round(y2)}`,
    'none',
    `stroke="${color}" stroke-width="${z}" ${attrs}`,
  );
const group = (x, y, body, tf = '') => `<g transform="translate(${round(x)} ${round(y)}) ${tf}" >${body}</g>`;
const label = (x, y, size, t, color, weight = 500, anchor = 'start', space = 0) =>
  `<text x="${round(x)}" y="${round(y)}" font-size="${round(size)}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" letter-spacing="${space}" >${t}</text>`;
function grad(id, arr, [x1, y1, x2, y2] = [0, 0, 1, 1]) {
  const stops = arr
    .map(
      ([color, opacity = 1, offset], i) =>
        `<stop offset="${offset ?? i / (arr.length - 1)}" stop-color="${color}" stop-opacity="${opacity}"/>`,
    )
    .join('');
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops}</linearGradient>`;
}
const radial = (id, c, opacity = 1, mid = 0.57) =>
  `<radialGradient id="${id}"><stop stop-color="${c}" stop-opacity="${opacity}"/><stop offset=".55" stop-color="${c}" stop-opacity="${mid}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const fill = (id) => `url(#${id})`;
const glow = (x, y, rx, ry, f, op = 1) =>
  `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(rx)}" ry="${round(ry)}" fill="${fill(f)}" opacity="${op}"/>`;
const stroke = (c, w, o = 1, more = '') =>
  ` stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round" ${more}`;

export function renderBoard(model, w, play = true, theme = profileTheme) {
  const { stats, languages, list, days, peakWeek, weekOfDay } = model;
  const weekly = model.weekly.map((week) => week.total);
  const palette = new Map();
  // CSS variables let one image respond to the embedding page's color scheme.
  function tone(dark, light) {
    const key = String(dark) + '/' + String(light);
    if (!palette.has(key)) palette.set(key, { id: '--v' + palette.size, dark, light });
    const { id } = palette.get(key);
    return 'var(' + id + ',' + dark + ')';
  }
  // W and H are the contribution panel size. C and ch describe each lower card.
  const mob = w < 606,
    sm = w < 460,
    tiny = w < 292,
    gap = w < 620 ? 10 : 13,
    pad = w < 420 ? 4 : 6;
  const W = w - 2 * pad,
    C = mob ? W : (W - gap) / 2,
    H = sm ? 276 : Math.min(311, Math.max(258, Math.round(W * 0.346))),
    ch = Math.max(284, Math.min(343, Math.round(C * 0.798))),
    R = sm ? 13 : 17;
  const h = H + (mob ? 2 * ch + gap : ch) + gap + 2 * pad + 3;
  const color = (pair) => tone(...pair);
  const text = color(theme.ink),
    dim = color(theme.muted),
    divider = dim,
    weekInk = color(theme.week),
    dayInk = color(theme.day),
    wave = color(theme.wave),
    contour = color(theme.contour),
    colors = theme.code.map(color);
  const [lit, shade, reflected] = theme.pane.map(color);
  const white = '#fff';
  let defs =
    grad('pane', [
      [lit, 0.98],
      [shade, 0.97, 0.55],
      [reflected, 0.98],
    ]) +
    // The two oblique highlights fade along the rim instead of outlining the whole card.
    grad('edge', [
      [white, tone(0.73, 1)],
      [white, tone(0.17, 0.55), 0.16],
      [white, tone(0.05, 0.25), 0.46],
      [white, tone(0.1, 0.62), 0.77],
      [white, tone(0.53, 1)],
    ]) +
    grad('bevel', [
      [white, tone(0.12, 0.84)],
      [white, 0, 0.21],
      [white, 0, 0.62],
      [white, tone(0.04, 0.32), 0.88],
      [white, tone(0.1, 0.9)],
    ]) +
    grad(
      'rimLight',
      [
        [white, 0],
        [white, 0.58, 0.19],
        [white, 0, 0.4],
        [white, 0, 0.72],
        [white, 0.4, 0.92],
        [white, 0],
      ],
      [0, 0, 1, 0],
    ) +
    grad(
      'sheen',
      [
        [white, 0],
        [white, tone(0.014, 0.12), 0.32],
        [white, tone(0.048, 0.32), 0.44],
        [white, tone(0.04, 0.28), 0.49],
        [white, 0, 0.58],
      ],
      [0.07, 0, 0.87, 0.42],
    ) +
    grad('wave', [[wave], [weekInk], [wave]], [0, 0, 1, 0]) +
    grad(
      'under',
      [
        [wave, theme.wash],
        [contour, round(theme.wash * 0.55)],
        [contour, 0],
      ],
      [0, 0, 0, 1],
    ) +
    grad(
      'beam',
      [
        [white, 0],
        [white, 0.16],
        [white, 0.95],
        [white, 0.04],
        [white, 0],
      ],
      [0, 0, 1, 0],
    ) +
    radial('reflection', white, 1, 0.32) +
    radial('bounce', contour, 1, 0.28) +
    '<filter id="shadow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.6"/></filter>';
  function glass(k, x, y, bw, bh, content) {
    // Every inset is a true circular arc sharing the same centre (R, R).
    const frame = (d, paint, attrs = '') => rect(d, d, bw - 2 * d, bh - 2 * d, paint, R - d, attrs);
    const front = k === 'hero';
    defs += '<clipPath id="mask' + k + '">' + frame(1, white) + '</clipPath>';
    let layer =
      frame(
        1,
        '#09090c',
        'opacity="' + tone(0.39, 0.13) + '" filter="url(#shadow)" transform="translate(0,2.4)"',
      ) +
      frame(1, fill('pane'), stroke('#0f1118', 1.1, tone(0.65, 0.19))) +
      '<g clip-path="url(#mask' +
      k +
      ')">' +
      glow(bw * 0.13, -bh * 0.14, bw * 0.53, bh * 0.66, 'reflection', tone(0.065, 0.57)) +
      glow(bw * 0.93, bh * 1.06, bw * 0.55, bh * 0.61, 'bounce', front ? 0.105 : 0.068) +
      frame(1, fill('sheen'), 'opacity="' + theme.sheen + '"') +
      glow(bw * 0.18, 0, bw * 0.28, 8, 'reflection', tone(0.16, 0.76)) +
      glow(bw * 0.9, bh, bw * 0.23, 7, 'reflection', tone(0.12, 0.72)) +
      frame(3.5, 'none', stroke(fill('bevel'), 5, 0.56)) +
      frame(2.7, 'none', stroke(fill('bevel'), 1.5)) +
      frame(1.8, 'none', stroke(fill('rimLight'), 1.5, tone(0.46, 0.86))) +
      content;
    if (front && play)
      layer +=
        '<g class="light">' +
        path('M0 0h160L45 ' + bh + 'h-160Z', fill('beam'), 'opacity=".045"') +
        rect(-25, 1, 155, 1.4, fill('beam')) +
        rect(-95, bh - 3.4, 137, 1.5, fill('beam')) +
        '</g>';
    layer += '</g>' + frame(1.45, 'none', stroke(fill('edge'), 0.9));
    return group(x, y, layer);
  }
  function hero() {
    const m = sm ? 16 : W < 650 ? 21 : 27,
      n = sm ? Math.min(27, W * 0.085) : Math.min(36, W * 0.047);
    const iconWidth = n * 0.97,
      x = m + iconWidth + 11,
      sy = sm ? 32 : 38;
    let u = group(
      m,
      sy - 11,
      path('M1 1L11 11L1 21', 'none', stroke(weekInk, 4.7)) +
        rect(13.3, 19, 15.3, 4.6, dayInk, 2, 'class="cursor"'),
      'scale(' + round(iconWidth / 29) + ')',
    );
    u += label(x, sy + 9, n, 'Chi-An Chen', text, 640, 'start', -0.03 * n);
    u += label(
      x,
      sy + (sm ? 29 : 32),
      sm ? 13 : Math.min(16, W * 0.0238),
      'AI research &amp; engineering',
      dim,
      500,
      'start',
      -0.23,
    );
    if (sm) {
      u += label(m, 87, tiny ? 10.6 : 11.8, W < 266 ? 'Contributions' : 'Weekly contributions', dim, 650);
      u += label(W - m, 87, tiny ? 10.6 : 11.6, periodLabel(days, W), dim, 450, 'end', -0.08);
    } else {
      u += label(
        W - m,
        sy + 4,
        Math.max(13, Math.min(16, W * 0.022)),
        'Weekly contributions',
        text,
        600,
        'end',
        -0.24,
      );
      u += label(
        W - m,
        sy + 26,
        Math.max(11.5, Math.min(14, W * 0.019)),
        periodLabel(days),
        dim,
        490,
        'end',
        -0.09,
      );
    }
    const baseY = H - (sm ? 73 : 76),
      amp = baseY - (sm ? 124 : 109),
      dx = (W - 2 * m) / Math.max(1, weekly.length - 1),
      X = (i) => (weekly.length === 1 ? W / 2 : m + dx * i);
    const val = weekly.map((v) => v / Math.max(1, weekly[peakWeek]));
    const points = val.map((v, i) => [X(i), baseY - v * amp]);
    // The front line passes through the weekly totals. The curves behind it
    // are decoration, not independent data series.
    const length = points.length;
    const curve = (pts) => {
      let s = 'M' + round(pts[0][0]) + ' ' + round(pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const [x1, y1] = pts[i - 1],
          [x2, y2] = pts[i],
          gap = (x2 - x1) * 0.415;
        s +=
          'C' +
          round(x1 + gap) +
          ' ' +
          round(y1) +
          ' ' +
          round(x2 - gap) +
          ' ' +
          round(y2) +
          ' ' +
          round(x2) +
          ' ' +
          round(y2);
      }
      return s;
    };
    const trace = curve(points);
    // The rake lines are anchored to real peaks and stay behind the plotted data.
    if (theme.ripples && stats.total && length > 1) {
      const rings = sm ? 5 : 8;
      const spread = sm ? 4 : 6;
      for (const index of new Set([peakWeek, weekOfDay])) {
        const [px, py] = points[index];
        u += seq(rings, (i) =>
          circle(px, py, 9 + i * spread, 'none', stroke(contour, 0.8, round(0.23 * (1 - i / rings)))),
        );
      }
    }
    const waveArea = trace + ' L' + (W - m) + ' ' + (baseY + 19) + ' H' + m + 'Z';
    if (stats.total && length > 1) u += path(waveArea, fill('under'));
    const zero = baseY + 9;
    u += seq(weekly.length, (i) =>
      rule(X(i), zero, X(i), zero + (i % 4 === 0 ? 5 : 2.5), dim, 0.83, 'opacity=".55"'),
    );
    if (stats.total && length > 1)
      u +=
        '<g class="ribbons">' +
        seq(theme.lines, (j) => {
          const t = (j + 1) / (theme.lines + 1);
          const f = points.map(([a, b], i) => {
            const q = Math.sin(i * 0.41 + t * 3.9),
              k = Math.sin(t * Math.PI) * theme.drift;
            return [
              a + dx * 1.35 * q * k,
              baseY -
                (baseY - b) * (1 - t) * (1 - 0.19 * k) +
                6 * t +
                Math.cos(i * 0.54 - t * 4.5) * k * amp * 0.078,
            ];
          });
          return path(curve(f), 'none', stroke(contour, sm ? 0.55 : 0.77, round((1 - t) * 0.55 + 0.08)));
        }) +
        '</g>';
    u += path(trace, 'none', stroke(fill('wave'), sm ? 1.45 : 1.96, 0.98));
    if (stats.total && play)
      u += path(
        trace,
        'none',
        stroke(
          tone('#fff', '#13151d'),
          sm ? 2.6 : 3.4,
          0.92,
          'pathLength="1" stroke-dasharray=".084 1.1" class="trace"',
        ),
      );
    u += seq(length, (i) =>
      i != peakWeek && i != weekOfDay && weekly[i]
        ? circle(X(i), points[i][1], sm ? 0.89 : 1.52, text, 'opacity=".87"')
        : '',
    );
    const markSize = sm ? (tiny ? 10.3 : 11.1) : Math.min(14, W * 0.021 + 1);
    for (const { first, x, y, title, total, detail, side, textX, baseline } of annotations(
      model,
      points,
      W,
      markSize,
    )) {
      const co = first ? weekInk : dayInk;
      const rad = sm ? 3.15 : 4.3;
      if (y + 6 < baseY)
        u += rule(x, y + 6, x, baseY + 5, co, 1.12, 'stroke-dasharray="2.3 3.1" opacity=".8"');
      if (side) {
        const anchor = side === 1 ? 'start' : 'end';
        const leadY = baseline - (sm ? 2 : 4);
        u += path(
          'M' +
            round(x) +
            ' ' +
            round(y) +
            ' L' +
            round(x + side * (sm ? 7 : 13)) +
            ' ' +
            round(leadY) +
            ' H' +
            round(textX - side * 4),
          'none',
          stroke(co, 1.14),
        );
        u += label(
          textX,
          baseline,
          markSize,
          title + ' · <tspan font-weight="760">' + total + '</tspan>',
          co,
          600,
          anchor,
          -0.18,
        );
        if (detail)
          u += label(textX, baseline + 18, Math.min(13, W * 0.019), detail, text, 510, anchor, -0.16);
      }
      if (play)
        u += circle(
          x,
          y,
          7.4,
          'none',
          stroke(co, 1.7, 1, 'class="beacon ' + (first ? 'peak-week' : 'peak-day') + '"'),
        );
      u += circle(x, y, rad + 2.2, shade) + circle(x, y, rad, co);
    }
    const metrics = [
      [stats.total.toLocaleString('en-US'), 'Contributions'],
      [stats.days, 'Active days'],
      [stats.streak + 'd', sm ? 'Streak' : 'Current streak'],
      [stats.longest + 'd', sm ? 'Longest' : 'Longest streak'],
    ];
    const anchors = sm ? [0.19, 0.454, 0.688, 0.877] : [0.155, 0.392, 0.616, 0.845];
    metrics.forEach(([v, t], i) => {
      const a = W * anchors[i],
        vsz = sm ? Math.min(W * 0.071, 24) : Math.min(W * 0.037, 28);
      if (sm && tiny && i === 0) t = 'Total';
      if (!sm && W > 735) {
        const a2 = [m, 0.309 * W, 0.527 * W, 0.762 * W][i];
        u += label(
          a2,
          H - 22,
          vsz,
          v +
            '<tspan dx="7" font-size="13.4" font-weight="500" letter-spacing="-.12" fill="' +
            dim +
            '">' +
            t.toLowerCase() +
            '</tspan>',
          text,
          660,
          'start',
          -0.84,
        );
      } else {
        u += label(a, H - 31, vsz, v, text, 670, 'middle', -0.65);
        u += label(a, H - 14, sm ? Math.min(11.3, W * 0.0375) : 12.2, t, dim, 520, 'middle', -0.1);
      }
    });
    return u;
  }
  // Skills begin after the chart. Only one short sequence is played per load.
  const sStart = 1.66,
    sDuration = 1.08,
    step = 0.72;
  const aDelay = (i) => round(sStart + i * step);
  function anim(i, k, content, base = false) {
    if (!play) return base ? content : '';
    return `<g class="${base ? 'sf-base' : 'sf-event'}" style="animation-name:${k};animation-delay:${aDelay(i)}s;animation-duration:${sDuration}s">${content}</g>`;
  }
  const eyePath = 'M1.3 13Q6 4.5 13 4.5T24.7 13Q20 21.5 13 21.5T1.3 13Z';
  const shape = 'M5.5 17.8Q2 6.5 19.7 4.5Q22.4 21.8 8.4 20.1Q6.7 19.5 5.5 17.8Z';
  const light = white;
  defs +=
    radial('halo', wave, tone(0.16, 0.1), tone(0.07, 0.04)) +
    '<clipPath id="sf-eye">' +
    path(eyePath, 'white') +
    '</clipPath>';
  function icon(i, x, y) {
    const c = weekInk,
      s = C < 285 ? 0.88 : C < 342 ? 1.01 : 1.16;
    const pen = (p, z = 1.8, q = c, op = 1, ex = '') => path(p, 'none', stroke(q, z, op, ex));
    const ring = (x, y, r, z = 1.5, q = c) => circle(x, y, r, 'none', stroke(q, z));
    const event = (k, o, b = false) => anim(i, k, o, b);
    let obj = '';
    if (i === 0) {
      obj = pen('M2.3 6a4 4 0 0 1 4-4h13.4a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H11l-7 4v-4.7A4 4 0 0 1 2.3 16Z');
      obj += event('rest', pen('M7 8l3.3 3.2L7 14.6m6.4-.2h5.2', 1.95), true);
      obj += ['dotA', 'dotB', 'dotC'].map((k, j) => event(k, circle(7.5 + j * 5.5, 11.2, 1.58, c))).join('');
      obj += event(
        'verify',
        pen('M7.7 11.3l3.7 3.8 7.3-8', 2.55, c, 1, 'pathLength="1" stroke-dasharray="1 1.05"'),
      );
    } else if (i === 1) {
      obj = event(
        'crop',
        pen(
          'M2 8V4a2 2 0 0 1 2-2h4M18 2h4a2 2 0 0 1 2 2v4m0 10v4a2 2 0 0 1-2 2h-4M8 24H4a2 2 0 0 1-2-2v-4',
          1.7,
        ),
        true,
      );
      obj +=
        path(shape, c, 'fill-opacity=".1"') +
        pen(shape, 1.48) +
        pen('M4.4 21.4Q8 16 15.8 10M9.7 15.8l-.4-3.3M12 14l3.1 0.2', 1.25);
      obj += event(
        'rowScan',
        rect(1, 9.7, 24, 4.4, c, 2, 'opacity=".18"') + rect(0.8, 12.6, 24.4, 1.3, c, 0.65),
      );
      obj += event('locate', rect(11.6, 5.8, 8.3, 8.3, 'none', 2.1, stroke(c, 1.35)));
      obj += event('spot', circle(15.7, 9.95, 2.25, c) + circle(15.7, 9.95, 0.8, shade));
    } else if (i === 2) {
      obj = pen(eyePath, 1.8) + ring(13, 13, 4.4, 1.7);
      obj +=
        '<g clip-path="url(#sf-eye)">' +
        event(
          'maskIn',
          rect(0, 3, 26, 20, c, 0, 'opacity=".8"') + circle(13, 13, 4.48, shade) + circle(13, 13, 2, c),
        ) +
        '</g>';
      obj += event(
        'colScan',
        rect(10.8, 1.7, 4.4, 22.6, c, 2, 'opacity=".16"') + rect(12.3, 1.5, 1.45, 23, c, 0.72),
      );
    } else {
      obj =
        rect(5, 5, 16, 16, 'none', 3.2, stroke(c, 1.75)) +
        rect(9.6, 9.6, 6.8, 6.8, 'none', 1.33, stroke(c, 1.6)) +
        pen('M10 1v4m6-4v4M10 21v4m6-4v4M1 10h4m-4 6h4m16-6h4m-4 6h4', 1.75);
      obj += event('dataIn', rect(4, 8.7, 6, 2.6, c, 1.3) + rect(1.6, 14.7, 6, 2.6, c, 1.3));
      obj += event(
        'execute',
        rect(6.8, 6.8, 12.4, 12.4, c, 3, 'opacity=".27"') +
          rect(9, 9, 8, 8, c, 1.7) +
          circle(13, 13, 1.8, light),
      );
      obj += event('dataOut', rect(16, 11.5, 8, 3, c, 1.5) + circle(22.5, 13, 1.2, light));
    }
    return group(x - 13 * s, y - 13 * s, obj, 'scale(' + s + ')');
  }
  const m = C < 290 ? 14 : C < 350 ? 18 : 23,
    fs = Math.min(24, Math.max(20, C * 0.061)),
    bodySize = Math.max(12, Math.min(14.4, C * 0.04)),
    ytitle = C < 340 ? 37 : 42;
  function skills() {
    let u = label(m, ytitle, fs, 'Skills', text, 630, 'start', -0.65);
    const items = [
      ['LLMs', 'VeriTool', 'Reasoning &amp; answer verification'],
      ['VLMs', 'CROP', 'Visual grounding &amp; fine-tuning'],
      ['Computer vision', '', 'FacePAD · segmentation · virtual try-on'],
      ['Edge &amp; backend', '', 'Go · Python · ONNX · TensorRT · Jetson'],
    ];
    const sp = (ch - ytitle - 20) / 4;
    items.forEach(([head, sub, desc], i) => {
      const y = ytitle + 13 + sp * i,
        tx = m + (C < 285 ? 29 : C < 342 ? 34 : 41),
        ix = m + (tx - m) * 0.365,
        iy = y + sp * 0.518;
      u += anim(
        i,
        'wash',
        glow(ix, iy, Math.min(68, C * 0.17), sp * 0.75, 'halo') +
          glow(ix - 10, iy, 15, sp * 0.47, 'halo', 0.48),
      );
      u += rule(tx, y, C - m, y, divider, 0.72, 'opacity="' + tone(0.2, 0.22) + '"');
      u += icon(i, ix, iy);
      u += label(tx, y + sp * 0.432, Math.min(17, bodySize + 2.25), head, text, 600, 'start', -0.21);
      if (sub) u += label(C - m, y + sp * 0.432, Math.min(14, bodySize), sub, weekInk, 600, 'end', -0.06);
      let short = desc;
      if (C < 282 && i === 2) short = 'FacePAD · segmentation · try-on';
      if (C < 282 && i === 3) short = 'Go · Python · ONNX · TensorRT';
      u += label(
        tx,
        y + sp * 0.432 + Math.min(22, sp * 0.375),
        Math.min(bodySize, (C - 2 * m - 34) / 17.45),
        short,
        dim,
        430,
        'start',
        -0.135,
      );
    });
    return u;
  }
  function code() {
    let u = label(m, ytitle, fs, 'Code', text, 630, 'start', -0.65);
    u += label(
      C - m,
      ytitle - 1,
      bodySize,
      languages.length ? languages.length + ' languages by size' : 'No language data',
      dim,
      500,
      'end',
      -0.12,
    );
    const sy = ytitle + 19,
      bw = C - m * 2,
      bh = C < 320 ? 12 : 15;
    defs += '<clipPath id="codeClip">' + rect(m, sy, bw, bh, '#fff', 3.5) + '</clipPath>';
    if (!list.length) u += label(m, sy + 42, bodySize, 'No non-TeX code to display.', dim);
    let band = '',
      a = m;
    list.forEach(([, v], i) => {
      const size = (v * bw) / 100;
      band += rect(a, sy, size, bh, colors[i]);
      if (i && size > 1) band += rule(a, sy, a, sy + bh, shade, 1);
      a += size;
    });
    u += '<g clip-path="url(#codeClip)"><g class="code-bar">' + band + '</g></g>';
    const yy = sy + bh + Math.min(27, ch * 0.078),
      sp = (ch - yy - 75) / Math.max(list.length - 1, 5);
    list.forEach(([k, v], i) => {
      const y = yy + sp * i;
      u += circle(m + 4.6, y - 4.5, 4.5, colors[i]);
      u += label(m + 18, y, bodySize + 0.43, languageLabel(k, i, languages, C), text, 510, 'start', -0.1);
      u += label(C - m, y, bodySize + 0.43, v.toFixed(2) + '%', text, 590, 'end', -0.12);
    });
    u += rule(m, ch - 55, C - m, ch - 55, divider, 0.78, 'opacity="' + tone(0.25, 0.28) + '"');
    const foot = Math.min(bodySize, Math.max(11, (C - 2 * m) / 20.8));
    u += label(
      m,
      ch - 23,
      foot + 0.4,
      stats.repos + (C < 305 ? ' repos' : ' repositories'),
      text,
      650,
      'start',
      -0.13,
    );
    u += label(
      C - m,
      ch - 23,
      foot,
      stats.private === null ? 'Public only' : stats.public + ' public · ' + stats.private + ' private',
      dim,
      530,
      'end',
      -0.11,
    );
    return u;
  }
  const top = glass('hero', pad, pad, W, H, hero());
  const left = glass('left', pad, pad + H + gap, C, ch, skills());
  const right = glass(
    'right',
    pad + (mob ? 0 : C + gap),
    pad + H + gap + (mob ? ch + gap : 0),
    C,
    ch,
    code(),
  );
  const lightRules = [...palette.values()].map(({ id, light }) => id + ':' + light).join(';');
  const time = (id) => ((0.08 + 0.86 * (id / Math.max(1, weekly.length - 1))) * 1.34).toFixed(3) + 's';
  const styles =
    BASE_STYLE +
    '@media(prefers-color-scheme:light){:root{' +
    lightRules +
    '}}' +
    (play
      ? ':root{--travel:' +
        (W + 240) +
        'px;--week-time:' +
        time(peakWeek) +
        ';--day-time:' +
        time(weekOfDay) +
        '}' +
        MOTION
      : '');
  const desc = escapeXml(describe(model));
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" role="img" aria-labelledby="title description">\n<title id="title">Chi-An Chen — GitHub activity, skills and code</title>\n<desc id="description">' +
    desc +
    '</desc>\n<style>' +
    styles +
    '</style>\n<defs>' +
    defs +
    '</defs>\n' +
    top +
    '\n' +
    left +
    '\n' +
    right +
    '\n</svg>\n'
  );
}
