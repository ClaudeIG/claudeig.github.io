import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// The pipeline keeps the site, analytics and API addresses in one file.
const config = JSON.parse(readFileSync(resolve(__dirname, '../metrics/config.json'), 'utf8')) as {
  site_url: string;
  goatcounter_endpoint: string;
  api_url: string;
};

// `npm run dev` talks to a local Worker (`npx wrangler dev --port 8787` in ../backend),
// so trying things out never touches real cards. The build uses the live API.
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
  ],
  build: {
    rollupOptions: {
      input: {
        home: resolve(__dirname, 'index.html'),
        card: resolve(__dirname, 'card/index.html'),
        about: resolve(__dirname, 'about/index.html'),
      },
    },
  },
  };
});
