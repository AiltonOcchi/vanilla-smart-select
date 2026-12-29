/**
 * Shared helpers for the characterization suite (characterization-*.test.js).
 *
 * These tests pin down behavior that works today, so later fixes can be
 * checked against it. They go through the public API and the rendered DOM
 * only — no private properties — so internal refactors don't break them.
 */

import VanillaSmartSelect from '../src/index.js';

export const KEY = {
  TAB: 9,
  ENTER: 13,
  ESC: 27,
  SPACE: 32,
  END: 35,
  HOME: 36,
  UP: 38,
  DOWN: 40
};

const instances = [];

/**
 * Build a <select> inside a <form> and attach it to the document.
 * @param {string} html - Inner HTML (options / optgroups)
 * @param {Object} attrs - Attributes for the <select>
 * @returns {HTMLSelectElement} The select element
 */
export function mountSelect(html, attrs = {}) {
  const form = document.createElement('form');
  const select = document.createElement('select');
  Object.entries(attrs).forEach(([name, value]) => {
    select.setAttribute(name, value);
  });
  form.appendChild(select);
  document.body.appendChild(form);
  select.innerHTML = html;
  return select;
}

/**
 * Create an instance that cleanup() will destroy.
 * @param {HTMLSelectElement|string} target - Element or selector
 * @param {Object} config - Library options
 * @returns {VanillaSmartSelect} The instance
 */
export function createInstance(target, config = {}) {
  const instance = new VanillaSmartSelect(target, config);
  instances.push(instance);
  return instance;
}

/** Destroy every instance created through createInstance and empty the body. */
export function cleanup() {
  while (instances.length) {
    instances.pop().destroy();
  }
  document.body.innerHTML = '';
}

export function pressKey(element, keyCode) {
  const event = new KeyboardEvent('keydown', {
    keyCode,
    which: keyCode,
    bubbles: true,
    cancelable: true
  });
  element.dispatchEvent(event);
  return event;
}

export function click(element) {
  element.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true })
  );
}

/** The rendered container that sits right after the original select. */
export function containerOf(select) {
  return select.nextElementSibling;
}

export function selectionOf(select) {
  return containerOf(select).querySelector('.vs-selection');
}

/**
 * The dropdown of an instance. It is appended to <body> (or to the modal),
 * not to the container, so it is located through the listbox the combobox
 * controls.
 */
export function dropdownOf(select) {
  const listboxId = selectionOf(select).getAttribute('aria-controls');
  return document.getElementById(listboxId).closest('.vs-dropdown');
}

export function isOpen(select) {
  return dropdownOf(select).classList.contains('vs-dropdown--open');
}

export function searchInputOf(select) {
  return dropdownOf(select).querySelector('.vs-search');
}

export function resultElements(select) {
  return Array.from(dropdownOf(select).querySelectorAll('.vs-result'));
}

export function resultIds(select) {
  return resultElements(select).map((element) => element.dataset.id);
}

export function resultById(select, id) {
  return resultElements(select).find(
    (element) => element.dataset.id === String(id)
  );
}

export function highlightedId(select) {
  const highlighted = dropdownOf(select).querySelector(
    '.vs-result--highlighted'
  );
  return highlighted ? highlighted.dataset.id : null;
}

/** Type into the search box the way a user would (fires `input`). */
export function typeSearch(select, term) {
  const input = searchInputOf(select);
  input.value = term;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Record the names of DOM events fired on an element, in order. */
export function recordEvents(element, names) {
  const seen = [];
  names.forEach((name) => {
    element.addEventListener(name, (event) => {
      seen.push({ name, detail: event.detail });
    });
  });
  return seen;
}

/** Let pending promise callbacks run (works under fake timers too). */
export async function flushPromises() {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

/**
 * An AJAX transport whose requests are settled by the test. Each request is
 * an abortable promise, like the one the default fetch transport returns.
 * Pass { abortable: false } for a transport that returns a plain promise.
 * @returns {{transport: Function, requests: Array}} Transport and its requests
 */
export function manualTransport({ abortable = true } = {}) {
  const requests = [];
  const transport = (params) => {
    const request = { params, aborted: false };
    const promise = new Promise((resolve, reject) => {
      request.resolve = resolve;
      request.reject = reject;
    });
    if (abortable) {
      promise.abort = () => {
        request.aborted = true;
        const error = new Error('aborted');
        error.name = 'AbortError';
        request.reject(error);
      };
    }
    requests.push(request);
    return promise;
  };
  return { transport, requests };
}
