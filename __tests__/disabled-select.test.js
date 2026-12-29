/**
 * A disabled select must look, announce and behave as disabled from the
 * first render, not only after disable() is called (REVIEW.md item 29).
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  click,
  containerOf,
  selectionOf,
  isOpen
} from './helpers.js';

const MULTI =
  '<option value="a" selected>Alpha</option>' +
  '<option value="b" selected>Beta</option>' +
  '<option value="c">Gamma</option>';

const SINGLE =
  '<option value=""></option>' +
  '<option value="a" selected>Alpha</option>' +
  '<option value="b">Beta</option>';

const removeButtons = (select) =>
  selectionOf(select).querySelectorAll('.vs-selection__choice__remove');

const clearButton = (select) =>
  selectionOf(select).querySelector('.vs-selection__clear');

function expectDisabledState(select, disabled) {
  const selection = selectionOf(select);
  expect(
    containerOf(select).classList.contains('vs-container--disabled')
  ).toBe(disabled);
  expect(selection.getAttribute('aria-disabled')).toBe(
    disabled ? 'true' : null
  );
  expect(selection.getAttribute('tabindex')).toBe(disabled ? '-1' : '0');
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('disabled state on the rendered component', () => {
  test('<select disabled> is rendered as disabled', () => {
    const select = mountSelect(SINGLE, { disabled: '' });
    createInstance(select);

    expectDisabledState(select, true);
  });

  test('the disabled option is rendered as disabled and disables the select', () => {
    const select = mountSelect(SINGLE);
    const instance = createInstance(select, { disabled: true });

    expectDisabledState(select, true);
    expect(select.disabled).toBe(true);

    instance.open();
    expect(isOpen(select)).toBe(false);
  });

  test('an enabled select is not marked as disabled', () => {
    const select = mountSelect(SINGLE);
    createInstance(select);

    expectDisabledState(select, false);
  });

  test('disable() and enable() switch the whole state', () => {
    const select = mountSelect(SINGLE);
    const instance = createInstance(select);

    instance.disable();
    expectDisabledState(select, true);

    instance.enable();
    expectDisabledState(select, false);
  });

  test('enable() works on a select that started disabled', () => {
    const select = mountSelect(SINGLE, { disabled: '' });
    const instance = createInstance(select);

    instance.enable();

    expectDisabledState(select, false);
    expect(select.disabled).toBe(false);
    instance.open();
    expect(isOpen(select)).toBe(true);
  });

  test('the state survives a re-render of the selection', () => {
    const select = mountSelect(MULTI, { multiple: '', disabled: '' });
    const instance = createInstance(select);

    instance.select('c');

    expectDisabledState(select, true);
  });
});

describe('a disabled select ignores clicks on its buttons', () => {
  test('the remove button of a choice does nothing', () => {
    const select = mountSelect(MULTI, { multiple: '', disabled: '' });
    const instance = createInstance(select);

    click(removeButtons(select)[0]);

    expect(instance.val()).toEqual(['a', 'b']);
  });

  test('the clear button does nothing', () => {
    const select = mountSelect(SINGLE, { disabled: '' });
    const instance = createInstance(select, { allowClear: true });

    click(clearButton(select));

    expect(instance.val()).toBe('a');
  });

  test('the buttons do nothing after disable()', () => {
    const select = mountSelect(MULTI, { multiple: '' });
    const instance = createInstance(select);
    instance.disable();

    click(removeButtons(select)[0]);

    expect(instance.val()).toEqual(['a', 'b']);
  });

  test('the buttons work again after enable()', () => {
    const select = mountSelect(MULTI, { multiple: '', disabled: '' });
    const instance = createInstance(select);
    instance.enable();

    click(removeButtons(select)[0]);

    expect(instance.val()).toEqual(['b']);
  });

  test('clicking the selection does not open the dropdown', () => {
    const select = mountSelect(SINGLE, { disabled: '' });
    createInstance(select);

    click(selectionOf(select));

    expect(isOpen(select)).toBe(false);
  });
});

describe('the API keeps working on a disabled select', () => {
  test('select(), unselect() and clear() still change the value', () => {
    const select = mountSelect(MULTI, { multiple: '', disabled: '' });
    const instance = createInstance(select);

    instance.select('c');
    expect(instance.val()).toEqual(['a', 'b', 'c']);

    instance.unselect('a');
    expect(instance.val()).toEqual(['b', 'c']);

    instance.clear();
    expect(instance.val()).toEqual([]);
  });
});
