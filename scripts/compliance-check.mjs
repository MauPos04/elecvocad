#!/usr/bin/env node
/**
 * Compliance gate (see docs/COMPLIANCE.md):
 *  1. The reference product's trademark and its owner's name may appear ONLY in README.md and its Spanish
 *     translation README.es.md
 *     (descriptive reference + non-affiliation notice): checked in the working tree, in file and
 *     folder names, and in the whole git history (contents and commit messages).
 *  2. No obvious secrets (API keys, tokens, private keys, passwords) and no .env files.
 *  3. No personal data: commit authors must use the generic identity or GitHub's noreply/Actions identities; no e-mail addresses in
 *     project files except the generic placeholder domains.
 * Exit code 1 on any finding.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

// Built from parts so this file does not contain the words it searches for.
const BRAND = ['tinker', 'cad'].join('');
const OWNER = ['auto', 'desk'].join('');
const BRAND_RE = new RegExp(`${BRAND}|${OWNER}`, 'i');
const README_ONLY = new Set(['README.md', 'README.es.md']);

const SECRET_PATTERNS = [
  ['AWS access key', /AKIA[0-9A-Z]{16}/],
  ['private key block', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|github_pat_[A-Za-z0-9_]{40,}/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['OpenAI-style key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['hard-coded password', /\b(?:password|passwd|secret|api[_-]?key|token)\b\s*[:=]\s*['"][^'"\s]{8,}['"]/i],
];
const ALLOWED_EMAIL_DOMAINS = /@(?:example\.(?:invalid|com|org)|users\.noreply\.github\.com)$/i;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Third-party notices legitimately contain their authors' contact data.
const EMAIL_EXEMPT = [/^THIRD_PARTY_LICENSES$/, /^vendor\//, /^package-lock\.json$/];
const ALLOWED_AUTHORS = new Set(['Factory Dev <dev@example.invalid>']);
// Commits made on GitHub (web editor, connector uploads, merges) or by Actions are not personal data leaks:
// the generic "GitHub" identity, GitHub's own noreply addresses and the Actions bot are accepted.
// A real person's name with a private e-mail is still rejected.
const GITHUB_IDENTITY = [
  /^GitHub <noreply@github\.com>$/,
  /^github-actions\[bot\] <(?:\d+\+)?github-actions\[bot\]@users\.noreply\.github\.com>$/,
  /^[^<>]+ <(?:\d+\+)?[A-Za-z0-9-]+(?:\[bot\])?@users\.noreply\.github\.com>$/,
];
const isAllowedIdentity = (id) => ALLOWED_AUTHORS.has(id) || GITHUB_IDENTITY.some((re) => re.test(id));

const findings = [];
const files = [...new Set([...git('ls-files').split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')])].filter(Boolean);

for (const f of files) {
  if (BRAND_RE.test(f)) findings.push(`file/folder name contains a forbidden brand word: ${f}`);
  if (/(^|\/)\.env(\.|$)/.test(f)) findings.push(`environment file must not be committed: ${f}`);
  let text;
  try {
    if (statSync(resolve(ROOT, f)).size > 5 * 1024 * 1024) continue;
    const buf = readFileSync(resolve(ROOT, f));
    if (buf.includes(0)) continue; // binary
    text = buf.toString('utf8');
  } catch { continue; }
  if (!README_ONLY.has(f) && BRAND_RE.test(text)) {
    const line = text.split('\n').findIndex((l) => BRAND_RE.test(l)) + 1;
    findings.push(`forbidden brand word outside ${[...README_ONLY].join(' / ')}: ${f}:${line}`);
  }
  for (const [label, re] of SECRET_PATTERNS) {
    if (re.test(text)) findings.push(`possible secret (${label}) in ${f}`);
  }
  if (!EMAIL_EXEMPT.some((re) => re.test(f))) {
    for (const m of text.match(EMAIL_RE) ?? []) {
      if (!ALLOWED_EMAIL_DOMAINS.test(m) && !/\.(png|svg|js|ts)$/.test(m)) findings.push(`e-mail address in ${f}: ${m}`);
    }
  }
}

// Git history: contents (all revisions except the READMEs), commit messages and authors.
const revs = git('rev-list', '--all').split('\n').filter(Boolean);
if (revs.length) {
  try {
    const out = execFileSync('git', ['grep', '-I', '-i', '-l', '-E', `${BRAND}|${OWNER}`, ...revs, '--', '.', ...[...README_ONLY].map((f) => `:(exclude)${f}`)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    for (const l of new Set(out.split('\n').filter(Boolean))) findings.push(`forbidden brand word in git history: ${l}`);
  } catch (e) {
    if (e.status !== 1) throw e; // 1 = no matches
  }
  for (const l of git('log', '--all', '--format=%an <%ae>|%cn <%ce>|%s').split('\n').filter(Boolean)) {
    const [author, committer, subject] = l.split('|');
    if (!isAllowedIdentity(author)) findings.push(`commit author is not the generic or GitHub noreply identity: ${author}`);
    if (!isAllowedIdentity(committer)) findings.push(`commit committer is not the generic or GitHub noreply identity: ${committer}`);
    if (BRAND_RE.test(subject)) findings.push(`forbidden brand word in commit message: ${subject}`);
  }
}

if (findings.length) {
  for (const f of [...new Set(findings)]) console.error(`FAIL ${f}`);
  console.error(`\nCompliance check FAILED: ${findings.length} finding(s).`);
  process.exit(1);
}
console.log(`Compliance check OK: ${files.length} files and ${revs.length} commits scanned (brand words only in ${[...README_ONLY].join(' and ')}, no secrets, no personal data).`);
