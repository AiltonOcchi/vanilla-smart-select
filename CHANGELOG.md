# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-29

### Fixed

- Arrow-key navigation no longer freezes the page when every item in the list is disabled. The loop that skips disabled items is now bounded by the number of items.
- Disabled items can no longer be selected by hovering them and pressing <kbd>Enter</kbd>. Hovering a disabled item does not highlight it, and <kbd>Enter</kbd> ignores a highlighted item that is disabled.
- Options inside `<optgroup disabled>` are now rendered as disabled and cannot be selected.
- The item highlighted when the list is (re)rendered is now the first enabled one in display order. Previously, with a group listed before standalone options, a disabled item could be highlighted instead.
- A `<select disabled>` is now rendered as disabled from the start (`vs-container--disabled`, `aria-disabled="true"`, not focusable) instead of only after `disable()` is called, and the "✕" buttons that remove a choice or clear the selection no longer work while it is disabled.
- The `disabled: true` option now actually disables the component and the underlying `<select>`. Before, it was only honored when the `<select>` itself had the `disabled` attribute.
- Typing in the search box and pressing <kbd>Enter</kbd> before the search delay elapsed (250 ms by default) selected the item that was highlighted *before* typing. <kbd>Enter</kbd> now runs the pending search first and selects its first match. With AJAX, where results arrive later, it sends the request right away and selects nothing.
- Closing the dropdown (<kbd>Esc</kbd>, <kbd>Tab</kbd>, `close()`) or selecting an item in a multiple select while a search was still waiting for the delay no longer leaves the list filtered by a term that is no longer in the search box.
- Items whose `text` is a number (e.g. `{ id: 1, text: 2024 }`) are now rendered and searchable. Previously they showed up as empty rows and searching logged a `TypeError`. `text` is always exposed as a string in the item objects.
- AJAX: reopening the dropdown after loading more pages (infinite scroll) no longer shows only the last page loaded. Every search that is not a "load more" starts from page 1 again, and reopening searches for the (empty) term shown in the search box instead of the term typed before closing.
- AJAX: selecting or unselecting an item no longer sends an extra request. In a multiple select with an empty search box, the pages already loaded stay in place after each selection.
- AJAX: the highlighted item is kept when another page is appended, so keyboard navigation continues from where it was instead of jumping back to the top.
- AJAX: a page that fails to load during infinite scroll can be retried by scrolling again. Previously pagination stopped until the search term changed.
- AJAX: when a search fails, the "results could not be loaded" message is now actually visible. It used to be replaced immediately by "no results found". It stays until the next search; after a failed "load more" it still disappears after 5 seconds.
- AJAX: pressing <kbd>Enter</kbd> while a search is still waiting for its response no longer selects an item from the previous search.
- AJAX: a custom `transport` that returns a plain promise, without an `abort()` method, no longer breaks. Before, a second search started while the first was pending (and `destroy()` with a pending request) threw `abort is not a function`.
- AJAX: starting a third search now aborts the second one. The reference to the request in flight was lost when an earlier, aborted request settled.
- The selected item is now marked in the results list (`aria-selected="true"`, which the default theme styles with a light background). The attribute used to reflect only the state the option had when it was loaded, so selecting, unselecting or clearing never updated it.
- With `tags: true`, clicking the "create tag" row now creates and selects the tag. Previously only <kbd>Enter</kbd> worked; the click did nothing.
- Accessibility: the rendered combobox now has an accessible name. It takes it from the `ariaLabel` option, from the `aria-labelledby` / `aria-label` of the original `<select>`, or from its `<label>` elements, and its description from the `ariaDescribedBy` option or the select's `aria-describedby`. The `ariaLabel` and `ariaDescribedBy` options were documented but had no effect.
- Clicking the `<label>` of an enhanced select now focuses the component, as it does for a native select.
- Importing the package where there is no `navigator` (server-side rendering on Node 18 / 20) no longer throws `navigator is not defined`. Language detection falls back to English there.
- A failed initialization leaves the element untouched. Invalid options, a non-`<select>` element or a `<select>` without a parent are now rejected before anything is changed; before, the element could keep a `data-vs-initializing` attribute and a half-built instance, and invalid options passed when re-initializing destroyed the instance that was working.
- Initializing on a `<select>` that has no parent element now throws a descriptive error instead of `Cannot read properties of null`.
- `instance.once(event, handler)` handlers can now be removed with `instance.off(event, handler)`, and are removed even if the handler throws.
- Documentation: the import examples used `vanilla-smart-select/i18n` and `vanilla-smart-select/dist/vanilla-smart-select.min.css`, which the package does not export. They now use `vanilla-smart-select` and `vanilla-smart-select/style.css`.
- Items that do not come from an `<option>` in the HTML (the `data` option, AJAX results, tags, `addOption()`) are now submitted with the form and seen by HTML5 validation (`required`). The component adds an `<option data-vs-generated>` to the original `<select>` for each **selected** item that has none, and removes it when the item is unselected. Your own `<option>` elements are never added, removed or reordered, and nothing is added while nothing is selected.
- `selected: true` on an item of the `data` option, or passed to `addOption()`, now selects the item, as documented. In a single select the last flagged item wins, as in HTML.
- Clearing a single select that has no empty option no longer leaves the first option selected in the underlying `<select>` (which submitted a value the user had cleared and satisfied `required`). An empty `<option data-vs-generated="empty">` is inserted when the selection is cleared, and removed when a value is selected again or on `destroy()`.
- `multiple: true` on a `<select>` without the `multiple` attribute now sets `multiple` on the element, so every selected value is submitted instead of only the last. `destroy()` restores it.
- `removeOption()` on a selected item now unselects it (firing `vs:unselect` and `vs:change`) and removes its `<option>` from the `<select>`. Before, the item stayed selected and kept being submitted.
- `addOption()` no longer modifies an array previously returned by `data()`.
- `data(array)` now updates the results list. It replaced the data but the list kept showing the previous items.
- The stylesheet now styles everything the library renders. Some rules lived only in source files that were never part of the build, so in the published CSS the AJAX error and loading messages were unstyled text, the invalid state (`vs-container--invalid`, set by HTML5 validation) did not change the border, the arrow moved to the left edge when the select had neither a selection nor a placeholder, and the screen-reader live region took part in the page layout.
- Clicking another field while the dropdown is open no longer pulls focus back to the select. The dropdown closes and focus stays on the field that was clicked.
- Inside a scrolled parent (a Bootstrap `.modal`, a `role="dialog"` element or a `dropdownParent`), the dropdown is now positioned next to the select. The scroll offset and the border of the parent were ignored.
- A select inside a native `<dialog>` now renders its dropdown inside the dialog. With `showModal()` the dropdown used to be appended to `<body>`, behind the dialog and not clickable.
- The ids used for `aria-activedescendant` are now unique per instance (`vs-<random>-result-N`). They were `vs-result-N` for every select, so two selects on a page could share an id.
- `instance.off('vs:opening')` and `instance.off('vs:closing')` (removing every listener) no longer stop the dropdown from opening or closing.

### Changed

- `clear()` now fires `vs:change` after `vs:clear` when something was selected, like `select()` and `unselect()` do. Handlers of `vs:change` that also handled `vs:clear` to catch this case will now run for both.
- A selected `<option value="">` is no longer treated as a selection: `val()` and `getSelected()` return `null` (they returned `""` and the option's data), and the clear button is not shown for it. In a single select without the `placeholder` option, the text of that option is displayed as the placeholder, so `<option value="">Choose...</option>` keeps showing "Choose...". The `<select>` itself is not changed and still submits `""`.
- The results list follows the order of the HTML. Standalone options written before or between `<optgroup>` elements used to be listed after every group.
- Documentation: API.md described methods and options that never existed (`setSelected`, `isDisabled()`, `getData`, `setData`, `addData`, option `search`). It now documents the real API (`val`, `select`, `unselect`, `data`, `addOption`, `removeOption`, `refresh`, the `isDisabled` property, option `searchable`). The announced bundle size was updated to the measured ~76 KB minified / ~20 KB gzipped for the browser build with styles. `dropdownAutoWidth` and `debug` were removed from the documented options: they were never implemented.
- The listeners on `document` (click) and `window` (resize, scroll) are registered only while a dropdown is open, instead of three per instance for the whole lifetime of the page.

### Added

- `refresh()`: re-reads the options and the selection from the original `<select>` after you change it directly (options added or removed, value set without an event). Fires no event.
- The component now follows `form.reset()`: it goes back to the initial selection together with the native `<select>`.
- The component now follows a value set on the `<select>` by outside code that then dispatches a native `change` event (`select.value = 'b'; select.dispatchEvent(new Event('change', { bubbles: true }))`). No `vs:*` event is fired for it.
- `onChange(value)`, `onSelect(item)` and `onUnselect(item)` callback options, called with the instance as `this`. They were documented but never called.
- `vs:selecting` and `vs:unselecting` events, fired before an item is selected or unselected. Calling `preventDefault()` cancels the action. They were documented but never fired.
- `vs:query` and `vs:results` are now also dispatched as DOM events on the `<select>`, as documented. Before, they only reached `instance.on(...)`.
- `dropdownCssClass` option: extra CSS class(es) for the dropdown element.
- `dropdownParent` option: an element or a selector where the dropdown is rendered. The parent must be a positioned element (`position: relative`, for example).
- Browser build (`<script>` tag): the named exports are now reachable from the global class, e.g. `VanillaSmartSelect.getLanguage('pt-BR')`, `VanillaSmartSelect.EVENTS`, `VanillaSmartSelect.i18n`. Before, only the class itself was exposed and there was no way to pick a language manually.
- The `language` option and `updateLanguage()` accept a locale code (`language: 'pt-BR'`) in addition to a language object.
- `package.json` exports `./dist/*`, so `import 'vanilla-smart-select/dist/vanilla-smart-select.min.css'` (the path older versions of the README instructed) resolves again. `vanilla-smart-select/style.css` remains the recommended path.
- TypeScript definitions (`types/index.d.ts`), declared through `types` in `package.json`. They cover the class, the options, the item shapes, the constants, the i18n helpers and the `vs:*` DOM events (so `event.detail` is typed in `addEventListener`). No `@types` package is needed.

## [1.0.6] - 2026-08-15

### Fixed

- With `searchable: false`, pressing <kbd>Enter</kbd> or <kbd>Space</kbd> on the open dropdown now selects the highlighted item (closing the dropdown and firing `change`), instead of just closing without selecting. Keyboard-only selection on non-searchable selects was previously impossible. (#9)
- With `searchable: false`, pressing <kbd>Tab</kbd> while the dropdown is open now closes it before focus moves to the next field. Previously the dropdown stayed open, so tabbing through a form left multiple dropdown panels floating over the page. (#8)
- Destroying an instance right after an interaction no longer throws a `TypeError` from a pending screen reader announcement — the announcement timer is now cancelled on `destroy()`.

### Added

- `close()` accepts an optional `{ focus: false }` to close the dropdown without returning focus to the selection element (used internally by the Tab fix; useful for integrators moving focus programmatically).

### Changed

- With `searchable: true`, pressing <kbd>Tab</kbd> in the search input no longer traps focus inside the dropdown. Tab now closes the dropdown and lets focus move on to the next form field, matching the WAI-ARIA combobox pattern and the native `<select>`. Tab does **not** commit the highlighted item — <kbd>Enter</kbd> remains the commit key and <kbd>Esc</kbd> the cancel key, consistent with the non-searchable behavior.

## [1.0.5] - 2026-04-26

### Fixed

- Selecting an item via the API when data uses numeric IDs (e.g. `data: [{ id: 1, ... }]`) now correctly marks the underlying `<option selected>`. Previously the type mismatch between numeric IDs and the always-string `option.value` left the native `<select>` out of sync, causing form submissions to drop the value silently and `checkValidity()` to fail on `required` fields even when an item was selected.
- The "✕" remove button on multi-select choices now works when items have numeric IDs. Before the fix, clicking it did nothing (the click was caught but the lookup failed silently).
- `unselect(id)` and `removeOption(id)` are type-safe across the public API: passing a string id to remove a numeric-id item (or vice versa) now works as expected.
- Infinite scroll (`loadMore`) no longer fires duplicate page requests on slow APIs. The gate that prevents concurrent page fetches is released when the request actually finishes (on success, on error, or when superseded by a newer search) instead of after a fixed 500 ms timer that was racing the response.
- AJAX errors during `loadMore` no longer leave the "Loading more…" spinner visible until a timer expires — it now disappears as soon as the request settles.
- AJAX errors during `loadMore` no longer wipe previously loaded pages from the dropdown. The error handler is now scoped: only first-page failures clear the list; subsequent-page failures keep the accumulated results in place so a transient error doesn't blow away what the user already saw.
- Re-initializing on the same `<select>` element (the init → destroy → init pattern common in SPAs) no longer leaks a native `invalid` event listener per cycle. Previously every cycle stacked another handler on the underlying element, which mostly operated on stale state.
- `clear()` on the internal results list now resets state correctly. A duplicate method definition was overriding the proper implementation and leaving `flatResults` stale, breaking the "input too short" hint flow.
- AJAX errors are now logged via `console.error` instead of being swallowed silently, making server failures and misconfigurations easier to debug.

### Changed

- The `escapeMarkup` option is now actually consumed when a `templateResult` or `templateSelection` returns a string. The default remains identity (`(markup) => markup`) for v1.x compatibility, so existing code is unaffected; integrators that need real HTML escaping can now supply their own function and have it applied before `innerHTML`. Templates that return an `HTMLElement` continue to bypass `escapeMarkup` (the `appendChild` path is untouched). Note: **v2.0 will switch the default to a real HTML-escape function** — a planned breaking change.
- Internal cleanup: removed dead code paths surfaced by the new lint setup and by the recent fixes (notably an `option.value || option.text` fallback in the underlying-select sync that became unreachable per HTML spec, and an internal pagination timer obsoleted by the `loadMore` rewrite). No behavior change for consumers.

[Unreleased]: https://github.com/AiltonOcchi/vanilla-smart-select/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/AiltonOcchi/vanilla-smart-select/compare/v1.0.6...v1.1.0
[1.0.6]: https://github.com/AiltonOcchi/vanilla-smart-select/compare/v1.0.5...v1.0.6
[1.0.5]: https://github.com/AiltonOcchi/vanilla-smart-select/compare/v1.0.4...v1.0.5
