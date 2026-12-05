---
name: Release checklist
about: Steps to cut a new prompt-guard release
title: "Release vX.Y.Z"
labels: release
---

<!--
One issue per release. Tick items as you go and note anything skipped, with why.
Invented data only: no real client names, people or details anywhere in this issue,
the changelog, the release notes or the tag message.
-->

**Version:** vX.Y.Z
**Type:** patch / minor / major
**Release owner:**
**Target date:**

## 1. Scope

- [ ] Everything for this release is merged to `main`
- [ ] Open security reports (see SECURITY.md) are fixed or deliberately deferred
- [ ] Version bump fits the change:
  - patch: bug fixes, clearer messages, no behaviour change for existing watchlists
  - minor: new warning patterns, new hooks or options, off by default
  - major: anything that could block, allow or warn differently for an existing setup

## 2. Design commitments

Check the diff since the last tag: `git diff vPREVIOUS..main`

- [ ] **No dependencies.** `package.json` has no `dependencies` or `devDependencies`
- [ ] **No network calls or telemetry.** No new `http`, `https`, `net`, `dgram`, `fetch` or `child_process` use that reaches the network
- [ ] **No AI judging text.**
- [ ] **Fails closed.** A missing watchlist or unreadable input still blocks Claude Code prompts
- [ ] **`#ok ` skips warnings only.** A watchlist match still can't be skipped
- [ ] **Invented data only** in tests, examples, README and commit messages since the last tag

## 3. Tests

- [ ] CI is green on `main` for every OS/Node combination (Ubuntu, macOS, Windows; Node 20 and 22)
- [ ] `npm test` passes locally
- [ ] New warning patterns each have a test for what they catch **and** one for ordinary text they leave alone
- [ ] Test count in the README ("N tests") is still correct

## 4. Manual smoke test

Use a throwaway watchlist, never your real one.

```bash
printf '[Demo Client]\nAcme Freight\nJo Bloggs\n' > /tmp/pg-release-watchlist.txt
export PROMPT_GUARD_WATCHLIST=/tmp/pg-release-watchlist.txt
```

- [ ] Blocked, exit code `2`: `node bin/prompt-guard.js "Update for ACME-freight"; echo $?`
- [ ] Clear, exit code `0`: `node bin/prompt-guard.js "Update for a logistics client"; echo $?`
- [ ] Warnings, exit code `1`: `node bin/prompt-guard.js --warn "35 engineers by 12 March"; echo $?`
- [ ] No watchlist, exit code `3`: `PROMPT_GUARD_WATCHLIST=/tmp/does-not-exist node bin/prompt-guard.js "hi"; echo $?`
- [ ] Claude Code prompt hook blocks a watchlist term and lets a general prompt through
- [ ] Claude Code folder hook blocks reading a file inside a `PROMPT_GUARD_FOLDERS` folder
- [ ] Clipboard check works: `pbpaste | node bin/prompt-guard.js --warn`
- [ ] Clean up: `rm /tmp/pg-release-watchlist.txt && unset PROMPT_GUARD_WATCHLIST`

## 5. Docs

- [ ] README reflects new options, environment variables, exit codes and limits
- [ ] "Limits" section updated if this release changes what can slip through
- [ ] CONTRIBUTING.md and SECURITY.md still accurate
- [ ] Changelog / release notes drafted: what changed, anything users must do, anything that now blocks or warns differently

## 6. Cut the release

- [ ] Bump `version` in `package.json` (and any version string in `bin/`)
- [ ] Commit: `Release vX.Y.Z`
- [ ] Tag: `git tag -a vX.Y.Z -m "vX.Y.Z"`
- [ ] Push: `git push origin main --follow-tags`
- [ ] CI passes on the tagged commit
- [ ] GitHub release created from the tag with the release notes

## 7. After release

- [ ] Fresh clone of the tag follows the README Quick start successfully
- [ ] Security reporters credited, if they asked to be
- [ ] Deferred items opened as issues
- [ ] This issue closed

## Notes

<!-- Anything skipped, deferred or surprising. -->
