/**
 * The results list must reflect the current selection (REVIEW.md item 35)
 * and a "create tag" row must be clickable (item 30).
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  click,
  isOpen,
  resultElements,
  resultById,
  typeSearch,
  flushPromises,
  manualTransport
} from './helpers.js';

const OPTIONS =
  '<option value="a">Alpha</option>' +
  '<option value="b">Beta</option>' +
  '<option value="c">Gamma</option>';

/** Ids of the results currently marked as selected. */
const selectedIds = (select) =>
  resultElements(select)
    .filter((element) => element.getAttribute('aria-selected') === 'true')
    .map((element) => element.dataset.id);

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('item 35 — aria-selected follows the selection', () => {
  test('single: only the selected item is marked, from the first render', () => {
    const select = mountSelect(
      '<option value="a">Alpha</option><option value="b" selected>Beta</option>'
    );
    createInstance(select);

    expect(selectedIds(select)).toEqual(['b']);
    expect(resultById(select, 'a').getAttribute('aria-selected')).toBe('false');
  });

  test('single: the mark moves when another item is selected', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    instance.select('c');
    expect(selectedIds(select)).toEqual(['c']);

    instance.open();
    click(resultById(select, 'b'));
    expect(selectedIds(select)).toEqual(['b']);
  });

  test('multiple: every selected item is marked, and unmarked when removed', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    expect(selectedIds(select)).toEqual([]);

    instance.open();
    click(resultById(select, 'a'));
    click(resultById(select, 'c'));
    expect(selectedIds(select)).toEqual(['a', 'c']);

    instance.unselect('a');
    expect(selectedIds(select)).toEqual(['c']);
  });

  test('clear() unmarks everything', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select);
    instance.val(['a', 'b']);

    instance.clear();

    expect(selectedIds(select)).toEqual([]);
  });

  test('the mark survives filtering', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { searchDelay: 0 });
    instance.select('b');
    instance.open();

    typeSearch(select, 'a');

    expect(selectedIds(select)).toEqual(['b']);
  });

  test('data option: numeric ids are matched', () => {
    const select = mountSelect('', { multiple: '' });
    const instance = createInstance(select, {
      data: [
        { id: 1, text: 'One' },
        { id: 2, text: 'Two' }
      ]
    });

    instance.select(2);

    expect(selectedIds(select)).toEqual(['2']);
  });

  test('data option: the row follows the selection, not the selected flag of the item', () => {
    const select = mountSelect('', { multiple: '' });
    const instance = createInstance(select, {
      data: [{ id: 1, text: 'One', selected: true }]
    });
    expect(selectedIds(select)).toEqual(['1']);

    instance.unselect(1);

    expect(instance.val()).toEqual([]);
    expect(selectedIds(select)).toEqual([]);
  });

  test('items inside groups are marked', () => {
    const select = mountSelect(
      '<optgroup label="G">' +
        '<option value="g1">G one</option>' +
        '<option value="g2">G two</option>' +
        '</optgroup>',
      { multiple: '' }
    );
    const instance = createInstance(select);

    instance.select('g2');

    expect(selectedIds(select)).toEqual(['g2']);
  });

  test('AJAX: the selected item is marked without re-rendering the list', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('', { multiple: '' });
    const instance = createInstance(select, { ajax: { transport } });
    instance.open();
    requests[0].resolve([
      { id: 'r1', text: 'Remote one' },
      { id: 'r2', text: 'Remote two' }
    ]);
    await flushPromises();
    const rowBefore = resultById(select, 'r2');

    click(rowBefore);
    await flushPromises();

    expect(selectedIds(select)).toEqual(['r2']);
    expect(resultById(select, 'r2')).toBe(rowBefore);
    expect(requests).toHaveLength(1);
  });

  test('AJAX: results loaded later are marked when already selected', async () => {
    const { transport, requests } = manualTransport();
    const select = mountSelect('', { multiple: '' });
    const instance = createInstance(select, { ajax: { transport, delay: 10 } });
    instance.open();
    requests[0].resolve([{ id: 'r1', text: 'Remote one' }]);
    await flushPromises();
    click(resultById(select, 'r1'));

    typeSearch(select, 'remote');
    jest.advanceTimersByTime(10);
    requests[requests.length - 1].resolve([
      { id: 'r1', text: 'Remote one' },
      { id: 'r9', text: 'Remote nine' }
    ]);
    await flushPromises();

    expect(selectedIds(select)).toEqual(['r1']);
  });
});

describe('item 30 — clicking the "create tag" row', () => {
  test('multiple: creates and selects the tag', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select, { tags: true, searchDelay: 0 });
    instance.open();
    typeSearch(select, 'kiwi');

    click(resultById(select, 'kiwi'));

    expect(instance.val()).toEqual(['kiwi']);
    expect(instance.getSelected()[0]).toMatchObject({ id: 'kiwi', text: 'kiwi' });
    expect(isOpen(select)).toBe(true);
  });

  test('single: creates and selects the tag, then closes', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { tags: true, searchDelay: 0 });
    instance.open();
    typeSearch(select, 'kiwi');

    click(resultById(select, 'kiwi'));

    expect(instance.val()).toBe('kiwi');
    expect(isOpen(select)).toBe(false);
  });

  test('a custom createTag shapes the item that gets selected', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select, {
      tags: true,
      searchDelay: 0,
      createTag: ({ term }) => ({ id: `new:${term}`, text: term.toUpperCase() })
    });
    instance.open();
    typeSearch(select, 'kiwi');

    click(resultById(select, 'new:kiwi'));

    expect(instance.getSelected()[0]).toMatchObject({
      id: 'new:kiwi',
      text: 'KIWI'
    });
  });

  test('clicking a regular result while filtering still selects that result', () => {
    const select = mountSelect(OPTIONS, { multiple: '' });
    const instance = createInstance(select, { tags: true, searchDelay: 0 });
    instance.open();
    typeSearch(select, 'al');

    click(resultById(select, 'a'));

    expect(instance.val()).toEqual(['a']);
  });
});
