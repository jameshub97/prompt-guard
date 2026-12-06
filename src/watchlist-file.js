// Editing the watchlist file safely: adding entries under the right client heading,
// skipping duplicates, grouping for display, and turning folder names into suggestions.
// Pure functions where possible, so they're easy to test. Nothing here reads file contents
// other than the watchlist itself.

const fs = require('fs');
const path = require('path');
const { normalise, parseWatchlist } = require('./guard');

/** Why a term can't go on the list, or null if it's fine. */
function problemWith(term) {
  if (!term) return 'it is empty';
  if (/[\r\n]/.test(term)) return 'it has a line break in it';
  if (term.startsWith('#')) return 'lines starting with # are notes';
  if (/^\[.*\]$/.test(term)) return 'lines in [brackets] are client headings';
  if (normalise(term).trim().length < 2) return 'it is too short to match safely';
  return null;
}

function clientProblem(client) {
  if (client === null || client === undefined) return null;
  if (!client.trim()) return 'the client name is empty';
  if (/[\r\n\]\[]/.test(client)) return 'the client name cannot contain brackets or line breaks';
  return null;
}

const isHeading = (line) => /^\[(.+)\]$/.test(line.trim());
const headingName = (line) => /^\[(.+)\]$/.exec(line.trim())[1].trim();

/**
 * Add terms to the watchlist text.
 * With a client, they go at the end of that client's section (created if needed).
 * Without one, they go above the first heading, where entries belong to no client.
 * Returns { text, added, skipped, invalid }.
 */
function addEntries(text, terms, client = null) {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const known = new Set(parseWatchlist(text).map((e) => e.key));
  const added = [];
  const skipped = [];
  const invalid = [];
  for (const raw of terms) {
    const term = String(raw).trim();
    const problem = problemWith(term);
    if (problem) { invalid.push({ term, problem }); continue; }
    const key = normalise(term);
    if (known.has(key)) { skipped.push(term); continue; }
    known.add(key);
    added.push(term);
  }
  if (!added.length) return { text: String(text), added, skipped, invalid };

  if (client) {
    const wanted = client.trim().toLowerCase();
    const start = lines.findIndex((l) => isHeading(l) && headingName(l).toLowerCase() === wanted);
    if (start === -1) {
      while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
      if (lines.length) lines.push('');
      lines.push(`[${client.trim()}]`, ...added);
    } else {
      let end = lines.findIndex((l, i) => i > start && isHeading(l));
      if (end === -1) end = lines.length;
      let at = end;
      while (at > start + 1 && lines[at - 1].trim() === '') at--;
      lines.splice(at, 0, ...added);
    }
  } else {
    const first = lines.findIndex(isHeading);
    if (first === -1) {
      lines.push(...added);
    } else {
      let at = first;
      while (at > 0 && lines[at - 1].trim() === '') at--;
      const block = at === 0 ? [...added, ''] : added;
      lines.splice(at, 0, ...block);
    }
  }
  return { text: lines.join('\n') + '\n', added, skipped, invalid };
}

/** Entries grouped by client, in file order: [{ client, terms: [...] }]. Entries with no client come first. */
function groupEntries(text) {
  const groups = new Map();
  for (const e of parseWatchlist(text)) {
    const name = e.client || null;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(e.term);
  }
  const out = [];
  if (groups.has(null)) out.push({ client: null, terms: groups.get(null) });
  for (const [client, terms] of groups) if (client !== null) out.push({ client, terms });
  return out;
}

/** "Acme-Freight", "acme_freight" or "AcmeFreight" -> "Acme Freight". Null for hidden folders. */
function suggestionFromFolder(name) {
  if (!name || name.startsWith('.')) return null;
  let s = name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/[-_.\s]+/g, ' ').trim();
  if (!s) return null;
  if (s === s.toLowerCase()) s = s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  return problemWith(s) ? null : s;
}

/** Folder names directly inside each folder (never the files, never anything deeper). */
function folderNames(dirs) {
  const names = [];
  for (const dir of dirs) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue; // folder doesn't exist yet
    }
    for (const e of entries) if (e.isDirectory()) names.push({ name: e.name, from: path.join(dir, e.name) });
  }
  return names;
}

/** Write the watchlist so only you can read it, without ever leaving a half-written file. */
function writeWatchlist(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.renameSync(tmp, file);
  if (process.platform !== 'win32') fs.chmodSync(file, 0o600);
}

/** Remove entries matching any of the terms (other spellings count). Returns { text, removed, missing }. */
function removeEntries(text, terms) {
  const wanted = new Map(terms.map((t) => [normalise(String(t).trim()), String(t).trim()]));
  const found = new Set();
  const removed = [];
  const kept = String(text).replace(/\r\n/g, '\n').split('\n').filter((line) => {
    const t = line.trim();
    if (!t || t.startsWith('#') || isHeading(t)) return true;
    const key = normalise(t);
    if (wanted.has(key)) { found.add(key); removed.push(t); return false; }
    return true;
  });
  const missing = [...wanted].filter(([key]) => !found.has(key)).map(([, term]) => term);
  return { text: kept.join('\n'), removed, missing };
}

/** Remove a client heading and every entry under it. Returns { text, found, count }. */
function removeClient(text, client) {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const wanted = String(client).trim().toLowerCase();
  const start = lines.findIndex((l) => isHeading(l) && headingName(l).toLowerCase() === wanted);
  if (start === -1) return { text: String(text), found: false, count: 0 };
  let end = lines.findIndex((l, i) => i > start && isHeading(l));
  if (end === -1) end = lines.length;
  const count = lines.slice(start + 1, end).filter((l) => l.trim() && !l.trim().startsWith('#')).length;
  let from = start;
  while (from > 0 && lines[from - 1].trim() === '') from--;
  lines.splice(from, end - from, ...(from > 0 && end < lines.length ? [''] : []));
  return { text: lines.join('\n'), found: true, count };
}

module.exports = { removeEntries, removeClient, problemWith, clientProblem, addEntries, groupEntries, suggestionFromFolder, folderNames, writeWatchlist };
