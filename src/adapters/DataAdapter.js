/**
 * DataAdapter - Manages data source and selection state
 * Handles data normalization, querying, and selection tracking
 */

import BaseAdapter from "./BaseAdapter.js";
import { EVENTS } from "../constants/events.js";
import { createElement, removeElement } from "../utils/dom.js";

// Marks <option> elements the component added to the original select, so
// they can be told apart from the integrator's own options.
const GENERATED_ATTR = "data-vs-generated";
// Holds a selected item that had no <option> (data, AJAX, tags).
const GENERATED_ITEM = "item";
// Empty option that lets a single select hold "nothing selected".
const GENERATED_EMPTY = "empty";

class DataAdapter extends BaseAdapter {
  constructor(instance, options) {
    super(instance, options);

    this.data = [];
    this.selection = [];
  }

  /**
   * Initialize data from element or options
   */
  init() {
    // Load data from options or element
    const optionsData = this.options.get("data");

    if (optionsData && Array.isArray(optionsData)) {
      this.setData(optionsData);
    } else {
      // Load from <option> elements
      this.loadFromElement();
    }

    // Load initial selection
    this.loadInitialSelection();
    this._applySelectedFlags();

    // Only touches the select when a selected item has no <option> yet, so
    // a select whose options already hold the selection is left as it is.
    if (this.selection.some((item) => !this._findOption(item.id))) {
      this._syncElement();
    }
  }

  /**
   * Load data from <option> elements
   */
  loadFromElement() {
    const data = [];
    let groupIndex = 0;

    // Walk the children in document order, so options and optgroups show
    // up in the list in the order they have in the HTML.
    Array.from(this.$element.children).forEach((child) => {
      if (child.tagName === "OPTGROUP") {
        const group = {
          id: `group-${groupIndex}-${child.label}`,
          text: child.label,
          children: [],
        };
        groupIndex++;

        child.querySelectorAll("option").forEach((option) => {
          const normalized = this._normalizeOption(option);
          // Skip empty placeholder options
          if (!this._isPlaceholder(normalized)) {
            group.children.push(normalized);
          }
        });

        // Only add group if it has children
        if (group.children.length > 0) {
          data.push(group);
        }
      } else if (
        child.tagName === "OPTION" &&
        !child.hasAttribute(GENERATED_ATTR)
      ) {
        // Options the component generated hold a selection; they are not
        // part of the integrator's list.
        const normalized = this._normalizeOption(child);
        // Skip empty placeholder options
        if (!this._isPlaceholder(normalized)) {
          data.push(normalized);
        }
      }
    });

    this.data = data;
  }

  /**
   * Normalize an option element to data format
   * @param {HTMLOptionElement} option - Option element
   * @returns {Object} Normalized data object
   */
  _normalizeOption(option) {
    // Use value if present, otherwise use text as fallback
    // But preserve empty string values (for placeholder detection)
    const value = option.value;
    const id =
      value !== "" && value != null ? value : value === "" ? "" : option.text;

    // option.disabled only reflects the option's own attribute; an option
    // inside <optgroup disabled> is disabled as well.
    const group = option.parentElement;
    const inDisabledGroup =
      !!group && group.tagName === "OPTGROUP" && group.disabled;

    return {
      id: id,
      text: option.text,
      disabled: option.disabled || inDisabledGroup,
      selected: option.selected,
      element: option,
      _isEmptyValue: value === "", // Mark for placeholder detection
    };
  }

  /**
   * Check if an item is a placeholder
   * @param {Object} item - Normalized item
   * @returns {boolean} True if placeholder
   * @private
   */
  _isPlaceholder(item) {
    // Consider it a placeholder if it has an empty value attribute
    // This catches <option value="">Placeholder</option> patterns
    // Note: Using explicit checks to allow id=0 (which is a valid ID)
    return (
      item._isEmptyValue === true ||
      item.id === undefined ||
      item.id === null ||
      item.id === ""
    );
  }

  /**
   * Load initial selection from element
   */
  loadInitialSelection() {
    const previous = this.selection;
    const selectedOptions = this.$element.querySelectorAll("option:checked");
    this.selection = Array.from(selectedOptions)
      .map((opt) => this._normalizeOption(opt))
      // An empty-value option is the native way to say "nothing selected"
      .filter((item) => !this._isPlaceholder(item))
      // Prefer the known item (keeps its id type and custom fields): from
      // the data, or one already selected (AJAX results, tags)
      .map(
        (item) =>
          this._findItem(item.id) ||
          previous.find((known) => String(known.id) === String(item.id)) ||
          item,
      );
  }

  /**
   * Whether the selection is what the select currently holds
   * @returns {boolean} True when they match
   */
  matchesElement() {
    const checked = Array.from(this.$element.querySelectorAll("option:checked"))
      .map((option) => option.value)
      .filter((value) => value !== "");
    const selected = this.selection.map((item) => String(item.id));

    return (
      checked.length === selected.length &&
      checked.every((value) => selected.includes(value))
    );
  }

  /**
   * Re-read the selection from the select. Fires no event.
   */
  refreshSelection() {
    this.loadInitialSelection();
    this._syncElement();
  }

  /**
   * Re-read options and selection from the select. Fires no event.
   * @param {boolean} [afterReset] - The form was reset: go back to the
   *   initial state
   */
  refresh(afterReset = false) {
    if (afterReset) {
      // Generated options are never part of the initial state. With them
      // gone the browser settles on what a plain select shows after reset.
      Array.from(this.$element.options).forEach((option) => {
        if (option.hasAttribute(GENERATED_ATTR)) {
          removeElement(option);
        }
      });
    }

    if (!Array.isArray(this.options.get("data"))) {
      // Items added with addOption() have no <option> to be re-read from
      const added = this.data.filter((item) =>
        item.children
          ? item.children.every((child) => !child.element)
          : !item.element,
      );
      this.loadFromElement();
      this.data = this.data.concat(added);
    }

    this.loadInitialSelection();
    if (afterReset) {
      this._applySelectedFlags();
    }
    this._syncElement();
  }

  /**
   * Select the data items flagged with `selected: true` that the select
   * does not already hold. Silent: this is initial state, not a change.
   * @private
   */
  _applySelectedFlags() {
    if (!Array.isArray(this.options.get("data"))) {
      return;
    }

    const isMultiple = this.options.get("multiple");
    const flagged = [];
    const collect = (items) => {
      items.forEach((item) => {
        if (item.children) {
          collect(item.children);
        } else if (item.selected && !item.disabled) {
          flagged.push(item);
        }
      });
    };
    collect(this.data);

    if (flagged.length === 0) {
      return;
    }

    if (!isMultiple) {
      // As in HTML, the last option marked as selected wins
      this.selection = [flagged[flagged.length - 1]];
      return;
    }

    flagged.forEach((item) => {
      if (!this.isSelected(item.id)) {
        this.selection.push(item);
      }
    });
  }

  /**
   * Find a data item by id (searches inside groups)
   * @param {string|number} id - Item id
   * @param {Array} [items] - Items to search
   * @returns {Object|null} The item, or null
   * @private
   */
  _findItem(id, items = this.data) {
    for (const item of items) {
      if (item.children) {
        const found = this._findItem(id, item.children);
        if (found) {
          return found;
        }
      } else if (String(item.id) === String(id)) {
        return item;
      }
    }
    return null;
  }

  /**
   * Whether an item is part of the current selection
   * @param {string|number} id - Item id
   * @returns {boolean} True when selected
   */
  isSelected(id) {
    return this.selection.some((item) => String(item.id) === String(id));
  }

  /**
   * Add an item to the data without replacing the array handed out by
   * query()
   * @param {Object} item - Item data
   * @returns {Object} The normalized item
   */
  addItem(item) {
    const normalized = this._normalizeItem(item);
    this.data = [...this.data, normalized];
    this.emit(EVENTS.DATA_LOADED, { data: this.data });
    return normalized;
  }

  /**
   * Remove an item from the data and its <option> from the select
   * @param {string|number} id - Item id
   */
  removeItem(id) {
    const item = this._findItem(id);
    const prune = (items) =>
      items
        .filter((entry) => entry.children || String(entry.id) !== String(id))
        .map((entry) =>
          entry.children
            ? { ...entry, children: prune(entry.children) }
            : entry,
        );

    this.data = prune(this.data);
    this.emit(EVENTS.DATA_LOADED, { data: this.data });

    if (item && item.element && item.element.parentNode) {
      removeElement(item.element);
    }
  }

  /**
   * Set data programmatically
   * @param {Array} data - Data array
   */
  setData(data) {
    this.data = data.map((item) => this._normalizeItem(item));
    this.emit(EVENTS.DATA_LOADED, { data: this.data });
  }

  /**
   * Normalize a data item
   * @param {Object} item - Data item
   * @returns {Object} Normalized item
   */
  _normalizeItem(item) {
    // Preserve all custom properties by spreading the original item
    const normalized = {
      ...item, // Keep all custom properties (flag, code, emoji, avatar, etc.)
      id: item.id !== undefined ? item.id : item.text,
      // Always a string, so rendering and search can rely on it. The id
      // fallback above keeps the original value.
      text:
        item.text === undefined || item.text === null ? "" : String(item.text),
      disabled: item.disabled || false,
      selected: item.selected || false,
    };

    // Handle groups
    if (item.children && Array.isArray(item.children)) {
      normalized.children = item.children.map((child) =>
        this._normalizeItem(child),
      );
    }

    // Keep original data
    if (item.element) {
      normalized.element = item.element;
    }

    return normalized;
  }

  /**
   * Query data (search/filter)
   * @param {Object} _params - Query parameters (reserved for future use)
   * @returns {Array} Filtered data with groups preserved
   */
  query(_params = {}) {
    // Return data with groups intact - don't flatten!
    // Filtering/searching is handled by SearchManager and ResultsAdapter
    return this.data;
  }

  /**
   * Get current selection
   * @returns {Array} Selected items
   */
  current() {
    return this.selection;
  }

  /**
   * Select an item
   * @param {Object} data - Item to select
   * @returns {boolean} True if selection was successful, false if limit reached or already selected
   */
  select(data) {
    const isMultiple = this.options.get("multiple");

    if (!isMultiple) {
      if (!this._confirm(EVENTS.SELECTING, data)) {
        return false;
      }
      // Single select - clear previous selection
      this.selection = [data];
    } else {
      // Multiple select - add to selection
      const exists = this.selection.some((item) => item.id === data.id);
      if (!exists) {
        // Check selection limit
        const maximumSelectionLength = this.options.get(
          "maximumSelectionLength",
        );
        if (
          maximumSelectionLength > 0 &&
          this.selection.length >= maximumSelectionLength
        ) {
          // Limit reached - emit event and return false
          const language = this.options.get("language");
          const message =
            typeof language.maximumSelected === "function"
              ? language.maximumSelected({ maximum: maximumSelectionLength })
              : `You can only select ${maximumSelectionLength} items`;

          this.emit(EVENTS.SELECTION_LIMIT_REACHED, {
            maximum: maximumSelectionLength,
            message: message,
          });
          this.trigger(this.$element, EVENTS.SELECTION_LIMIT_REACHED, {
            maximum: maximumSelectionLength,
            message: message,
          });

          return false; // Selection failed - limit reached
        }

        if (!this._confirm(EVENTS.SELECTING, data)) {
          return false;
        }

        this.selection.push(data);
      } else {
        // Item already selected
        return false;
      }
    }

    // Update element
    this._updateElement();

    // Emit events
    this.emit(EVENTS.SELECT, { data });
    this.emit(EVENTS.CHANGE, { value: this.getValue() });
    this.trigger(this.$element, EVENTS.SELECT, { data });
    this.trigger(this.$element, EVENTS.CHANGE, { value: this.getValue() });

    return true; // Selection successful
  }

  /**
   * Announce an action that listeners may cancel with preventDefault()
   * @param {string} eventName - Event name
   * @param {Object} data - Item the action applies to
   * @returns {boolean} False when a listener cancelled it
   * @private
   */
  _confirm(eventName, data) {
    const allowed = this.trigger(
      this.$element,
      eventName,
      { data },
      { cancelable: true },
    );
    if (allowed) {
      this.emit(eventName, { data });
    }
    return allowed;
  }

  /**
   * Unselect an item
   * @param {Object} data - Item to unselect
   * @param {boolean} [force] - Skip the cancelable vs:unselecting event
   * @returns {boolean} False when a listener cancelled it
   */
  unselect(data, force = false) {
    if (!force && !this._confirm(EVENTS.UNSELECTING, data)) {
      return false;
    }

    this.selection = this.selection.filter((item) => item.id !== data.id);

    // Update element
    this._updateElement();

    // Emit events
    this.emit(EVENTS.UNSELECT, { data });
    this.emit(EVENTS.CHANGE, { value: this.getValue() });
    this.trigger(this.$element, EVENTS.UNSELECT, { data });
    this.trigger(this.$element, EVENTS.CHANGE, { value: this.getValue() });

    return true;
  }

  /**
   * Clear all selections
   */
  clear() {
    this.selection = [];
    this._updateElement();

    // Don't emit events here - VanillaSmartSelect.clear() will emit them
    // This prevents double emission and timing issues
  }

  /**
   * Get current value(s)
   * @returns {string|Array} Current value
   */
  getValue() {
    const isMultiple = this.options.get("multiple");

    if (isMultiple) {
      return this.selection.map((item) => item.id);
    }

    return this.selection.length > 0 ? this.selection[0].id : null;
  }

  /**
   * Update the original select element
   * @private
   */
  _updateElement() {
    this._syncElement();

    // Trigger native change event. The flag lets the instance tell this
    // event from one fired by code outside the component.
    const event = new Event("change", { bubbles: true });
    this._dispatchingChange = true;
    try {
      this.$element.dispatchEvent(event);
    } finally {
      this._dispatchingChange = false;
    }
  }

  /**
   * Find the <option> that holds a value
   * @param {string|number} id - Item id
   * @returns {HTMLOptionElement|null} The option, or null
   * @private
   */
  _findOption(id) {
    const value = String(id);
    return (
      Array.from(this.$element.options).find(
        (option) => option.value === value,
      ) || null
    );
  }

  /**
   * Make the original select hold the current selection, so forms submit
   * it and HTML5 validation sees it. Fires no event.
   *
   * Selected items without an <option> (data, AJAX, tags) get one, flagged
   * with data-vs-generated and removed again once unselected. The
   * integrator's own options are never added, removed or reordered.
   * @private
   */
  _syncElement() {
    const element = this.$element;
    const isMultiple = this.options.get("multiple");
    // Coerce to string: option.value is always a string, but selection ids
    // may be numbers (e.g. when data is provided as [{id: 1, ...}]).
    const selectedIds = this.selection.map((item) => String(item.id));

    this.selection.forEach((item) => {
      if (!this._findOption(item.id)) {
        element.appendChild(
          createElement(
            "option",
            { value: String(item.id), [GENERATED_ATTR]: GENERATED_ITEM },
            String(item.text),
          ),
        );
      }
    });

    Array.from(element.options).forEach((option) => {
      if (
        option.getAttribute(GENERATED_ATTR) === GENERATED_ITEM &&
        !selectedIds.includes(option.value)
      ) {
        removeElement(option);
      }
    });

    // A single select always has one option selected. To hold "nothing
    // selected" it needs an empty one; without it the browser falls back
    // to the first option and the form submits a value nobody chose.
    let emptyOption = null;
    if (!isMultiple) {
      emptyOption = this._findOption("");
      if (selectedIds.length === 0) {
        if (!emptyOption && element.options.length > 0) {
          emptyOption = createElement("option", {
            value: "",
            [GENERATED_ATTR]: GENERATED_EMPTY,
          });
          element.insertBefore(emptyOption, element.firstChild);
        }
      } else {
        this._removeGeneratedEmptyOption();
        emptyOption = null;
      }
    }

    Array.from(element.options).forEach((option) => {
      option.selected =
        selectedIds.length === 0 && emptyOption
          ? option === emptyOption
          : selectedIds.includes(option.value);
    });
  }

  /**
   * Remove the empty option added by _syncElement, if any
   * @private
   */
  _removeGeneratedEmptyOption() {
    Array.from(this.$element.options).forEach((option) => {
      if (option.getAttribute(GENERATED_ATTR) === GENERATED_EMPTY) {
        removeElement(option);
      }
    });
  }

  /**
   * Destroy the adapter
   */
  destroy() {
    // Options that hold a selected item stay, so the select keeps its
    // value. The empty helper option goes: it was never the integrator's.
    this._removeGeneratedEmptyOption();

    this.data = [];
    this.selection = [];
  }
}

export default DataAdapter;
