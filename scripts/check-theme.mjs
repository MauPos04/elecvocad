#!/usr/bin/env node
/**
 * Fails if a hard-coded colour (hex / rgb / hsl / 0xRRGGBB) appears outside
 * the theme tokens. See docs/THEMING.md.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });

const files = [...new Set([
  ...git('ls-files').split('\n'),
  ...git('ls-files', '--others', '--exclude-standard').split('\n'),
])].filter(Boolean);

const TOKEN_DIR = 'src/theme/';
const SKIP = [
  /^src\/theme\//,
  /^vendor\//,
  /^public\/vendor\//, // third-party media served unmodified (Blockly sprites), see NOTICE
  /^node_modules\//,
  /^docs\//,
  /\.md$/,
  /^LICENSE$/,
  /^NOTICE$/,
  /^THIRD_PARTY_LICENSES$/,
  /^package-lock\.json$/,
  /^scripts\/check-theme\.mjs$/,
  /^tests\//,
  /^e2e\//,
  /\.(png|jpg|jpeg|webp|gif|wasm|ico)$/i,
];

// Built from parts so this file itself does not contain a colour literal.
const HASH = '#';
const HEX = `${HASH}(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b`;
const RGB = '\\brgba?\\(\\s*\\d';
const HSL = '\\bhsla?\\(\\s*\\d';
const HEX_INT = '\\b0x[0-9a-fA-F]{6}\\b';
const COLOR_RE = new RegExp(`${HEX}|${RGB}|${HSL}|${HEX_INT}`, 'g');

const findings = [];

function tokenColors(src) {
  const out = new Set();
  for (const m of src.matchAll(new RegExp(HEX, 'gi'))) out.add(m[0].toLowerCase());
  return out;
}

const tokenSrc = files
  .filter((f) => f.startsWith('src/theme/') && /\.(ts|js|css)$/.test(f))
  .map((f) => readFileSync(resolve(ROOT, f), 'utf8'))
  .join('\n');
const allowedFavicon = tokenColors(tokenSrc);

for (const file of files) {
  if (SKIP.some((re) => re.test(file))) continue;
  if (/^public\/.*\.svg$/.test(file)) {
    let body;
    try { body = readFileSync(resolve(ROOT, file), 'utf8'); } catch { continue; }
    for (const c of tokenColors(body)) {
      if (!allowedFavicon.has(c)) findings.push(`${file}: mark colour ${c} is not in src/theme/`);
    }
    continue;
  }
  let body;
  try { body = readFileSync(resolve(ROOT, file), 'utf8'); } catch { continue; }
  // Strip block and line comments so licences or regex character classes stay quiet,
  // but keep the code (a hard-coded fill in a template string is still a finding).
  const lines = body.split('\n');
  lines.forEach((line, i) => {
    const trimmed = line.replace(/\/\/.*$/, '');
    if (/COLOR_RE|HEX_INT|character class|0-9a-fA-F/.test(line) && /[/#]\[?0-9a-fA-F/.test(line)) return;
    COLOR_RE.lastIndex = 0;
    let m;
    while ((m = COLOR_RE.exec(trimmed))) {
      findings.push(`${file}:${i + 1}: hard-coded colour ${m[0]} (move it to src/theme/tokens.ts)`);
    }
  });
}

if (findings.length) {
  console.error(`Theme colour check failed (${findings.length}):\n` + findings.map((f) => `  ${f}`).join('\n'));
  process.exit(1);
}
console.log(`Theme colour check OK: no hard-coded colours outside ${TOKEN_DIR}.`);
