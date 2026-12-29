/**
 * Characterization: the `data` option, dynamic options and templates.
 *
 * These tests assert on the rendered UI and on the library API only. How
 * data-driven items are mirrored into the native <select> is deliberately
 * left out: that is REVIEW.md item 24 and is expected to change.
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  click,
  selectionOf,
  dropdownOf,
  resultElements,
  resultIds,
  resultById
} from './helpers.js';

const DATA = [
  { id: 1, text: 'One' },
  { id: 2, text: 'Two', disabled: true },
  { id: 3, text: 'Three', flag: 'br' }
];

const renderedText = (select) =>
  selectionOf(select).querySelector('.vs-selection__rendered').textContent;

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('data option', () => {
  test('renders the items, flagging disabled ones', () => {
    const select = mountSelect('');
    createInstance(select, { data: DATA });

    expect(resultIds(select)).toEqual(['1', '2', '3']);
    expect(resultElements(select).map((el) => el.textContent)).toEqual([
      'One',
      'Two',
      'Three'
    ]);
    expect(
      resultById(select, 2).classList.contains('vs-result--disabled')
    ).toBe(true);
  });

  test('renders groups given as items with children', () => {
    const select = mountSelect('');
    createInstance(select, {
      data: [
        { text: 'Group A', children: [{ id: 'a1', text: 'A one' }] },
        { id: 'solo', text: 'Solo' }
      ]
    });

    expect(
      dropdownOf(select).querySelector('.vs-result--group').textContent
    ).toBe('Group A');
    expect(resultIds(select)).toEqual(['a1', 'solo']);
  });

  test('selecting keeps the id type and the custom properties', () => {
    const select = mountSelect('');
    const instance = createInstance(select, { data: DATA });

    instance.open();
    click(resultById(select, 3));

    expect(instance.val()).toBe(3);
    expect(instance.getSelected()).toMatchObject({
      id: 3,
      text: 'Three',
      flag: 'br'
    });
    expect(renderedText(select)).toBe('Three');
  });

  test('select() accepts the id as a number or as a string', () => {
    const select = mountSelect('');
    const instance = createInstance(select, { data: DATA });

    instance.select('1');
    expect(instance.val()).toBe(1);

    instance.select(3);
    expect(instance.val()).toBe(3);
  });

  test('an item without id uses its text as id', () => {
    const select = mountSelect('');
    const instance = createInstance(select, { data: [{ text: 'Only text' }] });

    instance.select('Only text');

    expect(instance.val()).toBe('Only text');
  });

  test('data() returns the current items', () => {
    const select = mountSelect('');
    const instance = createInstance(select, { data: DATA });

    expect(instance.data().map((item) => item.id)).toEqual([1, 2, 3]);
  });

  test('data takes precedence over existing <option> elements', () => {
    const select = mountSelect('<option value="html">From HTML</option>');
    createInstance(select, { data: [{ id: 'js', text: 'From JS' }] });

    expect(resultIds(select)).toEqual(['js']);
  });
});

describe('addOption / removeOption', () => {
  test('addOption() appends an item to the results and chains', () => {
    const select = mountSelect('<option value="a">Alpha</option>');
    const instance = createInstance(select);

    expect(instance.addOption({ id: 'z', text: 'Zeta' })).toBe(instance);

    expect(resultIds(select)).toEqual(['a', 'z']);
    instance.select('z');
    expect(instance.val()).toBe('z');
    expect(renderedText(select)).toBe('Zeta');
  });

  test('removeOption() removes an unselected item from the results and chains', () => {
    const select = mountSelect(
      '<option value="a">Alpha</option><option value="b">Beta</option>'
    );
    const instance = createInstance(select);

    expect(instance.removeOption('b')).toBe(instance);

    expect(resultIds(select)).toEqual(['a']);
    expect(instance.val()).toBe('a');
  });

  test('removeOption() reaches items inside groups', () => {
    const select = mountSelect('');
    const instance = createInstance(select, {
      data: [
        {
          text: 'Group',
          children: [
            { id: 'g1', text: 'G one' },
            { id: 'g2', text: 'G two' }
          ]
        }
      ]
    });

    instance.removeOption('g1');

    expect(resultIds(select)).toEqual(['g2']);
  });
});

describe('templates', () => {
  test('templateResult returning an element is appended to each result', () => {
    const select = mountSelect('');
    createInstance(select, {
      data: DATA,
      templateResult: (item) => {
        const strong = document.createElement('strong');
        strong.textContent = `#${item.id} ${item.text}`;
        return strong;
      }
    });

    expect(resultById(select, 1).querySelector('strong').textContent).toBe(
      '#1 One'
    );
  });

  test('templateResult returning a string is rendered as HTML', () => {
    const select = mountSelect('');
    createInstance(select, {
      data: DATA,
      templateResult: (item) => `<em>${item.text}</em>`
    });

    expect(resultById(select, 3).querySelector('em').textContent).toBe('Three');
  });

  test('templateSelection renders the selected item', () => {
    const select = mountSelect('');
    const instance = createInstance(select, {
      data: DATA,
      templateSelection: (item) => `<b>${item.text}!</b>`
    });

    instance.select(1);

    expect(selectionOf(select).querySelector('b').textContent).toBe('One!');
  });

  test('templateSelection is applied to each choice of a multiple select', () => {
    const select = mountSelect('', { multiple: '' });
    const instance = createInstance(select, {
      data: DATA,
      templateSelection: (item) => `<b>${item.text}!</b>`
    });

    instance.val([1, 3]);

    const texts = Array.from(
      selectionOf(select).querySelectorAll('.vs-selection__choice b')
    ).map((el) => el.textContent);
    expect(texts).toEqual(['One!', 'Three!']);
  });

  test('a template that throws falls back to the item text', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const select = mountSelect('');
    createInstance(select, {
      data: DATA,
      templateResult: () => {
        throw new Error('boom');
      }
    });

    expect(resultById(select, 1).textContent).toBe('One');
    errorSpy.mockRestore();
  });

  test('without templates the item text is rendered as text, not HTML', () => {
    const select = mountSelect('');
    const instance = createInstance(select, {
      data: [{ id: 'x', text: '<img src=x onerror=alert(1)>' }]
    });

    instance.select('x');

    expect(resultById(select, 'x').querySelector('img')).toBeNull();
    expect(selectionOf(select).querySelector('img')).toBeNull();
    expect(renderedText(select)).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('tagging', () => {
  test('typing a new term offers it as the first result, flagged as a tag', () => {
    const select = mountSelect('<option value="a">Alpha</option>', {
      multiple: ''
    });
    const instance = createInstance(select, { tags: true, searchDelay: 0 });
    instance.open();

    const input = dropdownOf(select).querySelector('.vs-search');
    input.value = 'al';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    expect(resultIds(select)).toEqual(['al', 'a']);
    expect(
      resultById(select, 'al').classList.contains('vs-result--tag')
    ).toBe(true);
  });

  test('a term equal to an existing id is not offered as a tag', () => {
    const select = mountSelect('<option value="alpha">Alpha</option>', {
      multiple: ''
    });
    const instance = createInstance(select, { tags: true, searchDelay: 0 });
    instance.open();

    const input = dropdownOf(select).querySelector('.vs-search');
    input.value = 'ALPHA';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    expect(resultIds(select)).toEqual(['alpha']);
  });
});
