# prompt-guard

A local safety net that stops client names and details reaching AI tools.

It sits under a simple rule: **client data doesn't go into AI tools.** People make mistakes, especially when moving fast, so this checks every prompt before it leaves your machine and stops the ones that contain something from your watchlist.

- **Local only.** Nothing is sent anywhere. No account, no server.
- **No AI judging your text.** Asking an AI whether text is sensitive would mean sending it to AI first. This uses simple, predictable rules instead.
- **No dependencies.** Plain Node.js (20 or later).

## Quick start

```bash
git clone https://github.com/jameshub97/prompt-guard.git
cd prompt-guard
npm test
printf 'Acme Freight\n' > /tmp/demo-watchlist.txt
PROMPT_GUARD_WATCHLIST=/tmp/demo-watchlist.txt node bin/prompt-guard.js "Draft an update for Acme Freight"
```

The last command should be blocked. That demo uses a throwaway watchlist, so it won't touch a real one. Then create your own watchlist and connect it to Claude Code (see **Set up** below).

## What it looks like

When a prompt to Claude Code contains something on your watchlist, it never leaves your machine. You see:

```text
prompt-guard
Blocked: this contains client details from your watchlist:
  - "Acme Freight" (Acme Freight)
  - "Jo Bloggs" (Acme Freight)
Remove or generalise them, then try again.
```

Rewrite it in general terms ("a logistics client's release process") and send it again. With warnings switched on, likely real data is flagged too:

```text
Check: this may contain real data:
  - percentage: "40%"
  - date: "12 March"
  - count of people: "35 engineers"
  - name-like word: "Priya"
```

## What it does

| Layer | What it catches | Can you skip it? |
|---|---|---|
| **Block** | Anything on your watchlist: client and company names, people, codenames, email domains. Whole words, ignoring case, punctuation and accents ("ACME-freight", "Acme Freight," and "acme freight" all match). | No |
| **Warn** (off by default) | Things that often mean real data: percentages, dates, counts of people ("35 engineers"), email addresses, links, quoted speech, and capitalised name-like words that aren't on your allowlist. | Yes, start the message with `#ok ` |
| **Folder guard** | Stops Claude Code reading, editing, searching or running commands inside your client folders. | No |

## Set up

### 1. Create your watchlist (outside any code repo)

```bash
mkdir -p ~/.prompt-guard
touch ~/.prompt-guard/watchlist.txt
```

Fill it in yourself. Don't paste client details into an AI tool to help you write it.

```text
# One entry per line. Blank lines and lines starting with # are ignored.
# An optional [heading] says which client the entries below belong to.

[Acme Freight]
Acme Freight
Jo Bloggs
Project Kestrel
acme-freight.co.uk
```

**Tips for a good watchlist:**

- **List the forms you actually type.** prompt-guard matches whole names, so "Jo", "Mr Bloggs", "AF" or "Kestrel" on their own need their own lines if you use them.
- **You don't need to list spacing variants.** For multi-word names, "AcmeFreight", "acmefreight", "acme_freight", "Acme%20Freight" and "Acme Freights" are all caught from the one entry "Acme Freight".
- **Avoid common words.** A one-word entry like "Bramble" also blocks "bramble jam". Prefer the fuller name ("Bramble Health") unless the short form is what slips out.

Keep this file backed up, and never commit it anywhere. It is itself client data.

Optional: `~/.prompt-guard/allowlist.txt` lists capitalised words that are fine to send (tool names, your own product names), separated by spaces or new lines. It only affects warnings.

### 2. Connect it to Claude Code

Add this to `~/.claude/settings.json`, using the real path to this folder:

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

If you already have a `hooks` section, merge these entries into it. Then type `/hooks` in Claude Code to check they're registered.

### 3. Settings (environment variables)

| Variable | Default | What it does |
|---|---|---|
| `PROMPT_GUARD_WATCHLIST` | `~/.prompt-guard/watchlist.txt` | Where your watchlist is |
| `PROMPT_GUARD_ALLOWLIST` | `~/.prompt-guard/allowlist.txt` | Words that are fine for warnings |
| `PROMPT_GUARD_WARN` | off | Set to `1` to switch warnings on |
| `PROMPT_GUARD_FOLDERS` | `~/Clients` | Protected folders, separated by `:` (`;` on Windows) |

Start with blocks only. Turn warnings on once you've seen how noisy they are for the way you write.

## Other AI tools

Claude Code is the only tool here with a hook that can stop a prompt automatically. For anything else (a web chat, Copilot, another assistant), check text before you paste it:

Check what's on your clipboard (macOS):

```bash
pbpaste | node bin/prompt-guard.js --warn
```

Check some text directly:

```bash
node bin/prompt-guard.js --warn "some text"
```

To make the clipboard check a one-word habit, add an alias to `~/.zshrc` (use your real path), then type `pg` before you paste anything client-related:

```bash
alias pg='pbpaste | node /path/to/prompt-guard/bin/prompt-guard.js --warn'
```

Exit codes: `0` clear, `1` warnings only, `2` blocked, `3` no watchlist.

## Git hooks: keep client details out of commits

The same watchlist can stop client names ending up in code, comments, file names or commit messages. Secret scanners catch keys and passwords; they don't know your clients' names.

Install it in a repository:

```bash
cd your-repo
node /path/to/prompt-guard/bin/install-git-hooks.js
```

That adds two git hooks:

- **pre-commit** checks the lines you're adding and the names of new or renamed files. Lines you're only removing don't count, so old history you can't change won't block you.
- **commit-msg** checks your commit message.

A blocked commit looks like this:

```text
prompt-guard
Blocked: these staged changes contain client details from your watchlist:
  - notes.md:2: "Jo Bloggs" (Acme Freight)
Remove or generalise them, stage again, then commit.
```

Good to know:

- **It never overwrites an existing hook** (from husky, lefthook or your own scripts). It tells you the one line to add instead.
- **Blocks only, no warnings.** Code is full of numbers and dates, so warnings would be noise here.
- **It fails closed:** no watchlist file means no commit, with a message saying how to fix it.
- `git commit --no-verify` skips all git hooks. That's git's own escape hatch: use it knowingly, not by habit.
- It checks commits on your machine only. For a whole team, run the same check in CI too.

## Behaviour worth knowing

- **It fails closed.** If the watchlist file is missing or the prompt can't be read, Claude Code prompts are blocked with a message saying how to fix it. The safety net is never silently off. (An empty watchlist file is fine.)
- **Messages name what matched, not your whole prompt**, and they're shown to you, not sent to Claude.
- **`#ok ` skips warnings only.** A watchlist match can't be skipped: remove or generalise it.

## Limits (be honest about these)

- It's built to catch **slips, not deliberate disguise.** Typos ("Acme Frieght") and look-alike letters from other alphabets get through: fuzzy matching would block too much ordinary text.
- It only catches what's on your watchlist, plus the warning patterns. A detail you haven't listed, described in other words, will get through. It's a safety net under your own judgement, not a replacement for it.
- Pseudonymised notes are still client notes. Swapping names doesn't make engagement notes safe to send, and the guard won't know.
- The folder guard checks paths and commands it can see. A command that reaches a client folder indirectly (a script, a relative path after `cd`) may not be caught.
- Check each client's NDA: some forbid even anonymised descriptions of their work.
- Only Claude Code is protected automatically. Other tools need the manual check.

## Make it your own

| To change... | Edit | Notes |
|---|---|---|
| What gets blocked | `~/.prompt-guard/watchlist.txt` | One entry per line, `[Client]` headings. Never commit it. |
| Words that shouldn't trigger warnings | `~/.prompt-guard/allowlist.txt` | Your own name, product names, tools you mention often. |
| Which folders are off limits | `PROMPT_GUARD_FOLDERS` | Separate several with `:` (`;` on Windows). |
| The warning patterns | `src/guard.js`, `WARN_PATTERNS` | Each is a name and a regular expression. Add one for your field, e.g. invoice or ticket numbers. |
| Built-in safe words | `src/guard.js`, `BASE_ALLOW` | Common capitalised words that are never warned about. |
| Support for another AI tool | `bin/prompt-guard.js` | Exit codes (`0` clear, `1` warnings, `2` blocked, `3` no watchlist) make it easy to call from another tool's hook or a script. |

Adding a warning pattern? Add a test showing what it catches **and** one showing ordinary text it leaves alone, so it doesn't get noisy. Then:

```bash
npm test
```

## Design choices

- **Why not use AI to spot sensitive text?** Because that means sending the text to an AI first, which is the thing this exists to prevent. Simple local rules are predictable, and you can read every one of them.
- **Why block rather than redact?** Swapping names for placeholders feels safe, but pseudonymised notes are still client notes. Blocking makes you stop and rewrite in general terms.
- **Why fail closed?** A safety net that silently switches off when something goes wrong is worse than none, because you'd trust it anyway.
- **Why no dependencies?** Everything you install is code you're trusting with your prompts. Plain Node.js keeps that list to one.

## Tests

```bash
npm test
```

36 tests, using invented clients and people only (the git tests use real temporary repositories). Never put real client data in tests.

## Contributing, security and licence

- Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). The rules are short: no dependencies, no network calls, no AI judging text, invented data only.
- Found a way past the check? Please report it privately: see [SECURITY.md](SECURITY.md).
- Maintained in spare time, with no guaranteed support.
- MIT licence. Made by [TFM Labs](https://frixe.io) (Tech Friction Methods Ltd).
