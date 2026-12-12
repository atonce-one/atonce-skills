import type { ComponentType } from 'react';

export type PropMetaEntry = { label?: string; hidden?: boolean; hideable?: boolean };

export type ComponentEntry = {
    name: string;
    path: string;
    source: string;
    Preview?: ComponentType;
    meta: Record<string, PropMetaEntry>;
};

export type ScreenEntry = {
    name: string;
    path: string;
    source: string;
    Screen: ComponentType;
};

type UnknownModule = Record<string, unknown>;

const componentModules = import.meta.glob('../components/*.tsx', {
    eager: true,
}) as Record<string, UnknownModule>;

const componentSources = import.meta.glob('../components/*.tsx', {
    eager: true,
    query: '?raw',
    import: 'default',
}) as Record<string, string>;

const screenModules = import.meta.glob('../*.tsx', { eager: true }) as Record<string, UnknownModule>;

const screenSources = import.meta.glob('../*.tsx', {
    eager: true,
    query: '?raw',
    import: 'default',
}) as Record<string, string>;

const fileName = (path: string) => path.split('/').pop()?.replace(/\.tsx$/, '') ?? path;

const isComponent = (value: unknown): value is ComponentType =>
    typeof value === 'function' || (typeof value === 'object' && value !== null && '$$typeof' in value);

const metaOf = (module: UnknownModule, name: string) => {
    const key = `${name.charAt(0).toLowerCase()}${name.slice(1)}Meta`;
    const value = module[key];
    return typeof value === 'object' && value !== null
        ? (value as Record<string, PropMetaEntry>)
        : {};
};

export const components: ComponentEntry[] = Object.entries(componentModules)
    .map(([path, module]) => {
        const name = fileName(path);
        const preview = module[`${name}Preview`];

        return {
            name,
            path: path.replace('../', ''),
            source: componentSources[path] ?? '',
            Preview: isComponent(preview) ? preview : undefined,
            meta: metaOf(module, name),
        };
    })
    .filter((entry) => entry.name !== 'types')
    .sort((a, b) => a.name.localeCompare(b.name));

export const screens: ScreenEntry[] = Object.entries(screenModules)
    .map(([path, module]) => {
        const name = fileName(path);
        const screen = module.default ?? module[name];

        return {
            name,
            path: path.replace('../', ''),
            source: screenSources[path] ?? '',
            Screen: isComponent(screen) ? screen : null,
        };
    })
    .filter((entry): entry is ScreenEntry => entry.Screen !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

export { assets } from 'virtual:ds-assets';
