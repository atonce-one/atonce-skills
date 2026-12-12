import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const componentsDirectory = resolve(root, 'components');
const failures = [];
let checked = 0;
const spacingProps = [
    'marginTop',
    'marginBottom',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
];
const spacingUnion = "'0' \\| '2' \\| '4' \\| '6' \\| '8' \\| '10' \\| '12' \\| '14' \\| '16' \\| '20' \\| '24' \\| '28' \\| '32'";

for (const filename of readdirSync(componentsDirectory).filter((entry) => entry.endsWith('.tsx')).sort()) {
    const componentName = filename.slice(0, -4);
    const exportPrefix = `${componentName[0].toLowerCase()}${componentName.slice(1)}`;
    const source = readFileSync(resolve(componentsDirectory, filename), 'utf8');
    const labelsMatch = /@labels\s+([^\n*]+)/.exec(source);
    const labels = (labelsMatch?.[1] ?? '').split(',').map((label) => label.trim());
    if (!labels.includes('section')) continue;

    checked += 1;
    if (!labels.includes('core') && !componentName.endsWith('Section')) {
        failures.push(`${filename}: a generated product section name must end in Section`);
    }
    const geometryProps = [
        'fullWidth',
        'boxEnabled',
        'paddingEnabled',
        'paddingTop',
        'paddingRight',
        'paddingBottom',
        'paddingLeft',
        'marginTop',
        'marginBottom',
    ];
    if (!labels.includes('core') && /<Section\b/.test(source)) {
        for (const prop of geometryProps) {
            if (!new RegExp(`\\b${prop}\\?:`).test(source)) {
                failures.push(`${filename}: a product section with Section must declare ${prop}`);
            }
            if (!new RegExp(`${prop}=\\{[^}]*\\.${prop}\\}`).test(source)) {
                failures.push(`${filename}: a product section with Section must forward ${prop}`);
            }
        }
    }
    if (/\btype\s+\w*SectionProps\s*=\s*\{/.test(source)) {
        for (const prop of spacingProps) {
            if (!new RegExp(`\\b${prop}\\?:\\s*${spacingUnion}`).test(source)) {
                failures.push(`${filename}: ${prop} must use the direct inspector-visible spacing union`);
            }
        }
        const spacingControlOrder = [
            'paddingEnabled',
            'paddingTop',
            'paddingRight',
            'paddingBottom',
            'paddingLeft',
            'marginTop',
            'marginBottom',
        ];
        const positions = spacingControlOrder.map((prop) => source.indexOf(`${prop}?:`));
        if (positions.some((position, index) => index > 0 && position < positions[index - 1])) {
            failures.push(`${filename}: padding controls must precede the final margin controls`);
        }
    }
    const topComment = source.startsWith('/**') ? source.slice(0, source.indexOf('*/') + 2) : '';
    const description = topComment
        .split('\n')
        .map((line) => line.replace(/^\s*\/\*\*?\s?/, '').replace(/^\s*\*\s?/, '').replace(/\s*\*\/\s*$/, '').trim())
        .find((line) => line && !line.startsWith('@'));

    if (!topComment || !description) {
        failures.push(`${filename}: a section needs a top doc comment describing its product meaning`);
    }
    if (!/@labels[^\n]*\bsection\b/.test(topComment)) {
        failures.push(`${filename}: the top doc comment needs the section label`);
    }
    if (!new RegExp(`^const Preview =`, 'm').test(source)) {
        failures.push(`${filename}: a section needs Preview`);
    }
    if (!new RegExp(`^export \\{ Preview as ${componentName}Preview \\};`, 'm').test(source)) {
        failures.push(`${filename}: a section needs the ${componentName}Preview export`);
    }

    const variants = new RegExp(
        `export const ${exportPrefix}Variants = \\[([\\s\\S]*?)\\n\\] satisfies ComponentVariants;`,
    ).exec(source);
    if (!variants) {
        failures.push(`${filename}: a section needs ${exportPrefix}Variants`);
    } else if (!/\{\s*name:\s*['"]/.test(variants[1])) {
        failures.push(`${filename}: ${exportPrefix}Variants needs at least one variant`);
    } else if (!labels.includes('core') && /<Section\b/.test(source)) {
        const variantLines = variants[1].split('\n').filter((line) => /\{\s*name:\s*['"]/.test(line));
        for (const [index, line] of variantLines.entries()) {
            for (const prop of geometryProps) {
                if (!new RegExp(`\\b${prop}(?:=|\\s|>)`).test(line)) {
                    failures.push(`${filename}: Variant ${index + 1} must write ${prop} literally`);
                }
            }
        }
    }
}

if (failures.length > 0) {
    console.error('Section contract check failed:');
    failures.forEach((failure) => console.error(`- ${failure}`));
    process.exitCode = 1;
} else {
    console.log(`Section contract passed: ${checked} section components checked.`);
}
