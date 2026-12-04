#!/usr/bin/env node
// Claude Code "UserPromptSubmit" hook.
// Claude Code sends the prompt as JSON on stdin. Exiting with code 2 blocks the
// prompt before it is sent, and shows our message (stderr) to you, not to Claude.
//
// Fails closed: if the watchlist can't be found, prompts are blocked with a
// message saying how to fix it, so the safety net is never silently off.

const { check, loadConfig, describe } = require('../src/guard');

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (data += chunk));
    process.stdin.on('end', () => resolve(data));
  });
}

(async () => {
  let prompt = '';
  try {
    prompt = JSON.parse(await readStdin()).prompt || '';
  } catch {
    process.stderr.write('prompt-guard: could not read the prompt, so it was blocked to be safe.\n');
    process.exit(2);
  }

  const config = loadConfig();
  if (!config.watchlistFound) {
    process.stderr.write(
      `prompt-guard: no watchlist found at ${config.watchlistPath}, so prompts are blocked to be safe.\n` +
        'Create it (it can start empty) or set PROMPT_GUARD_WATCHLIST. See the prompt-guard README.\n',
    );
    process.exit(2);
  }

  // "#ok " at the start skips warnings only. Watchlist blocks can never be skipped.
  const skipWarnings = /^#ok\s/i.test(prompt);
  const result = check(prompt, { ...config, warn: config.warn && !skipWarnings });

  if (result.blocked.length || result.warnings.length) {
    process.stderr.write('prompt-guard\n' + describe(result, { okHint: true }) + '\n');
    process.exit(2);
  }
  process.exit(0);
})();
