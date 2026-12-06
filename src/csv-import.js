// CSV import for the watchlist: pick the right columns with simple rules (no AI, no
// dependencies), build a plan, and let the person approve it before anything is written.
// Only the chosen columns are used. The CSV itself is never changed.

const { normalise } = require('./guard');

/** Parse CSV text (quoted fields, "" escapes, commas or semicolons, CRLF, BOM). Returns rows of strings. */
function parseCsv(text) {
  let s = String(text).replace(/^﻿/, '');
  const firstLine = s.split(/\r?\n/, 1)[0];
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

// Personal email providers: blocking these would block almost everything.
const FREE_MAIL = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'hotmail.co.uk', 'live.com', 'live.co.uk', 'msn.com',
  'yahoo.com', 'yahoo.co.uk', 'ymail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com',
  'gmx.com', 'gmx.co.uk', 'mail.com', 'btinternet.com', 'sky.com', 'virginmedia.com', 'talktalk.net', 'zoho.com',
]);

const CLIENT_HEADINGS = /\b(company|client|customer|organi[sz]ation|organi[sz]ation name|account|business|employer|firm|brand)\b/i;
const EMAIL_HEADINGS = /\b(e-?mail|email address)\b/i;
const NAME_HEADINGS = /\b(name|contact|person|full name|first name|last name|surname)\b/i;
const IGNORE_HEADINGS = /\b(amount|total|price|cost|value|date|time|created|updated|status|stage|notes?|comments?|description|phone|mobile|tel|address|street|city|postcode|zip|country|id|number|no\.?|vat|iban|sort code|website|url)\b/i;

const looksLikeName = (v) => /^[\p{L}][\p{L}\p{M}'’&.\- ]{0,58}$/u.test(v) && v.trim().split(/\s+/).length <= 6;
const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** What each column seems to hold, from its heading and a sample of its values. */
function classifyColumns(header, rows) {
  return header.map((h, i) => {
    const values = rows.map((r) => (r[i] || '').trim()).filter(Boolean);
    const share = (test) => (values.length ? values.filter(test).length / values.length : 0);
    let role = 'ignore';
    if (IGNORE_HEADINGS.test(h) && !CLIENT_HEADINGS.test(h) && !NAME_HEADINGS.test(h) && !EMAIL_HEADINGS.test(h)) role = 'ignore';
    else if (EMAIL_HEADINGS.test(h) && share(looksLikeEmail) >= 0.6) role = 'domains';
    else if (CLIENT_HEADINGS.test(h) && share(looksLikeName) >= 0.6) role = 'client';
    else if (NAME_HEADINGS.test(h) && share(looksLikeName) >= 0.6) role = 'names';
    return { index: i, heading: h, role };
  });
}

function domainOf(email) {
  const m = /@([^\s@>]+)$/.exec(String(email).trim().toLowerCase());
  return m ? m[1].replace(/\.$/, '') : null;
}

/**
 * Build the import plan from rows and a column choice { client, names: [], domains: [] } (column indexes).
 * Returns { groups: Map(client|null -> terms[]), singleNames: [], singleClients: [], freeMail, unusable }.
 * Single-word values in name columns are usually first names ("Sam"), which would block ordinary
 * text, so they're held back unless includeSingleNames is set.
 */
/** "O'Neil, Pat" -> "Pat O'Neil"; other values unchanged. */
function tidyName(v) {
  const m = /^([^,]+),\s*([^,]+)$/.exec(v);
  return m && looksLikeName(m[1].trim()) && looksLikeName(m[2].trim()) ? `${m[2].trim()} ${m[1].trim()}` : v;
}

function buildPlan(rows, choice, { includeSingleNames = false } = {}) {
  let unusable = 0;
  const groups = new Map();
  const singleNames = new Set();
  const singleClients = new Set();
  let freeMail = 0;
  const put = (client, term) => {
    if (!groups.has(client)) groups.set(client, []);
    const list = groups.get(client);
    if (!list.some((t) => normalise(t) === normalise(term))) list.push(term);
  };
  for (const r of rows) {
    const client = choice.client === null || choice.client === undefined ? null : (r[choice.client] || '').trim() || null;
    if (client) {
      put(client, client);
      if (client.split(/\s+/).length === 1) singleClients.add(client);
    }
    for (const i of choice.names || []) {
      const v = tidyName((r[i] || '').trim());
      if (!v) continue;
      if (!looksLikeName(v)) { unusable++; continue; }
      if (v.split(/\s+/).length === 1 && !includeSingleNames) { singleNames.add(v); continue; }
      put(client, v);
    }
    for (const i of choice.domains || []) {
      const d = domainOf(r[i] || '');
      if (!d) continue;
      if (FREE_MAIL.has(d)) { freeMail++; continue; }
      put(client, d);
    }
  }
  return { groups, singleNames: [...singleNames], singleClients: [...singleClients], freeMail, unusable };
}

module.exports = { parseCsv, classifyColumns, buildPlan, domainOf, tidyName, FREE_MAIL };
