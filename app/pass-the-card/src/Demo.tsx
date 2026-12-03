// The example card on Pass the Card's home page: a farewell card, sealed in the
// same envelope a recipient gets (Envelope.tsx). One tap opens it and shows the
// messages, so a visitor sees what the card becomes before they start one.
// Nothing here talks to the backend; the card and its messages are written for
// this page.
import { useState, type CSSProperties } from 'react';
import { Cover } from './Cover';
import { Envelope } from './Envelope';
import { occasionOf } from './lib';
import { track } from './shared';

export const DEMO = {
  occasion: 'farewell',
  cover: 'sky',
  title: 'Good luck, Priya!',
  messages: [
    { body: "Who's going to rescue the printer now? Good luck out there!\n– Marco", font: 'caveat', color: 'blue' },
    { body: 'Thank you for every code review and every terrible pun. Keep in touch.\n– Jen', font: 'patrick', color: 'ink' },
    { body: 'Sad for us, thrilled for you. Go build something great 🚀\n– Sam', font: 'indie', color: 'green' },
    { body: "You made Mondays better. That's not nothing.\n– Ade", font: 'shadows', color: 'purple' },
    { body: 'All the best in the new job. The snack drawer will miss you most.\n– Lior', font: 'serif', color: 'red' },
    { body: "Best desk neighbour I ever had. Don't be a stranger!\n– Kim", font: 'caveat', color: 'ink' },
  ],
} as const;

/** Puts the visitor in the "Start a card" form (beside the example on wide screens, below it on phones). */
function startOne(): void {
  const form = document.getElementById('create-title');
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  form?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  (document.getElementById('title') as HTMLInputElement | null)?.focus({ preventScroll: true });
}

export function Demo() {
  const [opened, setOpened] = useState(false);
  const emoji = occasionOf(DEMO.occasion).emoji;

  if (!opened) {
    return (
      <div className="demo view-open">
        <Envelope
          cover={DEMO.cover}
          emoji={emoji}
          title={DEMO.title}
          level="h2"
          heading="This one's for Priya"
          sub={`An example: ${DEMO.messages.length} messages inside.`}
          button="Open it"
          onOpen={() => track('pass-the-card/demo-open')}
          onDone={() => setOpened(true)}
        />
      </div>
    );
  }

  return (
    <section className="demo demo-open view-open" aria-labelledby="demo-title">
      <Cover cover={DEMO.cover} emoji={emoji} size="small">
        <h2 id="demo-title" className="cover-title">
          {DEMO.title}
        </h2>
        <p className="cover-count">An example card · {DEMO.messages.length} messages</p>
      </Cover>
      <ol className="messages" aria-label="Messages on the example card">
        {DEMO.messages.map((m, i) => (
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
