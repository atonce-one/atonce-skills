# Showcase

Local dev server for the design system: components, screens, assets and tokens, no backend needed.

```bash
npm install
npm run dev
```

It opens `http://localhost:5273`. The open tab is kept in the URL hash: `#components`, `#screens`,
`#assets`, `#tokens`.

- **Components**: the preview of every file in `components/`, with its path, `@labels`, description,
  props table with inspector metadata, and source. A component shows up on its own; its preview is
  the `<Name>Preview` export.
- **Screens**: the `.tsx` files in the project root, in a frame sized from `resolutions.json`.
- **Assets**: everything under the asset namespace folder (the kebab-case of the project folder
  name). Click a path to copy `./<namespace>/...`. Restart the server to see files added later.
- **Tokens**: the colors of `styles/theme.css` in the light and dark theme.

Tailwind is built live from `styles/source.css`, not read from `styles/build.css`. The showcase's own
styling uses `dev-` classes so it never mixes with the design system's tokens.

`dev/`, `scripts/`, `package.json`, `tsconfig.json` and `vite.config.ts` are local tooling and are not
uploaded to Atonce (see `.atonceignore`).
