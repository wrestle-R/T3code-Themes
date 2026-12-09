import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { validateSubmission, reservedSlugs } from '../app/lib/theme-format.mjs';

const [base, head] = process.argv.slice(2);
if (![base, head].every(value => /^[a-f\d]{40}$/i.test(value || ''))) throw new Error('Pass the base and head commits.');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const fields = git('diff', '--name-status', '-z', '--no-renames', base + '...' + head).split('\0');
fields.pop();
const changes = [];
for (let i = 0; i < fields.length; i += 2) changes.push({ status: fields[i], file: fields[i + 1] });
const packages = changes.filter(({ status, file }) => ['A', 'M'].includes(status) &&
  /^next\/community\/([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/.test(file));
if (packages.length !== 1) throw new Error('Add or update exactly one next/community/<slug>.json file.');
const { status, file } = packages[0];
const slug = file.slice('next/community/'.length, -5);
const previewFile = 'next/public/previews/' + slug + '.webp';
if (changes.some(change => change.file !== file &&
    !(change.file === previewFile && ['A', 'M'].includes(change.status)))) {
  throw new Error('Only the theme package and its matching WebP preview may change.');
}
if (reservedSlugs.has(slug)) throw new Error('Choose a slug that is not already used.');
const entry = git('ls-tree', head, '--', file);
if (!entry.startsWith('100644 blob ')) throw new Error('Submit a regular JSON file.');
const size = Number(git('cat-file', '-s', head + ':' + file));
if (size > 250_000) throw new Error('Theme packages must fit within 250 KB.');
const contents = git('show', head + ':' + file);
validateSubmission(JSON.parse(contents), slug);
// Read and validate every contributed file before changing the base checkout.
const preview = changes.find(change => change.file === previewFile);
let image;
if (preview) {
  const entry = git('ls-tree', head, '--', previewFile);
  if (!entry.startsWith('100644 blob ')) throw new Error('Submit a regular WebP preview.');
  if (Number(git('cat-file', '-s', head + ':' + previewFile)) > 500_000) throw new Error('Keep previews under 500 KB.');
  image = execFileSync('git', ['show', head + ':' + previewFile]);
  if (image.toString('ascii', 0, 4) !== 'RIFF' || image.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('Submit a WebP preview image.');
  }
}
writeFileSync(file, contents, { flag: status === 'A' ? 'wx' : 'w' });
if (image) {
  mkdirSync(dirname(previewFile), { recursive: true });
  writeFileSync(previewFile, image, { flag: preview.status === 'A' ? 'wx' : 'w' });
}
process.stdout.write(slug + '\n');
