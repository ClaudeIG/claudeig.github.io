// The app's stage: a planet in a dark sky, the word it belongs to and how rare
// it is, one field to type another, and the planets found so far with the
// discoveries they add up to. The page (App.tsx) wraps this in the site's frame.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { coreAction, track } from '../../src/shared/analytics';
import { copyText, toast } from '../../src/shared/dom';
import { CopyIcon, ImageIcon, ShareIcon, ShuffleIcon } from '../../src/ui';
import { addFound, DISCOVERIES, discoveredBy, discoveriesOf, forgetFound, loadFound, rarestOf } from './found';
import { makePicture, pictureName } from './picture';
import { ARRIVAL, createPlanetView, paintStill, type PlanetView } from './renderer';
import { chord, discovery, setSoundWanted, soundWanted, whoosh } from './sound';
import { cleanWord, funFactsOf, MAX_WORD, planetOf, summaryOf, WONDERS, wordFromHash, wordToHash, type Planet } from './traits';
import { RANDOM_WORDS } from './words';

const APP = 'name-a-planet';
const ADDRESS = 'https://idangibauto.github.io/name-a-planet/';

/** The link to a word's planet, as sent to other people: never with a marker of ours. */
export function linkTo(word: string): string {
  return ADDRESS + wordToHash(word);
}

/** Everything a planet has, in one phrase: "a garden world with 1 moon, crimson forests and a comet". */
export function likeThis(planet: Planet): string {
  const extras = [
    ...planet.rare.filter((r) => r.endsWith('forests')).map((r) => r.toLowerCase()),
    ...(planet.lights ? ['city lights'] : []),
    ...planet.wonders.map((id) => WONDERS[id].name.toLowerCase()),
  ];
  if (!extras.length) return summaryOf(planet);
  const list = extras.length === 1 ? extras[0] : `${extras.slice(0, -1).join(', ')} and ${extras[extras.length - 1]}`;
  return `${summaryOf(planet)}, ${list}`;
}

/**
 * What a message says about a planet: its tier and how rare it is, and an invitation.
 * After beating a planet someone sent, it says so: the answer to send back.
 */
export function shareText(planet: Planet, beaten?: Planet | null): string {
  if (beaten && beaten.key !== planet.key && planet.oneIn > beaten.oneIn) {
    return `Planet ${planet.word} (1 in ${planet.oneIn.toLocaleString('en-US')}) is rarer than planet ${beaten.word} (1 in ${beaten.oneIn.toLocaleString('en-US')}). Can your word beat it?`;
  }
  return `Planet ${planet.word} is ${/^[AEIOU]/.test(planet.tier) ? 'an' : 'a'} ${planet.tier} world: about 1 in ${planet.oneIn.toLocaleString('en-US')} words makes one like it. What's yours?`;
}

const n = (x: number) => x.toLocaleString('en-US');

/**
 * A planet that came by someone's link is a challenge: can a word of yours make a rarer one?
 * What the sky says about it: before an answer (the sent planet is on show), and after.
 */
export function duelOf(planet: Planet, rival: Planet): { state: 'open' | 'won' | 'lost' | 'tie'; top: string; line: string } {
  if (planet.key === rival.key) {
    return { state: 'open', top: 'Someone sent you this planet', line: `Can your word beat 1 in ${n(rival.oneIn)}?` };
  }
  if (planet.oneIn > rival.oneIn) {
    return { state: 'won', top: `Rarer than ${rival.word}`, line: `1 in ${n(planet.oneIn)} beats 1 in ${n(rival.oneIn)}` };
  }
  if (planet.oneIn === rival.oneIn) {
    return { state: 'tie', top: `As rare as ${rival.word}`, line: `Both are 1 in ${n(rival.oneIn)}` };
  }
  return { state: 'lost', top: `${rival.word} is still rarer`, line: `1 in ${n(planet.oneIn)} against 1 in ${n(rival.oneIn)}` };
}

const css = (c: readonly number[], alpha = 1) => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(' ')} / ${alpha})`;

/**
 * Where the planet can't be drawn live (no WebGL2): a plain disc in the word's own colours,
 * lit from the upper left, so the stage still shows this word's planet and never another one's.
 */
export function discOf(planet: Planet): { background: string; boxShadow: string } {
  const [a, b, c, d, e] = planet.palette;
  const surface =
    planet.kind === 'gas'
      ? `linear-gradient(172deg, ${css(a)} 8%, ${css(b)} 26%, ${css(c)} 44%, ${css(d)} 62%, ${css(b)} 80%, ${css(a)} 96%)`
      : `radial-gradient(circle at 34% 30%, ${css(e)} 0%, ${css(d)} 22%, ${css(c)} 44%, ${css(b)} 68%, ${css(a)} 100%)`;
  return {
    background: `radial-gradient(circle at 30% 26%, rgb(255 255 255 / 0.22), rgb(0 0 0 / 0) 46%, rgb(0 0 0 / 0.78) 100%), ${surface}`,
    boxShadow: `0 0 2.75rem ${css(planet.atmosphere, 0.5)}`,
  };
}

const thumbs = new Map<string, string>();

type How = 'typed' | 'random' | 'link' | 'pick';

export function Stage({ first = 'Luna' }: { first?: string }) {
  // The same at build time and in the browser; what lives in the browser arrives in effects.
  const [word, setWord] = useState(first);
  const [typed, setTyped] = useState('');
  const [drawn, setDrawn] = useState(true);
  const [revealed, setRevealed] = useState(true);
  const [news, setNews] = useState<string[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [sound, setSound] = useState(true);
  const [canShare, setCanShare] = useState(false);
  const [saving, setSaving] = useState(false);
  // The word of a planet someone sent: a rarity to beat, for this visit.
  const [rival, setRival] = useState<string | null>(null);
  const rivalRef = useRef<Planet | null>(null);
  const [, setThumbsReady] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<PlanetView | null>(null);
  const calm = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const foundRef = useRef<string[]>([]);
  const soundRef = useRef(true);
  const shownRef = useRef(planetOf(first).key);
  // What to do when the planet in the sky has landed: the renderer says when, so a slow phone waits for it.
  const onLanded = useRef<(() => void) | null>(null);
  const shelf = useRef<HTMLUListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const sky = useRef<HTMLElement>(null);

  // At a desk the next thing to do is type, so the field is ready for it.
  // Not on a touch screen: focus there opens the keyboard over the planet.
  useEffect(() => {
    if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
      field.current?.focus({ preventScroll: true });
    }
  }, []);
  const planet = planetOf(word);

  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));

  // A long shelf scrolls sideways: keep the planet on show in view there, without moving the page.
  useEffect(() => {
    const list = shelf.current;
    const current = list?.querySelector<HTMLElement>('.is-current');
    if (!list || !current) return;
    const outer = list.getBoundingClientRect();
    const inner = current.getBoundingClientRect();
    if (inner.left < outer.left) list.scrollLeft -= outer.left - inner.left + 8;
    else if (inner.right > outer.right) list.scrollLeft += inner.right - outer.right + 8;
  }, [planet.key, found]);

  /** Brings a planet in: the fly-in, then its tier, its chord and anything found for the first time. */
  const show = (raw: string, how: How) => {
    const next = planetOf(raw);
    const before = discoveredBy(foundRef.current);
    const fresh = discoveriesOf(next).filter((id) => !before.has(id));
    if (how !== 'pick') {
      foundRef.current = addFound(foundRef.current, next.word);
      setFound(foundRef.current);
    }
    setWord(next.word);
    shownRef.current = next.key;
    view.current?.setPlanet(next);
    // In the address bar, so the page can be reloaded, bookmarked or copied as it is.
    history.replaceState(null, '', wordToHash(next.word));
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setNews([]);
    const loud = soundRef.current && how !== 'link';
    setRevealed(calm.current);
    if (loud && !calm.current) whoosh(ARRIVAL);
    const land = () => {
      setRevealed(true);
      if (loud) chord(next);
      if (next.tier === 'Epic' || next.tier === 'Legendary') track(`${APP}/epic`);
      if (fresh.length && how !== 'pick') {
        setNews(fresh.map((id) => DISCOVERIES.find((d) => d.id === id)?.name ?? id));
        if (loud) later(450, discovery);
        later(4200, () => setNews([]));
      }
    };
    if (view.current && !calm.current) {
      // The renderer calls this once the new planet is in; a timer in case it never draws.
      let done = false;
      const once = () => {
        if (!done) {
          done = true;
          land();
        }
      };
      onLanded.current = once;
      later(ARRIVAL * 1000 * 4, once);
    } else later(calm.current ? 0 : ARRIVAL * 1000, land);
  };

  // A planet someone sent: the word after the #, now and whenever it changes. And what this browser kept.
  useEffect(() => {
    calm.current = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    foundRef.current = loadFound();
    setFound(foundRef.current);
    soundRef.current = soundWanted();
    setSound(soundRef.current);
    const read = () => {
      const sent = wordFromHash(location.hash);
      // Only a word that isn't already shown (some browsers report our own replaceState).
      if (!sent || planetOf(sent).key === shownRef.current) return;
      // Someone else's planet (not one this browser found): a challenge to beat.
      const theirs = planetOf(sent);
      if (!foundRef.current.some((w) => planetOf(w).key === theirs.key)) {
        if (!rivalRef.current) track(`${APP}/challenge`);
        rivalRef.current = theirs;
        setRival(theirs.word);
      }
      show(sent, 'link');
    };
    read();
    setCanShare(typeof navigator.share === 'function');
    window.addEventListener('hashchange', read);
    return () => {
      window.removeEventListener('hashchange', read);
      timers.current.forEach(clearTimeout);
    };
    // Once: later words come through show().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!canvas.current) return;
    // The planet shown by now: a link's word may have arrived a moment ago.
    const made = createPlanetView(canvas.current, planetOf(shownRef.current), {
      calm: calm.current,
      onTurn: () => track(`${APP}/turn`),
      onLanded: () => {
        const then = onLanded.current;
        onLanded.current = null;
        then?.();
      },
    });
    view.current = made;
    setDrawn(made !== null);
    return () => {
      made?.destroy();
      view.current = null;
    };
    // Made once; later planets go to it through show().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A small picture of each found planet, one per frame so the big one stays smooth.
  useEffect(() => {
    if (!drawn) return;
    let frame = 0;
    const next = () => {
      const missing = found.find((w) => !thumbs.has(w.toLowerCase()));
      if (!missing) return;
      const shot = paintStill(planetOf(missing), 144, 144, { zoom: 1.05 });
      thumbs.set(missing.toLowerCase(), shot ? shot.toDataURL('image/png') : '');
      setThumbsReady((x) => x + 1);
      frame = requestAnimationFrame(next);
    };
    frame = requestAnimationFrame(next);
    return () => cancelAnimationFrame(frame);
  }, [found, drawn]);

  const find = (e: FormEvent) => {
    e.preventDefault();
    const next = cleanWord(typed);
    if (!next) return;
    setTyped('');
    // On a touch screen the keyboard covers half the page, and the browser has scrolled the sky
    // half out of view to show the field: put the keyboard away and bring the sky back, so the
    // planet's arrival, its tier and the answer to a challenge are seen whole.
    if (window.matchMedia?.('(pointer: coarse)').matches) {
      field.current?.blur();
      sky.current?.scrollIntoView?.({ block: 'start', behavior: calm.current ? 'auto' : 'smooth' });
    }
    show(next, 'typed');
    coreAction(APP);
    const theirs = rivalRef.current;
    const mine = planetOf(next);
    if (theirs && mine.key !== theirs.key) {
      track(`${APP}/answer`);
      if (mine.oneIn > theirs.oneIn) track(`${APP}/beat`);
    }
  };

  const surprise = () => {
    const seen = new Set(foundRef.current.map((w) => w.toLowerCase()));
    const fresh = RANDOM_WORDS.filter((w) => !seen.has(w.toLowerCase()));
    const pool = fresh.length ? fresh : RANDOM_WORDS;
    show(pool[Math.floor(Math.random() * pool.length)], 'random');
    track(`${APP}/random`);
  };

  const toggleSound = () => {
    const on = !soundRef.current;
    soundRef.current = on;
    setSound(on);
    setSoundWanted(on);
    if (!on) track(`${APP}/sound-off`);
  };

  const copy = async () => {
    // The line and the link together: ready to paste into a chat or a comment.
    const ok = await copyText(`${shareText(planet, rivalRef.current)} ${linkTo(planet.word)}`);
    toast(ok ? 'Copied, with how rare it is' : 'Could not copy the link');
    if (ok) {
      track(`${APP}/share`);
      coreAction(APP);
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: `Planet ${planet.word}`, text: shareText(planet, rivalRef.current), url: linkTo(planet.word) });
      track(`${APP}/share`);
      coreAction(APP);
    } catch {
      // Closed the share sheet: nothing to do.
    }
  };

  const savePicture = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const blob = await makePicture(planet);
      if (!blob) {
        toast('This browser can’t draw the picture');
        return;
      }
      const file = new File([blob], pictureName(planet), { type: 'image/png' });
      const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      if (touch && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: `${shareText(planet, rivalRef.current)} ${linkTo(planet.word)}` });
        } catch {
          return;
        }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        toast('Picture saved');
      }
      track(`${APP}/save`);
      coreAction(APP);
    } finally {
      setSaving(false);
    }
  };

  const forget = () => {
    foundRef.current = forgetFound();
    setFound([]);
    toast('Your planets are forgotten');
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

  const discovered = discoveredBy(found);
  const rarest = rarestOf(found);
  const duel = rival ? duelOf(planet, planetOf(rival)) : null;

  return (
    <div className="nap">
      <section ref={sky} className="nap-stage" aria-label="A planet">
        {drawn ? (
          <canvas
            ref={canvas}
            className="nap-canvas"
            role="img"
            tabIndex={0}
            aria-label={`Planet ${planet.word}: ${likeThis(planet)}. Drag, or use the arrow keys, to turn it.`}
            onKeyDown={keys}
          />
        ) : (
          <div className="nap-still">
            <div className={`nap-disc${planet.rings ? ' has-rings' : ''}`} style={discOf(planet)} role="img" aria-label={`Planet ${planet.word}: ${likeThis(planet)}`} />
          </div>
        )}
        <button type="button" className="nap-sound" aria-pressed={sound} onClick={toggleSound}>
          {/* A speaker, drawn after Lucide's volume icons (ISC, credited in src/notices.ts). */}
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M11 5 6 9H3v6h3l5 4z" />
            {sound ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 6 6m0-6-6 6" />}
          </svg>
          {sound ? 'Sound on' : 'Sound off'}
        </button>
        {/* The answer lands with the tier, not before it: the fly-in keeps its surprise. */}
        {duel && (duel.state === 'open' || revealed) && (
          <p className={`nap-duel is-${duel.state}`} role="status">
            <span dir="auto">{duel.top}</span> {duel.line}
          </p>
        )}
        {news.length > 0 && (
          <p className={`nap-news${duel ? ' is-lower' : ''}`} role="status">
            <span>New discovery</span> {news.join(' · ')}
          </p>
        )}
        <div className="nap-name" aria-live="polite">
          <p className="nap-kind">{planet.kindName}</p>
          <h2 className="nap-word" dir="auto">
            {planet.word}
          </h2>
          <p className={`nap-tier nap-tier-${planet.tier.toLowerCase()}${revealed ? ' is-shown' : ''}`} aria-hidden={!revealed}>
            {planet.tier} <span aria-hidden="true">·</span> 1 in {n(planet.oneIn)} words
          </p>
          {planet.rare.length > 0 && (
            <ul className={`nap-rare${revealed ? ' is-shown' : ''}`} aria-label="What few planets have">
              {planet.rare.map((trait) => (
                <li key={trait}>{trait}</li>
              ))}
            </ul>
          )}
        </div>
      </section>
      {!drawn && (
        <p className="mt-2 text-sm text-base-content/70">
          A simple picture: this browser can't draw planets live (it needs WebGL 2). The planet's rarity and facts are the real ones.
        </p>
      )}

      <form className="nap-form mt-5 flex items-end gap-2 sm:mt-6 sm:gap-3" onSubmit={find}>
        <div className="min-w-0 grow">
          <label htmlFor="nap-word" className="mb-2 block font-semibold">
            Type {duel?.state === 'lost' || duel?.state === 'tie' ? 'another' : 'any'} word{duel && duel.state !== 'won' ? ' to beat it' : ''}
          </label>
          <input
            id="nap-word"
            ref={field}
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
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="btn btn-sm rounded-full" onClick={surprise}>
          <ShuffleIcon className="size-4" /> Surprise me
        </button>
        <p className="text-sm text-base-content/70">One planet per word, the same for everyone. Some are 1 in 100,000 or rarer.</p>
      </div>

      {/* minmax(0, …) and min-w-0: a long shelf scrolls inside its panel instead of squeezing the planet's panel. */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        <section className="min-w-0 rounded-box border border-base-300 bg-base-100 p-5 sm:p-6" aria-labelledby="nap-about">
          <h3 id="nap-about" className="font-sans text-sm font-normal text-base-content/70">
            Planet <span dir="auto">{planet.word}</span>
          </h3>
          <p className="mt-1 font-display text-2xl font-bold leading-tight sm:text-3xl">“{planet.mood.replace(/\.$/, '')}”</p>
          <p className="mt-3 text-base-content/75">
            {planet.tier}: about 1 in {n(planet.oneIn)} words makes {likeThis(planet)}.
          </p>
          <ul className="nap-facts mt-4 grid gap-2">
            {funFactsOf(planet).map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn rounded-full" type="button" onClick={savePicture} disabled={saving || !drawn}>
              <ImageIcon /> {saving ? 'Drawing…' : 'Save its picture'}
            </button>
            {canShare && (
              <button className="btn rounded-full" type="button" onClick={share}>
                <ShareIcon /> Send it
              </button>
            )}
            <button className="btn rounded-full" type="button" onClick={copy}>
              <CopyIcon /> Copy link
            </button>
          </div>
        </section>

        <section className="min-w-0 rounded-box border border-base-300 bg-base-100 p-5 sm:p-6" aria-labelledby="nap-yours">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="nap-yours" className="text-lg font-bold">
              Your planets
            </h3>
            <p className="text-sm text-base-content/70">
              {found.length === 1 ? '1 found' : `${n(found.length)} found`}
              {rarest && ` · rarest: ${rarest.tier}`}
            </p>
          </div>
          {found.length === 0 ? (
            <p className="mt-2 text-sm text-base-content/70">Every planet you find lands here, in this browser. Try a pet, a city, your favourite food.</p>
          ) : (
            <ul ref={shelf} className="nap-shelf mt-3" aria-label="Planets you found">
              {found.map((w) => {
                const p = planetOf(w);
                const pic = thumbs.get(w.toLowerCase());
                return (
                  <li key={w.toLowerCase()}>
                    <button
                      type="button"
                      className={`nap-thumb nap-ring-${p.tier.toLowerCase()}${p.word === planet.word ? ' is-current' : ''}`}
                      onClick={() => show(w, 'pick')}
                      aria-label={`${p.word}: ${p.tier} ${p.kindName.toLowerCase()}`}
                    >
                      {pic ? <img src={pic} alt="" width={72} height={72} /> : <span className="nap-thumb-dot" aria-hidden="true" />}
                      <span dir="auto">{p.word}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-5 flex items-baseline justify-between gap-3">
            <h4 className="font-bold">Discoveries</h4>
            <p className="text-sm text-base-content/70">
              {discovered.size} of {DISCOVERIES.length}
            </p>
          </div>
          <progress className="progress progress-primary mt-2 w-full" value={discovered.size} max={DISCOVERIES.length} aria-label="Discoveries found" />
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {DISCOVERIES.map((d) => {
              const by = discovered.get(d.id);
              return (
                <li key={d.id} title={d.hint} className={`nap-chip${by ? ' is-found' : ''}`}>
                  {by ? '✓ ' : ''}
                  {d.name}
                  {by && (
                    <span className="nap-chip-by" dir="auto">
                      {' '}
                      · {by}
                    </span>
                  )}
                  <span className="sr-only">{by ? ', found' : `, not found yet. ${d.hint}`}</span>
                </li>
              );
            })}
          </ul>
          {found.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm mt-4 rounded-full" onClick={forget}>
              Forget my planets
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
