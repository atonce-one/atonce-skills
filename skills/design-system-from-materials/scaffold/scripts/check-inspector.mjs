import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { namespaceOf } from './project.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configPath = resolve(root, 'tsconfig.json');
const configFile = ts.readConfigFile(configPath, ts.sys.readFile);

if (configFile.error) {
    throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'));
}

const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, root);
const program = ts.createProgram(parsed.fileNames, parsed.options);
const checker = program.getTypeChecker();
const failures = [];
const results = [];

const unwrap = (expression) => {
    if (ts.isSatisfiesExpression(expression) || ts.isAsExpression(expression)) {
        return unwrap(expression.expression);
    }
    return expression;
};

const metaFor = (sourceFile, componentName) => {
    const expectedName = `${componentName[0].toLowerCase()}${componentName.slice(1)}Meta`;
    const declaration = sourceFile.statements
        .filter(ts.isVariableStatement)
        .flatMap((statement) => statement.declarationList.declarations)
        .find((entry) => ts.isIdentifier(entry.name) && entry.name.text === expectedName);

    if (!declaration?.initializer) return new Map();
    const initializer = unwrap(declaration.initializer);
    if (!ts.isObjectLiteralExpression(initializer)) return new Map();

    return new Map(
        initializer.properties
            .filter(ts.isPropertyAssignment)
            .map((property) => {
                const name = property.name.getText(sourceFile).replaceAll(/['"]/g, '');
                const value = unwrap(property.initializer);
                const hidden = ts.isObjectLiteralExpression(value)
                    ? value.properties.some(
                          (entry) =>
                              ts.isPropertyAssignment(entry) &&
                              entry.name.getText(sourceFile) === 'hidden' &&
                              entry.initializer.kind === ts.SyntaxKind.TrueKeyword,
                      )
                    : false;
                return [name, { hidden }];
            }),
    );
};

const withoutNullish = (type) => {
    if (!type.isUnion()) return type;
    const members = type.types.filter(
        (member) =>
            !(member.flags & ts.TypeFlags.Undefined) && !(member.flags & ts.TypeFlags.Null),
    );
    return members.length === 1 ? members[0] : checker.getUnionType(members);
};

const controlFor = (input, node) => {
    const sourceName = ts.isTypeReferenceNode(node) ? node.typeName.getText() : '';
    const sourceSpecial = {
        Text: 'text',
        TextValue: 'text',
        Multiline: 'textarea',
        Color: 'color',
        DateString: 'date',
        ImagePath: 'image',
        IconAssetPath: 'text',
        Range: 'number',
    };
    if (sourceSpecial[sourceName]) return sourceSpecial[sourceName];

    const type = withoutNullish(input);
    const alias = type.aliasSymbol?.getName();
    const special = {
        Text: 'text',
        Multiline: 'textarea',
        Color: 'color',
        DateString: 'date',
        ImagePath: 'image',
        IconAssetPath: 'text',
        Range: 'number',
    };

    if (alias && special[alias]) return special[alias];
    if (type.getCallSignatures().length > 0) return null;
    if (checker.isArrayType(type)) return 'list';
    if (type.flags & ts.TypeFlags.BooleanLike) return 'switch';
    if (type.flags & ts.TypeFlags.NumberLike) return 'number';
    if (type.isUnion()) {
        const finite = type.types.every(
            (member) =>
                Boolean(member.flags & ts.TypeFlags.StringLiteral) ||
                Boolean(member.flags & ts.TypeFlags.NumberLiteral) ||
                Boolean(member.flags & ts.TypeFlags.BooleanLiteral),
        );
        return finite ? 'select' : null;
    }
    if (type.flags & ts.TypeFlags.StringLiteral) return 'select';
    return null;
};

for (const sourceFile of program.getSourceFiles()) {
    if (!sourceFile.fileName.startsWith(resolve(root, 'components'))) continue;
    if (!sourceFile.fileName.endsWith('.tsx')) continue;

    const componentName = basename(sourceFile.fileName, '.tsx');
    const propsName = `${componentName}Props`;
    const declaration = sourceFile.statements.find(
        (statement) => ts.isTypeAliasDeclaration(statement) && statement.name.text === propsName,
    );

    if (!declaration || !ts.isTypeLiteralNode(declaration.type)) {
        failures.push(`${componentName}: expected local type ${propsName} = { ... }`);
        continue;
    }

    const meta = metaFor(sourceFile, componentName);
    for (const member of declaration.type.members) {
        if (!ts.isPropertySignature(member) || !member.type || !member.name) continue;
        const name = member.name.getText(sourceFile).replaceAll(/['"]/g, '');
        const type = checker.getTypeFromTypeNode(member.type);
        const control = controlFor(type, member.type);
        const hidden = meta.get(name)?.hidden ?? false;

        if (!control && !hidden) {
            failures.push(
                `${componentName}.${name}: unsupported inspector type ${member.type.getText(sourceFile)} must be hidden`,
            );
        }
        results.push(`${componentName}.${name}: ${hidden ? 'hidden' : control}`);
    }
}

// Every icon family folder under <namespace>/icons/ needs one IconAssetPath fixture on Showcase,
// named <family>Icon in camelCase, so the inspector's icon control is exercised for each family.
const iconsRoot = resolve(root, namespaceOf(root), 'icons');
const families = existsSync(iconsRoot)
    ? readdirSync(iconsRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
    : [];
const camelCase = (name) => name.replace(/[-_ ]+(.)/g, (_, letter) => letter.toUpperCase()).replace(/^./, (letter) => letter.toLowerCase());
const showcase = readFileSync(resolve(root, 'components/Showcase.tsx'), 'utf8');
for (const family of families) {
    const fixture = `${camelCase(family)}Icon?: IconAssetPath`;
    if (!showcase.includes(fixture)) failures.push(`Showcase: missing fixture ${fixture} for icons/${family}/`);
}

if (!results.includes('Icon.size: select')) {
    failures.push('Icon.size: numeric IconSize union must resolve to a select');
}
if (!results.includes('Icon.name: text')) {
    failures.push('Icon.name: IconAssetPath must remain editable as text until the Builder adds a grouped picker');
}

if (failures.length > 0) {
    console.error('Inspector contract failed:');
    failures.forEach((failure) => console.error(`- ${failure}`));
    process.exitCode = 1;
} else {
    console.log(`Inspector contract passed: ${results.length} props checked.`);
}
