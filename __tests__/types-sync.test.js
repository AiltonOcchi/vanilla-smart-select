/**
 * types/index.d.ts is written by hand. These checks catch it drifting from
 * the code: every member it declares must exist, and every public member
 * of the code must be declared. The types themselves are checked by
 * `npm run test:types`.
 */

import fs from 'fs';
import path from 'path';
import VanillaSmartSelect, * as api from '../src/index.js';

const dts = fs.readFileSync(
  path.resolve(__dirname, '../types/index.d.ts'),
  'utf8'
);

/** Body of `export class Name ... { ... }` or `export const Name: { ... }`. */
function block(pattern) {
  const start = dts.search(pattern);
  expect(start).toBeGreaterThan(-1);
  const open = dts.indexOf('{', start);
  let depth = 1;
  let index = open + 1;
  while (depth > 0) {
    if (dts[index] === '{') depth++;
    if (dts[index] === '}') depth--;
    index++;
  }
  return dts.slice(open + 1, index - 1);
}

function publicMethods(Class) {
  return Object.getOwnPropertyNames(Class.prototype).filter(
    (name) => name !== 'constructor' && !name.startsWith('_')
  );
}

function declaredMethods(body) {
  const names = new Set();
  const method = /^ {2}(?!static |readonly )([a-zA-Z]+)[<(]/gm;
  let match;
  while ((match = method.exec(body))) names.add(match[1]);
  names.delete('constructor');
  return [...names];
}

describe('type definitions follow the code', () => {
  test.each([
    ['VanillaSmartSelect', VanillaSmartSelect, /export class VanillaSmartSelect /],
    ['EventEmitter', api.EventEmitter, /export class EventEmitter /],
    ['Options', api.Options, /export class Options /]
  ])('%s: same public methods', (_name, Class, pattern) => {
    expect(declaredMethods(block(pattern)).sort()).toEqual(
      publicMethods(Class).sort()
    );
  });

  test('every named export is declared', () => {
    Object.keys(api)
      .filter((name) => name !== 'default')
      .forEach((name) => {
        expect(dts).toMatch(
          new RegExp(`export (const|function|class) ${name}\\b`)
        );
      });
  });

  test('every option with a default is declared, except the ones not implemented', () => {
    const body = block(/export interface VanillaSmartSelectOptions /);
    const declared = [...body.matchAll(/^ {2}([a-zA-Z]+)\??:/gm)].map(
      (match) => match[1]
    );
    // Present in DEFAULTS for compatibility, read by nothing (see REVIEW.md)
    const notImplemented = ['dropdownAutoWidth', 'debug'];

    expect(declared.sort()).toEqual(
      Object.keys(api.DEFAULTS)
        .filter((name) => !notImplemented.includes(name))
        .sort()
    );
  });

  test.each([
    ['EVENTS', api.EVENTS],
    ['KEYS', api.KEYS]
  ])('%s: same keys and values', (name, constants) => {
    const body = block(new RegExp(`export const ${name}: `));
    const declared = Object.fromEntries(
      [...body.matchAll(/readonly ([A-Z_]+): '?([^';]+)'?;/g)].map((match) => [
        match[1],
        String(match[2])
      ])
    );
    const actual = Object.fromEntries(
      Object.entries(constants).map(([key, value]) => [key, String(value)])
    );

    expect(declared).toEqual(actual);
  });

  test('every language key is declared', () => {
    const body = block(/export interface Language /);
    const declared = [...body.matchAll(/^ {2}([a-zA-Z]+):/gm)].map(
      (match) => match[1]
    );

    expect(declared.sort()).toEqual(Object.keys(api.getLanguage('en')).sort());
  });
});
