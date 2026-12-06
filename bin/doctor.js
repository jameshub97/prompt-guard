#!/usr/bin/env node
// Checks prompt-guard is set up and switched on, and says how to fix anything that isn't.
//
//   node /path/to/prompt-guard/bin/doctor.js
//
// ✓ working   ! worth a look   ✗ not protecting you yet (exit code 1)
// It never prints the names in your watchlist.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadConfig, parseWatchlist, check } = require('../src/guard');
const lib = require('../src/setup-lib');

let failures = 0;
const ok = (msg) => console.log(`  ✓ ${msg}`);
const note = (msg, fix) => { console.log(`  ! ${msg}`); if (fix) console.log(`      → ${fix}`); };
const fail = (msg, fix) => { failures++; console.log(`  ✗ ${msg}`); if (fix) console.log(`      → ${fix}`); };
const SETUP = `node "${lib.slash(path.join(__dirname, 'setup.js'))}"`;

console.log('prompt-guard doctor\n');

// Node
const major = Number(process.versions.node.split('.')[0]);
if (major >= 20) ok(`Node ${process.versions.node}`);
else fail(`Node ${process.versions.node} is too old`, 'Install Node 20 or later from nodejs.org.');

// Watchlist
console.log('\nWatchlist');
const cfg = loadConfig();
if (!cfg.watchlistFound) {
  fail(`No watchlist at ${cfg.watchlistPath}, so every check fails closed`, `Run ${SETUP}`);
} else {
  if (cfg.watchlist.length) ok(`${cfg.watchlistPath} has ${cfg.watchlist.length} ${cfg.watchlist.length === 1 ? 'entry' : 'entries'}`);
  else note(`${cfg.watchlistPath} is empty, so nothing will be blocked`, `node "${lib.slash(path.join(__dirname, 'watchlist.js'))}" add "Client name" --client "Client name"`);
  if (process.platform !== 'win32') {
    const mode = fs.statSync(cfg.watchlistPath).mode & 0o777;
    if (mode & 0o077) note(`Other users on this computer can read it (permissions ${mode.toString(8)})`, `chmod 600 "${cfg.watchlistPath}"`);
    else ok('Readable only by you');
  }
  if (lib.isInsideGitRepo(path.dirname(cfg.watchlistPath))) {
    fail('It is inside a git repository, so it could be committed and pushed', 'Move it out (the default is ~/.prompt-guard/watchlist.txt) and set PROMPT_GUARD_WATCHLIST if needed.');
  }
}

// Claude Code
console.log('\nClaude Code');
const settingsFile = lib.settingsPath();
const settings = lib.readSettings(settingsFile);
if (settings.error) {
  fail(`${settingsFile} can't be read: ${settings.error}`, 'Fix the file; Claude Code ignores hooks in a broken settings file.');
} else if (!settings.exists) {
  fail(`No settings file at ${settingsFile}, so Claude Code isn't protected`, `Run ${SETUP} (skip this if you don't use Claude Code)`);
} else {
  const checks = [
    ['UserPromptSubmit', 'claude-prompt-hook.js', 'Prompts are checked before they are sent'],
    ['PreToolUse', 'claude-folder-hook.js', 'Client folders are off-limits to Claude Code'],
  ];
  for (const [event, script, label] of checks) {
    const found = lib.findOurs(lib.hookCommands(settings.data, event), script);
    if (!found.length) { fail(`${label}: the ${event} hook is missing`, `Run ${SETUP}`); continue; }
    const scriptPath = lib.scriptPathIn(found[0]);
    if (scriptPath && !fs.existsSync(scriptPath.replace(/^~(?=\/)/, os.homedir()))) {
      fail(`${label}: the ${event} hook points to ${scriptPath}, which doesn't exist (was the folder moved?)`, `Remove the old entry from ${settingsFile}, then run ${SETUP}`);
    } else {
      ok(label);
    }
  }
}

// Protected folders
console.log('\nClient folders Claude Code can\'t open');
const folders = (process.env.PROMPT_GUARD_FOLDERS || path.join(os.homedir(), 'Clients')).split(path.delimiter).filter(Boolean);
for (const f of folders) console.log(`  · ${f}${fs.existsSync(f) ? '' : ' (doesn\'t exist yet)'}`);

// Git hooks in the current repository
console.log('\nGit (this folder)');
const hooksDir = lib.gitHooksDir();
if (!hooksDir) {
  console.log('  · Not a git repository. Run doctor from inside a repository to check its hooks.');
} else {
  const has = (name) => {
    const f = path.join(hooksDir, name);
    return fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes('# prompt-guard');
  };
  const missing = ['pre-commit', 'commit-msg'].filter((h) => !has(h));
  if (!missing.length) ok('Commits are checked (pre-commit and commit-msg hooks)');
  else note(`Commits here aren't checked (missing: ${missing.join(', ')})`, `node "${lib.slash(path.join(__dirname, 'install-git-hooks.js'))}"`);
}

// Settings
console.log('\nSettings');
console.log(`  · Warnings for emails, phone numbers and similar: ${cfg.warn ? 'on' : 'off (only watchlist names block)'}`);

// Self-test with an invented name, so we know the matching engine works here.
console.log('\nSelf-test');
const sample = parseWatchlist('[Test]\nZorblax Freight\n');
const hit = check('Draft a note for zorblax-freight please', { watchlist: sample, allowlist: [], warn: false });
const miss = check('Draft a note for the team please', { watchlist: sample, allowlist: [], warn: false });
if (hit.blocked.length && !miss.blocked.length) ok('Matching works (an invented name was caught, ordinary text passed)');
else fail('The matching engine gave an unexpected result', 'Run npm test in the prompt-guard folder and open an issue with the output.');

console.log(failures ? `\n${failures} problem${failures === 1 ? '' : 's'} to fix.` : '\nAll set.');
process.exit(failures ? 1 : 0);
