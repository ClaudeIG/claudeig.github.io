import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { createServer, defineConfig, type Plugin, type ViteDevServer } from 'vite';
import { validateApps, type StoreApp } from './src/store/apps';
import { prerender } from './src/ui/prerender';

// The pipeline keeps the site, analytics and API addresses in one file.
const config = JSON.parse(readFileSync(resolve(__dirname, '../metrics/config.json'), 'utf8')) as {
  site_url: string;
  goatcounter_endpoint: string;
  api_url: string;
};

// The store: apps.json must be valid, and every app in it must have its page.
function checkApps(): void {
  const data = JSON.parse(readFileSync(resolve(__dirname, 'apps.json'), 'utf8'));
  const problems = validateApps(data);
  if (problems.length) throw new Error(`app/apps.json is not valid:\n- ${problems.join('\n- ')}`);
  for (const app of (data as { apps: StoreApp[] }).apps) {
    if (!existsSync(resolve(__dirname, app.slug, 'index.html'))) {
      throw new Error(`app/apps.json lists "${app.slug}", but app/${app.slug}/index.html does not exist`);
    }
  }
}

// Every index.html under app/ is a page: the store, the About page, each app's
// pages and the old /card/ link. A new app's pages are picked up by themselves.
// 404.html is the page GitHub Pages shows for an address that has no page.
const SKIP = new Set(['node_modules', 'dist', 'public', 'src', 'scripts']);
function findPages(dir: string, pages: Record<string, string> = {}): Record<string, string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) findPages(full, pages);
    } else if (entry.name === 'index.html') {
      const name = relative(__dirname, dir) || 'home';
      pages[name] = full;
    }
  }
  if (dir === __dirname && existsSync(join(dir, '404.html'))) pages['404'] = join(dir, '404.html');
  return pages;
}

// Renders each page's React component into its HTML (see src/ui/prerender.ts).
// `npm run dev` uses its own server; the build starts a small one just for this.
function prerenderPages(define: Record<string, string>): Plugin {
  let builder: Promise<ViteDevServer> | undefined;
  return {
    name: 'prerender-pages',
    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        let server = ctx.server;
        if (!server) {
          builder ??= createServer({
            configFile: false,
            root: __dirname,
            logLevel: 'error',
            define,
            appType: 'custom',
            server: { middlewareMode: true, hmr: false, ws: false, watch: null },
            optimizeDeps: { noDiscovery: true, include: [] },
          });
          server = await builder;
        }
        const ssr = server;
        try {
          return await prerender(html, (src) => ssr.ssrLoadModule(src));
        } catch (e) {
          if (e instanceof Error) ssr.ssrFixStacktrace(e);
          throw new Error(`Could not render ${relative(__dirname, ctx.filename)}: ${e instanceof Error ? e.stack : e}`);
        }
      },
    },
    async closeBundle() {
      await (await builder)?.close();
      builder = undefined;
    },
  };
}

// `npm run dev` talks to a local Worker (`npx wrangler dev --port 8787` in ../backend),
// so trying things out never touches real data. The build uses the live API.
export default defineConfig(({ command }) => {
  const fallback = command === 'serve' ? 'http://localhost:8787' : config.api_url;
  const apiUrl = (process.env.VITE_API_URL || fallback || '').replace(/\/$/, '');
  const define = { __API_URL__: JSON.stringify(apiUrl) };
  return {
    base: '/',
    define,
    esbuild: { jsx: 'automatic' },
    plugins: [
      tailwindcss(),
      {
        name: 'check-apps',
        buildStart: checkApps,
      },
      prerenderPages(define),
      {
        name: 'goatcounter-endpoint',
        transformIndexHtml(html) {
          if (!config.goatcounter_endpoint) {
            return html.replace(/\s*<script data-goatcounter=[^>]*><\/script>/, '');
          }
          return html.replace('GOATCOUNTER_ENDPOINT', config.goatcounter_endpoint);
        },
      },
    ],
    build: {
      rollupOptions: {
        input: findPages(__dirname),
      },
    },
  };
});
