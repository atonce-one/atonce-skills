import { existsSync, writeFileSync } from 'node:fs';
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

# The address you open Atonce at in the browser, without a trailing slash
ATONCE_URL=

# Atonce organization API key (starts with atn_). Scopes: ds:read to start the project,
# ds:create and assets:write to upload. ds:create is granted by the Atonce team: ask them for a
# key for the organization that will own the design system. If the organization has several
# teams, the key is created with the team that will own the design system. Keys are created at
# <ATONCE_URL>/profile/organization and shown only once.
ATONCE_API_TOKEN=

# Optional: name of, or link to, one of your organization's design systems to download as a
# worked example into _reference/<name>/.
ATONCE_REFERENCE_DS=
`;

// Loads <root>/.env, creating it with the empty names when it is missing, and fails with a plain
// message when a required value is empty.
export const loadEnv = (root, required) => {
  const path = join(root, '.env');
  if (!existsSync(path)) writeFileSync(path, ENV_TEMPLATE, { flag: 'wx' });
  process.loadEnvFile(path);
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Missing in ${path}: ${missing.join(', ')}. Fill them in and run this again.`);
};

export const atonceUrl = () => process.env.ATONCE_URL.replace(/\/+$/, '');

// Node reports an address it cannot reach as a bare "fetch failed"; the reason is in the cause.
export const explain = (error) =>
  error.message === 'fetch failed'
    ? `Could not connect: ${error.cause?.message ?? 'no answer'}. Check ATONCE_URL in .env and the network.`
    : error.message;

// True when the module at `url` is the script node was started with, so importing it runs nothing.
export const isMain = (url) => Boolean(process.argv[1]) && fileURLToPath(url) === resolve(process.argv[1]);
