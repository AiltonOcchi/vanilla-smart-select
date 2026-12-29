/**
 * A search that is still waiting for the debounce must not be skipped by
 * Enter nor outlive the dropdown (REVIEW.md item 26).
 *
 * All tests use the default searchDelay (250 ms) and act inside that window.
 */

import {
  KEY,
  mountSelect,
  createInstance,
  cleanup,
  pressKey,
  click,
  isOpen,
  searchInputOf,
  resultIds,
  resultById,
  typeSearch,
  flushPromises
} from './helpers.js';

const FRUITS =
  '<option value="a">Apple</option>' +
  '<option value="b">Brazil nut</option>' +
  '<option value="c">Cherry</option>';

const ALL = ['a', 'b', 'c'];

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('Enter before the debounce fires', () => {
  test('selects the first match of what was typed, not the stale highlight', () => {
    const select = mountSelect(FRUITS);
    const instance = createInstance(select);
    instance.open();

    typeSearch(select, 'bra');
    jest.advanceTimersByTime(100);
    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toBe('b');
    expect(select.value).toBe('b');
    expect(isOpen(select)).toBe(false);
  });

  test('selects nothing when what was typed has no match', () => {
    const select = mountSelect(FRUITS);
    const instance = createInstance(select);
    instance.open();

    typeSearch(select, 'zzz');
    jest.advanceTimersByTime(100);
    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toBe('a');
    expect(isOpen(select)).toBe(true);
    expect(resultIds(select)).toEqual([]);
  });

  test('multiple: selects the match and does not re-run the old term later', () => {
    const select = mountSelect(FRUITS, { multiple: '' });
    const instance = createInstance(select);
    instance.open();

    typeSearch(select, 'che');
    jest.advanceTimersByTime(100);
    pressKey(searchInputOf(select), KEY.ENTER);
    jest.advanceTimersByTime(1000);

    expect(instance.val()).toEqual(['c']);
    expect(searchInputOf(select).value).toBe('');
    expect(resultIds(select)).toEqual(ALL);
  });

  test('tags: creates the tag that was typed', () => {
    const select = mountSelect(FRUITS, { multiple: '' });
    const instance = createInstance(select, { tags: true });
    instance.open();

    typeSearch(select, 'kiwi');
    jest.advanceTimersByTime(100);
    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toEqual(['kiwi']);
  });

  test('after the debounce has fired, Enter behaves as before', () => {
    const select = mountSelect(FRUITS);
    const instance = createInstance(select);
    instance.open();

    typeSearch(select, 'che');
    jest.advanceTimersByTime(250);
    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toBe('c');
  });

  test('the pending search runs only once', () => {
    const select = mountSelect(FRUITS, { closeOnSelect: false });
    const instance = createInstance(select);
    const onQuery = jest.fn();
    instance.open();
    instance.on('vs:query', onQuery);

    typeSearch(select, 'bra');
    jest.advanceTimersByTime(100);
    pressKey(searchInputOf(select), KEY.ENTER);
    jest.advanceTimersByTime(1000);

    expect(onQuery.mock.calls.filter(([data]) => data.term === 'bra')).toHaveLength(1);
  });
});

describe('closing before the debounce fires', () => {
  test.each([
    ['Escape', (select) => pressKey(searchInputOf(select), KEY.ESC)],
    ['Tab', (select) => pressKey(searchInputOf(select), KEY.TAB)],
    ['close()', (_select, instance) => instance.close()]
  ])('%s discards the pending search', (_name, closeIt) => {
    const select = mountSelect(FRUITS);
    const instance = createInstance(select);
    instance.open();

    typeSearch(select, 'che');
    jest.advanceTimersByTime(100);
    closeIt(select, instance);
    jest.advanceTimersByTime(1000);

    expect(isOpen(select)).toBe(false);
    expect(searchInputOf(select).value).toBe('');
    expect(resultIds(select)).toEqual(ALL);

    instance.open();
    expect(resultIds(select)).toEqual(ALL);
  });

  test('clicking an item of a multiple select discards the pending search', () => {
    const select = mountSelect(FRUITS, { multiple: '' });
    const instance = createInstance(select);
    instance.open();

    typeSearch(select, 'che');
    jest.advanceTimersByTime(100);
    click(resultById(select, 'a'));
    jest.advanceTimersByTime(1000);

    expect(instance.val()).toEqual(['a']);
    expect(searchInputOf(select).value).toBe('');
    expect(resultIds(select)).toEqual(ALL);
  });

  test('destroy() discards the pending search', () => {
    const select = mountSelect(FRUITS);
    const instance = createInstance(select);
    const onQuery = jest.fn();
    instance.open();
    typeSearch(select, 'che');
    jest.advanceTimersByTime(100);

    instance.destroy();
    instance.on('vs:query', onQuery);
    jest.advanceTimersByTime(1000);

    expect(onQuery).not.toHaveBeenCalled();
  });
});

describe('AJAX', () => {
  function setup() {
    const requests = [];
    const transport = (params) => {
      const request = { params };
      const promise = new Promise((resolve) => {
        request.resolve = resolve;
      });
      promise.abort = () => {};
      requests.push(request);
      return promise;
    };
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, delay: 250, processResults: (data) => data }
    });
    return { select, instance, requests };
  }

  const pageOf = (prefix) => ({
    results: [
      { id: `${prefix}1`, text: `${prefix} one` },
      { id: `${prefix}2`, text: `${prefix} two` }
    ]
  });

  test('Enter before the debounce fires sends the search now and does not pick a stale result', async () => {
    const { select, instance, requests } = setup();
    instance.open();
    requests[0].resolve(pageOf('old'));
    await flushPromises();

    typeSearch(select, 'new');
    jest.advanceTimersByTime(100);
    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toBeNull();
    expect(isOpen(select)).toBe(true);
    expect(requests).toHaveLength(2);
    expect(requests[1].params).toEqual({ term: 'new', page: 1 });

    jest.advanceTimersByTime(1000);
    expect(requests).toHaveLength(2);
  });

  test('closing before the debounce fires sends no request', async () => {
    const { select, instance, requests } = setup();
    instance.open();
    requests[0].resolve(pageOf('old'));
    await flushPromises();

    typeSearch(select, 'new');
    jest.advanceTimersByTime(100);
    instance.close();
    jest.advanceTimersByTime(1000);

    expect(requests).toHaveLength(1);
  });
});
