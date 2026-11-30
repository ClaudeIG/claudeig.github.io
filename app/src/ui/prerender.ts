// Turns a page's index.html into a finished page at build time (and in `npm run dev`).
// A page names its React component on the root element:
//
//   <div id="root" data-page="/my-app/src/App.tsx"></div>              static: HTML only, no JavaScript
//   <div id="root" data-page="/my-app/src/App.tsx" data-hydrate></div> HTML, then React takes over in the browser
//
// The module's default export is rendered to HTML into #root, so search engines
// and slow phones get the real page at once. With data-hydrate, a small script
// is added that hydrates the same component (src/ui/hydrate.ts).
// Runs in Node: used by vite.config.ts and by the site tests.
import { createElement, type ComponentType } from 'react';
import { renderToString } from 'react-dom/server';

/** Loads a page module by its root-relative path, such as `/my-app/src/App.tsx`. */
export type ModuleLoader = (src: string) => Promise<Record<string, unknown>>;

const ROOT = /<div id="root"([^>]*)><\/div>/;

/** The page module an index.html names, or null if it has none. */
export function pageModule(html: string): { src: string; hydrate: boolean } | null {
  const attrs = ROOT.exec(html)?.[1];
  const src = attrs && /\sdata-page="([^"]+)"/.exec(attrs)?.[1];
  if (!attrs || !src) return null;
  return { src, hydrate: /\sdata-hydrate(?:[\s=]|$)/.test(attrs) };
}

export async function prerender(html: string, load: ModuleLoader): Promise<string> {
  const page = pageModule(html);
  if (!page) return html;
  const mod = await load(page.src);
  const Page = mod.default as ComponentType | undefined;
  if (typeof Page !== 'function') {
    throw new Error(`${page.src} must have a React component as its default export`);
  }
  const markup = renderToString(createElement(Page));
  // A function replacement, so `$&` and friends in the page's text stay as they are.
  let out = html.replace(ROOT, () => `<div id="root">${markup}</div>`);
  if (page.hydrate) {
    const script =
      `<script type="module">import Page from ${JSON.stringify(page.src)};` +
      `import { hydrate } from "/src/ui/hydrate.ts";hydrate(Page);</script>`;
    out = out.replace('</head>', () => `  ${script}\n  </head>`);
  }
  return out;
}
