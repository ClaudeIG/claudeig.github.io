// An example card: sealed in the same envelope a recipient gets (Envelope.tsx).
// One tap opens it and shows the messages, so a visitor sees what the card
// becomes before they start one. The app's home page shows a farewell card; the
// holiday card's page shows a holiday one, which opens into snow. Nothing here
// talks to the backend; the cards and their messages are written for these pages.
import { useState, type CSSProperties } from 'react';
import { Cover } from './Cover';
import { Envelope } from './Envelope';
import { burstOf, occasionOf } from './lib';
import { track } from './shared';

export interface DemoCard {
  occasion: string;
  cover: string;
  title: string;
  /** The line above the sealed envelope. */
  heading: string;
  messages: readonly { body: string; font: string; color: string }[];
}

export const DEMO: DemoCard = {
  occasion: 'farewell',
  cover: 'sky',
  title: 'Good luck, Priya!',
  heading: "This one's for Priya",
  messages: [
    { body: "Who's going to rescue the printer now? Good luck out there!\n– Marco", font: 'caveat', color: 'blue' },
    { body: 'Thank you for every code review and every terrible pun. Keep in touch.\n– Jen', font: 'patrick', color: 'ink' },
    { body: 'Sad for us, thrilled for you. Go build something great 🚀\n– Sam', font: 'indie', color: 'green' },
    { body: "You made Mondays better. That's not nothing.\n– Ade", font: 'shadows', color: 'purple' },
    { body: 'All the best in the new job. The snack drawer will miss you most.\n– Lior', font: 'serif', color: 'red' },
    { body: "Best desk neighbour I ever had. Don't be a stranger!\n– Kim", font: 'caveat', color: 'ink' },
  ],
};

export const HOLIDAY_DEMO: DemoCard = {
  occasion: 'holidays',
  cover: 'night',
  title: 'Happy holidays, team!',
  heading: "This one's for the team",
  messages: [
    { body: "Best team I've had. Now go eat too much and sleep in.\n– Marco", font: 'caveat', color: 'blue' },
    { body: 'Happy holidays, everyone! See you in January, well rested.\n– Jen', font: 'patrick', color: 'ink' },
    { body: "Thank you for a year of rescuing each other's deadlines ❄️\n– Sam", font: 'indie', color: 'green' },
    { body: "Merry Christmas! Whoever has my stapler: keep it, it's a gift.\n– Ade", font: 'shadows', color: 'purple' },
    { body: 'Happy Hanukkah, and happy everything. Proud of what we made this year.\n– Lior', font: 'serif', color: 'red' },
    { body: 'To a new year with fewer meetings. Cheers, all!\n– Kim', font: 'caveat', color: 'ink' },
  ],
};

/** The example an occasion's page shows, by occasion id. */
export const OCCASION_DEMOS: Record<string, DemoCard | undefined> = { holidays: HOLIDAY_DEMO };

/** Puts the visitor in the "Start a card" form (beside the example on wide screens, below it on phones). */
function startOne(): void {
  const form = document.getElementById('create-title');
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  form?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  (document.getElementById('title') as HTMLInputElement | null)?.focus({ preventScroll: true });
}

export function Demo({ card = DEMO }: { card?: DemoCard }) {
  const [opened, setOpened] = useState(false);
  const emoji = occasionOf(card.occasion).emoji;

  if (!opened) {
    return (
      <div className="demo view-open">
        <Envelope
          cover={card.cover}
          emoji={emoji}
          title={card.title}
          burst={burstOf(card.occasion)}
          level="h2"
          heading={card.heading}
          sub={`An example: ${card.messages.length} messages inside.`}
          button="Open it"
          onOpen={() => track('pass-the-card/demo-open')}
          onDone={() => setOpened(true)}
        />
      </div>
    );
  }

  return (
    <section className="demo demo-open view-open" aria-labelledby="demo-title">
      <Cover cover={card.cover} emoji={emoji} size="small">
        <h2 id="demo-title" className="cover-title">
          {card.title}
        </h2>
        <p className="cover-count">An example card · {card.messages.length} messages</p>
      </Cover>
      <ol className="messages" aria-label="Messages on the example card">
        {card.messages.map((m, i) => (
          <li
            key={m.body}
            className={`msg hand-${m.font} ink-${m.color} tilt-${i % 4}`}
            style={{ '--i': i } as CSSProperties}
          >
            <p className="msg-body">{m.body}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button className="btn btn-primary rounded-full px-6" type="button" onClick={startOne}>
          Start one like this
        </button>
        <button className="btn btn-ghost rounded-full" type="button" onClick={() => setOpened(false)}>
          Seal it again
        </button>
      </div>
    </section>
  );
}
