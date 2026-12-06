// setup and doctor, run against temporary files only (never your real settings).

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SETUP = path.join(ROOT, 'bin', 'setup.js');
const DOCTOR = path.join(ROOT, 'bin', 'doctor.js');

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-setup-'));
  const watchlist = path.join(dir, 'pg', 'watchlist.txt');
  const settings = path.join(dir, 'claude', 'settings.json');
  const env = {
    ...process.env,
    PROMPT_GUARD_WATCHLIST: watchlist,
    PROMPT_GUARD_CLAUDE_SETTINGS: settings,
    PROMPT_GUARD_FOLDERS: path.join(dir, 'Clients'),
  };
  const run = (script, ...args) => spawnSync('node', [script, ...args], { env, cwd: dir, encoding: 'utf8', input: '' });
  const readSettings = () => JSON.parse(fs.readFileSync(settings, 'utf8'));
  return { dir, watchlist, settings, run, readSettings };
}

const commands = (data, event) => (data.hooks[event] || []).flatMap((g) => g.hooks.map((h) => h.command));

test('without --yes and without a terminal, setup changes nothing', () => {
  const s = sandbox();
  const r = s.run(SETUP);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Would create/);
  assert.ok(!fs.existsSync(s.watchlist));
  assert.ok(!fs.existsSync(s.settings));
});

test('setup creates a private watchlist with no real names in it', () => {
  const s = sandbox();
  assert.equal(s.run(SETUP, '--yes').status, 0);
  const text = fs.readFileSync(s.watchlist, 'utf8');
  assert.ok(text.split('\n').every((l) => !l.trim() || l.startsWith('#')), 'template is comments only');
  if (process.platform !== 'win32') assert.equal(fs.statSync(s.watchlist).mode & 0o777, 0o600);
});

test('setup adds both hooks to a new settings file', () => {
  const s = sandbox();
  s.run(SETUP, '--yes');
  const data = s.readSettings();
  assert.match(commands(data, 'UserPromptSubmit')[0], /claude-prompt-hook\.js"$/);
  assert.match(commands(data, 'PreToolUse')[0], /claude-folder-hook\.js"$/);
  assert.equal(data.hooks.PreToolUse[0].matcher, 'Read|Edit|Write|MultiEdit|Grep|Glob|Bash|NotebookEdit');
});

test('setup keeps existing settings and hooks, and backs the file up', () => {
  const s = sandbox();
  fs.mkdirSync(path.dirname(s.settings), { recursive: true });
  const before = {
    model: 'example-model',
    permissions: { allow: ['Bash(npm test)'] },
    hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node /other/tool.js' }] }] },
  };
  fs.writeFileSync(s.settings, JSON.stringify(before));
  assert.equal(s.run(SETUP, '--yes').status, 0);
  const after = s.readSettings();
  assert.equal(after.model, 'example-model');
  assert.deepEqual(after.permissions, before.permissions);
  assert.equal(commands(after, 'PreToolUse')[0], 'node /other/tool.js');
  assert.equal(commands(after, 'PreToolUse').length, 2);
  const backups = fs.readdirSync(path.dirname(s.settings)).filter((f) => f.startsWith('settings.json.backup-'));
  assert.equal(backups.length, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(path.dirname(s.settings), backups[0]), 'utf8')), before);
});

test('running setup twice adds nothing the second time', () => {
  const s = sandbox();
  s.run(SETUP, '--yes');
  const first = fs.readFileSync(s.settings, 'utf8');
  const r = s.run(SETUP, '--yes');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /already in/);
  assert.equal(fs.readFileSync(s.settings, 'utf8'), first);
  assert.equal(fs.readdirSync(path.dirname(s.settings)).filter((f) => f.includes('backup')).length, 0);
});

test('setup leaves a broken settings file untouched', () => {
  const s = sandbox();
  fs.mkdirSync(path.dirname(s.settings), { recursive: true });
  fs.writeFileSync(s.settings, '{ "model": "x", ');
  const r = s.run(SETUP, '--yes');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /wasn't changed/);
  assert.equal(fs.readFileSync(s.settings, 'utf8'), '{ "model": "x", ');
});

test('doctor reports problems before setup and passes after it', () => {
  const s = sandbox();
  const before = s.run(DOCTOR);
  assert.equal(before.status, 1);
  assert.match(before.stdout, /✗ No watchlist/);
  s.run(SETUP, '--yes');
  fs.appendFileSync(s.watchlist, '[Example Client]\nExample Client Ltd\n');
  const after = s.run(DOCTOR);
  assert.equal(after.status, 0, after.stdout);
  assert.match(after.stdout, /has 1 entry/);
  assert.match(after.stdout, /All set/);
  assert.ok(!after.stdout.includes('Example Client'), 'doctor never prints watchlist names');
});

test('doctor spots a hook that points to a file that no longer exists', () => {
  const s = sandbox();
  s.run(SETUP, '--yes');
  const data = s.readSettings();
  data.hooks.UserPromptSubmit[0].hooks[0].command = 'node "/old/place/prompt-guard/bin/claude-prompt-hook.js"';
  fs.writeFileSync(s.settings, JSON.stringify(data));
  const r = s.run(DOCTOR);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /doesn't exist \(was the folder moved\?\)/);
});

test('doctor flags a watchlist others can read', { skip: process.platform === 'win32' }, () => {
  const s = sandbox();
  s.run(SETUP, '--yes');
  fs.chmodSync(s.watchlist, 0o644);
  assert.match(s.run(DOCTOR).stdout, /Other users on this computer can read it/);
});

test('setup prints the pgw shortcut for the watchlist commands', () => {
  const s = sandbox();
  const r = s.run(SETUP, '--yes');
  assert.match(r.stdout, /the `pgw` shortcut/);
  assert.match(r.stdout, /pgw.*watchlist\.js/);
});
