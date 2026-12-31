#!/usr/bin/env node
// The browser only receives standalone pictures. No browser JS, package install
// or credentials are needed to render the two existing snapshots.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { prepare } from './widget_data.mjs';
import { describe, escapeXml } from './widget_labels.mjs';
import { renderBoard } from './widget_svg.mjs';
import { details } from './widget_details.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const base = 'https://raw.githubusercontent.com/Chi-An-Chen/Chi-An-Chen/main/widgets/';
const start = '<!-- profile-widgets:start -->';
const end = '<!-- profile-widgets:end -->';

// README width narrows again when the GitHub sidebar first appears at 768px.
// These are viewport queries, not a guess that the image is as wide as the page.
export const layouts = [
  ['mobile', 308, '(max-width: 499px)'],
  ['narrow', 486, '(max-width: 679px), (min-width: 768px) and (max-width: 919px)'],
  ['tablet', 650, '(max-width: 1149px)'],
  ['profile', 846, ''],
];

function picture(model) {
  const sources = [];
  for (const [name, , query] of layouts) {
    const file = base + name;
    // Explicit static files also work when an embedded SVG cannot see the
    // user's reduced motion preference. Put the static fallback first per size.
    const reduced = query
      .split(', ')
      .map((q) => (q ? q + ' and ' : '') + '(prefers-reduced-motion: reduce)')
      .join(', ');
    sources.push('  <source media="' + reduced + '" srcset="' + file + '-static.svg">');
    if (query) sources.push('  <source media="' + query + '" srcset="' + file + '.svg">');
  }
  const alt = escapeXml('Chi-An Chen — AI research and engineering. ' + describe(model));
  sources.push('  <img src="' + base + 'profile.svg" width="100%" alt="' + alt + '">');
  return ['<picture>', ...sources, '</picture>'].join('\n');
}

const links = [
  '<strong>Repos</strong> &nbsp; <a href="https://github.com/Chi-An-Chen/LViT-CB">LViT-CB</a> &nbsp; <a href="https://github.com/Chi-An-Chen/FAHU-Mamba">FAHU-Mamba</a> &nbsp; <a href="https://github.com/Chi-An-Chen/codex-working-kit">Working Kit</a>',
  '<strong>Research</strong> &nbsp; <a href="https://chi-an-chen.github.io/personal-website/work/#detail-veritool">VeriTool</a> &nbsp; <a href="https://chi-an-chen.github.io/personal-website/work/#detail-crop">CROP</a>',
];

export function generate(contrib, profile, readme, theme) {
  const data = prepare(contrib, profile, process.env.GH_PROFILE_USER || 'Chi-An-Chen');
  const { markdown, files } = details({ ...data, contrib, profile }, theme);
  for (const [name, width] of layouts) {
    files[name + '.svg'] = renderBoard(data, width, true, theme);
    files[name + '-static.svg'] = renderBoard(data, width, false, theme);
  }
  for (const [file, svg] of Object.entries(files)) {
    if (!/^[a-z-]+\.svg$/.test(file) || /NaN|Infinity|undefined|<script|foreignObject|\son\w+\s*=/i.test(svg)) {
      throw new Error('Invalid generated SVG: ' + file);
    }
  }
  const first = readme.indexOf(start);
  const last = readme.indexOf(end);
  if (first < 0 || last < first || first !== readme.lastIndexOf(start) || last !== readme.lastIndexOf(end)) {
    throw new Error('Expected one profile widget block in README.md. No files updated.');
  }
  const contents = [start, picture(data), '<p>' + links.join(' &nbsp; &nbsp; ') + '</p>', markdown, end].join(
    '\n\n',
  );
  return { files, readme: readme.slice(0, first) + contents + readme.slice(last + end.length) };
}

function main(args) {
  const verify = args.includes('--check');
  if (args.some((x) => x !== '--check')) throw new Error('Usage: node scripts/render_widgets.mjs [--check]');
  const read = (name) => readFileSync(resolve(root, name), 'utf8');
  const { files, readme } = generate(
    JSON.parse(read('data/contributions.json')),
    JSON.parse(read('data/profile-data.json')),
    read('README.md'),
  );
  if (!verify) mkdirSync(resolve(root, 'widgets'), { recursive: true });
  const outputs = Object.entries(files).map(([name, svg]) => ['widgets/' + name, svg]);
  outputs.push(['README.md', readme]);
  for (const [name, content] of outputs) {
    const path = resolve(root, name);
    if (existsSync(path) && read(name) === content) continue;
    if (verify) throw new Error(name + ' needs a refresh. Run node scripts/render_widgets.mjs');
    writeFileSync(path, content, 'utf8');
  }
  console.log((verify ? 'Verified' : 'Rendered') + ' README and ' + Object.keys(files).length + ' widget SVGs.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
