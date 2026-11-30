// The store's home page (/): every app in apps.json, in its order. Static: no
// JavaScript is sent for this page.
import { AppIcon, Container, FEEDBACK_URL, PageShell, PlusIcon, appHref } from '../ui';
import { isNew, type StoreApp } from './apps';
import { APPS } from './registry';

function AppTile({ app, fresh }: { app: StoreApp; fresh: boolean }) {
  return (
    <a
      href={appHref(app.slug)}
      className="flex h-full items-center gap-3.5 rounded-box border border-base-300 bg-base-100 p-4 transition-colors hover:border-primary/50 hover:bg-base-200/60 sm:gap-4 sm:p-5"
    >
      <AppIcon app={app} size="lg" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-display text-lg leading-tight font-bold">{app.name}</span>
          {fresh && <span className="badge badge-secondary badge-sm font-semibold">New</span>}
        </span>
        <span className="mt-1 block text-[0.95rem] leading-snug text-base-content/70">{app.tagline}</span>
      </span>
      <span className="app-open btn btn-primary btn-sm rounded-full px-4" aria-hidden="true">
        Open
      </span>
    </a>
  );
}

function SuggestTile() {
  return (
    <a
      href={FEEDBACK_URL}
      className="flex h-full items-center gap-3.5 rounded-box border border-dashed border-base-content/20 p-4 transition-colors hover:border-primary/50 hover:bg-base-200/60 sm:gap-4 sm:p-5"
    >
      <span
        aria-hidden="true"
        className="grid size-14 shrink-0 place-items-center rounded-2xl border border-dashed border-base-content/25 text-base-content/50 sm:size-16 sm:rounded-[1.15rem]"
      >
        <PlusIcon className="size-7" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg leading-tight font-bold">More on the way</span>
        <span className="mt-1 block text-[0.95rem] leading-snug text-base-content/70">Missing a tool? Tell us.</span>
      </span>
      <span className="btn btn-outline btn-primary btn-sm rounded-full px-4" aria-hidden="true">
        Suggest
      </span>
    </a>
  );
}

export default function HomePage() {
  // "New" badges are decided when the site is built, which happens every day.
  const today = new Date();
  return (
    <PageShell>
      <Container>
        <section className="pt-14 pb-10 sm:pt-24 sm:pb-14">
          <h1 className="text-6xl leading-[0.95] font-bold tracking-tight sm:text-8xl">Free apps</h1>
          <p className="mt-5 max-w-xl text-lg text-base-content/70 sm:text-xl">
            Small web apps, free to use. No account, no ads, nothing to install.
          </p>
        </section>

        <section aria-labelledby="apps-title">
          <h2 id="apps-title" className="sr-only">
            The apps
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {APPS.map((app) => (
              <li key={app.slug}>
                <AppTile app={app} fresh={isNew(app, today)} />
              </li>
            ))}
            <li>
              <SuggestTile />
            </li>
          </ul>
        </section>
      </Container>
    </PageShell>
  );
}
