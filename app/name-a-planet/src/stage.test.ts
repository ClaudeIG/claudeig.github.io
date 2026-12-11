// @vitest-environment happy-dom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { discOf, duelOf, likeThis, linkTo, shareText, Stage } from './Stage';
import { planetOf, summaryOf } from './traits';
import { RANDOM_WORDS } from './words';

let root: Root | undefined;
let events: string[] = [];

async function open(hash = ''): Promise<HTMLElement> {
  history.replaceState(null, '', hash || location.pathname);
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  root = createRoot(el);
  root.render(createElement(Stage));
  await vi.waitFor(() => expect(el.querySelector('.nap-word')).not.toBeNull());
  return el;
}

function type(field: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

function submit(app: HTMLElement): void {
  (app.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

const shown = (app: HTMLElement) => app.querySelector('.nap-word')?.textContent;

beforeEach(() => {
  events = [];
  sessionStorage.clear();
  localStorage.clear();
  (window as unknown as { goatcounter: unknown }).goatcounter = { count: (v: { path: string }) => events.push(v.path) };
});

afterEach(() => {
  root?.unmount();
  root = undefined;
  history.replaceState(null, '', location.pathname);
});

describe('the stage of Name a Planet', () => {
  it('opens on a planet, and counts nothing for just looking', async () => {
    const app = await open();
    expect(shown(app)).toBe('Luna');
    expect(app.querySelector('.nap-kind')?.textContent).toBe(planetOf('Luna').kindName);
    expect(events).toEqual([]);
  });

  it('finds the planet of a typed word, puts the word in the link and counts the core action once', async () => {
    const app = await open();
    const field = app.querySelector('#nap-word') as HTMLInputElement;
    type(field, '  dana ');
    submit(app);
    await vi.waitFor(() => expect(shown(app)).toBe('dana'));
    expect(location.hash).toBe('#dana');
    expect(app.querySelector('.nap-kind')?.textContent).toBe('Lava world');
    expect(events).toEqual(['core-action', 'core-action/name-a-planet']);
    type(field, 'Tel Aviv');
    submit(app);
    await vi.waitFor(() => expect(shown(app)).toBe('Tel Aviv'));
    expect(location.hash).toBe('#Tel%20Aviv');
    expect(events.length).toBe(2);
  });

  it('has the field ready to type in at a desk, and leaves it alone on a touch screen', async () => {
    try {
      vi.stubGlobal('matchMedia', () => ({ matches: false }));
      const touch = await open();
      expect(document.activeElement).not.toBe(touch.querySelector('#nap-word'));
      root?.unmount();
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('pointer: fine') }));
      const desk = await open();
      await vi.waitFor(() => expect(document.activeElement).toBe(desk.querySelector('#nap-word')));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('on a touch screen, puts the keyboard away and brings the sky back when a word is typed; at a desk the field keeps the focus', async () => {
    const into = vi.fn();
    const scroll = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Element.prototype.scrollIntoView = into;
    try {
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('pointer: coarse') }));
      const phone = await open();
      const field = phone.querySelector('#nap-word') as HTMLInputElement;
      field.focus();
      type(field, 'octopus');
      submit(phone);
      await vi.waitFor(() => expect(shown(phone)).toBe('octopus'));
      expect(document.activeElement).not.toBe(field);
      expect(into).toHaveBeenCalledTimes(1);
      expect(into.mock.contexts[0]).toBe(phone.querySelector('.nap-stage'));
      root?.unmount();

      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('pointer: fine') }));
      const desk = await open();
      const box = desk.querySelector('#nap-word') as HTMLInputElement;
      type(box, 'octopus');
      submit(desk);
      await vi.waitFor(() => expect(shown(desk)).toBe('octopus'));
      expect(document.activeElement).toBe(box);
      expect(into).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      if (scroll) Object.defineProperty(Element.prototype, 'scrollIntoView', scroll);
      else delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it('does nothing for an empty word', async () => {
    const app = await open();
    type(app.querySelector('#nap-word') as HTMLInputElement, '   ');
    submit(app);
    expect(shown(app)).toBe('Luna');
    expect(events).toEqual([]);
  });

  it('shows the planet a link names, in any script, without counting a core action', async () => {
    const app = await open('#' + encodeURIComponent('שלום'));
    await vi.waitFor(() => expect(shown(app)).toBe('שלום'));
    expect(app.querySelector('.nap-word')?.getAttribute('dir')).toBe('auto');
    expect(events).toEqual(['name-a-planet/challenge']);
  });

  it('makes a planet someone sent a challenge, and answers when a word is typed', async () => {
    const dana = planetOf('Dana');
    const telAviv = planetOf('Tel Aviv');
    expect(telAviv.oneIn).toBeGreaterThan(dana.oneIn);
    const app = await open('#Dana');
    await vi.waitFor(() => expect(shown(app)).toBe('Dana'));
    const pill = () => app.querySelector('.nap-duel');
    expect(pill()?.textContent).toContain('Someone sent you this planet');
    expect(pill()?.textContent).toContain(`Can your word beat 1 in ${dana.oneIn.toLocaleString('en-US')}?`);
    expect(app.querySelector('label[for="nap-word"]')?.textContent).toBe('Type any word to beat it');
    const field = app.querySelector('#nap-word') as HTMLInputElement;
    type(field, 'Tel Aviv');
    submit(app);
    await vi.waitFor(() => expect(shown(app)).toBe('Tel Aviv'));
    await vi.waitFor(() => expect(pill()?.className).toContain('is-won'), { timeout: 4000 });
    expect(pill()?.textContent).toContain('Rarer than Dana');
    expect(pill()?.textContent).toContain('1 in 73,099 beats');
    expect(app.querySelector('label[for="nap-word"]')?.textContent).toBe('Type any word');
    // (Tel Aviv is Legendary, so its landing also sends the `epic` event.)
    expect(events.filter((e) => e !== 'name-a-planet/epic')).toEqual(['name-a-planet/challenge', 'core-action', 'core-action/name-a-planet', 'name-a-planet/answer', 'name-a-planet/beat']);
  });

  it('says when the planet that was sent is still the rarer one', async () => {
    const app = await open('#Tel%20Aviv');
    await vi.waitFor(() => expect(shown(app)).toBe('Tel Aviv'));
    type(app.querySelector('#nap-word') as HTMLInputElement, 'dana');
    submit(app);
    await vi.waitFor(() => expect(shown(app)).toBe('dana'));
    await vi.waitFor(() => expect(app.querySelector('.nap-duel')?.className).toContain('is-lost'), { timeout: 4000 });
    expect(app.querySelector('label[for="nap-word"]')?.textContent).toBe('Type another word to beat it');
    expect(app.querySelector('.nap-duel')?.textContent).toContain('Tel Aviv is still rarer');
    expect(events).toContain('name-a-planet/answer');
    expect(events).not.toContain('name-a-planet/beat');
  });

  it('makes no challenge of a planet this browser found itself, or of the planet a visit opens on', async () => {
    localStorage.setItem('nap.found', JSON.stringify(['Dana']));
    const own = await open('#dana');
    await vi.waitFor(() => expect(shown(own)).toBe('dana'));
    expect(own.querySelector('.nap-duel')).toBeNull();
    expect(events).toEqual([]);
    root?.unmount();
    const plain = await open();
    expect(plain.querySelector('.nap-duel')).toBeNull();
    expect(plain.querySelector('label[for="nap-word"]')?.textContent).toBe('Type any word');
  });

  it('words the answer to send back, only after a win', () => {
    const dana = planetOf('Dana');
    const telAviv = planetOf('Tel Aviv');
    expect(shareText(telAviv, dana)).toBe(`Planet Tel Aviv (1 in 73,099) is rarer than planet Dana (1 in ${dana.oneIn.toLocaleString('en-US')}). Can your word beat it?`);
    expect(shareText(dana, telAviv)).toBe(shareText(dana));
    expect(shareText(dana, dana)).toBe(shareText(dana));
    expect(duelOf(dana, dana).state).toBe('open');
    expect(duelOf(telAviv, dana).state).toBe('won');
    expect(duelOf(dana, telAviv).state).toBe('lost');
  });

  it('never shows a typed word as HTML', async () => {
    const app = await open('#' + encodeURIComponent('<img src=x>'));
    await vi.waitFor(() => expect(shown(app)).toBe('<img src=x>'));
    expect(app.querySelector('.nap-word img')).toBeNull();
  });

  it('says so, and still shows the facts, where the planet cannot be drawn', async () => {
    // happy-dom has no WebGL, like an old browser.
    const app = await open();
    await vi.waitFor(() => expect(app.querySelector('.nap-still')).not.toBeNull());
    expect(app.textContent).toContain('WebGL 2');
    expect(app.textContent).toContain('Gravity');
  });

  it("draws a plain disc of the word's own planet there, never a picture of another one", async () => {
    const app = await open('#Berlin');
    await vi.waitFor(() => expect(app.querySelector('.nap-disc')).not.toBeNull());
    expect(app.querySelector('.nap-still img')).toBeNull();
    expect(app.querySelector('.nap-stage')?.textContent).not.toContain('Tel Aviv');
    expect(app.querySelector('.nap-disc')?.getAttribute('aria-label')).toContain('Planet Berlin');
    // Each word has its own colours, and a gas giant gets bands.
    expect(discOf(planetOf('Luna')).background).not.toBe(discOf(planetOf('Dana')).background);
    expect(discOf(planetOf('cat')).background).toContain('linear-gradient');
    expect(discOf(planetOf('Dana')).background).toMatch(/rgb\(\d+ \d+ \d+ \/ 1\)/);
  });

  it('makes links for other people that carry the word and nothing else', () => {
    expect(linkTo('Tel Aviv')).toBe('https://idangibauto.github.io/name-a-planet/#Tel%20Aviv');
    expect(linkTo('Dana')).not.toContain('no-analytics');
    expect(summaryOf(planetOf('Luna'))).toBe('an ice world with rings and 2 moons');
    expect(summaryOf(planetOf('Dana'))).toBe('a lava world with 1 moon');
  });
});

describe('finding, keeping and comparing planets', () => {
  it('shows how rare a typed word is once it lands, and puts it on the shelf', async () => {
    const app = await open();
    type(app.querySelector('#nap-word') as HTMLInputElement, 'Tel Aviv');
    submit(app);
    await vi.waitFor(() => expect(shown(app)).toBe('Tel Aviv'));
    const tier = app.querySelector('.nap-tier') as HTMLElement;
    expect(tier.className).toContain('nap-tier-legendary');
    await vi.waitFor(() => expect(tier.className).toContain('is-shown'), { timeout: 3000 });
    expect(tier.textContent).toContain('1 in 73,099 words');
    await vi.waitFor(() => expect(app.querySelector('.nap-news')?.textContent).toContain('Two suns'));
    expect(JSON.parse(localStorage.getItem('nap.found') ?? '[]')).toEqual(['Tel Aviv']);
    expect(app.querySelectorAll('.nap-shelf li').length).toBe(1);
    expect(app.textContent).toContain('4 of 16');
    expect(app.textContent).toContain('Wild, warm and always growing');
    expect(events).toContain('name-a-planet/epic');
  });

  it('remembers the shelf on the next visit, and forgets it on request', async () => {
    localStorage.setItem('nap.found', JSON.stringify(['Mars', 'Luna']));
    let app = await open();
    await vi.waitFor(() => expect(app.querySelectorAll('.nap-shelf li').length).toBe(2));
    (app.querySelector('.nap-shelf button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(shown(app)).toBe('Mars'));
    expect(events).toEqual([]);
    const forget = [...app.querySelectorAll('button')].find((b) => b.textContent === 'Forget my planets') as HTMLButtonElement;
    forget.click();
    await vi.waitFor(() => expect(app.querySelector('.nap-shelf')).toBeNull());
    expect(localStorage.getItem('nap.found')).toBeNull();
    root?.unmount();
    app = await open();
    expect(app.textContent).toContain('0 of 16');
  });

  it('keeps a planet someone sent on the shelf too, without counting it as a find', async () => {
    const app = await open('#Mars');
    await vi.waitFor(() => expect(shown(app)).toBe('Mars'));
    await vi.waitFor(() => expect(app.querySelectorAll('.nap-shelf li').length).toBe(1));
    expect(events.filter((e) => e.startsWith('core-action'))).toEqual([]);
  });

  it('surprises with a word from its list, not counted as typing one', async () => {
    const app = await open();
    const dice = [...app.querySelectorAll('button')].find((b) => b.textContent?.includes('Surprise me')) as HTMLButtonElement;
    dice.click();
    await vi.waitFor(() => expect(shown(app)).not.toBe('Luna'));
    expect(RANDOM_WORDS).toContain(shown(app));
    expect(events).toEqual(['name-a-planet/random']);
  });

  it('turns the sound off and remembers it', async () => {
    const app = await open();
    const button = app.querySelector('.nap-sound') as HTMLButtonElement;
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('false'));
    expect(localStorage.getItem('nap.sound')).toBe('off');
    expect(events).toEqual(['name-a-planet/sound-off']);
  });

  it('says in a message how rare the planet is, and asks for theirs', () => {
    expect(shareText(planetOf('Tel Aviv'))).toBe("Planet Tel Aviv is a Legendary world: about 1 in 73,099 words makes one like it. What's yours?");
    expect(shareText(planetOf('Mars'))).toContain('an Epic world');
    expect(likeThis(planetOf('Tel Aviv'))).toBe('a jungle world with 1 moon, glowing seas, a comet and two suns');
    expect(likeThis(planetOf('Idan'))).toBe(summaryOf(planetOf('Idan')));
  });
});
