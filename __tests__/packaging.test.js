/**
 * Packaging decisions (REVIEW.md items 40 and 53; decisions D7 and D10).
 */

import fs from 'fs';
import path from 'path';
import VanillaSmartSelect, * as lib from '../src/index.js';
import { mountSelect, createInstance, cleanup } from './helpers.js';

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8')
);

afterEach(() => {
  cleanup();
});

describe('D10 — named exports reachable from the class', () => {
  // The browser build exposes only the class as window.VanillaSmartSelect,
  // so this is the only way to reach them from a <script> tag.
  test.each([
    'vanillaSmartSelect',
    'EventEmitter',
    'Options',
    'EVENTS',
    'ARIA',
    'KEYS',
    'DEFAULTS',
    'dom',
    'decorators',
    'removeDiacritics',
    'diacritics',
    'i18n',
    'getLanguage',
    'detectBrowserLanguage',
    'getAvailableLanguages'
  ])('VanillaSmartSelect.%s is the named export', (name) => {
    expect(lib[name]).toBeDefined();
    expect(VanillaSmartSelect[name]).toBe(lib[name]);
  });

  test('the class still works as a constructor and keeps its name', () => {
    const select = mountSelect('<option value="a">Alpha</option>');
    const instance = new VanillaSmartSelect(select);

    expect(instance).toBeInstanceOf(VanillaSmartSelect);
    expect(VanillaSmartSelect.name).toBe('VanillaSmartSelect');
    instance.destroy();
  });
});

describe('D10 — language as a locale code', () => {
  test('the language option accepts a code', () => {
    const select = mountSelect('<option value="a">Alpha</option>');
    const instance = createInstance(select, { language: 'pt-BR' });

    expect(instance.options.get('language')).toBe(lib.getLanguage('pt-BR'));
    expect(instance.options.get('language').searchPlaceholder).toBe(
      lib.getLanguage('pt-BR').searchPlaceholder
    );
  });

  test('upgrade safety: a language object is still merged over the default', () => {
    const select = mountSelect('<option value="a">Alpha</option>');
    const instance = createInstance(select, {
      language: { searchPlaceholder: 'Find...' }
    });

    const language = instance.options.get('language');
    expect(language.searchPlaceholder).toBe('Find...');
    expect(language.loading).toBe(lib.DEFAULTS.language.loading);
  });

  test('an unknown code falls back to English, like getLanguage()', () => {
    const select = mountSelect('<option value="a">Alpha</option>');
    const instance = createInstance(select, { language: 'xx' });

    expect(instance.options.get('language')).toBe(lib.getLanguage('en'));
  });

  test('updateLanguage() accepts a code', () => {
    const select = mountSelect('<option value="a">Alpha</option>');
    const instance = createInstance(select, { language: 'en' });

    instance.updateLanguage('es');

    expect(instance.options.get('language')).toBe(lib.getLanguage('es'));
  });

  test('updateLanguage() still accepts an object and rejects other values', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const select = mountSelect('<option value="a">Alpha</option>');
    const instance = createInstance(select, { language: 'en' });

    instance.updateLanguage(lib.getLanguage('pt-BR'));
    expect(instance.options.get('language')).toBe(lib.getLanguage('pt-BR'));

    instance.updateLanguage(42);
    expect(instance.options.get('language')).toBe(lib.getLanguage('pt-BR'));
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('D7 — package exports', () => {
  test('files under dist/ can be imported by path, as older docs instructed', () => {
    expect(pkg.exports['./dist/*']).toBe('./dist/*');
  });

  test('upgrade safety: the existing entries are unchanged', () => {
    expect(pkg.exports['.']).toEqual({
      // Added with the type definitions; must come first to be picked up
      types: './types/index.d.ts',
      import: './dist/vanilla-smart-select.esm.js',
      require: './dist/vanilla-smart-select.cjs.js',
      browser: './dist/vanilla-smart-select.js',
      default: './dist/vanilla-smart-select.js'
    });
    expect(pkg.exports['./style.css']).toBe('./dist/vanilla-smart-select.css');
  });

  test('the type definitions are published and declared', () => {
    expect(pkg.types).toBe('types/index.d.ts');
    expect(Object.keys(pkg.exports['.'])[0]).toBe('types');
    expect(pkg.files).toContain('types/index.d.ts');
    expect(fs.existsSync(path.resolve(__dirname, '..', pkg.types))).toBe(true);
  });
});
