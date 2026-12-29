#!/usr/bin/env node
/**
 * Prepare a release: everything that carries the version number, in one go.
 *
 *   npm run release:version -- 1.1.0
 *   npm run release:version -- 1.1.0 --dry-run    (shows what would change)
 *   npm run release:version -- 1.1.0 --no-build   (skips the build and copies)
 *
 * It does, in order:
 *   1. package.json and package-lock.json  ("version")
 *   2. version references in the docs site, READMEs, examples and src/
 *      (CDN links, "v1.0.6" labels, @version)
 *   3. CHANGELOG.md: [Unreleased] becomes the new version, with today's date
 *   4. npm run build, then copies the minified JS and CSS to docs/
 *
 * It does not commit, tag, push or publish. See the steps printed at the end.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isValidVersion,
  releaseChangelog,
  replaceVersionReferences
} from './lib/version-refs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Files whose mentions of a version are history or generated, not references. */
const SKIP = [
  /^CHANGELOG\.md$/,
  /^REVIEW\.md$/,
  /^package(-lock)?\.json$/,
  /^dist\//,
  /^docs\/(js|css)\/vanilla-smart-select\./,
  /^__tests__\//,
  /^e2e\//,
  /^scripts\//
];

/** Built files the docs site serves from its own folder. */
const DOCS_COPIES = [
  ['dist/vanilla-smart-select.min.js', 'docs/js/vanilla-smart-select.min.js'],
  ['dist/vanilla-smart-select.min.css', 'docs/css/vanilla-smart-select.min.css']
];

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const write = (file, text) => fs.writeFileSync(path.join(ROOT, file), text);
const run = (command) => execSync(command, { cwd: ROOT, stdio: 'inherit' });

function fail(message) {
  console.error(`\nrelease:version: ${message}`);
  process.exit(1);
}

function trackedTextFiles() {
  return execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((file) => /\.(html|md|js|css)$/.test(file))
    .filter((file) => !SKIP.some((pattern) => pattern.test(file)));
}

function today() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const args = process.argv.slice(2);
const newVersion = args.find((arg) => !arg.startsWith('--'));
const dryRun = args.includes('--dry-run');
const noBuild = args.includes('--no-build');

if (!isValidVersion(newVersion)) {
  fail('give the new version, e.g. "npm run release:version -- 1.1.0"');
}

const oldVersion = JSON.parse(read('package.json')).version;
if (oldVersion === newVersion) {
  fail(`package.json is already at ${newVersion}`);
}

console.log(`${oldVersion} -> ${newVersion}${dryRun ? '  (dry run)' : ''}\n`);

// Fail before touching anything if the changelog cannot be released
let changelog;
try {
  changelog = releaseChangelog(
    read('CHANGELOG.md'),
    oldVersion,
    newVersion,
    today()
  );
} catch (error) {
  fail(error.message);
}

// 1. package.json and package-lock.json
if (!dryRun) {
  run(`npm version ${newVersion} --no-git-tag-version --allow-same-version`);
}
console.log('package.json, package-lock.json');

// 2. References
let total = 0;
const leftovers = [];
trackedTextFiles().forEach((file) => {
  const original = read(file);
  const { text, count } = replaceVersionReferences(
    original,
    oldVersion,
    newVersion
  );
  if (count > 0) {
    total += count;
    console.log(`${String(count).padStart(3)}  ${file}`);
    if (!dryRun) write(file, text);
  }
  if (text.includes(oldVersion)) {
    leftovers.push(file);
  }
});
console.log(`${total} references updated`);

// 3. Changelog
if (!dryRun) write('CHANGELOG.md', changelog);
console.log(`CHANGELOG.md: [Unreleased] -> [${newVersion}] - ${today()}`);

// 4. Build and copies for the docs site
if (noBuild) {
  console.log('build skipped (--no-build): dist/ and docs/ copies are stale');
} else if (!dryRun) {
  run('npm run build');
  DOCS_COPIES.forEach(([from, to]) => {
    fs.copyFileSync(path.join(ROOT, from), path.join(ROOT, to));
    console.log(`copied ${from} -> ${to}`);
  });
} else {
  console.log('would run the build and copy the minified files to docs/');
}

if (leftovers.length) {
  console.warn(
    `\nStill mention ${oldVersion} in a form this script does not rewrite ` +
      '(check them by hand):'
  );
  leftovers.forEach((file) => console.warn(`  ${file}`));
}

if (!dryRun) {
  console.log(`
Done. Nothing was committed. Next:
  1. Review:   git status && git diff --stat
  2. Check:    npm run lint && npm test && npm run test:types && npm run test:browser
  3. Commit:   git commit -am "chore: release ${newVersion}"
  4. Tag:      git tag v${newVersion}
  5. Publish:  npm whoami && npm publish
  6. Push:     git push && git push --tags
`);
}
