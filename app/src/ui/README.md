# The design system

Every page on the site, the store's and every app's, is built from this folder, so the whole site looks like one product. The stack is **React 19, Tailwind CSS v4 and daisyUI v5**. No other UI component library, CSS framework or icon package. Libraries for what happens inside an app (3D, shaders, sound, physics, AI, animation) are welcome: see "Open-source libraries" in `CLAUDE.md` and "An app's stage" below.

## How a page is made

A page is an `index.html` with a `<head>` and one line of body, plus a React component:

```html
<!-- app/my-app/index.html -->
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My App: what it does, in a few words</title>
    <meta name="description" content="One sentence a searcher would click." />
    <link rel="canonical" href="https://idangibauto.github.io/my-app/" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <meta property="og:title" content="My App: what it does, in a few words" />
    <meta property="og:description" content="One sentence a friend would click." />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://idangibauto.github.io/my-app/" />
    <meta property="og:image" content="https://idangibauto.github.io/og/my-app.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="What the picture shows, in one sentence" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#111a27" media="(prefers-color-scheme: dark)" />
    <link rel="stylesheet" href="/src/ui/theme.css" />
    <script data-goatcounter="GOATCOUNTER_ENDPOINT" async src="//gc.zgo.at/count.js"></script>
  </head>
  <body>
    <div id="root" data-page="/my-app/src/App.tsx" data-hydrate></div>
  </body>
</html>
```

```tsx
// app/my-app/src/App.tsx
import { useState } from 'react';
import { CheckList, Container, PageShell, Section } from '../../src/ui';

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <PageShell app="my-app">
      <Container>
        <section className="pt-10 sm:pt-16">
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">What the app does</h1>
          <p className="mt-5 max-w-xl text-lg text-base-content/75">One or two plain sentences.</p>
          <div className="mt-6">
            <CheckList items={['Free', 'No account']} />
          </div>
          <button className="btn btn-primary btn-lg mt-8 rounded-full" onClick={() => setCount(count + 1)}>
            Pressed {count} times
          </button>
        </section>
        <Section title="How it works">…</Section>
      </Container>
    </PageShell>
  );
}
```

- The `og:` tags make a shared link show a card with a picture, in chats, in search and in every post. The picture is `app/public/og/my-app.jpg`, 1200×630 and under 1 MB: the app's most striking moment, taken with `app/scripts/snap.mjs` (see `PROMOTION.md`), not a logo.
- `data-page` names the module whose **default export** is the page's component. At build time (and in `npm run dev`) it is rendered to HTML inside `#root`, so search engines and slow phones get the real page at once. See `prerender.ts`.
- `data-hydrate` makes the page interactive: the browser loads React and takes over that HTML. **Leave it out for a page that only shows text** (the store's home page and the About page do): it then sends no JavaScript at all.
- The first render must be the same at build time and in the browser. Read `localStorage`, `location`, `navigator` or the time **inside `useEffect`** or an event handler, never while rendering. Show a neutral state first (see `MyCards` in `pass-the-card/src/HomePage.tsx`).
- Styles come from `theme.css`, linked in the `<head>`. Don't import CSS from a `.tsx` file.
- GitHub Pages serves files only: there is no server routing. Every address needs its own `index.html`; inside one page, use the `#` part of the link (as Pass the Card's card page does). `404.html` is shown for every address that has no page.

## The frame: `PageShell`

`<PageShell app="my-app">` wraps every page of an app. It draws the header (the store's mark, the app's icon and name), the footer and the skip link, and it adds the links every app must have: back to the store (`/`), to the app's About section (`/about/#my-app`) and to feedback. The slug must be in `app/apps.json`. The store's own pages use `<PageShell>` with no `app`.

`<Container>` is the page column (`max-w-5xl`, with side padding). Narrow it for reading pages: `<Container className="max-w-3xl">`.

## Components

Import from `'../../src/ui'`.

| Component | For |
|---|---|
| `PageShell`, `Container` | The frame and the column of every page. |
| `Section` | A titled part of a page (`title`, optional `id` and `intro`). |
| `CheckList` | Short reassurances as chips: "Free", "No account". |
| `Steps` | Numbered steps, only for things that happen in order. `layout="row"` or `"column"`. |
| `Faq` | Questions that open in place. Works without JavaScript. |
| `Facts` | Term and detail pairs. Use it in the app's `About.tsx`. |
| `AppIcon` | An app's emoji on its tinted tile (`size`: `xs`, `sm`, `md`, `lg`). |
| `Logo` | The site's mark. |
| `CheckIcon`, `CopyIcon`, `ShareIcon`, `PrinterIcon`, `LockIcon`, `UnlockIcon`, `GiftIcon`, `PlusIcon`, `PenIcon`, `MailIcon`, `HeartIcon`, `ImageIcon`, `ShuffleIcon` | Line icons. Add a new one to `icons.tsx` in the same style (24×24, stroke 2) rather than installing a package. Always next to a text label. |
| `toast(text)` from `src/shared/dom.ts` | A short confirmation at the bottom of the screen. |

For everything else use **daisyUI's classes** directly: `btn`, `input`, `textarea`, `select`, `checkbox`, `toggle`, `range`, `badge`, `alert`, `collapse`, `modal`, `tabs`, `table`, `loading`, `progress`, `tooltip`. Their documentation is at daisyui.com/components. If you build something a second app could use, put it in this folder and add it to the table.

House style for common pieces:

- **Main action:** `btn btn-primary btn-lg rounded-full`. One per screen.
- **Other actions:** `btn rounded-full` (add `btn-sm` in a row of tools); quiet ones `btn btn-ghost`.
- **Text fields:** `input w-full` or `textarea w-full`, with a `<label>` above it (`mb-2 block font-semibold`).
- **A choice of a few options:** radio inputs that look like chips. Copy the `CHIP` pattern from `pass-the-card/src/HomePage.tsx`; the real `<input type="radio">` stays in the page for keyboards and screen readers.
- **A panel:** `rounded-box border border-base-300 bg-base-100 p-5 sm:p-6`. A highlighted one: `border-primary/30 bg-primary/5`. Success: `border-success/30 bg-success/10`.
- **A link in running text:** `link-text`.
- **Headings:** `h1`, `h2` and `h3` get the display font by themselves. Sizes: page title `text-4xl sm:text-6xl font-bold tracking-tight`, section `text-2xl sm:text-3xl font-bold`, small `text-lg font-bold`.
- **Quiet text:** `text-base-content/75`; small print `text-sm text-base-content/70`. Not lighter than `/70`: it gets hard to read.

## Tokens (`theme.css`)

Two themes, `idangibauto` (light) and `idangibauto-dark` (used when the device asks for dark mode). Always use the semantic names, so both keep working:

| Name | Light | Use |
|---|---|---|
| `base-100` | `#ffffff` | Page and panel background |
| `base-200` | `#f4f6f8` | Quiet bands, hover |
| `base-300` | `#e2e7ee` | Borders and dividers |
| `base-content` | `#172033` | Text |
| `primary` | `#0e7c66` | Main actions, links, selected state, focus ring |
| `secondary` | `#ffc53d` | "New" badges and small highlights. Not for text. |
| `success`, `warning`, `error`, `info` | | Status only |

- Shape: `rounded-box` (panels), `rounded-field` (inputs), `rounded-full` (buttons, chips, badges).
- Type: headings in Bricolage Grotesque 700 (`font-display`, served from this site), everything else in the device's own UI font (`font-sans`).
- Never write a hex colour or `bg-white`/`text-black` in a component. The exception is an app's own art that must look the same in light and dark (a card's cover, handwriting on paper): that goes in the app's own stylesheet, `app/<app-name>/src/app.css`, as plain CSS, linked from the page's `<head>` after `theme.css`. Keep it to what Tailwind and daisyUI can't do.

## Rules

- Mobile first: design for a 390 px wide phone, then add `sm:` and `lg:` for larger screens. Check both, in light and in dark.
- Every control has a visible label or an `aria-label`, works with the keyboard and shows the focus ring. Don't remove outlines.
- In the frame and the controls, motion only as an answer to what the person did (opening, saving). Respect `prefers-reduced-motion` everywhere.
- In the frame and the controls: no separators made of dots or dashes between links, no all-caps labels, no decorative gradients. An app's stage (below) has its own art.
- Keep the text short (see "Site copy" in `CLAUDE.md`).

## An app's stage

The frame and the controls above are the same in every app. The stage is the app's own live experience: its canvas, scene, board or instrument. That is where an app shows what it is, and it must look cutting edge (see "Cutting-edge design" in `CLAUDE.md`).

- Put the stage first, so a visitor touches the real thing at once. A short title and one line of text around it are enough.
- The stage may have its own palette, light, depth, motion, gradients, 3D, shaders and display fonts (self-hosted from npm, under the OFL). Style it in `app/<app-name>/src/app.css` or draw it in a canvas. Text, buttons and panels around it keep the theme's colour names.
- Motion is smooth (aim for 60 frames a second on a mid-range phone), never hides or blocks a control, and has a calm version under `prefers-reduced-motion` that still shows the idea.
- Heavy code (three.js, a physics engine, an AI model) loads with `import()` after the first screen. Until it arrives, show a light placeholder that already moves or invites a touch, never a spinner on an empty page. Pause the animation when the page is hidden.
- Text on the stage keeps the same contrast as anywhere else. Everything a visitor can do on it also works from the keyboard and has a label, or has a plain control next to it.
- A stage piece a second app could use (a WebGL canvas that sizes itself, a sound switch) goes in this folder, with a line in the table above.

## Testing a page

The site tests (`src/site.test.ts`) render every page the way the build does and check the frame, the links and the JavaScript rule. For a component with behaviour, render it with `createRoot` in a `happy-dom` test and wait with `vi.waitFor`; `pass-the-card/src/card.test.ts` shows how to type, click and submit so that React sees it.
