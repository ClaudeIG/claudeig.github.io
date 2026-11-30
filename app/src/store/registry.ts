// The apps in the store, from app/apps.json: the home page's tiles, the About
// page's sections and every app's header read them from here.
import registry from '../../apps.json';
import type { StoreApp } from './apps';

/** Every app in the store, in the order of apps.json. */
export const APPS: StoreApp[] = (registry as { apps: StoreApp[] }).apps;

/** One app's entry. Throws for a slug that isn't in apps.json, so a typo fails the build. */
export function appBySlug(slug: string): StoreApp {
  const app = APPS.find((a) => a.slug === slug);
  if (!app) throw new Error(`"${slug}" is not in app/apps.json`);
  return app;
}
