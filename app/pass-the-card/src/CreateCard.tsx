// The "Start a card" form, on Pass the Card's home page and on every occasion page.
import { useRef, useState, type FormEvent } from 'react';
import { Cover } from './Cover';
import { CARD_PATH, COVERS, LIMITS, OCCASIONS, countChars, errorText, occasionOf } from './lib';
import { ApiError, api, store, track, withMarker } from './shared';

// Radio buttons that look like chips. The input stays in the page for keyboards and screen readers.
const CHIP =
  'btn h-10 rounded-full border-base-300 bg-base-100 px-3.5 text-sm font-medium shadow-none peer-checked:border-primary peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary';

/** `occasion` is the one the form starts on: an occasion page passes its own. */
export function CreateCard({ occasion: initial = OCCASIONS[0].id }: { occasion?: string }) {
  const [occasion, setOccasion] = useState<string>(initial);
  const [cover, setCover] = useState<string>(occasionOf(initial).cover);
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
      // Keeps ?no-analytics on when this page has it (src/shared/no-analytics.ts).
      location.href = withMarker(`${CARD_PATH}#${card.id}`);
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
          <p className="cover-title" dir="auto">
            {title.trim() || chosen.example}
          </p>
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
            dir="auto"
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
            dir="auto"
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
