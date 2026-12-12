import { existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const kebabCase = (name) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

// The asset namespace is the kebab-case of the project folder name. Everything derives it from here.
export const namespaceOf = (root) => kebabCase(basename(root));

// Loads <root>/.env and fails with a plain message when a required value is empty.
export const loadEnv = (root, required) => {
  if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Missing in .env: ${missing.join(', ')}. Copy .env.example to .env and fill it in.`);
};

// True when the module at `url` is the script node was started with, so importing it runs nothing.
export const isMain = (url) => Boolean(process.argv[1]) && fileURLToPath(url) === resolve(process.argv[1]);
