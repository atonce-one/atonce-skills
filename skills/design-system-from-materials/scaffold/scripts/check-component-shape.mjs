import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const componentsDirectory = resolve(root, 'components');
const failures = [];
let checked = 0;

const positionOf = (source, pattern) => source.search(pattern);

for (const filename of readdirSync(componentsDirectory).filter((entry) => entry.endsWith('.tsx')).sort()) {
    const componentName = filename.slice(0, -4);
    const exportPrefix = `${componentName[0].toLowerCase()}${componentName.slice(1)}`;
    const source = readFileSync(resolve(componentsDirectory, filename), 'utf8');
    const sections = [
        ['component implementation', positionOf(source, new RegExp(`const ${componentName} =`))],
        ['Preview', positionOf(source, /^const Preview =/m)],
        ['Meta', positionOf(source, new RegExp(`^export const ${exportPrefix}Meta =`, 'm'))],
        ['Variants', positionOf(source, new RegExp(`^export const ${exportPrefix}Variants =`, 'm'))],
        ['component export', positionOf(source, new RegExp(`^export \\{ ${componentName} \\};`, 'm'))],
        ['Preview export', positionOf(source, new RegExp(`^export \\{ Preview as ${componentName}Preview \\};`, 'm'))],
    ].filter(([, position]) => position >= 0);

    const required = ['component implementation', 'component export'];
    for (const section of required) {
        if (!sections.some(([name]) => name === section)) {
            failures.push(`${filename}: missing ${section}`);
        }
    }

    for (let index = 1; index < sections.length; index += 1) {
        const [previousName, previousPosition] = sections[index - 1];
        const [name, position] = sections[index];
        if (position < previousPosition) {
            failures.push(`${filename}: ${name} must follow ${previousName}`);
        }
    }
    checked += 1;
}

if (failures.length > 0) {
    console.error('Component shape check failed:');
    failures.forEach((failure) => console.error(`- ${failure}`));
    process.exitCode = 1;
} else {
    console.log(`Component shape check passed: ${checked} components checked.`);
}
