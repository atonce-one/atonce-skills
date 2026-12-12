import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The platform copies each Variants element into another screen, so entries may only contain
// literal values: no local variables, handlers, function calls or locally defined components.
const root = resolve(import.meta.dirname, '..');
const componentsDirectory = resolve(root, 'components');
const failures = [];
let checked = 0;

const KEYWORDS = new Set(['true', 'false', 'null', 'undefined']);

const closingBrace = (text, open) => {
    let depth = 0;
    for (let index = open; index < text.length; index += 1) {
        if (text[index] === '{') depth += 1;
        if (text[index] === '}') {
            depth -= 1;
            if (depth === 0) return index;
        }
    }
    return -1;
};

const withoutStrings = (text) => text.replace(/'(?:\\.|[^'])*'|"(?:\\.|[^"])*"|`(?:\\.|[^`])*`/g, "''");

const importedNames = (source) => {
    const names = new Set();
    for (const [, group] of source.matchAll(/import \{([^}]*)\} from/g)) {
        for (const part of group.split(',')) {
            const name = part.trim().split(/\s+as\s+/).pop();
            if (name) names.add(name.replace(/^type\s+/, ''));
        }
    }
    return names;
};

for (const filename of readdirSync(componentsDirectory).filter((entry) => entry.endsWith('.tsx')).sort()) {
    const source = readFileSync(resolve(componentsDirectory, filename), 'utf8');
    const match = /export const \w+Variants = \[([\s\S]*?)\n\] satisfies ComponentVariants;/.exec(source);
    if (!match) continue;

    const block = match[1];
    const startLine = source.slice(0, match.index).split('\n').length;
    const lineOf = (offset) => startLine + block.slice(0, offset).split('\n').length - 1;
    const exported = new Set([...source.matchAll(/^export \{ (\w+)/gm)].map(([, name]) => name));
    const allowedTags = new Set([...importedNames(source), ...exported]);

    for (const tag of new Set([...block.matchAll(/<([A-Z]\w*)/g)].map(([, name]) => name))) {
        if (!allowedTags.has(tag)) failures.push(`${filename}: Variants use the local component <${tag}>`);
    }

    for (let offset = block.indexOf('{', 0); offset >= 0; offset = block.indexOf('{', offset + 1)) {
        const previous = block.slice(0, offset).trimEnd().slice(-1);
        if (previous !== '=' && previous !== '>') continue;
        const end = closingBrace(block, offset);
        const expression = withoutStrings(block.slice(offset + 1, end)).replace(/\b[\w$]+\s*:/g, ':');
        const identifiers = (expression.match(/[A-Za-z_$][\w$]*/g) ?? []).filter((name) => !KEYWORDS.has(name));
        if (identifiers.length > 0 || expression.includes('=>') || expression.includes('(') || expression.includes('...')) {
            failures.push(`${filename}:${lineOf(offset)} Variants must use literal values (found "${block.slice(offset + 1, end).trim().slice(0, 40)}")`);
        }
        offset = end;
    }
    checked += 1;
}

if (failures.length > 0) {
    console.error('Variants literal check failed:');
    failures.forEach((failure) => console.error(`- ${failure}`));
    process.exitCode = 1;
} else {
    console.log(`Variants literal check passed: ${checked} components checked.`);
}
