#!/usr/bin/env node
// One-command setup for prompt-guard.
//
//   node /path/to/prompt-guard/bin/setup.js         asks before changing anything
//   node /path/to/prompt-guard/bin/setup.js --yes   no questions (for scripts)
//
// It creates your watchlist if you don't have one, adds the two Claude Code hooks
// to ~/.claude/settings.json (backing the file up first and keeping everything
// else in it), and prints the `pg` shortcut and git command for your system.
// Run it again at any time: it only adds what's missing.

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { loadConfig } = require('../src/guard');
const lib = require('../src/setup-lib');

const args = process.argv.slice(2);
const YES = args.includes('--yes') || args.includes('-y');
if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node bin/setup.js [--yes]\nCreates your watchlist and connects prompt-guard to Claude Code. Asks before changing anything unless --yes is given.');
  process.exit(0);
}

function ask(question) {
  if (YES) return Promise.resolve(true);
  if (!process.stdin.isTTY) return Promise.resolve(null); // can't ask: report only
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(`${question} [y/N] `, (a) => { rl.close(); resolve(/^y(es)?$/i.test(a.trim())); }));
}

function hookEntries() {
  return {
    UserPromptSubmit: { hooks: [{ type: 'command', command: `node "${lib.PROMPT_HOOK}"` }] },
    PreToolUse: { matcher: lib.FOLDER_MATCHER, hooks: [{ type: 'command', command: `node "${lib.FOLDER_HOOK}"` }] },
  };
}

async function setUpWatchlist() {
  const { watchlistPath, watchlistFound, watchlist } = loadConfig();
  console.log('1. Your watchlist');
  if (watchlistFound) {
    console.log(`   ✓ Found ${watchlistPath} (${watchlist.length} ${watchlist.length === 1 ? 'entry' : 'entries'}).`);
    return true;
  }
  const ok = await ask(`   Create an empty watchlist at ${watchlistPath}?`);
  if (ok === null) { console.log(`   Would create ${watchlistPath}. Run with --yes to do it.`); return false; }
  if (!ok) { console.log('   Skipped.'); return false; }
  fs.mkdirSync(path.dirname(watchlistPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(watchlistPath, lib.WATCHLIST_TEMPLATE, { mode: 0o600, flag: 'wx' });
  console.log(`   ✓ Created ${watchlistPath} (readable only by you).`);
  console.log('     Add your clients with pgw suggest and pgw add (see step 3 for the pgw shortcut).');
  return true;
}

async function setUpClaude() {
  const file = lib.settingsPath();
  console.log('\n2. Claude Code');
  const current = lib.readSettings(file);
  if (current.error) {
    console.log(`   ✗ ${file} wasn't changed, because ${current.error}.`);
    console.log('     Fix that file (or move it aside), then run setup again.');
    return false;
  }
  const data = current.data;
  const entries = hookEntries();
  const missing = [];
  if (!lib.findOurs(lib.hookCommands(data, 'UserPromptSubmit'), 'claude-prompt-hook.js').length) missing.push('UserPromptSubmit');
  if (!lib.findOurs(lib.hookCommands(data, 'PreToolUse'), 'claude-folder-hook.js').length) missing.push('PreToolUse');

  if (!missing.length) {
    console.log(`   ✓ Both hooks are already in ${file}.`);
    return true;
  }
  console.log(`   Will add to ${file}:`);
  for (const event of missing) console.log(`     + ${event}: ${entries[event].hooks[0].command}`);
  if (current.exists) console.log('   Everything else in the file stays as it is, and a backup is made first.');
  const ok = await ask('   Go ahead?');
  if (ok === null) { console.log('   Nothing changed. Run with --yes to do it.'); return false; }
  if (!ok) { console.log('   Skipped.'); return false; }

  let backup = null;
  if (current.exists) {
    backup = `${file}.backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    fs.copyFileSync(file, backup);
  }
  data.hooks = data.hooks && typeof data.hooks === 'object' && !Array.isArray(data.hooks) ? data.hooks : {};
  for (const event of missing) {
    if (!Array.isArray(data.hooks[event])) data.hooks[event] = [];
    data.hooks[event].push(entries[event]);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Write to a temporary file first, so a crash can't leave half a settings file.
  const tmp = `${file}.prompt-guard-tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, file);
  console.log(`   ✓ Added ${missing.join(' and ')}.${backup ? ` Backup: ${backup}` : ''}`);
  console.log('     Restart Claude Code, then type /hooks to see them.');
  return true;
}

function showShortcuts() {
  const pgw = lib.pgwLine();
  console.log('\n3. Your watchlist: the `pgw` shortcut');
  console.log(`   Add this line to ${pgw.file}, then open a new terminal:`);
  console.log(`     ${pgw.line}`);
  console.log('   Then: pgw suggest (offers your client folder names), pgw add (asks you step by step), pgw list.');
  const pg = lib.pgLine();
  const install = lib.slash(path.join(__dirname, 'install-git-hooks.js'));
  console.log('\n4. Other AI tools: the `pg` check (optional)');
  console.log(`   Add this line to ${pg.file}, then open a new terminal:`);
  console.log(`     ${pg.line}`);
  console.log('   Then copy text, type pg, and only paste if it says Clear.');
  console.log('\n5. Git commits (optional, once per repository)');
  console.log('   From inside the repository, run:');
  console.log(`     node "${install}"`);
}

(async () => {
  console.log('prompt-guard setup\n');
  const a = await setUpWatchlist();
  const b = await setUpClaude();
  showShortcuts();
  const doctor = lib.slash(path.join(__dirname, 'doctor.js'));
  console.log(`\nCheck everything with:  node "${doctor}"`);
  process.exit(a && b ? 0 : 1);
})().catch((err) => {
  console.error(`Setup stopped: ${err.message}`);
  process.exit(1);
});
