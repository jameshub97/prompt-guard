#!/usr/bin/env node
// Git hooks: stop watchlist terms reaching a commit.
//
//   node bin/git-guard.js pre-commit            checks what you're about to commit
//   node bin/git-guard.js commit-msg <file>     checks the commit message
//
// Install them in a repo with: node bin/install-git-hooks.js
//
// pre-commit checks only lines being ADDED (so old history you can't change
// doesn't block every commit) plus the names of new and renamed files.
// Blocks only; warnings are skipped because code is full of numbers and dates.
// Fails closed like the Claude Code hook: no watchlist means no commit.
// `git commit --no-verify` skips git hooks entirely; that's git's own escape hatch.

const fs = require('fs');
const { execFileSync } = require('child_process');
const { check, loadConfig } = require('../src/guard');

function fail(lines) {
  process.stderr.write(['prompt-guard', ...lines, ''].join('\n'));
  process.exit(1);
}

const config = loadConfig();
if (!config.watchlistFound) {
  fail([
    `No watchlist found at ${config.watchlistPath}, so the commit was stopped to be safe.`,
    'Create it (it can be empty) or set PROMPT_GUARD_WATCHLIST.',
  ]);
}

const mode = process.argv[2];

if (mode === 'commit-msg') {
  const file = process.argv[3];
  const message = fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => !l.startsWith('#')) // git's own comment lines
    .join('\n');
  const { blocked } = check(message, { watchlist: config.watchlist });
  if (blocked.length) {
    fail([
      'Blocked: your commit message contains client details from your watchlist:',
      ...blocked.map((b) => `  - "${b.term}"${b.client ? ` (${b.client})` : ''}`),
      'Reword the message, then commit again.',
    ]);
  }
  process.exit(0);
}

if (mode === 'pre-commit') {
  // -U0: no context lines; --no-ext-diff/--no-color: plain output whatever the user's config.
  const diff = execFileSync('git', ['diff', '--cached', '-U0', '--no-color', '--no-ext-diff', '--find-renames'], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });

  const findings = []; // { where, term, client }
  let file = null;
  let lineNo = 0;
  const report = (where, text) => {
    for (const b of check(text, { watchlist: config.watchlist }).blocked) {
      findings.push({ where, term: b.term, client: b.client });
    }
  };

  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line === '+++ /dev/null' ? null : line.replace(/^\+\+\+ b\//, '');
      if (file) report(`${file} (file name)`, file);
      continue;
    }
    if (line.startsWith('--- ') || line.startsWith('diff --git') || line.startsWith('index ')) continue;
    if (line.startsWith('rename to ')) {
      report(`${line.slice(10)} (file name)`, line.slice(10));
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      lineNo = Number(hunk[1]);
      continue;
    }
    if (line.startsWith('+') && file) {
      report(`${file}:${lineNo}`, line.slice(1));
      lineNo += 1;
    }
  }

  // De-duplicate file-name findings that also matched as a line.
  const seen = new Set();
  const unique = findings.filter((f) => {
    const key = `${f.where}|${f.term}`;
    return seen.has(key) ? false : seen.add(key);
  });

  if (unique.length) {
    const shown = unique.slice(0, 20).map((f) => `  - ${f.where}: "${f.term}"${f.client ? ` (${f.client})` : ''}`);
    if (unique.length > 20) shown.push(`  - and ${unique.length - 20} more`);
    fail([
      'Blocked: these staged changes contain client details from your watchlist:',
      ...shown,
      'Remove or generalise them, stage again, then commit.',
    ]);
  }
  process.exit(0);
}

process.stderr.write('Usage: git-guard.js pre-commit | commit-msg <file>\n');
process.exit(2);
