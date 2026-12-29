/**
 * KeyboardManager - Manages keyboard navigation
 * Handles keyboard events for accessibility and navigation
 */

import { KEYS } from "../constants/keys.js";

class KeyboardManager {
  constructor(instance, options) {
    this.instance = instance;
    this.options = options;
    this.isEnabled = true;

    // Store event handler references for proper cleanup
    this._selectionKeydownHandler = null;
    this._searchKeydownHandler = null;
  }

  /**
   * Bind keyboard events
   * @param {HTMLElement} selectionElement - Selection container
   * @param {HTMLElement} searchInput - Search input (if searchable)
   * @param {Object} resultsAdapter - Results adapter
   */
  bind(selectionElement, searchInput, resultsAdapter) {
    this.selectionElement = selectionElement;
    this.searchInput = searchInput;
    this.resultsAdapter = resultsAdapter;

    // Bind events
    this._bindSelectionEvents();
    if (this.searchInput) {
      this._bindSearchEvents();
    }
  }

  /**
   * Bind keyboard events to selection element
   * @private
   */
  _bindSelectionEvents() {
    // Store handler reference for cleanup
    this._selectionKeydownHandler = (e) => {
      this._handleSelectionKeydown(e);
    };

    this.selectionElement.addEventListener(
      "keydown",
      this._selectionKeydownHandler,
    );
  }

  /**
   * Bind keyboard events to search input
   * @private
   */
  _bindSearchEvents() {
    // Store handler reference for cleanup
    this._searchKeydownHandler = (e) => {
      this._handleSearchKeydown(e);
    };

    this.searchInput.addEventListener("keydown", this._searchKeydownHandler);
  }

  /**
   * Handle keydown on selection element
   * @param {KeyboardEvent} e - Keyboard event
   * @private
   */
  _handleSelectionKeydown(e) {
    if (!this.isEnabled) return;

    const key = e.which || e.keyCode;

    switch (key) {
      case KEYS.ENTER:
      case KEYS.SPACE:
        e.preventDefault();
        if (this.instance.isOpen()) {
          // With no search box, focus stays here while the dropdown is
          // open, so Enter/Space confirm the highlighted item (WAI-ARIA
          // select-only combobox). With nothing highlighted, just close.
          if (!this._selectHighlighted()) {
            this.instance.close();
          }
        } else {
          this.instance.open();
        }
        break;

      case KEYS.ESC:
        // Close dropdown
        e.preventDefault();
        this.instance.close();
        break;

      case KEYS.UP:
      case KEYS.DOWN:
        // Open dropdown and navigate
        e.preventDefault();
        if (!this.instance.isOpen()) {
          this.instance.open();
        } else {
          this._navigate(key === KEYS.UP ? -1 : 1);
        }
        break;

      case KEYS.TAB:
        // With no search box, focus stays here while the dropdown is open,
        // so Tab really is leaving the component — close without refocusing
        // the selection so the browser can move focus to the next field.
        if (this.instance.isOpen()) {
          this.instance.close({ focus: false });
        }
        break;
    }
  }

  /**
   * Handle keydown on search input
   * @param {KeyboardEvent} e - Keyboard event
   * @private
   */
  _handleSearchKeydown(e) {
    if (!this.isEnabled) return;

    const key = e.which || e.keyCode;

    switch (key) {
      case KEYS.ENTER: {
        // Select highlighted item
        e.preventDefault();

        // If the user pressed Enter before the search debounce fired, run
        // that search first so the highlight reflects what was typed.
        const dropdownAdapter = this.instance.dropdownAdapter;
        const hadPendingSearch = dropdownAdapter
          ? dropdownAdapter.flushPendingQuery()
          : false;

        // Remote results arrive later: while a search is unanswered (the
        // one just flushed, or one sent earlier), the highlighted item
        // still belongs to the previous search, so don't select it.
        if (
          this.instance.ajaxAdapter &&
          (hadPendingSearch ||
            (this.resultsAdapter && this.resultsAdapter.isSearchPending()))
        ) {
          break;
        }

        this._selectHighlighted();
        break;
      }

      case KEYS.ESC:
        // Close dropdown
        e.preventDefault();
        this.instance.close();
        break;

      case KEYS.UP:
        // Navigate up
        e.preventDefault();
        this._navigate(-1);
        break;

      case KEYS.DOWN:
        // Navigate down
        e.preventDefault();
        this._navigate(1);
        break;

      case KEYS.TAB:
        // Tab leaves the component without committing (Enter selects,
        // ESC cancels) — WAI-ARIA combobox pattern. close() refocuses the
        // selection element, so the browser's default Tab action continues
        // from there to the next form field instead of a hidden input.
        this.instance.close();
        break;

      case KEYS.HOME:
        // First item
        e.preventDefault();
        this._navigateToFirst();
        break;

      case KEYS.END:
        // Last item
        e.preventDefault();
        this._navigateToLast();
        break;
    }
  }

  /**
   * Count total rendered items (including items in groups)
   * @param {Array} items - Results array (may contain groups)
   * @returns {number} Total count of rendered items
   * @private
   */
  _countTotalItems(items) {
    let count = 0;
    for (const item of items) {
      if (item.children && Array.isArray(item.children)) {
        count += item.children.length; // Count children, not the group itself
      } else {
        count++;
      }
    }
    return count;
  }

  /**
   * Navigate through results
   * @param {number} direction - Direction (-1 for up, 1 for down)
   * @private
   */
  _navigate(direction) {
    if (!this.resultsAdapter) return;

    const results = this.resultsAdapter.results;
    const currentIndex = results.highlightedIndex;
    const totalResults = this._countTotalItems(results.results);

    if (totalResults === 0) return;

    // Get flat list of rendered items for checking disabled state
    const renderedItems = this._getFlatRenderedItems(results.results);

    // Walk in the given direction, wrapping around, until an enabled item
    // is found. The walk is bounded by the number of items: comparing
    // against the starting index is not enough, because that index is -1
    // when nothing is highlighted and would never be reached again.
    let newIndex = currentIndex;
    let found = false;

    for (let step = 0; step < totalResults; step++) {
      newIndex += direction;

      // Wrap around
      if (newIndex < 0) {
        newIndex = totalResults - 1;
      } else if (newIndex >= totalResults) {
        newIndex = 0;
      }

      if (!renderedItems[newIndex]?.disabled) {
        found = true;
        break;
      }
    }

    // Every item is disabled - nothing to highlight
    if (!found) {
      return;
    }

    results.highlight(newIndex);

    // Update ARIA activedescendant for accessibility
    if (this.instance.accessibilityManager) {
      this.instance.accessibilityManager.updateActiveDescendant(newIndex);
    }
  }

  /**
   * Get flat list of rendered items (excluding group headers)
   * @param {Array} items - Results array (may contain groups)
   * @returns {Array} Flat array of items
   * @private
   */
  _getFlatRenderedItems(items) {
    const flat = [];
    for (const item of items) {
      if (item.children && Array.isArray(item.children)) {
        flat.push(...item.children); // Add children, not the group
      } else {
        flat.push(item);
      }
    }
    return flat;
  }

  /**
   * Navigate to first item
   * @private
   */
  _navigateToFirst() {
    if (!this.resultsAdapter) return;

    const results = this.resultsAdapter.results;
    const renderedItems = this._getFlatRenderedItems(results.results);
    const totalResults = renderedItems.length;

    if (totalResults === 0) return;

    // Find first non-disabled item
    for (let i = 0; i < totalResults; i++) {
      if (!renderedItems[i]?.disabled) {
        results.highlight(i);

        // Update ARIA activedescendant for accessibility
        if (this.instance.accessibilityManager) {
          this.instance.accessibilityManager.updateActiveDescendant(i);
        }
        break;
      }
    }
  }

  /**
   * Navigate to last item
   * @private
   */
  _navigateToLast() {
    if (!this.resultsAdapter) return;

    const results = this.resultsAdapter.results;
    const renderedItems = this._getFlatRenderedItems(results.results);
    const totalResults = renderedItems.length;

    if (totalResults === 0) return;

    // Find last non-disabled item
    for (let i = totalResults - 1; i >= 0; i--) {
      if (!renderedItems[i]?.disabled) {
        results.highlight(i);

        // Update ARIA activedescendant for accessibility
        if (this.instance.accessibilityManager) {
          this.instance.accessibilityManager.updateActiveDescendant(i);
        }
        break;
      }
    }
  }

  /**
   * Select currently highlighted item
   * @returns {boolean} Whether an item was selected
   * @private
   */
  _selectHighlighted() {
    if (!this.resultsAdapter) return false;

    // A disabled item can be highlighted (e.g. it is the current
    // selection), but it can never be selected.
    const highlighted = this.resultsAdapter.results.getHighlighted();
    if (highlighted && !highlighted.disabled) {
      this.resultsAdapter.selectItem(highlighted);
      return true;
    }
    return false;
  }

  /**
   * Enable keyboard navigation
   */
  enable() {
    this.isEnabled = true;
  }

  /**
   * Disable keyboard navigation
   */
  disable() {
    this.isEnabled = false;
  }

  /**
   * Destroy the manager
   */
  destroy() {
    this.isEnabled = false;

    // Properly remove event listeners to prevent memory leaks
    if (this.selectionElement && this._selectionKeydownHandler) {
      this.selectionElement.removeEventListener(
        "keydown",
        this._selectionKeydownHandler,
      );
      this._selectionKeydownHandler = null;
    }

    if (this.searchInput && this._searchKeydownHandler) {
      this.searchInput.removeEventListener(
        "keydown",
        this._searchKeydownHandler,
      );
      this._searchKeydownHandler = null;
    }

    // Clear references
    this.selectionElement = null;
    this.searchInput = null;
    this.resultsAdapter = null;
  }
}

export default KeyboardManager;
