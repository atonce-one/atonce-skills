#!/usr/bin/env node
// Downloads a design system from Atonce into _reference/<name>/, to read as a worked example.
// Sources only: assets (icons, images) live in the Asset Manager and are not in the archive.
//
//   node scripts/atonce-download.mjs <name or link>   download it (replaces an earlier copy)
//   node scripts/atonce-download.mjs                  download ATONCE_REFERENCE_DS from .env
//   node scripts/atonce-download.mjs --self-test      run the zip reader assertions

import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { zipOf } from './atonce-upload.mjs';
import { atonceUrl, explain, isMain, loadEnv } from './project.mjs';

const REFERENCE_DIR = '_reference';
const HINTS = {
  401: 'The key in ATONCE_API_TOKEN is wrong, revoked or expired.',
  403: 'The key lacks the ds:read scope. An organization admin can create a key with ds:read at <ATONCE_URL>/profile/organization.',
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
  const name = /^https?:\/\//i.test(text) ? nameInLink(new URL(text)) : text;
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
    return { path, data };
  });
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

const download = async (root, input) => {
  const name = nameFrom(input);
  const response = await fetch(`${atonceUrl()}/api/v1/design-systems/${encodeURIComponent(name)}/download`, {
    headers: { Authorization: `Bearer ${process.env.ATONCE_API_TOKEN}` },
  });
  if (!response.ok) await fail(response, name);
  const target = resolve(root, REFERENCE_DIR, name);
  const files = safeEntries(unzip(Buffer.from(await response.arrayBuffer())), target);
  rmSync(target, { recursive: true, force: true });
  for (const { path, data } of files) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  }
  console.log(`downloaded ${name}: ${files.length} files in ${join(REFERENCE_DIR, name)}/ (assets are not included)`);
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
  console.log('self-test passed');
};

const main = async () => {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) return selfTest();
  const root = process.cwd();
  loadEnv(root, ['ATONCE_URL', 'ATONCE_API_TOKEN']);
  const input = args.find((arg) => !arg.startsWith('--')) || process.env.ATONCE_REFERENCE_DS;
  if (!input) throw new Error('Give a design system name or link, or set ATONCE_REFERENCE_DS in .env.');
  await download(root, input);
};

if (isMain(import.meta.url)) {
  main().catch((error) => {
    console.error(explain(error));
    process.exit(1);
  });
}
