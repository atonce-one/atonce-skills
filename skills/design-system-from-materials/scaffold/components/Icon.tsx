/**
 * Renders an icon from its complete ./<asset-namespace>/icons/... asset path.
 *
 * Recolourable SVGs opt in through currentColor. Other assets keep their authored colours and
 * render as images; folder names do not control rendering.
 *
 * @labels core, base, media
 */
import { useEffect, useState } from 'react';
import type { IconAssetPath, IconName, IconSize, IconTone } from './icon-types';
import type { PropMeta, Text } from './types';

type IconProps = {
    name: IconAssetPath;
    size?: IconSize;
    tone?: IconTone;
    ariaLabel?: Text;
};

const SIZE_CLASS: Record<IconSize, string> = {
    12: 'size-3',
    16: 'size-4',
    20: 'size-5',
    24: 'size-6',
    32: 'size-8',
    40: 'size-10',
};

const TONE_CLASS: Record<IconTone, string> = {
    default: 'text-text-default',
    light: 'text-text-light',
    action: 'text-text-action',
    success: 'text-text-success',
    warning: 'text-text-warning',
    danger: 'text-text-danger',
    contrast: 'text-text-contrast',
    inherit: 'text-inherit',
};

type LoadedIcon =
    | {
        renderMode: 'inline';
        viewBox: string;
        width?: string;
        height?: string;
        body: string;
    }
    | { renderMode: 'image'; width?: string; height?: string };

const iconCache = new Map<string, LoadedIcon>();
const iconRequests = new Map<string, Promise<LoadedIcon>>();

const parseIcon = (source: string, asset: string): LoadedIcon => {
    const document = new DOMParser().parseFromString(source, 'image/svg+xml');
    const svg = document.documentElement;
    if (svg.tagName.toLowerCase() !== 'svg' || document.querySelector('parsererror')) {
        throw new Error(`Invalid SVG icon: ${asset}`);
    }

    const unsafeElement = svg.querySelector('script, foreignObject, iframe, object, embed');
    const unsafeAttribute = [svg, ...svg.querySelectorAll('*')].some((element) =>
        element.getAttributeNames().some((attribute) => {
            const value = element.getAttribute(attribute) ?? '';
            return attribute.toLowerCase().startsWith('on')
                || ((attribute === 'href' || attribute === 'xlink:href') && /^(?:https?:)?\/\//i.test(value));
        }),
    );
    const usesCurrentColor = /\bcurrentColor\b/i.test(source);
    const viewBox = svg.getAttribute('viewBox');
    if (!viewBox) throw new Error(`Missing SVG viewBox: ${asset}`);
    const [, , viewBoxWidth, viewBoxHeight] = viewBox.trim().split(/[\s,]+/);
    const width = svg.getAttribute('width') ?? viewBoxWidth;
    const height = svg.getAttribute('height') ?? viewBoxHeight;

    if (unsafeElement || unsafeAttribute || !usesCurrentColor) {
        return { renderMode: 'image', width, height };
    }

    return {
        renderMode: 'inline',
        viewBox,
        width,
        height,
        body: svg.innerHTML,
    };
};

const loadIcon = (asset: string) => {
    const cached = iconCache.get(asset);
    if (cached) return Promise.resolve(cached);
    const pending = iconRequests.get(asset);
    if (pending) return pending;

    const request = fetch(asset)
        .then((response) => {
            if (!response.ok) throw new Error(`Unable to load icon ${asset}: ${response.status}`);
            return response.text();
        })
        .then((source) => parseIcon(source, asset))
        .then((icon) => {
            iconCache.set(asset, icon);
            return icon;
        });
    iconRequests.set(asset, request);
    return request;
};

const useLoadedIcon = (asset: string | null) => {
    const [state, setState] = useState<{
        asset: string;
        icon: LoadedIcon | null;
        error: Error | null;
    }>(() => ({ asset: asset ?? '', icon: asset ? (iconCache.get(asset) ?? null) : null, error: null }));

    useEffect(() => {
        if (!asset) return undefined;
        let active = true;
        setState({ asset, icon: iconCache.get(asset) ?? null, error: null });
        void loadIcon(asset).then(
            (icon) => { if (active) setState({ asset, icon, error: null }); },
            (reason: unknown) => {
                if (active) {
                    const error = reason instanceof Error ? reason : new Error(String(reason));
                    setState({ asset, icon: null, error });
                }
            },
        );
        return () => { active = false; };
    }, [asset]);

    if (!asset) return null;
    if (state.asset !== asset) return iconCache.get(asset) ?? null;
    if (state.error) throw state.error;
    return state.icon;
};

const ImageIcon = (props: IconProps & { icon?: Extract<LoadedIcon, { renderMode: 'image' }>; sizeClass: string }) => (
    <img
        src={props.name}
        width={props.icon?.width}
        height={props.icon?.height}
        alt={props.ariaLabel ?? ''}
        aria-hidden={props.ariaLabel ? undefined : true}
        draggable={false}
        data-icon={props.name}
        data-color-mode="fixed"
        className={['inline-block shrink-0', props.sizeClass].join(' ')}
    />
);

const SvgIcon = (props: IconProps & { icon: Extract<LoadedIcon, { renderMode: 'inline' }>; sizeClass: string }) => (
    <svg
        viewBox={props.icon.viewBox}
        width={props.icon.width}
        height={props.icon.height}
        role={props.ariaLabel ? 'img' : undefined}
        aria-label={props.ariaLabel}
        aria-hidden={props.ariaLabel ? undefined : true}
        focusable="false"
        data-icon={props.name}
        data-color-mode="currentColor"
        className={[
            'inline-block shrink-0',
            props.sizeClass,
            TONE_CLASS[props.tone ?? 'default'],
        ].join(' ')}
        dangerouslySetInnerHTML={{ __html: props.icon.body }}
    />
);

const Icon = (props: IconProps) => {
    const sizeClass = props.size ? SIZE_CLASS[props.size] : '';
    const isSvg = /\.svg(?:[?#]|$)|^data:image\/svg\+xml/i.test(props.name);
    const icon = useLoadedIcon(isSvg ? props.name : null);

    if (!isSvg || icon?.renderMode === 'image') {
        return <ImageIcon {...props} icon={icon?.renderMode === 'image' ? icon : undefined} sizeClass={sizeClass} />;
    }
    if (!icon) {
        return (
            <span
                aria-hidden="true"
                data-icon-loading={props.name}
                className={['inline-block shrink-0', sizeClass].join(' ')}
            />
        );
    }
    return <SvgIcon {...props} icon={icon} sizeClass={sizeClass} />;
};

// The Preview draws from a data URI so it needs no asset; real icons use ./<asset-namespace>/icons/... paths.
const SAMPLE_ICON =
    'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22currentColor%22 stroke-width=%222%22%3E%3Ccircle cx=%2212%22 cy=%2212%22 r=%228%22/%3E%3C/svg%3E';

const Preview = () => (
    <div className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-center gap-3">
            <Icon name={SAMPLE_ICON} size={12} />
            <Icon name={SAMPLE_ICON} size={16} />
            <Icon name={SAMPLE_ICON} size={20} />
            <Icon name={SAMPLE_ICON} size={24} ariaLabel="Sample" />
            <Icon name={SAMPLE_ICON} size={32} />
            <Icon name={SAMPLE_ICON} size={40} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
            <Icon name={SAMPLE_ICON} size={24} tone="light" />
            <Icon name={SAMPLE_ICON} size={24} tone="action" />
            <Icon name={SAMPLE_ICON} size={24} tone="success" />
            <Icon name={SAMPLE_ICON} size={24} tone="warning" />
            <Icon name={SAMPLE_ICON} size={24} tone="danger" />
        </div>
    </div>
);

export const iconMeta = {
    name: { label: 'Icon' },
    size: { label: 'Size' },
    tone: { label: 'Tone' },
    ariaLabel: { label: 'Accessible name', hideable: true },
} satisfies PropMeta<IconProps>;

export type { IconAssetPath, IconName, IconProps, IconSize, IconTone };
export { Icon };
export { Preview as IconPreview };
