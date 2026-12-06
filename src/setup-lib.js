// Shared helpers for setup and doctor: where things live, and how prompt-guard's
// Claude Code hooks look inside ~/.claude/settings.json.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const BIN = path.join(__dirname, '..', 'bin');
// Forward slashes work for Node on every system, and inside JSON on Windows.
const slash = (p) => p.replace(/\\/g, '/');

const PROMPT_HOOK = slash(path.join(BIN, 'claude-prompt-hook.js'));
const FOLDER_HOOK = slash(path.join(BIN, 'claude-folder-hook.js'));
const FOLDER_MATCHER = 'Read|Edit|Write|MultiEdit|Grep|Glob|Bash|NotebookEdit';

function settingsPath(env = process.env) {
  return env.PROMPT_GUARD_CLAUDE_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
}

/** Read settings.json: { exists, data } or { exists, error } if it isn't valid JSON. */
function readSettings(file) {
  if (!fs.existsSync(file)) return { exists: false, data: {} };
  const text = fs.readFileSync(file, 'utf8');
  if (!text.trim()) return { exists: true, data: {} };
  try {
    const data = JSON.parse(text);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      return { exists: true, error: 'it does not contain a JSON object' };
    }
    return { exists: true, data };
  } catch (err) {
    return { exists: true, error: `it is not valid JSON (${err.message})` };
  }
}

/** Every hook command registered for an event, as plain strings. */
function hookCommands(data, event) {
  const groups = (data.hooks && Array.isArray(data.hooks[event]) && data.hooks[event]) || [];
  return groups.flatMap((g) => (Array.isArray(g.hooks) ? g.hooks : [])).map((h) => String(h.command || ''));
}

const findOurs = (commands, script) => commands.filter((c) => c.includes(script));

/** Path to the script inside a hook command like `node /x/y/bin/claude-prompt-hook.js`. */
function scriptPathIn(command) {
  const m = /node\s+"?([^"]+?\.js)"?\s*$/.exec(command.trim());
  return m ? m[1] : null;
}

function isInsideGitRepo(dir) {
  try {
    return execFileSync('git', ['-C', dir, 'rev-parse', '--is-inside-work-tree'], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).trim() === 'true';
  } catch {
    return false;
  }
}

function gitHooksDir(cwd = process.cwd()) {
  try {
    const dir = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], { cwd, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).trim();
    return path.resolve(cwd, dir);
  } catch {
    return null;
  }
}

/** The `pg` shortcut line for this system. */
function pgLine(platform = process.platform) {
  const cli = slash(path.join(BIN, 'prompt-guard.js'));
  if (platform === 'darwin') return { file: '~/.zshrc', line: `alias pg='pbpaste | node ${cli} --warn'` };
  if (platform === 'win32') return { file: 'your PowerShell profile (notepad $PROFILE)', line: `function pg { Get-Clipboard | node ${cli} --warn }` };
  return { file: '~/.bashrc', line: `alias pg='xclip -o -selection clipboard | node ${cli} --warn'` };
}

/** The `pgw` shortcut line for this system, so the watchlist commands work from any folder. */
function pgwLine(platform = process.platform) {
  const tool = slash(path.join(BIN, 'watchlist.js'));
  if (platform === 'darwin') return { file: '~/.zshrc', line: `alias pgw='node "${tool}"'` };
  if (platform === 'win32') return { file: 'your PowerShell profile (notepad $PROFILE)', line: `function pgw { node "${tool}" @args }` };
  return { file: '~/.bashrc', line: `alias pgw='node "${tool}"'` };
}

const WATCHLIST_TEMPLATE = `# prompt-guard watchlist: names that must never reach an AI tool or a commit.
# One name per line. Lines starting with # are notes.
# A [heading] says which client the lines below belong to. For example:
#
# [Acme Freight]
# Acme Freight
# Jo Bloggs
# acme-freight.co.uk
#
# Type names yourself; don't ask an AI tool to help write this file.
`;

module.exports = {
  PROMPT_HOOK, FOLDER_HOOK, FOLDER_MATCHER, settingsPath, readSettings, hookCommands, findOurs,
  scriptPathIn, isInsideGitRepo, gitHooksDir, pgLine, pgwLine, WATCHLIST_TEMPLATE, slash,
};
