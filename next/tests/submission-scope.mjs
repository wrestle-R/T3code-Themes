import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const checker = resolve('scripts/check-submission.mjs');
const preview = readFileSync('public/previews/knights-vigil.webp');
const source = JSON.parse(readFileSync('community/knights-vigil.json', 'utf8'));
const root = mkdtempSync(join(tmpdir(), 'theme-submission-'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const commit = () => { git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'fixture'); return git('rev-parse', 'HEAD'); };
try {
  git('init', '-q');
  mkdirSync(join(root, 'next/community'), { recursive: true });
  mkdirSync(join(root, 'next/public/previews'), { recursive: true });
  writeFileSync(join(root, 'README.md'), 'fixture');
  const empty = commit();
  const file = join(root, 'next/community/knights-vigil.json');
  writeFileSync(file, JSON.stringify(source));
  const added = commit();
  const run = (base, head) => spawnSync(process.execPath, [checker, base, head], { cwd: root, encoding: 'utf8' });
  rmSync(file);
  assert.equal(run(empty, added).status, 0, 'a new theme is accepted');
  source.description = 'Updated knight and campfire scene.';
  writeFileSync(file, JSON.stringify(source));
  writeFileSync(join(root, 'next/public/previews/knights-vigil.webp'), preview);
  const updated = commit();
  writeFileSync(file, JSON.stringify({ ...source, description: 'Old description.' }));
  rmSync(join(root, 'next/public/previews/knights-vigil.webp'));
  const result = run(added, updated);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(readFileSync(file)).description, source.description, 'the updated package is materialized');
  assert.deepEqual(readFileSync(join(root, 'next/public/previews/knights-vigil.webp')), preview);
  writeFileSync(join(root, 'next/public/previews/knights-vigil.webp'), 'not a webp');
  const invalidPreview = commit();
  assert.notEqual(run(added, invalidPreview).status, 0, 'invalid preview images are rejected');
  writeFileSync(join(root, 'next/public/previews/knights-vigil.webp'), preview);
  writeFileSync(join(root, 'app.js'), 'untrusted code');
  const code = commit();
  assert.notEqual(run(added, code).status, 0, 'app changes are rejected');
  git('rm', 'app.js');
  writeFileSync(join(root, 'next/public/previews/other.webp'), preview);
  const mismatched = commit();
  assert.notEqual(run(added, mismatched).status, 0, 'unrelated previews are rejected');
  console.log('New themes, theme updates with previews, and unsafe contribution scopes checked.');
} finally {
  rmSync(root, { recursive: true, force: true });
}
