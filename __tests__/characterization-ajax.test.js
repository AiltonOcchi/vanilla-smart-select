/**
 * Characterization: remote data through the `ajax` option.
 *
 * Covers the request lifecycle up to the first page plus one loadMore().
 * Left out on purpose, because they are open REVIEW.md items expected to
 * change: what happens to pagination after reopening or selecting (item 27),
 * transports without abort() (item 36), the visible error message (item 50)
 * and how AJAX items are mirrored into the native <select> (item 24). The loadMore gate is in loadmore-race.test.js.
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  click,
  selectionOf,
  dropdownOf,
  isOpen,
  resultIds,
  resultById,
  typeSearch,
  recordEvents,
  flushPromises
} from './helpers.js';

/**
 * A transport whose requests are resolved by the test. Each request is an
 * abortable promise, as the default fetch transport returns.
 */
function manualTransport() {
  const requests = [];
  const transport = (params) => {
    const request = { params, aborted: false };
    const promise = new Promise((resolve, reject) => {
      request.resolve = resolve;
      request.reject = reject;
    });
    promise.abort = () => {
      request.aborted = true;
      const error = new Error('aborted');
      error.name = 'AbortError';
      request.reject(error);
    };
    requests.push(request);
    return promise;
  };
  return { transport, requests };
}

const page = (prefix, more = false) => ({
  results: [
    { id: `${prefix}1`, text: `${prefix} one` },
    { id: `${prefix}2`, text: `${prefix} two` }
  ],
  pagination: { more }
});

const identity = (data) => data;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('request lifecycle', () => {
  test('nothing is requested until the dropdown opens', () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    createInstance(select, { ajax: { transport } });

    expect(requests).toHaveLength(0);
  });

  test('opening requests the first page with an empty term', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, processResults: identity }
    });

    instance.open();

    expect(requests).toHaveLength(1);
    expect(requests[0].params).toEqual({ term: '', page: 1 });

    requests[0].resolve(page('a'));
    await flushPromises();

    expect(resultIds(select)).toEqual(['a1', 'a2']);
  });

  test('the transport receives the ajax config as second argument', () => {
    const { transport } = manualTransport();
    const spy = jest.fn(transport);
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { url: '/api/items', transport: spy }
    });

    instance.open();

    expect(spy.mock.calls[0][1]).toMatchObject({
      url: '/api/items',
      method: 'GET',
      dataType: 'json'
    });
  });

  test('shows a loading indicator while the request is pending', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, processResults: identity }
    });

    instance.open();
    const loading = dropdownOf(select).querySelector('.vs-results__loading');
    expect(loading).not.toBeNull();
    expect(loading.getAttribute('role')).toBe('status');

    requests[0].resolve(page('a'));
    await flushPromises();

    expect(dropdownOf(select).querySelector('.vs-results__loading')).toBeNull();
  });

  test('fires vs:ajaxLoading and vs:ajaxSuccess on the select', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, processResults: identity }
    });
    const seen = recordEvents(select, [
      'vs:ajaxLoading',
      'vs:ajaxSuccess',
      'vs:ajaxError'
    ]);

    instance.open();
    requests[0].resolve(page('a'));
    await flushPromises();

    expect(seen.map((event) => event.name)).toEqual([
      'vs:ajaxLoading',
      'vs:ajaxSuccess'
    ]);
    expect(seen[0].detail.params).toEqual({ term: '', page: 1 });
    expect(seen[1].detail.results.results.map((item) => item.id)).toEqual([
      'a1',
      'a2'
    ]);
  });
});

describe('processing the response', () => {
  test('data() shapes the request parameters', () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: {
        transport,
        data: (params) => ({ q: params.term, p: params.page })
      }
    });

    instance.open();

    expect(requests[0].params).toEqual({ q: '', p: 1 });
  });

  test('processResults() maps the response and receives the query params', async () => {
    const { transport, requests } = manualTransport();
    const processResults = jest.fn((response) => ({
      results: response.items.map((item) => ({
        id: item.code,
        text: item.label
      }))
    }));
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, processResults }
    });

    instance.open();
    requests[0].resolve({ items: [{ code: 'x', label: 'Ex' }] });
    await flushPromises();

    expect(resultIds(select)).toEqual(['x']);
    expect(resultById(select, 'x').textContent).toBe('Ex');
    expect(processResults.mock.calls[0][1]).toEqual({ term: '', page: 1 });
  });

  test('without processResults the response itself is the results array', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { transport } });

    instance.open();
    requests[0].resolve([{ id: 'r', text: 'Raw' }]);
    await flushPromises();

    expect(resultIds(select)).toEqual(['r']);
  });

  test('an empty response shows the "no results" message', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { transport } });

    instance.open();
    requests[0].resolve([]);
    await flushPromises();

    expect(resultIds(select)).toEqual([]);
    expect(
      dropdownOf(select).querySelector('.vs-results--no-results')
    ).not.toBeNull();
  });
});

describe('searching', () => {
  test('typing requests the term after ajax.delay', () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { transport, delay: 300 } });
    instance.open();

    typeSearch(select, 'ab');
    jest.advanceTimersByTime(299);
    expect(requests).toHaveLength(1);

    jest.advanceTimersByTime(1);
    expect(requests).toHaveLength(2);
    expect(requests[1].params).toEqual({ term: 'ab', page: 1 });
  });

  test('a new search aborts the pending request and ignores its response', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, delay: 10, processResults: identity }
    });
    instance.open();

    typeSearch(select, 'new');
    jest.advanceTimersByTime(10);
    expect(requests[0].aborted).toBe(true);

    requests[1].resolve(page('new'));
    await flushPromises();

    expect(resultIds(select)).toEqual(['new1', 'new2']);
  });

  test('searchMinimumLength holds the request back until the term is long enough', () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      searchMinimumLength: 2,
      ajax: { transport, delay: 10 }
    });

    instance.open();
    expect(requests).toHaveLength(0);
    expect(
      dropdownOf(select).querySelector('[data-vs-too-short]')
    ).not.toBeNull();

    typeSearch(select, 'ab');
    jest.advanceTimersByTime(10);

    expect(requests).toHaveLength(1);
    expect(requests[0].params).toEqual({ term: 'ab', page: 1 });
  });
});

describe('errors', () => {
  test('a failed request fires vs:ajaxError with the error and ends with an empty list', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { transport } });
    const seen = recordEvents(select, ['vs:ajaxError', 'vs:ajaxSuccess']);

    instance.open();
    const failure = new Error('network down');
    requests[0].reject(failure);
    await flushPromises();

    expect(seen.map((event) => event.name)).toEqual(['vs:ajaxError']);
    expect(seen[0].detail.error).toBe(failure);
    expect(seen[0].detail.params).toEqual({ term: '', page: 1 });
    expect(resultIds(select)).toEqual([]);
    expect(dropdownOf(select).querySelector('.vs-results__loading')).toBeNull();
  });
});

describe('selecting a remote item', () => {
  test('single: updates the value and the rendered selection, then closes', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, processResults: identity }
    });
    instance.open();
    requests[0].resolve(page('a'));
    await flushPromises();

    click(resultById(select, 'a2'));

    expect(instance.val()).toBe('a2');
    expect(instance.getSelected()).toMatchObject({ id: 'a2', text: 'a two' });
    expect(
      selectionOf(select).querySelector('.vs-selection__rendered').textContent
    ).toBe('a two');
    expect(isOpen(select)).toBe(false);
  });

  test('the selection survives a later search that does not return the item', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, delay: 10, processResults: identity }
    });
    instance.open();
    requests[0].resolve(page('a'));
    await flushPromises();
    click(resultById(select, 'a1'));

    instance.open();
    typeSearch(select, 'other');
    jest.advanceTimersByTime(10);
    requests[requests.length - 1].resolve(page('b'));
    await flushPromises();

    expect(resultIds(select)).toEqual(['b1', 'b2']);
    expect(instance.val()).toBe('a1');
  });
});

describe('pagination', () => {
  test('loadMore() requests the next page and appends it', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, processResults: identity }
    });
    instance.open();
    requests[0].resolve(page('a', true));
    await flushPromises();

    instance.resultsAdapter.loadMore();
    expect(requests[1].params).toEqual({ term: '', page: 2 });
    expect(
      dropdownOf(select).querySelector('.vs-results__loading-more')
    ).not.toBeNull();

    requests[1].resolve(page('b'));
    await flushPromises();

    expect(resultIds(select)).toEqual(['a1', 'a2', 'b1', 'b2']);
    expect(
      dropdownOf(select).querySelector('.vs-results__loading-more')
    ).toBeNull();
  });

  test('loadMore() does nothing when the response reported no more pages', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, processResults: identity }
    });
    instance.open();
    requests[0].resolve(page('a', false));
    await flushPromises();

    instance.resultsAdapter.loadMore();

    expect(requests).toHaveLength(1);
  });
});

describe('cache', () => {
  test('cache: true reuses the response for a repeated term', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { transport, delay: 10, cache: true, processResults: identity }
    });
    instance.open();
    requests[0].resolve(page('a'));
    await flushPromises();

    typeSearch(select, 'x');
    jest.advanceTimersByTime(10);
    requests[1].resolve(page('x'));
    await flushPromises();

    typeSearch(select, '');
    jest.advanceTimersByTime(10);
    await flushPromises();

    expect(requests).toHaveLength(2);
    expect(resultIds(select)).toEqual(['a1', 'a2']);
  });
});

describe('default transport', () => {
  test('GET sends the params in the query string and parses JSON', async () => {
    const fetchMock = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve([{ id: 'f', text: 'Fetched' }])
      })
    );
    global.fetch = fetchMock;
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { url: '/api/items', headers: { 'X-Token': 't' } }
    });

    instance.open();
    await flushPromises();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/items?term=&page=1');
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({ 'X-Token': 't' });
    expect(init.signal).toBeDefined();
    expect(resultIds(select)).toEqual(['f']);

    delete global.fetch;
  });

  test('POST sends the params as a JSON body', async () => {
    const fetchMock = jest.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) })
    );
    global.fetch = fetchMock;
    const select = mountSelect('');
    const instance = createInstance(select, {
      ajax: { url: '/api/items?x=1', method: 'post' }
    });

    instance.open();
    await flushPromises();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/items?x=1');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ term: '', page: 1 });

    delete global.fetch;
  });

  test('a non-2xx response is reported as an error', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500 }));
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { url: '/api/items' } });
    const seen = recordEvents(select, ['vs:ajaxError']);

    instance.open();
    await flushPromises();

    expect(seen).toHaveLength(1);
    expect(seen[0].detail.error.message).toContain('500');

    delete global.fetch;
  });
});
