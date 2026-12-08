// What the site ships that doesn't come from npm, and whose it is
// (CLAUDE.md, "Rights and names"). npm packages are covered by src/licenses.ts
// and the build's /third-party-licenses.txt; this file covers the rest:
//
// - CREDITS: code or art copied or adapted from somewhere else (a snippet from a
//   blog or Shadertoy, an icon set, a sound, a picture, a model). Each one names
//   its author, its source, its licence (an SPDX id from ALLOWED_LICENSES) and
//   the licence text, which the build adds to /third-party-licenses.txt. Every
//   file listed must say where its borrowed part came from, in a comment.
// - OWN_ASSETS: pictures, sounds and other media files in the site that were
//   made here (drawn in code, or screenshots of our own apps), and how.
//
// src/licenses.test.ts fails when a source file names where its code came from
// but isn't credited here, when a credit's licence isn't allowed, and when a
// media file in app/ is in neither list.

export interface Credit {
  /** What it is, for the notices file: "Lucide icons". */
  name: string;
  /** Who holds the copyright. */
  author: string;
  /** Where it was taken from. */
  source: string;
  /** SPDX id; must be allowed by ALLOWED_LICENSES in src/licenses.ts. */
  license: string;
  /** Files (paths from app/) that use it. */
  files: string[];
  /** A word each listed file must contain, in the comment that credits it (usually the author's name). */
  mark: string;
  /** The licence text with its copyright line, as the licence asks to be passed on. */
  text: string;
}

const MIT = (holder: string) => `MIT License

Copyright (c) ${holder}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

export const CREDITS: Credit[] = [
  {
    name: 'Lucide icons',
    author: 'Lucide Icons and Contributors; Feather icons by Cole Bemis',
    source: 'https://lucide.dev/ (https://github.com/lucide-icons/lucide)',
    license: 'ISC AND MIT',
    files: ['src/ui/icons.tsx', 'name-a-planet/src/Stage.tsx'],
    mark: 'Lucide',
    text: `Some of the site's line icons (check, plus, image, gift, pen, shuffle, speaker)
are drawn after, or copied from, Lucide icons. Lucide's check and plus icons
come from Feather.

ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

The icons derived from Feather:

${MIT('2013-present Cole Bemis')}`,
  },
  {
    name: 'Value noise hash and fbm rotation by Inigo Quilez',
    author: 'Inigo Quilez',
    source: 'https://iquilezles.org/articles/ (technical snippets, MIT); https://www.shadertoy.com/user/iq',
    license: 'MIT',
    files: ['name-a-planet/src/shader.ts'],
    mark: 'Quilez',
    text: `Name a Planet's shader uses Inigo Quilez's 3D hash for value noise and the
rotation matrix of his fbm loop.

${MIT('2013-2017 Inigo Quilez')}`,
  },
  {
    name: 'Hash without Sine by David Hoskins',
    author: 'David Hoskins',
    source: 'https://www.shadertoy.com/view/4djSRW',
    license: 'MIT',
    files: ['name-a-planet/src/shader.ts'],
    mark: 'Hoskins',
    text: `Name a Planet's shader uses hash12 from "Hash without Sine".

${MIT('2014 David Hoskins')}`,
  },
];

/** Media files in app/ (paths from app/) that were made here, and how. */
export const OWN_ASSETS: Record<string, string> = {
  'public/favicon.svg': 'The site mark, drawn by hand in SVG (same as src/ui/Logo.tsx).',
  'public/og/name-a-planet.jpg': 'Screenshot of Name a Planet, made with scripts/snap.mjs.',
  'public/og/pass-the-card.jpg': 'Screenshot of Pass the Card, made with scripts/snap.mjs.',
  'public/og/pass-the-card-card.jpg': 'Screenshot of a Pass the Card card, made with scripts/snap.mjs.',
};

/** The credits as a section of /third-party-licenses.txt. */
export function creditsText(): string {
  return CREDITS.map(
    (c) => `${c.name} (${c.license})\nBy ${c.author}. Source: ${c.source}\nUsed in: ${c.files.join(', ')}\n\n${c.text}`,
  ).join('\n\n' + '='.repeat(72) + '\n\n');
}
