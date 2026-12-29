/**
 * Items whose `text` is not a string (e.g. years, codes) must render and be
 * searchable like any other item (REVIEW.md item 37).
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  selectionOf,
  resultElements,
  resultIds,
  typeSearch,
  flushPromises
} from './helpers.js';

const YEARS = [
  { id: 'y24', text: 2024 },
  { id: 'y25', text: 2025 },
  { id: 'zero', text: 0 }
];

let errorSpy;

beforeEach(() => {
  jest.useFakeTimers();
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('numeric text is rendered in the results', () => {
  const select = mountSelect('');
  createInstance(select, { data: YEARS });

  expect(resultElements(select).map((el) => el.textContent)).toEqual([
    '2024',
    '2025',
    '0'
  ]);
});

test('numeric text is rendered in the selection', () => {
  const select = mountSelect('');
  const instance = createInstance(select, { data: YEARS });

  instance.select('y25');

  expect(
    selectionOf(select).querySelector('.vs-selection__rendered').textContent
  ).toBe('2025');
  expect(instance.getSelected().text).toBe('2025');
});

test('numeric text can be searched', () => {
  const select = mountSelect('');
  const instance = createInstance(select, { data: YEARS, searchDelay: 0 });
  instance.open();

  typeSearch(select, '25');

  expect(resultIds(select)).toEqual(['y25']);
  expect(errorSpy).not.toHaveBeenCalled();
});

test('numeric text inside groups is rendered and searchable', () => {
  const select = mountSelect('');
  const instance = createInstance(select, {
    searchDelay: 0,
    data: [{ text: 'Years', children: [{ id: 'a', text: 1999 }, { id: 'b', text: 2001 }] }]
  });
  instance.open();

  typeSearch(select, '99');

  expect(resultIds(select)).toEqual(['a']);
  expect(resultElements(select)[0].textContent).toBe('1999');
});

test('an item without id still uses its original text value as id', () => {
  const select = mountSelect('');
  const instance = createInstance(select, { data: [{ text: 2024 }] });

  instance.select(2024);

  expect(instance.val()).toBe(2024);
});

test('a missing text is rendered as empty and does not break the search', () => {
  const select = mountSelect('');
  const instance = createInstance(select, {
    searchDelay: 0,
    data: [{ id: 'none' }, { id: 'nul', text: null }, { id: 'ok', text: 'Okay' }]
  });
  instance.open();

  typeSearch(select, 'ok');

  expect(resultIds(select)).toEqual(['ok']);
  expect(errorSpy).not.toHaveBeenCalled();
});

test('numeric text from an AJAX response is rendered', async () => {
  const select = mountSelect('');
  const instance = createInstance(select, {
    ajax: {
      transport: () => {
        const promise = Promise.resolve([{ id: 'r', text: 42 }]);
        promise.abort = () => {};
        return promise;
      }
    }
  });

  instance.open();
  await flushPromises();

  expect(resultElements(select).map((el) => el.textContent)).toEqual(['42']);
});
