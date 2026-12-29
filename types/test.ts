/**
 * Compile-only checks for types/index.d.ts (`npm run test:types`).
 * Nothing here runs: it only has to type-check, and the lines marked
 * @ts-expect-error have to fail.
 */

import VanillaSmartSelect, {
  EVENTS,
  KEYS,
  getLanguage,
  vanillaSmartSelect,
  removeDiacritics,
  type DataItem,
  type NormalizedItem,
  type VanillaSmartSelectOptions
} from './index';

const element = document.querySelector('select') as HTMLSelectElement;

// Construction
const select = new VanillaSmartSelect(element, {
  placeholder: 'Pick one',
  allowClear: true,
  language: 'pt-BR',
  matchStrategy: 'startsWith',
  dropdownParent: '#modal',
  onChange(value) {
    const current: string | string[] | null = value;
    this.close();
    void current;
  },
  onSelect: (item) => item.text.toUpperCase()
});
new VanillaSmartSelect('#by-selector');
vanillaSmartSelect(element).open();

// Value and data
const value: string | string[] | null = select.val();
select.val('a').val(['a', 2]).val(null).clear().refresh();
const items: NormalizedItem[] = select.data();
const data: DataItem[] = [
  { id: 1, text: 'One', flag: 'x' },
  { text: 'Group', children: [{ id: 2, text: 2024 }] }
];
select.data(data).addOption({ id: 3, text: 'Three', selected: true });
select.select(3).unselect('3').removeOption(3);
const selected = select.getSelected();
if (selected && !Array.isArray(selected)) {
  selected.text.trim();
}

// Dropdown and state
select.open();
select.close({ focus: false });
const open: boolean = select.isOpen();
const disabled: boolean = select.isDisabled;
select.element.form?.reset();

// Emitter and DOM events
select.on(EVENTS.CHANGE, (payload) => payload.value);
select.off(EVENTS.OPENING);
element.addEventListener('vs:select', (event) => event.detail.data.id);
element.addEventListener('vs:selecting', (event) => event.preventDefault());
element.addEventListener('vs:change', (event) => {
  const next: string | string[] | null = event.detail.value;
  void next;
});
const eventName: 'vs:change' = EVENTS.CHANGE;
const enter: 13 = KEYS.ENTER;

// AJAX
const ajax: VanillaSmartSelectOptions = {
  ajax: {
    url: '/api/items',
    delay: 300,
    data: ({ term, page }) => ({ q: term, page }),
    processResults: (response: { items: DataItem[]; total: number }) => ({
      results: response.items,
      pagination: { more: response.total > 20 }
    }),
    transport: (params) =>
      fetch(`/api?q=${params.q}`).then((response) => response.json())
  },
  templateResult: (item) => `<b>${item.text}</b>`,
  templateSelection: (item) => document.createTextNode(item.text).parentElement!,
  tags: true,
  createTag: ({ term }) => (term ? { id: term, text: term } : null)
};

// i18n and utilities
select.updateLanguage('es').updateLanguage({ noResults: 'Nada' });
const language = getLanguage('pt-BR');
const noResults: string = language.noResults;
const plain: string = removeDiacritics('São Paulo');
VanillaSmartSelect.getLanguage('en');
VanillaSmartSelect.EVENTS.OPEN;

// Things that must not type-check
// @ts-expect-error unknown option
new VanillaSmartSelect(element, { serchable: true });
// @ts-expect-error wrong type for an option
new VanillaSmartSelect(element, { multiple: 'yes' });
// @ts-expect-error unknown strategy
new VanillaSmartSelect(element, { matchStrategy: 'fuzzy' });
// @ts-expect-error a method that does not exist
select.setSelected('a');
// @ts-expect-error an element is required
new VanillaSmartSelect();

void [value, items, open, disabled, eventName, enter, ajax, noResults, plain];
