/**
 * Characterization: multiple select built from static <option> elements.
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  click,
  selectionOf,
  dropdownOf,
  isOpen,
  resultById,
  recordEvents
} from './helpers.js';

const OPTIONS =
  '<option value="a">Alpha</option>' +
  '<option value="b">Beta</option>' +
  '<option value="c">Gamma</option>';

const choiceTexts = (select) =>
  Array.from(
    selectionOf(select).querySelectorAll('.vs-selection__choice__text')
  ).map((el) => el.textContent);

const nativeSelected = (select) =>
  Array.from(select.selectedOptions).map((option) => option.value);

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

test('starts empty when no option is marked as selected', () => {
  const select = mountSelect(OPTIONS, { multiple: '' });
  const instance = createInstance(select, { placeholder: 'Pick some' });

  expect(instance.val()).toEqual([]);
  expect(instance.getSelected()).toEqual([]);
  expect(
    selectionOf(select).querySelector('.vs-selection__placeholder').textContent
  ).toBe('Pick some');
});

test('reflects the options marked as selected as choices', () => {
  const select = mountSelect(
    '<option value="a" selected>Alpha</option>' +
      '<option value="b">Beta</option>' +
      '<option value="c" selected>Gamma</option>',
    { multiple: '' }
  );
  const instance = createInstance(select);

  expect(instance.val()).toEqual(['a', 'c']);
  expect(choiceTexts(select)).toEqual(['Alpha', 'Gamma']);
  expect(instance.getSelected().map((item) => item.id)).toEqual(['a', 'c']);
});

test('clicking results accumulates the selection and keeps the dropdown open', () => {
  const select = mountSelect(OPTIONS, { multiple: '' });
  const instance = createInstance(select);

  instance.open();
  click(resultById(select, 'b'));
  click(resultById(select, 'c'));

  expect(instance.val()).toEqual(['b', 'c']);
  expect(nativeSelected(select)).toEqual(['b', 'c']);
  expect(choiceTexts(select)).toEqual(['Beta', 'Gamma']);
  expect(isOpen(select)).toBe(true);
});

test('selecting an item twice does not duplicate it', () => {
  const select = mountSelect(OPTIONS, { multiple: '' });
  const instance = createInstance(select);

  instance.select('a');
  instance.select('a');

  expect(instance.val()).toEqual(['a']);
});

test('the remove button on a choice unselects it and fires vs:unselect', () => {
  const select = mountSelect(OPTIONS, { multiple: '' });
  const instance = createInstance(select);
  instance.val(['a', 'b']);
  const seen = recordEvents(select, ['vs:unselect', 'vs:change']);

  const removeButtons = selectionOf(select).querySelectorAll(
    '.vs-selection__choice__remove'
  );
  click(removeButtons[0]);

  expect(instance.val()).toEqual(['b']);
  expect(nativeSelected(select)).toEqual(['b']);
  expect(choiceTexts(select)).toEqual(['Beta']);
  expect(seen.map((event) => event.name)).toEqual(['vs:unselect', 'vs:change']);
  expect(seen[0].detail.data.id).toBe('a');
  expect(seen[1].detail.value).toEqual(['b']);
  expect(isOpen(select)).toBe(false);
});

test('unselect(id) removes one item and chains', () => {
  const select = mountSelect(OPTIONS, { multiple: '' });
  const instance = createInstance(select);
  instance.val(['a', 'b', 'c']);

  expect(instance.unselect('b')).toBe(instance);

  expect(instance.val()).toEqual(['a', 'c']);
  expect(nativeSelected(select)).toEqual(['a', 'c']);
});

test('val(array) replaces the selection; val(id) adds to it', () => {
  const select = mountSelect(OPTIONS, { multiple: '' });
  const instance = createInstance(select);

  instance.val(['a', 'b']);
  expect(instance.val()).toEqual(['a', 'b']);

  instance.val(['c']);
  expect(instance.val()).toEqual(['c']);

  instance.val('a');
  expect(instance.val()).toEqual(['c', 'a']);
});

test('clear() empties the selection and the select', () => {
  const select = mountSelect(OPTIONS, { multiple: '' });
  const instance = createInstance(select);
  instance.val(['a', 'b']);

  instance.clear();

  expect(instance.val()).toEqual([]);
  expect(nativeSelected(select)).toEqual([]);
  expect(choiceTexts(select)).toEqual([]);
});

describe('maximumSelectionLength', () => {
  test('blocks the selection past the limit and reports it', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select, { maximumSelectionLength: 2 });
    const seen = recordEvents(select, ['vs:selectionLimitReached']);

    instance.open();
    click(resultById(select, 'a'));
    click(resultById(select, 'b'));
    click(resultById(select, 'c'));

    expect(instance.val()).toEqual(['a', 'b']);
    expect(seen).toHaveLength(1);
    expect(seen[0].detail.maximum).toBe(2);
    expect(typeof seen[0].detail.message).toBe('string');
  });

  test('shows a message in the results that goes away after 3 seconds', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select, { maximumSelectionLength: 1 });

    instance.open();
    click(resultById(select, 'a'));
    click(resultById(select, 'b'));

    const message = dropdownOf(select).querySelector(
      '.vs-results__limit-message'
    );
    expect(message).not.toBeNull();
    expect(message.getAttribute('role')).toBe('alert');

    jest.advanceTimersByTime(3000);
    expect(
      dropdownOf(select).querySelector('.vs-results__limit-message')
    ).toBeNull();
  });
});
