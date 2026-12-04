# prompt-guard

A local safety net that stops client names and details reaching AI tools.

It sits under a simple rule: **client data doesn't go into AI tools.** People make mistakes, especially when moving fast, so this checks every prompt before it leaves your machine and stops the ones that contain something from your watchlist.

- **Local only.** Nothing is sent anywhere. No account, no server.
- **No AI judging your text.** Asking an AI whether text is sensitive would mean sending it to AI first. This uses simple, predictable rules instead.
- **No dependencies.** Plain Node.js (20 or later).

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

```bash
pbpaste | node bin/prompt-guard.js          # check your clipboard (macOS)
node bin/prompt-guard.js --warn "some text" # check text, with warnings
```

Exit codes: `0` clear, `1` warnings only, `2` blocked, `3` no watchlist.

## Behaviour worth knowing

- **It fails closed.** If the watchlist file is missing or the prompt can't be read, Claude Code prompts are blocked with a message saying how to fix it. The safety net is never silently off. (An empty watchlist file is fine.)
- **Messages name what matched, not your whole prompt**, and they're shown to you, not sent to Claude.
- **`#ok ` skips warnings only.** A watchlist match can't be skipped: remove or generalise it.

## Limits (be honest about these)

- It only catches what's on your watchlist, plus the warning patterns. A detail you haven't listed, described in other words, will get through. It's a safety net under your own judgement, not a replacement for it.
- Pseudonymised notes are still client notes. Swapping names doesn't make engagement notes safe to send, and the guard won't know.
- The folder guard checks paths and commands it can see. A command that reaches a client folder indirectly (a script, a relative path after `cd`) may not be caught.
- Check each client's NDA: some forbid even anonymised descriptions of their work.
- Only Claude Code is protected automatically. Other tools need the manual check.

## Tests

```bash
npm test
```

21 tests, using invented clients and people only. Never put real client data in tests.

## Contributing, security and licence

- Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). The rules are short: no dependencies, no network calls, no AI judging text, invented data only.
- Found a way past the check? Please report it privately: see [SECURITY.md](SECURITY.md).
- Maintained in spare time, with no guaranteed support.
- MIT licence. Made by [TFM Labs](https://frixe.io) (Tech Friction Methods Ltd).
