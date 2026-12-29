/**
 * The rendered combobox must carry the accessible name and description of
 * the <select> it replaces, and its <label> must keep working
 * (REVIEW.md item 34).
 */

import {
  mountSelect,
  createInstance,
  cleanup,
  click,
  selectionOf,
  isOpen
} from './helpers.js';

const OPTIONS = '<option value="a">Alpha</option><option value="b">Beta</option>';

function addLabel(select, { id, text = 'Country', htmlFor = select.id } = {}) {
  const label = document.createElement('label');
  if (id) label.id = id;
  if (htmlFor) label.setAttribute('for', htmlFor);
  label.textContent = text;
  select.form.insertBefore(label, select);
  return label;
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('accessible name', () => {
  test('a <label for> names the combobox through aria-labelledby', () => {
    const select = mountSelect(OPTIONS, { id: 'country' });
    addLabel(select, { id: 'country-label' });
    createInstance(select);

    expect(selectionOf(select).getAttribute('aria-labelledby')).toBe(
      'country-label'
    );
  });

  test('a label without id receives one, removed again on destroy', () => {
    const select = mountSelect(OPTIONS, { id: 'country' });
    const label = addLabel(select);
    const instance = createInstance(select);

    expect(label.id).toBeTruthy();
    expect(selectionOf(select).getAttribute('aria-labelledby')).toBe(label.id);

    instance.destroy();
    expect(label.hasAttribute('id')).toBe(false);
  });

  test('an id the label already had is left alone on destroy', () => {
    const select = mountSelect(OPTIONS, { id: 'country' });
    const label = addLabel(select, { id: 'keep-me' });
    const instance = createInstance(select);

    instance.destroy();

    expect(label.id).toBe('keep-me');
  });

  test('a label wrapping the select names the combobox', () => {
    const label = document.createElement('label');
    label.id = 'wrapping';
    label.appendChild(document.createTextNode('Country'));
    document.body.appendChild(label);
    const select = document.createElement('select');
    select.innerHTML = OPTIONS;
    label.appendChild(select);
    createInstance(select);

    expect(selectionOf(select).getAttribute('aria-labelledby')).toBe('wrapping');
  });

  test('several labels are all referenced', () => {
    const select = mountSelect(OPTIONS, { id: 'country' });
    addLabel(select, { id: 'first' });
    addLabel(select, { id: 'second' });
    createInstance(select);

    expect(
      selectionOf(select).getAttribute('aria-labelledby').split(' ').sort()
    ).toEqual(['first', 'second']);
  });

  test('the ariaLabel option names the combobox and wins over a label', () => {
    const select = mountSelect(OPTIONS, { id: 'country' });
    addLabel(select, { id: 'country-label' });
    createInstance(select, { ariaLabel: 'Pick a country' });

    const selection = selectionOf(select);
    expect(selection.getAttribute('aria-label')).toBe('Pick a country');
    expect(selection.hasAttribute('aria-labelledby')).toBe(false);
  });

  test("the select's own aria-label is carried over", () => {
    const select = mountSelect(OPTIONS, { 'aria-label': 'From the select' });
    createInstance(select);

    expect(selectionOf(select).getAttribute('aria-label')).toBe(
      'From the select'
    );
  });

  test("the select's own aria-labelledby is carried over and wins over a label", () => {
    const heading = document.createElement('h2');
    heading.id = 'heading';
    document.body.appendChild(heading);
    const select = mountSelect(OPTIONS, {
      id: 'country',
      'aria-labelledby': 'heading'
    });
    addLabel(select, { id: 'country-label' });
    createInstance(select);

    expect(selectionOf(select).getAttribute('aria-labelledby')).toBe('heading');
  });

  test('without any label nothing is added', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);

    const selection = selectionOf(select);
    expect(selection.hasAttribute('aria-label')).toBe(false);
    expect(selection.hasAttribute('aria-labelledby')).toBe(false);
    expect(selection.hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('accessible description', () => {
  test('the ariaDescribedBy option sets aria-describedby', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select, { ariaDescribedBy: 'help-text' });

    expect(selectionOf(select).getAttribute('aria-describedby')).toBe(
      'help-text'
    );
  });

  test("the select's own aria-describedby is carried over", () => {
    const select = mountSelect(OPTIONS, { 'aria-describedby': 'hint' });
    createInstance(select);

    expect(selectionOf(select).getAttribute('aria-describedby')).toBe('hint');
  });

  test('the option wins over the attribute of the select', () => {
    const select = mountSelect(OPTIONS, { 'aria-describedby': 'hint' });
    createInstance(select, { ariaDescribedBy: 'help-text' });

    expect(selectionOf(select).getAttribute('aria-describedby')).toBe(
      'help-text'
    );
  });
});

describe('clicking the label', () => {
  test('focuses the combobox without opening it', () => {
    const select = mountSelect(OPTIONS, { id: 'country' });
    const label = addLabel(select);
    createInstance(select);

    click(label);

    expect(document.activeElement).toBe(selectionOf(select));
    expect(isOpen(select)).toBe(false);
  });

  test('does nothing on a disabled select', () => {
    const select = mountSelect(OPTIONS, { id: 'country', disabled: '' });
    const label = addLabel(select);
    createInstance(select);

    click(label);

    expect(document.activeElement).not.toBe(selectionOf(select));
  });

  test('does nothing after destroy', () => {
    const select = mountSelect(OPTIONS, { id: 'country' });
    const label = addLabel(select);
    const instance = createInstance(select);
    instance.destroy();

    expect(() => click(label)).not.toThrow();
  });

  test('a wrapping label does not interfere with opening by click', () => {
    const label = document.createElement('label');
    label.appendChild(document.createTextNode('Country'));
    document.body.appendChild(label);
    const select = document.createElement('select');
    select.innerHTML = OPTIONS;
    label.appendChild(select);
    createInstance(select);

    click(selectionOf(select));
    jest.advanceTimersByTime(100);

    expect(isOpen(select)).toBe(true);
    expect(document.activeElement.classList.contains('vs-search')).toBe(true);
  });
});
