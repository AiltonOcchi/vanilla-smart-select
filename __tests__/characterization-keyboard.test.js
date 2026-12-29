/**
 * Characterization: keyboard navigation with the search box (searchable:
 * true, the default). The searchable: false paths are covered by
 * keyboard-non-searchable.test.js.
 */

import {
  KEY,
  mountSelect,
  createInstance,
  cleanup,
  pressKey,
  selectionOf,
  isOpen,
  searchInputOf,
  resultById,
  highlightedId
} from './helpers.js';

const OPTIONS =
  '<option value="a">Alpha</option>' +
  '<option value="b" disabled>Beta</option>' +
  '<option value="c">Gamma</option>' +
  '<option value="d">Delta</option>';

function openWithKeyboard(select) {
  const selection = selectionOf(select);
  selection.focus();
  pressKey(selection, KEY.ENTER);
  jest.advanceTimersByTime(100);
  return searchInputOf(select);
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('on the closed selection', () => {
  test.each([
    ['Enter', KEY.ENTER],
    ['Space', KEY.SPACE],
    ['ArrowDown', KEY.DOWN],
    ['ArrowUp', KEY.UP]
  ])('%s opens the dropdown and is consumed', (_name, keyCode) => {
    const select = mountSelect(OPTIONS);
    createInstance(select);
    const selection = selectionOf(select);

    const event = pressKey(selection, keyCode);

    expect(isOpen(select)).toBe(true);
    expect(event.defaultPrevented).toBe(true);
  });

  test('the selection is focusable and exposes combobox semantics', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);
    const selection = selectionOf(select);

    expect(selection.getAttribute('tabindex')).toBe('0');
    expect(selection.getAttribute('role')).toBe('combobox');
    expect(selection.getAttribute('aria-haspopup')).toBe('listbox');
    expect(
      document.getElementById(selection.getAttribute('aria-controls'))
        .getAttribute('role')
    ).toBe('listbox');
  });

  test('opening moves focus to the search box', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);

    const input = openWithKeyboard(select);

    expect(document.activeElement).toBe(input);
  });
});

describe('in the search box', () => {
  test('opening highlights the selected item', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.select('c');

    openWithKeyboard(select);
    instance.close();
    instance.open();

    expect(highlightedId(select)).toBe('c');
  });

  test('ArrowDown moves down, skipping disabled items', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);
    const input = openWithKeyboard(select);
    expect(highlightedId(select)).toBe('a');

    pressKey(input, KEY.DOWN);
    expect(highlightedId(select)).toBe('c');

    pressKey(input, KEY.DOWN);
    expect(highlightedId(select)).toBe('d');
  });

  test('ArrowDown on the last item wraps to the first', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);
    const input = openWithKeyboard(select);

    pressKey(input, KEY.END);
    pressKey(input, KEY.DOWN);

    expect(highlightedId(select)).toBe('a');
  });

  test('ArrowUp on the first item wraps to the last, and skips disabled items', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);
    const input = openWithKeyboard(select);

    pressKey(input, KEY.UP);
    expect(highlightedId(select)).toBe('d');

    pressKey(input, KEY.UP);
    expect(highlightedId(select)).toBe('c');

    pressKey(input, KEY.UP);
    expect(highlightedId(select)).toBe('a');
  });

  test('Home and End jump to the first and last enabled items', () => {
    const select = mountSelect(
      '<option value="a" disabled>Alpha</option>' +
        '<option value="b">Beta</option>' +
        '<option value="c">Gamma</option>' +
        '<option value="d" disabled>Delta</option>'
    );
    createInstance(select);
    const input = openWithKeyboard(select);

    pressKey(input, KEY.END);
    expect(highlightedId(select)).toBe('c');

    pressKey(input, KEY.HOME);
    expect(highlightedId(select)).toBe('b');
  });

  test('navigation points aria-activedescendant at the highlighted result', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);
    const input = openWithKeyboard(select);

    pressKey(input, KEY.DOWN);

    const activeId = selectionOf(select).getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    expect(resultById(select, 'c').id).toBe(activeId);
  });

  test('Enter selects the highlighted item and closes', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const input = openWithKeyboard(select);

    pressKey(input, KEY.DOWN);
    const event = pressKey(input, KEY.ENTER);

    expect(instance.val()).toBe('c');
    expect(select.value).toBe('c');
    expect(isOpen(select)).toBe(false);
    expect(event.defaultPrevented).toBe(true);
  });

  test('Escape closes without changing the selection and returns focus', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const input = openWithKeyboard(select);

    pressKey(input, KEY.DOWN);
    pressKey(input, KEY.ESC);

    expect(instance.val()).toBe('a');
    expect(isOpen(select)).toBe(false);
    expect(document.activeElement).toBe(selectionOf(select));
    expect(
      selectionOf(select).hasAttribute('aria-activedescendant')
    ).toBe(false);
  });

  test('multiple: Enter selects, keeps the dropdown open and refocuses the search box', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    const input = openWithKeyboard(select);

    pressKey(input, KEY.ENTER);
    jest.advanceTimersByTime(100);

    expect(instance.val()).toEqual(['a']);
    expect(isOpen(select)).toBe(true);
    expect(document.activeElement).toBe(input);
  });
});
