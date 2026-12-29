/**
 * Characterization: the public event contract — DOM events on the original
 * <select>, the internal emitter (instance.on) and the option callbacks.
 */

import { EVENTS } from '../src/index.js';
import {
  mountSelect,
  createInstance,
  cleanup,
  isOpen,
  typeSearch,
  recordEvents
} from './helpers.js';

const OPTIONS =
  '<option value=""></option>' +
  '<option value="a">Alpha</option>' +
  '<option value="b">Beta</option>';

const names = (seen) => seen.map((event) => event.name);

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

test('event names are the documented vs: strings', () => {
  expect(EVENTS).toMatchObject({
    INIT: 'vs:init',
    DESTROY: 'vs:destroy',
    SELECT: 'vs:select',
    UNSELECT: 'vs:unselect',
    CHANGE: 'vs:change',
    CLEAR: 'vs:clear',
    CLEARING: 'vs:clearing',
    SELECTION_LIMIT_REACHED: 'vs:selectionLimitReached',
    OPEN: 'vs:open',
    OPENING: 'vs:opening',
    CLOSE: 'vs:close',
    CLOSING: 'vs:closing',
    QUERY: 'vs:query',
    RESULTS: 'vs:results',
    DATA_LOADED: 'vs:dataLoaded',
    AJAX_LOADING: 'vs:ajaxLoading',
    AJAX_SUCCESS: 'vs:ajaxSuccess',
    AJAX_ERROR: 'vs:ajaxError'
  });
});

describe('lifecycle', () => {
  test('init fires vs:init on the select and calls onInit with the instance as this', () => {
    const select = mountSelect(OPTIONS);
    const seen = recordEvents(select, ['vs:init']);
    let receivedThis = null;

    const instance = createInstance(select, {
      onInit() {
        receivedThis = this;
      }
    });

    expect(names(seen)).toEqual(['vs:init']);
    expect(seen[0].detail.instance).toBe(instance);
    expect(receivedThis).toBe(instance);
  });

  test('destroy fires vs:destroy on the select', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = recordEvents(select, ['vs:destroy']);

    instance.destroy();

    expect(names(seen)).toEqual(['vs:destroy']);
  });
});

describe('open and close', () => {
  test('open fires vs:opening then vs:open and calls onOpen', () => {
    const select = mountSelect(OPTIONS);
    const onOpen = jest.fn();
    const instance = createInstance(select, { onOpen });
    const seen = recordEvents(select, ['vs:opening', 'vs:open']);

    instance.open();

    expect(names(seen)).toEqual(['vs:opening', 'vs:open']);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  test('close fires vs:closing then vs:close and calls onClose', () => {
    const select = mountSelect(OPTIONS);
    const onClose = jest.fn();
    const instance = createInstance(select, { onClose });
    instance.open();
    const seen = recordEvents(select, ['vs:closing', 'vs:close']);

    instance.close();

    expect(names(seen)).toEqual(['vs:closing', 'vs:close']);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('preventDefault on vs:opening keeps the dropdown closed', () => {
    const select = mountSelect(OPTIONS);
    const onOpen = jest.fn();
    const instance = createInstance(select, { onOpen });
    select.addEventListener('vs:opening', (event) => event.preventDefault());
    const seen = recordEvents(select, ['vs:open']);

    instance.open();

    expect(isOpen(select)).toBe(false);
    expect(seen).toEqual([]);
    expect(onOpen).not.toHaveBeenCalled();
  });

  test('preventDefault on vs:closing keeps the dropdown open', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();
    const block = (event) => event.preventDefault();
    select.addEventListener('vs:closing', block);

    instance.close();
    expect(isOpen(select)).toBe(true);

    select.removeEventListener('vs:closing', block);
  });

  test('opening an already open dropdown, or closing a closed one, fires nothing', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = recordEvents(select, [
      'vs:opening',
      'vs:open',
      'vs:closing',
      'vs:close'
    ]);

    instance.close();
    expect(seen).toEqual([]);

    instance.open();
    instance.open();
    expect(names(seen)).toEqual(['vs:opening', 'vs:open']);
  });
});

describe('selection', () => {
  test('select fires native change, then vs:select, then vs:change', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = recordEvents(select, ['change', 'vs:select', 'vs:change']);

    instance.select('b');

    expect(names(seen)).toEqual(['change', 'vs:select', 'vs:change']);
    expect(seen[1].detail.data).toMatchObject({ id: 'b', text: 'Beta' });
    expect(seen[2].detail.value).toBe('b');
  });

  test('vs: events bubble to ancestors', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = recordEvents(select.form, ['vs:select', 'vs:change']);

    instance.select('a');

    expect(names(seen)).toEqual(['vs:select', 'vs:change']);
  });

  test('instance.on receives the same payloads as the DOM events', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const onSelect = jest.fn();
    const onChange = jest.fn();
    instance.on(EVENTS.SELECT, onSelect);
    instance.on(EVENTS.CHANGE, onChange);

    instance.select('a');

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].data).toMatchObject({ id: 'a' });
    expect(onChange).toHaveBeenCalledWith({ value: 'a' });
  });

  test('instance.off stops delivery and instance.once delivers a single time', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const always = jest.fn();
    const once = jest.fn();
    instance.on(EVENTS.SELECT, always);
    instance.once(EVENTS.SELECT, once);

    instance.select('a');
    instance.off(EVENTS.SELECT, always);
    instance.select('b');

    expect(always).toHaveBeenCalledTimes(1);
    expect(once).toHaveBeenCalledTimes(1);
  });
});

describe('clearing', () => {
  test('clear fires vs:clearing then vs:clear and calls onClear', () => {
    const select = mountSelect(OPTIONS);
    const onClear = jest.fn();
    const instance = createInstance(select, { onClear });
    instance.select('a');
    const seen = recordEvents(select, ['vs:clearing', 'vs:clear']);

    instance.clear();

    expect(names(seen)).toEqual(['vs:clearing', 'vs:clear']);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  test('preventDefault on vs:clearing keeps the selection', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.select('a');
    select.addEventListener('vs:clearing', (event) => event.preventDefault());

    instance.clear();

    expect(instance.val()).toBe('a');
  });
});

describe('search', () => {
  test('typing emits vs:query with the term and vs:results with the matches', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { searchDelay: 0 });
    const onQuery = jest.fn();
    const onResults = jest.fn();
    instance.open();
    instance.on(EVENTS.QUERY, onQuery);
    instance.on(EVENTS.RESULTS, onResults);

    typeSearch(select, 'alp');

    expect(onQuery).toHaveBeenCalledWith({ term: 'alp' });
    const lastResults = onResults.mock.calls[onResults.mock.calls.length - 1][0];
    expect(lastResults.results.map((item) => item.id)).toEqual(['a']);
  });
});
