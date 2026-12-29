/**
 * Disabled items must never be selectable or trap keyboard navigation
 * (REVIEW.md items 25, 28 and 39).
 */

import {
  KEY,
  mountSelect,
  createInstance,
  cleanup,
  pressKey,
  click,
  selectionOf,
  isOpen,
  searchInputOf,
  resultById,
  highlightedId
} from './helpers.js';

const hover = (element) =>
  element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('item 25 — navigating a list where every item is disabled', () => {
  const ALL_DISABLED =
    '<option value="a" disabled>Alpha</option>' +
    '<option value="b" disabled>Beta</option>';

  // Before the fix these keys never returned: the loop guard compared the
  // candidate index against the starting index, which is -1 when nothing
  // is highlighted.
  test.each([
    ['ArrowDown', KEY.DOWN],
    ['ArrowUp', KEY.UP]
  ])('%s returns and highlights nothing', (_name, keyCode) => {
    const select = mountSelect(ALL_DISABLED, { multiple: '' });
    const instance = createInstance(select);
    instance.open();

    pressKey(searchInputOf(select), keyCode);

    expect(highlightedId(select)).toBeNull();
    expect(isOpen(select)).toBe(true);
  });

  test('ArrowDown returns with searchable: false as well', () => {
    const select = mountSelect(ALL_DISABLED, { multiple: '' });
    const instance = createInstance(select, { searchable: false });
    instance.open();

    pressKey(selectionOf(select), KEY.DOWN);

    expect(highlightedId(select)).toBeNull();
  });

  test('a single enabled item is reached from any direction', () => {
    const select = mountSelect(
      '<option value="a" disabled>Alpha</option>' +
        '<option value="b">Beta</option>' +
        '<option value="c" disabled>Gamma</option>',
      { multiple: '' }
    );
    const instance = createInstance(select);
    instance.open();
    const input = searchInputOf(select);

    pressKey(input, KEY.DOWN);
    expect(highlightedId(select)).toBe('b');

    pressKey(input, KEY.DOWN);
    expect(highlightedId(select)).toBe('b');

    pressKey(input, KEY.UP);
    expect(highlightedId(select)).toBe('b');
  });
});

describe('item 28 — disabled items cannot be selected', () => {
  const OPTIONS =
    '<option value="a">Alpha</option>' +
    '<option value="b" disabled>Beta</option>' +
    '<option value="c">Gamma</option>';

  test('hovering a disabled item does not highlight it', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();

    hover(resultById(select, 'b'));

    expect(highlightedId(select)).toBe('a');
  });

  test('hovering an enabled item still highlights it', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();

    hover(resultById(select, 'c'));

    expect(highlightedId(select)).toBe('c');
  });

  test('hover on a disabled item followed by Enter keeps the selection', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    instance.open();
    hover(resultById(select, 'c'));

    hover(resultById(select, 'b'));
    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toEqual(['c']);
  });

  test('Enter on a highlighted item that is disabled selects nothing', () => {
    // A selected item that is disabled is highlighted when the list opens.
    const select = mountSelect(
      '<option value="a">Alpha</option>' +
        '<option value="b" disabled selected>Beta</option>' +
        '<option value="c">Gamma</option>',
      { multiple: '' }
    );
    const instance = createInstance(select);
    let changes = 0;
    select.addEventListener('vs:change', () => changes++);
    instance.open();
    typeAndFlush(select);
    expect(highlightedId(select)).toBe('b');

    pressKey(searchInputOf(select), KEY.ENTER);

    expect(instance.val()).toEqual(['b']);
    expect(changes).toBe(0);
  });

  test('options inside <optgroup disabled> are rendered as disabled', () => {
    const select = mountSelect(
      '<optgroup label="Off" disabled>' +
        '<option value="g1">G one</option>' +
        '</optgroup>' +
        '<optgroup label="On"><option value="g2">G two</option></optgroup>'
    );
    createInstance(select);

    const disabled = resultById(select, 'g1');
    expect(disabled.classList.contains('vs-result--disabled')).toBe(true);
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
    expect(
      resultById(select, 'g2').classList.contains('vs-result--disabled')
    ).toBe(false);
  });

  test('options inside <optgroup disabled> cannot be selected', () => {
    const select = mountSelect(
      '<option value="x">X</option>' +
        '<optgroup label="Off" disabled>' +
        '<option value="g1">G one</option>' +
        '</optgroup>'
    );
    const instance = createInstance(select);
    instance.open();

    click(resultById(select, 'g1'));
    instance.select('g1');

    expect(instance.val()).toBe('x');
    expect(select.value).toBe('x');
  });
});

describe('item 39 — auto-highlight uses the position in the rendered list', () => {
  test('skips a group of disabled items and highlights the first enabled item after it', () => {
    const select = mountSelect(
      '<optgroup label="Off">' +
        '<option value="g1" disabled>G one</option>' +
        '<option value="g2" disabled>G two</option>' +
        '</optgroup>' +
        '<optgroup label="On">' +
        '<option value="h1">H one</option>' +
        '<option value="h2">H two</option>' +
        '</optgroup>',
      { multiple: '' }
    );
    const instance = createInstance(select);
    instance.open();
    typeAndFlush(select);

    expect(highlightedId(select)).toBe('h1');
  });

  test('highlights the first enabled standalone item listed after a group', () => {
    // Groups are listed before standalone options, so "x" comes third.
    const select = mountSelect(
      '<option value="x">X</option>' +
        '<option value="y">Y</option>' +
        '<optgroup label="Off">' +
        '<option value="g1" disabled>G one</option>' +
        '<option value="g2" disabled>G two</option>' +
        '</optgroup>',
      { multiple: '' }
    );
    const instance = createInstance(select);
    instance.open();
    typeAndFlush(select);

    expect(highlightedId(select)).toBe('x');
  });
});

/**
 * Re-run the local query with an empty term, which re-renders the list and
 * applies the auto-highlight (what happens whenever the user edits the
 * search box back to empty).
 */
function typeAndFlush(select) {
  const input = searchInputOf(select);
  input.value = '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  jest.advanceTimersByTime(300);
}
