#!/usr/bin/env node
// Claude Code "PreToolUse" hook: stops Claude reading, editing, searching or
// running commands inside your client folders.
//
// Protected folders come from PROMPT_GUARD_FOLDERS (separated by ":", or ";" on Windows), and
// default to ~/Clients. Only exact folder paths are used, so a code folder that
// happens to be called "clients" (like src/clients/) isn't blocked by mistake.
// Exit code 2 blocks the tool call and tells Claude why.

const os = require('os');
const path = require('path');

// Compare with forward slashes everywhere, so Windows paths work too.
const toSlashes = (s) => s.replace(/\\/g, '/');

const PROTECTED = (process.env.PROMPT_GUARD_FOLDERS || path.join(os.homedir(), 'Clients'))
  .split(path.delimiter)
  .map((p) => toSlashes(p.trim().replace(/^~(?=[\\/]|$)/, os.homedir())).replace(/\/+$/, ''))
  // Ignore fragments too short to be a folder (e.g. a stray drive letter).
  .filter((p) => p.length > 2);

function isProtected(value) {
  if (typeof value !== 'string' || !value) return false;
  const v = toSlashes(value.replace(/~(?=[\\/])/g, os.homedir()));
  return PROTECTED.some((p) => v === p || v.includes(p + '/') || v.includes(p + ' ') || v.endsWith(p));
}

let data = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (data += c));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(data);
  } catch {
    process.stderr.write('prompt-guard: could not read the tool call, so it was blocked to be safe.\n');
    process.exit(2);
  }
  const t = input.tool_input || {};
  // Check every field that can carry a path or command (Read, Edit, Write, Glob, Grep, Bash...).
  const values = [t.file_path, t.path, t.notebook_path, t.pattern, t.command, t.glob];
  if (values.some(isProtected)) {
    process.stderr.write(
      'prompt-guard: that location is a protected client folder. Client files must not be opened by AI tools.\n',
    );
    process.exit(2);
  }
  process.exit(0);
});
