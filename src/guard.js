// prompt-guard: a local check that stops client names and details reaching AI tools.
//
// Design rules (from the TFM Labs privacy guard plan):
// - Everything runs locally. Nothing is sent anywhere.
// - No AI judges the text: that would mean sending the text to AI first.
// - Block: any watchlist entry, as a whole word or phrase, ignoring case and punctuation.
// - Warn (optional, off by default): patterns that often mean real data.

const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_WATCHLIST = path.join(os.homedir(), '.prompt-guard', 'watchlist.txt');
const DEFAULT_ALLOWLIST = path.join(os.homedir(), '.prompt-guard', 'allowlist.txt');

/**
 * Lower-case, turn every non-letter/number into a space, and collapse spaces.
 * "J.Bloggs@Acme-Freight.co.uk" -> "j bloggs acme freight co uk"
 * Padding with spaces lets us match whole words with a simple includes().
 */
function normalise(text) {
  let s = String(text);
  // Invisible formatting characters (zero-width spaces, soft hyphens) are removed,
  // so "Ac\u00adme" reads as "Acme".
  s = s.replace(/\p{Cf}/gu, '');
  // URL-encoded text is decoded: "Acme%20Freight" reads as "Acme Freight".
  s = s.replace(/(?:%[0-9A-Fa-f]{2})+/g, (m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });
  // camelCase and PascalCase are split: "AcmeFreight" reads as "Acme Freight".
  s = s.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');
  return (
    ' ' +
    s
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '') // strip accents: "Zoë" matches "zoe"
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim() +
    ' '
  );
}

/**
 * Watchlist format, one entry per line:
 *   # comments and blank lines are ignored
 *   [Acme Freight]          <- optional heading naming the client the entries below belong to
 *   Acme Freight
 *   Jo Bloggs
 *   Project Kestrel
 *   acme-freight.co.uk      <- email domains work too
 */
function parseWatchlist(text) {
  const entries = [];
  let client = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const heading = /^\[(.+)\]$/.exec(line);
    if (heading) {
      client = heading[1].trim();
      continue;
    }
    const key = normalise(line);
    // Ignore entries that normalise to nothing, or to a single character,
    // which would match almost any text.
    if (key.trim().length < 2) continue;
    entries.push({ term: line, key, client });
  }
  return entries;
}

function loadList(file) {
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, 'utf8');
}

const WARN_PATTERNS = [
  { kind: 'percentage', re: /\b\d+(?:\.\d+)?\s?%/g },
  { kind: 'email address', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { kind: 'link', re: /\bhttps?:\/\/\S+|\bwww\.\S+/gi },
  { kind: 'date', re: /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g },
  {
    kind: 'date',
    re: /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/gi,
  },
  { kind: 'count of people', re: /\b\d+\s+(?:engineers|developers|people|staff|employees|users|customers)\b/gi },
  { kind: 'quoted speech', re: /["“][^"”]{20,}["”]/g },
];

// Words that are capitalised in normal writing and aren't client details.
const BASE_ALLOW = new Set(
  (
    'i a the an and but or if when what why how who where which this that these those it its my our your ' +
    'we you they he she monday tuesday wednesday thursday friday saturday sunday january february march april may ' +
    'june july august september october november december uk eu us gdpr ai api ci cd qa ux ui pr json sql css html ' +
    'claude copilot chatgpt slack teams jira github linear notion playwright react typescript javascript node ' +
    'ok please thanks hi hello dear can could would should will'
  ).split(' '),
);

/** Capitalised words that aren't at the start of a sentence and aren't allow-listed. */
function capitalisedWords(text, allow) {
  const found = new Set();
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    // The first word of a sentence is capitalised anyway, so skip it.
    for (const raw of sentence.trim().split(/\s+/).slice(1)) {
      const word = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
      if (/^\p{Lu}\p{Ll}+/u.test(word) && !allow.has(word.toLowerCase())) found.add(word);
    }
  }
  return [...found];
}

/**
 * Does the normalised text contain this entry?
 * - the entry as whole words: " acme freight "
 * - for multi-word entries only: a plural (" acme freights ") or the words run
 *   together ("acmefreight", "acmefreights"), as a whole word, so
 *   "acmefreightliner" doesn't count
 */
function matches(hay, tokens, key) {
  if (hay.includes(key)) return true;
  // Plurals and run-together forms only for multi-word entries: a single word
  // like "Bramble" stays exact, so "brambles" in ordinary text isn't blocked.
  const words = key.trim().split(' ');
  if (words.length < 2) return false;
  if (hay.includes(key.trimEnd() + 's ')) return true;
  const joined = words.join('');
  return tokens.has(joined) || tokens.has(joined + 's');
}

/**
 * Check a piece of text.
 * @returns {{ blocked: Array<{term, client}>, warnings: Array<{kind, match}> }}
 */
function check(text, { watchlist = [], warn = false, allowlist = [] } = {}) {
  const hay = normalise(text);
  const seen = new Set();
  const blocked = [];
  const tokens = new Set(hay.trim().split(' '));
  for (const entry of watchlist) {
    if (seen.has(entry.key) || !matches(hay, tokens, entry.key)) continue;
    seen.add(entry.key);
    blocked.push({ term: entry.term, client: entry.client });
  }

  const warnings = [];
  if (warn) {
    for (const { kind, re } of WARN_PATTERNS) {
      for (const m of String(text).matchAll(re)) warnings.push({ kind, match: m[0] });
    }
    const allow = new Set([...BASE_ALLOW, ...allowlist.map((w) => w.toLowerCase())]);
    for (const word of capitalisedWords(String(text), allow)) {
      warnings.push({ kind: 'name-like word', match: word });
    }
  }
  return { blocked, warnings };
}

/** Load the watchlist and allowlist from disk (paths can be overridden by env vars). */
function loadConfig(env = process.env) {
  const watchlistPath = env.PROMPT_GUARD_WATCHLIST || DEFAULT_WATCHLIST;
  const allowlistPath = env.PROMPT_GUARD_ALLOWLIST || DEFAULT_ALLOWLIST;
  const watchText = loadList(watchlistPath);
  const allowText = loadList(allowlistPath);
  return {
    watchlistPath,
    watchlistFound: watchText !== null,
    watchlist: watchText === null ? [] : parseWatchlist(watchText),
    allowlist: allowText === null ? [] : allowText.split(/\s+/).filter(Boolean),
    warn: env.PROMPT_GUARD_WARN === '1',
  };
}

/** A short, plain message describing what was found. Never echoes the whole text. */
function describe(result, { okHint = false } = {}) {
  const lines = [];
  if (result.blocked.length) {
    lines.push('Blocked: this contains client details from your watchlist:');
    for (const b of result.blocked) lines.push(`  - "${b.term}"${b.client ? ` (${b.client})` : ''}`);
    lines.push('Remove or generalise them, then try again.');
  }
  if (result.warnings.length) {
    if (lines.length) lines.push('');
    lines.push('Check: this may contain real data:');
    for (const w of result.warnings.slice(0, 8)) lines.push(`  - ${w.kind}: "${w.match}"`);
    if (result.warnings.length > 8) lines.push(`  - and ${result.warnings.length - 8} more`);
    if (okHint) lines.push('If it is fine to send, start your message with "#ok " to skip warnings (never skips blocks).');
  }
  return lines.join('\n');
}

module.exports = { normalise, parseWatchlist, check, loadConfig, describe, DEFAULT_WATCHLIST, DEFAULT_ALLOWLIST };
