#!/usr/bin/env node
// Gets design system files from Atonce into the current folder, the project folder.
//
//   node atonce-download.mjs --start <link>   start the project: the starter template Atonce hands out
//                                             with its local storybook, which holds nothing of any
//                                             existing design system.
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
import { zipOf } from './atonce-upload.mjs';
import { ASSET_MANAGER_DIR, PROJECT_ENV, SHELL, atonceUrl, checkSameAtonce, explain, isLink, isMain, keepKey, loadEnv, sourceOf } from './project.mjs';

const REFERENCE_DIR = '_reference';
const DESIGN_SYSTEMS = '/api/v1/design-systems';
export const STARTER_TEMPLATE = 'templates/starter';
const WITH_STORYBOOK = '?storybook=true';
const IGNORE_FILE = '.atonceignore';
// What this skill keeps in the project folder and Atonce must never store.
const LOCAL_ONLY = ['/_reference/', '/_figma/', `/${ASSET_MANAGER_DIR}/`, '/docs/', '/memos/', '.env', '.env.*', '.git/', '.gitignore', '.DS_Store'];
const GITIGNORE = ['node_modules/', 'dist/', '.env', '.env.*', '_reference/', '_figma/', '.DS_Store'];
const STARTER_HINTS = {
  401: 'The key in ATONCE_API_TOKEN is wrong, revoked or expired.',
  403: 'The key lacks the ds:read scope. An organization admin can create a key with ds:read on the /profile/organization page of Atonce.',
  404: 'This Atonce does not hand out the starter template yet: its version is too old for this skill. Tell your Atonce contact.',
};
const HINTS = {
  ...STARTER_HINTS,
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

// The starter template as the project starts with it: its .atonceignore, which keeps the storybook out of
// an upload, also gets the paths this skill keeps local.
export const projectOf = (files) => {
  const ignoreText = files.find((file) => file.rel === IGNORE_FILE)?.data.toString('utf8');
  if (!ignoreText) throw new Error(`The starter template from Atonce has no ${IGNORE_FILE}, so its storybook would be uploaded with the design system. Tell your Atonce contact.`);
  const present = new Set(ignoreText.split('\n').map((line) => line.trim()));
  const ignore = [ignoreText.trimEnd(), ...LOCAL_ONLY.filter((rule) => !present.has(rule))].join('\n');
  return [...files.filter((file) => file.rel !== IGNORE_FILE), { rel: IGNORE_FILE, data: Buffer.from(`${ignore}\n`) }];
};

const fail = async (response, what, hints) => {
  const text = await response.text();
  let message = text.slice(0, 300);
  try {
    message = JSON.parse(text).error?.message ?? message;
  } catch {}
  const origin = [401, 403].includes(response.status) ? `The key is from ${sourceOf('ATONCE_API_TOKEN')}. ` : '';
  const hint = hints[response.status] ? `${hints[response.status]} ${origin}` : '';
  throw new Error(`Could not download ${what}: ${response.status}. ${hint}${message}`.trim());
};

// The zip Atonce answers `path` with, under /api/v1/design-systems/. `what` names it in a message.
const archive = async (path, what, hints = HINTS) => {
  const response = await fetch(`${atonceUrl()}${DESIGN_SYSTEMS}/${path}`, {
    headers: { Authorization: `Bearer ${process.env.ATONCE_API_TOKEN}` },
  });
  if (!response.ok) await fail(response, what, hints);
  if (response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`${atonceUrl()} answered with a web page, not with the archive of ${what}. Check that ATONCE_URL, which is from ${sourceOf('ATONCE_URL')}, is the address of Atonce.`);
  }
  return unzip(Buffer.from(await response.arrayBuffer()));
};

const write = (root, files) => {
  for (const { rel, data } of files) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), data);
  }
};

const download = async (root, input) => {
  const name = nameFrom(input);
  const files = safeEntries(await archive(`${encodeURIComponent(name)}/download`, `"${name}"`), resolve(root, REFERENCE_DIR, name));
  const target = join(root, REFERENCE_DIR, name);
  rmSync(target, { recursive: true, force: true });
  write(target, files);
  console.log(`downloaded ${name}: ${files.length} files in ${join(REFERENCE_DIR, name)}/ (assets are not included)`);
};

const start = async (root) => {
  const project = projectOf(safeEntries(await archive(`${STARTER_TEMPLATE}${WITH_STORYBOOK}`, 'the starter template', STARTER_HINTS), root));
  const taken = project.filter((file) => existsSync(join(root, file.rel))).map((file) => file.rel);
  if (taken.length) {
    throw new Error(`This folder already holds a project (${taken.slice(0, 5).join(', ')}${taken.length > 5 ? ', …' : ''}). Start in a folder without these files.`);
  }
  write(root, project);
  if (!existsSync(join(root, '.gitignore'))) writeFileSync(join(root, '.gitignore'), `${GITIGNORE.join('\n')}\n`);
  console.log(`started: ${project.length} files from Atonce, the starter template of a new design system and its local storybook.`);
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
  const envOf = (root) => readFileSync(join(root, '.env'), 'utf8').trim().split('\n').sort();
  for (const env of ['ATONCE_URL=\nATONCE_API_TOKEN=x\n', 'ATONCE_API_TOKEN=x\n']) {
    const root = mkdtempSync(join(tmpdir(), 'atonce-'));
    writeFileSync(join(root, '.env'), env);
    // A link given now beats an address exported in the shell.
    loadEnv(root, ['ATONCE_URL'], link, { shell: { ATONCE_URL: 'https://stale.example.com' } });
    assert.equal(atonceUrl(), 'https://atonce.example.com');
    assert.deepEqual(envOf(root), ['ATONCE_API_TOKEN=x', 'ATONCE_URL=https://atonce.example.com']);
    writeFileSync(join(root, '.env'), '');
    assert.throws(
      () => loadEnv(root, ['ATONCE_API_TOKEN'], link, { shell: {} }),
      /Missing: ATONCE_API_TOKEN\. Looked in: the project's \.env \(.*\), the shell environment\.[^]*--keys[^]*atonce\.example\.com\/profile\/organization[^]*ds:read, ds:create and assets:write[^]*"Team"/,
    );
    rmSync(root, { recursive: true });
  }

  // Each value comes from the first place that has one: the file the user named, the project's
  // .env, the shell. Node's loadEnvFile let the shell win, which hid a good key behind a stale one.
  const root = mkdtempSync(join(tmpdir(), 'atonce-'));
  const keysFile = join(root, 'keys.env');
  const shell = { FIGMA_ACCESS_TOKEN: 'shell-figma', ATONCE_API_TOKEN: 'shell-atonce', ATONCE_URL: 'https://shell.example.com' };
  const found = (options) => {
    loadEnv(root, [], undefined, options);
    return ['FIGMA_ACCESS_TOKEN', 'ATONCE_API_TOKEN', 'ATONCE_URL'].map((name) => [process.env[name], sourceOf(name)]);
  };
  writeFileSync(join(root, '.env'), 'FIGMA_ACCESS_TOKEN=env-figma\nATONCE_API_TOKEN=\n');
  assert.deepEqual(found({ shell }), [['env-figma', PROJECT_ENV], ['shell-atonce', SHELL], ['https://shell.example.com', SHELL]]);
  assert.deepEqual(found({ shell: {} }), [['env-figma', PROJECT_ENV], [undefined, undefined], [undefined, undefined]]);
  writeFileSync(keysFile, 'export FIGMA_ACCESS_TOKEN="file-figma"\nATONCE_URL=https://file.example.com\nOTHER=1\n');
  const inFile = `the file ${keysFile}`;
  assert.deepEqual(found({ keysFile, shell }), [['file-figma', inFile], ['shell-atonce', SHELL], ['https://file.example.com', inFile]]);
  assert.deepEqual(found({ keysFile: join(root, '.env'), shell: {} })[0], ['env-figma', PROJECT_ENV]);
  assert.throws(
    () => loadEnv(root, ['ATONCE_API_TOKEN'], undefined, { keysFile, shell: { ATONCE_URL: shell.ATONCE_URL } }),
    /Looked in: the file .*keys\.env, the project's \.env.*has these names: ATONCE_URL, FIGMA_ACCESS_TOKEN, OTHER\./,
  );
  assert.throws(() => loadEnv(root, [], undefined, { keysFile: join(root, 'none.env') }), /no readable file with the keys at .*none\.env \(ENOENT\)/);
  // Only an accepted key from the named file is copied, and only into the project's .env.
  found({ keysFile, shell });
  keepKey(root, 'FIGMA_ACCESS_TOKEN');
  assert.deepEqual(envOf(root), ['ATONCE_API_TOKEN=', 'FIGMA_ACCESS_TOKEN=file-figma']);
  rmSync(root, { recursive: true });
  process.env.ATONCE_URL = 'https://atonce.example.com';

  checkSameAtonce(link);
  checkSameAtonce('acme');
  assert.throws(() => checkSameAtonce('https://other.example.com/builder/acme'), /same Atonce/);

  const file = (rel, body = rel) => ({ rel, data: Buffer.from(body) });
  const project = projectOf([file('.atonceignore', '/dev/\n.env\n'), file('components/types.ts'), file('dev/app.tsx')]);
  assert.deepEqual(project.map((entry) => entry.rel), ['components/types.ts', 'dev/app.tsx', '.atonceignore']);
  assert.equal(project.at(-1).data.toString(), `/dev/\n.env\n${LOCAL_ONLY.filter((rule) => rule !== '.env').join('\n')}\n`);
  assert.throws(() => projectOf([file('ds.json')]), /has no \.atonceignore/);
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
