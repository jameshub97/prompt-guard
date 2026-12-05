// Git hook tests: real temporary repositories, invented client names only.

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const GUARD = path.join(ROOT, 'bin', 'git-guard.js');
const INSTALL = path.join(ROOT, 'bin', 'install-git-hooks.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prompt-guard-git-'));
const watchlist = path.join(tmp, 'watchlist.txt');
fs.writeFileSync(watchlist, '[Acme Freight]\nAcme Freight\nJo Bloggs\n');
const ENV = { ...process.env, PROMPT_GUARD_WATCHLIST: watchlist };

let n = 0;
function newRepo() {
  const dir = path.join(tmp, `repo-${n++}`);
  fs.mkdirSync(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  fs.writeFileSync(path.join(dir, 'readme.txt'), 'start\n');
  git('add', '.');
  git('commit', '-q', '-m', 'start');
  return { dir, git };
}

const hook = (dir, args, env = ENV) =>
  spawnSync('node', [GUARD, ...args], { cwd: dir, env, encoding: 'utf8' });

test('pre-commit allows clean changes', () => {
  const { dir, git } = newRepo();
  fs.writeFileSync(path.join(dir, 'notes.md'), 'Release checklist template\n');
  git('add', '.');
  assert.equal(hook(dir, ['pre-commit']).status, 0);
});

test('pre-commit blocks a watchlist term in an added line, with file and line number', () => {
  const { dir, git } = newRepo();
  fs.writeFileSync(path.join(dir, 'notes.md'), 'line one\nCall Jo Bloggs about the release\n');
  git('add', '.');
  const r = hook(dir, ['pre-commit']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /notes\.md:2: "Jo Bloggs" \(Acme Freight\)/);
  assert.doesNotMatch(r.stderr, /about the release/); // never echoes the whole line
});

test('pre-commit blocks a watchlist term in a new file name', () => {
  const { dir, git } = newRepo();
  fs.mkdirSync(path.join(dir, 'acme-freight'));
  fs.writeFileSync(path.join(dir, 'acme-freight', 'config.json'), '{}\n');
  git('add', '.');
  const r = hook(dir, ['pre-commit']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /acme-freight\/config\.json \(file name\)/);
});

test('pre-commit blocks a rename to a watchlist name', () => {
  const { dir, git } = newRepo();
  git('mv', 'readme.txt', 'acme-freight-readme.txt');
  assert.equal(hook(dir, ['pre-commit']).status, 1);
});

test('pre-commit ignores terms that are only being removed', () => {
  const { dir, git } = newRepo();
  fs.writeFileSync(path.join(dir, 'old.txt'), 'Acme Freight\n');
  git('add', '.');
  git('commit', '-q', '--no-verify', '-m', 'old');
  fs.writeFileSync(path.join(dir, 'old.txt'), 'a logistics client\n');
  git('add', '.');
  assert.equal(hook(dir, ['pre-commit']).status, 0);
});

test('pre-commit only checks staged changes, not unstaged ones', () => {
  const { dir, git } = newRepo();
  fs.writeFileSync(path.join(dir, 'a.txt'), 'clean\n');
  git('add', '.');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'clean\nAcme Freight\n'); // not staged
  assert.equal(hook(dir, ['pre-commit']).status, 0);
});

test('commit-msg blocks a watchlist term and ignores git comment lines', () => {
  const { dir } = newRepo();
  const msg = path.join(dir, 'MSG');
  fs.writeFileSync(msg, 'Fix export for Acme Freight\n');
  assert.equal(hook(dir, ['commit-msg', msg]).status, 1);
  fs.writeFileSync(msg, 'Fix export\n# Acme Freight appears only in a comment\n');
  assert.equal(hook(dir, ['commit-msg', msg]).status, 0);
});

test('fails closed when the watchlist is missing', () => {
  const { dir, git } = newRepo();
  fs.writeFileSync(path.join(dir, 'a.txt'), 'clean\n');
  git('add', '.');
  const r = hook(dir, ['pre-commit'], { ...ENV, PROMPT_GUARD_WATCHLIST: path.join(tmp, 'missing.txt') });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /No watchlist found/);
});

test('installer adds both hooks and a real commit is blocked', () => {
  const { dir, git } = newRepo();
  const inst = spawnSync('node', [INSTALL], { cwd: dir, env: ENV, encoding: 'utf8' });
  assert.equal(inst.status, 0, inst.stdout + inst.stderr);
  fs.writeFileSync(path.join(dir, 'b.txt'), 'Project for Acme Freight\n');
  git('add', '.');
  const commit = spawnSync('git', ['commit', '-m', 'add b'], { cwd: dir, env: ENV, encoding: 'utf8' });
  assert.notEqual(commit.status, 0);
  assert.match(commit.stderr, /Blocked/);
  const clean = spawnSync('git', ['commit', '-m', 'Mention Acme Freight'], { cwd: dir, env: ENV, encoding: 'utf8' });
  assert.notEqual(clean.status, 0); // still blocked: the staged file and the message both match
});

test('installer never overwrites an existing hook', () => {
  const { dir } = newRepo();
  const hooksDir = path.join(dir, '.git', 'hooks');
  fs.writeFileSync(path.join(hooksDir, 'pre-commit'), '#!/bin/sh\necho mine\n', { mode: 0o755 });
  const inst = spawnSync('node', [INSTALL], { cwd: dir, env: ENV, encoding: 'utf8' });
  assert.equal(inst.status, 1);
  assert.equal(fs.readFileSync(path.join(hooksDir, 'pre-commit'), 'utf8'), '#!/bin/sh\necho mine\n');
  assert.match(inst.stdout, /left alone/);
  assert.ok(fs.existsSync(path.join(hooksDir, 'commit-msg'))); // the free one is still installed
});
