# prompt-guard

**Stops you accidentally sending a client's name or details to an AI tool.**

You write a list of names that must never leave your machine: clients, people, project codenames, email domains. prompt-guard checks what you're about to send to an AI tool, or commit to git, and stops it if any of those names are in it. It tells you what it found, so you can rewrite it in general terms and carry on.

It's for anyone who uses AI tools alongside client work: freelancers, consultants, agencies and engineering teams.

- **It stays on your computer.** Nothing is sent anywhere. No account, no server.
- **It doesn't use AI to decide.** Asking an AI whether text is sensitive would mean sending it to AI first. prompt-guard uses simple rules you can read.
- **Nothing else to install.** It needs only Node.js.

## Try it in two minutes

You'll need [Node.js](https://nodejs.org) version 20 or later, and git. To check, run `node --version` in a terminal.

**1. Download it and run its tests.**

```bash
git clone https://github.com/jameshub97/prompt-guard.git
cd prompt-guard
npm test
```

You should see a line saying `pass 36` and another saying `fail 0`.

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

About ten minutes. Start with your watchlist, then pick the parts you need:

| If you use... | Set up | What you get |
|---|---|---|
| Claude Code | Part A | Every prompt is checked automatically, and AI can't open your client folders |
| ChatGPT, Copilot or any other AI chat | Part B | A one-word check before you paste |
| git | Part C | Client names can't end up in your code or commit messages |

### First: your watchlist

Create the file:

```bash
mkdir -p ~/.prompt-guard
touch ~/.prompt-guard/watchlist.txt
```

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

### Part A: Claude Code (automatic)

1. In the prompt-guard folder, run `pwd` and copy the folder path it prints. You'll use it in step 3.
2. Open Claude Code's settings file, `~/.claude/settings.json`. If it doesn't exist yet, create it.
3. Paste this in, replacing `/path/to/prompt-guard` (twice) with the path from step 1:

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

   If the file already had settings in it, keep them: add the `hooks` section alongside them, or merge these two entries into your existing `hooks`.

4. Start Claude Code and type `/hooks`. You should see **UserPromptSubmit** and **PreToolUse** listed.
5. **Test it:** add `Test Client` to your watchlist, then ask Claude Code *"Write a note for Test Client"*. It should be blocked before anything is sent. Remove `Test Client` afterwards.

Client folders: by default, Claude Code is stopped from opening anything in `~/Clients`. Keep client files there, or choose other folders (see **Settings**).

### Part B: any other AI tool (a quick check before pasting)

Other tools can't be stopped automatically, so make checking a habit: copy your text, type `pg`, and only paste if it says **Clear**.

Set up the `pg` shortcut once. Use the path from Part A, step 1, and add the line for your system to your shell's settings file:

| System | Add this line to | Line |
|---|---|---|
| macOS | `~/.zshrc` | `alias pg='pbpaste \| node /path/to/prompt-guard/bin/prompt-guard.js --warn'` |
| Linux | `~/.bashrc` | `alias pg='xclip -o -selection clipboard \| node /path/to/prompt-guard/bin/prompt-guard.js --warn'` |
| Windows | your PowerShell profile (`notepad $PROFILE`) | `function pg { Get-Clipboard \| node C:/path/to/prompt-guard/bin/prompt-guard.js --warn }` |

Open a new terminal, copy some text, and type `pg`.

### Part C: git commits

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

## Turn it off or remove it

- **Claude Code:** delete the two prompt-guard entries from the `hooks` section of `~/.claude/settings.json`, then restart Claude Code.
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

36 tests, using made-up clients and people only. The git tests use real temporary repositories. Never put real client data in tests.

## Contributing, security and licence

- Ideas and fixes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). The rules are short: no dependencies, no network calls, no AI judging text, made-up data only.
- Found a way to get a name past it? Please report it privately: see [SECURITY.md](SECURITY.md).
- Maintained in spare time, with no guaranteed support. Changes are listed in [CHANGELOG.md](CHANGELOG.md).
- MIT licence. Made by [TFM Labs](https://frixe.io) (Tech Friction Methods Ltd).
