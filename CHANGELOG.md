# Changelog

## 0.2.1 (December 2026)

- Catches more forms of a watchlist name: run together or in camelCase ("AcmeFreight", "acmefreight"), URL-encoded ("Acme%20Freight"), with invisible characters inside (zero-width spaces, soft hyphens), and plurals of multi-word names ("Acme Freights").
- Single-word entries still match exactly, so ordinary words like "brambles" aren't blocked for a client called "Bramble".
- **Behaves differently:** some prompts or commits that passed before will now be blocked, if they contained one of these forms.
- README: tips for writing a good watchlist, and a note that typos and look-alike letters aren't caught.

## 0.2.0 (December 2026)

- New: git hooks. `bin/install-git-hooks.js` adds a **pre-commit** check (added lines and new or renamed file names) and a **commit-msg** check, using the same watchlist. Blocks only; fails closed; never overwrites an existing hook.
- Nothing changed in how the existing commands, hooks, settings or exit codes behave.

## 0.1.0 (December 2026)

- First release: Claude Code prompt hook, folder guard, and a command-line check for other AI tools.
