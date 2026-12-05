# Changelog

## 0.3.0 (December 2026)

- New: `bin/setup.js`. One command creates your watchlist (readable only by you) and connects Claude Code. It asks first, backs up `~/.claude/settings.json`, keeps everything already in it, and only adds what's missing, so it's safe to run again. It leaves a settings file that isn't valid JSON untouched.
- New: `bin/doctor.js`. Checks Node, your watchlist (exists, has entries, not readable by others, not inside a git repository), the Claude Code hooks (present, and pointing to files that still exist), git hooks in the current repository, and runs a self-test. Every problem comes with its fix. Never prints watchlist names. Exit code 1 if anything needs fixing.
- README: a diagram of how it works, badges, and a shorter setup using the two new commands. The manual settings steps are still there.
- Nothing changed in how the existing commands, hooks, settings or exit codes behave.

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
