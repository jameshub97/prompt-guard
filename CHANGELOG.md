# Changelog

## 0.4.0 (December 2026)

- New: `bin/watchlist.js`, so you can fill in your watchlist without opening the file.
  - `add "Name" --client "Client"` puts names under the right client heading, creating it if needed. It skips names already on the list, including other spellings ("acme-freight" for "Acme Freight"), and refuses entries that would never match.
  - `suggest` offers the names of the folders in your client folders (`~/Clients` by default) as new clients, one at a time. It reads folder names only, never the files in them.
  - `list` shows your watchlist grouped by client. `list --counts` shows only the numbers, for when you're sharing your screen.
  - Run `add` on its own and it asks step by step: which client (its name goes on the list too), then names one per line until an empty line. No quotes or options to remember.
  - `import file.csv` reads a CRM or invoicing export. It picks columns with simple rules (company or client, contact or name, email), ignores everything else, holds back single first names and personal email domains like gmail.com, shows a preview, and adds nothing until you say yes. Columns can be chosen with `--client`, `--names` and `--domains`. The CSV is never changed.
  - `remove "Name"` takes a name off (other spellings count); `remove --client "Client"` takes off a whole client after asking.
- Setup prints a `pgw` shortcut so the watchlist commands work from any folder: `pgw suggest`, `pgw add`, `pgw list`.
- The watchlist is always written so only you can read it, and never left half-written.
- `setup` and `doctor` now point to these commands.
- README: a clearer "Fill in your watchlist" section showing how entries are matched and grouped.
- Nothing changed in how checking works, or in the existing commands, hooks, settings or exit codes.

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
