#!/usr/bin/env node
/**
 * F2-US-25.5 brand gate: the third-party board trademark must not appear in the UI bundle.
 * 1. Scans UI sources (src/, public/, index.html).
 * 2. Builds the app into a temporary folder and scans every emitted text file (JS, CSS, HTML, SVG).
 * Allowed exceptions (docs/COMPLIANCE.md): the language header name `<NAME>.h` accepted by the
 * sketch preprocessor (language API used by user code). README/docs are not part of the UI.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const WORD = ['ardu', 'ino'].join(''); // built from parts so this file passes its own scan
const RE = new RegExp(WORD, 'gi');
const ALLOWED = new RegExp(`${WORD}\\.h\\b`, 'gi');
const TEXT = /\.(ts|js|mjs|css|html|svg|json|txt|md)$/i;
const findings = [];

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
function scan(file, label) {
  if (!TEXT.test(file)) return;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((l, i) => {
    const hits = (l.match(RE) ?? []).length - (l.match(ALLOWED) ?? []).length;
    if (hits > 0) findings.push(`${label}:${i + 1}: ${l.trim().slice(0, 120)}`);
  });
}

for (const f of [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'public')), join(ROOT, 'index.html')]) scan(f, f.slice(ROOT.length + 1));

if (!process.argv.includes('--sources-only')) {
  const out = mkdtempSync(join(tmpdir(), 'elecvocad-brand-'));
  try {
    execFileSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
    for (const f of walk(out)) scan(f, `bundle/${f.slice(out.length + 1)}`);
  } finally { rmSync(out, { recursive: true, force: true }); }
}

if (findings.length) {
  console.error(`Brand check failed (${findings.length}):\n${findings.map((f) => `  - ${f}`).join('\n')}`);
  process.exit(1);
}
console.log('Brand check OK: 0 occurrences in UI sources and bundle.');
