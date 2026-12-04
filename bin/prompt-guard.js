#!/usr/bin/env node
// Check text before pasting it into any AI tool (ChatGPT, Copilot, a web chat...).
//
//   prompt-guard "some text"          check the text given
//   pbpaste | prompt-guard            check what's on your clipboard (macOS)
//   prompt-guard --warn "some text"   also show warnings
//
// Exit codes: 0 clear, 1 warnings only, 2 blocked, 3 no watchlist.

const { check, loadConfig, describe } = require('../src/guard');

const args = process.argv.slice(2);
const warnFlag = args.includes('--warn');
const textArgs = args.filter((a) => a !== '--warn');

function run(text) {
  const config = loadConfig();
  if (!config.watchlistFound) {
    console.error(`No watchlist found at ${config.watchlistPath}. Create it, or set PROMPT_GUARD_WATCHLIST.`);
    process.exit(3);
  }
  const result = check(text, { ...config, warn: config.warn || warnFlag });
  if (!result.blocked.length && !result.warnings.length) {
    console.log('Clear: no watchlist entries found.' + (config.warn || warnFlag ? ' No warnings.' : ''));
    process.exit(0);
  }
  console.log(describe(result));
  process.exit(result.blocked.length ? 2 : 1);
}

if (textArgs.length) {
  run(textArgs.join(' '));
} else {
  let data = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (data += c));
  process.stdin.on('end', () => run(data));
}
