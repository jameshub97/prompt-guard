#!/usr/bin/env node
// Install prompt-guard's git hooks in the current repository.
//
//   cd your-repo
//   node /path/to/prompt-guard/bin/install-git-hooks.js
//
// It never overwrites a hook that's already there (from husky, lefthook or
// your own scripts): it stops and tells you what to add instead.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let hooksDir;
try {
  hooksDir = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], { encoding: 'utf8' }).trim();
} catch {
  console.error('Not inside a git repository. cd into the repo first.');
  process.exit(1);
}
hooksDir = path.resolve(hooksDir);
fs.mkdirSync(hooksDir, { recursive: true });

// Forward slashes work for Node on every system and are safe inside sh quotes on Windows.
const guard = path.join(__dirname, 'git-guard.js').replace(/\\/g, '/');
const hooks = {
  'pre-commit': `#!/bin/sh\n# prompt-guard\nexec node "${guard}" pre-commit\n`,
  'commit-msg': `#!/bin/sh\n# prompt-guard\nexec node "${guard}" commit-msg "$1"\n`,
};

let problems = 0;
for (const [name, body] of Object.entries(hooks)) {
  const target = path.join(hooksDir, name);
  if (fs.existsSync(target)) {
    const current = fs.readFileSync(target, 'utf8');
    if (current.includes('# prompt-guard')) {
      console.log(`${name}: already installed.`);
      continue;
    }
    problems += 1;
    console.log(`${name}: a hook already exists at ${target}, so it was left alone.`);
    console.log(`  Add this line to it yourself: node "${guard}" ${name === 'commit-msg' ? 'commit-msg "$1"' : 'pre-commit'}`);
    continue;
  }
  fs.writeFileSync(target, body, { mode: 0o755 });
  console.log(`${name}: installed.`);
}
process.exit(problems ? 1 : 0);
