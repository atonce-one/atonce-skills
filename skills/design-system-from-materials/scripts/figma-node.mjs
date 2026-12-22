#!/usr/bin/env node
// Saves the Figma node a component or a screen is built from and prints its outline: the sizes,
// layout, colours and type the file has to reproduce. The check refuses a component or a screen
// with no saved node, so nothing is built from a screenshot or from memory alone, and the data is
// still on disk after the conversation was shortened or handed to a worker.
//
//   node figma-node.mjs <file> <figma link>...   save the node(s) for components/Button.tsx or Home.tsx
//   node figma-node.mjs <file> --none "<why>"    a component with no node of its own, such as a layout primitive
//   node figma-node.mjs <file>                   print the saved outline again
//   node figma-node.mjs --self-test
//
// It writes _figma/<file without .tsx>.json and .txt. The folder stays local and is never uploaded.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain, loadEnv } from './project.mjs';
import { figmaKey } from './setup.mjs';

export const FIGMA_DIR = '_figma';
const IGNORE_FILE = '.atonceignore';
const IGNORE_RULE = `/${FIGMA_DIR}/`;
const PRINTED_LINES = 200;
// A shape is drawn by the icon or image file, so its inner paths say nothing a component needs.
const SHAPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'ELLIPSE', 'REGULAR_POLYGON']);
const SCREEN = /^[^/]+\.tsx$/;
const COMPONENT = /^components\/.+\.tsx$/;

export const isScreen = (rel) => SCREEN.test(rel);

export const savedPath = (rel) => join(FIGMA_DIR, rel.replace(/\.tsx$/, '.json'));

// A link copied from Figma with a frame selected carries the frame as node-id=18-5284.
export const nodeIn = (link) => {
  const key = figmaKey(link);
  const id = new URL(link).searchParams.get('node-id');
  if (!id) {
    throw new Error(`"${link}" opens the file, not a node. In Figma select the frame or component, right-click it, then "Copy/Paste as" and "Copy link to selection".`);
  }
  return { link, fileKey: key, nodeId: id.replaceAll('-', ':') };
};

const number = (value) => Math.round(value * 100) / 100;

const colour = (paint) => {
  if (paint.type !== 'SOLID') return paint.type.toLowerCase();
  const hex = ['r', 'g', 'b'].map((channel) => Math.round(paint.color[channel] * 255).toString(16).padStart(2, '0')).join('');
  const alpha = (paint.opacity ?? 1) * (paint.color.a ?? 1);
  return alpha < 1 ? `#${hex} ${Math.round(alpha * 100)}%` : `#${hex}`;
};

const paints = (list) => (list ?? []).filter((paint) => paint.visible !== false).map(colour).join(' + ');

const describe = (node, origin) => {
  const box = node.absoluteBoundingBox;
  const style = node.style ?? {};
  const padding = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map((side) => side ?? 0);
  const properties = Object.entries(node.componentProperties ?? {}).map(([name, property]) => `${name.split('#')[0]}=${property.value}`);
  return [
    `${node.type} "${node.name}"`,
    box && `${number(box.width)}x${number(box.height)} at ${number(box.x - origin.x)},${number(box.y - origin.y)}`,
    node.layoutMode && node.layoutMode !== 'NONE' && `${node.layoutMode === 'HORIZONTAL' ? 'row' : 'column'} gap ${node.itemSpacing ?? 0} padding ${padding.join(' ')}`,
    paints(node.fills) && `fill ${paints(node.fills)}`,
    paints(node.strokes) && `stroke ${paints(node.strokes)} ${node.strokeWeight ?? 1}`,
    node.cornerRadius && `radius ${node.cornerRadius}`,
    node.type === 'TEXT' && `text "${node.characters}" ${style.fontFamily} ${style.fontSize}/${number(style.lineHeightPx ?? 0)} ${style.fontWeight}`,
    properties.length && `props ${properties.join(', ')}`,
  ].filter(Boolean).join(' | ');
};

// One line per visible layer, indented by depth. Positions are relative to the node that was asked for.
export const outline = (node, origin = node.absoluteBoundingBox ?? { x: 0, y: 0 }, depth = 0) => {
  if (node.visible === false) return [];
  const children = SHAPES.has(node.type) ? [] : (node.children ?? []);
  return [`${'  '.repeat(depth)}${describe(node, origin)}`, ...children.flatMap((child) => outline(child, origin, depth + 1))];
};

export const outlineOf = (saved) =>
  saved.none
    ? [`no Figma node: ${saved.none}`]
    : saved.sources.flatMap((source) => [`# ${source.link}`, ...outline(source.document)]);

// What the check says about one component or screen, or null when its node is saved.
export const figmaProblem = (rel, savedText) => {
  const command = `node <skill>/scripts/figma-node.mjs ${rel}`;
  if (savedText === null) {
    return `no Figma node is saved for it. Before you write or change it, run: ${command} <link to its node in Figma>`;
  }
  let saved;
  try {
    saved = JSON.parse(savedText);
  } catch {
    return `${savedPath(rel)} is not valid JSON. Run again: ${command} <link to its node in Figma>`;
  }
  if (saved.none) return isScreen(rel) ? `a screen always has a node in Figma. Run: ${command} <link to its frame in Figma>` : null;
  if (!saved.sources?.length || saved.sources.some((source) => !source.document)) {
    return `${savedPath(rel)} holds no node. Run again: ${command} <link to its node in Figma>`;
  }
  return null;
};

const fetchNode = async (source) => {
  const response = await fetch(`https://api.figma.com/v1/files/${source.fileKey}/nodes?ids=${encodeURIComponent(source.nodeId)}`, {
    headers: { 'X-Figma-Token': process.env.FIGMA_ACCESS_TOKEN },
  });
  if (response.status === 429) throw new Error('Figma asks to slow down. Wait a minute and run this again.');
  if (!response.ok) throw new Error(`Figma does not open ${source.link} (${response.status}). Run setup.mjs again: it says what is wrong with the link or the key.`);
  const document = (await response.json()).nodes?.[source.nodeId]?.document;
  if (!document) throw new Error(`There is no node ${source.nodeId} in that Figma file. Copy the link again with the frame or component selected.`);
  return { ...source, document };
};

const keepLocal = (root) => {
  const path = join(root, IGNORE_FILE);
  if (!existsSync(path)) return;
  const text = readFileSync(path, 'utf8');
  if (!text.split('\n').some((line) => line.trim() === IGNORE_RULE)) writeFileSync(path, `${text.trimEnd()}\n${IGNORE_RULE}\n`);
};

const save = (root, rel, saved) => {
  const lines = outlineOf(saved);
  const path = join(root, savedPath(rel));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(saved)}\n`);
  writeFileSync(path.replace(/\.json$/, '.txt'), `${lines.join('\n')}\n`);
  keepLocal(root);
  return lines;
};

const print = (rel, lines, hasNode = true) => {
  console.log(lines.slice(0, PRINTED_LINES).join('\n'));
  const text = savedPath(rel).replace(/\.json$/, '.txt');
  if (lines.length > PRINTED_LINES) console.log(`… ${lines.length - PRINTED_LINES} more lines. Read the whole outline in ${text}`);
  if (hasNode) console.log(`\nsaved for ${rel}: ${text}. Build the file from this outline: its sizes, gaps, colours and type. A screenshot is only for the final look.`);
};

const main = async () => {
  const [rel, ...rest] = process.argv.slice(2);
  if (rel === '--self-test') return selfTest();
  if (!rel || (!isScreen(rel) && !COMPONENT.test(rel)) || rel.includes('..')) {
    throw new Error('Usage: node figma-node.mjs <components/Name.tsx or Screen.tsx> <figma link>... | --none "<why>"');
  }
  const root = process.cwd();
  if (rest[0] === '--none') {
    if (isScreen(rel)) throw new Error('A screen always has a node in Figma: give the link to its frame.');
    if (!rest[1]?.trim()) throw new Error('Say why the component has no node in Figma: --none "<why>"');
    return print(rel, save(root, rel, { none: rest[1].trim() }), false);
  }
  if (!rest.length) {
    const path = join(root, savedPath(rel));
    if (!existsSync(path)) throw new Error(`No Figma node is saved for ${rel} yet. Run: node figma-node.mjs ${rel} <link to its node in Figma>`);
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    return print(rel, outlineOf(saved), !saved.none);
  }
  const sources = rest.map(nodeIn);
  loadEnv(root, ['FIGMA_ACCESS_TOKEN']);
  print(rel, save(root, rel, { sources: await Promise.all(sources.map(fetchNode)) }));
};

const selfTest = () => {
  assert.deepEqual(nodeIn('https://www.figma.com/design/AbC123/Library?node-id=18-5284&t=x'), {
    link: 'https://www.figma.com/design/AbC123/Library?node-id=18-5284&t=x',
    fileKey: 'AbC123',
    nodeId: '18:5284',
  });
  assert.throws(() => nodeIn('https://www.figma.com/design/AbC123/Library'), /not a node/);
  assert.throws(() => nodeIn('https://example.com/x?node-id=1-2'), /not a link to a Figma file/);

  assert.equal(savedPath('components/forms/Button.tsx'), join('_figma', 'components/forms/Button.json'));
  assert.ok(isScreen('Home.tsx'));
  assert.ok(!isScreen('components/Home.tsx'));

  const button = {
    type: 'COMPONENT',
    name: 'Button',
    absoluteBoundingBox: { x: 100, y: 50, width: 120, height: 40 },
    layoutMode: 'HORIZONTAL',
    itemSpacing: 8,
    paddingLeft: 16,
    paddingRight: 16,
    cornerRadius: 8,
    fills: [{ type: 'SOLID', color: { r: 0, g: 0.4, b: 1, a: 1 } }, { type: 'SOLID', visible: false, color: { r: 1, g: 1, b: 1, a: 1 } }],
    children: [
      { type: 'INSTANCE', name: 'plus', absoluteBoundingBox: { x: 116, y: 62, width: 16, height: 16 }, componentProperties: { 'Size#1:2': { value: '16' } }, children: [{ type: 'VECTOR', name: 'v', children: [{ type: 'VECTOR', name: 'inner' }] }] },
      { type: 'TEXT', name: 'Label', characters: 'Save', absoluteBoundingBox: { x: 140, y: 60, width: 64, height: 20 }, style: { fontFamily: 'Inter', fontSize: 14, lineHeightPx: 20, fontWeight: 600 }, fills: [{ type: 'SOLID', opacity: 0.5, color: { r: 1, g: 1, b: 1, a: 1 } }] },
      { type: 'FRAME', name: 'hidden', visible: false },
    ],
  };
  assert.deepEqual(outline(button), [
    'COMPONENT "Button" | 120x40 at 0,0 | row gap 8 padding 0 16 0 16 | fill #0066ff | radius 8',
    '  INSTANCE "plus" | 16x16 at 16,12 | props Size=16',
    '    VECTOR "v"',
    '  TEXT "Label" | 64x20 at 40,10 | fill #ffffff 50% | text "Save" Inter 14/20 600',
  ]);
  assert.deepEqual(outlineOf({ none: 'layout primitive' }), ['no Figma node: layout primitive']);

  const saved = JSON.stringify({ sources: [{ link: 'l', fileKey: 'k', nodeId: '1:2', document: button }] });
  assert.equal(figmaProblem('components/Button.tsx', saved), null);
  assert.equal(figmaProblem('components/Group.tsx', '{"none":"layout primitive"}'), null);
  assert.match(figmaProblem('Home.tsx', '{"none":"x"}'), /always has a node/);
  assert.match(figmaProblem('Home.tsx', null), /figma-node\.mjs Home\.tsx <link/);
  assert.match(figmaProblem('Home.tsx', '{'), /not valid JSON/);
  assert.match(figmaProblem('Home.tsx', '{"sources":[]}'), /holds no node/);
  console.log('self-test passed');
};

if (isMain(import.meta.url)) {
  main().catch((error) => {
    console.error(error.cause ? `${error.message}: ${error.cause.message}` : error.message);
    process.exit(1);
  });
}
