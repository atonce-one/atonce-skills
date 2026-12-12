export type PropInfo = {
    name: string;
    type: string;
    optional: boolean;
    label?: string;
    hidden?: boolean;
    hideable?: boolean;
};

export type ComponentDoc = {
    description: string;
    labels: string[];
};

const blockAfter = (source: string, opening: number) => {
    let depth = 0;

    for (let index = opening; index < source.length; index += 1) {
        if (source[index] === '{') depth += 1;
        if (source[index] === '}') {
            depth -= 1;
            if (depth === 0) return source.slice(opening + 1, index);
        }
    }

    return '';
};

const splitTopLevelEntries = (block: string) => {
    const entries: string[] = [];
    let depth = 0;
    let current = '';

    for (const character of block) {
        if (character === '{' || character === '(' || character === '[') depth += 1;
        if (character === '}' || character === ')' || character === ']') depth -= 1;

        if ((character === ';' || character === ',') && depth === 0) {
            entries.push(current);
            current = '';
            continue;
        }

        current += character;
    }

    entries.push(current);

    return entries.map((entry) => entry.trim()).filter(Boolean);
};

export const readDoc = (source: string): ComponentDoc => {
    const comment = source.match(/^\s*\/\*\*([\s\S]*?)\*\//);
    if (!comment) return { description: '', labels: [] };

    const lines = comment[1]
        .split('\n')
        .map((line) => line.replace(/^\s*\* ?/, '').trimEnd());

    const labelsLine = lines.find((line) => line.trim().startsWith('@labels'));
    const headingIndex = lines.findIndex((line) => line.trim().startsWith('###'));
    const description = (headingIndex === -1 ? lines : lines.slice(0, headingIndex))
        .filter((line) => !line.trim().startsWith('@'))
        .join('\n')
        .trim();

    return {
        description,
        labels: labelsLine
            ? labelsLine
                  .replace('@labels', '')
                  .split(',')
                  .map((label) => label.trim())
                  .filter(Boolean)
            : [],
    };
};

export const readProps = (source: string, componentName: string, meta: Record<string, { label?: string; hidden?: boolean; hideable?: boolean }>): PropInfo[] => {
    const declaration = source.indexOf(`type ${componentName}Props = {`);
    if (declaration === -1) return [];

    const block = blockAfter(source, source.indexOf('{', declaration));

    return splitTopLevelEntries(block)
        .map((entry) => entry.replace(/\/\/.*$/gm, '').trim())
        .filter((entry) => entry.includes(':'))
        .map((entry) => {
            const separator = entry.indexOf(':');
            const rawName = entry.slice(0, separator).trim();
            const name = rawName.replace(/\?$/, '');

            return {
                name,
                type: entry
                    .slice(separator + 1)
                    .replace(/\s+/g, ' ')
                    .trim(),
                optional: rawName.endsWith('?'),
                label: meta[name]?.label,
                hidden: meta[name]?.hidden,
                hideable: meta[name]?.hideable,
            };
        });
};
