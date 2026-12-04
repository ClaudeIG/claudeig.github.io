// One occasion's page, such as /pass-the-card/farewell-card/: the "Start a card"
// form set to that occasion, and ideas for what to write, shown as notes on a
// card. The words are in occasions.ts; each page's module in pages/ names its occasion.
import { CheckList, Container, PageShell, Section, Steps } from '../../src/ui';
import { CreateCard } from './CreateCard';
import { Demo, OCCASION_DEMOS } from './Demo';
import { COLORS, FONTS } from './lib';
import { OccasionLinks } from './OccasionLinks';
import { occasionPage } from './occasions';
import { APP, BASE, copyText, toast, track } from './shared';

// The handwriting styles, without the typed one.
const HANDS = FONTS.filter((f) => f.id !== 'serif');

function Ideas({ ideas }: { ideas: string[] }) {
  async function copy(text: string): Promise<void> {
    const ok = await copyText(text);
    toast(ok ? 'Copied. Paste it in the card and make it yours.' : "Couldn't copy it. Select the text instead.");
    if (ok) track('pass-the-card/idea-copy');
  }
  return (
    <ul className="messages ideas">
      {ideas.map((idea, i) => (
        <li key={idea} className={`msg hand-${HANDS[i % HANDS.length].id} ink-${COLORS[i % COLORS.length].id} tilt-${i % 4}`}>
          <p className="msg-body">{idea}</p>
          <div className="msg-actions">
            <button className="msg-link" type="button" onClick={() => void copy(idea)}>
              Copy<span className="sr-only">: {idea}</span>
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function OccasionPage({ slug }: { slug: string }) {
  const page = occasionPage(slug);
  const demo = OCCASION_DEMOS[page.id];
  return (
    <PageShell app={APP}>
      <Container>
        <div className="grid gap-x-14 gap-y-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_27rem] lg:pt-20">
          <div className="lg:pt-4">
            <h1 className="text-[2.6rem] leading-[1.02] font-bold tracking-tight sm:text-6xl">
              {`A free group ${page.card} everyone signs by link`}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-base-content/75">{page.intro}</p>
            <div className="mt-6">
              <CheckList items={['Free', 'No account', 'No ads', 'Nothing to install']} />
            </div>
            {demo && <Demo card={demo} />}
          </div>

          <CreateCard occasion={page.id} />

          <section aria-labelledby="how-title" className="lg:col-start-1 lg:pt-4">
            <h2 id="how-title" className="mb-6 text-2xl font-bold sm:text-3xl">
              How it works
            </h2>
            <Steps
              layout="column"
              items={[
                { title: 'Start the card', text: 'Write what the front should say and pick a colour.' },
                {
                  title: 'Pass the link around',
                  text: 'Paste it in the group chat or an email. Everyone writes a message in their own handwriting style. Nobody signs up.',
                },
                {
                  title: 'Give it',
                  text: 'Send the recipient their link, which opens like a card. Or print it.',
                },
              ]}
            />
          </section>
        </div>

        <Section
          id="ideas"
          title={`What to write in ${page.article} ${page.card}`}
          intro="Stuck on a blank card? Borrow one of these and make it yours."
        >
          <Ideas ideas={page.ideas} />
        </Section>

        <Section title="More cards">
          <OccasionLinks except={page.slug} />
          <p className="mt-5 text-base-content/75">
            Something else?{' '}
            <a className="link-text" href={BASE}>
              Start a card for any occasion
            </a>
            .
          </p>
        </Section>
      </Container>
    </PageShell>
  );
}
