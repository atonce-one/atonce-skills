import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { namespaceOf } from './project.mjs';

// Runs before `npm run dev` and `npm run check`. The asset namespace folder is named after the
// project folder, so the scaffold cannot ship it. Creates it with one neutral starter icon when
// it is missing. Delete the starter icon once the project has real icons.
const root = resolve(import.meta.dirname, '..');
const namespace = namespaceOf(root);
const assets = resolve(root, namespace);

if (!existsSync(assets)) {
  mkdirSync(resolve(assets, 'icons/base'), { recursive: true });
  writeFileSync(
    resolve(assets, 'icons/base/starter.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/></svg>\n',
  );
  console.log(`Created ${namespace}/ with a starter icon.`);
}
