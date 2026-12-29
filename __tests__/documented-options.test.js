/**
 * Options and events that were documented but not implemented
 * (REVIEW.md items 43, 44 and 52; decision D5).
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
  typeSearch,
  recordEvents
} from './helpers.js';

const OPTIONS =
  '<option value="a">Alpha</option>' +
  '<option value="b">Beta</option>' +
  '<option value="c">Gamma</option>';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('callback options', () => {
  test('onSelect and onChange run with the instance as this', () => {
    const select = mountSelect(OPTIONS);
    const calls = [];
    const instance = createInstance(select, {
      onSelect(item) {
        calls.push(['select', this, item.id]);
      },
      onChange(value) {
        calls.push(['change', this, value]);
      }
    });

    instance.select('b');

    expect(calls).toEqual([
      ['select', instance, 'b'],
      ['change', instance, 'b']
    ]);
  });

  test('onUnselect and onChange run when an item is removed', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const onUnselect = jest.fn();
    const onChange = jest.fn();
    const instance = createInstance(select, { onUnselect, onChange });
    instance.val(['a', 'b']);
    onChange.mockClear();

    instance.unselect('a');

    expect(onUnselect).toHaveBeenCalledTimes(1);
    expect(onUnselect.mock.calls[0][0].id).toBe('a');
    expect(onChange).toHaveBeenCalledWith(['b']);
  });

  test('onChange runs when the selection is cleared', () => {
    const select = mountSelect(OPTIONS);
    const onChange = jest.fn();
    const instance = createInstance(select, { onChange });
    instance.select('b');
    onChange.mockClear();

    instance.clear();

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(null);
  });

  test('callbacks do not run during init', () => {
    const select = mountSelect(
      '<option value="a" selected>Alpha</option><option value="b">Beta</option>'
    );
    const onChange = jest.fn();
    const onSelect = jest.fn();
    createInstance(select, { onChange, onSelect });

    expect(onChange).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  test('a value that is not a function is ignored', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, {
      onChange: 'nope',
      onSelect: 42
    });

    expect(() => instance.select('b')).not.toThrow();
    expect(instance.val()).toBe('b');
  });
});

describe('vs:selecting', () => {
  test('fires before vs:select, with the item', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = recordEvents(select, ['vs:selecting', 'vs:select', 'vs:change']);

    instance.select('b');

    expect(seen.map((event) => event.name)).toEqual([
      'vs:selecting',
      'vs:select',
      'vs:change'
    ]);
    expect(seen[0].detail.data.id).toBe('b');
  });

  test('preventDefault cancels the selection', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    select.addEventListener('vs:selecting', (event) => {
      if (event.detail.data.id === 'b') {
        event.preventDefault();
      }
    });
    const seen = recordEvents(select, ['vs:select', 'vs:change', 'change']);

    instance.select('b');

    expect(instance.val()).toBe('a');
    expect(select.value).toBe('a');
    expect(seen).toEqual([]);

    instance.select('c');
    expect(instance.val()).toBe('c');
  });

  test('a cancelled click keeps the dropdown open and the selection as it was', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    select.addEventListener('vs:selecting', (event) => event.preventDefault());
    instance.open();

    click(resultById(select, 'b'));

    expect(instance.val()).toBe('a');
    expect(isOpen(select)).toBe(true);
  });

  test('is also emitted on the instance', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const handler = jest.fn();
    instance.on('vs:selecting', handler);

    instance.select('b');

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0][0].data.id).toBe('b');
  });
});

describe('vs:unselecting', () => {
  test('fires before vs:unselect, with the item', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    instance.val(['a', 'b']);
    const seen = recordEvents(select, [
      'vs:unselecting',
      'vs:unselect',
      'vs:change'
    ]);

    instance.unselect('a');

    expect(seen.map((event) => event.name)).toEqual([
      'vs:unselecting',
      'vs:unselect',
      'vs:change'
    ]);
    expect(seen[0].detail.data.id).toBe('a');
  });

  test('preventDefault keeps the item selected, also for the remove button', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    instance.val(['a', 'b']);
    select.addEventListener('vs:unselecting', (event) => event.preventDefault());
    const seen = recordEvents(select, ['vs:unselect', 'vs:change', 'change']);

    instance.unselect('a');
    click(selectionOf(select).querySelector('.vs-selection__choice__remove'));

    expect(instance.val()).toEqual(['a', 'b']);
    expect(
      selectionOf(select).querySelectorAll('.vs-selection__choice')
    ).toHaveLength(2);
    expect(seen).toEqual([]);
  });

  test('removeOption() is not blocked by it', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    instance.val(['a', 'b']);
    select.addEventListener('vs:unselecting', (event) => event.preventDefault());

    instance.removeOption('a');

    expect(instance.val()).toEqual(['b']);
  });
});

describe('vs:query and vs:results as DOM events', () => {
  test('vs:query carries the search term', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.open();
    const seen = recordEvents(select, ['vs:query']);

    typeSearch(select, 'be');
    jest.runOnlyPendingTimers();

    expect(seen.length).toBeGreaterThan(0);
    expect(seen[seen.length - 1].detail.term).toBe('be');
  });

  test('vs:results carries the filtered results', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.open();
    const seen = recordEvents(select, ['vs:results']);

    typeSearch(select, 'be');
    jest.runOnlyPendingTimers();

    const last = seen[seen.length - 1];
    expect(last.detail.results.map((item) => item.id)).toEqual(['b']);
  });
});

describe('dropdownCssClass', () => {
  test('is added to the dropdown, next to the default classes', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select, { dropdownCssClass: 'my-dropdown wide' });

    const dropdown = dropdownOf(select);
    expect(dropdown.classList.contains('vs-dropdown')).toBe(true);
    expect(dropdown.classList.contains('my-dropdown')).toBe(true);
    expect(dropdown.classList.contains('wide')).toBe(true);
  });

  test('upgrade safety: without it the class list is unchanged', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);

    expect(dropdownOf(select).className).toBe(
      'vs-dropdown vs-container--default'
    );
  });
});

describe('dropdownParent', () => {
  test('an element: the dropdown is rendered inside it', () => {
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const select = mountSelect(OPTIONS);
    createInstance(select, { dropdownParent: parent });

    expect(dropdownOf(select).parentNode).toBe(parent);
    parent.remove();
  });

  test('a selector: the dropdown is rendered inside the match', () => {
    const parent = document.createElement('div');
    parent.id = 'dropdown-host';
    document.body.appendChild(parent);
    const select = mountSelect(OPTIONS);
    createInstance(select, { dropdownParent: '#dropdown-host' });

    expect(dropdownOf(select).parentNode).toBe(parent);
    parent.remove();
  });

  test('a selector with no match warns and falls back to the body', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const select = mountSelect(OPTIONS);
    createInstance(select, { dropdownParent: '#missing' });

    expect(dropdownOf(select).parentNode).toBe(document.body);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  test('upgrade safety: without it the dropdown stays in the body', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);

    expect(dropdownOf(select).parentNode).toBe(document.body);
  });

  test('the dropdown is removed from the parent on destroy', () => {
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { dropdownParent: parent });

    instance.destroy();

    expect(parent.querySelector('.vs-dropdown')).toBeNull();
    parent.remove();
  });
});
