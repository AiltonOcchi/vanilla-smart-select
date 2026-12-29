/**
 * Characterization: local search / filtering.
 *
 * Most tests use searchDelay: 0 so filtering is synchronous; the default
 * 250 ms debounce has its own test.
 */

import { getLanguage } from '../src/index.js';
import {
  mountSelect,
  createInstance,
  cleanup,
  dropdownOf,
  searchInputOf,
  resultIds,
  highlightedId,
  typeSearch
} from './helpers.js';

const CITIES =
  '<option value="sp">São Paulo</option>' +
  '<option value="rj">Rio de Janeiro</option>' +
  '<option value="sa">Salvador</option>' +
  '<option value="ps">Porto Seguro</option>';

const noResultsText = (select) => {
  const element = dropdownOf(select).querySelector(
    '.vs-results--no-results:not([data-vs-too-short])'
  );
  return element ? element.textContent : null;
};

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('search box', () => {
  test('is rendered by default, with the language placeholder', () => {
    const select = mountSelect(CITIES);
    createInstance(select, { language: getLanguage('en') });

    const input = searchInputOf(select);
    expect(input).not.toBeNull();
    expect(input.placeholder).toBe('Search...');
    expect(input.getAttribute('aria-label')).toBe('Search options');
  });

  test('searchPlaceholder overrides the language placeholder', () => {
    const select = mountSelect(CITIES);
    createInstance(select, { searchPlaceholder: 'Find a city' });

    expect(searchInputOf(select).placeholder).toBe('Find a city');
  });

  test('searchable: false renders no search box', () => {
    const select = mountSelect(CITIES);
    createInstance(select, { searchable: false });

    expect(searchInputOf(select)).toBeNull();
  });
});

describe('matching', () => {
  test('default strategy is "contains", ignoring case', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.open();

    typeSearch(select, 'SE');

    expect(resultIds(select)).toEqual(['ps']);
  });

  test('ignores diacritics in both the term and the text', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.open();

    typeSearch(select, 'sao');
    expect(resultIds(select)).toEqual(['sp']);

    typeSearch(select, 'SÃO');
    expect(resultIds(select)).toEqual(['sp']);
  });

  test('matchStrategy "startsWith" only matches the beginning', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, {
      searchDelay: 0,
      matchStrategy: 'startsWith'
    });
    instance.open();

    typeSearch(select, 's');

    expect(resultIds(select)).toEqual(['sp', 'sa']);
  });

  test('matchStrategy "exact" needs the whole text', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, {
      searchDelay: 0,
      matchStrategy: 'exact'
    });
    instance.open();

    typeSearch(select, 'salva');
    expect(resultIds(select)).toEqual([]);

    typeSearch(select, 'salvador');
    expect(resultIds(select)).toEqual(['sa']);
  });

  test('a custom matcher receives (term, item) and decides the match', () => {
    const select = mountSelect(CITIES);
    const matcher = jest.fn((term, item) => item.id === term);
    const instance = createInstance(select, { searchDelay: 0, matcher });
    instance.open();

    typeSearch(select, 'rj');

    expect(resultIds(select)).toEqual(['rj']);
    expect(matcher).toHaveBeenCalledWith(
      'rj',
      expect.objectContaining({ id: 'sp', text: 'São Paulo' })
    );
  });

  test('an empty term shows everything', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.open();

    typeSearch(select, 'rio');
    typeSearch(select, '');

    expect(resultIds(select)).toEqual(['sp', 'rj', 'sa', 'ps']);
  });
});

describe('groups', () => {
  test('keeps only matching children and drops groups without a match', () => {
    const select = mountSelect(
      '<optgroup label="Fruits">' +
        '<option value="apple">Apple</option>' +
        '<option value="grape">Grape</option>' +
        '</optgroup>' +
        '<optgroup label="Veg"><option value="kale">Kale</option></optgroup>'
    );
    const instance = createInstance(select, { searchDelay: 0 });
    instance.open();

    typeSearch(select, 'ap');

    expect(resultIds(select)).toEqual(['apple', 'grape']);
    const headers = Array.from(
      dropdownOf(select).querySelectorAll('.vs-result--group')
    ).map((el) => el.textContent);
    expect(headers).toEqual(['Fruits']);
  });
});

describe('messages', () => {
  test('shows the "no results" message of the configured language', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, {
      searchDelay: 0,
      language: getLanguage('pt-BR')
    });
    instance.open();

    typeSearch(select, 'zzz');

    expect(resultIds(select)).toEqual([]);
    expect(noResultsText(select)).toBe(getLanguage('pt-BR').noResults);
  });

  test('searchMinimumLength shows a hint until the term is long enough', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, {
      searchDelay: 0,
      searchMinimumLength: 2,
      language: getLanguage('en')
    });
    instance.open();

    typeSearch(select, 's');
    const hint = dropdownOf(select).querySelector('[data-vs-too-short]');
    expect(hint.textContent).toBe('Please enter 2 or more characters');
    expect(resultIds(select)).toEqual([]);
    expect(noResultsText(select)).toBeNull();

    typeSearch(select, 'sa');
    expect(dropdownOf(select).querySelector('[data-vs-too-short]')).toBeNull();
    expect(resultIds(select)).toEqual(['sp', 'sa']);
  });
});

describe('highlight and reset', () => {
  test('the first match is highlighted after filtering', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.open();

    typeSearch(select, 'r');

    expect(resultIds(select)[0]).toBe('rj');
    expect(highlightedId(select)).toBe('rj');
  });

  test('the selected item is highlighted when it is among the matches', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.select('sa');
    instance.open();

    typeSearch(select, 's');

    expect(resultIds(select)).toEqual(['sp', 'sa', 'ps']);
    expect(highlightedId(select)).toBe('sa');
  });

  test('closing empties the search box and restores the full list', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.open();
    typeSearch(select, 'rio');

    instance.close();

    expect(searchInputOf(select).value).toBe('');
    expect(resultIds(select)).toEqual(['sp', 'rj', 'sa', 'ps']);
  });
});

describe('debounce', () => {
  test('with the default searchDelay the list is filtered after 250 ms', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select);
    instance.open();

    typeSearch(select, 'rio');
    jest.advanceTimersByTime(249);
    expect(resultIds(select)).toEqual(['sp', 'rj', 'sa', 'ps']);

    jest.advanceTimersByTime(1);
    expect(resultIds(select)).toEqual(['rj']);
  });

  test('only the last term typed within the delay is searched', () => {
    const select = mountSelect(CITIES);
    const instance = createInstance(select);
    instance.open();

    typeSearch(select, 'r');
    jest.advanceTimersByTime(100);
    typeSearch(select, 'sal');
    jest.advanceTimersByTime(250);

    expect(resultIds(select)).toEqual(['sa']);
  });
});
