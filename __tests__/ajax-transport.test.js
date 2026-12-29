/**
 * Request handling in the AJAX adapter (REVIEW.md item 36): custom
 * transports that return a plain promise, and tracking of the current
 * request when searches overlap.
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  resultIds,
  typeSearch,
  recordEvents,
  flushPromises,
  manualTransport
} from './helpers.js';

const results = (prefix) => [
  { id: `${prefix}1`, text: `${prefix} one` },
  { id: `${prefix}2`, text: `${prefix} two` }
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

describe('a transport that returns a plain promise (no abort)', () => {
  function setup() {
    const { transport, requests } = manualTransport({ abortable: false });
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { transport, delay: 10 } });
    return { select, instance, requests };
  }

  test('an overlapping search is sent and its results are shown', async () => {
    const { select, instance, requests } = setup();
    instance.open();

    typeSearch(select, 'ab');
    jest.advanceTimersByTime(10);

    expect(requests).toHaveLength(2);
    expect(requests[1].params).toEqual({ term: 'ab', page: 1 });

    requests[1].resolve(results('new'));
    await flushPromises();

    expect(resultIds(select)).toEqual(['new1', 'new2']);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  test('the response of the superseded search is ignored when it arrives late', async () => {
    const { select, instance, requests } = setup();
    instance.open();
    typeSearch(select, 'ab');
    jest.advanceTimersByTime(10);
    requests[1].resolve(results('new'));
    await flushPromises();

    requests[0].resolve(results('old'));
    await flushPromises();

    expect(resultIds(select)).toEqual(['new1', 'new2']);
  });

  test('destroy() with a pending request does not throw', () => {
    const { instance } = setup();
    instance.open();

    expect(() => instance.destroy()).not.toThrow();
  });
});

describe('tracking the current request', () => {
  test('a third search aborts the second, even after the first one settled as aborted', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { transport, delay: 10 } });
    instance.open();

    typeSearch(select, 'b');
    jest.advanceTimersByTime(10);
    expect(requests[0].aborted).toBe(true);
    await flushPromises();

    typeSearch(select, 'c');
    jest.advanceTimersByTime(10);

    expect(requests).toHaveLength(3);
    expect(requests[1].aborted).toBe(true);
  });

  test('an aborted request reports no error', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { transport, delay: 10 } });
    const seen = recordEvents(select, ['vs:ajaxError']);
    instance.open();

    typeSearch(select, 'b');
    jest.advanceTimersByTime(10);
    await flushPromises();
    requests[1].resolve(results('b'));
    await flushPromises();

    expect(seen).toEqual([]);
    expect(resultIds(select)).toEqual(['b1', 'b2']);
  });

  test('a transport that rejects without an error object still reports vs:ajaxError', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('');
    const instance = createInstance(select, { ajax: { transport } });
    const seen = recordEvents(select, ['vs:ajaxError']);
    instance.open();

    requests[0].reject();
    await flushPromises();

    expect(seen).toHaveLength(1);
  });
});
