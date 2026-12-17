#!/usr/bin/env node
// Gets design system files from Atonce into the current folder, the project folder.
//
//   node atonce-download.mjs --start <link>   start the project: Atonce's template with its local
//                                             storybook, and the whole template in _reference/base/.
//                                             The link, to any page of Atonce, gives its address; it
//                                             is saved in .env and not needed again
//   node atonce-download.mjs <name or link>   download a design system into _reference/<name>/ as a
//                                             worked example (replaces an earlier copy)
//   node atonce-download.mjs --self-test      run the assertions
//
// Sources only: assets (icons, images) live in the Asset Manager and are not in the archive.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { ignoreMatcher, zipOf } from './atonce-upload.mjs';
import { ASSET_MANAGER_DIR, atonceUrl, explain, isLink, isMain, loadEnv, originOf } from './project.mjs';

const REFERENCE_DIR = '_reference';
// The template every Atonce design system is created from. Its template.json lists, per preset,
// the files a new design system starts with.
const TEMPLATE = 'base';
const TEMPLATE_MANIFEST = 'template.json';
const STARTER_PRESET = 'minimal';
const IGNORE_FILE = '.atonceignore';
// What this skill keeps in the project folder and Atonce must never store.
const LOCAL_ONLY = ['/_reference/', `/${ASSET_MANAGER_DIR}/`, '/docs/', '/memos/', '.env', '.env.*', '.git/', '.gitignore', '.DS_Store'];
const GITIGNORE = ['node_modules/', 'dist/', '.env', '.env.*', '_reference/', '.DS_Store'];
const HINTS = {
  401: 'The key in ATONCE_API_TOKEN is wrong, revoked or expired.',
  403: 'The key lacks the ds:read scope. An organization admin can create a key with ds:read on the /profile/organization page of Atonce.',
  404: 'There is no design system with that name, or the key\'s organization may not read it.',
};

// Product links read /builder/<name>/..., so the name is the segment after "builder"; any other
// link gives its last segment.
const nameInLink = (url) => {
  const segments = url.pathname.split('/').filter(Boolean);
  const afterBuilder = segments.includes('builder') && segments[segments.indexOf('builder') + 1];
  return decodeURIComponent(afterBuilder || segments.at(-1) || '');
};

// A design system name, or a link to it in the product.
export const nameFrom = (input) => {
  const text = input.trim();
  const name = isLink(text) ? nameInLink(new URL(text)) : text;
  if (!name || name === '.' || name === '..' || /[\\/\0]/.test(name)) throw new Error(`Not a design system name: "${input}"`);
  return name;
};

// shortcut: no zip64, no encryption, only stored and deflate entries, whole archive in memory.
// Upgrade if Atonce ever sends archives over 4 GiB or 65,535 files.
export const unzip = (zip) => {
  const end = zip.lastIndexOf('PK\x05\x06', zip.length, 'latin1');
  if (end < 0) throw new Error('The download is not a zip archive.');
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error('Zip64 archives are not supported.');
  const entries = [];
  for (let index = 0; index < count; index += 1) {
    if (zip.toString('latin1', at, at + 4) !== 'PK\x01\x02') throw new Error('The zip archive is damaged.');
    const flags = zip.readUInt16LE(at + 8);
    const method = zip.readUInt16LE(at + 10);
    const crc = zip.readUInt32LE(at + 16);
    const packedSize = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const extraLength = zip.readUInt16LE(at + 30);
    const commentLength = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/')) continue;
    if (flags & 1) throw new Error(`${name}: encrypted entries are not supported.`);
    const dataAt = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const packed = zip.subarray(dataAt, dataAt + packedSize);
    if (method !== 0 && method !== 8) throw new Error(`${name}: unsupported compression method ${method}.`);
    const data = method === 0 ? packed : inflateRawSync(packed, { maxOutputLength: Math.max(size, 1) });
    if (data.length !== size || crc32(data) !== crc) throw new Error(`${name}: the entry is damaged.`);
    entries.push({ name, data });
  }
  return entries;
};

// Strips the single top-level folder, whatever it is called, and refuses any path that could
// leave the target folder. The archive comes from the network, so nothing in it is trusted.
export const safeEntries = (entries, target) => {
  const tops = new Set(entries.map((entry) => entry.name.split('/')[0]));
  if (tops.size !== 1 || entries.some((entry) => !entry.name.includes('/'))) {
    throw new Error('The archive must hold exactly one top-level folder.');
  }
  return entries.map(({ name, data }) => {
    const rel = name.split('/').slice(1).join('/');
    const parts = name.split('/');
    if (/^([A-Za-z]:|\/)/.test(name) || name.includes('\\') || name.includes('\0') || parts.some((part) => part === '..' || part === '')) {
      throw new Error(`Refusing unsafe path in the archive: ${name}`);
    }
    const path = resolve(target, rel);
    if (!path.startsWith(target + sep)) throw new Error(`Refusing unsafe path in the archive: ${name}`);
    return { rel, path, data };
  });
};

// Splits the template downloaded with its storybook into the files a new project starts with (the
// storybook and the template's starter preset) and the template itself, kept as a worked example.
export const starterOf = (files) => {
  const text = (rel) => files.find((file) => file.rel === rel)?.data.toString('utf8');
  const preset = JSON.parse(text(TEMPLATE_MANIFEST) ?? '{}').presets?.[STARTER_PRESET];
  if (!Array.isArray(preset)) throw new Error(`The Atonce template has no "${STARTER_PRESET}" preset in ${TEMPLATE_MANIFEST}.`);
  const ignoreText = text(IGNORE_FILE) ?? '';
  const storybook = ignoreMatcher(ignoreText);
  const inPreset = (rel) => preset.some((entry) => rel === entry || rel.startsWith(entry));
  const present = new Set(ignoreText.split('\n').map((line) => line.trim()));
  const ignore = [ignoreText.trimEnd(), ...LOCAL_ONLY.filter((rule) => !present.has(rule))].join('\n');
  return {
    project: [
      ...files.filter((file) => file.rel !== IGNORE_FILE && (storybook(file.rel) || inPreset(file.rel))),
      { rel: IGNORE_FILE, data: Buffer.from(`${ignore}\n`) },
    ],
    reference: files.filter((file) => file.rel !== IGNORE_FILE && !storybook(file.rel)),
  };
};

const fail = async (response, name) => {
  const text = await response.text();
  let message = text.slice(0, 300);
  try {
    message = JSON.parse(text).error?.message ?? message;
  } catch {}
  const hint = HINTS[response.status] ? `${HINTS[response.status]} ` : '';
  throw new Error(`Could not download "${name}": ${response.status}. ${hint}${message}`.trim());
};

const archive = async (name, query = '') => {
  const response = await fetch(`${atonceUrl()}/api/v1/design-systems/${encodeURIComponent(name)}/download${query}`, {
    headers: { Authorization: `Bearer ${process.env.ATONCE_API_TOKEN}` },
  });
  if (!response.ok) await fail(response, name);
  if (response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`${atonceUrl()} answered with a web page, not with the archive of "${name}". Check that ATONCE_URL in .env is the address of Atonce.`);
  }
  return unzip(Buffer.from(await response.arrayBuffer()));
};

const write = (root, files) => {
  for (const { rel, data } of files) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), data);
  }
};

const replaceReference = (root, name, files) => {
  const target = join(root, REFERENCE_DIR, name);
  rmSync(target, { recursive: true, force: true });
  write(target, files);
};

const download = async (root, input) => {
  const name = nameFrom(input);
  const files = safeEntries(await archive(name), resolve(root, REFERENCE_DIR, name));
  replaceReference(root, name, files);
  console.log(`downloaded ${name}: ${files.length} files in ${join(REFERENCE_DIR, name)}/ (assets are not included)`);
};

// A key works on one Atonce only, so a link to another one cannot work, and the key must not go there.
const checkSameAtonce = (input) => {
  if (!isLink(input) || originOf(input) === atonceUrl()) return;
  throw new Error(`The link is to ${originOf(input)}, but ATONCE_URL in .env is ${atonceUrl()}. Use a link and a key from the same Atonce.`);
};

const start = async (root) => {
  const entries = await archive(TEMPLATE, '?storybook=true').catch((error) => {
    if (!error.message.includes(': 404.')) throw error;
    throw new Error(`${atonceUrl()} does not give its template to API keys yet. Its version is too old, or its template is empty: tell your Atonce contact.`);
  });
  const { project, reference } = starterOf(safeEntries(entries, root));
  const taken = project.filter((file) => existsSync(join(root, file.rel))).map((file) => file.rel);
  if (taken.length) {
    throw new Error(`This folder already holds a project (${taken.slice(0, 5).join(', ')}${taken.length > 5 ? ', …' : ''}). Start in a folder without these files.`);
  }
  write(root, project);
  replaceReference(root, TEMPLATE, reference);
  if (!existsSync(join(root, '.gitignore'))) writeFileSync(join(root, '.gitignore'), `${GITIGNORE.join('\n')}\n`);
  console.log(`started: ${project.length} files from the Atonce template and its storybook. The whole template is in ${join(REFERENCE_DIR, TEMPLATE)}/ to read as a worked example.`);
  console.log('next: npm install, then npm run dev');
};

const selfTest = () => {
  const text = Buffer.from('export const Card = () => null;\n'.repeat(20));
  const zip = zipOf([
    { name: 'Other Name/', data: Buffer.alloc(0) },
    { name: 'Other Name/components/Card.tsx', data: text },
    { name: 'Other Name/ünï.txt', data: Buffer.alloc(0) },
  ]);
  const target = resolve('/tmp/x/_reference/ds');
  const files = safeEntries(unzip(zip), target);
  assert.deepEqual(files.map((file) => file.path), [`${target}/components/Card.tsx`, `${target}/ünï.txt`]);
  assert.deepEqual(files[0].data, text);

  assert.throws(() => unzip(Buffer.from('not a zip')), /not a zip/);
  for (const bad of ['../evil', 'top/../../evil', 'top//b', '/abs/x', 'top/a\\b', 'C:/x/y']) {
    assert.throws(() => safeEntries(unzip(zipOf([{ name: bad, data: text }])), target), /unsafe|top-level/, bad);
  }
  assert.throws(() => safeEntries(unzip(zipOf([{ name: 'one/a', data: text }, { name: 'two/b', data: text }])), target), /top-level/);
  assert.throws(() => safeEntries(unzip(zipOf([{ name: 'a', data: text }])), target), /top-level/);
  assert.equal(nameFrom('https://atonce.example.com/design-systems/Acme%20Mobile/?tab=1'), 'Acme Mobile');
  assert.equal(nameFrom(' acme-mobile '), 'acme-mobile');
  assert.equal(nameFrom('https://atonce.example.com/builder/team-1a2b-acme/components/Card?x=1'), 'team-1a2b-acme');
  assert.throws(() => nameFrom('https://x.test/..'), /Not a design system/);

  for (const pasted of ['https://atonce.example.com', 'https://atonce.example.com/', ' https://atonce.example.com/builder/acme?tab=1 ', 'atonce.example.com/builder']) {
    process.env.ATONCE_URL = pasted;
    assert.equal(atonceUrl(), 'https://atonce.example.com', pasted);
  }
  process.env.ATONCE_URL = 'http://localhost:8080/builder';
  assert.equal(atonceUrl(), 'http://localhost:8080');
  process.env.ATONCE_URL = 'https://';
  assert.throws(() => atonceUrl(), /Not an address/);
  process.env.ATONCE_URL = 'ttps://atonce.example.com';
  assert.throws(() => atonceUrl(), /Not an address/);

  const link = 'https://atonce.example.com/builder/acme';
  for (const env of ['ATONCE_URL=\nATONCE_API_TOKEN=x\n', 'ATONCE_API_TOKEN=x\n']) {
    const root = mkdtempSync(join(tmpdir(), 'atonce-'));
    writeFileSync(join(root, '.env'), env);
    delete process.env.ATONCE_URL;
    loadEnv(root, ['ATONCE_URL'], link);
    assert.equal(atonceUrl(), 'https://atonce.example.com');
    assert.deepEqual(readFileSync(join(root, '.env'), 'utf8').trim().split('\n').sort(), ['ATONCE_API_TOKEN=x', 'ATONCE_URL=https://atonce.example.com']);
    delete process.env.ATONCE_API_TOKEN;
    writeFileSync(join(root, '.env'), '');
    assert.throws(() => loadEnv(root, ['ATONCE_API_TOKEN'], link), /atonce\.example\.com\/profile\/organization[^]*ds:read, ds:create and assets:write[^]*"Team"/);
    rmSync(root, { recursive: true });
  }
  checkSameAtonce(link);
  checkSameAtonce('acme');
  assert.throws(() => checkSameAtonce('https://other.example.com/builder/acme'), /same Atonce/);

  const file = (rel, body = rel) => ({ rel, data: Buffer.from(body) });
  const template = [
    file('template.json', JSON.stringify({ presets: { minimal: ['AGENTS.md', 'rules/', 'components/types.ts'] } })),
    file('.atonceignore', '/dev/\n/package.json\n'),
    ...['AGENTS.md', 'rules/palette.md', 'components/types.ts', 'components/Button.tsx', 'Login.tsx', 'dev/app.tsx', 'package.json'].map((rel) => file(rel)),
  ];
  const { project, reference } = starterOf(template);
  assert.deepEqual(project.map((entry) => entry.rel), ['AGENTS.md', 'rules/palette.md', 'components/types.ts', 'dev/app.tsx', 'package.json', '.atonceignore']);
  assert.equal(project.at(-1).data.toString(), `/dev/\n/package.json\n${LOCAL_ONLY.join('\n')}\n`);
  assert.deepEqual(reference.map((entry) => entry.rel), ['template.json', 'AGENTS.md', 'rules/palette.md', 'components/types.ts', 'components/Button.tsx', 'Login.tsx']);
  assert.throws(() => starterOf([file('.atonceignore', '')]), /no "minimal" preset/);
  console.log('self-test passed');
};

const main = async () => {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) return selfTest();
  const root = process.cwd();
  const input = args.find((arg) => !arg.startsWith('--'));
  loadEnv(root, ['ATONCE_URL', 'ATONCE_API_TOKEN'], input);
  checkSameAtonce(input);
  if (args.includes('--start')) return start(root);
  if (!input) throw new Error('Give a link to a design system, or its name.');
  await download(root, input);
};

if (isMain(import.meta.url)) {
  main().catch((error) => {
    console.error(explain(error));
    process.exit(1);
  });
}
