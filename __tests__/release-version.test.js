/**
 * scripts/lib/version-refs.js — the text transformations behind
 * `npm run release:version`.
 */

import {
  isValidVersion,
  replaceVersionReferences,
  releaseChangelog
} from '../scripts/lib/version-refs.js';

describe('isValidVersion', () => {
  test.each(['1.1.0', '2.0.0', '10.20.30', '2.0.0-beta.1'])('%s is valid', (v) => {
    expect(isValidVersion(v)).toBe(true);
  });

  test.each(['1.1', 'v1.1.0', '1.1.0.0', 'next', '', undefined])(
    '%s is not valid',
    (v) => {
      expect(isValidVersion(v)).toBe(false);
    }
  );
});

describe('replaceVersionReferences', () => {
  const run = (text) => replaceVersionReferences(text, '1.0.6', '1.1.0');

  test('CDN links', () => {
    expect(
      run('https://cdn.jsdelivr.net/npm/vanilla-smart-select@1.0.6/dist/x.js')
    ).toEqual({
      text: 'https://cdn.jsdelivr.net/npm/vanilla-smart-select@1.1.0/dist/x.js',
      count: 1
    });
  });

  test('v-prefixed labels and titles', () => {
    expect(run('<div class="sidebar-logo-subtitle">v1.0.6</div>').text).toBe(
      '<div class="sidebar-logo-subtitle">v1.1.0</div>'
    );
    expect(run('<title>X - VanillaSmartSelect v1.0.6</title>').text).toBe(
      '<title>X - VanillaSmartSelect v1.1.0</title>'
    );
  });

  test('the @version tag of a file header', () => {
    expect(run(' * @version 1.0.6').text).toBe(' * @version 1.1.0');
  });

  test('counts every replacement', () => {
    expect(run('v1.0.6 and vanilla-smart-select@1.0.6').count).toBe(2);
  });

  test('leaves other versions and look-alikes alone', () => {
    const untouched = [
      'vanilla-smart-select@1.0.5/dist',
      'other-package@1.0.6',
      'v1.0.60',
      'v11.0.6',
      'rev1.0.6',
      'fixed in 1.0.6',
      '"jest": "^1.0.6"'
    ].join('\n');

    expect(run(untouched)).toEqual({ text: untouched, count: 0 });
  });

  test('the dots of the old version are literal', () => {
    expect(run('v1x0y6').count).toBe(0);
  });
});

describe('releaseChangelog', () => {
  const REPO = 'https://github.com/o/r';
  const changelog = [
    '# Changelog',
    '',
    '## [Unreleased]',
    '',
    '### Fixed',
    '',
    '- A fix.',
    '',
    '## [1.0.6] - 2026-08-15',
    '',
    '- Older.',
    '',
    `[Unreleased]: ${REPO}/compare/v1.0.6...HEAD`,
    `[1.0.6]: ${REPO}/compare/v1.0.5...v1.0.6`,
    ''
  ].join('\n');

  test('moves the unreleased entries under the new version', () => {
    const result = releaseChangelog(changelog, '1.0.6', '1.1.0', '2026-12-29');

    expect(result).toBe(
      [
        '# Changelog',
        '',
        '## [Unreleased]',
        '',
        '## [1.1.0] - 2026-12-29',
        '',
        '### Fixed',
        '',
        '- A fix.',
        '',
        '## [1.0.6] - 2026-08-15',
        '',
        '- Older.',
        '',
        `[Unreleased]: ${REPO}/compare/v1.1.0...HEAD`,
        `[1.1.0]: ${REPO}/compare/v1.0.6...v1.1.0`,
        `[1.0.6]: ${REPO}/compare/v1.0.5...v1.0.6`,
        ''
      ].join('\n')
    );
  });

  test('keeps CRLF line endings', () => {
    const crlf = changelog.replace(/\n/g, '\r\n');
    const result = releaseChangelog(crlf, '1.0.6', '1.1.0', '2026-12-29');

    expect(result).toContain('## [1.1.0] - 2026-12-29\r\n');
    expect(result.replace(/\r\n/g, '')).not.toContain('\n');
  });

  test('refuses to release with nothing under Unreleased', () => {
    const empty = changelog.replace('### Fixed\n\n- A fix.\n\n', '');

    expect(() =>
      releaseChangelog(empty, '1.0.6', '1.1.0', '2026-12-29')
    ).toThrow(/nothing/i);
  });

  test('refuses a version that is already in the changelog', () => {
    expect(() =>
      releaseChangelog(changelog, '1.0.5', '1.0.6', '2026-12-29')
    ).toThrow(/already/i);
  });

  test('refuses a changelog without an Unreleased section', () => {
    expect(() =>
      releaseChangelog('# Changelog\n', '1.0.6', '1.1.0', '2026-12-29')
    ).toThrow(/Unreleased/);
  });
});
