/**
 * ResultsAdapter - Manages results display
 * Coordinates results rendering and selection
 */

import BaseAdapter from "./BaseAdapter.js";
import ResultsList from "../components/ResultsList.js";
import SearchManager from "../managers/SearchManager.js";
import { EVENTS } from "../constants/events.js";

class ResultsAdapter extends BaseAdapter {
  constructor(instance, options) {
    super(instance, options);

    this.results = new ResultsList(options);
    this.searchManager = new SearchManager(options);
    this.dataAdapter = null;
    this.dropdownAdapter = null;
    this.ajaxAdapter = null;
    this.currentSearchTerm = "";
    this.currentPage = 1;
    this.hasMore = false;
    this.isLoadingMore = false;
    this.accumulatedResults = [];
    this.currentSearchToken = null; // Token to prevent race conditions
    this._pendingSearchToken = null; // Token of the search awaiting a response

    // Store timeout references for proper cleanup
    this._limitMessageTimeout = null;
    this._errorMessageTimeout = null;

    // Store event handler references for proper cleanup
    this._clickHandler = null;
    this._mouseoverHandler = null;
    this._scrollHandler = null;
    this.resultsContainer = null;
  }

  /**
   * Bind the adapter
   * @param {HTMLElement} dropdownContainer - Dropdown container
   * @param {DataAdapter} dataAdapter - Data adapter
   * @param {DropdownAdapter} dropdownAdapter - Dropdown adapter
   * @param {AjaxAdapter} ajaxAdapter - Optional AJAX adapter
   */
  bind(dropdownContainer, dataAdapter, dropdownAdapter, ajaxAdapter = null) {
    this.dataAdapter = dataAdapter;
    this.dropdownAdapter = dropdownAdapter;
    this.ajaxAdapter = ajaxAdapter;

    // Render results component
    const resultsElement = this.results.render();
    dropdownContainer.appendChild(resultsElement);

    // Bind events
    this._bindEvents();

    // Initial render
    this._syncSelectedState();
    this.update();
  }

  /**
   * Pass the current selection on to the results list, so each row's
   * aria-selected reflects it
   * @private
   */
  _syncSelectedState() {
    if (!this.dataAdapter) return;

    this.results.setSelectedIds(
      this.dataAdapter.current().map((item) => item.id),
    );
  }

  /**
   * Bind event listeners
   * @private
   */
  _bindEvents() {
    const resultsContainer = this.results.getContainer();
    this.resultsContainer = resultsContainer;

    // Listen to AJAX events
    this.instance.on(EVENTS.AJAX_LOADING, () => {
      this.showLoading();
    });

    this.instance.on(EVENTS.AJAX_SUCCESS, () => {
      this.hideLoading();
    });

    this.instance.on(EVENTS.AJAX_ERROR, (data) => {
      this.hideLoading();
      this.showError(data.error);
    });

    // Click on result item - store handler reference for cleanup
    this._clickHandler = (e) => {
      const resultEl = e.target.closest(".vs-result");
      if (!resultEl) return;

      const id = resultEl.dataset.id;

      // Don't select disabled items
      if (resultEl.classList.contains("vs-result--disabled")) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // The rendered row maps to an entry of the rendered list. This also
      // covers rows that are not part of the data, such as a "create tag"
      // row. Fall back to looking the id up in the data.
      const rendered = this.results.flatResults || [];
      const renderedItem = rendered[parseInt(resultEl.dataset.index, 10)];
      const item =
        renderedItem && String(renderedItem.id) === id
          ? renderedItem
          : this._findItemById(this.dataAdapter.query({ term: "" }), id);

      if (item) {
        // Prevent default to avoid any unwanted behavior
        e.preventDefault();
        e.stopPropagation();
        this.selectItem(item);
      }
    };
    resultsContainer.addEventListener("click", this._clickHandler);

    // Hover on result item - store handler reference for cleanup
    this._mouseoverHandler = (e) => {
      const resultEl = e.target.closest(".vs-result");
      if (!resultEl) return;

      // Disabled items are never highlighted by the pointer: a highlighted
      // item is what Enter selects.
      if (resultEl.classList.contains("vs-result--disabled")) return;

      const index = parseInt(resultEl.dataset.index, 10);
      this.results.highlight(index);
    };
    resultsContainer.addEventListener("mouseover", this._mouseoverHandler);

    // For AJAX selects: trigger the initial load when the dropdown opens.
    // Without this, results would only appear after the user types, because
    // the update() fired from bind() is now intentionally skipped (dropdown
    // is still closed at that point).
    this.instance.on(EVENTS.OPEN, () => {
      if (this.ajaxAdapter) {
        // Search for what the search box shows. It was emptied when the
        // dropdown closed, so this is normally the empty term.
        const searchBox = this.dropdownAdapter && this.dropdownAdapter.searchBox;
        this.update(searchBox ? searchBox.getValue() : "");
      }
    });

    // Listen to data changes
    this.instance.on(EVENTS.QUERY, (data) => {
      this.update(data.term);
    });

    // A selection change re-renders the local list. Remote results do not
    // depend on the selection, so there is nothing to fetch again.
    this.instance.on(EVENTS.SELECT, () => {
      this._syncSelectedState();
      if (!this.ajaxAdapter) {
        this.update();
      }
    });

    this.instance.on(EVENTS.UNSELECT, () => {
      this._syncSelectedState();
      if (!this.ajaxAdapter) {
        this.update();
      }
    });

    this.instance.on(EVENTS.CLEAR, () => {
      this._syncSelectedState();
    });

    // Listen to selection limit reached
    this.instance.on(EVENTS.SELECTION_LIMIT_REACHED, (data) => {
      this._showLimitMessage(data.message);
    });

    // Scroll detection for infinite scroll (AJAX only) - store handler reference for cleanup
    if (this.ajaxAdapter) {
      this._scrollHandler = () => {
        this._handleScroll();
      };
      resultsContainer.addEventListener("scroll", this._scrollHandler);
    }
  }

  /**
   * Update results display
   * @param {string} term - Search term
   */
  update(term = "") {
    if (!this.dataAdapter) return;

    // Check minimum input length
    const minimumLength = this.options.get("searchMinimumLength") || 0;
    if (minimumLength > 0 && term.length < minimumLength) {
      // Clear results WITHOUT rendering "no results", then show hint message.
      // Using clear() avoids stacking "Nenhum resultado" + hint together.
      this.results.clear();
      this._hideInputTooShortMessage();
      this._showInputTooShortMessage(minimumLength);
      return;
    }

    // Remove any leftover "input too short" message
    this._hideInputTooShortMessage();

    // If AJAX adapter is configured, use it for remote data
    if (this.ajaxAdapter) {
      // Only fire AJAX when the dropdown is open — prevents requests on
      // initial bind() and on the QUERY emitted by close() clean-up.
      if (this.dropdownAdapter && !this.dropdownAdapter.isOpen()) {
        return;
      }
      this._updateWithAjax(term);
    } else {
      this._updateWithLocalData(term);
    }
  }

  /**
   * Update results with local data (no AJAX)
   * @param {string} term - Search term
   * @private
   */
  _updateWithLocalData(term) {
    this.currentSearchTerm = term;

    // Get all data
    const allData = this.dataAdapter.query({ term: "" });

    // Filter using SearchManager
    let filteredResults = this.searchManager.search(allData, term);

    // Check if tagging is enabled
    const tagsEnabled = this.options.get("tags");

    // Add "create tag" option if enabled and term is not empty
    if (tagsEnabled && term && term.trim()) {
      const createTag = this.options.get("createTag");
      const tag = createTag({ term: term.trim() });

      if (tag) {
        // Check if tag already exists in results
        const tagExists = filteredResults.some(
          (item) =>
            String(item.id).toLowerCase() === String(tag.id).toLowerCase(),
        );

        if (!tagExists) {
          const insertTag = this.options.get("insertTag");
          // Create a copy to avoid mutating the original
          filteredResults = [...filteredResults];
          insertTag(filteredResults, tag);

          // Mark as tag for special rendering
          tag._isTag = true;
        }
      }
    }

    // Update results list
    this.results.update(filteredResults);

    // Auto-highlight selected item if exists, otherwise first non-disabled item
    if (filteredResults && filteredResults.length > 0) {
      this._autoHighlightSelectedOrFirst(filteredResults);
    }

    // Emit results event for accessibility announcements
    this.instance.emit(EVENTS.RESULTS, { results: filteredResults });
  }

  /**
   * Update results with AJAX data
   * @param {string} term - Search term
   * @param {boolean} append - Whether to append results (pagination) or replace
   * @private
   */
  _updateWithAjax(term, append = false) {
    // A different term can never be appended to the current pages
    if (term !== this.currentSearchTerm) {
      this.accumulatedResults = [];
      append = false;
    }

    // Anything that is not "load the next page" starts from page 1 -
    // including repeating the same term (e.g. reopening the dropdown).
    if (!append) {
      this.currentPage = 1;
    }

    this.currentSearchTerm = term;

    // Generate unique token for this search to prevent race conditions
    // If a new search starts before this one completes, this token will be invalidated
    const searchToken = Symbol("search");
    this.currentSearchToken = searchToken;

    // Until this search is answered, the list on screen belongs to the
    // previous one (see isSearchPending)
    if (!append) {
      this._pendingSearchToken = searchToken;
    }
    const settle = () => {
      if (this._pendingSearchToken === searchToken) {
        this._pendingSearchToken = null;
      }
    };

    // Query AJAX adapter (returns a promise). Return the chain so callers
    // (e.g. loadMore) can attach `.finally()` and tie lifecycle hooks to
    // the actual end of the request — not to a fixed timer.
    return this.ajaxAdapter
      .query({ term, page: this.currentPage })
      .then((response) => {
        settle();

        // Check if this search is still valid (not superseded by a newer search)
        if (this.currentSearchToken !== searchToken) {
          // This search has been superseded - ignore results
          return;
        }

        // Aborted without a newer search taking over (e.g. destroy)
        if (response.aborted) {
          return;
        }

        if (response.failed) {
          this._handleAjaxFailure(append);
          return;
        }

        const { results, pagination } = response;

        // Update pagination state
        this.hasMore = pagination && pagination.more ? true : false;

        // Accumulate or replace results
        if (append && this.currentPage > 1) {
          this.accumulatedResults = [...this.accumulatedResults, ...results];
        } else {
          this.accumulatedResults = results;
        }

        // Update DataAdapter with all accumulated results (for selection tracking)
        this.dataAdapter.setData(this.accumulatedResults);

        // Re-rendering drops the highlight; when appending a page, the
        // user's position in the list must survive it
        const previousHighlight = append ? this.results.highlightedIndex : -1;

        // Update results list
        this.results.update(this.accumulatedResults);

        // Auto-highlight selected item if exists, otherwise first non-disabled item
        if (
          this.accumulatedResults &&
          this.accumulatedResults.length > 0 &&
          !append
        ) {
          this._autoHighlightSelectedOrFirst(this.accumulatedResults);
        } else if (previousHighlight >= 0) {
          this.results.highlight(previousHighlight);
          if (this.instance.accessibilityManager) {
            this.instance.accessibilityManager.updateActiveDescendant(
              previousHighlight,
            );
          }
        }

        // Emit results event for accessibility announcements
        this.instance.emit(EVENTS.RESULTS, {
          results: this.accumulatedResults,
        });
      })
      .catch((error) => {
        settle();

        // Check if this search is still valid before showing error
        if (this.currentSearchToken !== searchToken) {
          // This search has been superseded - ignore error
          return;
        }

        console.error("AJAX query error:", error);
        // In append mode (loadMore page > 1), preserve the previously
        // loaded pages — wiping them on a transient error is hostile.
        // Replace mode keeps the legacy "show empty" behavior.
        if (!append) {
          this.results.update([]);
          this.instance.emit(EVENTS.RESULTS, { results: [] });
        }
      });
  }

  /**
   * React to a request that failed (the error itself was already reported
   * through the AJAX_ERROR event)
   * @param {boolean} append - Whether the failed request was a "load more"
   * @private
   */
  _handleAjaxFailure(append) {
    if (append) {
      // Keep the pages already loaded and step back, so scrolling again
      // retries the page that failed. The message shown by the AJAX_ERROR
      // listener sits below the list and expires on its own.
      this.currentPage = Math.max(1, this.currentPage - 1);
      return;
    }

    // Nothing could be loaded: the error message is the only content, so
    // it replaces the list (instead of "no results") and stays until the
    // next search.
    this.hasMore = false;
    this.accumulatedResults = [];
    this.dataAdapter.setData([]);
    this.results.clear();
    this._renderErrorMessage(true);
    this.instance.emit(EVENTS.RESULTS, { results: [] });
  }

  /**
   * Whether a search was sent and its results have not arrived yet. While
   * true, the list on screen still belongs to the previous search.
   * @returns {boolean} Is a search pending
   */
  isSearchPending() {
    return (
      this._pendingSearchToken !== null &&
      this._pendingSearchToken === this.currentSearchToken
    );
  }

  /**
   * Handle scroll event for infinite scroll
   * @private
   */
  _handleScroll() {
    if (!this.ajaxAdapter || !this.hasMore || this.isLoadingMore) {
      return;
    }

    const resultsContainer = this.results.getContainer();
    const scrollTop = resultsContainer.scrollTop;
    const scrollHeight = resultsContainer.scrollHeight;
    const clientHeight = resultsContainer.clientHeight;

    // Check if scrolled near bottom (within 50px)
    const threshold = 50;
    if (scrollTop + clientHeight >= scrollHeight - threshold) {
      this.loadMore();
    }
  }

  /**
   * Load more results (next page)
   */
  loadMore() {
    if (!this.ajaxAdapter || !this.hasMore || this.isLoadingMore) {
      return;
    }

    this.isLoadingMore = true;
    this.currentPage++;

    // Show loading more indicator
    this.showLoadingMore();

    // Tie the gate and the spinner to the actual end of the request.
    // .finally() runs on success, error, AND when the page is discarded
    // by a token mismatch — the previous setTimeout(500) released the
    // gate by time alone, allowing duplicate requests on slow APIs and
    // stranding the gate when responses arrived after the timer fired.
    this._updateWithAjax(this.currentSearchTerm, true).finally(() => {
      this.hideLoadingMore();
      this.isLoadingMore = false;
    });
  }

  /**
   * Show "loading more" indicator
   */
  showLoadingMore() {
    const resultsContainer = this.results.getContainer();
    if (!resultsContainer) return;

    // Remove any existing indicator
    this.hideLoadingMore();

    const language = this.options.get("language");
    const loadingMoreMessage =
      language.loadingMore || "Loading more results...";

    const loadingMoreEl = document.createElement("div");
    loadingMoreEl.className = "vs-results__loading-more";
    loadingMoreEl.setAttribute("role", "status");
    loadingMoreEl.setAttribute("aria-live", "polite");
    loadingMoreEl.textContent = loadingMoreMessage;

    resultsContainer.appendChild(loadingMoreEl);
  }

  /**
   * Hide "loading more" indicator
   */
  hideLoadingMore() {
    const resultsContainer = this.results.getContainer();
    if (!resultsContainer) return;

    const loadingMoreEl = resultsContainer.querySelector(
      ".vs-results__loading-more",
    );
    if (loadingMoreEl) {
      loadingMoreEl.remove();
    }
  }

  /**
   * Find item by ID, searching recursively in groups
   * @param {Array} items - Items to search
   * @param {string} id - Item ID to find
   * @returns {Object|null} Found item or null
   * @private
   */
  _findItemById(items, id) {
    for (const item of items) {
      // Check if this item matches (convert both to string for comparison)
      // This handles cases where item.id might be a number but dataset.id is always a string
      if (String(item.id) === String(id)) {
        return item;
      }

      // If it's a group, search in children
      if (item.children && Array.isArray(item.children)) {
        const found = this._findItemById(item.children, id);
        if (found) {
          return found;
        }
      }
    }

    return null;
  }

  /**
   * Auto-highlight selected item if exists, otherwise first non-disabled item
   * @param {Array} results - Filtered results
   * @private
   */
  _autoHighlightSelectedOrFirst(results) {
    // Try to highlight the currently selected item first
    if (this.dataAdapter) {
      const currentSelection = this.dataAdapter.current();
      
      // If there's a selection, try to find and highlight it
      if (currentSelection && currentSelection.length > 0) {
        const selectedItem = currentSelection[0]; // Use first selected item
        const flatIndex = this._findFlatIndexOfItem(results, selectedItem.id);
        
        if (flatIndex !== -1) {
          this.results.highlight(flatIndex);
          
          // Update ARIA activedescendant
          if (this.instance.accessibilityManager) {
            this.instance.accessibilityManager.updateActiveDescendant(flatIndex);
          }
          return; // Successfully highlighted selected item
        }
      }
    }
    
    // No selection or selected item not found - highlight first non-disabled item
    this._autoHighlightFirst(results);
  }

  /**
   * Find the flat index of an item by ID in results (including groups)
   * @param {Array} results - Results array (may contain groups)
   * @param {string|number} itemId - Item ID to find
   * @returns {number} Flat index or -1 if not found
   * @private
   */
  _findFlatIndexOfItem(results, itemId) {
    let flatIndex = 0;
    
    for (let i = 0; i < results.length; i++) {
      const item = results[i];
      
      // Check if it's a group
      if (item.children && Array.isArray(item.children)) {
        // Search in group children
        for (let j = 0; j < item.children.length; j++) {
          if (String(item.children[j].id) === String(itemId)) {
            return flatIndex;
          }
          flatIndex++;
        }
      } else {
        // Regular item - check if it matches
        if (String(item.id) === String(itemId)) {
          return flatIndex;
        }
        flatIndex++;
      }
    }
    
    return -1; // Not found
  }

  /**
   * Auto-highlight first non-disabled item
   * @param {Array} results - Filtered results
   * @private
   */
  _autoHighlightFirst(results) {
    // Walk the results in rendered order. flatIndex counts rendered items
    // only (group headers are not items), which is the index highlight()
    // and aria-activedescendant work with.
    let flatIndex = 0;

    for (const item of results) {
      const renderedItems =
        item.children && Array.isArray(item.children) ? item.children : [item];

      for (const renderedItem of renderedItems) {
        if (!renderedItem.disabled) {
          this.results.highlight(flatIndex);

          // Update ARIA activedescendant
          if (this.instance.accessibilityManager) {
            this.instance.accessibilityManager.updateActiveDescendant(
              flatIndex,
            );
          }
          return;
        }
        flatIndex++;
      }
    }
  }

  /**
   * Select an item
   * @param {Object} item - Item to select
   */
  selectItem(item) {
    if (!this.dataAdapter) return;

    // Disabled items cannot be selected, whatever the entry point
    if (!item || item.disabled) return;

    // Try to select the item - returns false if limit reached or already selected
    const selectionSuccess = this.dataAdapter.select(item);

    const isMultiple = this.options.get("multiple");

    // For multi-select: always manage focus and UI, even if selection failed
    if (isMultiple) {
      // If selection failed (limit reached or already selected), still return focus
      if (!selectionSuccess) {
        // Re-focus search input so ESC and other keyboard controls work
        if (this.dropdownAdapter && this.dropdownAdapter.searchBox) {
          setTimeout(() => {
            this.dropdownAdapter.searchBox.focus();
          }, 10);
        }
        return;
      }

      // Selection was successful - proceed with normal flow
      // Clear search box (and any search still waiting for the debounce,
      // which would otherwise filter the list by the term just cleared)
      if (this.dropdownAdapter && this.dropdownAdapter.searchBox) {
        this.dropdownAdapter.cancelPendingQuery();
        this.dropdownAdapter.searchBox.clear();
      }

      // Refresh results to show all items again. Remote results that were
      // already loaded for the empty term stay as they are: fetching again
      // would throw away the pages loaded so far.
      if (!(this.ajaxAdapter && this.currentSearchTerm === "")) {
        this.update("");
      }

      // Re-focus search input for next selection
      if (this.dropdownAdapter && this.dropdownAdapter.searchBox) {
        setTimeout(() => {
          this.dropdownAdapter.searchBox.focus();
        }, 10);
      }
    } else {
      // Single select: only close if selection was successful
      if (selectionSuccess) {
        const closeOnSelect = this.options.get("closeOnSelect");
        if (closeOnSelect) {
          this.instance.close();
        }
      }
    }
  }

  /**
   * Clear results
   */
  clear() {
    this.results.clear();
  }

  /**
   * Show selection limit message
   * @param {string} message - Message to display
   * @private
   */
  _showLimitMessage(message) {
    const resultsContainer = this.results.getContainer();

    // Clear any existing timeout
    if (this._limitMessageTimeout) {
      clearTimeout(this._limitMessageTimeout);
      this._limitMessageTimeout = null;
    }

    // Remove any existing message
    const existingMessage = resultsContainer.querySelector(
      ".vs-results__limit-message",
    );
    if (existingMessage) {
      existingMessage.remove();
    }

    // Create message element
    const messageEl = document.createElement("div");
    messageEl.className = "vs-results__limit-message";
    messageEl.textContent = message;
    messageEl.setAttribute("role", "alert");

    // Insert at the top of results
    resultsContainer.insertBefore(messageEl, resultsContainer.firstChild);

    // Auto-remove after 3 seconds
    this._limitMessageTimeout = setTimeout(() => {
      if (messageEl.parentNode) {
        messageEl.remove();
      }
      this._limitMessageTimeout = null;
    }, 3000);
  }

  /**
   * Show loading state
   */
  showLoading() {
    const resultsContainer = this.results.getContainer();
    if (!resultsContainer) return;

    // Remove any existing loading message
    this.hideLoading();

    const language = this.options.get("language");
    const loadingMessage = language.loading || "Loading...";

    // Create loading element
    const loadingEl = document.createElement("div");
    loadingEl.className = "vs-results__loading";
    loadingEl.setAttribute("role", "status");
    loadingEl.setAttribute("aria-live", "polite");
    loadingEl.textContent = loadingMessage;

    resultsContainer.appendChild(loadingEl);
  }

  /**
   * Hide loading state
   */
  hideLoading() {
    const resultsContainer = this.results.getContainer();
    if (!resultsContainer) return;

    const loadingEl = resultsContainer.querySelector(".vs-results__loading");
    if (loadingEl) {
      loadingEl.remove();
    }
  }

  /**
   * Show "input too short" hint message
   * @param {number} minimum - Required minimum length
   * @private
   */
  _showInputTooShortMessage(minimum) {
    const resultsContainer = this.results.getContainer();
    if (!resultsContainer) return;

    const language = this.options.get("language");
    const message =
      typeof language.inputTooShort === "function"
        ? language.inputTooShort({ minimum })
        : `Please enter ${minimum} or more characters`;

    const messageEl = document.createElement("div");
    // Reuse the same class as "no results" so the hint
    // appears centered with identical styling.
    messageEl.className = "vs-results--no-results";
    messageEl.dataset.vsTooShort = "true";
    messageEl.setAttribute("role", "status");
    messageEl.setAttribute("aria-live", "polite");
    messageEl.textContent = message;

    resultsContainer.appendChild(messageEl);
  }

  /**
   * Hide "input too short" hint message
   * @private
   */
  _hideInputTooShortMessage() {
    const resultsContainer = this.results.getContainer();
    if (!resultsContainer) return;

    const existing = resultsContainer.querySelector(
      "[data-vs-too-short='true']",
    );
    if (existing) {
      existing.remove();
    }
  }

  /**
   * Show error message
   * @param {Error} error - Error object
   */
  showError(error) {
    console.error("AJAX error:", error);
    this._renderErrorMessage(false);
  }

  /**
   * Render the "could not load" message at the end of the results
   * @param {boolean} persistent - Keep the message until the next render
   *   instead of removing it after 5 seconds
   * @private
   */
  _renderErrorMessage(persistent) {
    const resultsContainer = this.results.getContainer();
    if (!resultsContainer) return;

    // Clear any existing timeout
    if (this._errorMessageTimeout) {
      clearTimeout(this._errorMessageTimeout);
      this._errorMessageTimeout = null;
    }

    // Remove any existing error message
    const existingError = resultsContainer.querySelector(".vs-results__error");
    if (existingError) {
      existingError.remove();
    }

    const language = this.options.get("language");
    const errorMessage =
      language.errorLoading || "The results could not be loaded";

    // Create error element
    const errorEl = document.createElement("div");
    errorEl.className = "vs-results__error";
    errorEl.setAttribute("role", "alert");
    errorEl.textContent = errorMessage;

    resultsContainer.appendChild(errorEl);

    if (persistent) return;

    // Auto-remove after 5 seconds
    this._errorMessageTimeout = setTimeout(() => {
      if (errorEl.parentNode) {
        errorEl.remove();
      }
      this._errorMessageTimeout = null;
    }, 5000);
  }

  /**
   * Destroy the adapter
   */
  destroy() {
    // Clear all pending timeouts to prevent memory leaks and errors
    if (this._limitMessageTimeout) {
      clearTimeout(this._limitMessageTimeout);
      this._limitMessageTimeout = null;
    }

    if (this._errorMessageTimeout) {
      clearTimeout(this._errorMessageTimeout);
      this._errorMessageTimeout = null;
    }

    // Remove any leftover input-too-short message
    this._hideInputTooShortMessage();

    // Properly remove event listeners to prevent memory leaks
    if (this.resultsContainer) {
      if (this._clickHandler) {
        this.resultsContainer.removeEventListener("click", this._clickHandler);
        this._clickHandler = null;
      }

      if (this._mouseoverHandler) {
        this.resultsContainer.removeEventListener(
          "mouseover",
          this._mouseoverHandler,
        );
        this._mouseoverHandler = null;
      }

      if (this._scrollHandler) {
        this.resultsContainer.removeEventListener(
          "scroll",
          this._scrollHandler,
        );
        this._scrollHandler = null;
      }

      this.resultsContainer = null;
    }

    this.results.destroy();
  }
}

export default ResultsAdapter;
