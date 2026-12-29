/**
 * Dropdown lifecycle: open/close ordering, global listeners, focus on close,
 * positioning inside a scrolled parent, native <dialog>, result ids.
 *
 * REVIEW.md items 6, 11, 12 (first round) and 49 (second round).
 */

import { EVENTS } from '../src/index.js';
import {
  KEY,
  cleanup,
  click,
  createInstance,
  dropdownOf,
  isOpen,
  mountSelect,
  pressKey,
  selectionOf
} from './helpers.js';

const OPTIONS = `
  <option value="a">Alpha</option>
  <option value="b">Beta</option>
  <option value="c">Gamma</option>
`;

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  cleanup();
});

describe('item 6: opening does not depend on internal event listeners', () => {
  test('the dropdown still opens after off("vs:opening") removes every listener', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    instance.off(EVENTS.OPENING);
    instance.open();

    expect(isOpen(select)).toBe(true);
    expect(selectionOf(select).getAttribute('aria-expanded')).toBe('true');
  });

  test('the dropdown still closes after off("vs:closing") removes every listener', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();

    instance.off(EVENTS.CLOSING);
    instance.close();

    expect(isOpen(select)).toBe(false);
    expect(selectionOf(select).getAttribute('aria-expanded')).toBe('false');
  });

  test('listeners of vs:opening and vs:open see the dropdown already open', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const seen = [];
    instance.on(EVENTS.OPENING, () => seen.push(['opening', instance.isOpen()]));
    instance.on(EVENTS.OPEN, () => seen.push(['open', instance.isOpen()]));

    instance.open();

    expect(seen).toEqual([
      ['opening', true],
      ['open', true]
    ]);
  });

  test('listeners of vs:closing and vs:close see the dropdown already closed', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();
    const seen = [];
    instance.on(EVENTS.CLOSING, () => seen.push(['closing', instance.isOpen()]));
    instance.on(EVENTS.CLOSE, () => seen.push(['close', instance.isOpen()]));

    instance.close();

    expect(seen).toEqual([
      ['closing', false],
      ['close', false]
    ]);
  });
});

describe('item 11: global listeners exist only while a dropdown is open', () => {
  const GLOBAL = ['click', 'resize', 'scroll'];

  function spyGlobals() {
    const added = [];
    const removed = [];
    [document, window].forEach((target) => {
      jest.spyOn(target, 'addEventListener').mockImplementation(function (
        type,
        ...rest
      ) {
        if (GLOBAL.includes(type)) added.push(type);
        return EventTarget.prototype.addEventListener.call(this, type, ...rest);
      });
      jest.spyOn(target, 'removeEventListener').mockImplementation(function (
        type,
        ...rest
      ) {
        if (GLOBAL.includes(type)) removed.push(type);
        return EventTarget.prototype.removeEventListener.call(
          this,
          type,
          ...rest
        );
      });
    });
    return { added, removed };
  }

  test('creating instances registers nothing on document or window', () => {
    const { added } = spyGlobals();

    for (let i = 0; i < 5; i++) {
      createInstance(mountSelect(OPTIONS));
    }

    expect(added).toEqual([]);
  });

  test('opening registers the three listeners and closing removes them', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    const { added, removed } = spyGlobals();

    instance.open();
    expect(added.sort()).toEqual(['click', 'resize', 'scroll']);
    expect(removed).toEqual([]);

    instance.close();
    expect(removed.sort()).toEqual(['click', 'resize', 'scroll']);
  });

  test('destroying an open instance removes the listeners', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();
    const { removed } = spyGlobals();

    instance.destroy();

    expect(removed.sort()).toEqual(['click', 'resize', 'scroll']);
  });

  test('an outside click still closes the dropdown', () => {
    jest.useFakeTimers();
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();
    jest.advanceTimersByTime(100);

    click(document.body);

    expect(isOpen(select)).toBe(false);
  });

  test('reopening after a close reacts to outside clicks again', () => {
    jest.useFakeTimers();
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();
    instance.close();
    instance.open();
    jest.advanceTimersByTime(100);

    click(document.body);

    expect(isOpen(select)).toBe(false);
  });
});

describe('item 12: closing does not steal focus from another field', () => {
  function mountWithOtherField(config) {
    const select = mountSelect(OPTIONS);
    const other = document.createElement('input');
    document.body.appendChild(other);
    const instance = createInstance(select, config);
    return { select, other, instance };
  }

  test('clicking another input closes the dropdown and leaves focus there', () => {
    jest.useFakeTimers();
    const { select, other, instance } = mountWithOtherField();
    instance.open();
    jest.advanceTimersByTime(100);

    other.focus(); // what mousedown does before the click arrives
    click(other);

    expect(isOpen(select)).toBe(false);
    expect(document.activeElement).toBe(other);
  });

  test('a programmatic close() keeps returning focus to the selection', () => {
    const { select, other, instance } = mountWithOtherField({
      searchable: false
    });
    instance.open();
    other.focus();

    instance.close();

    expect(document.activeElement).toBe(selectionOf(select));
  });

  test('Esc in the search box still returns focus to the selection', () => {
    jest.useFakeTimers();
    const { select, instance } = mountWithOtherField();
    instance.open();
    jest.advanceTimersByTime(100);
    const search = dropdownOf(select).querySelector('.vs-search');
    expect(document.activeElement).toBe(search);

    pressKey(search, KEY.ESC);

    expect(document.activeElement).toBe(selectionOf(select));
  });

  test('an outside click on a non-focusable area still returns focus to the selection', () => {
    jest.useFakeTimers();
    const { select, instance } = mountWithOtherField();
    instance.open();
    jest.advanceTimersByTime(100);
    document.activeElement.blur(); // mousedown on a non-focusable area

    click(document.body);

    expect(document.activeElement).toBe(selectionOf(select));
  });

  test('selecting with the mouse still returns focus to the selection', () => {
    jest.useFakeTimers();
    const { select, instance } = mountWithOtherField();
    instance.open();
    jest.advanceTimersByTime(100);

    click(dropdownOf(select).querySelector('.vs-result'));

    expect(isOpen(select)).toBe(false);
    expect(document.activeElement).toBe(selectionOf(select));
  });
});

describe('item 49: positioning inside a parent', () => {
  function rect(top, left, width, height) {
    return {
      top,
      left,
      width,
      height,
      bottom: top + height,
      right: left + width
    };
  }

  function mountInModal({ scrollTop = 0, scrollLeft = 0 } = {}) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    document.body.appendChild(modal);
    const select = document.createElement('select');
    select.innerHTML = OPTIONS;
    modal.appendChild(select);
    const instance = createInstance(select);

    modal.getBoundingClientRect = () => rect(0, 0, 800, 600);
    modal.scrollTop = scrollTop;
    modal.scrollLeft = scrollLeft;
    return { modal, select, instance };
  }

  test('without scroll the dropdown sits right under the selection', () => {
    const { select, instance } = mountInModal();
    selectionOf(select).getBoundingClientRect = () => rect(100, 50, 200, 30);

    instance.open();

    const style = dropdownOf(select).style;
    expect(style.position).toBe('absolute');
    expect(style.top).toBe('130px');
    expect(style.left).toBe('50px');
    expect(style.width).toBe('200px');
  });

  test('the scroll offset of the parent is added to the position', () => {
    const { select, instance } = mountInModal({ scrollTop: 400, scrollLeft: 20 });
    // Viewport coordinates of the selection after the modal was scrolled
    selectionOf(select).getBoundingClientRect = () => rect(100, 50, 200, 30);

    instance.open();

    const style = dropdownOf(select).style;
    expect(style.top).toBe('530px');
    expect(style.left).toBe('70px');
  });

  test('opening above also accounts for the scroll offset', () => {
    const { modal, select, instance } = mountInModal({ scrollTop: 400 });
    Object.defineProperty(modal, 'clientHeight', { value: 600 });
    selectionOf(select).getBoundingClientRect = () => rect(560, 50, 200, 30);
    Object.defineProperty(dropdownOf(select), 'offsetHeight', { value: 200 });

    instance.open();

    const style = dropdownOf(select).style;
    // (jsdom does not keep "auto" for top, so only bottom is checked)
    // padding-box bottom (600) - scrollTop (400) - selection top (560)
    expect(style.bottom).toBe('-360px');
  });

  test('a native <dialog> receives the dropdown', () => {
    const dialog = document.createElement('dialog');
    document.body.appendChild(dialog);
    const select = document.createElement('select');
    select.innerHTML = OPTIONS;
    dialog.appendChild(select);
    createInstance(select);

    expect(dropdownOf(select).parentNode).toBe(dialog);
  });
});

describe('item 49: ids of the results are unique across instances', () => {
  test('two open non-searchable selects do not share an active descendant id', () => {
    const first = mountSelect(OPTIONS);
    const second = mountSelect(OPTIONS);
    const one = createInstance(first, { searchable: false });
    const two = createInstance(second, { searchable: false });

    one.open();
    pressKey(selectionOf(first), KEY.DOWN);
    one.close();
    two.open();
    pressKey(selectionOf(second), KEY.DOWN);

    const idOne = dropdownOf(first).querySelector('.vs-result[id]').id;
    const idTwo = selectionOf(second).getAttribute('aria-activedescendant');
    expect(idTwo).toBeTruthy();
    expect(idTwo).not.toBe(idOne);
    expect(document.querySelectorAll(`[id="${idTwo}"]`)).toHaveLength(1);
  });

  test('aria-activedescendant points to the highlighted result', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { searchable: false });

    instance.open();
    pressKey(selectionOf(select), KEY.DOWN);

    const id = selectionOf(select).getAttribute('aria-activedescendant');
    const highlighted = dropdownOf(select).querySelector(
      '.vs-result--highlighted'
    );
    expect(document.getElementById(id)).toBe(highlighted);
  });
});
