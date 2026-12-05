# Changelog

## 0.2.0 (December 2026)

- New: git hooks. `bin/install-git-hooks.js` adds a **pre-commit** check (added lines and new or renamed file names) and a **commit-msg** check, using the same watchlist. Blocks only; fails closed; never overwrites an existing hook.
- Nothing changed in how the existing commands, hooks, settings or exit codes behave.

## 0.1.0 (December 2026)

- First release: Claude Code prompt hook, folder guard, and a command-line check for other AI tools.
