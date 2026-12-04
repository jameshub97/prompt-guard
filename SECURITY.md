# Security

## What prompt-guard is, and isn't

prompt-guard is a safety net, not a guarantee. It catches the terms on your watchlist and, if you switch them on, a set of warning patterns. Anything you haven't listed, or that's described in other words, can still get through. Please read the "Limits" section of the README before relying on it.

## Reporting a problem

If you find a way for a watchlist term to get past the check (an encoding, a spelling trick, a hook input that skips it), please report it privately rather than in a public issue:

- Email: james@tfmlabs.co.uk, with "prompt-guard" in the subject.

Please include a minimal example using **invented** names only. Never send real client data, including in bug reports.

We'll acknowledge reports within a week and credit you in the fix if you'd like.

## Design commitments

- Runs locally. No network calls, no telemetry.
- No AI is used to judge text.
- No dependencies, so there's nothing in the supply chain to trust beyond Node.js itself.
- Fails closed: if the watchlist is missing or the input can't be read, Claude Code prompts are blocked.

These are checked by the test suite where they can be. If a change would break one of them, it won't be merged.
