import { readFile, readdir } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { namespaceOf } from '../project.mjs';

const root = resolve(import.meta.dirname, '../..');
const namespace = namespaceOf(root);
const iconsRoot = resolve(root, namespace, 'icons');
const failures = [];

const collectFiles = async (directory) => {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const path = resolve(directory, entry.name);
        if (entry.isDirectory()) files.push(...await collectFiles(path));
        if (entry.isFile()) files.push(path);
    }

    return files;
};

const checkSvg = (svg, path) => {
    if (!/^<svg\b[\s\S]*<\/svg>\s*$/i.test(svg) || !/\bviewBox=["'][^"']+["']/i.test(svg)) {
        failures.push(`${path}: invalid SVG document or missing viewBox`);
    }
    if (/<(?:script|iframe|object|embed)\b/i.test(svg) || /\son[a-z]+=/i.test(svg)) {
        failures.push(`${path}: unsafe SVG content`);
    }
    if (/\b(?:href|xlink:href)=["'](?:https?:|\/\/)/i.test(svg)) {
        failures.push(`${path}: external SVG reference`);
    }
};

const files = await collectFiles(iconsRoot).catch(() => []);
const pathsByCaseFoldedName = new Map();
let svgCount = 0;

for (const file of files) {
    const path = relative(iconsRoot, file).replaceAll('\\', '/');
    const caseFoldedPath = path.toLocaleLowerCase('en-US');
    const collision = pathsByCaseFoldedName.get(caseFoldedPath);
    if (collision) failures.push(`${path}: case-insensitive path collision with ${collision}`);
    pathsByCaseFoldedName.set(caseFoldedPath, path);

    if (file.toLocaleLowerCase('en-US').endsWith('.svg')) {
        svgCount += 1;
        checkSvg(await readFile(file, 'utf8'), path);
    }
}

if (failures.length > 0) {
    console.error('Icon asset contract failed:');
    failures.forEach((failure) => console.error(`- ${failure}`));
    process.exitCode = 1;
} else {
    console.log(`Icon asset contract passed: ${files.length} assets (${svgCount} SVG) under ${namespace}/icons/.`);
}
