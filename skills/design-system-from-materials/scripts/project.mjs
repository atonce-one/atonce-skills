import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
// Not a named import of parseEnv: an old Node.js has none, and setup.mjs has to start to say so.
import util from 'node:util';

export const kebabCase = (name) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

// The asset namespace is the kebab-case of the project folder name. Everything derives it from here.
export const namespaceOf = (root) => {
  const namespace = kebabCase(basename(root));
  if (!namespace) {
    throw new Error(`The project folder name "${basename(root)}" needs Latin letters or digits: the asset folder and the design system are named after it. Rename the folder, for example to "acme-mobile".`);
  }
  return namespace;
};

// Where the local Asset Manager files live, as in a download with assets=true and in the storybook.
export const ASSET_MANAGER_DIR = 'asset-manager';

const ENV_TEMPLATE = `# Paste each value right after its "=", with no spaces and no quotes.
# This file stays on your computer: it is never uploaded.

# Figma personal access token. The agent tells you how to create it.
FIGMA_ACCESS_TOKEN=

# Atonce organization API key (starts with atn_). The agent tells you how to create it.
ATONCE_API_TOKEN=
`;

export const isLink = (text = '') => /^https?:\/\//i.test(text.trim());

// The address of Atonce in any link to it. People paste the page they have open, and Atonce answers
// an API path under a page path (/builder/api/...) with its web page and status 200.
export const originOf = (text) => {
  const address = text.trim();
  const url = address.includes('://') ? address : `https://${address}`;
  if (!isLink(url) || !URL.canParse(url)) throw new Error(`Not an address of Atonce: "${address}". It looks like https://atonce.example.com`);
  return new URL(url).origin;
};

// shortcut: the value is written without quotes, which is right for a key and an address; quote it
// here if a value with spaces or a # ever has to be saved.
const saveInEnv = (path, name, value) => {
  const line = `${name}=${value}`;
  const text = readFileSync(path, 'utf8');
  const named = new RegExp(`^${name}=.*$`, 'm');
  writeFileSync(path, named.test(text) ? text.replace(named, () => line) : `${text.trimEnd()}\n${line}\n`);
};

const KEYS = ['FIGMA_ACCESS_TOKEN', 'ATONCE_API_TOKEN'];
export const PROJECT_ENV = "the project's .env";
export const SHELL = 'the shell environment';
// What the shell had when the script started: loadEnv puts the values it chooses into process.env.
const SHELL_VALUES = { ...process.env };

const sources = {};
// Where the value in use came from, for a message. A message names the source and never the value.
export const sourceOf = (name) => sources[name];

const valuesIn = (path) => util.parseEnv(readFileSync(path, 'utf8'));

const keysIn = (file) => {
  try {
    return valuesIn(file);
  } catch (error) {
    throw new Error(`There is no readable file with the keys at ${file} (${error.code ?? error.message}). Ask the user for the full path of the file.`);
  }
};

export const FIGMA_TOKEN_STEPS = `How to create FIGMA_ACCESS_TOKEN:
1. In Figma open the account menu, then "Settings" and the "Security" tab.
2. Under "Personal access tokens" press "Generate new token" and give it a name.
3. Among the scopes choose reading of file content: "file_content:read", also shown as "File content: Read-only". Nothing else is needed.
4. Copy the token at once. It is shown only once.
The Figma account has to be one that can open the files.`;

export const apiKeySteps = () => `How to create ATONCE_API_TOKEN, one key for the whole job:
1. Open ${atonceUrl()}/profile/organization in the organization that will own the design system.
2. In "API keys" press "Create key" and give it a name.
3. Tick the scopes ds:read, ds:create and assets:write.
4. If a "Team" field appears, choose the team that will own the design system. Do not leave "No team" when there are several teams: the upload would be refused.
5. Press "Create" and copy the key at once. It starts with atn_ and is shown only once.
If ds:create is not in the list, only the Atonce team can grant it: ask your Atonce contact to create the key with these steps. A key with only ds:read is enough to start the project. The upload needs ds:create, and assets:write to send the assets too.`;

// Finds the two keys and ATONCE_URL and puts them into process.env, then fails with a plain message
// when a required one has no value. The first place that has a value wins: the file the user named
// for the keys, then <root>/.env, then the shell. Node's own loadEnvFile lets the shell win, so a
// stale exported key silently replaced a good one in .env. Creates .env with the empty names when it
// is missing. Nobody fills in ATONCE_URL by hand: it is taken from `input`, if that is a link, and
// saved in the file.
export const loadEnv = (root, required, input, { keysFile, shell = SHELL_VALUES } = {}) => {
  const path = join(root, '.env');
  if (!existsSync(path)) writeFileSync(path, ENV_TEMPLATE, { flag: 'wx' });
  const places = [[PROJECT_ENV, valuesIn(path)], [SHELL, shell]];
  const named = keysFile && resolve(keysFile) !== path ? keysIn(keysFile) : null;
  if (named) places.unshift([`the file ${keysFile}`, Object.fromEntries(KEYS.map((name) => [name, named[name]]))]);
  for (const name of [...KEYS, 'ATONCE_URL']) {
    const [source, values] = places.find(([, values]) => values[name]) ?? [];
    if (source) process.env[name] = values[name];
    else delete process.env[name];
    sources[name] = source;
  }
  // A link given now beats an address exported in the shell, which may be of another Atonce.
  if (isLink(input) && sources.ATONCE_URL !== PROJECT_ENV) {
    process.env.ATONCE_URL = originOf(input);
    saveInEnv(path, 'ATONCE_URL', process.env.ATONCE_URL);
    sources.ATONCE_URL = PROJECT_ENV;
    console.log(`ATONCE_URL is ${process.env.ATONCE_URL}, taken from the link and saved in .env`);
  }
  if (required.includes('ATONCE_URL') && !process.env.ATONCE_URL) {
    throw new Error('The address of Atonce is not known yet. Run atonce-download.mjs with a link to one of your design systems, or to any page of your Atonce.');
  }
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) {
    const steps = [
      ...(missing.includes('FIGMA_ACCESS_TOKEN') ? [FIGMA_TOKEN_STEPS] : []),
      ...(missing.includes('ATONCE_API_TOKEN') ? [apiKeySteps()] : []),
    ];
    const looked = places.map(([place]) => (place === PROJECT_ENV ? `${place} (${path})` : place)).join(', ');
    const otherNames = named ? ` The file ${keysFile} has these names: ${Object.keys(named).join(', ') || 'none'}. If the key is there under another name, ask the user which one it is, and save its value in ${path} under the name above.` : '';
    throw new Error([
      `Missing: ${missing.join(', ')}. Looked in: ${looked}.${otherNames}`,
      `First ask the user whether they already have this key. If it is saved in a file, ask for the path of the file and run setup.mjs again with --keys "<path>" added. If they have the key itself, save it in ${path}. If they have none, give them the steps below.`,
      ...steps,
    ].join('\n\n'));
  }
};

// Copies a key from the file the user named into the project's .env, where every script looks for
// it. The project's .env is the only place this skill writes a key to.
export const keepKey = (root, name) => {
  saveInEnv(join(root, '.env'), name, process.env[name]);
  console.log(`${name} is copied from ${sources[name]} into the project's .env`);
};

export const atonceUrl = () => originOf(process.env.ATONCE_URL);

// A key works on one Atonce only, so a link to another one cannot work, and the key must not go there.
export const checkSameAtonce = (input) => {
  if (!isLink(input) || originOf(input) === atonceUrl()) return;
  throw new Error(`The link is to ${originOf(input)}, but ATONCE_URL in .env is ${atonceUrl()}. Use a link and a key from the same Atonce. If the link is the right one, delete the ATONCE_URL line from .env and run this again.`);
};

// Node reports an address it cannot reach as a bare "fetch failed"; the reason is in the cause.
export const explain = (error) =>
  error.message === 'fetch failed'
    ? `Could not connect: ${error.cause?.message ?? 'no answer'}. Check ATONCE_URL, which is from ${sourceOf('ATONCE_URL')}, and the network.`
    : error.message;

// True when the module at `url` is the script node was started with, so importing it runs nothing.
export const isMain = (url) => Boolean(process.argv[1]) && fileURLToPath(url) === resolve(process.argv[1]);
