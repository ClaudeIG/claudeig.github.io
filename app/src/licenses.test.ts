import { describe, expect, it } from 'vitest';
import appLock from '../package-lock.json';
import backendLock from '../../backend/package-lock.json';
import { isAllowedLicense, licenseProblems, packageName } from './licenses';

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
