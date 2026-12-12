import { useState } from 'react';
import resolutions from '../resolutions.json';
import themeSource from '../styles/theme.css?raw';
import themes from '../themes.json';
import { InfoPanel } from './info-panel';
import { readProps } from './component-info';
import { assets, components, screens } from './registry';

type Tab = 'components' | 'screens' | 'assets' | 'tokens';

type VisualToken = {
    name: string;
    kind: 'color' | 'gradient';
    lightValue: string;
    darkValue: string;
};

const TAB_LABEL: Record<Tab, string> = {
    components: 'Components',
    screens: 'Screens',
    assets: 'Assets',
    tokens: 'Tokens',
};

const ZOOM_OPTIONS = [1, 0.75, 0.5];
const TOKEN_DECLARATION_PATTERN = /^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/gm;

const enabledResolutions = resolutions.resolutions.filter((resolution) => resolution.enabled);
const enabledThemes = themes.themes.filter((theme) => theme.enabled);

const blockContents = (source: string, marker: string) => {
    const markerIndex = source.indexOf(marker);
    const openingBraceIndex = source.indexOf('{', markerIndex);
    if (markerIndex < 0 || openingBraceIndex < 0) return '';

    let depth = 1;
    for (let index = openingBraceIndex + 1; index < source.length; index += 1) {
        if (source[index] === '{') depth += 1;
        if (source[index] === '}') depth -= 1;
        if (depth === 0) return source.slice(openingBraceIndex + 1, index);
    }

    return '';
};

const declarationsFrom = (source: string) =>
    new Map(
        Array.from(source.matchAll(TOKEN_DECLARATION_PATTERN), (match) => [
            match[1],
            match[2].trim(),
        ]),
    );

const resolveTokenValue = (
    name: string,
    declarations: Map<string, string>,
    resolving = new Set<string>(),
): string => {
    const value = declarations.get(name) ?? 'transparent';
    if (resolving.has(name)) return value;

    const nextResolving = new Set(resolving).add(name);
    return value.replace(/var\((--[a-z0-9-]+)\)/g, (reference, referencedName: string) =>
        declarations.has(referencedName)
            ? resolveTokenValue(referencedName, declarations, nextResolving)
            : reference,
    );
};

const baseTokenDeclarations = declarationsFrom(blockContents(themeSource, '@theme'));
const darkTokenDeclarations = new Map([
    ...baseTokenDeclarations,
    ...declarationsFrom(blockContents(themeSource, '[data-theme="dark"]')),
]);
const visualTokenNames = Array.from(baseTokenDeclarations.keys()).filter(
    (name) => name.startsWith('--color-') || name.startsWith('--background-image-'),
);
const visualTokens: VisualToken[] = visualTokenNames.map((name) => ({
    name,
    kind: name.startsWith('--background-image-') ? 'gradient' : 'color',
    lightValue: resolveTokenValue(name, baseTokenDeclarations),
    darkValue: resolveTokenValue(name, darkTokenDeclarations),
}));

const tokenElementId = (name: string) => `token-${name.replace(/^--/, '')}`;

const propsLabel = (count: number) => `${count} ${count === 1 ? 'prop' : 'props'}`;

const tabFromHash = () => {
    const value = window.location.hash.replace('#', '');

    return value === 'screens' || value === 'assets' || value === 'tokens' || value === 'components'
        ? value
        : 'components';
};

const AssetPreview = (props: { path: string }) => {
    if (/\.(?:woff2?|ttf|otf)$/.test(props.path)) {
        return <span style={{ fontSize: 24 }}>Aa</span>;
    }
    return <img src={props.path} alt={props.path} />;
};

export const App = () => {
    const [tab, setTab] = useState<Tab>(tabFromHash);
    const [componentName, setComponentName] = useState(components[0]?.name ?? '');
    const [screenName, setScreenName] = useState(screens[0]?.name ?? '');
    const [resolutionId, setResolutionId] = useState(enabledResolutions[0]?.id ?? '');
    const [themeId, setThemeId] = useState(themes.default);
    const [zoom, setZoom] = useState(1);
    const [copiedAsset, setCopiedAsset] = useState('');
    const [tokenName, setTokenName] = useState(visualTokens[0]?.name ?? '');

    const component = components.find((entry) => entry.name === componentName);
    const screen = screens.find((entry) => entry.name === screenName);
    const resolution =
        enabledResolutions.find((entry) => entry.id === resolutionId) ?? enabledResolutions[0];
    const theme = enabledThemes.find((entry) => entry.id === themeId) ?? enabledThemes[0];

    const items = (() => {
        if (tab === 'components') {
            return components.map((entry) => ({
                id: entry.name,
                title: entry.name,
                note: entry.Preview
                    ? propsLabel(readProps(entry.source, entry.name, entry.meta).length)
                    : 'no preview',
            }));
        }
        if (tab === 'screens') {
            return screens.map((entry) => ({ id: entry.name, title: entry.name, note: entry.path }));
        }
        if (tab === 'assets') {
            return assets.map((path) => ({
                id: path,
                title: path.split('/').pop() ?? path,
                note: path,
            }));
        }
        return visualTokens.map((token) => ({ id: token.name, title: token.name, note: '' }));
    })();

    const activeId =
        tab === 'components'
            ? componentName
            : tab === 'screens'
              ? screenName
              : tab === 'tokens'
                ? tokenName
                : '';

    const selectItem = (id: string) => {
        if (tab === 'components') setComponentName(id);
        if (tab === 'screens') setScreenName(id);
        if (tab === 'assets') copyPath(id);
        if (tab === 'tokens') {
            setTokenName(id);
            document.getElementById(tokenElementId(id))?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
                inline: 'nearest',
            });
        }
    };

    const copyPath = (path: string) => {
        navigator.clipboard.writeText(path).then(() => setCopiedAsset(path));
    };

    const showInfo = (tab === 'components' && component) || (tab === 'screens' && screen);

    return (
        <div className="dev-layout">
            <nav className="dev-sidebar">
                <div className="dev-tabs">
                    {(Object.keys(TAB_LABEL) as Tab[]).map((name) => (
                        <button
                            key={name}
                            type="button"
                            className="dev-tab"
                            data-active={tab === name}
                            onClick={() => {
                                window.location.hash = name;
                                setTab(name);
                            }}
                        >
                            {TAB_LABEL[name]}
                        </button>
                    ))}
                </div>

                <div className="dev-list">
                    {items.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            className={
                                tab === 'tokens'
                                    ? 'dev-list-item dev-list-item-single-line'
                                    : 'dev-list-item'
                            }
                            data-active={item.id === activeId}
                            onClick={() => selectItem(item.id)}
                            title={tab === 'tokens' ? item.title : undefined}
                        >
                            {item.title}
                            {item.note ? <span className="dev-list-note">{item.note}</span> : null}
                        </button>
                    ))}
                </div>
            </nav>

            <main
                className="dev-main"
                data-token-theme={tab === 'tokens' ? (theme?.id ?? 'light') : undefined}
            >
                <div className="dev-toolbar">
                    <h1>
                        {tab === 'components' ? component?.name : null}
                        {tab === 'screens' ? screen?.name : null}
                        {tab === 'assets' ? `Assets (${assets.length})` : null}
                        {tab === 'tokens' ? `Tokens (${visualTokens.length})` : null}
                    </h1>

                    {(tab === 'screens' || tab === 'components') && resolution ? (
                        <>
                            <select
                                value={resolution.id}
                                onChange={(event) => setResolutionId(event.target.value)}
                            >
                                {enabledResolutions.map((entry) => (
                                    <option key={entry.id} value={entry.id}>
                                        {entry.name} — {entry.width}×{entry.height}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={theme?.id ?? ''}
                                onChange={(event) => setThemeId(event.target.value)}
                            >
                                {enabledThemes.map((entry) => (
                                    <option key={entry.id} value={entry.id}>
                                        {entry.name}
                                    </option>
                                ))}
                            </select>
                            <span>
                                appearance: {resolution.appearance}
                            </span>
                            {tab === 'screens' ? (
                            <select
                                value={zoom}
                                onChange={(event) => setZoom(Number(event.target.value))}
                            >
                                {ZOOM_OPTIONS.map((value) => (
                                    <option key={value} value={value}>
                                        {Math.round(value * 100)}%
                                    </option>
                                ))}
                            </select>
                            ) : null}
                        </>
                    ) : null}

                    {tab === 'tokens' ? (
                        <select
                            aria-label="Token theme"
                            value={theme?.id ?? ''}
                            onChange={(event) => setThemeId(event.target.value)}
                        >
                            {enabledThemes.map((entry) => (
                                <option key={entry.id} value={entry.id}>
                                    {entry.name}
                                </option>
                            ))}
                        </select>
                    ) : null}

                    {tab === 'assets' && copiedAsset ? <span>Copied: {copiedAsset}</span> : null}
                </div>

                <div className="dev-body" data-with-info={Boolean(showInfo)}>
                    <div className="dev-stage">
                        {tab === 'components' && resolution ? (
                            component?.Preview ? (
                                <div
                                    className="dev-canvas"
                                    data-theme={theme?.id ?? 'light'}
                                    data-appearance={resolution.appearance}
                                    style={{
                                        width: resolution.width,
                                        height: resolution.height,
                                    }}
                                >
                                    <component.Preview />
                                </div>
                            ) : (
                                <div className="dev-empty">
                                    The component has no {componentName}Preview export
                                </div>
                            )
                        ) : null}

                        {tab === 'screens' && screen && resolution ? (
                            <div
                                className="dev-screen-frame"
                                data-theme={theme?.id ?? 'light'}
                                data-appearance={resolution.appearance}
                                style={{
                                    width: resolution.width * zoom,
                                    height: resolution.height * zoom,
                                }}
                            >
                                <div
                                    style={{
                                        width: resolution.width,
                                        height: resolution.height,
                                        transform: `scale(${zoom})`,
                                        transformOrigin: 'top left',
                                    }}
                                >
                                    <screen.Screen />
                                </div>
                            </div>
                        ) : null}

                        {tab === 'assets' ? (
                            <div className="dev-assets">
                                {assets.map((path) => (
                                    <div key={path} className="dev-asset">
                                        <div className="dev-asset-preview">
                                            <AssetPreview path={path} />
                                        </div>
                                        <button
                                            type="button"
                                            className="dev-asset-path"
                                            onClick={() => copyPath(path)}
                                        >
                                            {path}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : null}

                        {tab === 'tokens' ? (
                            <div className="dev-tokens" data-theme={theme?.id ?? 'light'}>
                                {visualTokens.map((token) => (
                                    <div
                                        key={token.name}
                                        id={tokenElementId(token.name)}
                                        className="dev-token"
                                        data-selected={token.name === tokenName}
                                    >
                                        <div
                                            className="dev-token-preview"
                                            style={
                                                token.kind === 'gradient'
                                                    ? {
                                                          backgroundImage:
                                                              theme?.id === 'dark'
                                                                  ? token.darkValue
                                                                  : token.lightValue,
                                                      }
                                                    : {
                                                          backgroundColor:
                                                              theme?.id === 'dark'
                                                                  ? token.darkValue
                                                                  : token.lightValue,
                                                      }
                                            }
                                        />
                                        <div className="dev-token-name">{token.name}</div>
                                    </div>
                                ))}
                            </div>
                        ) : null}
                    </div>

                    {tab === 'components' && component ? (
                        <InfoPanel
                            name={component.name}
                            path={component.path}
                            source={component.source}
                            meta={component.meta}
                            showProps
                        />
                    ) : null}

                    {tab === 'screens' && screen ? (
                        <InfoPanel
                            name={screen.name}
                            path={screen.path}
                            source={screen.source}
                            meta={{}}
                            showProps={false}
                        />
                    ) : null}
                </div>
            </main>
        </div>
    );
};
