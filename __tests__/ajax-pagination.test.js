/**
 * AJAX pagination and request bookkeeping (REVIEW.md items 27 and 50, and
 * the AJAX residue of item 26).
 */

import {
  KEY,
  mountSelect,
  createInstance,
  cleanup,
  pressKey,
  click,
  dropdownOf,
  isOpen,
  searchInputOf,
  resultIds,
  resultById,
  highlightedId,
  typeSearch,
  flushPromises,
  manualTransport
} from './helpers.js';

const page = (prefix, more = false) => ({
  results: [
    { id: `${prefix}1`, text: `${prefix} one` },
    { id: `${prefix}2`, text: `${prefix} two` }
  ],
  pagination: { more }
});

const errorMessage = (select) =>
  dropdownOf(select).querySelector('.vs-results__error');

const noResults = (select) =>
  dropdownOf(select).querySelector('.vs-results--no-results');

function setup({ multiple = false } = {}) {
  const { transport, requests } = manualTransport();
  const select = mountSelect('', multiple ? { multiple: '' } : {});
  const instance = createInstance(select, {
    ajax: { transport, delay: 10, processResults: (data) => data }
  });
  const last = () => requests[requests.length - 1];
  const respond = async (response) => {
    last().resolve(response);
    await flushPromises();
  };
  return { select, instance, requests, last, respond };
}

/** Open and load page 1 ("a") and page 2 ("b"), with more pages available. */
async function openWithTwoPages(context) {
  context.instance.open();
  await context.respond(page('a', true));
  context.instance.resultsAdapter.loadMore();
  await context.respond(page('b', true));
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('item 27 — the page counter', () => {
  test('reopening starts again from page 1', async () => {
    const context = setup();
    const { select, instance, requests, last, respond } = context;
    await openWithTwoPages(context);
    expect(resultIds(select)).toEqual(['a1', 'a2', 'b1', 'b2']);

    instance.close();
    instance.open();

    expect(last().params).toEqual({ term: '', page: 1 });
    await respond(page('fresh', true));
    expect(resultIds(select)).toEqual(['fresh1', 'fresh2']);

    instance.resultsAdapter.loadMore();
    expect(last().params).toEqual({ term: '', page: 2 });
    expect(requests).toHaveLength(4);
  });

  test('reopening after a search requests the empty term the search box shows', async () => {
    const { select, instance, last, respond } = setup();
    instance.open();
    await respond(page('a'));
    typeSearch(select, 'xyz');
    jest.advanceTimersByTime(10);
    await respond(page('x'));

    instance.close();
    instance.open();

    expect(searchInputOf(select).value).toBe('');
    expect(last().params).toEqual({ term: '', page: 1 });
  });

  test('a new search after loading more pages starts from page 1', async () => {
    const context = setup();
    const { select, last } = context;
    await openWithTwoPages(context);

    typeSearch(select, 'new');
    jest.advanceTimersByTime(10);

    expect(last().params).toEqual({ term: 'new', page: 1 });
  });
});

describe('item 27 — selecting does not refetch', () => {
  test('single: selecting sends no request', async () => {
    const context = setup();
    const { select, instance, requests } = context;
    await openWithTwoPages(context);
    const before = requests.length;

    click(resultById(select, 'b1'));
    await flushPromises();

    expect(instance.val()).toBe('b1');
    expect(requests).toHaveLength(before);
  });

  test('multiple: selecting with an empty search keeps every loaded page', async () => {
    const context = setup({ multiple: true });
    const { select, instance, requests } = context;
    await openWithTwoPages(context);
    const before = requests.length;

    click(resultById(select, 'b1'));
    await flushPromises();
    jest.advanceTimersByTime(100);

    expect(instance.val()).toEqual(['b1']);
    expect(requests).toHaveLength(before);
    expect(resultIds(select)).toEqual(['a1', 'a2', 'b1', 'b2']);
    expect(isOpen(select)).toBe(true);
  });

  test('multiple: selecting after a search clears the box and loads page 1 of the empty term', async () => {
    const { select, instance, requests, last, respond } = setup({
      multiple: true
    });
    instance.open();
    await respond(page('a'));
    typeSearch(select, 'xyz');
    jest.advanceTimersByTime(10);
    await respond(page('x'));
    const before = requests.length;

    click(resultById(select, 'x1'));
    await flushPromises();

    expect(instance.val()).toEqual(['x1']);
    expect(searchInputOf(select).value).toBe('');
    expect(requests).toHaveLength(before + 1);
    expect(last().params).toEqual({ term: '', page: 1 });
  });

  test('multiple: unselecting through the API sends no request', async () => {
    const context = setup({ multiple: true });
    const { select, instance, requests } = context;
    await openWithTwoPages(context);
    click(resultById(select, 'a1'));
    await flushPromises();
    const before = requests.length;

    instance.unselect('a1');
    await flushPromises();

    expect(requests).toHaveLength(before);
    expect(resultIds(select)).toEqual(['a1', 'a2', 'b1', 'b2']);
  });
});

describe('item 27 — keyboard position while loading more', () => {
  test('the highlighted item stays highlighted after a page is appended', async () => {
    const { select, instance, respond } = setup();
    instance.open();
    await respond(page('a', true));
    const input = searchInputOf(select);
    pressKey(input, KEY.DOWN);
    expect(highlightedId(select)).toBe('a2');

    instance.resultsAdapter.loadMore();
    await respond(page('b'));

    expect(highlightedId(select)).toBe('a2');

    pressKey(input, KEY.DOWN);
    expect(highlightedId(select)).toBe('b1');
  });
});

describe('item 27 — a page that fails to load', () => {
  test('keeps the loaded pages and can be retried', async () => {
    const { select, instance, requests, last, respond } = setup();
    instance.open();
    await respond(page('a', true));

    instance.resultsAdapter.loadMore();
    expect(last().params).toEqual({ term: '', page: 2 });
    last().reject(new Error('network down'));
    await flushPromises();

    expect(resultIds(select)).toEqual(['a1', 'a2']);
    expect(errorMessage(select)).not.toBeNull();

    instance.resultsAdapter.loadMore();
    expect(requests).toHaveLength(3);
    expect(last().params).toEqual({ term: '', page: 2 });

    await respond(page('b'));
    expect(resultIds(select)).toEqual(['a1', 'a2', 'b1', 'b2']);
  });

  test('the error message of a failed page goes away after 5 seconds', async () => {
    const { select, instance, last, respond } = setup();
    instance.open();
    await respond(page('a', true));
    instance.resultsAdapter.loadMore();
    last().reject(new Error('network down'));
    await flushPromises();

    jest.advanceTimersByTime(5000);

    expect(errorMessage(select)).toBeNull();
    expect(resultIds(select)).toEqual(['a1', 'a2']);
  });
});

describe('item 50 — a search that fails to load', () => {
  test('shows the error message instead of "no results"', async () => {
    const { select, instance, last } = setup();
    instance.open();

    last().reject(new Error('network down'));
    await flushPromises();

    const message = errorMessage(select);
    expect(message).not.toBeNull();
    expect(message.getAttribute('role')).toBe('alert');
    expect(noResults(select)).toBeNull();
    expect(resultIds(select)).toEqual([]);
    expect(dropdownOf(select).querySelector('.vs-results__loading')).toBeNull();
  });

  test('the message stays while it is the only content', async () => {
    const { select, instance, last } = setup();
    instance.open();
    last().reject(new Error('network down'));
    await flushPromises();

    jest.advanceTimersByTime(10000);

    expect(errorMessage(select)).not.toBeNull();
  });

  test('the next successful search replaces the message with the results', async () => {
    const { select, instance, last, respond } = setup();
    instance.open();
    last().reject(new Error('network down'));
    await flushPromises();

    typeSearch(select, 'ok');
    jest.advanceTimersByTime(10);
    await respond(page('ok'));

    expect(errorMessage(select)).toBeNull();
    expect(resultIds(select)).toEqual(['ok1', 'ok2']);
  });

  test('an empty successful response still shows "no results", not an error', async () => {
    const { select, instance, respond } = setup();
    instance.open();

    await respond({ results: [] });

    expect(noResults(select)).not.toBeNull();
    expect(errorMessage(select)).toBeNull();
  });
});

describe('item 26 (AJAX) — Enter while a search is in flight', () => {
  test('does not select an item of the previous search', async () => {
    const { select, instance, last, respond } = setup();
    instance.open();
    await respond(page('old'));
    typeSearch(select, 'new');
    jest.advanceTimersByTime(10);
    expect(last().params.term).toBe('new');

    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toBeNull();
    expect(isOpen(select)).toBe(true);

    await respond(page('new'));
    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toBe('new1');
  });
});
