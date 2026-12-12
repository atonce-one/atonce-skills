import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const componentsDirectory = resolve(root, 'components');
const failures = [];
const coreSectionComponents = new Set(['Section']);

for (const filename of readdirSync(componentsDirectory).filter((entry) => entry.endsWith('.tsx')).sort()) {
    const componentName = filename.slice(0, -4);
    const source = readFileSync(resolve(componentsDirectory, filename), 'utf8');
    const labelsMatch = /@labels\s+([^\n*]+)/.exec(source);
    const labels = (labelsMatch?.[1] ?? '')
        .split(',')
        .map((label) => label.trim())
        .filter(Boolean);

    if (!labelsMatch) {
        failures.push(`${filename}: missing @labels`);
        continue;
    }

    if (componentName === 'Showcase') {
        if (!labels.includes('tooling') || labels.includes('core')) {
            failures.push(`${filename}: Showcase must be tooling and must not be core`);
        }
        continue;
    }

    if (coreSectionComponents.has(componentName)) {
        if (!labels.includes('core') || !labels.includes('section')) {
            failures.push(`${filename}: a Section primitive needs both core and section labels`);
        }
        if (labels.length < 3) {
            failures.push(`${filename}: a Section primitive needs at least one grouping label`);
        }
        if (labels.includes('subcomponent')) {
            failures.push(`${filename}: the complete Section component must not be a subcomponent`);
        }
        continue;
    }

    if (labels.includes('section')) {
        if (labels.includes('core')) {
            failures.push(`${filename}: a generated product section must not use the core label`);
        }
        if (labels.length < 2) {
            failures.push(`${filename}: a generated product section needs at least one domain/group label`);
        }
        continue;
    }

    if (!labels.includes('core')) {
        failures.push(`${filename}: a design-system component needs the core label`);
    } else if (labels.length < 2) {
        failures.push(`${filename}: a design-system component needs at least one grouping label`);
    }
}

if (failures.length > 0) {
    console.error('Component label check failed:');
    failures.forEach((failure) => console.error(`- ${failure}`));
    process.exitCode = 1;
} else {
    console.log('Component label check passed.');
}
