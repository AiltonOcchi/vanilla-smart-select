/**
 * Text transformations behind `npm run release:version`.
 * Pure functions, so they can be tested (__tests__/release-version.test.js).
 */

const PACKAGE_NAME = 'vanilla-smart-select';

/**
 * @param {string} version
 * @returns {boolean} Whether it is MAJOR.MINOR.PATCH, optionally -prerelease
 */
export function isValidVersion(version) {
  return (
    typeof version === 'string' &&
    /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)
  );
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replace the references to the package version in a text: CDN links
 * (`vanilla-smart-select@1.0.6`), labels (`v1.0.6`) and `@version 1.0.6`.
 * A bare `1.0.6` is left alone: it may be anything.
 *
 * @param {string} text
 * @param {string} oldVersion
 * @param {string} newVersion
 * @returns {{text: string, count: number}}
 */
export function replaceVersionReferences(text, oldVersion, newVersion) {
  const old = escapeRegExp(oldVersion);
  // Not followed by more of a version number (1.0.60, 1.0.6.1)
  const end = '(?![0-9A-Za-z]|\\.[0-9])';
  const patterns = [
    new RegExp(`(${escapeRegExp(PACKAGE_NAME)}@)${old}${end}`, 'g'),
    new RegExp(`((?<![0-9A-Za-z])v)${old}${end}`, 'g'),
    new RegExp(`(@version\\s+)${old}${end}`, 'g')
  ];

  let count = 0;
  let result = text;
  patterns.forEach((pattern) => {
    result = result.replace(pattern, (_match, prefix) => {
      count++;
      return prefix + newVersion;
    });
  });

  return { text: result, count };
}

/**
 * Turn the Unreleased section of a Keep a Changelog file into a release:
 * its entries move under `## [newVersion] - date`, an empty Unreleased
 * stays on top, and the compare links at the bottom are updated.
 *
 * @param {string} changelog
 * @param {string} oldVersion
 * @param {string} newVersion
 * @param {string} date - YYYY-MM-DD
 * @returns {string}
 */
export function releaseChangelog(changelog, oldVersion, newVersion, date) {
  const crlf = changelog.includes('\r\n');
  let text = changelog.replace(/\r\n/g, '\n');

  const heading = '## [Unreleased]\n';
  const start = text.indexOf(heading);
  if (start === -1) {
    throw new Error('CHANGELOG has no "## [Unreleased]" section');
  }
  if (text.includes(`## [${newVersion}]`)) {
    throw new Error(`CHANGELOG already has a section for ${newVersion}`);
  }

  const bodyStart = start + heading.length;
  const next = text.indexOf('\n## [', bodyStart);
  const bodyEnd = next === -1 ? text.length : next + 1;
  if (text.slice(bodyStart, bodyEnd).trim() === '') {
    throw new Error('CHANGELOG has nothing under "## [Unreleased]" to release');
  }

  text =
    text.slice(0, bodyStart) +
    `\n## [${newVersion}] - ${date}\n` +
    text.slice(bodyStart);

  // Compare links: [Unreleased]: .../compare/vOLD...HEAD
  const link = new RegExp(
    `^\\[Unreleased\\]: (.+)/compare/v${escapeRegExp(oldVersion)}\\.\\.\\.HEAD$`,
    'm'
  );
  text = text.replace(
    link,
    (_match, repo) =>
      `[Unreleased]: ${repo}/compare/v${newVersion}...HEAD\n` +
      `[${newVersion}]: ${repo}/compare/v${oldVersion}...v${newVersion}`
  );

  return crlf ? text.replace(/\n/g, '\r\n') : text;
}
