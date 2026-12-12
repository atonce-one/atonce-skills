import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { namespaceOf } from './scripts/project.mjs';

const designSystemRoot = fileURLToPath(new URL('.', import.meta.url));
const namespace = namespaceOf(designSystemRoot);
const assetsDirectory = resolve(designSystemRoot, namespace);

const CONTENT_TYPE: Record<string, string> = {
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.lottie': 'application/zip+dotlottie',
    '.json': 'application/json',
    '.txt': 'text/plain; charset=utf-8',
};

// The two URL forms the platform serves: /<namespace>/... and /asset-manager/<namespace>/...
const URL_PREFIX_TO_DIRECTORY: Record<string, string> = {
    [`/${namespace}/`]: assetsDirectory,
    [`/asset-manager/${namespace}/`]: assetsDirectory,
};

const resolveAssetPath = (url: string) => {
    const pathname = decodeURIComponent(url.split('?')[0].split('#')[0]);

    for (const [prefix, directory] of Object.entries(URL_PREFIX_TO_DIRECTORY)) {
        if (!pathname.startsWith(prefix)) continue;

        const candidate = resolve(join(directory, pathname.slice(prefix.length)));
        if (!candidate.startsWith(directory + sep)) return null;
        if (!existsSync(candidate) || !statSync(candidate).isFile()) return null;

        return candidate;
    }

    return null;
};

const listFiles = (directory: string, prefix = ''): string[] =>
    existsSync(directory)
        ? readdirSync(directory, { withFileTypes: true })
              .filter((entry) => !entry.name.startsWith('.'))
              .sort((a, b) => a.name.localeCompare(b.name))
              .flatMap((entry) =>
                  entry.isDirectory()
                      ? listFiles(join(directory, entry.name), `${prefix}${entry.name}/`)
                      : [`${prefix}${entry.name}`],
              )
        : [];

const VIRTUAL_ASSETS = 'virtual:ds-assets';

const designSystemAssets = (): Plugin => ({
    name: 'design-system-assets',
    resolveId: (id) => (id === VIRTUAL_ASSETS ? `\0${VIRTUAL_ASSETS}` : null),
    // shortcut: the list is read once at start, so restart the dev server to see new assets.
    load: (id) =>
        id === `\0${VIRTUAL_ASSETS}`
            ? `export const assets = ${JSON.stringify(
                  listFiles(assetsDirectory)
                      .filter((path) => !path.endsWith('.txt'))
                      .map((path) => `./${namespace}/${path}`),
              )};`
            : null,
    configureServer(server) {
        server.middlewares.use((request, response, next) => {
            const filePath = request.url ? resolveAssetPath(request.url) : null;
            if (!filePath) return next();

            response.setHeader(
                'Content-Type',
                CONTENT_TYPE[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
            );
            response.setHeader('Cache-Control', 'no-cache');
            createReadStream(filePath).pipe(response);
        });
    },
});

export default defineConfig({
    root: 'dev',
    plugins: [react(), tailwindcss(), designSystemAssets()],
    server: {
        port: 5273,
        open: true,
        fs: { allow: [designSystemRoot] },
    },
    build: {
        outDir: resolve(designSystemRoot, 'dist'),
        emptyOutDir: true,
    },
});
