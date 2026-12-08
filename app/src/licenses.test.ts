import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import appLock from '../package-lock.json';
import backendLock from '../../backend/package-lock.json';
import { isAllowedLicense, licenseProblems, packageName } from './licenses';
import { CREDITS, OWN_ASSETS } from './notices';

describe('open-source licences', () => {
  it('every package the site and the backend install has a free licence we may ship', () => {
    const problems = [...licenseProblems(appLock, 'app'), ...licenseProblems(backendLock, 'backend')];
    // To fix: pick another package, or read its licence and, if it really is free to ship,
    // add its SPDX id to ALLOWED_LICENSES or the package to REVIEWED_PACKAGES in src/licenses.ts.
    expect(problems).toEqual([]);
  });

  it('reads SPDX expressions', () => {
    expect(isAllowedLicense('MIT')).toBe(true);
    expect(isAllowedLicense('(MIT OR GPL-3.0-only)')).toBe(true);
    expect(isAllowedLicense('MIT AND Zlib')).toBe(true);
    expect(isAllowedLicense('Apache-2.0 WITH LLVM-exception')).toBe(true);
    expect(isAllowedLicense('(MIT OR Apache-2.0) AND CC-BY-4.0')).toBe(true);
    expect(isAllowedLicense('GPL-3.0-only')).toBe(false);
    expect(isAllowedLicense('AGPL-3.0-or-later')).toBe(false);
    expect(isAllowedLicense('LGPL-2.1')).toBe(false);
    expect(isAllowedLicense('MIT AND GPL-2.0')).toBe(false);
    expect(isAllowedLicense('CC-BY-NC-4.0')).toBe(false);
    expect(isAllowedLicense('SSPL-1.0')).toBe(false);
    expect(isAllowedLicense('UNLICENSED')).toBe(false);
    expect(isAllowedLicense('SEE LICENSE IN LICENSE.md')).toBe(false);
    expect(isAllowedLicense('')).toBe(false);
    expect(isAllowedLicense('(MIT')).toBe(false);
  });

  it('finds the package a file belongs to', () => {
    expect(packageName('/x/app/node_modules/react/cjs/react.production.js')).toBe('react');
    expect(packageName('node_modules/@fontsource/caveat/files/a.woff2')).toBe('@fontsource/caveat');
    expect(packageName('node_modules/a/node_modules/b')).toBe('b');
    expect(packageName('/x/app/src/ui/theme.css')).toBeNull();
  });
});

// CLAUDE.md, "Rights and names": what we ship that doesn't come from npm must be
// ours or carry an allowed licence, credited in src/notices.ts.
const APP = resolve(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);
function filesUnder(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) filesUnder(full, out);
    else out.push(full);
  }
  return out;
}
const fromApp = (file: string) => relative(APP, file).replace(/\\/g, '/');

/** Signs in a source file that part of it came from somewhere else. */
const BORROWED =
  /shadertoy\.com|stackoverflow\.com|stackexchange\.com|codepen\.io|jsfiddle\.net|glslsandbox\.com|iquilezles\.org|gist\.github\.com|codesandbox\.io|observablehq\.com|\b(adapted|ported|copied|taken|borrowed|lifted) from\b|\bbased on (the |an? )?(code|shader|snippet|example|demo|answer|post|article|tutorial)\b|\bcourtesy of\b/i;
const SOURCE = /\.(tsx?|jsx?|mjs|cjs|css|html|glsl|vert|frag|wgsl)$/i;
/** Media and data files that someone made: pictures, sounds, video, fonts, 3D models, AI models. */
const MEDIA =
  /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp|mp3|ogg|oga|wav|m4a|aac|flac|mid|midi|mp4|webm|mov|woff2?|ttf|otf|glb|gltf|obj|fbx|hdr|exr|ktx2|onnx|tflite|safetensors|bin|wasm)$/i;

describe('code and art from outside npm', () => {
  const credited = new Set(CREDITS.flatMap((c) => c.files));

  it('credits each borrowed piece with an allowed licence, in the files that use it', () => {
    for (const credit of CREDITS) {
      expect(isAllowedLicense(credit.license), `${credit.name}: licence ${credit.license}`).toBe(true);
      expect(credit.text, `${credit.name}: licence text`).toMatch(/Copyright/);
      for (const file of credit.files) {
        const path = resolve(APP, file);
        expect(existsSync(path), `${credit.name}: ${file} does not exist`).toBe(true);
        expect(readFileSync(path, 'utf8'), `${file} should say in a comment that it uses ${credit.name}`).toContain(
          credit.mark,
        );
      }
    }
  });

  it('every source file that says where its code came from is credited in src/notices.ts', () => {
    const own = new Set(['src/notices.ts', 'src/licenses.test.ts']);
    const sources = [...filesUnder(APP), ...filesUnder(resolve(APP, '../backend/src'))].filter((f) => SOURCE.test(f));
    const missing = sources
      .map(fromApp)
      .filter((file) => !own.has(file) && !credited.has(file))
      .filter((file) => BORROWED.test(readFileSync(resolve(APP, file), 'utf8')));
    // To fix: check the snippet's licence (Shadertoy's default, CC BY-NC-SA, and
    // Stack Overflow's, CC BY-SA, are not allowed), then add it to CREDITS in
    // src/notices.ts with its licence text, or write the code yourself.
    expect(missing).toEqual([]);
  });

  it('every picture, sound, font or model in the site is ours or credited', () => {
    const own = new Set(Object.keys(OWN_ASSETS));
    const media = filesUnder(APP).map(fromApp).filter((file) => MEDIA.test(file));
    // To fix: add a file you made (drawn in code, a screenshot of our own app) to
    // OWN_ASSETS in src/notices.ts with how it was made, or credit one from
    // elsewhere in CREDITS with an allowed licence (CC0, CC-BY with credit…).
    expect(media.filter((file) => !own.has(file) && !credited.has(file))).toEqual([]);
    for (const file of own) expect(existsSync(resolve(APP, file)), `OWN_ASSETS lists ${file}`).toBe(true);
  });
});
