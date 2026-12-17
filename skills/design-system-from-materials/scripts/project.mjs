import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

# Figma → Settings → Security → Personal access tokens (read access to file content is enough)
FIGMA_ACCESS_TOKEN=

# Atonce organization API key (starts with atn_). Scopes: ds:read to start the project,
# ds:create and assets:write to upload. ds:create is granted by the Atonce team: ask them for a
# key for the organization that will own the design system. If the organization has several
# teams, the key is created with the team that will own the design system. Keys are created at
# <your Atonce address>/profile/organization and shown only once.
ATONCE_API_TOKEN=

# A link to one of your organization's design systems in Atonce, copied from the browser. It is
# downloaded as a worked example, and the address of Atonce is taken from it. Without a reference,
# leave it empty and give the agent the address you open Atonce at.
ATONCE_REFERENCE_DS=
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

const saveAtonceUrl = (path, origin) => {
  const line = `ATONCE_URL=${origin}`;
  const text = readFileSync(path, 'utf8');
  const named = /^ATONCE_URL=.*$/m;
  writeFileSync(path, named.test(text) ? text.replace(named, () => line) : `${text.trimEnd()}\n${line}\n`);
};

// Loads <root>/.env, creating it with the empty names when it is missing, and fails with a plain
// message when a required value is empty. Nobody fills in ATONCE_URL by hand: when it is missing
// it is taken from `input` or ATONCE_REFERENCE_DS, whichever is a link, and saved in the file.
export const loadEnv = (root, required, input) => {
  const path = join(root, '.env');
  if (!existsSync(path)) writeFileSync(path, ENV_TEMPLATE, { flag: 'wx' });
  process.loadEnvFile(path);
  const link = [input, process.env.ATONCE_REFERENCE_DS].find(isLink);
  if (link && !process.env.ATONCE_URL) {
    process.env.ATONCE_URL = originOf(link);
    saveAtonceUrl(path, process.env.ATONCE_URL);
    console.log(`ATONCE_URL is ${process.env.ATONCE_URL}, taken from the link and saved in .env`);
  }
  if (required.includes('ATONCE_URL') && !process.env.ATONCE_URL) {
    throw new Error('The address of Atonce is not known yet. Run this again with a link to one of your design systems, or to any page of your Atonce.');
  }
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Missing in ${path}: ${missing.join(', ')}. Fill them in and run this again.`);
};

export const atonceUrl = () => originOf(process.env.ATONCE_URL);

// Node reports an address it cannot reach as a bare "fetch failed"; the reason is in the cause.
export const explain = (error) =>
  error.message === 'fetch failed'
    ? `Could not connect: ${error.cause?.message ?? 'no answer'}. Check ATONCE_URL in .env and the network.`
    : error.message;

// True when the module at `url` is the script node was started with, so importing it runs nothing.
export const isMain = (url) => Boolean(process.argv[1]) && fileURLToPath(url) === resolve(process.argv[1]);
