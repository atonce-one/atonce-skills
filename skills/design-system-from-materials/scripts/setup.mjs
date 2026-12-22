#!/usr/bin/env node
// Checks, before any work starts, that the project has everything it needs. Stops at the first
// thing that is missing or wrong and prints what to ask the user. Run it from the project folder
// after every answer, with all the links the user gave so far, until it says the setup is complete.
// It looks for the two keys itself and says where it found each one: the file given with --keys,
// then the project's .env, then the shell environment.
//
//   node setup.mjs [--figma <link>]... [--atonce <link>] [--keys <file>]
//   node setup.mjs --self-test
//
// It changes nothing on Figma or Atonce: see uploadProblem and assetsProblem for how the upload is tried.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STARTER_TEMPLATE, nameFrom } from './atonce-download.mjs';
import { FIGMA_TOKEN_STEPS, PROJECT_ENV, SHELL, apiKeySteps, atonceUrl, checkSameAtonce, explain, isLink, isMain, keepKey, loadEnv, namespaceOf, sourceOf } from './project.mjs';

const DESIGN_SYSTEMS = '/api/v1/design-systems';
// A refused key tempts the agent to quote it back, which puts it in the chat a second time.
const NO_ECHO = 'In your reply call it "the key" and never repeat its value, not even a part of it.';
const USAGE = 'Usage: node setup.mjs [--figma <link>]... [--atonce <link>] [--keys <file>]';
const DOWNLOAD = join(dirname(fileURLToPath(import.meta.url)), 'atonce-download.mjs');
const UPLOADS = '/api/v1/design-systems/uploads';
const ASK_FIGMA = `Ask the user for the Figma links: the design system (one or more libraries) and the screens to build from it. In Figma: open the file, press "Share", then "Copy link".`;
const ASK_ATONCE = `Ask the user for a link to a design system they already have in Atonce: open it there and copy the address from the browser. Explain why: it is read as an example of how a finished one is built, nothing in it changes, and it shows where their Atonce is. If they have none, the address they open Atonce at is enough. The design system has to belong to their own organization.`;

// What to ask in place of ASK_ATONCE when the address is known already, from the file with the keys
// or from the shell: only the reference is left to ask about.
const askForReference = () =>
  `Atonce is at ${atonceUrl()}: ATONCE_URL was found in ${sourceOf('ATONCE_URL')}, so do not ask the user for the address. Ask one question: whether they have a design system in that Atonce to use as a worked example. Explain why: it is read as an example of how a finished one is built, and nothing in it changes. It has to belong to their own organization. If they have one, ask for its link (open it in Atonce and copy the address from the browser) and run this again with --atonce <link> added. If they have none, run this again with --atonce ${atonceUrl()} added.`;

export const nodeIsSupported = (version) => {
  const [major, minor] = version.split('.').map(Number);
  return major > 22 || (major === 22 && minor >= 12) || (major === 20 && minor >= 19);
};

// figma.com/design/<key>/<title>, or figma.com/design/<key>/branch/<branch key>/<title>
export const figmaKey = (link) => {
  const url = isLink(link) && URL.canParse(link) ? new URL(link) : null;
  const [kind, key, branch, branchKey] = url?.pathname.split('/').filter(Boolean) ?? [];
  if (!url || !/(^|\.)figma\.com$/.test(url.hostname) || !['design', 'file', 'proto', 'board'].includes(kind) || !key) {
    throw new Error(`"${link}" is not a link to a Figma file. ${ASK_FIGMA}`);
  }
  return branch === 'branch' && branchKey ? branchKey : key;
};

// The design system a link opens, or null when it is only the address of Atonce.
export const referenceIn = (link) => (/\/builder\/[^/?#]+/.test(link) ? nameFrom(link) : null);

// A key from the file given with --keys is used before the one in .env, so its replacement is not
// seen until the flag is dropped.
const withoutKeysFlag = (name) => ([PROJECT_ENV, SHELL].includes(sourceOf(name)) ? '' : ' Then run this again without --keys.');

// The error for a key that Figma or Atonce refuses. `fix` is what the user does when they gave the
// key for this project. One they did not give, such as a stale one exported in the shell, is not a
// reason to send them to create a new key.
export const refused = (name, problem, fix, steps) => {
  const source = sourceOf(name);
  const advice = {
    [PROJECT_ENV]: fix,
    [SHELL]: `The user did not give it for this project, so do not send them to create a new one yet. Tell them that a key was found in the shell environment and that it is refused, and ask whether they have another one. Save the one they give in the project's .env: a key there is used instead of the one in the shell.`,
  }[source] ?? `Tell the user that the key in that file is refused, and ask whether they have another one. Save the one they give in the project's .env.${withoutKeysFlag(name)}`;
  return new Error(`${problem} It came from ${source}. ${advice} ${NO_ECHO}\n\n${steps}`);
};

// Says where an accepted key came from. One from the file the user named is copied into the
// project's .env. One found in the shell goes into `found`: it is used only after the user says yes.
const accepted = (root, name, service, found) => {
  const source = sourceOf(name);
  console.log(`ok: ${service} accepts ${name} from ${source}`);
  if (source === SHELL) found.push(`the ${service} key`);
  else if (source !== PROJECT_ENV) keepKey(root, name);
};

// One line for every key found in the shell, so that the user gets one question about them.
export const askAbout = (found) =>
  `ASK THE USER, unless they already answered this: found in the shell environment and accepted: ${found.join(' and ')}. The user did not give ${found.length > 1 ? 'them' : 'it'} for this project. Tell them what was found and that it works, and ask one question: whether to use ${found.length > 1 ? 'them' : 'it'}. After a yes, go on. After a no, ask for the key to use and save it in the project's .env: a key there is used instead of the one in the shell. ${NO_ECHO}`;

const checkFigma = async (link) => {
  const response = await fetch(`https://api.figma.com/v1/files/${figmaKey(link)}?depth=1`, {
    headers: { 'X-Figma-Token': process.env.FIGMA_ACCESS_TOKEN },
  });
  if (response.ok) return (await response.json()).name;
  const reason = await response.text();
  if (response.status === 429) throw new Error('Figma asks to slow down. Wait a minute and run this again.');
  if (/invalid token|token expired/i.test(reason)) {
    throw refused('FIGMA_ACCESS_TOKEN', 'Figma does not accept FIGMA_ACCESS_TOKEN: it is mistyped, revoked or expired.', 'The user needs to copy it again or create a new one.', FIGMA_TOKEN_STEPS);
  }
  if (/scope/i.test(reason)) throw refused('FIGMA_ACCESS_TOKEN', 'FIGMA_ACCESS_TOKEN lacks the scope file_content:read.', 'The user needs a new token.', FIGMA_TOKEN_STEPS);
  throw new Error(`Figma does not open ${link} for this token (${response.status}). Ask the user to open the link in the browser with the Figma account the token was created in. If it does not open, the link is wrong or the owner of the file has to share it with that account.`);
};

const atonce = (path, init = {}) =>
  fetch(`${atonceUrl()}${path}`, { ...init, headers: { Authorization: `Bearer ${process.env.ATONCE_API_TOKEN}`, ...init.headers } });

const statusOf = async (path) => {
  const response = await atonce(`${DESIGN_SYSTEMS}/${path}`);
  await response.body?.cancel();
  return response.status;
};

// The key can download the starter template the project starts from and, when there is one, the reference.
export const checkRead = async (reference) => {
  const starter = await statusOf(STARTER_TEMPLATE);
  if (starter === 401) throw refused('ATONCE_API_TOKEN', 'ATONCE_API_TOKEN is wrong, revoked or expired.', 'The user needs a new key.', apiKeySteps());
  if (starter === 403) throw refused('ATONCE_API_TOKEN', 'ATONCE_API_TOKEN lacks the scope ds:read, and the scopes of a key cannot be changed.', 'The user needs a new key.', apiKeySteps());
  if (starter === 404) {
    throw new Error(`${atonceUrl()} does not hand out the starter template a new project starts from: its version is too old for this skill. Nothing the user can change fixes it. Tell them to ask their Atonce contact to update it, and stop here.`);
  }
  if (starter !== 200) throw new Error(`Atonce answered ${starter}. Run this again in a minute.`);
  if (!reference) return;
  const status = await statusOf(`${encodeURIComponent(reference)}/download`);
  if (status === 404) {
    throw new Error(`The organization of this key has no design system "${reference}". Either the link is to a design system of another organization, or the key was created in another one. Ask the user which of the two to replace.`);
  }
  if (status !== 200) throw new Error(`Atonce answered ${status}. Run this again in a minute.`);
};

const postJson = (path, body) => atonce(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// What would make the upload of the design system fail at the end, or null. Atonce checks the
// scope, then the team, then the files, so finishing an upload that was sent no files gets through
// the first two and is thrown away with 409.
export const uploadProblem = async () => {
  const start = await postJson(UPLOADS, { filename: 'setup-check.zip', size_bytes: 1 });
  if (start.status === 403) return 'The key lacks the scope ds:create.';
  if (!start.ok) return `Atonce answered ${start.status} when asked to start an upload.`;
  const { upload_id: id, temp_storage_key, multipart_upload_id } = await start.json();
  const finish = await postJson(`${UPLOADS}/${id}/complete`, { temp_storage_key, multipart_upload_id, size_bytes: 1 });
  if (finish.status === 400) return 'The organization has several teams and the key was created with "No team".';
  return finish.status === 409 ? null : `Atonce answered ${finish.status} when asked to finish an upload.`;
};

// What would make the upload of the assets fail, or null. An empty list gets past the scope and is
// refused with 422.
export const assetsProblem = async () => {
  const form = new FormData();
  form.append('manifest', JSON.stringify({ entries: [] }));
  form.append('files', new Blob(['x']), 'setup-check.txt');
  const assets = await atonce('/api/v1/assets/uploads/batch', { method: 'POST', body: form });
  if (assets.status === 403) return 'The key lacks the scope assets:write.';
  return assets.status === 422 ? null : `Atonce answered ${assets.status} when asked to take assets.`;
};

// What to run once the setup is complete, printed in full so that no step depends on the agent
// remembering that a reference was given.
export const nextCommands = (reference) =>
  [
    'Now run these from the project folder, in this order:',
    `  node "${DOWNLOAD}" --start`,
    reference ? `  node "${DOWNLOAD}" "${reference}"` : null,
    reference
      ? `The second command downloads the reference design system "${reference}" into _reference/. Do not skip it.`
      : 'The user gave no reference design system: do not download one and do not ask for one.',
  ]
    .filter(Boolean)
    .join('\n');

const linksIn = (args) => {
  const links = { '--figma': [], '--atonce': [], '--keys': [] };
  for (let at = 0; at < args.length; at += 2) {
    if (!links[args[at]] || !args[at + 1]) throw new Error(USAGE);
    links[args[at]].push(args[at + 1]);
  }
  // A quoted "~/keys.env" reaches the script with the tilde in it.
  const keysFile = links['--keys'].at(-1)?.replace(/^~(?=\/)/, homedir());
  return { figma: links['--figma'], atonceLink: links['--atonce'].at(-1), keysFile: keysFile && resolve(keysFile) };
};

const setup = async (root, { figma, atonceLink, keysFile }) => {
  if (!nodeIsSupported(process.versions.node)) {
    throw new Error(`Node.js ${process.versions.node} is too old. Ask the user to install the current LTS version from https://nodejs.org.`);
  }
  console.log(`ok: the design system will be named "${namespaceOf(root)}", after the project folder`);

  if (!figma.length) throw new Error(ASK_FIGMA);
  figma.forEach(figmaKey);
  console.log(`ok: ${figma.length} Figma link(s)`);

  if (!atonceLink) {
    loadEnv(root, [], undefined, { keysFile });
    throw new Error(process.env.ATONCE_URL ? askForReference() : ASK_ATONCE);
  }
  if (!isLink(atonceLink)) throw new Error(`"${atonceLink}" is not a link. It has to start with https://. ${ASK_ATONCE}`);
  loadEnv(root, ['ATONCE_URL'], atonceLink, { keysFile });
  checkSameAtonce(atonceLink);
  const reference = referenceIn(atonceLink);
  console.log(`ok: Atonce is at ${atonceUrl()}, ${reference ? `the reference is "${reference}"` : 'there is no reference'}`);

  const found = [];
  try {
    loadEnv(root, ['FIGMA_ACCESS_TOKEN'], undefined, { keysFile });
    for (const link of figma) console.log(`ok: can read "${await checkFigma(link)}" in Figma`);
    accepted(root, 'FIGMA_ACCESS_TOKEN', 'Figma', found);

    loadEnv(root, ['ATONCE_API_TOKEN'], undefined, { keysFile });
    await checkRead(reference);
    console.log(`ok: the Atonce key can download the starter template${reference ? ` and "${reference}"` : ''}`);
    accepted(root, 'ATONCE_API_TOKEN', 'Atonce', found);
  } finally {
    // Also when the second key stops the setup: the first one still needs the user's yes.
    if (found.length) console.log(askAbout(found));
  }
  const problem = await uploadProblem();
  const assets = await assetsProblem();
  if (!problem && !assets) {
    console.log('ok: the Atonce key can upload the design system and its assets');
    console.log('\nSetup is complete.');
  }
  if (problem) {
    console.log(`\nSetup is complete, except that the upload at the end would be refused: ${problem}`);
    console.log('Tell the user now and offer two ways: replace the key first, or start building and replace it before the upload.');
  }
  if (assets) {
    console.log(`\nSetup is complete, except that this key cannot upload assets (icons, images, fonts): ${assets}`);
    console.log('Tell the user now and offer two ways: replace the key, now or before the upload, or upload the design system without its assets at the end.');
  }
  if (problem || assets) {
    console.log(`\nThis key came from ${sourceOf('ATONCE_API_TOKEN')}. A new one goes into the project's .env.${withoutKeysFlag('ATONCE_API_TOKEN')}`);
    console.log(`\n${apiKeySteps()}`);
  }
  console.log(`\n${nextCommands(reference)}`);
};

const selfTest = async () => {
  for (const version of ['20.19.0', '22.12.1', '23.0.0', '24.1.0']) assert.ok(nodeIsSupported(version), version);
  for (const version of ['18.20.0', '20.18.9', '21.7.0', '22.11.0']) assert.ok(!nodeIsSupported(version), version);

  assert.equal(figmaKey('https://www.figma.com/design/AbC123/My-Library?node-id=1-2'), 'AbC123');
  assert.equal(figmaKey('https://figma.com/file/AbC123'), 'AbC123');
  assert.equal(figmaKey('https://www.figma.com/design/AbC123/branch/Def456/My-Library'), 'Def456');
  for (const bad of ['AbC123', 'https://www.figma.com/files/team/1', 'https://notfigma.com/design/AbC123', 'https://']) {
    assert.throws(() => figmaKey(bad), /not a link to a Figma file/, bad);
  }

  assert.equal(referenceIn('https://atonce.example.com/builder/acme/components'), 'acme');
  assert.equal(referenceIn('https://atonce.example.com/'), null);
  assert.equal(referenceIn('https://atonce.example.com/profile/organization'), null);

  assert.match(nextCommands('acme'), /atonce-download\.mjs" --start\n.*atonce-download\.mjs" "acme"\n.*_reference/);
  assert.equal(nextCommands(null).split('atonce-download.mjs').length, 2);
  assert.match(nextCommands(null), /no reference/);

  assert.deepEqual(linksIn(['--figma', 'a', '--atonce', 'x', '--figma', 'b']), { figma: ['a', 'b'], atonceLink: 'x', keysFile: undefined });
  assert.equal(linksIn(['--keys', '~/keys.env']).keysFile, join(homedir(), 'keys.env'));
  assert.equal(linksIn(['--keys', 'keys.env']).keysFile, resolve('keys.env'));
  assert.throws(() => linksIn(['--keys']), /Usage/);
  assert.throws(() => linksIn(['--figma']), /Usage/);
  assert.throws(() => linksIn(['x', 'y']), /Usage/);

  // A refused key says where it came from and never shows its value. Only one the user gave for
  // this project sends them to create a new one.
  const root = mkdtempSync(join(tmpdir(), 'atonce-'));
  const keysFile = join(root, 'keys.env');
  writeFileSync(keysFile, 'FIGMA_ACCESS_TOKEN=secret-in-file\n');
  const refusal = (env, options) => {
    writeFileSync(join(root, '.env'), env);
    loadEnv(root, [], undefined, { shell: { FIGMA_ACCESS_TOKEN: 'secret-in-shell' }, ...options });
    const { message } = refused('FIGMA_ACCESS_TOKEN', 'Refused.', 'Create a new one.', 'the steps');
    assert.doesNotMatch(message, /secret/);
    return message;
  };
  assert.match(refusal('FIGMA_ACCESS_TOKEN=secret-in-env\n'), /Refused\. It came from the project's \.env\. Create a new one\. .*\n\nthe steps$/);
  assert.match(refusal('FIGMA_ACCESS_TOKEN=\n'), /It came from the shell environment\. .*do not send them to create a new one yet/);
  assert.match(refusal('FIGMA_ACCESS_TOKEN=secret-in-env\n', { keysFile }), /It came from the file .*keys\.env\. .*run this again without --keys/);
  rmSync(root, { recursive: true });
  assert.match(askAbout(['the Figma key']), /accepted: the Figma key\. The user did not give it .* whether to use it\./);
  assert.match(askAbout(['the Figma key', 'the Atonce key']), /accepted: the Figma key and the Atonce key\. .* one question: whether to use them\./);

  process.env.ATONCE_URL = 'https://atonce.example.com';
  process.env.ATONCE_API_TOKEN = 'x';
  const realFetch = globalThis.fetch;
  const answers = async (ask, ...statuses) => {
    globalThis.fetch = async () => Response.json({ upload_id: 'u', temp_storage_key: 'k', multipart_upload_id: 'm' }, { status: statuses.shift() });
    return ask();
  };
  try {
    assert.equal(await answers(uploadProblem, 200, 409), null);
    assert.match(await answers(uploadProblem, 403), /ds:create/);
    assert.match(await answers(uploadProblem, 200, 400), /No team/);
    assert.match(await answers(uploadProblem, 500), /500/);
    assert.equal(await answers(assetsProblem, 422), null);
    assert.match(await answers(assetsProblem, 403), /assets:write/);
    assert.equal(await answers(() => checkRead(null), 200), undefined);
    assert.equal(await answers(() => checkRead('acme'), 200, 200), undefined);
    await assert.rejects(answers(() => checkRead(null), 401), /wrong, revoked or expired/);
    await assert.rejects(answers(() => checkRead(null), 403), /ds:read/);
    await assert.rejects(answers(() => checkRead('acme'), 404), /too old for this skill/);
    await assert.rejects(answers(() => checkRead('acme'), 200, 404), /no design system "acme"/);
  } finally {
    globalThis.fetch = realFetch;
  }
  console.log('self-test passed');
};

const main = async () => {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) return selfTest();
  await setup(process.cwd(), linksIn(args));
};

if (isMain(import.meta.url)) {
  main().catch((error) => {
    console.error(`\nNEXT STEP: ${explain(error)}`);
    process.exit(1);
  });
}
