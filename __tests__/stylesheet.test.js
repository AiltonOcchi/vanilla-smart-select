/**
 * The stylesheet that ships (src/styles/vanilla-smart-select.css is the only
 * CSS the build processes) must style what the library renders.
 *
 * REVIEW.md item 51: core.css and themes/default.css were never part of the
 * build, and some rules existed only there.
 */

import fs from 'fs';
import path from 'path';

const STYLES_DIR = path.resolve(__dirname, '../src/styles');
const css = fs
  .readFileSync(path.join(STYLES_DIR, 'vanilla-smart-select.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

/** Declarations of every rule whose selector list contains the selector. */
function declarationsFor(selector) {
  const found = [];
  const rule = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = rule.exec(css))) {
    const selectors = match[1].split(',').map((one) => one.trim());
    if (selectors.includes(selector)) {
      found.push(match[2]);
    }
  }
  return found.join(';');
}

describe('item 51: the shipped stylesheet covers what the library renders', () => {
  test('it is the only stylesheet in src/styles', () => {
    const files = [];
    const walk = (dir) => {
      fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else files.push(path.relative(STYLES_DIR, full));
      });
    };
    walk(STYLES_DIR);

    expect(files).toEqual(['vanilla-smart-select.css']);
  });

  test.each([
    ['.vs-results__error', 'the AJAX error message'],
    ['.vs-results__loading', 'the AJAX loading message'],
    ['.vs-results__loading-more', 'the "loading more" row'],
    ['.vs-result--tag', 'the "create tag" row']
  ])('%s (%s) has a rule', (selector) => {
    expect(declarationsFor(selector)).not.toBe('');
  });

  test('the invalid state colors the border of the selection', () => {
    expect(
      declarationsFor(
        '.vs-container--default.vs-container--invalid .vs-selection'
      )
    ).toMatch(/border-color/);
  });

  test('the live region is taken out of the layout', () => {
    expect(declarationsFor('.vs-sr-only')).toMatch(/position:\s*absolute/);
  });

  test('the arrow stays at the right edge when nothing is rendered before it', () => {
    expect(
      declarationsFor('.vs-container--default .vs-selection__arrow')
    ).toMatch(/margin-left:\s*auto/);
  });
});
