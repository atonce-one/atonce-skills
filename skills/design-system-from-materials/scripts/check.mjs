#!/usr/bin/env node
// Checks the design system in the current folder before it is uploaded. The starter template Atonce
// hands out passes every rule here, so a failure is a real defect and never a matter of taste.
//
//   node check.mjs             the rules below, then the project's `npm run typecheck` and `npm run build`
//   node check.mjs --self-test run the assertions
//
// - every asset a source refers to exists: ./<path> and /asset-manager/<path> under asset-manager/,
//   /files/<path> under files/;
// - asset files are safe to serve: no SVG with scripts or external references, no two paths that
//   differ only in letter case;
// - every component starts with a doc comment that holds a description and @labels;
// - variants hold literal JSX only, because Atonce copies them into other files;
// - an icon file drawn for one size is not shown at another size that has a file of its own;
// - every component and screen has the Figma node it is built from saved by figma-node.mjs.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { figmaProblem, isScreen, savedPath } from './figma-node.mjs';
import { ASSET_MANAGER_DIR, isMain, namespaceOf } from './project.mjs';

const ASSET_EXTENSION = 'svg|png|jpe?g|webp|gif|avif|woff2?|ttf|otf|mp4|webm|lottie';
const ASSET_REFERENCE = new RegExp(`(["'\`(])(\\./|/asset-manager/|/files/)([^"'\`\\s)<>]+\\.(?:${ASSET_EXTENSION}))`, 'gi');
const KEYWORDS = new Set(['true', 'false', 'null', 'undefined']);
const ELEMENT = /<[A-Z][\w.]*\s[^<>]*>/g;
const SIZED_ICON = /(["'`])(\.\/[^"'`\s]+)-(\d+)\.svg\1/;
// shortcut: named after the two components older starter templates ship, which come from no Figma
// node. Drop the list when no Atonce hands them out any more.
const STARTER_COMPONENTS = new Set(['components/Icon.tsx', 'components/Showcase.tsx']);

const walk = (root, dir = '') => {
  if (!existsSync(join(root, dir))) return [];
  return readdirSync(join(root, dir), { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.') && entry.name !== 'node_modules')
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      return entry.isDirectory() ? walk(root, rel) : [rel];
    });
};

// The asset files a source refers to, as paths from the project root. A relative "./x.svg" on an
// import line is a file next to the source, bundled by Atonce, and is not an Asset Manager path.
export const assetReferences = (source) =>
  source
    .split('\n')
    .filter((line) => !/^\s*import\b/.test(line))
    .flatMap((line) => [...line.matchAll(ASSET_REFERENCE)])
    .filter((match) => !match[3].includes('${'))
    .map((match) => (match[2] === '/files/' ? `files/${match[3]}` : `${ASSET_MANAGER_DIR}/${match[3]}`));

export const svgProblems = (svg) => {
  const problems = [];
  if (!/^(?:<\?xml[^>]*>\s*)?<svg\b[\s\S]*<\/svg>\s*$/i.test(svg.trim()) || !/\bviewBox=["'][^"']+["']/i.test(svg)) {
    problems.push('invalid SVG document or missing viewBox');
  }
  if (/<(?:script|iframe|object|embed)\b/i.test(svg) || /\son[a-z]+=/i.test(svg)) problems.push('unsafe SVG content');
  if (/\b(?:href|xlink:href)=["'](?:https?:|\/\/)/i.test(svg)) problems.push('external SVG reference');
  return problems;
};

export const labelProblem = (source) => {
  const comment = source.trimStart().startsWith('/**') ? source.slice(0, source.indexOf('*/')) : '';
  const lines = comment.split('\n').map((line) => line.replace(/^\s*\/?\*+\s?/, '').trim());
  if (!lines.some((line) => line && !line.startsWith('@'))) return 'needs a doc comment at the top that says what it is';
  if (!lines.some((line) => /^@labels\s+\S/.test(line))) return 'needs @labels in its top doc comment';
  return null;
};

const closingBrace = (text, open) => {
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === '{') depth += 1;
    if (text[index] === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return text.length;
};

const withoutStrings = (text) => text.replace(/'(?:\\.|[^'])*'|"(?:\\.|[^"])*"|`(?:\\.|[^`])*`/g, "''");

// Atonce pastes a variant's element into another file, so it may hold only literal values: no
// identifiers from the module, no handlers, no calls, no spreads.
export const variantProblems = (source) => {
  const match = /export const (?:variants|\w+Variants) = \[([\s\S]*?)\n\] satisfies ComponentVariants;/.exec(source);
  if (!match) return [];
  const block = match[1];
  const problems = /\{\s*\.\.\./.test(withoutStrings(block)) ? ['variants must not use a spread'] : [];
  for (let offset = block.indexOf('{'); offset >= 0; offset = block.indexOf('{', offset + 1)) {
    const previous = block.slice(0, offset).trimEnd().slice(-1);
    if (previous !== '=' && previous !== '>') continue;
    const end = closingBrace(block, offset);
    const expression = withoutStrings(block.slice(offset + 1, end)).replace(/\b[\w$]+\s*:/g, ':');
    const identifiers = (expression.match(/[A-Za-z_$][\w$]*/g) ?? []).filter((name) => !KEYWORDS.has(name));
    if (identifiers.length || expression.includes('=>') || expression.includes('(')) {
      problems.push(`variants must use literal values (found "${block.slice(offset + 1, end).trim().slice(0, 40)}")`);
    }
    offset = end;
  }
  return problems;
};

// An icon set that draws every size as its own file (bell-16.svg, bell-20.svg) looks wrong when the
// 16 file is stretched to 20. `exists` says whether an asset path such as ./acme/icons/bell-20.svg is there.
export const iconSizeProblems = (source, exists) =>
  [...source.matchAll(ELEMENT)].flatMap(([element]) => {
    const file = SIZED_ICON.exec(element);
    const size = /\bsize=\{(\d+)\}/.exec(element);
    if (!file || !size || file[3] === size[1]) return [];
    const drawn = `${file[2]}-${size[1]}.svg`;
    return exists(drawn) ? [`shows ${file[2]}-${file[3]}.svg at size ${size[1]}, but ${drawn} is drawn for that size: use it`] : [];
  });

const selfTest = () => {
  const refs = assetReferences(
    `import logo from './logo.svg';\nconst a = "./acme/icons/a.svg"; const b = '/files/images/b.png';\nsrc: url("/asset-manager/acme/f.woff2"); const c = \`./acme/\${name}.svg\`; import('./types');`,
  );
  assert.deepEqual(refs, ['asset-manager/acme/icons/a.svg', 'files/images/b.png', 'asset-manager/acme/f.woff2']);

  assert.deepEqual(svgProblems('<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>\n'), []);
  assert.deepEqual(svgProblems('<svg><path/></svg>'), ['invalid SVG document or missing viewBox']);
  assert.deepEqual(svgProblems('<svg viewBox="0 0 1 1" onload="x()"><script/></svg>'), ['unsafe SVG content']);
  assert.deepEqual(svgProblems('<svg viewBox="0 0 1 1"><use href="https://x.test/a.svg"/></svg>'), ['external SVG reference']);

  assert.equal(labelProblem('/**\n * A button.\n *\n * @labels core, action\n */\nconst Button = () => null;'), null);
  assert.match(labelProblem('const Button = () => null;'), /doc comment/);
  assert.match(labelProblem('/**\n * @labels core\n */'), /doc comment/);
  assert.match(labelProblem('/**\n * A button.\n */'), /@labels/);

  const variants = (element) => `export const variants = [\n  { name: 'A', element: ${element} },\n] satisfies ComponentVariants;`;
  assert.deepEqual(variantProblems(variants('<Button label="Go" size={2} disabled />')), []);
  assert.deepEqual(variantProblems(variants('<List items={[{ title: "A", done: true }]} />')), []);
  assert.equal(variantProblems(variants('<Button label={LABEL} />')).length, 1);
  assert.equal(variantProblems(variants('<Button onClick={() => undefined} />')).length, 1);
  assert.equal(variantProblems(variants('<Button {...props} />').replace('variants =', 'buttonVariants =')).length, 1);
  assert.deepEqual(variantProblems('export const Button = () => null;'), []);

  const drawn = (path) => ['./acme/icons/bell-16.svg', './acme/icons/bell-20.svg', './acme/icons/step-2.svg'].includes(path);
  assert.deepEqual(iconSizeProblems('<Icon name="./acme/icons/bell-20.svg" size={20} />', drawn), []);
  assert.match(iconSizeProblems(`<Icon size={20} name={item.icon ?? './acme/icons/bell-16.svg'} tone="light" />`, drawn)[0], /bell-16\.svg at size 20, but \.\/acme\/icons\/bell-20\.svg/);
  assert.deepEqual(iconSizeProblems('<Icon name="./acme/icons/bell-16.svg" size={24} />', drawn), []);
  assert.deepEqual(iconSizeProblems('<Icon name="./acme/icons/step-2.svg" size={16} />', drawn), []);
  assert.deepEqual(iconSizeProblems('<Icon name={`./acme/icons/bell-${size}.svg`} size={20} />', drawn), []);
  console.log('self-test passed');
};

const read = (root, rel) => readFileSync(join(root, rel), 'utf8');

const assetFailures = (root, namespace) => {
  const sources = [
    ...walk(root, 'components'),
    ...walk(root, 'styles'),
    ...readdirSync(root).filter((name) => name.endsWith('.tsx') || name.endsWith('.css')),
  ].filter((rel) => /\.(?:css|tsx?)$/.test(rel));
  const failures = [];
  const outside = new Set();
  for (const rel of sources) {
    for (const reference of new Set(assetReferences(read(root, rel)))) {
      const mine = reference.startsWith('files/') || reference.startsWith(`${ASSET_MANAGER_DIR}/${namespace}/`);
      if (!mine) outside.add(reference.slice(ASSET_MANAGER_DIR.length));
      else if (!existsSync(join(root, reference))) failures.push(`${rel}: missing asset ${reference}`);
    }
  }
  if (outside.size) {
    console.log(`not checked, outside ${ASSET_MANAGER_DIR}/${namespace}/ and so not uploaded with it: ${[...outside].join(', ')}`);
  }
  return failures;
};

const fileFailures = (root, namespace) => {
  const failures = [];
  const seen = new Map();
  for (const rel of [...walk(root, `${ASSET_MANAGER_DIR}/${namespace}`), ...walk(root, 'files')]) {
    const folded = rel.toLocaleLowerCase('en-US');
    if (seen.has(folded)) failures.push(`${rel}: differs from ${seen.get(folded)} only in letter case`);
    seen.set(folded, rel);
    if (folded.endsWith('.svg')) failures.push(...svgProblems(read(root, rel)).map((problem) => `${rel}: ${problem}`));
  }
  return failures;
};

const componentFailures = (root) =>
  walk(root, 'components')
    .filter((rel) => rel.endsWith('.tsx') && !rel.endsWith('.test.tsx'))
    .flatMap((rel) => {
      const source = read(root, rel);
      return [labelProblem(source), ...variantProblems(source)].filter(Boolean).map((problem) => `${rel}: ${problem}`);
    });

const builtFiles = (root) => [
  ...walk(root, 'components').filter((rel) => rel.endsWith('.tsx') && !rel.endsWith('.test.tsx')),
  ...readdirSync(root).filter(isScreen),
];

const iconSizeFailures = (root) =>
  builtFiles(root).flatMap((rel) =>
    iconSizeProblems(read(root, rel), (asset) => existsSync(join(root, ASSET_MANAGER_DIR, asset))).map((problem) => `${rel}: ${problem}`),
  );

const figmaFailures = (root) =>
  builtFiles(root)
    .filter((rel) => !STARTER_COMPONENTS.has(rel))
    .map((rel) => [rel, figmaProblem(rel, existsSync(join(root, savedPath(rel))) ? read(root, savedPath(rel)) : null)])
    .filter(([, problem]) => problem)
    .map(([rel, problem]) => `${rel}: ${problem}`);

const npmRun = (root, script) => {
  if (!JSON.parse(read(root, 'package.json')).scripts?.[script]) return;
  execFileSync('npm', ['run', script], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
};

const main = () => {
  if (process.argv.includes('--self-test')) return selfTest();
  const root = process.cwd();
  if (!existsSync(join(root, 'package.json'))) throw new Error('No package.json here. Run from the project folder, after the project is started.');
  const namespace = namespaceOf(root);
  const failures = [
    ...assetFailures(root, namespace),
    ...fileFailures(root, namespace),
    ...componentFailures(root),
    ...iconSizeFailures(root),
    ...figmaFailures(root),
  ];
  if (failures.length) throw new Error(`Check failed:\n${failures.map((failure) => `- ${failure}`).join('\n')}`);
  console.log('assets, labels, variants, icon sizes and Figma nodes: ok');
  npmRun(root, 'typecheck');
  npmRun(root, 'build');
  console.log('check passed');
};

if (isMain(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.status ? 'Check failed: the command above did not pass.' : error.message);
    process.exit(1);
  }
}
