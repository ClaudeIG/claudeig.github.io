// The app's stage: a planet in a dark sky, the word it belongs to, and one
// field to type another. The page (App.tsx) wraps this in the site's frame.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { coreAction, track } from '../../src/shared/analytics';
import { copyText, toast } from '../../src/shared/dom';
import { CopyIcon, ShareIcon } from '../../src/ui';
import { createPlanetView, type PlanetView } from './renderer';
import { cleanWord, MAX_WORD, planetOf, summaryOf, wordFromHash, wordToHash, type Planet } from './traits';

const APP = 'name-a-planet';
const ADDRESS = 'https://claudeig.github.io/name-a-planet/';

/** The link to a word's planet, as sent to other people: never with a marker of ours. */
export function linkTo(word: string): string {
  return ADDRESS + wordToHash(word);
}

function factsOf(planet: Planet): { term: string; detail: string }[] {
  const f = planet.facts;
  return [
    { term: 'Radius', detail: `${f.radiusKm.toLocaleString('en-US')} km` },
    { term: 'Gravity', detail: `${f.gravity.toFixed(2)} g` },
    { term: 'A day', detail: `${f.dayHours} hours` },
    { term: 'A year', detail: `${f.yearDays.toLocaleString('en-US')} days` },
    { term: 'Temperature', detail: `${f.tempC.toLocaleString('en-US')} °C` },
    { term: 'Moons', detail: planet.moons.length ? String(planet.moons.length) : 'None' },
  ];
}

export function Stage({ first = 'Luna' }: { first?: string }) {
  // The same word at build time and in the browser; the link's word arrives in an effect.
  const [word, setWord] = useState(first);
  const [typed, setTyped] = useState('');
  const [drawn, setDrawn] = useState(true);
  const [canShare, setCanShare] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<PlanetView | null>(null);
  const planet = planetOf(word);

  // A planet someone sent: the word after the #, now and whenever it changes.
  useEffect(() => {
    const read = () => {
      const sent = wordFromHash(location.hash);
      if (sent) setWord(sent);
    };
    read();
    setCanShare(typeof navigator.share === 'function');
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  useEffect(() => {
    if (!canvas.current) return;
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const made = createPlanetView(canvas.current, planetOf(word), { calm, onTurn: () => track(`${APP}/turn`) });
    view.current = made;
    setDrawn(made !== null);
    return () => {
      made?.destroy();
      view.current = null;
    };
    // Made once; later words go through setPlanet below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.setPlanet(planetOf(word));
  }, [word]);

  const find = (e: FormEvent) => {
    e.preventDefault();
    const next = cleanWord(typed);
    if (!next) return;
    setWord(next);
    setTyped('');
    // In the address bar, so the page can be reloaded, bookmarked or copied as it is.
    history.replaceState(null, '', wordToHash(next));
    coreAction(APP);
  };

  const copy = async () => {
    const ok = await copyText(linkTo(planet.word));
    toast(ok ? 'Link copied' : 'Could not copy the link');
    if (ok) {
      track(`${APP}/share`);
      coreAction(APP);
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: `Planet ${planet.word}`, text: `This is planet ${planet.word}: ${summaryOf(planet)}.`, url: linkTo(planet.word) });
      track(`${APP}/share`);
      coreAction(APP);
    } catch {
      // Closed the share sheet: nothing to do.
    }
  };

  const keys = (e: KeyboardEvent) => {
    const by: Record<string, [number, number]> = {
      ArrowLeft: [-0.5, 0],
      ArrowRight: [0.5, 0],
      ArrowUp: [0, -0.35],
      ArrowDown: [0, 0.35],
    };
    const step = by[e.key];
    if (!step || !view.current) return;
    e.preventDefault();
    view.current.turn(step[0], step[1]);
  };

  return (
    <div className="nap">
      <section className="nap-stage" aria-label="A planet">
        {drawn ? (
          <canvas
            ref={canvas}
            className="nap-canvas"
            role="img"
            tabIndex={0}
            aria-label={`Planet ${planet.word}: ${summaryOf(planet)}. Drag, or use the arrow keys, to turn it.`}
            onKeyDown={keys}
          />
        ) : (
          <div className="nap-still">
            <img src="/og/name-a-planet.jpg" alt="Three planets: a lava world, an ice world with rings and an ocean world" width={1200} height={630} />
            <p>This browser can't draw the planet live (it needs WebGL 2). Its facts are below.</p>
          </div>
        )}
        <div className="nap-name" aria-live="polite">
          <p className="nap-kind">{planet.kindName}</p>
          <h2 className="nap-word" dir="auto">
            {planet.word}
          </h2>
          {planet.rare.length > 0 && (
            <ul className="nap-rare" aria-label="What few planets have">
              {planet.rare.map((trait) => (
                <li key={trait}>{trait}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <form className="mt-5 flex items-end gap-2 sm:mt-6 sm:gap-3" onSubmit={find}>
        <div className="min-w-0 grow">
          <label htmlFor="nap-word" className="mb-2 block font-semibold">
            Type any word
          </label>
          <input
            id="nap-word"
            className="input input-lg w-full rounded-full"
            dir="auto"
            maxLength={MAX_WORD * 2}
            placeholder="A pet, a city, a friend…"
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="go"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        <button className="btn btn-primary btn-lg shrink-0 rounded-full px-5 sm:px-8" type="submit" aria-label="Find its planet">
          <span>
            Find<span className="hidden sm:inline"> its planet</span>
          </span>
        </button>
      </form>
      <p className="mt-3 text-sm text-base-content/70">Every word has exactly one planet, the same for everyone. The word stays in your browser.</p>

      <div className="mt-8 grid gap-6 sm:grid-cols-[1fr_auto] sm:items-start">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {factsOf(planet).map((fact) => (
            <div key={fact.term}>
              <dt className="text-sm text-base-content/70">{fact.term}</dt>
              <dd className="text-lg font-semibold">{fact.detail}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <button className="btn rounded-full" type="button" onClick={copy}>
            <CopyIcon /> Copy this planet's link
          </button>
          {canShare && (
            <button className="btn rounded-full" type="button" onClick={share}>
              <ShareIcon /> Send it to someone
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
