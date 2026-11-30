// Which open-source licences the site may use (CLAUDE.md, "Open-source libraries").
// `src/licenses.test.ts` checks every package in app/ and backend/ against this
// list, and the build writes the licences of the packages it ships to
// /third-party-licenses.txt (see vite.config.ts).

/** Licences that let us ship a package for free, with no conditions beyond keeping its notice. SPDX ids. */
export const ALLOWED_LICENSES: Record<string, string> = {
  MIT: 'permissive',
  'MIT-0': 'permissive, no notice needed',
  ISC: 'permissive',
  '0BSD': 'permissive, no notice needed',
  'BSD-2-Clause': 'permissive',
  'BSD-3-Clause': 'permissive',
  'Apache-2.0': 'permissive, with a patent grant; keep its NOTICE file if it has one',
  Zlib: 'permissive',
  'BSL-1.0': 'permissive (Boost)',
  'BlueOak-1.0.0': 'permissive',
  'Python-2.0': 'permissive',
  Unlicense: 'public domain',
  'CC0-1.0': 'public domain (data, art, sounds)',
  'CC-BY-4.0': 'data and art: allowed with credit (name the author in the app’s About section)',
  'OFL-1.1': 'fonts: allowed, self-hosted, not sold on their own',
  'MPL-2.0': 'weak copyleft per file: allowed only unmodified, straight from npm',
};

/**
 * Packages a human has checked by hand because their licence field is unusual
 * (for example "SEE LICENSE IN …"). Add one only after reading the licence:
 * name → why it is fine. Keep this short.
 */
export const REVIEWED_PACKAGES: Record<string, string> = {};

/** Whether an SPDX licence expression such as "MIT", "(MIT OR GPL-3.0)" or "MIT AND Zlib" is allowed. */
export function isAllowedLicense(expression: string): boolean {
  const tokens = expression.replace(/[()]/g, ' $& ').trim().split(/\s+/).filter(Boolean);
  let at = 0;
  const peek = () => tokens[at]?.toUpperCase();

  // or := and (OR and)* ; and := atom (AND atom)* ; atom := "(" or ")" | id [WITH id]
  function or(): boolean {
    let ok = and();
    while (peek() === 'OR') {
      at++;
      ok = and() || ok;
    }
    return ok;
  }
  function and(): boolean {
    let ok = atom();
    while (peek() === 'AND') {
      at++;
      ok = atom() && ok;
    }
    return ok;
  }
  function atom(): boolean {
    const token = tokens[at++];
    if (token === undefined) throw new Error('unexpected end');
    if (token === '(') {
      const ok = or();
      if (tokens[at++] !== ')') throw new Error('missing )');
      return ok;
    }
    if (['AND', 'OR', 'WITH', ')'].includes(token.toUpperCase())) throw new Error(`unexpected ${token}`);
    if (peek() === 'WITH') at += 2; // An exception only adds permissions (e.g. LLVM-exception).
    return Object.hasOwn(ALLOWED_LICENSES, token);
  }

  try {
    const ok = or();
    return at === tokens.length && ok;
  } catch {
    return false;
  }
}

/** The npm package a file path belongs to ("react", "@fontsource/caveat"), or null if it isn't in node_modules. */
export function packageName(path: string): string | null {
  const parts = path.replace(/\\/g, '/').split('/');
  const at = parts.lastIndexOf('node_modules');
  if (at < 0 || at + 1 >= parts.length) return null;
  const name = parts[at + 1].startsWith('@') ? `${parts[at + 1]}/${parts[at + 2] ?? ''}` : parts[at + 1];
  return name.split('?')[0] || null;
}

type LockEntry = { license?: unknown; version?: string; link?: boolean };

/** Every package in an npm lockfile (package-lock.json, parsed) whose licence isn't allowed, as readable lines. */
export function licenseProblems(lockfile: { packages?: object }, where: string): string[] {
  const problems: string[] = [];
  for (const [path, entry] of Object.entries((lockfile.packages ?? {}) as Record<string, LockEntry>)) {
    if (!path || entry.link) continue; // The project itself, or a local link.
    const name = packageName(path) ?? path;
    if (Object.hasOwn(REVIEWED_PACKAGES, name)) continue;
    const license = entry.license;
    if (typeof license !== 'string' || !isAllowedLicense(license)) {
      problems.push(`${where}: ${name}@${entry.version ?? '?'} has licence ${JSON.stringify(license ?? 'none')}`);
    }
  }
  return problems;
}
