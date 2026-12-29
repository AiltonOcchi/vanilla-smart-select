# API Reference

Complete API documentation for Vanilla Smart Select.

## Table of Contents

- [Constructor](#constructor)
- [Configuration Options](#configuration-options)
- [Methods](#methods)
- [Events](#events)
- [Data Format](#data-format)
- [AJAX Configuration](#ajax-configuration)
- [Template Functions](#template-functions)
- [Internationalization](#internationalization)

---

## Constructor

### `new VanillaSmartSelect(element, options)`

Creates a new Vanilla Smart Select instance.

**Parameters:**
- `element` (String|HTMLElement) - CSS selector or DOM element
- `options` (Object) - Configuration options (optional)

**Returns:** VanillaSmartSelect instance

**Example:**

```javascript
// With selector
const select = new VanillaSmartSelect('#my-select', {
  placeholder: 'Choose an option',
  allowClear: true
});

// With DOM element
const element = document.getElementById('my-select');
const select = new VanillaSmartSelect(element, {
  multiple: true
});
```

---

## Configuration Options

### Core Options

#### `multiple`
- **Type:** `Boolean`
- **Default:** `false`
- **Description:** Enable multi-select mode

```javascript
new VanillaSmartSelect('#select', {
  multiple: true
});
```

#### `placeholder`
- **Type:** `String`
- **Default:** `'Select an option'`
- **Description:** Placeholder text when no selection

```javascript
new VanillaSmartSelect('#select', {
  placeholder: 'Choose a country...'
});
```

#### `allowClear`
- **Type:** `Boolean`
- **Default:** `false`
- **Description:** Show clear button to remove selection

```javascript
new VanillaSmartSelect('#select', {
  allowClear: true
});
```

#### `disabled`
- **Type:** `Boolean`
- **Default:** `false`
- **Description:** Disable the select

```javascript
new VanillaSmartSelect('#select', {
  disabled: true
});
```

#### `closeOnSelect`
- **Type:** `Boolean`
- **Default:** `true`
- **Description:** Close dropdown after selecting an item (single-select only)

```javascript
new VanillaSmartSelect('#select', {
  closeOnSelect: false
});
```

#### `width`
- **Type:** `String`
- **Default:** `'100%'`
- **Description:** Width of the select container

```javascript
new VanillaSmartSelect('#select', {
  width: '300px'
});
```

#### `data`
- **Type:** `Array<Object>`
- **Default:** `null`
- **Description:** Data source for options (alternative to HTML options)

```javascript
new VanillaSmartSelect('#select', {
  data: [
    { id: 1, text: 'Option 1' },
    { id: 2, text: 'Option 2' },
    { id: 3, text: 'Option 3', disabled: true }
  ]
});
```

### Search Options

#### `searchable`
- **Type:** `Boolean`
- **Default:** `true`
- **Description:** Enable search functionality

```javascript
new VanillaSmartSelect('#select', {
  searchable: false
});
```

#### `searchPlaceholder`
- **Type:** `String`
- **Default:** `'Search...'`
- **Description:** Placeholder text for search input

```javascript
new VanillaSmartSelect('#select', {
  searchPlaceholder: 'Type to search...'
});
```

#### `searchMinimumLength`
- **Type:** `Number`
- **Default:** `0`
- **Description:** Minimum characters before search starts

```javascript
new VanillaSmartSelect('#select', {
  searchMinimumLength: 2
});
```

### Selection Options

#### `maximumSelectionLength`
- **Type:** `Number`
- **Default:** `null`
- **Description:** Maximum number of selections allowed (multi-select only)

```javascript
new VanillaSmartSelect('#select', {
  multiple: true,
  maximumSelectionLength: 3
});
```

### Dropdown Options

#### `dropdownCssClass`
- **Type:** `String`
- **Default:** `''`
- **Description:** Extra CSS class(es) added to the dropdown element (`.vs-dropdown`)

```javascript
new VanillaSmartSelect('#select', {
  dropdownCssClass: 'my-dropdown'
});
```

#### `dropdownParent`
- **Type:** `HTMLElement|String`
- **Default:** `null`
- **Description:** Element (or selector) the dropdown is rendered into. By default it goes into `document.body`, or into the Bootstrap modal that contains the select. The parent must be a positioned element (for example `position: relative`). If the value does not resolve to an element, a warning is logged and the default is used.

```javascript
new VanillaSmartSelect('#select', {
  dropdownParent: '#sidebar'
});
```

### Callback Options

Shorthand for listening to the events. Each callback runs with the instance as `this`.

| Option | Called when | Argument |
|---|---|---|
| `onInit` | the instance is ready | none |
| `onOpen` | the dropdown opened | none |
| `onClose` | the dropdown closed | none |
| `onSelect` | an item was selected | the item |
| `onUnselect` | an item was unselected | the item |
| `onChange` | the value changed (select, unselect or clear) | the new value, as `val()` returns it |
| `onClear` | the selection was cleared | none |

```javascript
new VanillaSmartSelect('#select', {
  onChange(value) {
    console.log('New value:', value, this.getSelected());
  }
});
```

### AJAX Options

#### `ajax`
- **Type:** `Object`
- **Default:** `null`
- **Description:** AJAX configuration for remote data

See [AJAX Configuration](#ajax-configuration) for details.

### Template Options

#### `templateResult`
- **Type:** `Function`
- **Default:** `null`
- **Description:** Custom template for dropdown results

**Parameters:**
- `item` (Object) - Item data

**Returns:** String (HTML) or HTMLElement

```javascript
new VanillaSmartSelect('#select', {
  templateResult: (item) => {
    return `<div><strong>${item.text}</strong></div>`;
  }
});
```

#### `templateSelection`
- **Type:** `Function`
- **Default:** `null`
- **Description:** Custom template for selected item

**Parameters:**
- `item` (Object) - Item data

**Returns:** String (HTML) or HTMLElement

```javascript
new VanillaSmartSelect('#select', {
  templateSelection: (item) => {
    return `🎯 ${item.text}`;
  }
});
```

### Tag Options

#### `tags`
- **Type:** `Boolean`
- **Default:** `false`
- **Description:** Enable tag creation

```javascript
new VanillaSmartSelect('#select', {
  tags: true,
  multiple: true
});
```

#### `createTag`
- **Type:** `Function`
- **Default:** Default implementation
- **Description:** Function to create new tag from input

**Parameters:**
- `params` (Object) - `{ term: String }`

**Returns:** Object (tag data) or null

```javascript
new VanillaSmartSelect('#select', {
  tags: true,
  createTag: (params) => {
    const term = params.term?.trim();
    if (!term) return null;

    // Email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(term)) {
      return null;
    }

    return {
      id: term,
      text: term
    };
  }
});
```

#### `insertTag`
- **Type:** `Function`
- **Default:** Inserts at end
- **Description:** Function to control where tag is inserted

**Parameters:**
- `data` (Array) - Existing results
- `tag` (Object) - New tag to insert

```javascript
new VanillaSmartSelect('#select', {
  tags: true,
  insertTag: (data, tag) => {
    // Insert at beginning
    data.unshift(tag);
  }
});
```

### Internationalization Options

#### `language`
- **Type:** `String|Object`
- **Default:** auto-detected from the browser (`'en'` when no translation matches)
- **Description:** Language code (`'en'`, `'pt-BR'`, `'es'`) or language object

See [Internationalization](#internationalization) for details.

---

## Methods

### Selection Methods

#### `getSelected()`

Get the selected item(s) with their full data.

**Returns:**
- Single select: the selected item (object), or `null` when nothing is selected
- Multiple select: array of selected items (empty when nothing is selected)

**Example:**

```javascript
// Single select
select.getSelected();
// { id: '1', text: 'Option 1' }

// Multiple select
multi.getSelected();
// [{ id: '1', text: 'Option 1' }, { id: '2', text: 'Option 2' }]
```

#### `val(value?)`

Get or set the value.

**Parameters:**
- `value` (String|Number|Array|null) - Optional. ID to select, array of IDs (multiple select), or `null` / `''` to clear

**Returns:**
- Without argument: the selected ID (`null` when nothing is selected), or an array of IDs in a multiple select
- With argument: the instance, for chaining

**Example:**

```javascript
select.val();          // '1'
select.val('2');       // select item 2
select.val(null);      // clear

multi.val();           // ['1', '2']
multi.val(['1', '3']); // replace the selection
```

A selected `<option value="">` counts as "nothing selected": `val()` returns `null`.

#### `select(id)`

Select an item by ID. Disabled items and unknown IDs are ignored.

**Returns:** the instance

```javascript
select.select('2');
```

#### `unselect(id)`

Unselect an item by ID (multiple select only).

**Returns:** the instance

```javascript
multi.unselect('2');
```

#### `clear()`

Clear all selections. Fires `vs:clearing` (cancelable), `vs:clear` and, when something was selected, `vs:change`.

**Returns:** the instance

**Example:**

```javascript
select.clear();
```

### Dropdown Methods

#### `open()`

Open the dropdown.

**Returns:** void

**Example:**

```javascript
select.open();
```

#### `close(options?)`

Close the dropdown.

**Parameters:**

- `options` (Object, optional):
  - `focus` (boolean, default `true`) - Whether to return focus to the selection element after closing. Pass `false` when focus is intentionally moving elsewhere (e.g. Tab navigation), so closing doesn't steal it back.

**Returns:** void

**Example:**

```javascript
select.close();

// Close without pulling focus back to the select
select.close({ focus: false });
```

#### `toggle()`

Toggle dropdown open/close state.

**Returns:** void

**Example:**

```javascript
select.toggle();
```

#### `isOpen()`

Check if dropdown is open.

**Returns:** Boolean

**Example:**

```javascript
if (select.isOpen()) {
  console.log('Dropdown is open');
}
```

### State Methods

#### `enable()`

Enable the select.

**Returns:** void

**Example:**

```javascript
select.enable();
```

#### `disable()`

Disable the select.

**Returns:** void

**Example:**

```javascript
select.disable();
```

#### `isDisabled`

Property (not a method): whether the select is disabled.

**Type:** Boolean

**Example:**

```javascript
if (select.isDisabled) {
  console.log('Select is disabled');
}
```

### Data Methods

#### `data(data?)`

Get or replace the list of items.

**Parameters:**
- `data` (Array) - Optional. New data array

**Returns:** the array of items without argument; the instance with argument

**Example:**

```javascript
const allData = select.data();

select.data([
  { id: 1, text: 'New Option 1' },
  { id: 2, text: 'New Option 2' }
]);
```

#### `addOption(item)`

Add one item to the list. With `selected: true` the item is also selected.

**Parameters:**
- `item` (Object) - `{ id, text, disabled?, selected?, ...custom }`

**Returns:** the instance

**Example:**

```javascript
select.addOption({ id: 4, text: 'New Option' });
```

The original `<select>` is not changed by `addOption()`. See [Form submission](#form-submission).

#### `removeOption(id)`

Remove an item from the list. If it is selected it is unselected first (`vs:unselect` and `vs:change` are fired), and its `<option>` is removed from the original `<select>`.

**Returns:** the instance

```javascript
select.removeOption(4);
```

#### `refresh()`

Re-read the options and the selection from the original `<select>`. Call it after changing the select directly, without going through the component. Fires no event.

**Returns:** the instance

```javascript
const element = document.querySelector('#select');
element.add(new Option('Delta', 'd'));
element.value = 'd';

select.refresh();
```

You do not need `refresh()` in two cases, which the component follows by itself:

- `form.reset()` on the form that contains the select
- a value set on the select followed by a native `change` event:
  `element.value = 'b'; element.dispatchEvent(new Event('change', { bubbles: true }));`

#### `updateLanguage(language)`

Change the language of an existing instance.

**Parameters:**
- `language` (String|Object) - Language code or language object

```javascript
select.updateLanguage('pt-BR');
```

### Event Methods

#### `on(event, handler)`

Attach event listener.

**Parameters:**
- `event` (String) - Event name
- `handler` (Function) - Event handler function

**Returns:** void

**Example:**

```javascript
select.on('vs:select', (event) => {
  console.log('Selected:', event.detail.data);
});
```

#### `off(event, handler)`

Remove event listener.

**Parameters:**
- `event` (String) - Event name
- `handler` (Function) - Event handler function to remove

**Returns:** void

**Example:**

```javascript
const handler = (e) => console.log(e);
select.on('vs:select', handler);
select.off('vs:select', handler);
```

#### `emit(event, data)`

Emit custom event.

**Parameters:**
- `event` (String) - Event name
- `data` (Object) - Event data

**Returns:** void

**Example:**

```javascript
select.emit('custom:event', { myData: 'value' });
```

### Lifecycle Methods

#### `destroy()`

Destroy the instance and cleanup.

**Returns:** void

**Example:**

```javascript
select.destroy();
```

---

## Events

All events are prefixed with `vs:` and can be listened to using native `addEventListener` or the `on()` method.

### Core Events

#### `vs:open`

Fired when dropdown opens.

**Detail:** `{}`

```javascript
element.addEventListener('vs:open', (e) => {
  console.log('Dropdown opened');
});
```

#### `vs:close`

Fired when dropdown closes.

**Detail:** `{}`

```javascript
element.addEventListener('vs:close', (e) => {
  console.log('Dropdown closed');
});
```

#### `vs:select`

Fired when an item is selected.

**Detail:** `{ data: Object }` - Selected item

```javascript
element.addEventListener('vs:select', (e) => {
  console.log('Selected item:', e.detail.data);
});
```

#### `vs:unselect`

Fired when an item is unselected (multi-select).

**Detail:** `{ data: Object }` - Unselected item

```javascript
element.addEventListener('vs:unselect', (e) => {
  console.log('Unselected item:', e.detail.data);
});
```

#### `vs:change`

Fired when selection changes.

**Detail:** `{ selected: Array }` - All selected items

```javascript
element.addEventListener('vs:change', (e) => {
  console.log('Selection changed:', e.detail.selected);
});
```

#### `vs:clear`

Fired when selection is cleared with `clear()` or the clear button. It is followed by `vs:change` when something was selected.

**Detail:** `null`

```javascript
element.addEventListener('vs:clear', (e) => {
  console.log('Selection cleared');
});
```

### Search Events

#### `vs:query`

Fired when search term changes.

**Detail:** `{ term: String }` - Search term

```javascript
element.addEventListener('vs:query', (e) => {
  console.log('Search term:', e.detail.term);
});
```

#### `vs:results`

Fired when results are updated.

**Detail:** `{ results: Array }` - Filtered results

```javascript
element.addEventListener('vs:results', (e) => {
  console.log('Results count:', e.detail.results.length);
});
```

### AJAX Events

#### `vs:ajaxLoading`

Fired when AJAX request starts.

**Detail:** `{ params: Object }` - Request parameters

```javascript
element.addEventListener('vs:ajaxLoading', (e) => {
  console.log('Loading page:', e.detail.params.page);
});
```

#### `vs:ajaxSuccess`

Fired when AJAX request succeeds.

**Detail:** `{ results: Object, params: Object }` - Results and parameters

```javascript
element.addEventListener('vs:ajaxSuccess', (e) => {
  console.log('Loaded:', e.detail.results.results.length, 'items');
});
```

#### `vs:ajaxError`

Fired when AJAX request fails.

**Detail:** `{ error: Error, params: Object }` - Error and parameters

```javascript
element.addEventListener('vs:ajaxError', (e) => {
  console.error('AJAX error:', e.detail.error);
});
```

### Selection Limit Events

#### `vs:selectionLimitReached`

Fired when selection limit is reached.

**Detail:** `{ maximum: Number, message: String }`

```javascript
element.addEventListener('vs:selectionLimitReached', (e) => {
  alert(e.detail.message);
});
```

### Preventable Events

These events fire before the action. Calling `e.preventDefault()` cancels it, and the events that would follow are not fired.

| Event | Fires before | Detail |
|---|---|---|
| `vs:opening` | the dropdown opens | `null` |
| `vs:closing` | the dropdown closes | `null` |
| `vs:selecting` | an item is selected | `{ data: Object }` |
| `vs:unselecting` | an item is unselected | `{ data: Object }` |
| `vs:clearing` | the selection is cleared | `{}` |

```javascript
element.addEventListener('vs:selecting', (e) => {
  if (e.detail.data.id === 'locked') {
    e.preventDefault(); // the item is not selected
  }
});
```

Notes:

- Replacing the value of a single select fires `vs:selecting` for the new item, not `vs:unselecting` for the previous one.
- `removeOption()` unselects without firing `vs:unselecting`.

---

## Data Format

### Item Object

Basic structure for data items:

```javascript
{
  id: String|Number,        // Required: Unique identifier
  text: String,             // Required: Display text
  disabled: Boolean,        // Optional: Disable this item
  selected: Boolean,        // Optional: Pre-select this item
  [custom]: Any            // Optional: Custom properties
}
```

`selected: true` is honored for items of the `data` option and for `addOption()`. In a single select the last item marked wins. Items in AJAX responses are not selected automatically.

**Example:**

```javascript
{
  id: 'us',
  text: 'United States',
  flag: '🇺🇸',
  population: 331000000,
  disabled: false,
  selected: true
}
```

### Optgroup Object

Structure for grouped options:

```javascript
{
  text: String,             // Required: Group label
  children: Array<Item>     // Required: Child items
}
```

**Example:**

```javascript
{
  text: 'North America',
  children: [
    { id: 'us', text: 'United States' },
    { id: 'ca', text: 'Canada' },
    { id: 'mx', text: 'Mexico' }
  ]
}
```

### Form submission

The original `<select>` always holds the value the component shows, so it is submitted with the form and checked by HTML5 validation (`required`).

Items that do not come from an `<option>` in your HTML (the `data` option, AJAX results, tags, `addOption()`) have no element to mark as selected. For those, the component adds an option to the `<select>` **when the item is selected** and removes it when the item is unselected:

```html
<!-- new VanillaSmartSelect('#city', { data: [{ id: 2, text: 'Rio' }] }), after select(2) -->
<select id="city" name="city">
  <option value="2" data-vs-generated="item">Rio</option>
</select>
```

What you can rely on:

- Your own `<option>` elements are never added, removed or reordered (except by `removeOption()`).
- Nothing is added while nothing is selected.
- Generated options carry the `data-vs-generated` attribute, so code that walks `select.options` can skip them.
- `destroy()` keeps the options that hold a selected item, so the select keeps its value.
- Clearing a single select that has no empty option inserts `<option value="" data-vs-generated="empty">`, because a single `<select>` cannot be empty without one. It is removed when a value is selected again and on `destroy()`.
- `multiple: true` on a `<select>` without the `multiple` attribute sets the attribute, and `destroy()` restores it.

---

## AJAX Configuration

Complete AJAX configuration options:

```javascript
{
  ajax: {
    // Required: API endpoint URL
    url: String,

    // Optional: Delay before sending request (debounce)
    // Default: 250ms
    delay: Number,

    // Optional: Transform search parameters
    // Default: { term, page }
    data: (params) => Object,

    // Optional: Custom fetch function
    // Default: fetch with AbortController
    transport: (params, config) => Promise,

    // Optional: Transform API response
    // Default: identity function
    processResults: (data, params) => {
      results: Array,
      pagination: { more: Boolean }
    }
  }
}
```

### AJAX Examples

#### Basic Configuration

```javascript
new VanillaSmartSelect('#select', {
  ajax: {
    url: 'https://api.example.com/search',
    delay: 300
  }
});
```

#### Custom Data Parameters

```javascript
new VanillaSmartSelect('#select', {
  ajax: {
    url: 'https://api.github.com/search/repositories',
    data: (params) => ({
      q: params.term || 'javascript',
      page: params.page || 1,
      per_page: 10,
      sort: 'stars'
    })
  }
});
```

#### Custom Transport

```javascript
new VanillaSmartSelect('#select', {
  ajax: {
    url: 'https://api.example.com',
    transport: (params, config) => {
      const url = `${config.url}/${params.term}`;
      const abortController = new AbortController();

      const promise = fetch(url, {
        signal: abortController.signal,
        headers: {
          'Authorization': 'Bearer TOKEN'
        }
      }).then(r => r.json());

      promise.abort = () => abortController.abort();
      return promise;
    }
  }
});
```

#### Process Results

```javascript
new VanillaSmartSelect('#select', {
  ajax: {
    url: 'https://api.example.com/users',
    processResults: (data, params) => {
      return {
        results: data.items.map(user => ({
          id: user.id,
          text: user.name,
          email: user.email,
          avatar: user.avatar_url
        })),
        pagination: {
          more: data.total > (params.page * 10)
        }
      };
    }
  }
});
```

#### Complete Example

```javascript
new VanillaSmartSelect('#select', {
  ajax: {
    url: 'https://api.github.com/search/users',
    delay: 400,
    data: (params) => ({
      q: params.term || 'john',
      page: params.page || 1,
      per_page: 15
    }),
    processResults: (data, params) => ({
      results: data.items.map(user => ({
        id: user.id,
        text: user.login,
        avatar: user.avatar_url,
        url: user.html_url
      })),
      pagination: {
        more: data.items.length >= 15
      }
    })
  },
  templateResult: (item) => {
    const div = document.createElement('div');
    div.innerHTML = `
      <img src="${item.avatar}" style="width: 32px; border-radius: 50%;" />
      <span>${item.text}</span>
    `;
    return div;
  }
});
```

---

## Template Functions

### templateResult

Customize how items appear in the dropdown results list.

**Signature:**
```javascript
(item: Object) => String|HTMLElement
```

**Parameters:**
- `item` - Item data object (includes all custom properties)

**Returns:** HTML string or DOM element

**Examples:**

```javascript
// Simple HTML string
templateResult: (item) => {
  return `<div class="custom-item">${item.text}</div>`;
}

// DOM element
templateResult: (item) => {
  const div = document.createElement('div');
  div.className = 'custom-item';
  div.textContent = item.text;
  return div;
}

// Rich content
templateResult: (item) => {
  return `
    <div class="user-item">
      <img src="${item.avatar}" alt="${item.text}" />
      <div>
        <strong>${item.text}</strong>
        <small>${item.email}</small>
      </div>
    </div>
  `;
}

// Conditional rendering
templateResult: (item) => {
  if (item._isTag) {
    return `<div class="create-tag">+ Create "${item.text}"</div>`;
  }
  return `<div>${item.text}</div>`;
}
```

### templateSelection

Customize how selected item appears in the selection container.

**Signature:**
```javascript
(item: Object) => String|HTMLElement
```

**Parameters:**
- `item` - Selected item data object

**Returns:** HTML string or DOM element

**Examples:**

```javascript
// Simple text
templateSelection: (item) => {
  return item.text;
}

// With icon
templateSelection: (item) => {
  return `${item.flag} ${item.text}`;
}

// Custom HTML
templateSelection: (item) => {
  return `<strong>${item.text}</strong> (${item.code})`;
}

// DOM element
templateSelection: (item) => {
  const span = document.createElement('span');
  span.innerHTML = `<img src="${item.icon}" /> ${item.text}`;
  return span;
}
```

---

## Internationalization

### Built-in Languages

- `'en'` - English
- `'pt-BR'` - Brazilian Portuguese (`'pt'` also resolves to it)
- `'es'` - Spanish

Without the `language` option, the language is detected from the browser and falls back to English.

### Using a Built-in Language

```javascript
new VanillaSmartSelect('#select', {
  language: 'pt-BR'
});
```

The language objects are also available:

```javascript
// With a bundler
import { getLanguage } from 'vanilla-smart-select';

// With the <script> build
const ptBR = VanillaSmartSelect.getLanguage('pt-BR');
```

### Language Object Structure

```javascript
{
  noResults: String,
  searching: String,
  searchPlaceholder: String,
  inputTooShort: Function,     // ({ minimum, input }) => String
  inputTooLong: Function,      // ({ excess }) => String
  maximumSelected: Function,   // ({ maximum }) => String
  loading: String,
  loadingMore: String,
  errorLoading: String,
  createNewTag: Function,      // ({ term }) => String
  tagAdded: Function,          // ({ text }) => String
  loadMore: String,
  searchLabel: String,
  clearSelection: String,
  removeItem: Function,        // ({ text }) => String
  selectOptions: String,
  noResultsAvailable: String,
  resultsAvailable: { one: String, other: Function },  // ({ count }) => String
  selected: Function
}
```

### Custom Language Object

An object passed as `language` is merged over the default language, so you only need the keys you want to change:

```javascript
new VanillaSmartSelect('#select', {
  language: {
    noResults: 'Nada por aquí',
    searchPlaceholder: 'Escribe para buscar...',
    maximumSelected: (args) => `Solo puedes seleccionar ${args.maximum} elementos`
  }
});
```

---

## Advanced Usage

### Programmatic Control

```javascript
const select = new VanillaSmartSelect('#select', {
  data: [
    { id: 1, text: 'Option 1' },
    { id: 2, text: 'Option 2' },
    { id: 3, text: 'Option 3' }
  ]
});

// Open dropdown
document.getElementById('btn-open').addEventListener('click', () => {
  select.open();
});

// Select item
document.getElementById('btn-select').addEventListener('click', () => {
  select.val('2');
});

// Get selection
document.getElementById('btn-get').addEventListener('click', () => {
  const selected = select.getSelected();
  console.log(selected);
});

// Clear selection
document.getElementById('btn-clear').addEventListener('click', () => {
  select.clear();
});
```

### Dynamic Data Update

```javascript
const select = new VanillaSmartSelect('#select');

// Fetch data and update
async function loadData() {
  const response = await fetch('https://api.example.com/data');
  const data = await response.json();

  select.data(data.map(item => ({
    id: item.id,
    text: item.name
  })));
}

loadData();
```

### Multiple Instances

```javascript
// Create multiple independent instances
const select1 = new VanillaSmartSelect('#select1', {
  placeholder: 'Select country'
});

const select2 = new VanillaSmartSelect('#select2', {
  placeholder: 'Select city',
  disabled: true
});

// Enable city select when country is selected
select1.on('vs:select', (e) => {
  select2.enable();
  // Load cities for selected country
  loadCities(e.detail.data.id);
});
```

---

For more examples, see the [examples](./examples) directory.
