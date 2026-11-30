import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig } from 'vite';
import { renderTiles, validateApps, type StoreApp } from './src/store/apps';

// The pipeline keeps the site, analytics and API addresses in one file.
const config = JSON.parse(readFileSync(resolve(__dirname, '../metrics/config.json'), 'utf8')) as {
  site_url: string;
  goatcounter_endpoint: string;
  api_url: string;
};

// The store: the home page shows one tile per app in apps.json.
function loadApps(): StoreApp[] {
  const data = JSON.parse(readFileSync(resolve(__dirname, 'apps.json'), 'utf8'));
  const problems = validateApps(data);
  if (problems.length) throw new Error(`app/apps.json is not valid:\n- ${problems.join('\n- ')}`);
  const apps = (data as { apps: StoreApp[] }).apps;
  for (const app of apps) {
    if (!existsSync(resolve(__dirname, app.slug, 'index.html'))) {
      throw new Error(`app/apps.json lists "${app.slug}", but app/${app.slug}/index.html does not exist`);
    }
  }
  return apps;
}

// Every index.html under app/ is a page: the store, the About page, each app's
// pages and the old /card/ link. A new app's pages are picked up by themselves.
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
  return pages;
}

// `npm run dev` talks to a local Worker (`npx wrangler dev --port 8787` in ../backend),
// so trying things out never touches real data. The build uses the live API.
export default defineConfig(({ command }) => {
  const fallback = command === 'serve' ? 'http://localhost:8787' : config.api_url;
  const apiUrl = (process.env.VITE_API_URL || fallback || '').replace(/\/$/, '');
  return {
    base: '/',
    define: {
      __API_URL__: JSON.stringify(apiUrl),
    },
    plugins: [
      {
        name: 'goatcounter-endpoint',
        transformIndexHtml(html) {
          if (!config.goatcounter_endpoint) {
            return html.replace(/\s*<script data-goatcounter=[^>]*><\/script>/, '');
          }
          return html.replace('GOATCOUNTER_ENDPOINT', config.goatcounter_endpoint);
        },
      },
      {
        name: 'store-tiles',
        transformIndexHtml(html) {
          if (!html.includes('<!-- APP_TILES -->')) return html;
          return html.replace('<!-- APP_TILES -->', renderTiles(loadApps(), new Date()));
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
