# prompt-guard

[![Tests](https://github.com/jameshub97/prompt-guard/actions/workflows/test.yml/badge.svg)](https://github.com/jameshub97/prompt-guard/actions/workflows/test.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
![Node 20 or later](https://img.shields.io/badge/node-20%2B-339933.svg)
![No dependencies](https://img.shields.io/badge/dependencies-none-brightgreen.svg)
[![Latest release](https://img.shields.io/github/v/release/jameshub97/prompt-guard?label=latest%20release)](https://github.com/jameshub97/prompt-guard/releases)

**Stops you accidentally sending a client's name or details to an AI tool.**

You write a list of names that must never leave your machine: clients, people, project codenames, email domains. prompt-guard checks what you're about to send to an AI tool, or commit to git, and stops it if any of those names are in it. It tells you what it found, so you can rewrite it in general terms and carry on.

It's for anyone who uses AI tools alongside client work: freelancers, consultants, agencies and engineering teams.

- **It stays on your computer.** Nothing is sent anywhere. No account, no server.
- **It doesn't use AI to decide.** Asking an AI whether text is sensitive would mean sending it to AI first. prompt-guard uses simple rules you can read.
- **Nothing else to install.** It needs only Node.js.

## How it works

```mermaid
flowchart TD
    A["You send a prompt, paste text or make a commit"] --> B{"Any name from<br/>your watchlist?"}
    B -- "No" --> C["✓ It goes through as normal"]
    B -- "Yes" --> D["✗ Stopped, and you're shown<br/>which name it found"]
    D --> E["Reword it without the name"]
    E --> B
    classDef ok fill:#e6f4ea,stroke:#2e7d32,color:#111
    classDef stop fill:#fdecea,stroke:#c62828,color:#111
    class C ok
    class D stop
```

The check happens on your computer, against your list. It also stops Claude Code opening the folders where you keep client files.

In Claude Code, a blocked prompt looks like this:

![prompt-guard stopping a prompt in Claude Code because it names a client from the watchlist](docs/claude-code-block.png)

## What's new

**0.3.0:** two new commands make setup easier. `node bin/setup.js` creates your watchlist and connects Claude Code in one go, and `node bin/doctor.js` checks everything is switched on and tells you how to fix anything that isn't.

| Version | What it added |
|---|---|
| 0.3.0 | `setup` and `doctor` commands |
| 0.2.1 | Catches more forms of a name: "AcmeFreight", "acme%20freight", hidden characters, plurals |
| 0.2.0 | Git hooks: client names can't end up in commits |
| 0.1.0 | Claude Code prompt check, client folder guard, the `pg` check for other AI tools |

Full details are in [CHANGELOG.md](CHANGELOG.md) and on the [Releases page](https://github.com/jameshub97/prompt-guard/releases).

## Try it in two minutes

You'll need [Node.js](https://nodejs.org) version 20 or later, and git. To check, run `node --version` in a terminal.

**1. Download it and run its tests.**

```bash
git clone https://github.com/jameshub97/prompt-guard.git
cd prompt-guard
npm test
```

You should see a line saying `pass 45` and another saying `fail 0`.

**2. Make a practice watchlist with one made-up client.**

```bash
printf 'Acme Freight\n' > /tmp/demo-watchlist.txt
export PROMPT_GUARD_WATCHLIST=/tmp/demo-watchlist.txt
```

**3. Try to send that name.**

```bash
node bin/prompt-guard.js "Draft an update for Acme Freight"
```

You should see:

```text
Blocked: this contains client details from your watchlist:
  - "Acme Freight"
Remove or generalise them, then try again.
```

**4. Now say the same thing in general terms.**

```bash
node bin/prompt-guard.js "Draft an update for a logistics client"
```

You should see `Clear: no watchlist entries found.` That's the whole idea.

When you're done, close the terminal (or run `unset PROMPT_GUARD_WATCHLIST`) so the practice list isn't used again.

<details>
<summary>On Windows (PowerShell)?</summary>

```powershell
git clone https://github.com/jameshub97/prompt-guard.git
cd prompt-guard
npm test
"Acme Freight" | Out-File -Encoding utf8 "$env:TEMP\demo-watchlist.txt"
$env:PROMPT_GUARD_WATCHLIST = "$env:TEMP\demo-watchlist.txt"
node bin/prompt-guard.js "Draft an update for Acme Freight"
```

</details>

## Set it up for real

About five minutes. Two commands do most of it.

| If you use... | You get |
|---|---|
| Claude Code | Every prompt is checked automatically, and AI can't open your client folders |
| ChatGPT, Copilot or any other AI chat | A one-word check (`pg`) before you paste |
| git | Client names can't end up in your code or commit messages |

### 1. Run setup

From the prompt-guard folder:

```bash
node bin/setup.js
```

It asks before changing anything, then:

- **creates your watchlist** at `~/.prompt-guard/watchlist.txt`, readable only by you (if you don't have one yet);
- **connects Claude Code:** it backs up `~/.claude/settings.json`, keeps everything already in it, and adds the two prompt-guard hooks;
- **prints the `pg` line** for your system and the git command (steps 4 and 5 below).

It's safe to run again: it only adds what's missing. Don't use Claude Code? Answer `n` to that step.

### 2. Fill in your watchlist

Open `~/.prompt-guard/watchlist.txt` in any text editor and add your clients, one name per line. Type it yourself: don't ask an AI tool to help write it.

```text
# Lines starting with # are notes. A [heading] says which client the lines below belong to.

[Acme Freight]
Acme Freight
Jo Bloggs
Project Kestrel
acme-freight.co.uk
```

**Tips:**

- **Add the short forms you actually type.** It matches whole names, so if you ever write "Jo", "AF" or just "Kestrel", give each its own line.
- **You don't need spelling variants.** From the one line "Acme Freight", it also catches "AcmeFreight", "acmefreight", "acme_freight", "ACME-FREIGHT", "Acme%20Freight" and "Acme Freights".
- **Avoid everyday words.** A client called "Bramble" would also block "bramble jam". Use the fuller name ("Bramble Health") unless the short one is what slips out.
- **Treat this file as client data.** Back it up, and never put it in a git repository.

An empty watchlist is fine: everything goes through until you add names.

### 3. Check it's all switched on

```bash
node bin/doctor.js
```

```text
prompt-guard doctor

  ✓ Node 22.12.0

Watchlist
  ✓ /Users/you/.prompt-guard/watchlist.txt has 12 entries
  ✓ Readable only by you

Claude Code
  ✓ Prompts are checked before they are sent
  ✓ Client folders are off-limits to Claude Code

Git (this folder)
  ! Commits here aren't checked (missing: pre-commit, commit-msg)
      → node "/Users/you/prompt-guard/bin/install-git-hooks.js"

Self-test
  ✓ Matching works (an invented name was caught, ordinary text passed)

All set.
```

`✓` working, `!` worth a look, `✗` not protecting you yet. Every problem comes with the fix. It never prints the names in your watchlist. Run it any time something seems off, for example after moving the prompt-guard folder.

**Test Claude Code:** restart it, add `Test Client` to your watchlist, then ask *"Write a note for Test Client"*. It should be blocked before anything is sent. Remove `Test Client` afterwards.

Client folders: by default, Claude Code is stopped from opening anything in `~/Clients`. Keep client files there, or choose other folders (see **Settings**).

<details>
<summary>Prefer to edit Claude Code's settings yourself?</summary>

Add this to `~/.claude/settings.json`, replacing `/path/to/prompt-guard` (twice) with the folder's real path (run `pwd` in it). If the file already has settings, keep them and merge these two entries into your existing `hooks`.

```json
{
  "hooks": {
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "node /path/to/prompt-guard/bin/claude-prompt-hook.js" }] }
    ],
    "PreToolUse": [
      {
        "matcher": "Read|Edit|Write|MultiEdit|Grep|Glob|Bash|NotebookEdit",
        "hooks": [{ "type": "command", "command": "node /path/to/prompt-guard/bin/claude-folder-hook.js" }]
      }
    ]
  }
}
```

Start Claude Code and type `/hooks`: you should see **UserPromptSubmit** and **PreToolUse** listed.

</details>

### 4. Other AI tools: a quick check before pasting (optional)

Other tools can't be stopped automatically, so make checking a habit: copy your text, type `pg`, and only paste if it says **Clear**.

Set up the `pg` shortcut once. Setup printed the exact line for your system; add it to your shell's settings file. Or use the line below, with the prompt-guard folder's real path:

| System | Add this line to | Line |
|---|---|---|
| macOS | `~/.zshrc` | `alias pg='pbpaste \| node /path/to/prompt-guard/bin/prompt-guard.js --warn'` |
| Linux | `~/.bashrc` | `alias pg='xclip -o -selection clipboard \| node /path/to/prompt-guard/bin/prompt-guard.js --warn'` |
| Windows | your PowerShell profile (`notepad $PROFILE`) | `function pg { Get-Clipboard \| node C:/path/to/prompt-guard/bin/prompt-guard.js --warn }` |

Open a new terminal, copy some text, and type `pg`.

### 5. Git commits (optional)

In each repository you want protected:

```bash
cd your-repo
node /path/to/prompt-guard/bin/install-git-hooks.js
```

It should say `pre-commit: installed.` and `commit-msg: installed.` From then on, a commit that adds a watchlist name, in a file, a file name or the commit message, is stopped:

```text
prompt-guard
Blocked: these staged changes contain client details from your watchlist:
  - notes.md:2: "Jo Bloggs" (Acme Freight)
Remove or generalise them, stage again, then commit.
```

If the repository already has git hooks (from husky, lefthook or your own scripts), the installer leaves them alone and tells you the one line to add.

## When it blocks something

Nothing is sent. You see what matched, never your whole message:

```text
prompt-guard
Blocked: this contains client details from your watchlist:
  - "Acme Freight" (Acme Freight)
  - "Jo Bloggs" (Acme Freight)
Remove or generalise them, then try again.
```

Rewrite it in general terms ("a logistics client's release process") and send it again. A watchlist match can't be skipped: that's the point.

**Optional warnings.** Switch them on (see **Settings**) and it also flags things that often mean real data, even when no watchlist name is present:

```text
Check: this may contain real data:
  - percentage: "40%"
  - date: "12 March"
  - count of people: "35 engineers"
  - name-like word: "Priya"
```

If it's fine to send, start your message with `#ok ` to skip warnings. Start with warnings off, and turn them on once you know how noisy they are for the way you write.

## Settings

Set these as environment variables if you want something other than the defaults.

| Setting | Default | What it does |
|---|---|---|
| `PROMPT_GUARD_WATCHLIST` | `~/.prompt-guard/watchlist.txt` | Where your watchlist is |
| `PROMPT_GUARD_WARN` | off | Set to `1` to switch warnings on |
| `PROMPT_GUARD_ALLOWLIST` | `~/.prompt-guard/allowlist.txt` | Words that are fine to send and shouldn't trigger warnings, such as your own name and product names |
| `PROMPT_GUARD_FOLDERS` | `~/Clients` | Folders Claude Code can't open, separated by `:` (`;` on Windows) |
| `PROMPT_GUARD_CLAUDE_SETTINGS` | `~/.claude/settings.json` | The Claude Code settings file that setup and doctor use |

## Turn it off or remove it

- **Claude Code:** delete the two prompt-guard entries from the `hooks` section of `~/.claude/settings.json`, then restart Claude Code. (Setup saved a backup of the file as it was before, named `settings.json.backup-` and the date.)
- **The `pg` shortcut:** delete its line from your shell's settings file.
- **git:** in that repository, delete `.git/hooks/pre-commit` and `.git/hooks/commit-msg` (if they say `# prompt-guard` inside). For a single commit, `git commit --no-verify` skips all git hooks: use it knowingly, not by habit.
- **Your watchlist** stays in `~/.prompt-guard` until you delete it.

## What it won't do

Be clear about these before you rely on it:

- **It catches slips, not deliberate disguise.** Typos ("Acme Frieght") and look-alike letters from other alphabets get through. Fuzzy matching would block too much ordinary text.
- **It only knows your list.** A detail you haven't listed, or the same thing described in other words, gets through. It's a second pair of eyes, not a replacement for your judgement.
- **Swapping names doesn't make notes safe.** Notes with the names changed are still a client's notes.
- **Only Claude Code is protected automatically.** Everything else relies on the `pg` habit.
- **The folder guard sees paths and commands,** not everything. A script that reaches a client folder indirectly may not be caught.
- **Check each client's contract.** Some forbid even anonymised descriptions of their work.

## Good to know

- **It fails closed.** If your watchlist file is missing, Claude Code prompts and git commits are stopped with a message saying how to fix it, so the safety net is never silently off.
- **Its messages are for you only.** In Claude Code they're shown to you, not sent to the AI.
- **Something not working?** Run `node bin/doctor.js` first.
- **Exit codes** for scripts: `0` clear, `1` warnings only, `2` blocked, `3` no watchlist.

## Make it your own

| To change... | Edit | Notes |
|---|---|---|
| What gets blocked | `~/.prompt-guard/watchlist.txt` | One name per line, `[Client]` headings |
| Words that shouldn't trigger warnings | `~/.prompt-guard/allowlist.txt` | Your name, product names, tools you mention often |
| Which folders are off limits | `PROMPT_GUARD_FOLDERS` | Separate several with `:` (`;` on Windows) |
| The warning patterns | `src/guard.js`, `WARN_PATTERNS` | Each is a name and a regular expression, for example invoice or ticket numbers in your field |
| Built-in safe words | `src/guard.js`, `BASE_ALLOW` | Common capitalised words that are never warned about |
| Support for another AI tool | `bin/prompt-guard.js` | The exit codes make it easy to call from another tool's hook or a script |

Adding a warning pattern? Add a test showing what it catches **and** one showing ordinary text it leaves alone, so it doesn't get noisy. Then run `npm test`.

## Why it works this way

- **No AI deciding what's sensitive,** because that means sending the text to an AI first, the very thing this prevents. Simple rules are predictable, and you can read every one.
- **It blocks rather than hiding names,** because notes with the names swapped are still client notes. Stopping makes you rewrite in general terms.
- **It fails closed,** because a safety net that quietly switches off is worse than none: you'd trust it anyway.
- **No dependencies,** because everything you install is code you're trusting with your prompts.

## Tests

```bash
npm test
```

45 tests, using made-up clients and people only. The git tests use real temporary repositories. Never put real client data in tests.

## Contributing, security and licence

- Ideas and fixes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). The rules are short: no dependencies, no network calls, no AI judging text, made-up data only.
- Found a way to get a name past it? Please report it privately: see [SECURITY.md](SECURITY.md).
- Maintained in spare time, with no guaranteed support. Changes are listed in [CHANGELOG.md](CHANGELOG.md).
- MIT licence. Made by [TFM Labs](https://frixe.io) (Tech Friction Methods Ltd).
