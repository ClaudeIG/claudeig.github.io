// The browser half of a page with data-hydrate (see prerender.ts): React takes
// over the HTML that was rendered at build time, so the page is interactive.
import { StrictMode, createElement, type ComponentType } from 'react';
import { hydrateRoot } from 'react-dom/client';

export function hydrate(Page: ComponentType): void {
  const root = document.getElementById('root');
  if (root) hydrateRoot(root, createElement(StrictMode, null, createElement(Page)));
}
