#!/usr/bin/env node
// Manage your watchlist without opening the file.
//
//   node bin/watchlist.js add              asks which client, then for names one per line
//   node bin/watchlist.js add "Acme Freight" "Jo Bloggs" --client "Acme Freight"
//   node bin/watchlist.js list             your entries, grouped by client
//   node bin/watchlist.js list --counts    counts only, no names (safe when sharing your screen)
//   node bin/watchlist.js suggest          offers your client folder names, one at a time
//   node bin/watchlist.js import file.csv  previews names from a CRM or invoicing export, then asks
//   node bin/watchlist.js remove "Name"    or: remove --client "Client"
//
// Everything stays on your computer. suggest reads folder names only, never the files in them.

const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');
const { loadConfig } = require('../src/guard');
const { WATCHLIST_TEMPLATE } = require('../src/setup-lib');
const w = require('../src/watchlist-file');
const csv = require('../src/csv-import');

const USAGE = `Usage (or use the pgw shortcut that setup prints):
  node bin/watchlist.js add                 asks you step by step
  node bin/watchlist.js add "Name" ["Another name" ...] [--client "Client name"]
  node bin/watchlist.js list [--counts]
  node bin/watchlist.js suggest [--yes]
  node bin/watchlist.js import file.csv [--client "Column"] [--names "Column,Column"] [--domains "Column"] [--include-single-names] [--yes]
  node bin/watchlist.js remove "Name" ["Another name" ...]
  node bin/watchlist.js remove --client "Client name" [--yes]`;

function parseArgs(argv) {
  const out = { command: argv[0], terms: [], client: null, yes: false, counts: false, interactive: false, names: null, domains: null, includeSingleNames: false };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--client') out.client = argv[++i] ?? '';
    else if (a.startsWith('--client=')) out.client = a.slice(9);
    else if (a === '--yes' || a === '-y') out.yes = true;
    else if (a === '--counts') out.counts = true;
    else if (a === '--interactive') out.interactive = true;
    else if (a === '--include-single-names') out.includeSingleNames = true;
    else if (a === '--names') out.names = argv[++i] ?? '';
    else if (a.startsWith('--names=')) out.names = a.slice(8);
    else if (a === '--domains') out.domains = argv[++i] ?? '';
    else if (a.startsWith('--domains=')) out.domains = a.slice(10);
    else if (a.startsWith('--')) { console.error(`Unknown option: ${a}\n\n${USAGE}`); process.exit(1); }
    else out.terms.push(a);
  }
  return out;
}

function readWatchlist(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

function save(file, text, existed) {
  w.writeWatchlist(file, text);
  if (!existed) console.log(`Created ${file} (readable only by you).`);
}

/**
 * Step-by-step mode: the first line is the client (blank for none), then one name per line
 * until an empty line. Reads lines as they arrive, so it works typed or piped in.
 */
async function askForEntries() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  const lines = rl[Symbol.asyncIterator]();
  const next = async (prompt) => {
    process.stdout.write(prompt);
    const { value, done } = await lines.next();
    if (!done && !process.stdin.isTTY) process.stdout.write('\n');
    return done ? null : value.trim();
  };
  const client = await next('Which client? (press Enter for none) ');
  if (client) console.log(`"${client}" itself goes on the list too.`);
  console.log('Add names one per line: people, codenames, email domains. Press Enter on an empty line when you\'re done.');
  // The client's own name is the first thing to protect (skipped if it's already there).
  const terms = client ? [client] : [];
  for (;;) {
    const name = await next('> ');
    if (!name) break;
    terms.push(name);
  }
  rl.close();
  return { client: client || null, terms };
}

async function add(args) {
  let { terms, client } = args;
  if (!terms.length && (args.interactive || process.stdin.isTTY)) ({ terms, client } = await askForEntries());
  if (!terms.length) { console.error(`Nothing to add.\n\n${USAGE}`); return args.interactive || process.stdin.isTTY ? 0 : 1; }
  const clientProblem = w.clientProblem(client);
  if (clientProblem) { console.error(`Not added: ${clientProblem}.`); return 1; }
  const { watchlistPath: file } = loadConfig();
  const before = readWatchlist(file);
  const { text, added, skipped, invalid } = w.addEntries(before ?? WATCHLIST_TEMPLATE, terms, client);
  if (added.length) save(file, text, before !== null);
  const where = client ? ` under [${client.trim()}]` : '';
  if (added.length) console.log(`Added ${added.length} ${added.length === 1 ? 'entry' : 'entries'}${where}.`);
  if (skipped.length) console.log(`Already on your list, so skipped: ${skipped.length}.`);
  for (const { term, problem } of invalid) console.log(`Not added "${term}": ${problem}.`);
  const short = added.filter((t) => t.replace(/[^\p{L}\p{N}]/gu, '').length <= 3);
  if (short.length) console.log('Tip: very short entries match whole words only, but may still catch the odd ordinary word.');
  return invalid.length && !added.length ? 1 : 0;
}

function list({ counts }) {
  const { watchlistPath: file } = loadConfig();
  const text = readWatchlist(file);
  if (text === null) { console.log(`No watchlist yet at ${file}.\nAdd one with: node bin/watchlist.js add "Name" --client "Client"`); return 3; }
  const groups = w.groupEntries(text);
  const total = groups.reduce((n, g) => n + g.terms.length, 0);
  console.log(`${file}: ${total} ${total === 1 ? 'entry' : 'entries'}${counts ? '' : ' (shown on this screen only)'}\n`);
  let n = 0;
  for (const g of groups) {
    const label = g.client ? g.client : 'No client heading';
    const many = `${g.terms.length} ${g.terms.length === 1 ? 'entry' : 'entries'}`;
    if (counts) { console.log(`  ${g.client ? `Client ${++n}` : label}: ${many}`); continue; }
    console.log(`${label} (${g.terms.length})`);
    for (const t of g.terms) console.log(`  ${t}`);
  }
  if (!groups.length) console.log('  (empty: nothing is blocked yet)');
  return 0;
}

async function suggest({ yes }) {
  const { watchlistPath: file } = loadConfig();
  const folders = (process.env.PROMPT_GUARD_FOLDERS || path.join(os.homedir(), 'Clients')).split(path.delimiter).filter(Boolean);
  const before = readWatchlist(file);
  let text = before ?? WATCHLIST_TEMPLATE;
  const ideas = [];
  const seen = new Set();
  for (const { name } of w.folderNames(folders)) {
    const s = w.suggestionFromFolder(name);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    if (w.addEntries(text, [s], s).added.length) ideas.push({ name, s });
  }
  if (!ideas.length) {
    console.log(`No new suggestions. Looked at folder names in: ${folders.join(', ')}`);
    return 0;
  }
  const interactive = !yes && process.stdin.isTTY;
  if (!yes && !interactive) {
    console.log('Suggestions from your client folders (nothing added; run with --yes to add them all):');
    for (const { name, s } of ideas) console.log(`  ${s}   (from the folder "${name}")`);
    return 0;
  }
  const rl = interactive ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null;
  const ask = (q) => new Promise((resolve) => rl.question(q, (a) => resolve(/^y(es)?$/i.test(a.trim()))));
  let count = 0;
  for (const { name, s } of ideas) {
    const ok = yes || (await ask(`Add "${s}" as a client (from the folder "${name}")? [y/N] `));
    if (!ok) continue;
    text = w.addEntries(text, [s], s).text;
    count++;
  }
  rl?.close();
  if (count) {
    save(file, text, before !== null);
    console.log(`Added ${count} ${count === 1 ? 'client' : 'clients'}. Add their people, codenames and email domains with:`);
    console.log('  node bin/watchlist.js add "Name" --client "Client"');
  } else {
    console.log('Nothing added.');
  }
  return 0;
}

function confirm(question) {
  if (!process.stdin.isTTY) return Promise.resolve(null);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(`${question} [y/N] `, (a) => { rl.close(); resolve(/^y(es)?$/i.test(a.trim())); }));
}

async function remove(args) {
  const { watchlistPath: file } = loadConfig();
  const before = readWatchlist(file);
  if (before === null) { console.log(`No watchlist yet at ${file}.`); return 3; }
  if (args.client !== null) {
    const preview = w.removeClient(before, args.client);
    if (!preview.found) { console.log(`No client called [${args.client}] on your list.`); return 1; }
    const ok = args.yes || (await confirm(`Remove [${args.client}] and its ${preview.count} ${preview.count === 1 ? 'entry' : 'entries'}?`));
    if (ok === null) { console.log('Nothing removed. Run with --yes to remove it.'); return 1; }
    if (!ok) { console.log('Nothing removed.'); return 0; }
    w.writeWatchlist(file, preview.text);
    console.log(`Removed [${args.client}] and ${preview.count} ${preview.count === 1 ? 'entry' : 'entries'}.`);
    return 0;
  }
  if (!args.terms.length) { console.error(`Nothing to remove.\n\n${USAGE}`); return 1; }
  const { text, removed, missing } = w.removeEntries(before, args.terms);
  if (removed.length) w.writeWatchlist(file, text);
  console.log(`Removed ${removed.length} ${removed.length === 1 ? 'entry' : 'entries'}.`);
  for (const m of missing) console.log(`Not on your list: "${m}".`);
  return removed.length ? 0 : 1;
}

async function importCsv(args) {
  const source = args.terms[0];
  if (!source) { console.error(`Which CSV file?\n\n${USAGE}`); return 1; }
  let rows;
  try {
    rows = csv.parseCsv(fs.readFileSync(source, 'utf8'));
  } catch (err) {
    console.error(`Couldn't read ${source}: ${err.code === 'ENOENT' ? 'file not found' : err.message}`);
    return 1;
  }
  if (rows.length < 2) { console.error('That CSV has no rows under its headings.'); return 1; }
  const [header, ...body] = rows;
  const columns = csv.classifyColumns(header, body);
  const find = (name) => {
    const i = header.findIndex((h) => h.trim().toLowerCase() === name.trim().toLowerCase());
    if (i === -1) throw new Error(`no column called "${name}". Columns: ${header.join(', ')}`);
    return i;
  };
  let choice;
  try {
    const explicit = args.client !== null || args.names !== null || args.domains !== null;
    const list = (v) => (v ? v.split(',').map(find) : []);
    choice = explicit
      ? { client: args.client !== null ? find(args.client) : null, names: list(args.names), domains: list(args.domains) }
      : {
          client: columns.find((c) => c.role === 'client')?.index ?? null,
          names: columns.filter((c) => c.role === 'names').map((c) => c.index),
          domains: columns.filter((c) => c.role === 'domains').map((c) => c.index),
        };
  } catch (err) {
    console.error(`Not imported: ${err.message}.`);
    return 1;
  }
  const used = new Set([choice.client, ...choice.names, ...choice.domains].filter((i) => i !== null));
  if (!used.size) {
    console.log(`No columns look like client names, people or email addresses. Choose them yourself, for example:\n  --client "Company" --names "Contact" --domains "Email"\nColumns: ${header.join(', ')}`);
    return 1;
  }
  console.log(`Columns in ${path.basename(source)}:`);
  const roleOf = (i) => (i === choice.client ? 'client names' : choice.names.includes(i) ? 'people' : choice.domains.includes(i) ? 'email domains only' : null);
  for (let i = 0; i < header.length; i++) console.log(`  ${roleOf(i) ? '✓' : '·'} ${header[i]}${roleOf(i) ? `  → ${roleOf(i)}` : '  (ignored)'}`);

  const plan = csv.buildPlan(body, choice, { includeSingleNames: args.includeSingleNames });
  const { watchlistPath: file } = loadConfig();
  const before = readWatchlist(file);
  let text = before ?? WATCHLIST_TEMPLATE;
  let added = 0;
  let skipped = 0;
  for (const [client, terms] of plan.groups) {
    const r = w.addEntries(text, terms, client);
    text = r.text;
    added += r.added.length;
    skipped += r.skipped.length + r.invalid.length;
  }
  const clients = [...plan.groups.keys()].filter(Boolean).length;
  console.log(`\nWould add ${added} ${added === 1 ? 'entry' : 'entries'}${clients ? ` across ${clients} ${clients === 1 ? 'client' : 'clients'}` : ''}.`);
  if (skipped) console.log(`  ${skipped} already on your list or too short to use.`);
  if (plan.freeMail) console.log(`  ${plan.freeMail} personal email ${plan.freeMail === 1 ? 'address' : 'addresses'} (like gmail.com) left out, so they don't block everything.`);
  if (plan.unusable) console.log(`  ${plan.unusable} ${plan.unusable === 1 ? 'value' : 'values'} in name columns didn't look like a name, so left out.`);
  if (plan.singleNames.length) {
    console.log(`  ${plan.singleNames.length} single first ${plan.singleNames.length === 1 ? 'name' : 'names'} held back, because they'd block ordinary text: ${plan.singleNames.slice(0, 8).join(', ')}${plan.singleNames.length > 8 ? ', …' : ''}`);
    console.log('    Add any you really type with pgw add, or rerun with --include-single-names.');
  }
  if (plan.singleClients.length) console.log(`  Check these one-word client names aren't everyday words: ${plan.singleClients.slice(0, 8).join(', ')}${plan.singleClients.length > 8 ? ', …' : ''}`);
  if (!added) { console.log('Nothing new to add.'); return 0; }
  const ok = args.yes || (await confirm('Add them?'));
  if (ok === null) { console.log('Nothing added (preview only). Run with --yes to add them.'); return 0; }
  if (!ok) { console.log('Nothing added.'); return 0; }
  save(file, text, before !== null);
  console.log(`Added ${added} ${added === 1 ? 'entry' : 'entries'}. Your CSV wasn't changed: delete it or keep it somewhere safe, as it's client data.`);
  return 0;
}

(async () => {
  const args = parseArgs(process.argv.slice(2));
  const commands = { add, list, suggest, remove, import: importCsv };
  if (!commands[args.command]) { console.log(USAGE); process.exit(args.command ? 1 : 0); }
  process.exit(await commands[args.command](args));
})().catch((err) => { console.error(`Stopped: ${err.message}`); process.exit(1); });
