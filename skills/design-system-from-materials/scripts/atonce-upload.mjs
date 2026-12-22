#!/usr/bin/env node
// Uploads the design system in the current folder to Atonce: sources to the builder as one zip
// sent straight to storage, asset-manager/<design system name>/ to the Asset Manager. Paths in
// .atonceignore stay local.
//
//   node atonce-upload.mjs --check      verify .env and print what would be sent
//   node atonce-upload.mjs --assets     upload the sources and the assets
//   node atonce-upload.mjs --no-assets  upload the sources only; the assets stay on this computer
//   node atonce-upload.mjs --self-test  run the assertions
//
// Add --replace to replace a design system that exists; without it such an upload fails. When the
// project has assets, one of --assets and --no-assets is required: the user decides, not the script.

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { ASSET_MANAGER_DIR, atonceUrl, explain, isMain, kebabCase, loadEnv, namespaceOf, sourceOf } from './project.mjs';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const ASSET_BATCH_FILES = 32;
const ASSET_BATCH_BYTES = 8 * 1024 * 1024;
const REQUIRED_ENV = ['ATONCE_URL', 'ATONCE_API_TOKEN'];
// Never sent, whatever .atonceignore says.
const ALWAYS_IGNORED = ['.git/', 'node_modules/', '.env', '.env.*', '.DS_Store'];
// Never sent as sources: asset-manager/ goes to the Asset Manager, _reference/ is someone else's work.
const NEVER_SOURCES = [`/${ASSET_MANAGER_DIR}/`, '/_reference/'];
const MIME_TYPES = {
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.json': 'application/json', '.lottie': 'application/zip',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
};

const globToRegExp = (glob) =>
  glob.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*');

// shortcut: gitignore subset (name, name/, *.ext, /rooted, a/b); no "!" negation or "**".
// Upgrade to the `ignore` package if a design system ever needs those.
export const ignoreMatcher = (text) => {
  const rules = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const dirOnly = line.endsWith('/');
      const body = line.replace(/^\/|\/$/g, '');
      const rooted = line.startsWith('/') || body.includes('/');
      const prefix = rooted ? '^' : '(^|/)';
      return new RegExp(`${prefix}${globToRegExp(body)}${dirOnly ? '/' : '(/|$)'}`);
    });
  return (relPath) => rules.some((rule) => rule.test(relPath));
};

const ZIP_UTF8_NAMES = 0x0800;
const ZIP_DEFLATE = 8;
const ZIP_DOS_DATE = 0x0021;

// shortcut: no zip64, so under 4 GiB and 65,535 files. Atonce refuses a far smaller archive.
export const zipOf = (entries) => {
  const locals = [];
  const directory = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const packed = deflateRawSync(data);
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0);
    fields.writeUInt16LE(ZIP_UTF8_NAMES, 2);
    fields.writeUInt16LE(ZIP_DEFLATE, 4);
    fields.writeUInt16LE(ZIP_DOS_DATE, 8);
    fields.writeUInt32LE(crc32(data), 10);
    fields.writeUInt32LE(packed.length, 14);
    fields.writeUInt32LE(data.length, 18);
    fields.writeUInt16LE(nameBytes.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), fields, nameBytes, packed]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), fields, tail, nameBytes]));
    locals.push(local);
    offset += local.length;
  }
  const directoryBytes = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directoryBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directoryBytes, end]);
};

// Whether to send the assets: the user's answer, passed as a flag. Without assets there is nothing to decide.
export const assetsChoice = (flags, count) => {
  if (flags.has('--assets') && flags.has('--no-assets')) throw new Error('Give one of --assets and --no-assets, not both.');
  if (!count || flags.has('--no-assets')) return false;
  if (flags.has('--assets')) return true;
  throw new Error(
    `This project has ${count} asset files (icons, images, fonts). Ask the user whether to upload them to the Asset Manager too, then run this again with --assets or --no-assets. Without them the design system is uploaded, and what uses them shows empty on Atonce until they are there.`,
  );
};

const selfTest = () => {
  const data = Buffer.from('export const Card = () => null;\n'.repeat(20));
  const zip = zipOf([{ name: 'components/Card.tsx', data }, { name: 'ünï/ç.txt', data: Buffer.alloc(0) }]);
  const nameLength = zip.readUInt16LE(26);
  assert.equal(zip.subarray(30, 30 + nameLength).toString(), 'components/Card.tsx');
  assert.deepEqual(inflateRawSync(zip.subarray(30 + nameLength, 30 + nameLength + zip.readUInt32LE(18))), data);
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);

  const ignored = ignoreMatcher('# c\ndev/\n*.log\n/package.json\n.env.*\ndocs/draft');
  assert(ignored('dev/app.tsx'));
  assert(ignored('a/dev/app.tsx'));
  assert(!ignored('developer.tsx'));
  assert(ignored('x/y.log'));
  assert(ignored('package.json'));
  assert(!ignored('components/package.json'));
  assert(ignored('.env.local'));
  assert(ignored('docs/draft/a.md'));
  assert(!ignored('x/docs/draft/a.md'));
  assert.equal(kebabCase('MyBrand-mobile'), 'my-brand-mobile');
  assert.equal(kebabCase('Acme Design System'), 'acme-design-system');
  assert.equal(assetsChoice(new Set(['--assets']), 3), true);
  assert.equal(assetsChoice(new Set(['--no-assets', '--replace']), 3), false);
  assert.equal(assetsChoice(new Set(), 0), false);
  assert.equal(assetsChoice(new Set(['--assets']), 0), false);
  assert.throws(() => assetsChoice(new Set(['--replace']), 3), /3 asset files[^]*Ask the user/);
  assert.throws(() => assetsChoice(new Set(['--assets', '--no-assets']), 3), /not both/);
  console.log('self-test passed');
};

const walk = (root, ignored, dir = '') => {
  const files = [];
  for (const name of readdirSync(join(root, dir)).sort()) {
    const rel = dir ? `${dir}/${name}` : name;
    const stats = statSync(join(root, rel));
    if (ignored(stats.isDirectory() ? `${rel}/` : rel)) continue;
    if (stats.isDirectory()) files.push(...walk(root, ignored, rel));
    else files.push({ rel, size: stats.size });
  }
  return files;
};

const batches = (files, maxFiles, maxBytes) => {
  const result = [];
  let current = [];
  let bytes = 0;
  for (const file of files) {
    if (current.length && (current.length >= maxFiles || bytes + file.size > maxBytes)) {
      result.push(current);
      current = [];
      bytes = 0;
    }
    current.push(file);
    bytes += file.size;
  }
  if (current.length) result.push(current);
  return result;
};

const post = async (url, body, headers = {}) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.ATONCE_API_TOKEN}`, ...headers },
    body,
  });
  const text = await response.text();
  if (!response.ok) {
    const origin = [401, 403].includes(response.status) ? ` The key is from ${sourceOf('ATONCE_API_TOKEN')}.` : '';
    throw new Error(`${response.status} ${response.statusText} from ${url}.${origin}\n${text.slice(0, 500)}`);
  }
  return text ? JSON.parse(text) : null;
};

const postJson = (path, payload) =>
  post(`${atonceUrl()}${path}`, JSON.stringify(payload), { 'Content-Type': 'application/json' });

const blob = (root, rel) => new Blob([readFileSync(join(root, rel))]);

const UPLOADS = '/api/v1/design-systems/uploads';

const putParts = async (zip, started) => {
  for (const part of started.parts) {
    const from = (part.part_number - 1) * started.part_size_bytes;
    const response = await fetch(part.url, { method: 'PUT', body: zip.subarray(from, from + started.part_size_bytes) });
    if (!response.ok) throw new Error(`Storage refused part ${part.part_number} of the upload: ${response.status}`);
    console.log(`sources part ${part.part_number}/${started.parts.length}`);
  }
};

const uploadSources = async (root, dsName, files, replace) => {
  const zip = zipOf(files.map((file) => ({ name: file.rel, data: readFileSync(join(root, file.rel)) })));
  const started = await postJson(UPLOADS, { filename: `${dsName}.zip`, size_bytes: zip.length });
  const staged = { temp_storage_key: started.temp_storage_key, multipart_upload_id: started.multipart_upload_id };
  try {
    await putParts(zip, started);
  } catch (error) {
    await postJson(`${UPLOADS}/${started.upload_id}/abort`, staged).catch(() => {});
    throw error;
  }
  const result = await postJson(`${UPLOADS}/${started.upload_id}/complete`, {
    ...staged,
    size_bytes: zip.length,
    ds_name: dsName,
    force_override: replace,
  });
  if (result.success) return result.name;
  throw new Error(
    `Source upload failed: ${result.error ?? (result.exists ? 'the design system already exists; rerun with --replace' : 'upload rejected')}`,
  );
};

const uploadAssets = async (root, dsName, files) => {
  const assetsRoot = join(root, ASSET_MANAGER_DIR);
  let sent = 0;
  const failures = [];
  for (const batch of batches(files, ASSET_BATCH_FILES, ASSET_BATCH_BYTES)) {
    const entries = batch.map((file) => {
      const parts = file.rel.split('/');
      const filename = parts.pop();
      return {
        display_name: filename,
        filename,
        mime_type: MIME_TYPES[extname(filename).toLowerCase()] ?? 'application/octet-stream',
        folder_path: parts,
      };
    });
    const form = new FormData();
    form.append('manifest', JSON.stringify({ entries }));
    for (const file of batch) form.append('files', blob(assetsRoot, file.rel), basename(file.rel));
    const params = new URLSearchParams({ design_system_name: dsName });
    const { results } = await post(`${atonceUrl()}/api/v1/assets/uploads/batch?${params}`, form);
    for (const result of results) {
      if (result.outcome === 'failed') failures.push(`${batch[result.index].rel}: ${result.error}`);
    }
    sent += batch.length;
    console.log(`assets ${sent}/${files.length}`);
  }
  if (failures.length) throw new Error(`${failures.length} assets failed:\n${failures.join('\n')}`);
};

const main = async () => {
  const flags = new Set(process.argv.slice(2));
  if (flags.has('--self-test')) return selfTest();

  const root = process.cwd();
  if (!existsSync(join(root, 'components'))) throw new Error('No components/ folder here. Run from the project folder.');
  loadEnv(root, REQUIRED_ENV);

  const dsName = namespaceOf(root);
  const ignoreFile = join(root, '.atonceignore');
  const ignoreText = existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : '';
  const sources = walk(root, ignoreMatcher([...ALWAYS_IGNORED, ...NEVER_SOURCES, ignoreText].join('\n')));
  const assetsDir = `${ASSET_MANAGER_DIR}/${dsName}`;
  const assets = existsSync(join(root, assetsDir))
    ? walk(join(root, ASSET_MANAGER_DIR), ignoreMatcher(ALWAYS_IGNORED.join('\n')), dsName)
    : [];
  const megabytes = (list) => (list.reduce((sum, file) => sum + file.size, 0) / 1024 / 1024).toFixed(1);

  console.log(`design system: ${dsName} → ${atonceUrl()}`);
  console.log(`sources: ${sources.length} files, ${megabytes(sources)} MB`);
  console.log(`assets:  ${assets.length} files, ${megabytes(assets)} MB (from ${assetsDir}/)`);
  if (flags.has('--check')) {
    const top = [...new Set(sources.map((file) => file.rel.split('/')[0]))];
    console.log(`top-level source entries: ${top.join(', ')}`);
    if (assets.length) console.log('the assets are sent only with --assets; with --no-assets they stay on this computer');
    return;
  }

  const withAssets = assetsChoice(flags, assets.length);
  const storedName = await uploadSources(root, dsName, sources, flags.has('--replace'));
  const address = `${atonceUrl()}/builder/${encodeURIComponent(storedName)}`;
  if (!withAssets) {
    const none = flags.has('--assets') ? ` No asset files were found in ${assetsDir}/, so none were sent.` : '';
    const kept = assets.length ? ` Its ${assets.length} asset files were not sent: they stay in ${assetsDir}/.` : none;
    console.log(`done: ${dsName} uploaded.${kept} Open it at ${address}`);
    return;
  }
  await uploadAssets(root, storedName, assets).catch((error) => {
    throw new Error(`The design system is uploaded and is at ${address}, but its assets are not all there. To send them again, fix the cause and rerun with --replace --assets.\n${explain(error)}`);
  });
  console.log(`done: ${dsName} uploaded with ${assets.length} asset files. Open it at ${address}`);
};

if (isMain(import.meta.url)) {
  main().catch((error) => {
    console.error(explain(error));
    process.exit(1);
  });
}
