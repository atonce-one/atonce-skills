/**
 * A demo card carrying one prop of every supported type.
 *
 * Exists to exercise the inspector rather than to be used on a real screen: text, multiline,
 * colour, date, image, bounded number, unions, booleans, a list of strings and a list of objects.
 *
 * @labels tooling, sandbox
 */
import { Icon } from './Icon';
import type { IconAssetPath } from './icon-types';
import type { Color, DateString, ImagePath, Multiline, PropMeta, Text } from './types';

type ShowcaseLayout = 'stack' | 'row' | 'grid';
type ShowcaseEmphasis = 'quiet' | 'regular' | 'loud';

type ShowcaseTag = {
    caption: Text;
    tone: 'action' | 'success' | 'danger';
};

type ShowcaseProps = {
    title: Text;
    summary?: Multiline;
    cover?: ImagePath;
    accent?: Color;
    publishedAt?: DateString;
    layout?: ShowcaseLayout;
    emphasis?: ShowcaseEmphasis;
    opacity?: 0 | 40 | 60 | 100;
    columns?: 1 | 2 | 3 | 4;
    pinned?: boolean;
    showCover?: boolean;
    keywords?: Text[];
    tags?: ShowcaseTag[];
    baseIcon?: IconAssetPath;
    trackingId?: Text;
};

const LAYOUT_CLASS: Record<ShowcaseLayout, string> = {
    stack: 'flex flex-col gap-3',
    row: 'flex flex-row items-center gap-4',
    grid: 'grid grid-cols-2 gap-4',
};

const EMPHASIS_CLASS: Record<ShowcaseEmphasis, string> = {
    quiet: 'bg-bg-light',
    regular: 'bg-bg-content border border-line',
    loud: 'bg-bg-content shadow-raised',
};

// why: opacity and columns come from the Tailwind scale, so they map to utilities that exist
// rather than to an inline style; an arbitrary value would not survive the build.
const OPACITY_CLASS: Record<number, string> = {
    0: 'opacity-0',
    40: 'opacity-40',
    60: 'opacity-60',
    100: 'opacity-100',
};

const COLUMNS_CLASS: Record<number, string> = {
    1: 'grid-cols-1',
    2: 'grid-cols-2',
    3: 'grid-cols-3',
    4: 'grid-cols-4',
};

const TAG_CLASS: Record<ShowcaseTag['tone'], string> = {
    action: 'bg-bg-action-light text-text-action',
    success: 'bg-bg-success-light text-text-success',
    danger: 'bg-bg-danger-light text-text-danger',
};

const Showcase = (props: ShowcaseProps) => (
    <div
        className={[
            'rounded-lg p-4 text-text-default',
            EMPHASIS_CLASS[props.emphasis ?? 'regular'],
            props.layout === 'grid'
                ? `grid gap-4 ${COLUMNS_CLASS[props.columns ?? 2]}`
                : LAYOUT_CLASS[props.layout ?? 'stack'],
            OPACITY_CLASS[props.opacity ?? 100],
        ].join(' ')}
        style={props.accent ? { borderLeft: `4px solid ${props.accent}` } : undefined}
    >
        {props.showCover && props.cover ? (
            <img src={props.cover} alt={props.title} className="w-full rounded-md" />
        ) : null}

        <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
                <h3 className="text-heading font-semibold">{props.title}</h3>
                {props.pinned ? <span className="text-caption text-text-action">Pinned</span> : null}
            </div>

            {props.summary ? <p className="whitespace-pre-line text-body text-text-light">{props.summary}</p> : null}

            {props.publishedAt ? <p className="text-caption text-text-light">{props.publishedAt}</p> : null}

            {props.keywords && props.keywords.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                    {props.keywords.map((keyword, index) => (
                        <span
                            key={`${keyword}-${index}`}
                            className="rounded-full bg-bg-light px-2 text-caption text-text-light"
                        >
                            {keyword}
                        </span>
                    ))}
                </div>
            ) : null}

            {props.tags && props.tags.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                    {props.tags.map((tag, index) => (
                        <span
                            key={`${tag.caption}-${index}`}
                            className={['rounded-sm px-2 text-caption', TAG_CLASS[tag.tone]].join(' ')}
                        >
                            {tag.caption}
                        </span>
                    ))}
                </div>
            ) : null}

            {props.baseIcon ? (
                <div className="flex flex-col gap-1">
                    <Icon name={props.baseIcon} size={24} />
                    <p className="text-caption text-text-light">{props.baseIcon}</p>
                </div>
            ) : null}
        </div>
    </div>
);

const Preview = () => (
    <div className="flex flex-col gap-4 p-6">
        <Showcase
            title="Every prop type"
            summary={'First line of the description.\nSecond line, so the field is multiline.'}
            publishedAt="2026-07-22"
            emphasis="loud"
            pinned
            keywords={['design', 'system', 'tokens']}
            tags={[
                { caption: 'New', tone: 'action' },
                { caption: 'Done', tone: 'success' },
            ]}
        />
    </div>
);

export const showcaseMeta = {
    title: { label: 'Title' },
    summary: { label: 'Description', hideable: true },
    cover: { label: 'Cover', hideable: true },
    accent: { label: 'Accent colour' },
    publishedAt: { label: 'Published at', hideable: true },
    layout: { label: 'Layout' },
    emphasis: { label: 'Emphasis' },
    opacity: { label: 'Opacity' },
    columns: { label: 'Columns' },
    pinned: { label: 'Pinned' },
    showCover: { label: 'Show cover' },
    keywords: { label: 'Keywords', hideable: true },
    tags: { label: 'Tags', hideable: true },
    baseIcon: { label: 'Base icon', hideable: true },
    trackingId: { hidden: true },
} satisfies PropMeta<ShowcaseProps>;

export { Showcase };
export { Preview as ShowcasePreview };
