// Pass the Card's home page (/pass-the-card/): start a card. Rendered to HTML at
// build time, then hydrated (data-hydrate in index.html).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckList, Container, Faq, PageShell, Section, Steps, aboutHref } from '../../src/ui';
import { Cover } from './Cover';
import { CARD_PATH, COVERS, LIMITS, OCCASIONS, countChars, errorText, occasionOf } from './lib';
import { APP, ApiError, api, store, track, type MyCard } from './shared';

// Radio buttons that look like chips. The input stays in the page for keyboards and screen readers.
const CHIP =
  'btn h-10 rounded-full border-base-300 bg-base-100 px-3.5 text-sm font-medium shadow-none peer-checked:border-primary peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary';

function CreateCard() {
  const [occasion, setOccasion] = useState<string>(OCCASIONS[0].id);
  const [cover, setCover] = useState<string>(OCCASIONS[0].cover);
  const [coverTouched, setCoverTouched] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<{ text: string; error: boolean }>({ text: '', error: false });
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const chosen = occasionOf(occasion);

  function pickOccasion(id: string): void {
    setOccasion(id);
    if (!coverTouched) setCover(occasionOf(id).cover);
  }

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) {
      setStatus({ text: `Give the card a title first, for example "${chosen.example}"`, error: true });
      titleRef.current?.focus();
      return;
    }
    if (countChars(clean) > LIMITS.title || countChars(note) > LIMITS.note) {
      setStatus({ text: 'The title or the note is too long.', error: true });
      return;
    }
    setBusy(true);
    setStatus({ text: 'Making your card…', error: false });
    try {
      const card = await api<{ id: string; manageKey: string }>('POST', '/cards', {
        body: { occasion, cover, title: clean, note: note.trim() },
      });
      store.setManage(card.id, card.manageKey);
      store.addMyCard({ id: card.id, title: clean, at: Date.now() });
      try {
        sessionStorage.setItem('ptc.created', card.id);
      } catch {
        // The card page then simply skips the "just created" greeting.
      }
      track('card-create');
      location.href = `${CARD_PATH}#${card.id}`;
    } catch (e) {
      setStatus({ text: errorText(e instanceof ApiError ? e.code : 'unavailable'), error: true });
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="create-title"
      className="self-start rounded-box border border-base-300 bg-base-100 shadow-[0_24px_60px_-30px_rgba(23,32,51,0.35)] lg:col-start-2 lg:row-span-2 lg:row-start-1"
    >
      <div className="p-3 pb-0" aria-hidden="true">
        <Cover cover={cover} emoji={chosen.emoji} size="small">
          <p className="cover-title">{title.trim() || chosen.example}</p>
        </Cover>
      </div>
      <form id="create-form" noValidate onSubmit={(e) => void onSubmit(e)} className="space-y-6 p-5 sm:p-6">
        <h2 id="create-title" className="text-2xl font-bold">
          Start a card
        </h2>

        <fieldset>
          <legend className="mb-2.5 font-semibold">What's the occasion?</legend>
          <div className="flex flex-wrap gap-2" id="occasions">
            {OCCASIONS.map((o) => (
              <label key={o.id} className="cursor-pointer">
                <input
                  type="radio"
                  name="occasion"
                  value={o.id}
                  checked={occasion === o.id}
                  onChange={() => pickOccasion(o.id)}
                  className="peer sr-only"
                />
                <span className={CHIP}>
                  <span aria-hidden="true">{o.emoji}</span>
                  {o.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="title" className="mb-2 block font-semibold">
            What should the front of the card say?
          </label>
          <input
            ref={titleRef}
            type="text"
            id="title"
            name="title"
            maxLength={LIMITS.title}
            autoComplete="off"
            placeholder={chosen.example}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input input-lg w-full"
          />
        </div>

        <fieldset>
          <legend className="mb-2.5 font-semibold">Cover colour</legend>
          <div className="flex flex-wrap gap-3" id="covers">
            {COVERS.map((c) => (
              <label key={c.id} title={c.label} className="cursor-pointer">
                <input
                  type="radio"
                  name="cover"
                  value={c.id}
                  checked={cover === c.id}
                  onChange={() => {
                    setCover(c.id);
                    setCoverTouched(true);
                  }}
                  className="peer sr-only"
                />
                <span
                  className={`swatch cover-${c.id} block size-10 rounded-full ring-2 ring-base-300 ring-offset-2 ring-offset-base-100 peer-checked:ring-[3px] peer-checked:ring-primary peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-primary`}
                />
                <span className="sr-only">{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="note" className="mb-2 block font-semibold">
            A note for the people signing <span className="font-normal text-base-content/70">(optional)</span>
          </label>
          <textarea
            id="note"
            name="note"
            rows={2}
            maxLength={LIMITS.note}
            placeholder="Her last day is Friday. Please sign by Thursday!"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="textarea w-full text-base"
          />
        </div>

        <div className="space-y-3">
          <p
            id="create-status"
            role="status"
            aria-live="polite"
            className={`text-sm font-medium empty:hidden ${status.error ? 'text-error' : 'text-base-content/70'}`}
          >
            {status.text}
          </p>
          <button id="create-submit" className="btn btn-primary btn-lg w-full rounded-full" type="submit" disabled={busy}>
            {busy && <span className="loading loading-spinner loading-sm" aria-hidden="true" />}
            Create the card
          </button>
          <p className="text-sm text-base-content/70">
            You get one link to share. Anyone who has it can read and sign the card. It is kept for one year, and you can
            delete it sooner.
          </p>
        </div>
        <noscript>
          <p className="text-error">This page needs JavaScript to create a card.</p>
        </noscript>
      </form>
    </section>
  );
}

/** Cards made on this device. Read after the page loads, so the built HTML stays the same for everyone. */
function MyCards() {
  const [cards, setCards] = useState<MyCard[]>([]);
  useEffect(() => setCards(store.myCards()), []);
  if (cards.length === 0) return null;
  return (
    <section id="my-cards" aria-labelledby="my-cards-title" className="mt-10">
      <h2 id="my-cards-title" className="text-lg font-bold">
        Your cards on this device
      </h2>
      <ul className="mt-3 divide-y divide-base-300 overflow-hidden rounded-box border border-base-300">
        {cards.map((c) => (
          <li key={c.id}>
            <a
              href={`${CARD_PATH}#${c.id}`}
              className="flex items-center justify-between gap-4 px-4 py-3 font-medium hover:bg-base-200"
            >
              <span className="truncate">{c.title || 'Untitled card'}</span>
              <span className="shrink-0 text-sm text-primary">Open</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function HomePage() {
  return (
    <PageShell app={APP}>
      <Container>
        <div className="grid gap-x-14 gap-y-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_27rem] lg:pt-20">
          <div className="lg:pt-4">
            <h1 className="text-[2.6rem] leading-[1.02] font-bold tracking-tight sm:text-6xl">
              A group card everyone signs, by link
            </h1>
            <p className="mt-5 max-w-xl text-lg text-base-content/75">
              The card that gets passed around the office in an envelope, as a link. Start one in 15 seconds, drop the
              link in your group chat, and everyone adds a message.
            </p>
            <div className="mt-6">
              <CheckList items={['Free', 'No account', 'No ads', 'Nothing to install']} />
            </div>
            <MyCards />
          </div>

          <CreateCard />

          <section aria-labelledby="how-title" className="lg:col-start-1 lg:pt-4">
            <h2 id="how-title" className="mb-6 text-2xl font-bold sm:text-3xl">
              How it works
            </h2>
            <Steps
              layout="column"
              items={[
                { title: 'Start a card', text: 'Pick the occasion, write what the front should say. Done.' },
                {
                  title: 'Pass the link around',
                  text: 'Paste it in the team chat, the family group or an email. Everyone who opens it writes a message in their own handwriting style and ink colour. Nobody signs up for anything.',
                },
                {
                  title: 'Give it',
                  text: 'When everyone has signed, send the recipient their link, which opens like a card. Or print it.',
                },
              ]}
            />
          </section>
        </div>

        <Section title="Good for">
          <p className="max-w-3xl text-lg text-base-content/80">
            A farewell card for a coworker, a birthday card from the whole team, a retirement card, a get-well card, a
            thank-you card for a teacher from the class, a new-baby card, or a holiday card for people spread over
            several cities.
          </p>
        </Section>

        <Section title="Questions">
          <div className="max-w-3xl">
            <Faq
              items={[
                {
                  q: 'Is it really free?',
                  a: 'Yes. There is no paid plan, no ads and no "upgrade to see all messages". A card takes up to 300 messages. Cards are text only (no photos, GIFs or videos), which is why it costs almost nothing to run.',
                },
                {
                  q: 'Who can see a card?',
                  a: "Only people who have its link. Cards are not listed anywhere and search engines are told not to index them. Don't write anything on a card you wouldn't write on a paper one.",
                },
                {
                  q: 'Can I fix or remove a message?',
                  a: 'Signers can edit or delete their own message from the device they wrote it on. The organiser can remove any message, close the card for signing, or delete the whole card.',
                },
                {
                  q: 'What do you store?',
                  a: (
                    <>
                      The card's title and note, and the messages. No names, emails or accounts, and no cookies.
                      Everything is deleted after one year. Details are on the{' '}
                      <a className="link-text" href={aboutHref(APP)}>
                        About page
                      </a>
                      .
                    </>
                  ),
                },
              ]}
            />
          </div>
        </Section>
      </Container>
    </PageShell>
  );
}
