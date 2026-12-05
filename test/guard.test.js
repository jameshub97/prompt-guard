// Tests use only invented clients and people. Never put real client data in tests.

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalise, parseWatchlist, check, describe } = require('../src/guard');

const WATCHLIST = parseWatchlist(`
# invented example clients
[Acme Freight]
Acme Freight
Jo Bloggs
Project Kestrel
acme-freight.co.uk

[Bramble Health]
Bramble
Dr Amara Okafor
x
`);

const blockedTerms = (text) => check(text, { watchlist: WATCHLIST }).blocked.map((b) => b.term);

test('normalises case, punctuation and accents', () => {
  assert.equal(normalise('J.Bloggs@Acme-Freight.CO.UK!'), ' j bloggs acme freight co uk ');
  assert.equal(normalise('Zoë'), ' zoe ');
});

test('parses headings, comments and skips one-character entries', () => {
  assert.equal(WATCHLIST.length, 6);
  assert.deepEqual(WATCHLIST[0], { term: 'Acme Freight', key: ' acme freight ', client: 'Acme Freight' });
  assert.equal(WATCHLIST.find((e) => e.term === 'Bramble').client, 'Bramble Health');
});

test('blocks a client name however it is written', () => {
  for (const text of [
    'Draft a status update for Acme Freight',
    'draft a status update for ACME FREIGHT',
    'notes on acme-freight please',
    'Acme\nFreight said releases are slow',
    'What did "Acme Freight," say?',
  ]) {
    assert.deepEqual(blockedTerms(text), ['Acme Freight'], text);
  }
});

test('blocks people, codenames and email domains', () => {
  assert.deepEqual(blockedTerms('Summarise what Jo Bloggs said'), ['Jo Bloggs']);
  assert.deepEqual(blockedTerms('Is project kestrel on track?'), ['Project Kestrel']);
  // The domain also contains the company name, so both are reported.
  assert.deepEqual(blockedTerms('Reply to sam@acme-freight.co.uk'), ['Acme Freight', 'acme-freight.co.uk']);
  assert.deepEqual(blockedTerms('Email from Dr. Amara Okafor'), ['Dr Amara Okafor']);
});

test('reports every match once, with its client', () => {
  const { blocked } = check('Jo Bloggs from Acme Freight and Bramble. Jo Bloggs again.', { watchlist: WATCHLIST });
  assert.deepEqual(
    blocked.map((b) => `${b.term}|${b.client}`),
    ['Acme Freight|Acme Freight', 'Jo Bloggs|Acme Freight', 'Bramble|Bramble Health'],
  );
});

test('matches whole words only', () => {
  // "Bramble" must not match inside other words.
  assert.deepEqual(blockedTerms('The brambleberry jam and Brambles are fine'), []);
  assert.deepEqual(blockedTerms('Acme Freighters is a different company'), []);
});

test('allows general workflow language', () => {
  assert.deepEqual(
    blockedTerms('A team of about 40 says releases wait on a shared staging environment. Draft a Change Plan template.'),
    [],
  );
});

test('warnings are off by default', () => {
  assert.deepEqual(check('Release on 12/03/2027, 40% slower, 35 engineers', { watchlist: [] }).warnings, []);
});

test('warns on patterns that often mean real data', () => {
  const text =
    'On 12 March, 35 engineers said reviews were 40% slower. See https://intranet.example/x or email ann@example.com. ' +
    'Their lead said "we never get time to fix the flaky tests at all". Ask Priya about it.';
  const kinds = check(text, { watchlist: [], warn: true }).warnings.map((w) => w.kind);
  for (const kind of ['date', 'count of people', 'percentage', 'link', 'email address', 'quoted speech', 'name-like word']) {
    assert.ok(kinds.includes(kind), `expected a ${kind} warning, got ${kinds}`);
  }
});

test('does not warn on ordinary capitalised words or allow-listed terms', () => {
  const text = 'Hello. Can you help me draft an update for Slack and Jira? Thanks.';
  assert.deepEqual(check(text, { watchlist: [], warn: true }).warnings, []);
  // Your own product and personal names go in your allowlist.
  const own = check('Please draft a Frixe update. Thanks, James.', { watchlist: [], warn: true, allowlist: ['Frixe', 'James'] });
  assert.deepEqual(own.warnings, []);
  const custom = check('Please tidy this Kubernetes note.', { watchlist: [], warn: true, allowlist: ['Kubernetes'] });
  assert.deepEqual(custom.warnings, []);
});

test('describe() names what matched without repeating the whole message', () => {
  const result = check('Write to Jo Bloggs about the secret plan', { watchlist: WATCHLIST });
  const message = describe(result);
  assert.match(message, /Blocked/);
  assert.match(message, /"Jo Bloggs" \(Acme Freight\)/);
  assert.doesNotMatch(message, /secret plan/);
});

// 0.2.1: forms that used to slip past (found by trying to get names through).
test('catches names run together, in camelCase or as one word', () => {
  for (const text of ['Rename the AcmeFreight service', 'acmefreight dashboard', 'ACMEFREIGHT logs', 'two acmefreights']) {
    assert.deepEqual(blockedTerms(text), ['Acme Freight'], text);
  }
});

test('catches URL-encoded names', () => {
  assert.deepEqual(blockedTerms('https://x.example/?q=Acme%20Freight'), ['Acme Freight']);
  assert.deepEqual(blockedTerms('broken %E0%A4%A encoding, Acme Freight'), ['Acme Freight']); // bad sequences are left alone
});

test('catches names with invisible characters inside', () => {
  assert.deepEqual(blockedTerms('Ac­me Freight'), ['Acme Freight']); // soft hyphen
  assert.deepEqual(blockedTerms('Acme​ Fre‍ight'), ['Acme Freight']); // zero-width characters
});

test('catches plurals of multi-word names', () => {
  assert.deepEqual(blockedTerms('Both Acme Freights teams'), ['Acme Freight']);
});

test('new matching does not raise false alarms on ordinary developer text', () => {
  for (const text of [
    'Rename the freightCalculator module',
    'Write tests for the AcmeFreightliner class', // longer word, different name
    'acmefreightliner logs',
    'The brambles in the garden', // single-word entries stay exact
    'Explain useEffect versus useLayoutEffect',
    'Our iPhone and macOS builds fail on CI',
  ]) {
    assert.deepEqual(blockedTerms(text), [], text);
  }
});
