/**
 * Changes made to the original <select> from outside the component
 * (REVIEW.md item 33, decision D11): refresh(), form.reset() and a native
 * change event.
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  selectionOf,
  resultIds,
  recordEvents
} from './helpers.js';

const OPTIONS =
  '<option value="a">Alpha</option>' +
  '<option value="b">Beta</option>' +
  '<option value="c">Gamma</option>';

const renderedText = (select) => {
  const element = selectionOf(select).querySelector('.vs-selection__rendered');
  return element ? element.textContent : null;
};

const choiceCount = (select) =>
  selectionOf(select).querySelectorAll('.vs-selection__choice').length;

const optionValues = (select) =>
  Array.from(select.options).map((option) => option.value);

const ALL_EVENTS = [
  'change',
  'vs:change',
  'vs:select',
  'vs:unselect',
  'vs:clear'
];

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('refresh()', () => {
  test('picks up a value set directly on the select', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    select.value = 'c';
    instance.refresh();

    expect(instance.val()).toBe('c');
    expect(renderedText(select)).toBe('Gamma');
  });

  test('picks up options added to and removed from the select', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    select.add(new Option('Delta', 'd'));
    select.options[1].remove();
    instance.refresh();
    instance.open();

    expect(resultIds(select)).toEqual(['a', 'c', 'd']);
    instance.select('d');
    expect(select.value).toBe('d');
  });

  test('picks up a changed option text', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    select.options[0].textContent = 'Alpha 2';
    instance.refresh();

    expect(renderedText(select)).toBe('Alpha 2');
  });

  test('multiple: follows the selected options', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    instance.val(['a']);

    select.options[0].selected = false;
    select.options[1].selected = true;
    select.options[2].selected = true;
    instance.refresh();

    expect(instance.val()).toEqual(['b', 'c']);
    expect(choiceCount(select)).toBe(2);
  });

  test('fires no event and returns the instance', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = recordEvents(select, ALL_EVENTS);
    const onChange = jest.fn();
    instance.on('vs:change', onChange);

    select.value = 'b';
    const returned = instance.refresh();

    expect(returned).toBe(instance);
    expect(seen).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  test('without outside changes it changes nothing', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    instance.val(['a', 'c']);
    const before = select.innerHTML;

    instance.refresh();

    expect(instance.val()).toEqual(['a', 'c']);
    expect(select.innerHTML).toBe(before);
  });

  test('keeps items added with addOption()', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.addOption({ id: 'z', text: 'Zeta', flag: 'custom' });
    instance.select('z');

    instance.refresh();
    instance.open();

    expect(resultIds(select)).toEqual(['a', 'b', 'c', 'z']);
    expect(instance.val()).toBe('z');
    expect(instance.getSelected().flag).toBe('custom');
  });

  test('data option: keeps the data and the id types', () => {
    const select = mountSelect('', { multiple: '' });
    const instance = createInstance(select, {
      data: [
        { id: 1, text: 'One' },
        { id: 2, text: 'Two' }
      ]
    });
    instance.val([1, 2]);

    select.options[0].selected = false;
    instance.refresh();
    instance.open();

    expect(instance.val()).toEqual([2]);
    expect(optionValues(select)).toEqual(['2']);
    expect(resultIds(select)).toEqual(['1', '2']);
  });

  test('updates the marked row of an open list', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();

    select.value = 'b';
    instance.refresh();

    const selectedRows = Array.from(
      document.querySelectorAll('.vs-result[aria-selected="true"]')
    ).map((row) => row.dataset.id);
    expect(selectedRows).toEqual(['b']);
  });
});

describe('form.reset()', () => {
  test('single: the component goes back to the initial option', () => {
    const select = mountSelect(
      '<option value="a">Alpha</option><option value="b" selected>Beta</option>'
    );
    const instance = createInstance(select);
    instance.select('a');

    select.form.reset();
    jest.runOnlyPendingTimers();

    expect(select.value).toBe('b');
    expect(instance.val()).toBe('b');
    expect(renderedText(select)).toBe('Beta');
  });

  test('multiple: the component goes back to the initial options', () => {
    const select = mountSelect(
      '<option value="a" selected>Alpha</option><option value="b">Beta</option>',
      { multiple: '' }
    );
    const instance = createInstance(select);
    instance.val(['b']);

    select.form.reset();
    jest.runOnlyPendingTimers();

    expect(instance.val()).toEqual(['a']);
    expect(choiceCount(select)).toBe(1);
  });

  test('after a clear, the helper empty option does not survive the reset', () => {
    const select = mountSelect(
      '<option value="a">Alpha</option><option value="b" selected>Beta</option>'
    );
    const instance = createInstance(select);
    instance.clear();

    select.form.reset();
    jest.runOnlyPendingTimers();

    expect(optionValues(select)).toEqual(['a', 'b']);
    expect(instance.val()).toBe('b');
  });

  test('data option: a selection made after init is dropped', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, {
      placeholder: 'Pick',
      data: [
        { id: 1, text: 'One' },
        { id: 2, text: 'Two' }
      ]
    });
    instance.select(2);

    select.form.reset();
    jest.runOnlyPendingTimers();

    expect(instance.val()).toBeNull();
    expect(select.options).toHaveLength(0);
    expect(new FormData(select.form).getAll('field')).toEqual([]);
  });

  test('data option: selected: true items come back', () => {
    const select = mountSelect('', { name: 'field', multiple: '' });
    const instance = createInstance(select, {
      data: [
        { id: 1, text: 'One', selected: true },
        { id: 2, text: 'Two' }
      ]
    });
    instance.val([2]);

    select.form.reset();
    jest.runOnlyPendingTimers();

    expect(instance.val()).toEqual([1]);
    expect(new FormData(select.form).getAll('field')).toEqual(['1']);
  });

  test('fires no component event', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.select('c');
    const seen = recordEvents(select, ALL_EVENTS);

    select.form.reset();
    jest.runOnlyPendingTimers();

    expect(seen).toEqual([]);
  });

  test('a cancelled reset changes nothing', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.select('c');
    select.form.addEventListener('reset', (event) => event.preventDefault());

    select.form.reset();
    jest.runOnlyPendingTimers();

    expect(instance.val()).toBe('c');
    expect(select.value).toBe('c');
  });

  test('after destroy the form is no longer observed', () => {
    const select = mountSelect(OPTIONS);
    const form = select.form;
    const added = jest.spyOn(form, 'addEventListener');
    const removed = jest.spyOn(form, 'removeEventListener');
    const instance = createInstance(select);
    const handler = added.mock.calls.find(([name]) => name === 'reset')[1];

    instance.destroy();

    expect(removed).toHaveBeenCalledWith('reset', handler);
  });
});

describe('native change event from outside', () => {
  test('the component follows a value set on the select', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    select.value = 'b';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(instance.val()).toBe('b');
    expect(renderedText(select)).toBe('Beta');
  });

  test('fires no component event and no second native change', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);
    const seen = recordEvents(select, ALL_EVENTS);

    select.value = 'b';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(seen.map((event) => event.name)).toEqual(['change']);
  });

  test('upgrade safety: a change with the same value leaves the selection objects alone', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.select('b');
    const before = instance.getSelected();

    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(instance.getSelected()).toBe(before);
  });

  test('the change the component itself fires does not loop', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = recordEvents(select, ['change', 'vs:change']);

    instance.select('c');

    expect(seen.map((event) => event.name)).toEqual(['change', 'vs:change']);
    expect(instance.val()).toBe('c');
  });

  test('a listener that reads val() inside the native change sees the new value', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const values = [];
    select.addEventListener('change', () => values.push(instance.val()));

    instance.select('b');

    expect(values).toEqual(['b']);
  });

  test('after destroy the select is no longer observed', () => {
    const select = mountSelect(OPTIONS);
    const added = jest.spyOn(select, 'addEventListener');
    const removed = jest.spyOn(select, 'removeEventListener');
    const instance = createInstance(select);
    const handler = added.mock.calls.find(([name]) => name === 'change')[1];

    instance.destroy();

    expect(removed).toHaveBeenCalledWith('change', handler);
  });
});
