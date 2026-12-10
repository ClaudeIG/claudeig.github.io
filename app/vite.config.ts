import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { createServer, defineConfig, type Plugin, type ViteDevServer } from 'vite';
import { isAllowedLicense, packageName, REVIEWED_PACKAGES } from './src/licenses';
import { CREDITS, creditsText } from './src/notices';
import { withAnalytics } from './src/shared/no-analytics';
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

// Open-source licences ask us to pass their notice on with the code. This writes
// /third-party-licenses.txt with the licence of every npm package whose code,
// styles or fonts end up in the built site, and stops the build if one of them
// has a licence that isn't allowed (src/licenses.ts).
// Tailwind CSS and daisyUI are compiled into the stylesheet, so no module of
// theirs appears in the bundle: they are listed by name.
const COMPILED_INTO_CSS = ['tailwindcss', 'daisyui'];
function thirdPartyLicenses(): Plugin {
  return {
    name: 'third-party-licenses',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Package name → its folder (a nested copy keeps its own folder).
      const dirs = new Map(COMPILED_INTO_CSS.map((name) => [name, resolve(__dirname, 'node_modules', name)]));
      for (const file of Object.values(bundle)) {
        const sources = file.type === 'chunk' ? file.moduleIds : (file.originalFileNames ?? []);
        for (const source of sources) {
          const name = packageName(source);
          if (!name || dirs.has(name)) continue;
          const path = source.replace(/\\/g, '/').replace(/^\0/, '');
          const end = path.lastIndexOf(`node_modules/${name}`) + `node_modules/${name}`.length;
          dirs.set(name, resolve(__dirname, path.slice(0, end)));
        }
      }
      const parts: string[] = [];
      for (const [name, dir] of [...dirs].sort(([a], [b]) => a.localeCompare(b))) {
        const meta = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string; license?: string };
        const license = meta.license ?? 'none';
        if (!isAllowedLicense(license) && !Object.hasOwn(REVIEWED_PACKAGES, name)) {
          throw new Error(`${name} is shipped in the site but its licence (${license}) is not allowed: see src/licenses.ts`);
        }
        const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying|ofl)(\.|$)/i.test(f));
        const text = file ? readFileSync(join(dir, file), 'utf8').trim() : `Licence: ${license}`;
        parts.push(`${name} ${meta.version} (${license})\n\n${text}`);
      }
      // Code and art that doesn't come from npm (src/notices.ts).
      for (const credit of CREDITS) {
        if (!isAllowedLicense(credit.license)) {
          throw new Error(`${credit.name} is credited in src/notices.ts with licence ${credit.license}, which is not allowed`);
        }
      }
      const rule = '\n\n' + '='.repeat(72) + '\n\n';
      this.emitFile({
        type: 'asset',
        fileName: 'third-party-licenses.txt',
        source: `Open-source software used by https://idangibauto.github.io/\nThe apps' own code is at https://github.com/IdanGibAuto/idangibauto.github.io\n\n${parts.join(rule)}${rule}Code and icons that come from other open-source work\n\n${creditsText()}\n`,
      });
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
      thirdPartyLicenses(),
      {
        // GoatCounter's tag, with the ?no-analytics marker (src/shared/no-analytics.ts).
        name: 'goatcounter-endpoint',
        transformIndexHtml: (html) => withAnalytics(html, config.goatcounter_endpoint),
      },
    ],
    build: {
      rollupOptions: {
        input: findPages(__dirname),
      },
    },
  };
});
