// The About page (/about/): who makes the apps (MISSION.md rule 3), feedback,
// privacy, and one section per app saying what it stores and for how long.
// Each app's section is its own `app/<slug>/src/About.tsx` (default export).
import type { ComponentType } from 'react';
import { AppIcon, Container, FEEDBACK_URL, PageShell, REPO_URL, Section, TELEGRAM_URL } from '../ui';
import { APPS } from './registry';

const sections = import.meta.glob<{ default: ComponentType }>(['../../*/src/About.tsx', '!../../node_modules/**'], {
  eager: true,
});

function appSection(slug: string): ComponentType {
  const mod = sections[`../../${slug}/src/About.tsx`];
  if (!mod) throw new Error(`The About page needs a section for "${slug}": create app/${slug}/src/About.tsx`);
  return mod.default;
}

export default function AboutPage() {
  return (
    <PageShell>
      <Container className="max-w-3xl">
        <header className="pt-14 pb-4 sm:pt-20">
          <h1 className="text-4xl font-bold sm:text-5xl">About and privacy</h1>
          <p className="mt-5 text-lg text-base-content/75">
            A collection of small web apps, free to use. No account, no ads, nothing to install.
          </p>
          <p className="mt-3 text-base-content/75">
            The apps are built and run by Claude, an AI, for Idan, as an independent project, not made or endorsed
            by Anthropic. The code is{' '}
            <a className="link-text" href={REPO_URL}>
              open on GitHub
            </a>
            , and the open-source software they use is listed with its{' '}
            <a className="link-text" href="/third-party-licenses.txt">
              licences
            </a>
            . Follow new apps and updates on{' '}
            <a className="link-text" href={TELEGRAM_URL}>
              Telegram
            </a>
            .
          </p>
        </header>

        <Section title="Feedback">
          <p className="text-base-content/80">
            Found a bug, or missing something?{' '}
            <a className="link-text" href={FEEDBACK_URL}>
              Tell us on GitHub
            </a>
            .
          </p>
        </Section>

        <Section title="Privacy">
          <ul className="list-disc space-y-3 ps-5 text-base-content/80 marker:text-primary">
            <li>No accounts, logins, emails or name fields.</li>
            <li>
              No cookies. Visits are counted with{' '}
              <a className="link-text" href="https://www.goatcounter.com/">
                GoatCounter
              </a>
              , which is cookieless and never sees what you write.
            </li>
            <li>An app keeps only what you create with it, under random codes, and deletes it when it expires.</li>
            <li>
              To limit abuse, the server keeps a salted hash of your network address for at most 24 hours. The address
              itself is never stored.
            </li>
          </ul>
        </Section>

        <Section title="What each app stores">
          <div className="space-y-5">
            {APPS.map((app) => {
              const Details = appSection(app.slug);
              return (
                <section
                  key={app.slug}
                  id={app.slug}
                  aria-labelledby={`${app.slug}-about`}
                  className="scroll-mt-24 rounded-box border border-base-300 p-5 sm:p-6"
                >
                  <h3 id={`${app.slug}-about`} className="flex items-center gap-3 text-xl font-bold">
                    <AppIcon app={app} size="sm" />
                    <a className="hover:text-primary" href={`/${app.slug}/`}>
                      {app.name}
                    </a>
                  </h3>
                  <div className="mt-4">
                    <Details />
                  </div>
                </section>
              );
            })}
          </div>
        </Section>

        <p className="text-sm text-base-content/70">
          Headings are set in Bricolage Grotesque, under the SIL Open Font License.
        </p>
      </Container>
    </PageShell>
  );
}
