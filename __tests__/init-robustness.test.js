/**
 * Importing and initializing must fail cleanly, or not fail at all, in
 * the edge cases of REVIEW.md items 42, 46 and 48 (and item 13 of the
 * first round).
 */

import VanillaSmartSelect, {
  EventEmitter,
  detectBrowserLanguage,
  getLanguage
} from '../src/index.js';
import BaseAdapter from '../src/adapters/BaseAdapter.js';
import { mountSelect, createInstance, cleanup } from './helpers.js';

const OPTIONS = '<option value="a">Alpha</option><option value="b">Beta</option>';

afterEach(() => {
  cleanup();
});

describe('item 42 — no navigator (server-side import)', () => {
  const original = Object.getOwnPropertyDescriptor(global, 'navigator');

  afterEach(() => {
    if (original) {
      Object.defineProperty(global, 'navigator', original);
    } else {
      delete global.navigator;
    }
  });

  test('detectBrowserLanguage() falls back to English', () => {
    Object.defineProperty(global, 'navigator', {
      value: undefined,
      configurable: true,
      writable: true
    });

    expect(detectBrowserLanguage()).toBe('en');
    expect(getLanguage(detectBrowserLanguage())).toBe(getLanguage('en'));
  });

  test('detectBrowserLanguage() still reads the browser language when there is one', () => {
    Object.defineProperty(global, 'navigator', {
      value: { language: 'pt-BR', languages: ['pt-BR', 'en'] },
      configurable: true,
      writable: true
    });

    expect(detectBrowserLanguage()).toBe('pt-BR');
  });
});

describe('item 46 — a failed init leaves nothing behind', () => {
  test('a non-select element is rejected untouched', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    expect(() => new VanillaSmartSelect(div)).toThrow(
      'VanillaSmartSelect must be initialized on a <select> element'
    );
    expect(div.hasAttribute('data-vs-initializing')).toBe(false);
    expect(div._vanillaSmartSelect).toBeUndefined();
  });

  test('a select that is not in a document is rejected with a clear message', () => {
    const detached = document.createElement('select');
    detached.innerHTML = OPTIONS;

    expect(() => new VanillaSmartSelect(detached)).toThrow(
      'VanillaSmartSelect requires the <select> to have a parent element'
    );
    expect(detached.hasAttribute('data-vs-initializing')).toBe(false);
    expect(detached._vanillaSmartSelect).toBeUndefined();
    expect(detached.style.display).toBe('');
  });

  test('invalid options are rejected before the select is touched', () => {
    const select = mountSelect(OPTIONS);

    expect(() => new VanillaSmartSelect(select, { width: 300 })).toThrow(
      'width must be a string'
    );
    expect(select.hasAttribute('data-vs-initializing')).toBe(false);
    expect(select._vanillaSmartSelect).toBeUndefined();
    expect(select.style.display).toBe('');
    expect(document.querySelector('.vs-container')).toBeNull();
  });

  test('invalid options on re-init keep the working instance', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    expect(() => new VanillaSmartSelect(select, { width: 300 })).toThrow();

    expect(select._vanillaSmartSelect).toBe(instance);
    expect(document.querySelectorAll('.vs-container')).toHaveLength(1);
    instance.select('b');
    expect(select.value).toBe('b');
  });

  test('a select inside a document fragment can be enhanced', () => {
    const fragmentHost = document.createElement('div');
    const select = document.createElement('select');
    select.innerHTML = OPTIONS;
    fragmentHost.appendChild(select);

    const instance = createInstance(select);

    expect(fragmentHost.querySelector('.vs-container')).not.toBeNull();
    instance.destroy();
  });
});

describe('item 48 — once()', () => {
  test('off(event, handler) removes a handler registered with once()', () => {
    const emitter = new EventEmitter();
    const handler = jest.fn();

    emitter.once('ping', handler);
    emitter.off('ping', handler);
    emitter.emit('ping');

    expect(handler).not.toHaveBeenCalled();
    expect(emitter.listenerCount('ping')).toBe(0);
  });

  test('a once() handler that throws is still removed', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const emitter = new EventEmitter();
    const handler = jest.fn(() => {
      throw new Error('boom');
    });

    emitter.once('ping', handler);
    emitter.emit('ping');
    emitter.emit('ping');

    expect(handler).toHaveBeenCalledTimes(1);
    expect(emitter.listenerCount('ping')).toBe(0);
    errorSpy.mockRestore();
  });

  test('once() delivers the payload a single time and chains', () => {
    const emitter = new EventEmitter();
    const handler = jest.fn();

    expect(emitter.once('ping', handler)).toBe(emitter);
    emitter.emit('ping', { n: 1 });
    emitter.emit('ping', { n: 2 });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ n: 1 });
  });

  test('once() rejects a handler that is not a function', () => {
    const emitter = new EventEmitter();

    expect(() => emitter.once('ping', null)).toThrow(TypeError);
  });

  test('off() of a regular handler leaves once() handlers in place', () => {
    const emitter = new EventEmitter();
    const regular = jest.fn();
    const single = jest.fn();
    emitter.on('ping', regular);
    emitter.once('ping', single);

    emitter.off('ping', regular);
    emitter.emit('ping');

    expect(regular).not.toHaveBeenCalled();
    expect(single).toHaveBeenCalledTimes(1);
  });
});

describe('first round, item 13 — adapters can pass event options', () => {
  test('BaseAdapter.trigger forwards the options to the DOM event', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const adapter = new BaseAdapter(instance, instance.options);
    let received = null;
    select.form.addEventListener('vs:custom', (event) => {
      received = event;
    });

    adapter.trigger(select, 'vs:custom', { n: 1 }, { cancelable: false });
    expect(received.cancelable).toBe(false);
    expect(received.detail).toEqual({ n: 1 });

    received = null;
    adapter.trigger(select, 'vs:custom', null, { bubbles: false });
    expect(received).toBeNull();
  });

  test('without options the event still bubbles and is cancelable', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const adapter = new BaseAdapter(instance, instance.options);
    let received = null;
    select.form.addEventListener('vs:custom', (event) => {
      received = event;
    });

    adapter.trigger(select, 'vs:custom', { n: 2 });

    expect(received.cancelable).toBe(true);
    expect(received.detail).toEqual({ n: 2 });
  });
});
