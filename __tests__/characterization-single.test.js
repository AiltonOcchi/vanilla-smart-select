/**
 * Characterization: single select built from static <option> elements,
 * driven by mouse and by the public API.
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  click,
  containerOf,
  selectionOf,
  dropdownOf,
  isOpen,
  resultElements,
  resultIds,
  resultById
} from './helpers.js';

const OPTIONS =
  '<option value="a">Alpha</option>' +
  '<option value="b">Beta</option>' +
  '<option value="c" disabled>Gamma</option>';

const WITH_EMPTY = '<option value=""></option>' + OPTIONS;

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('rendering', () => {
  test('inserts the container right after the select and hides the select', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);

    const container = containerOf(select);
    expect(container.classList.contains('vs-container')).toBe(true);
    expect(container.classList.contains('vs-container--default')).toBe(true);
    expect(select.style.display).toBe('none');
    expect(select.getAttribute('aria-hidden')).toBe('true');
    expect(select.hasAttribute('data-vs-initializing')).toBe(false);
  });

  test('applies theme, containerCssClass and width', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select, {
      theme: 'dark',
      containerCssClass: 'my-class',
      width: '300px'
    });

    const container = containerOf(select);
    expect(container.classList.contains('vs-container--dark')).toBe(true);
    expect(container.classList.contains('my-class')).toBe(true);
    expect(container.style.width).toBe('300px');
  });

  test('renders one result per option, flagging disabled ones', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);

    expect(resultIds(select)).toEqual(['a', 'b', 'c']);
    expect(resultElements(select).map((el) => el.textContent)).toEqual([
      'Alpha',
      'Beta',
      'Gamma'
    ]);

    const disabled = resultById(select, 'c');
    expect(disabled.classList.contains('vs-result--disabled')).toBe(true);
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
  });

  test('leaves the empty-value option out of the results', () => {
    const select = mountSelect(WITH_EMPTY);
    createInstance(select);

    expect(resultIds(select)).toEqual(['a', 'b', 'c']);
  });

  test('renders optgroups as a header followed by its children', () => {
    const select = mountSelect(
      '<optgroup label="Fruits">' +
        '<option value="apple">Apple</option>' +
        '<option value="pear">Pear</option>' +
        '</optgroup>' +
        '<optgroup label="Veg"><option value="kale">Kale</option></optgroup>'
    );
    createInstance(select);

    const headers = Array.from(
      dropdownOf(select).querySelectorAll('.vs-result--group')
    ).map((el) => el.textContent);
    expect(headers).toEqual(['Fruits', 'Veg']);
    expect(resultIds(select)).toEqual(['apple', 'pear', 'kale']);
    expect(
      resultElements(select).every((el) =>
        el.classList.contains('vs-result--group-child')
      )
    ).toBe(true);
  });
});

describe('initial selection', () => {
  test('reflects the option marked as selected', () => {
    const select = mountSelect(
      '<option value="a">Alpha</option><option value="b" selected>Beta</option>'
    );
    const instance = createInstance(select);

    expect(instance.val()).toBe('b');
    expect(
      selectionOf(select).querySelector('.vs-selection__rendered').textContent
    ).toBe('Beta');
    expect(instance.getSelected()).toMatchObject({ id: 'b', text: 'Beta' });
  });

  test('with nothing marked, follows the browser and selects the first option', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    expect(instance.val()).toBe('a');
    expect(
      selectionOf(select).querySelector('.vs-selection__rendered').textContent
    ).toBe('Alpha');
  });
});

describe('opening and closing with the mouse', () => {
  test('clicking the selection toggles the dropdown', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);
    const selection = selectionOf(select);

    expect(isOpen(select)).toBe(false);
    expect(selection.getAttribute('aria-expanded')).toBe('false');

    click(selection);
    expect(isOpen(select)).toBe(true);
    expect(selection.getAttribute('aria-expanded')).toBe('true');

    click(selection);
    expect(isOpen(select)).toBe(false);
    expect(selection.getAttribute('aria-expanded')).toBe('false');
  });

  test('a click outside closes the dropdown; a click inside does not', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const outside = document.createElement('button');
    document.body.appendChild(outside);

    instance.open();
    jest.advanceTimersByTime(100);

    click(dropdownOf(select).querySelector('.vs-search'));
    expect(isOpen(select)).toBe(true);

    click(outside);
    expect(isOpen(select)).toBe(false);
  });

  test('open(), close(), toggle() and isOpen() agree with the DOM', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    instance.open();
    expect(instance.isOpen()).toBe(true);
    expect(isOpen(select)).toBe(true);

    instance.close();
    expect(instance.isOpen()).toBe(false);
    expect(isOpen(select)).toBe(false);

    instance.toggle();
    expect(instance.isOpen()).toBe(true);
  });
});

describe('selecting', () => {
  test('clicking a result selects it, syncs the select and closes', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    let nativeChanges = 0;
    select.addEventListener('change', () => nativeChanges++);

    instance.open();
    click(resultById(select, 'b'));

    expect(instance.val()).toBe('b');
    expect(select.value).toBe('b');
    expect(nativeChanges).toBe(1);
    expect(isOpen(select)).toBe(false);
    expect(
      selectionOf(select).querySelector('.vs-selection__rendered').textContent
    ).toBe('Beta');
  });

  test('clicking a disabled result does nothing', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    instance.open();
    click(resultById(select, 'c'));

    expect(instance.val()).toBe('a');
    expect(isOpen(select)).toBe(true);
  });

  test('closeOnSelect: false keeps the dropdown open', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { closeOnSelect: false });

    instance.open();
    click(resultById(select, 'b'));

    expect(instance.val()).toBe('b');
    expect(isOpen(select)).toBe(true);
  });

  test('select(id) and val(id) select programmatically and chain', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    expect(instance.select('b')).toBe(instance);
    expect(select.value).toBe('b');

    expect(instance.val('a')).toBe(instance);
    expect(instance.val()).toBe('a');
    expect(select.value).toBe('a');
  });

  test('select(id) ignores unknown and disabled ids', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    instance.select('nope');
    instance.select('c');

    expect(instance.val()).toBe('a');
    expect(select.value).toBe('a');
  });

  test('a child of an optgroup can be selected', () => {
    const select = mountSelect(
      '<option value="x">X</option>' +
        '<optgroup label="G"><option value="g1">G one</option></optgroup>'
    );
    const instance = createInstance(select);

    instance.open();
    click(resultById(select, 'g1'));

    expect(instance.val()).toBe('g1');
    expect(select.value).toBe('g1');
  });
});

describe('placeholder and clearing', () => {
  test('clear() shows the placeholder and resets the select to the empty option', () => {
    const select = mountSelect(WITH_EMPTY);
    const instance = createInstance(select, { placeholder: 'Pick one' });

    instance.select('b');
    expect(instance.clear()).toBe(instance);

    expect(instance.val()).toBeNull();
    expect(instance.getSelected()).toBeNull();
    expect(select.value).toBe('');
    expect(
      selectionOf(select).querySelector('.vs-selection__placeholder')
        .textContent
    ).toBe('Pick one');
  });

  test('val(null) and val("") clear the selection', () => {
    const select = mountSelect(WITH_EMPTY);
    const instance = createInstance(select);

    instance.select('b');
    instance.val(null);
    expect(instance.val()).toBeNull();

    instance.select('b');
    instance.val('');
    expect(instance.val()).toBeNull();
  });

  test('allowClear renders a clear button that clears without opening', () => {
    const select = mountSelect(WITH_EMPTY);
    const instance = createInstance(select, { allowClear: true });

    instance.select('b');
    const clearButton = selectionOf(select).querySelector(
      '.vs-selection__clear'
    );
    expect(clearButton).not.toBeNull();

    click(clearButton);

    expect(instance.val()).toBeNull();
    expect(isOpen(select)).toBe(false);
    expect(selectionOf(select).querySelector('.vs-selection__clear')).toBeNull();
  });

  test('without allowClear there is no clear button', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);

    expect(selectionOf(select).querySelector('.vs-selection__clear')).toBeNull();
  });
});
