// End-to-end tests: run the hook scripts the way Claude Code does (JSON on stdin)
// and check their exit codes and messages. Invented data only.

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prompt-guard-'));
const watchlist = path.join(tmp, 'watchlist.txt');
fs.writeFileSync(watchlist, '[Acme Freight]\nAcme Freight\nJo Bloggs\n');

function run(script, input, env = {}) {
  const res = spawnSync('node', [path.join(ROOT, 'bin', script)], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    env: { ...process.env, PROMPT_GUARD_WATCHLIST: watchlist, PROMPT_GUARD_WARN: '', ...env },
    encoding: 'utf8',
  });
  return { code: res.status, out: res.stdout, err: res.stderr };
}

test('prompt hook lets a clean prompt through', () => {
  const r = run('claude-prompt-hook.js', { hook_event_name: 'UserPromptSubmit', prompt: 'Write a release checklist template' });
  assert.equal(r.code, 0);
  assert.equal(r.err, '');
});

test('prompt hook blocks a watchlist match with exit code 2', () => {
  const r = run('claude-prompt-hook.js', { prompt: 'Summarise the call with Jo Bloggs' });
  assert.equal(r.code, 2);
  assert.match(r.err, /"Jo Bloggs" \(Acme Freight\)/);
});

test('prompt hook fails closed when the watchlist is missing', () => {
  const r = run('claude-prompt-hook.js', { prompt: 'hello' }, { PROMPT_GUARD_WATCHLIST: path.join(tmp, 'missing.txt') });
  assert.equal(r.code, 2);
  assert.match(r.err, /no watchlist found/);
});

test('prompt hook fails closed on unreadable input', () => {
  assert.equal(run('claude-prompt-hook.js', 'not json').code, 2);
});

test('warnings block only when switched on, and "#ok " skips them', () => {
  const prompt = 'Reviews were 40% slower last month';
  assert.equal(run('claude-prompt-hook.js', { prompt }).code, 0);
  assert.equal(run('claude-prompt-hook.js', { prompt }, { PROMPT_GUARD_WARN: '1' }).code, 2);
  assert.equal(run('claude-prompt-hook.js', { prompt: '#ok ' + prompt }, { PROMPT_GUARD_WARN: '1' }).code, 0);
});

test('"#ok " never skips a watchlist block', () => {
  const r = run('claude-prompt-hook.js', { prompt: '#ok draft a note for Acme Freight' }, { PROMPT_GUARD_WARN: '1' });
  assert.equal(r.code, 2);
});

test('folder hook blocks tools that touch a protected folder', () => {
  const env = { PROMPT_GUARD_FOLDERS: '/Users/demo/Clients' };
  const cases = [
    { tool_name: 'Read', tool_input: { file_path: '/Users/demo/Clients/acme/notes.md' } },
    { tool_name: 'Grep', tool_input: { pattern: 'x', path: '/Users/demo/Clients' } },
    { tool_name: 'Bash', tool_input: { command: 'cat /Users/demo/Clients/acme/notes.md' } },
  ];
  for (const c of cases) assert.equal(run('claude-folder-hook.js', c, env).code, 2, JSON.stringify(c));
});

test('folder hook handles Windows-style paths', () => {
  const env = { PROMPT_GUARD_FOLDERS: 'C:\\Users\\demo\\Clients' };
  const c = { tool_name: 'Read', tool_input: { file_path: 'C:\\Users\\demo\\Clients\\acme\\notes.md' } };
  assert.equal(run('claude-folder-hook.js', c, env).code, 2);
});

test('folder hook allows other paths, including code folders named "clients"', () => {
  const env = { PROMPT_GUARD_FOLDERS: '/Users/demo/Clients' };
  const cases = [
    { tool_name: 'Read', tool_input: { file_path: '/Users/demo/code/app/src/clients/api.js' } },
    { tool_name: 'Bash', tool_input: { command: 'npm test' } },
    { tool_name: 'Read', tool_input: { file_path: '/Users/demo/ClientsArchive/readme.md' } },
  ];
  for (const c of cases) assert.equal(run('claude-folder-hook.js', c, env).code, 0, JSON.stringify(c));
});

test('CLI reports clear, warnings and blocks with distinct exit codes', () => {
  assert.equal(run('prompt-guard.js', 'a plain workflow question').code, 0);
  assert.equal(run('prompt-guard.js', 'it was 40% slower', { PROMPT_GUARD_WARN: '1' }).code, 1);
  assert.equal(run('prompt-guard.js', 'notes for Acme Freight').code, 2);
});
