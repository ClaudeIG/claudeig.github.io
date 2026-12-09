// Name a Planet's page (/name-a-planet/): a short title, then the stage itself.
// Rendered to HTML at build time, then hydrated (data-hydrate in index.html).
import { Container, Faq, PageShell, Section } from '../../src/ui';
import { Stage } from './Stage';

export default function App() {
  return (
    <PageShell app="name-a-planet">
      <Container>
        <section className="nap-head pt-6 sm:pt-10">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Every word has a planet</h1>
          <p className="nap-intro mt-2 max-w-2xl text-base-content/75 sm:mt-3 sm:text-lg">
            Type a name, a pet or a city and meet the one world that belongs to it. Some are 1 in 100,000.
          </p>
          <div className="nap-wrap mt-5 sm:mt-7">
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
                q: 'What does “1 in 1,157 words” mean?',
                a: 'How rare a planet like this one is: the chances of its kind, its rings, its number of moons and its wonders, multiplied. Common planets are about 1 in 10; Legendary ones are 1 in 10,000 or rarer.',
              },
              {
                q: 'What can a planet be?',
                a: 'Lava, ice, ocean, desert, jungle, gardens or a gas giant, with seas, clouds, rings and up to three moons. A few have wonders: northern lights, glowing seas, lightning storms, a comet or two suns. There are 16 discoveries to make.',
              },
              {
                q: 'Is my word saved anywhere?',
                a: 'Only in your browser. The planet is worked out and drawn on your device, and the planets you find are kept there so you can see them again. “Forget my planets” clears them. Nothing is sent to us.',
              },
            ]}
          />
        </Section>
      </Container>
    </PageShell>
  );
}
