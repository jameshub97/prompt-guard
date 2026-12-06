// Adding to, listing and suggesting for the watchlist, against temporary files only.

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { addEntries, groupEntries, suggestionFromFolder } = require('../src/watchlist-file');
const { parseWatchlist, check } = require('../src/guard');

const CLI = path.join(__dirname, '..', 'bin', 'watchlist.js');

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-watchlist-'));
  const file = path.join(dir, 'pg', 'watchlist.txt');
  const folders = path.join(dir, 'Clients');
  const env = { ...process.env, PROMPT_GUARD_WATCHLIST: file, PROMPT_GUARD_FOLDERS: folders };
  const run = (...args) => spawnSync('node', [CLI, ...args], { env, encoding: 'utf8', input: '' });
  return { dir, file, folders, run, read: () => fs.readFileSync(file, 'utf8') };
}

test('add creates a private watchlist and the names are then blocked', () => {
  const s = sandbox();
  const r = s.run('add', 'Acme Freight', 'Jo Bloggs', '--client', 'Acme Freight');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Added 2 entries under \[Acme Freight\]/);
  if (process.platform !== 'win32') assert.equal(fs.statSync(s.file).mode & 0o777, 0o600);
  const entries = parseWatchlist(s.read());
  assert.deepEqual(entries.map((e) => [e.term, e.client]), [['Acme Freight', 'Acme Freight'], ['Jo Bloggs', 'Acme Freight']]);
  assert.equal(check('Note for jo bloggs', { watchlist: entries, allowlist: [], warn: false }).blocked.length, 1);
});

test('new entries go at the end of their client section, not the end of the file', () => {
  const text = '[Acme Freight]\nAcme Freight\n\n[Bramble Health]\nBramble Health\n';
  const out = addEntries(text, ['Project Kestrel'], 'acme freight').text;
  assert.equal(out, '[Acme Freight]\nAcme Freight\nProject Kestrel\n\n[Bramble Health]\nBramble Health\n');
});

test('a new client gets its own heading', () => {
  const out = addEntries('[Acme Freight]\nAcme Freight\n', ['Bramble Health'], 'Bramble Health').text;
  assert.equal(out, '[Acme Freight]\nAcme Freight\n\n[Bramble Health]\nBramble Health\n');
});

test('entries without a client go above the first heading', () => {
  const out = addEntries('# notes\n\n[Acme Freight]\nAcme Freight\n', ['Kestrel']).text;
  const entries = parseWatchlist(out);
  assert.deepEqual(entries.find((e) => e.term === 'Kestrel').client, null);
  assert.equal(entries.find((e) => e.term === 'Acme Freight').client, 'Acme Freight');
});

test('duplicates are skipped, including other spellings of the same name', () => {
  const r = addEntries('[Acme Freight]\nAcme Freight\n', ['acme-freight', 'ACME FREIGHT', 'Jo Bloggs', 'jo  bloggs'], 'Acme Freight');
  assert.deepEqual(r.added, ['Jo Bloggs']);
  assert.equal(r.skipped.length, 3);
});

test('notes, headings and tiny entries are refused with a reason', () => {
  const r = addEntries('', ['# note', '[Heading]', 'A', '  '], 'Acme Freight');
  assert.deepEqual(r.added, []);
  assert.equal(r.invalid.length, 4);
  for (const i of r.invalid) assert.ok(i.problem);
});

test('a client name with brackets is refused and nothing is written', () => {
  const s = sandbox();
  const r = s.run('add', 'Acme Freight', '--client', 'Acme]');
  assert.equal(r.status, 1);
  assert.ok(!fs.existsSync(s.file));
});

test('list groups entries by client; --counts never prints names', () => {
  const s = sandbox();
  s.run('add', 'Acme Freight', 'Jo Bloggs', '--client', 'Acme Freight');
  s.run('add', 'Kestrel');
  const full = s.run('list');
  assert.match(full.stdout, /No client heading \(1\)\n {2}Kestrel/);
  assert.match(full.stdout, /Acme Freight \(2\)\n {2}Acme Freight\n {2}Jo Bloggs/);
  const counts = s.run('list', '--counts');
  assert.match(counts.stdout, /3 entries/);
  for (const name of ['Acme', 'Bloggs', 'Kestrel']) assert.doesNotMatch(counts.stdout, new RegExp(name));
  assert.deepEqual(groupEntries(s.read()).map((g) => g.client), [null, 'Acme Freight']);
});

test('suggest only offers folder names, never files or what is inside them', () => {
  const s = sandbox();
  fs.mkdirSync(path.join(s.folders, 'Acme-Freight', 'Secret Project Nightjar'), { recursive: true });
  fs.mkdirSync(path.join(s.folders, 'bramble_health'));
  fs.mkdirSync(path.join(s.folders, '.git'));
  fs.writeFileSync(path.join(s.folders, 'Contract Hollyoak.txt'), 'Zorblax Ltd');
  s.run('add', 'Acme Freight', '--client', 'Acme Freight');

  const preview = s.run('suggest');
  assert.match(preview.stdout, /Bramble Health {3}\(from the folder "bramble_health"\)/);
  assert.match(preview.stdout, /nothing added/);
  assert.doesNotMatch(s.read(), /Bramble/, 'no terminal and no --yes: nothing changes');

  assert.equal(s.run('suggest', '--yes').status, 0);
  const groups = groupEntries(s.read());
  assert.deepEqual(groups.map((g) => g.client), ['Acme Freight', 'Bramble Health']);
  for (const never of ['Nightjar', 'Hollyoak', 'Zorblax', 'git']) assert.doesNotMatch(s.read(), new RegExp(never));
});

test('folder names are tidied into readable client names', () => {
  assert.equal(suggestionFromFolder('Acme-Freight'), 'Acme Freight');
  assert.equal(suggestionFromFolder('acme_freight'), 'Acme Freight');
  assert.equal(suggestionFromFolder('AcmeFreight'), 'Acme Freight');
  assert.equal(suggestionFromFolder('.hidden'), null);
  assert.equal(suggestionFromFolder('x'), null);
});

test('step-by-step add: asks for the client, adds its name, then the names typed until a blank line', () => {
  const s = sandbox();
  const env = { ...process.env, PROMPT_GUARD_WATCHLIST: s.file, PROMPT_GUARD_FOLDERS: s.folders };
  const r = spawnSync('node', [CLI, 'add', '--interactive'], { env, encoding: 'utf8', input: 'Acme Freight\nJo Bloggs\nProject Kestrel\n\nNot This One\n' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Which client\?/);
  assert.match(r.stdout, /Added 3 entries under \[Acme Freight\]/);
  const groups = groupEntries(s.read());
  assert.deepEqual(groups, [{ client: 'Acme Freight', terms: ['Acme Freight', 'Jo Bloggs', 'Project Kestrel'] }]);
  assert.doesNotMatch(s.read(), /Not This One/, 'stops at the first empty line');
});

test('step-by-step add with no client puts names above the client headings', () => {
  const s = sandbox();
  s.run('add', 'Acme Freight', '--client', 'Acme Freight');
  const env = { ...process.env, PROMPT_GUARD_WATCHLIST: s.file, PROMPT_GUARD_FOLDERS: s.folders };
  spawnSync('node', [CLI, 'add', '--interactive'], { env, encoding: 'utf8', input: '\nKestrel\n\n' });
  assert.deepEqual(groupEntries(s.read()).map((g) => [g.client, g.terms]), [[null, ['Kestrel']], ['Acme Freight', ['Acme Freight']]]);
});

test('add with no names and no terminal explains usage instead of waiting', () => {
  const r = sandbox().run('add');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Nothing to add/);
});

// ---- CSV import and remove ----
const { parseCsv, classifyColumns, buildPlan, domainOf } = require('../src/csv-import');
const { removeEntries, removeClient } = require('../src/watchlist-file');

const CRM = '﻿Company,Contact name,Email,Invoice total,Notes\r\n' +
  '"Acme Freight",Jo Bloggs,jo@acme-freight.co.uk,1200,"Project Zorblax, do not share"\r\n' +
  'Acme Freight,Sam,sam@gmail.com,10,x\r\n' +
  'Bramble Health,"ONeil, Pat",pat@bramble-health.io,5,y\r\n';

test('CSV parsing handles quotes, commas inside quotes, escaped quotes, semicolons, CRLF and a BOM', () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n'), [['a', 'b'], ['x, y', 'say "hi"']]);
  assert.deepEqual(parseCsv('Firma;Kontakt\nAcme;Jo Bloggs\n'), [['Firma', 'Kontakt'], ['Acme', 'Jo Bloggs']]);
});

test('columns are picked by their headings and values; amounts, dates and notes are ignored', () => {
  const [header, ...rows] = parseCsv(CRM);
  assert.deepEqual(classifyColumns(header, rows).map((c) => c.role), ['client', 'names', 'domains', 'ignore', 'ignore']);
  // A misleading heading isn't enough: values that don't look like names aren't used.
  assert.equal(classifyColumns(['Name'], [['12/03/2026'], ['£400'], ['n/a 2']])[0].role, 'ignore');
});

test('the plan holds back single first names and personal email domains, and flips "Last, First"', () => {
  const [, ...rows] = parseCsv(CRM);
  const plan = buildPlan(rows, { client: 0, names: [1], domains: [2] });
  assert.deepEqual(plan.groups.get('Acme Freight'), ['Acme Freight', 'Jo Bloggs', 'acme-freight.co.uk']);
  assert.deepEqual(plan.groups.get('Bramble Health'), ['Bramble Health', 'Pat ONeil', 'bramble-health.io']);
  assert.deepEqual(plan.singleNames, ['Sam']);
  assert.equal(plan.freeMail, 1);
  assert.equal(domainOf('Jo <jo@Acme-Freight.co.uk>'), null, 'only plain addresses are used');
  assert.equal(domainOf('jo@Acme-Freight.co.uk'), 'acme-freight.co.uk');
});

test('import previews without --yes, then adds only the chosen columns', () => {
  const s = sandbox();
  const file = path.join(s.dir, 'crm.csv');
  fs.writeFileSync(file, CRM);
  const preview = s.run('import', file);
  assert.equal(preview.status, 0);
  assert.match(preview.stdout, /Would add 6 entries across 2 clients/);
  assert.match(preview.stdout, /single first name held back[^\n]*Sam/);
  assert.match(preview.stdout, /Nothing added \(preview only\)/);
  assert.ok(!fs.existsSync(s.file));

  assert.equal(s.run('import', file, '--yes').status, 0);
  const text = s.read();
  assert.deepEqual(groupEntries(text).map((g) => g.client), ['Acme Freight', 'Bramble Health']);
  for (const never of ['Zorblax', '1200', 'gmail', 'Sam']) assert.doesNotMatch(text, new RegExp(never), never);
  assert.equal(fs.readFileSync(file, 'utf8'), CRM, 'the CSV is never changed');
});

test('import with named columns uses exactly those, and reports a missing column clearly', () => {
  const s = sandbox();
  const file = path.join(s.dir, 'crm.csv');
  fs.writeFileSync(file, CRM);
  assert.equal(s.run('import', file, '--client', 'Company', '--yes').status, 0);
  assert.deepEqual(groupEntries(s.read()).map((g) => g.terms), [['Acme Freight'], ['Bramble Health']]);
  const bad = s.run('import', file, '--names', 'Nope');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /no column called "Nope"/);
});

test('remove takes off a name (any spelling) or a whole client, and says what it could not find', () => {
  const text = '[Acme Freight]\nAcme Freight\nJo Bloggs\n\n[Bramble Health]\nBramble Health\n';
  const r = removeEntries(text, ['jo-bloggs', 'Nobody']);
  assert.deepEqual(r.removed, ['Jo Bloggs']);
  assert.deepEqual(r.missing, ['Nobody']);
  const c = removeClient(text, 'acme freight');
  assert.equal(c.count, 2);
  assert.equal(c.text, '[Bramble Health]\nBramble Health\n');

  const s = sandbox();
  s.run('add', 'Acme Freight', 'Jo Bloggs', '--client', 'Acme Freight');
  assert.equal(s.run('remove', '--client', 'Acme Freight').status, 1, 'no terminal and no --yes: nothing removed');
  assert.match(s.read(), /Jo Bloggs/);
  assert.equal(s.run('remove', '--client', 'Acme Freight', '--yes').status, 0);
  assert.equal(parseWatchlist(s.read()).length, 0);
});
