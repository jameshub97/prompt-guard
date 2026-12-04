# Contributing

Thanks for helping. A few rules keep prompt-guard trustworthy:

1. **No dependencies.** Plain Node.js only. Every dependency is code people have to trust with their prompts.
2. **No network calls and no telemetry.** Ever.
3. **No AI judging text.** The point is that text is checked before it goes anywhere.
4. **Invented data only** in tests, examples, issues and pull requests. Never real client names, people or details.
5. **Keep failing closed.** When in doubt, block and explain.
6. **Tests for every change.** Run `npm test` before opening a pull request. A new pattern needs a test showing what it catches and a test showing what it leaves alone.

Good first contributions: new warning patterns (with tests for false positives), hooks for other AI tools that support them, and clearer messages.

Found a way to slip a watchlist term past the check? Please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
