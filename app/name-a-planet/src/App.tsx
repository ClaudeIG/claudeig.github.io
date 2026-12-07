// Name a Planet's page (/name-a-planet/): a short title, then the stage itself.
// Rendered to HTML at build time, then hydrated (data-hydrate in index.html).
import { Container, Faq, PageShell, Section } from '../../src/ui';
import { Stage } from './Stage';

export default function App() {
  return (
    <PageShell app="name-a-planet">
      <Container>
        <section className="pt-6 sm:pt-10">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Every word has a planet</h1>
          <p className="mt-2 max-w-2xl text-base-content/75 sm:mt-3 sm:text-lg">
            Type a name, a pet or a city, and meet the one world that belongs to it. Drag to turn it.
          </p>
          <div className="mt-5 sm:mt-7">
            <Stage />
          </div>
        </section>

        <Section title="Good to know">
          <Faq
            items={[
              {
                q: 'Is it the same planet for everyone?',
                a: 'Yes. A word always makes the same planet, on every phone and computer, so the planet you send is the one your friend sees. Capital letters don’t matter.',
              },
              {
                q: 'How do I send someone a planet?',
                a: 'Copy its link, or send it with your phone’s share button. The word is in the link, so whoever opens it lands on the same planet.',
              },
              {
                q: 'Is my word saved anywhere?',
                a: 'No. The planet is worked out and drawn in your browser. The word is only in the link, and it’s never sent to us.',
              },
              {
                q: 'What can a planet be?',
                a: 'Lava, ice, ocean, desert, jungle, gardens or a gas giant, with seas, clouds, polar caps, rings and up to three moons. Some are rare: keep typing.',
              },
            ]}
          />
        </Section>
      </Container>
    </PageShell>
  );
}
