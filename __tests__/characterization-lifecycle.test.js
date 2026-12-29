/**
 * Characterization: lifecycle (init / destroy / re-init), enable / disable,
 * HTML5 validation pass-through, i18n and dropdown placement.
 */

import VanillaSmartSelect, {
  vanillaSmartSelect,
  getLanguage,
  getAvailableLanguages
} from '../src/index.js';
import {
  mountSelect,
  createInstance,
  cleanup,
  containerOf,
  selectionOf,
  dropdownOf,
  isOpen,
  searchInputOf
} from './helpers.js';

const OPTIONS =
  '<option value=""></option>' +
  '<option value="a">Alpha</option>' +
  '<option value="b">Beta</option>';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('init', () => {
  test('accepts a CSS selector', () => {
    const select = mountSelect(OPTIONS, { id: 'by-selector' });
    const instance = createInstance('#by-selector');

    expect(instance.element).toBe(select);
    expect(containerOf(select).classList.contains('vs-container')).toBe(true);
  });

  test('the vanillaSmartSelect() factory returns an instance', () => {
    const select = mountSelect(OPTIONS);
    const instance = vanillaSmartSelect(select);

    expect(instance).toBeInstanceOf(VanillaSmartSelect);
    instance.destroy();
  });

  test('rejects elements that are not a <select>', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    expect(() => new VanillaSmartSelect(div)).toThrow(
      'VanillaSmartSelect must be initialized on a <select> element'
    );
  });

  test('rejects invalid options', () => {
    const select = mountSelect(OPTIONS);

    expect(() => new VanillaSmartSelect(select, { matchStrategy: 'fuzzy' })).toThrow(
      'matchStrategy must be one of'
    );
    expect(() => new VanillaSmartSelect(select, { width: 300 })).toThrow(
      'width must be a string'
    );
  });

  test('re-initializing the same select replaces the previous instance', () => {
    const select = mountSelect(OPTIONS);
    const first = createInstance(select);
    const second = createInstance(select, { placeholder: 'Second' });

    expect(document.querySelectorAll('.vs-container')).toHaveLength(1);
    expect(document.querySelectorAll('.vs-dropdown')).toHaveLength(1);
    expect(select._vanillaSmartSelect).toBe(second);
    expect(first.isOpen()).toBe(false);
  });
});

describe('destroy', () => {
  test('removes everything it rendered and shows the select again', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();

    instance.destroy();

    expect(document.querySelector('.vs-container')).toBeNull();
    expect(document.querySelector('.vs-dropdown')).toBeNull();
    expect(document.querySelector('.vs-sr-only')).toBeNull();
    expect(select.style.display).toBe('');
    expect(select.hasAttribute('aria-hidden')).toBe(false);
  });

  test('keeps the value that was selected', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.select('b');

    instance.destroy();

    expect(select.value).toBe('b');
  });

  test('is safe to call twice', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    instance.destroy();

    expect(() => instance.destroy()).not.toThrow();
  });

  test('several instances on one page are independent', () => {
    const first = mountSelect(OPTIONS);
    const second = mountSelect(OPTIONS);
    const firstInstance = createInstance(first);
    const secondInstance = createInstance(second);

    firstInstance.select('a');
    secondInstance.select('b');
    secondInstance.open();
    firstInstance.destroy();

    expect(secondInstance.val()).toBe('b');
    expect(isOpen(second)).toBe(true);
    expect(document.querySelectorAll('.vs-container')).toHaveLength(1);
  });
});

describe('enable / disable', () => {
  test('disable() blocks opening, marks the container and disables the select', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);

    instance.disable();
    instance.open();

    expect(isOpen(select)).toBe(false);
    expect(select.disabled).toBe(true);
    expect(
      containerOf(select).classList.contains('vs-container--disabled')
    ).toBe(true);
  });

  test('disable() closes an open dropdown', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.open();

    instance.disable();

    expect(isOpen(select)).toBe(false);
  });

  test('enable() restores everything', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select);
    instance.disable();

    instance.enable();
    instance.open();

    expect(isOpen(select)).toBe(true);
    expect(select.disabled).toBe(false);
    expect(
      containerOf(select).classList.contains('vs-container--disabled')
    ).toBe(false);
  });

  test('a select that starts disabled does not open', () => {
    const select = mountSelect(OPTIONS, { disabled: '' });
    const instance = createInstance(select);

    instance.open();

    expect(isOpen(select)).toBe(false);
  });
});

describe('HTML5 validation', () => {
  test('the validity methods pass through to the select', () => {
    const select = mountSelect(OPTIONS, { required: '' });
    const instance = createInstance(select);

    expect(instance.willValidate()).toBe(true);
    expect(instance.checkValidity()).toBe(false);

    instance.select('a');
    expect(instance.checkValidity()).toBe(true);

    expect(instance.setCustomValidity('Nope')).toBe(instance);
    expect(instance.checkValidity()).toBe(false);
    expect(instance.validationMessage()).toBe('Nope');

    instance.setCustomValidity('');
    expect(instance.checkValidity()).toBe(true);
  });

  test('an invalid select marks the container; selecting a value clears the mark', () => {
    const select = mountSelect(OPTIONS, { required: '' });
    const instance = createInstance(select);
    const container = containerOf(select);

    select.form.checkValidity();
    expect(container.classList.contains('vs-container--invalid')).toBe(true);

    instance.select('a');
    expect(container.classList.contains('vs-container--invalid')).toBe(false);
    expect(container.hasAttribute('title')).toBe(false);
  });

  test('the invalid event focuses the rendered selection', () => {
    const select = mountSelect(OPTIONS, { required: '' });
    createInstance(select);

    select.form.checkValidity();

    expect(document.activeElement).toBe(selectionOf(select));
  });
});

describe('i18n', () => {
  test('getLanguage resolves exact codes, base codes and falls back to English', () => {
    const english = getLanguage('en');

    expect(getLanguage('pt-BR').noResults).not.toBe(english.noResults);
    expect(getLanguage('pt')).toBe(getLanguage('pt-BR'));
    expect(getLanguage('es-AR')).toBe(getLanguage('es'));
    expect(getLanguage('xx')).toBe(english);
    expect(getLanguage()).toBe(english);
    expect(getAvailableLanguages()).toEqual(
      expect.arrayContaining(['en', 'pt-BR', 'es'])
    );
  });

  test('the language option drives the rendered texts', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select, { language: getLanguage('es') });

    expect(searchInputOf(select).placeholder).toBe(
      getLanguage('es').searchPlaceholder
    );
  });

  test('a partial language object overrides only the given keys', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select, {
      language: { ...getLanguage('en'), searchPlaceholder: 'Type here' }
    });

    expect(searchInputOf(select).placeholder).toBe('Type here');
    expect(searchInputOf(select).getAttribute('aria-label')).toBe(
      'Search options'
    );
  });

  test('updateLanguage() refreshes the search box and chains', () => {
    const select = mountSelect(OPTIONS);
    const instance = createInstance(select, { language: getLanguage('en') });

    expect(instance.updateLanguage(getLanguage('pt-BR'))).toBe(instance);

    expect(searchInputOf(select).placeholder).toBe(
      getLanguage('pt-BR').searchPlaceholder
    );
    expect(searchInputOf(select).getAttribute('aria-label')).toBe(
      getLanguage('pt-BR').searchLabel
    );
  });
});

describe('dropdown placement', () => {
  test('the dropdown is appended to <body> and carries the theme class', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select, { theme: 'dark' });

    const dropdown = dropdownOf(select);
    expect(dropdown.parentNode).toBe(document.body);
    expect(dropdown.classList.contains('vs-container--dark')).toBe(true);
  });

  test('inside a .modal the dropdown is appended to the modal', () => {
    const modal = document.createElement('div');
    modal.className = 'modal';
    document.body.appendChild(modal);
    const select = document.createElement('select');
    select.innerHTML = OPTIONS;
    modal.appendChild(select);
    createInstance(select);

    expect(dropdownOf(select).parentNode).toBe(modal);
  });

  test('inside a role="dialog" element the dropdown is appended to the dialog', () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    const select = document.createElement('select');
    select.innerHTML = OPTIONS;
    dialog.appendChild(select);
    createInstance(select);

    expect(dropdownOf(select).parentNode).toBe(dialog);
  });

  test('a live region for screen readers is created per instance', () => {
    const select = mountSelect(OPTIONS);
    createInstance(select);

    const liveRegion = document.querySelector('.vs-sr-only');
    expect(liveRegion.getAttribute('aria-live')).toBe('polite');
    expect(liveRegion.getAttribute('role')).toBe('status');
  });
});
