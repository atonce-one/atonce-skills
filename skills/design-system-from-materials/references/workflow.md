# Creating a design system from provided materials

## 1. Purpose

This document defines the autonomous process an agent follows to create a new design system for the
Atonce platform. The input is design system materials and examples of product screens. The result is
a finished local project, a platform package, a storybook for review, a set of components and the
ported screens.

The starter template, downloaded from Atonce, sets the platform mechanisms: React, TypeScript,
Tailwind, tokens, theme/appearance, inspector types and a local storybook. It holds no components
and nothing of any existing design system. Section 13 of this document is the contract for how a
component file looks, with a worked example. The new system uses the same mechanisms but gets its
own visual language, tokens, components and product sections from the provided materials.

The process is optimized for these goals:

- do not read every source in full before its structure is clear;
- write the full dependency plan once, then carry it out without unnecessary stops;
- port foundations, tokens, typography, icons and assets first;
- build and check a small vertical slice early;
- continue the implementation automatically after the slice;
- safely run independent groups of components and screens in parallel;
- make reversible technical decisions without asking;
- keep local visual review possible at every stage.

## 2. Input materials

The user provides one or more sources.

### 2.1. Design system sources

These are usually links to Figma libraries or separate Figma files that contain:

- variables and modes;
- typography;
- icons of different families;
- illustrations, images, animations and fonts;
- component sets and standalone components;
- examples of component usage;
- documentation pages and composition patterns.

There can be several sources. Treat them as one system, but keep track of where each decision came
from, and do not merge entities that share a name without checking their role.

### 2.2. Example screens

The user also provides screens that are ported into the system later:

- links to Figma pages, sections, frames or prototypes;
- a collection of screenshots;
- local images;
- any other source from which the screen composition can be recovered.

The screens are needed at two stages:

1. At the start, to set the priority of components, sections and assets.
2. After the design system is ready, to plan and implement each screen in turn by the established
   rules.

Example screens do not mean that the agent starts by building them. The shared system comes first,
the product pages after it.

### 2.3. Project parameters

The user names the folder in which to create the project. The name of that folder is the name of the
project. If no extra priorities, platforms or themes are given, derive them from the design system
materials and the example screens.

## 3. Autonomy and decisions without stops

Do not ask for confirmation of each name, mapping, folder structure, set of props, variant or small
mismatch between sources. Choose the most semantic, consistent and reversible option and carry on.

Order of sources when making a decision:

1. The current design system materials.
2. A repeated pattern in component sets and usage examples.
3. The example product screens.
4. The platform and engineering rules of this document and the starter template.
5. The smallest public API, without extra variants and exceptions.

When sources disagree:

- choose the most current and most systematic version;
- leave out entities that are clearly legacy, deprecated, OLD or duplicates;
- record the decision in the working log;
- continue the implementation without waiting for the user.

A question to the user is allowed only for a real blocker: there is no access to a required source,
a needed file was not provided, the action needs new permissions, or no safe decision is possible
without irreversible data loss. In every other case ambiguity is not a reason to stop.

## 4. Project name and asset namespace

Every project has one asset namespace.

1. Take the name of the project's root folder.
2. Convert it to lower-case `kebab-case`.
3. Create an asset folder with that name inside the project's `asset-manager/` folder.
4. Use its name in all runtime paths.

Example:

```text
Acme-mobile/              project root
└── asset-manager/        the local copy of the Asset Manager
    └── acme-mobile/      asset namespace
```

The canonical path in components:

```tsx
<Icon name="./acme-mobile/icons/outline/file.svg" />
<Image src="./acme-mobile/images/dashboard-cover.webp" />
```

For the project `Acme Design System/` the asset namespace is `acme-design-system/`, and links start
with `./acme-design-system/`.

A stylesheet cannot use a relative path, so in CSS the same file is
`/asset-manager/acme-mobile/fonts/...`.

This contract gives the same links locally and on the platform: both resolve `./<path>` and
`/asset-manager/<path>` against the Asset Manager, and the local storybook serves the
`asset-manager/` folder in its place.

Inside the asset namespace, files can be organized by type, family, domain or source. Folders help
people and the asset picker, but they do not define the public API or how a file is rendered.

## 5. Economical source research

Do not start by reading every Figma page and every component node in full. Build a map of the
sources first, then open only the parts that are needed.

### 5.1. First pass: inventory

For each provided link:

1. Get the file name and, if available, its version or last modified date.
2. Read only the list of top-level pages and sections.
3. Record their names, node IDs and likely role.
4. Find the pages with variables, foundations, typography, icons, illustrations, images, components,
   documentation and examples.
5. Mark possible legacy/OLD pages, but do not read them in detail yet.

The result of the first pass is a short source map, not a full dump of the Figma tree.

### 5.2. Second pass: selective reading

Read pages in dependency order:

1. Variables, modes, foundations and typography.
2. Icons and other base assets.
3. The component catalogue and component-set axes.
4. Documentation and examples needed to interpret the API.
5. Example screens, only to set priorities and find repeated compositions.

Explore a large page through its list of child sections or component sets first. Request the full
tree only for a chosen node. Do not load all variants and all instances when the API can be reliably
recovered from component properties, representative variants and examples.

### 5.3. Working registry

During research keep a local registry:

| ID | Source | Page/section/node | Content | Dependencies | Planned result |
|---|---|---|---|---|---|
| `TOK-01` | Figma library A | Variables | semantic colors | — | `styles/theme.css` |
| `ICO-01` | Figma library A | Outline icons | 24px UI glyphs | colors | `icons/outline/` |
| `CMP-01` | Figma library B | Buttons | action component set | tokens, icons | `Button.tsx` |

The registry does not have to become permanent documentation of the system. If it is stored in the
project, keep it in a local-only folder (`memos/` or `docs/`).

## 6. Full migration plan

After the selective research, write the full migration plan before mass implementation starts. The
plan does not list every small step, but it must hold all dependencies, waves, checkpoints,
ownership and completion criteria.

### 6.1. Required sequence

```text
0. project bootstrap and local storybook
        ↓
1. variables → tokens → typography → themes/appearance
        ↓
2. icons → icon validation/repair → Icon
        ↓
3. fonts, illustrations, images, animations and asset renderers
        ↓
4. inspector vocabulary, Text, layout primitives and other foundations
        ↓
5. vertical slice → full check → message to the user
        ↓
6. the remaining core components in independent waves
        ↓
7. product sections and page composition rules
        ↓
8. plans of individual screens → screen implementation
        ↓
9. overall integration and final check
```

Tokens and icons are the first design system entities to port. Components must not be implemented
in bulk on temporary raw values, approximate colors or local SVG copies.

### 6.2. What the plan records

- the root folder and the asset namespace;
- the list of sources and their priority;
- token collections, themes and appearance;
- icon and asset families;
- the catalogue of core components;
- internal primitives and public components;
- dependency groups between components;
- the contents of the vertical slice;
- independent work packages;
- the order in which screens are ported;
- the check commands and the Definition of Done of each wave.

Save the plan locally in `memos/` or `docs/`, which are local-only. A finished
plan needs no separate approval before the start: say that the plan is written and begin the
implementation.

## 7. Using parallel-workers

Use `parallel-workers` only for several similar and truly independent tasks. The coordinating agent
stays responsible for the overall plan, the shared contracts, the integration and the final check.

### 7.1. Suitable tasks

- an independent audit of different Figma libraries or pages by one scheme;
- export and normalization of independent icon/asset families;
- groups of components, once their shared tokens and primitives are stable;
- several screens, once core components, sections and page rules are ready;
- a parallel final check of different parts of the catalogue.

### 7.2. What must not run in parallel without split ownership

- simultaneous edits of `styles/theme.css`;
- the base vocabulary of inspector types;
- the shared `Text`, `Icon`, `Group`, `Section` and `Sticky` contracts;
- one and the same component or product section;
- the shared registry, the build configuration and the final integration;
- screens where one depends on a decision of another that is not ready yet.

### 7.3. Worker ledger

Before starting workers, the coordinator creates a task list with stable IDs and the states
`pending`, `running`, `completed`, `failed`. Each worker gets:

- the exact goal and the input sources: for every component or screen it owns, the Figma node
  link, or the outline already saved for it in `_figma/`;
- the files it may change and its exclusive ownership;
- the shared architecture contract;
- the format of the result;
- the same acceptance criteria;
- a ban on changing other workers' files and on creating subagents of its own;
- a requirement to report changes, checks, decisions and blockers.

The number of workers is limited by the available concurrency; one slot stays with the coordinator.
After each wave the coordinator checks all artifacts, resolves mismatches and runs the shared check.
Parallel work does not replace sequential integration.

## 8. Project implementation

### 8.1. Bootstrap

Before porting the catalogue, the given folder holds:

- the starter template from Atonce: `ds.json` with the mode `tailwind-named`, `styles/theme.css` with
  placeholder tokens, `tailwind.css`, the root `styles.css`, `themes.json`, `resolutions.json`, the
  vocabulary of inspector types (`components/types.ts`) and the local storybook. It brings no
  components. If `components/` holds `Icon.tsx`, `icon-types.ts` or `Showcase.tsx`, they came from
  an older starter template: delete them before you write the first component;
- `AGENTS.md` and `rules/`, which you write for the new system. The agents that later generate
  screens with it on Atonce read them, so they say how to write a component and a screen here: the
  contract of section 13, the system's tokens and fonts, its components and sections, and its asset
  paths. `AGENTS.md` is short and points to the files in `rules/`, one topic per file;
- `themes.json` and `resolutions.json` edited to the themes and viewports the system supports. A
  viewport names its `appearance` as `iphone`, `android` or `desktop`; the page then carries
  `data-appearance` with the value `ios`, `android` or `desktop`;
- the asset namespace;
- one set of build, typecheck and check commands.

The bootstrap must build before components are imported in bulk.

### 8.2. Hiding the scrollbar globally

The root `styles.css` must contain global rules that hide the scrollbar on platform screens:

```css
* {
    scrollbar-width: none;
}

*::-webkit-scrollbar {
    display: none;
}
```

The first rule hides the scrollbar in Firefox, the second in WebKit/Blink browsers. These rules
change only how the scrollbar is shown: page scrolling, wheel, touch and programmatic scroll must
keep working. Do not replace them with `overflow: hidden` and do not disable the page-level scroll
owner.

The rules must apply both in the local storybook and on the platform, through the one root
`styles.css`.

### 8.3. Foundations, tokens and typography

Port the current variables and typography, leave out legacy/OLD modes and create a semantic Tailwind
vocabulary. `styles/theme.css` is the only hand-maintained source of visual values.

Required rules:

- components are styled only with named Tailwind utilities;
- raw colors, arbitrary values and inline visual styles are forbidden;
- themes and appearance are set through CSS variables and root attributes;
- the platform host, not each component, sets `data-theme` and `data-appearance`;
- classes for prop values come from explicit lookup tables;
- a missing role gets a new semantic token, not an approximate substitute.

The starter `styles/theme.css` holds the mechanism and almost no values. Keep its first lines, which
switch off Tailwind's own colours, radii, text sizes, fonts and shadows (`--color-*: initial;` and
the like), and its `@custom-variant` lines for themes and appearance. Replace every value in it,
however many there are, with the tokens of the new system. A token is declared like this:

```css
@theme {
  --color-bg-action-light: rgb(37 99 235 / 12%);
  --color-text-action: #2563EB;
  --radius-sm: 4px;
  --shadow-raised: 0 4px 16px rgb(0 0 0 / 12%);
  --text-caption: 12px;
  --text-caption--line-height: 16px;
  --text-caption--font-weight: 400;
}

[data-theme="dark"] {
  color-scheme: dark;
  --color-text-action: #60A5FA;
}
```

- `--color-<name>` gives the classes `bg-<name>`, `text-<name>` and `border-<name>`. Here they are
  `bg-bg-action-light` and `text-text-action`.
- `--radius-<name>` gives `rounded-<name>`, and `--shadow-<name>` gives `shadow-<name>`.
- `--text-<name>` is a text style and gives `text-<name>`. Its line height and weight are the two
  lines with the same name and the endings `--line-height` and `--font-weight`.
- A theme changes a value in its `[data-theme="<id>"]` block, for each theme of `themes.json`.

The names above are an example. Take the names from the materials. The root `styles.css` reads the
page background, the text colour and the font from tokens: point it at the new names.

### 8.4. Icons and assets

After tokens, port the icon families and the other assets into the asset namespace. The full local
path is the identity of an asset; no TypeScript registry of names is created.

Any organization works, for example:

```text
asset-manager/<asset-namespace>/
  fonts/
  icons/
    outline/
    solid/
    duotone/
    brands/
  illustrations/
  images/
  animations/
```

This is an example, not a required layout. Components receive the full path
`./<asset-namespace>/...`; the folder does not define how a file is rendered.

### 8.5. Core components

Once the foundations are stable, implement components in dependent waves:

1. `Text`, `Icon`, `Image` and layout primitives. `Icon` comes first, written to the rules in
   section 13, "The Icon component": every other component draws its icons through it.
2. Actions and controls.
3. Fields.
4. Feedback and status components.
5. Cells, lists and cards.
6. Overlays, dialogs, sheets and navigation.
7. `Section`, `Sticky` and page-level compositions.

The actual catalogue is defined by the source library. This order sets the dependencies; it does not
oblige you to create components that the sources do not have.

Before writing a component, save its Figma node with `figma-node.mjs` and build from the outline it
prints. The audit of section 5 tells which components exist; it is not the source of their sizes,
colours and type.

## 9. Automatic icon validation and repair

Check every imported icon asset before it is used. The minimal validator must detect:

- an invalid SVG document or a missing `viewBox`;
- dangerous `script`, `iframe`, `object`, `embed` and event handlers;
- external `href` and `xlink:href`;
- case-insensitive path collisions;
- broken or missing referenced assets;
- an incomplete pair of semantic duotone layers;
- an incompatible format or extension;
- empty geometry and a file that cannot be rendered.

Repair recoverable problems without asking:

- re-export a damaged file from the source Figma node;
- normalize the SVG root, namespace and `viewBox` from the known intrinsic dimensions;
- remove service data that is safe to drop and forbidden executable content;
- inline or localize an external dependency;
- fix a case collision with deterministic naming and update the usages;
- restore `fill="none"` on stroke-only shapes when correct inline rendering needs it;
- bring new file names to `kebab-case` without renaming usages that are already published.

If an SVG cannot be safely repaired, re-export it in a supported fixed-color format and keep its
visual identity. A problem with one icon must not stop the whole migration and does not need a
question to the user. Record every automatic repair in the local migration log.

After the import, the separate icon and asset path checks must pass.

## 10. Vertical slice

Before the catalogue is implemented in bulk, build one end-to-end example that proves all the main
contracts work.

The slice must include:

- the real token vocabulary and typography;
- at least two themes, if the source system has them;
- every appearance present in the source materials;
- `Text`, `Icon`, one action/control and a layout primitive;
- a single-color, duotone or multicolor icon;
- an illustration or image;
- `Section` and one meaningful product section;
- a page made of several sections;
- a top or bottom `Sticky`;
- a component with meaningful Variants;
- inspector controls for all supported types;
- a local preview and the full check.

### Checkpoint after the slice

When the slice is ready, send the user an interim message:

- where the project is;
- which command starts the local storybook;
- which local URL to open;
- which themes, appearance, components, assets and screen are already available;
- which checks passed;
- what the next wave will implement.

This message is a notice, not a request for approval. Do not wait for an answer; continue with the
migration plan, so the user can open the storybook and look at the result in the meantime.

## 11. Local storybook

The local storybook that comes with the starter template (`dev/`, `npm run dev`) works in the
project root. Do not edit it. What it gives you:

### Components

- find the public files in `components/` automatically;
- render the `Preview` export;
- show the path, the description and `@labels`;
- show props, TypeScript types and `PropMeta` (`label`, `hidden`, `hideable`);
- show the component source code;
- switch theme, appearance and viewport.

### Screens

- find the root `.tsx` screens automatically;
- open them in an artboard with the sizes from `resolutions.json`;
- support the needed zoom;
- check page scroll, Sticky, overlays and full-height behaviour.

### Assets

- show the whole content of the asset namespace;
- group files by their physical folders;
- copy the canonical path `./<asset-namespace>/...`;
- render icons, images and illustrations in the supported formats.

The storybook loads the root `styles.css` and compiles `tailwind.css` with Tailwind, as Atonce's
preview does. Its chrome uses separate dev classes and does not mix with the utilities and tokens
of the design system.

## 12. Platform package and local-only files

The project tree must clearly separate design system files from local infrastructure.

The platform package includes:

- `components/`;
- `styles/`, `tailwind.css` and the root `styles.css`;
- the asset namespace, which goes to the Asset Manager;
- `rules/` and `AGENTS.md`;
- the root screen files;
- `themes.json`, `resolutions.json` and `ds.json`;
- other files that the platform imports or reads directly.

Files and folders that must not be uploaded to the platform are listed in `.atonceignore` at the
project root, in gitignore style. The started project already lists:

- `dev/` and the other files of the local storybook;
- `dist/` and `node_modules/`;
- `docs/` and `memos/`;
- `_reference/` and `asset-manager/`;
- the package-manager and build configuration.

Add temporary scripts, snapshots, exports, reports and migration logs to it, or keep them in
`memos/`. Local-only means excluded from upload, not low quality or work in progress.

Before the final handover, check that no imported platform file is marked local-only by mistake and
that no local dependency gets into the platform package.

## 13. Component contracts

### File shape

Components live in `components/`, screens are `.tsx` files in the project root. The starter
template brings no components, so the file below is the worked example of everything in this
section. It is complete: saved as `components/Badge.tsx` in a project that was just started, it
compiles and shows in the storybook. Its colour, radius and text classes name the tokens of the
example in section 8.3. A project has no such tokens, so there the Badge shows with no colours.
Write every component in this shape, with the names, props and tokens of the new system. Do not
add the Badge itself to the project.

```tsx
/**
 * A short label that marks a state, with an optional counter.
 *
 * @labels core, status
 */
import type { ComponentPreview, ComponentVariants, PropMeta, Text } from './types';

type BadgeTone = 'action' | 'danger';

type BadgeProps = {
    caption: Text;
    tone?: BadgeTone;
    count?: number;
    trackingId?: Text;
};

const TONE_CLASS: Record<BadgeTone, string> = {
    action: 'bg-bg-action-light text-text-action',
    danger: 'bg-bg-danger-light text-text-danger',
};

const Badge = (props: BadgeProps) => (
    <span
        data-tracking-id={props.trackingId}
        className={['inline-flex items-center gap-1 rounded-sm px-2 text-caption', TONE_CLASS[props.tone ?? 'action']].join(' ')}
    >
        {props.caption}
        {props.count === undefined ? null : <span className="font-semibold">{props.count}</span>}
    </span>
);

export const meta = {
    caption: { label: 'Text' },
    tone: { label: 'Tone' },
    count: { label: 'Counter', hideable: true },
    trackingId: { hidden: true },
} satisfies PropMeta<BadgeProps>;

export const variants = [
    { name: 'Action', element: <Badge caption="New" /> },
    { name: 'Danger with a counter', element: <Badge caption="Errors" tone="danger" count={3} /> },
] satisfies ComponentVariants;

export const Preview = (() => (
    <div className="flex gap-2 p-6">
        <Badge caption="New" />
        <Badge caption="Errors" tone="danger" count={3} />
    </div>
)) satisfies ComponentPreview;

export { Badge };
```

- The file starts with a doc comment: what the component is, then `@labels`.
- The types of the props come from `./types`. One component uses another through a relative import,
  such as `import { Icon } from './Icon';`.
- In `meta`, `label` is the name the user sees for a prop. `hideable: true` gives an optional prop a
  switch that clears it, so what it renders disappears. `hidden: true` keeps a prop out of the
  inspector.
- No `import React`: JSX is automatic.
- A component file has named exports only, and exports the component under the name of the file.
  A screen file exports the screen as its default export or under the name of the file.
- Metadata is exported as `meta`, the starting configurations as `variants`, the preview as
  `Preview`, each with `satisfies` so that a renamed prop stops the file from compiling. Type
  exports are allowed; runtime helpers stay private.
- Style variants are lookup objects, not conditionals in JSX.
- `tailwind.css` is compiled by Atonce from the complete class names in a screen and the
  components it imports. A class name assembled at run time is not seen: list it with
  `@source inline()`. Filesystem `@source` globs, `@plugin` and `@config` are not supported.

### Inspector vocabulary

Use the vocabulary from the starter template (`components/types.ts`):

| Type | Control |
|---|---|
| `'a' \| 'b' \| 'c'` | select |
| `boolean` | switch |
| `number` | number field |
| `Text` | text field |
| `Multiline` | textarea |
| `Color` | colour picker |
| `DateString` | calendar |
| `ImagePath` | image picker |
| `Range<Min, Max, Step>` | bounded number |
| `Text[]` | reorderable list of strings |
| `{ … }[]` | list of editable objects |

Editable content is passed through props. `children` are used only for structural composition.
`PropMeta<Props>` supports `label`, `hidden` and `hideable` and is tied to the props through
`satisfies`.

### Labels and discovery

Every public component starts with a doc comment: the first line describes its meaning, then comes
`@labels`.

- `core` — components of the core;
- `section` — self-contained page sections;
- `subcomponent` — parts of a composition that are not meant to be used on their own;
- group labels — for finding related families.

The core `Section` gets `core, section`; product sections get `section` without `core`.

### Variants

Variants are a few meaningful starting configurations, not a matrix of all props, themes, sizes and
transient states. A component with no starting configurations that differ in meaning may have no
Variants. The Preview covers more states and serves to check the API.

Variant entries must be self-contained and fit for the platform to copy: literal values, with no
local constants, handlers or hidden dependencies.

### The Icon component

The starter template brings no `Icon`, and every design system needs one. Write
`components/Icon.tsx` before any component that shows an icon. Every other component draws its
icons through `Icon` and never with an `<svg>` or `<img>` of its own.

If the project has a reference design system with an Icon component, port that Icon instead of
writing a new one: keep its props and the way it loads and colours a file, and change the asset
paths, sizes and tones to the new system's. Otherwise write it yourself, as below.

These rules always hold:

- `name` is the complete asset path, such as `./acme-mobile/icons/outline/file.svg`. Its type is an
  alias of `string`, such as `type IconAssetPath = string`, and not a union of names. Do not build
  a registry or a map from short names to files.
- `Icon` draws only the asset files ported from the materials. It never draws a Unicode symbol, an
  emoji, a letter, an icon font or a path written by hand, not even as a fallback. While a file is
  loading, or when it cannot be loaded, `Icon` renders an empty box of the icon's size.
- The sizes come from the materials only. The `size` prop is a union of the sizes the source icon
  families are drawn in, and nothing more. Do not add a general scale such as 12, 16, 20, 24, 32,
  40: a file drawn for one size looks wrong at another. If the families are drawn in different
  sizes, say in the project's `rules/` which family goes with which size.
- The colours come from the new system's tokens: a `tone` prop, mapped to text colour classes
  through a lookup table.

How `Icon` renders a file, when you write it yourself:

1. An SVG file whose source contains `currentColor` can be recoloured. Fetch it with `fetch(name)`,
   parse it with `DOMParser`, and render its content in an inline `<svg>` with the `viewBox` of the
   source, so that it takes the text colour that `tone` sets. Put the content in a `<g>` that
   carries the paint attributes of the source root (`fill`, `stroke`, `stroke-width`,
   `stroke-linecap`, `stroke-linejoin` and the like). Without them a stroke icon turns into a black
   shape. Build that `<g>` in the parsed document, turn it into text with `XMLSerializer` and set
   it with `dangerouslySetInnerHTML`. Do not pass the source attributes as JSX props: React wants
   `strokeWidth`, not `stroke-width`.
2. Every other file is rendered as `<img src={name}>` and keeps its own colours: an SVG without
   `currentColor`, a PNG, a WebP.
3. Unsafe SVG content is never inlined. If the parsed SVG has a `script`, `foreignObject`,
   `iframe`, `object` or `embed` element, an attribute that starts with `on`, an `href` or
   `xlink:href` that points to another site, or no `viewBox`, render the file as `<img>` too. An
   image cannot run code.
4. Keep what was fetched in a map by path, so that a list with one icon fetches it once.
5. An icon is decorative by default: `aria-hidden`. With the `ariaLabel` prop it gets `role="img"`
   and `aria-label`, or `alt` on an `<img>`.

`Icon.tsx` follows the file shape above. Its `Preview` draws real files from the asset namespace
in every tone, and each file only in a size it is drawn for.

The check wants a saved Figma node for every component. `Icon` draws files and usually has no node
of its own, so record it with
`figma-node.mjs components/Icon.tsx --none "draws the icon files"`.

## 14. Sections, pages and Sticky

A page is assembled from self-contained meaningful sections. For each screen:

1. First find ready components with `@labels section`.
2. Create the missing reusable product sections in `components/`.
3. Check the sections on their own.
4. Only then assemble the root screen in the right order.

The screen owns page order, navigation, Sticky chrome and modal/system layers. A product section
owns its inner product composition and editable props. The core `Section` centralizes the shared
geometry, surface, padding, headings, actions and accordion behaviour, but its concrete visual API
is derived from the new design system.

A content page has one page-level scroll owner. The inner content wrapper does not create a second
scroll container. A fixed-viewport screen is a separate, explicitly described type.

`Sticky` is the shared structural mechanism for top and bottom chrome; it measures its dynamic
height and reserves the space at the right scroll owner. Screens do not create their own fixed
wrappers or ad hoc z-index conventions.

## 15. Porting screens

Port screens only after core components, Sections, Sticky, page rules and the main assets are ready.

### 15.1. Full plan of one screen

Before writing code, plan the screen in full:

1. Save the screen's Figma frame with `figma-node.mjs` and read its outline. Plan from the
   outline, not from a screenshot.
2. Determine the theme, appearance, viewport and page type.
3. Separate normal flow, top/bottom chrome, overlays, sheets, dialogs and keyboard layers.
4. Determine the sections and their order.
5. Find the existing product sections and core components.
6. Record the concrete props, Variants, tokens and asset paths.
7. Identify the missing reusable sections and core API gaps.
8. Close a shared core gap before dependent screens are implemented in parallel.
9. Save the finished component tree and acceptance criteria.
10. Then implement the screen as a whole.

Do not start coding half of a screen while the other half is not yet analysed. This reduces
duplicated sections and accidental changes to the core API.

### 15.2. Parallel screens

Several screens can go to `parallel-workers` when:

- their full plans are ready;
- the shared core contracts are stable;
- shared sections are already implemented or have one assigned owner;
- workers get non-overlapping sets of screen and section files;
- all of them use the same page rules and acceptance criteria.

After the wave the coordinator compares reuse, names, labels, Variants, tokens and composition, then
runs the shared check. A shared pattern that was found goes into a shared component once; it is not
copied between screens.

## 16. Checks and gates

The local check verifies, in order:

- that every asset a source refers to exists;
- that asset files are valid and safe: SVG documents, and paths that do not collide when letter
  case is ignored;
- component doc comments and labels;
- literal Variants;
- that an icon file drawn for one size is not shown at another size that has a file of its own;
- that every component and screen has its Figma node saved by `figma-node.mjs`;
- TypeScript;
- the build of the local storybook.

The check does not cover the rest of the contract. Also check, yourself:

- the shape of component files and exports, the `Section` contracts, and the inspector vocabulary
  and metadata, against section 13;

- themes × appearance;
- the supported viewport sizes;
- long, empty, disabled, loading, error and selected states;
- page scroll and Sticky compensation;
- no visible scrollbar while scrolling still works in Firefox and WebKit/Blink;
- overlays and stacking;
- async readiness and capture;
- the WebGL drawing buffer, if used;
- accessibility semantics, focus and accessible names;
- no raw visual values and no unknown Tailwind utilities.

Main gates:

| Gate | Ready when |
|---|---|
| Foundation | tokens, typography, themes, appearance, Text and Icon are stable |
| Slice | the vertical slice works in the local storybook, the check passes |
| Core | all planned core components and previews are ready |
| Sections | the Section contract and the reusable product sections are ready |
| Screens | all screens are planned, implemented and checked |
| Final | the shared check, the visual matrix and the platform package are ready |

A gate records technical readiness and does not require a stop for manual approval, unless the user
asked for one in advance.

## 17. Reporting during the work

Tell the user only about significant states:

- the source map and migration plan are ready, the implementation has started;
- the vertical slice is ready and available locally;
- a large component or screen wave is finished;
- the whole project is ready;
- a real blocker appeared that cannot be resolved autonomously.

Interim messages must not turn into requests for confirmation. They contain the current result, how
to check it and the stage that is carried out next.

## 18. Definition of Done

The work is done when:

- all provided sources are covered in the source map;
- the current tokens, typography, themes and appearance are ported;
- icons and assets are local, checked and have no external runtime dependencies;
- the asset namespace matches the kebab-case name of the project folder;
- components use only semantic Tailwind utilities;
- inspector types, metadata, labels, previews and Variants match the platform contract;
- pages consist of reusable sections and use the shared Sticky;
- the root `styles.css` hides the scrollbar without disabling scrolling;
- all planned screens are implemented;
- the local storybook shows components, screens and assets;
- local-only files are listed in `.atonceignore`;
- the full check and the visual matrix pass;
- the platform package holds no local storybook, temporary materials or extra dependencies;
- the final report contains the project path, the start commands, the storybook URL, the checks that
  were run and the autonomous decisions that were made.
