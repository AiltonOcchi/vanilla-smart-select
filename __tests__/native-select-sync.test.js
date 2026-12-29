/**
 * The original <select> must hold the value the component shows, so forms
 * submit it and HTML5 validation sees it (REVIEW.md items 24, 31, 32, 38
 * and 47; decisions D1-D4 and D9).
 *
 * Upgrade safety is part of the contract tested here: the DOM of the
 * select is only changed when that is needed to hold a selection.
 */

import {
  KEY,
  mountSelect,
  createInstance,
  cleanup,
  pressKey,
  click,
  selectionOf,
  searchInputOf,
  resultIds,
  resultById,
  typeSearch,
  recordEvents,
  flushPromises,
  manualTransport
} from './helpers.js';

const DATA = [
  { id: 1, text: 'One' },
  { id: 2, text: 'Two' },
  { id: 3, text: 'Three' }
];

const submitted = (select) => new FormData(select.form).getAll(select.name);

const optionValues = (select) =>
  Array.from(select.options).map((option) => option.value);

const generatedOptions = (select) =>
  Array.from(select.querySelectorAll('option[data-vs-generated]'));

const placeholderText = (select) => {
  const element = selectionOf(select).querySelector(
    '.vs-selection__placeholder'
  );
  return element ? element.textContent : null;
};

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('D1 — items without an <option> (data option)', () => {
  test('single: the selected item is submitted with the form', () => {
    const select = mountSelect('', { name: 'field', required: '' });
    const instance = createInstance(select, { data: DATA });

    instance.select(2);

    expect(select.value).toBe('2');
    expect(submitted(select)).toEqual(['2']);
    expect(select.checkValidity()).toBe(true);
    expect(select.selectedOptions[0].textContent).toBe('Two');
  });

  test('single: selecting another item replaces the option', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, { data: DATA });

    instance.select(2);
    instance.select(3);

    expect(optionValues(select)).toEqual(['3']);
    expect(submitted(select)).toEqual(['3']);
  });

  test('multiple: every selected item is submitted; unselecting removes it', () => {
    const select = mountSelect('', { name: 'field', multiple: '' });
    const instance = createInstance(select, { data: DATA });

    instance.val([1, 3]);
    expect(submitted(select)).toEqual(['1', '3']);

    instance.unselect(1);
    expect(submitted(select)).toEqual(['3']);
    expect(optionValues(select)).toEqual(['3']);
  });

  test('clear() leaves the select without options and submits nothing', () => {
    const select = mountSelect('', { name: 'field', required: '' });
    const instance = createInstance(select, { data: DATA });
    instance.select(2);

    instance.clear();

    expect(select.options).toHaveLength(0);
    expect(submitted(select)).toEqual([]);
    expect(select.checkValidity()).toBe(false);
  });

  test('upgrade safety: nothing is added to the select until an item is selected', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, { data: DATA });
    instance.open();
    instance.close();

    expect(select.options).toHaveLength(0);
    expect(submitted(select)).toEqual([]);
    expect(instance.val()).toBeNull();
  });

  test('options created by the component are flagged', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, { data: DATA });

    instance.select(1);

    expect(generatedOptions(select)).toHaveLength(1);
  });

  test('existing <option> elements are reused, not duplicated', () => {
    const select = mountSelect(
      '<option value="a">Alpha</option><option value="b">Beta</option>',
      { name: 'field' }
    );
    const instance = createInstance(select);

    instance.select('b');

    expect(optionValues(select)).toEqual(['a', 'b']);
    expect(generatedOptions(select)).toHaveLength(0);
  });

  test('destroy() keeps the value in the select', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, { data: DATA });
    instance.select(2);

    instance.destroy();

    expect(select.value).toBe('2');
    expect(submitted(select)).toEqual(['2']);
  });

  test('re-initializing restores the selection from the select', () => {
    const select = mountSelect('', { name: 'field', multiple: '' });
    const first = createInstance(select, { data: DATA });
    first.val([1, 3]);

    const second = createInstance(select, { data: DATA });

    expect(second.val()).toEqual([1, 3]);
    expect(resultIds(select)).toEqual(['1', '2', '3']);
    second.unselect(1);
    expect(optionValues(select)).toEqual(['3']);
  });
});

describe('D1 — selected: true in the data option', () => {
  test('single: the item starts selected and is in the select', () => {
    const select = mountSelect('', { name: 'field' });
    const seen = recordEvents(select, ['change', 'vs:change', 'vs:select']);
    const instance = createInstance(select, {
      data: [
        { id: 1, text: 'One' },
        { id: 2, text: 'Two', selected: true }
      ]
    });

    expect(instance.val()).toBe(2);
    expect(submitted(select)).toEqual(['2']);
    expect(
      selectionOf(select).querySelector('.vs-selection__rendered').textContent
    ).toBe('Two');
    expect(seen).toEqual([]);
  });

  test('single: with several marked, the last one wins, as in HTML', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, {
      data: [
        { id: 1, text: 'One', selected: true },
        { id: 2, text: 'Two', selected: true }
      ]
    });

    expect(instance.val()).toBe(2);
  });

  test('multiple: every marked item starts selected, including inside groups', () => {
    const select = mountSelect('', { name: 'field', multiple: '' });
    const instance = createInstance(select, {
      data: [
        { id: 1, text: 'One', selected: true },
        { text: 'Group', children: [{ id: 2, text: 'Two', selected: true }] },
        { id: 3, text: 'Three' }
      ]
    });

    expect(instance.val()).toEqual([1, 2]);
    expect(submitted(select)).toEqual(['1', '2']);
  });
});

describe('D1 — AJAX and tags', () => {
  test('AJAX: the selected item is submitted and survives a later search', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('', { name: 'field', required: '' });
    const instance = createInstance(select, { ajax: { transport, delay: 10 } });
    instance.open();
    requests[0].resolve([{ id: 'r1', text: 'Remote one' }]);
    await flushPromises();

    click(resultById(select, 'r1'));
    expect(submitted(select)).toEqual(['r1']);
    expect(select.checkValidity()).toBe(true);

    instance.open();
    typeSearch(select, 'other');
    jest.advanceTimersByTime(10);
    requests[requests.length - 1].resolve([{ id: 'r9', text: 'Remote nine' }]);
    await flushPromises();

    expect(submitted(select)).toEqual(['r1']);
  });

  test('tags: a created tag is submitted, and leaves the select when removed', () => {
    const select = mountSelect('<option value="a">Alpha</option>', {
      name: 'field',
      multiple: ''
    });
    const instance = createInstance(select, { tags: true, searchDelay: 0 });
    instance.open();

    typeSearch(select, 'kiwi');
    pressKey(searchInputOf(select), KEY.ENTER);
    expect(submitted(select)).toEqual(['kiwi']);

    instance.unselect('kiwi');
    expect(optionValues(select)).toEqual(['a']);
    expect(submitted(select)).toEqual([]);
  });
});

describe('D3 — clearing a single select that has no empty option', () => {
  const OPTIONS =
    '<option value="a">Alpha</option><option value="b" selected>Beta</option>';

  test('the select becomes empty instead of falling back to the first option', () => {
    const select = mountSelect(OPTIONS, { name: 'field', required: '' });
    const instance = createInstance(select, { placeholder: 'Pick' });

    instance.clear();

    expect(instance.val()).toBeNull();
    expect(select.value).toBe('');
    expect(submitted(select)).toEqual(['']);
    expect(select.checkValidity()).toBe(false);
    expect(resultIds(select)).toEqual(['a', 'b']);
  });

  test('the helper option goes away when a value is selected again', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    const instance = createInstance(select);
    instance.clear();

    instance.select('a');

    expect(optionValues(select)).toEqual(['a', 'b']);
    expect(select.value).toBe('a');
  });

  test('the helper option is removed on destroy', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    const instance = createInstance(select);
    instance.clear();

    instance.destroy();

    expect(optionValues(select)).toEqual(['a', 'b']);
  });

  test('upgrade safety: init adds no option', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    createInstance(select, { placeholder: 'Pick', allowClear: true });

    expect(optionValues(select)).toEqual(['a', 'b']);
    expect(select.value).toBe('b');
  });

  test('an existing empty option is reused', () => {
    const select = mountSelect('<option value=""></option>' + OPTIONS, {
      name: 'field'
    });
    const instance = createInstance(select);

    instance.clear();

    expect(optionValues(select)).toEqual(['', 'a', 'b']);
    expect(select.value).toBe('');
  });
});

describe('D4 — multiple: true on a <select> without the attribute', () => {
  const OPTIONS =
    '<option value="a">Alpha</option><option value="b">Beta</option><option value="c">Gamma</option>';

  test('the select becomes multiple and holds every selected item', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    const instance = createInstance(select, { multiple: true });

    instance.val(['a', 'c']);

    expect(select.multiple).toBe(true);
    expect(submitted(select)).toEqual(['a', 'c']);
  });

  test('destroy() makes the select single again', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    const instance = createInstance(select, { multiple: true });

    instance.destroy();

    expect(select.multiple).toBe(false);
  });

  test('a select that already is multiple stays multiple after destroy', () => {
    const select = mountSelect(OPTIONS, { name: 'field', multiple: '' });
    const instance = createInstance(select);

    instance.destroy();

    expect(select.multiple).toBe(true);
  });
});

describe('D2 — clear() reports the change', () => {
  const OPTIONS =
    '<option value=""></option><option value="a" selected>Alpha</option>';

  test('fires vs:change after vs:clear, with the empty value', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = recordEvents(select, ['vs:clearing', 'vs:clear', 'vs:change']);
    const onChange = jest.fn();
    instance.on('vs:change', onChange);

    instance.clear();

    expect(seen.map((event) => event.name)).toEqual([
      'vs:clearing',
      'vs:clear',
      'vs:change'
    ]);
    expect(seen[2].detail.value).toBeNull();
    expect(onChange).toHaveBeenCalledWith({ value: null });
  });

  test('multiple: the value is an empty array', () => {
    const select = mountSelect(
      '<option value="a" selected>Alpha</option><option value="b">Beta</option>',
      { multiple: '' }
    );
    const instance = createInstance(select);
    const seen = recordEvents(select, ['vs:change']);

    instance.clear();

    expect(seen[0].detail.value).toEqual([]);
  });

  test('clearing an empty selection fires no vs:change', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.clear();
    const seen = recordEvents(select, ['vs:change']);

    instance.clear();

    expect(seen).toEqual([]);
  });

  test('a cancelled clear fires no vs:change', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    select.addEventListener('vs:clearing', (event) => event.preventDefault());
    const seen = recordEvents(select, ['vs:change']);

    instance.clear();

    expect(seen).toEqual([]);
  });
});

describe('D9 — a selected empty option is "nothing selected"', () => {
  const OPTIONS =
    '<option value="">Choose...</option>' +
    '<option value="a">Alpha</option>' +
    '<option value="b">Beta</option>';

  test('val() is null and getSelected() is null', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    const instance = createInstance(select);

    expect(instance.val()).toBeNull();
    expect(instance.getSelected()).toBeNull();
    expect(select.value).toBe('');
  });

  test('without the placeholder option, the text of the empty option is the placeholder', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select, { allowClear: true });

    expect(placeholderText(select)).toBe('Choose...');
    expect(
      selectionOf(select).querySelector('.vs-selection__rendered')
    ).toBeNull();
    expect(selectionOf(select).querySelector('.vs-selection__clear')).toBeNull();
  });

  test('the placeholder option wins over the text of the empty option', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select, { placeholder: 'Pick one' });

    expect(placeholderText(select)).toBe('Pick one');
  });

  test('the same placeholder comes back after selecting and clearing', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    instance.select('a');
    expect(placeholderText(select)).toBeNull();

    instance.clear();
    expect(placeholderText(select)).toBe('Choose...');
    expect(select.value).toBe('');
  });

  test('upgrade safety: the select itself is not modified', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    createInstance(select);

    expect(optionValues(select)).toEqual(['', 'a', 'b']);
    expect(select.options[0].textContent).toBe('Choose...');
    expect(submitted(select)).toEqual(['']);
  });

  test('a multiple select does not borrow the text of an empty option', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    createInstance(select);

    expect(placeholderText(select)).toBeNull();
  });
});

describe('item 32 — removeOption()', () => {
  const OPTIONS =
    '<option value="a">Alpha</option><option value="b">Beta</option><option value="c">Gamma</option>';

  test('multiple: removing a selected item unselects it and reports it', () => {
    const select = mountSelect(OPTIONS, { name: 'field', multiple: '' });
    const instance = createInstance(select);
    instance.val(['a', 'b']);
    const seen = recordEvents(select, ['vs:unselect', 'vs:change']);

    instance.removeOption('a');

    expect(instance.val()).toEqual(['b']);
    expect(submitted(select)).toEqual(['b']);
    expect(seen.map((event) => event.name)).toEqual(['vs:unselect', 'vs:change']);
    expect(
      selectionOf(select).querySelectorAll('.vs-selection__choice')
    ).toHaveLength(1);
  });

  test('single: removing the selected item leaves nothing selected', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    const instance = createInstance(select, { placeholder: 'Pick' });
    instance.select('b');

    instance.removeOption('b');

    expect(instance.val()).toBeNull();
    expect(placeholderText(select)).toBe('Pick');
    expect(select.value).toBe('');
    expect(resultIds(select)).toEqual(['a', 'c']);
  });

  test('the <option> is removed from the select', () => {
    const select = mountSelect(OPTIONS, { name: 'field', multiple: '' });
    const instance = createInstance(select);

    instance.removeOption('b');

    expect(optionValues(select)).toEqual(['a', 'c']);
  });

  test('removing an unselected item changes no selection and fires nothing', () => {
    const select = mountSelect(OPTIONS, { name: 'field' });
    const instance = createInstance(select);
    const seen = recordEvents(select, ['vs:unselect', 'vs:change', 'change']);

    instance.removeOption('c');

    expect(instance.val()).toBe('a');
    expect(select.value).toBe('a');
    expect(seen).toEqual([]);
  });

  test('data option: removing a selected item removes its generated option', () => {
    const select = mountSelect('', { name: 'field', multiple: '' });
    const instance = createInstance(select, { data: DATA });
    instance.val([1, 2]);

    instance.removeOption(1);

    expect(instance.val()).toEqual([2]);
    expect(optionValues(select)).toEqual(['2']);
    expect(resultIds(select)).toEqual(['2', '3']);
  });
});

describe('addOption()', () => {
  test('upgrade safety: adding an item does not touch the select', () => {
    const select = mountSelect('<option value="a">Alpha</option>', {
      name: 'field'
    });
    const instance = createInstance(select);

    instance.addOption({ id: 'z', text: 'Zeta' });

    expect(optionValues(select)).toEqual(['a']);
    expect(select.value).toBe('a');
    expect(resultIds(select)).toEqual(['a', 'z']);
  });

  test('an added item is submitted once it is selected', () => {
    const select = mountSelect('<option value="a">Alpha</option>', {
      name: 'field'
    });
    const instance = createInstance(select);
    instance.addOption({ id: 'z', text: 'Zeta' });

    instance.select('z');

    expect(select.value).toBe('z');
    expect(submitted(select)).toEqual(['z']);
  });

  test('selected: true selects the added item', () => {
    const select = mountSelect('<option value="a">Alpha</option>', {
      name: 'field'
    });
    const instance = createInstance(select);

    instance.addOption({ id: 'z', text: 'Zeta', selected: true });

    expect(instance.val()).toBe('z');
    expect(submitted(select)).toEqual(['z']);
  });

  test('does not modify an array previously returned by data()', () => {
    const select = mountSelect('<option value="a">Alpha</option>');
    const instance = createInstance(select);
    const before = instance.data();
    const lengthBefore = before.length;

    instance.addOption({ id: 'z', text: 'Zeta' });

    expect(before).toHaveLength(lengthBefore);
    expect(instance.data().map((item) => item.id)).toEqual(['a', 'z']);
  });

  test('adding to an empty single select keeps it empty', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, { placeholder: 'Pick' });

    instance.addOption({ id: 'z', text: 'Zeta' });

    expect(instance.val()).toBeNull();
    expect(placeholderText(select)).toBe('Pick');
    expect(submitted(select)).toEqual([]);
  });
});

describe('first round, item 9 — the list follows the order of the HTML', () => {
  test('standalone options and optgroups keep their document order', () => {
    const select = mountSelect(
      '<option value="first">First</option>' +
        '<optgroup label="G"><option value="g1">G one</option></optgroup>' +
        '<option value="middle">Middle</option>' +
        '<optgroup label="H"><option value="h1">H one</option></optgroup>' +
        '<option value="last">Last</option>'
    );
    createInstance(select);

    expect(resultIds(select)).toEqual(['first', 'g1', 'middle', 'h1', 'last']);
  });
});

describe('item 55 — data(array) replaces the list', () => {
  test('the results list shows the new data', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, { data: DATA });
    instance.open();

    instance.data([
      { id: 7, text: 'Seven' },
      { id: 8, text: 'Eight' }
    ]);

    expect(resultIds(select)).toEqual(['7', '8']);
    instance.select(8);
    expect(submitted(select)).toEqual(['8']);
  });

  test('upgrade safety: the current selection is kept', () => {
    const select = mountSelect('', { name: 'field' });
    const instance = createInstance(select, { data: DATA });
    instance.select(2);

    instance.data([{ id: 7, text: 'Seven' }]);

    expect(instance.val()).toBe(2);
    expect(submitted(select)).toEqual(['2']);
  });
});
