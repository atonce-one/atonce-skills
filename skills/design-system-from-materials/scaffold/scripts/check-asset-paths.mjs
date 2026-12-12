import { readdir, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { namespaceOf } from './project.mjs';

const root = resolve(import.meta.dirname, '..');
const namespace = namespaceOf(root);
const assetsRoot = resolve(root, namespace);
const failures = [];

const isDirectory = async (path) => {
    try {
        return (await stat(path)).isDirectory();
    } catch {
        return false;
    }
};

const collectFiles = async (directory, accept) => {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const path = resolve(directory, entry.name);
        if (entry.isDirectory()) files.push(...await collectFiles(path, accept));
        if (entry.isFile() && accept(path)) files.push(path);
    }

    return files;
};

if (!await isDirectory(assetsRoot)) failures.push(`Missing ${namespace}/ asset directory`);

const sourceExtensions = /\.(?:css|ts|tsx)$/;
const platformSources = [
    ...await collectFiles(resolve(root, 'components'), (path) => sourceExtensions.test(path)),
    ...await collectFiles(resolve(root, 'styles'), (path) => sourceExtensions.test(path)),
    ...(await readdir(root, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && (entry.name.endsWith('.tsx') || entry.name === 'styles.css'))
        .map((entry) => resolve(root, entry.name)),
];

const ASSET_EXTENSION = 'svg|png|jpe?g|webp|gif|avif|woff2?|ttf|otf|mp4|webm|lottie';
const outsideNamespace = new RegExp(`(["'\`])(\\./(?!${namespace}/)[^"'\`\\s)<>]+\\.(?:${ASSET_EXTENSION}))\\1`, 'i');
const namespacePath = new RegExp(`(["'\`])(\\./${namespace}/[^"'\`\\s)<>]+)\\1`, 'g');

for (const sourcePath of platformSources) {
    const source = await readFile(sourcePath, 'utf8');
    const displayPath = sourcePath.slice(root.length + 1);

    if (source.includes('/asset-manager/')) {
        failures.push(`${displayPath}: platform code must use ./${namespace}/ instead of /asset-manager/`);
    }
    if (new RegExp(`(^|[^.])/${namespace}/`, 'm').test(source)) {
        failures.push(`${displayPath}: asset reference must keep the leading ./`);
    }
    const outside = outsideNamespace.exec(source);
    if (outside) {
        failures.push(`${displayPath}: asset path ${outside[2]} is outside the ./${namespace}/ namespace`);
    }

    for (const match of source.matchAll(namespacePath)) {
        if (match[2].includes('${')) continue;
        try {
            await stat(resolve(root, match[2].slice(2)));
        } catch {
            failures.push(`${displayPath}: missing asset ${match[2]}`);
        }
    }
}

const assetFiles = await collectFiles(assetsRoot, () => true).catch(() => []);

if (failures.length > 0) {
    console.error('Asset path contract failed:');
    failures.forEach((failure) => console.error(`- ${failure}`));
    process.exitCode = 1;
} else {
    console.log(`Asset path contract passed: ${assetFiles.length} files under ${namespace}/.`);
}
