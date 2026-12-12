import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const inputPath = resolve(root, 'styles/source.css');
const input = await readFile(inputPath, 'utf8');
const dependencies = new Set();
const compiler = await compile(input, {
    base: dirname(inputPath),
    from: inputPath,
    onDependency: (path) => dependencies.add(path),
    shouldRewriteUrls: false,
});
const sources = compiler.root === 'none'
    ? compiler.sources
    : [
          ...(compiler.root === null
              ? [{ base: root, pattern: '**/*', negated: false }]
              : [{ ...compiler.root, negated: false }]),
          ...compiler.sources,
      ];
const scanner = new Scanner({ sources });
const candidates = scanner.scan();
const css = compiler.build(candidates);

await writeFile(resolve(root, 'styles/build.css'), css);
console.log(`Generated styles/build.css (${candidates.length} candidates, ${dependencies.size} dependencies).`);
