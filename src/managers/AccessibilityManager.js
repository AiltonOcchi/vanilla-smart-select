/**
 * AccessibilityManager - Manages ARIA attributes and screen reader support
 * Handles accessibility features for improved screen reader experience
 */

import { ARIA } from "../constants/aria.js";

class AccessibilityManager {
  constructor(instance, options) {
    this.instance = instance;
    this.options = options;
    this.liveRegion = null;
    this._announceTimeout = null;

    // <label> elements of the original select, for cleanup
    this._labels = [];
    this._generatedLabelIds = [];
    this._labelClickHandler = null;
  }

  /**
   * Initialize accessibility features
   * @param {HTMLElement} selectionElement - Selection container
   * @param {HTMLElement} dropdownElement - Dropdown container
   * @param {HTMLElement} resultsElement - Results container
   */
  bind(selectionElement, dropdownElement, resultsElement) {
    this.selectionElement = selectionElement;
    this.dropdownElement = dropdownElement;
    this.resultsElement = resultsElement;

    // Create live region for announcements
    this._createLiveRegion();

    // Setup ARIA attributes
    this._setupARIA();
  }

  /**
   * Create live region for screen reader announcements
   * @private
   */
  _createLiveRegion() {
    this.liveRegion = document.createElement("div");
    this.liveRegion.setAttribute("role", "status");
    this.liveRegion.setAttribute("aria-live", "polite");
    this.liveRegion.setAttribute("aria-atomic", "true");
    this.liveRegion.className = "vs-sr-only";
    document.body.appendChild(this.liveRegion);
  }

  /**
   * Setup initial ARIA attributes
   * @private
   */
  _setupARIA() {
    if (!this.selectionElement || !this.dropdownElement || !this.resultsElement)
      return;

    // Generate unique IDs
    const baseId = `vs-${Math.random().toString(36).substr(2, 9)}`;
    this._baseId = baseId;
    const resultsId = `${baseId}-results`;

    // Set IDs
    this.resultsElement.setAttribute("id", resultsId);

    // Selection element ARIA
    this.selectionElement.setAttribute("role", "combobox");
    this.selectionElement.setAttribute("aria-haspopup", "listbox");
    this.selectionElement.setAttribute("aria-expanded", "false");
    this.selectionElement.setAttribute("aria-owns", resultsId);
    this.selectionElement.setAttribute("aria-controls", resultsId);

    // Dropdown ARIA
    this.dropdownElement.setAttribute("role", "region");
    const language = this.options.get("language");
    this.dropdownElement.setAttribute(
      "aria-label",
      language.selectOptions || "Select options",
    );

    // Results ARIA
    this.resultsElement.setAttribute("role", "listbox");

    // Accessible name and description
    this._setupLabelling(baseId);
  }

  /**
   * Give the combobox the accessible name and description of the select
   * it replaces. The original select is hidden, so its <label> and its own
   * aria-* attributes would otherwise reach nobody.
   * @param {string} baseId - Prefix for generated ids
   * @private
   */
  _setupLabelling(baseId) {
    const select = this.instance.element;
    const selection = this.selectionElement;
    const labels = select.labels ? Array.from(select.labels) : [];

    // Name: explicit option first, then what the select itself declares,
    // then its <label> elements
    const ariaLabel = this.options.get("ariaLabel");
    if (ariaLabel) {
      selection.setAttribute(ARIA.LABEL, ariaLabel);
    } else if (select.getAttribute(ARIA.LABELLEDBY)) {
      selection.setAttribute(
        ARIA.LABELLEDBY,
        select.getAttribute(ARIA.LABELLEDBY),
      );
    } else if (select.getAttribute(ARIA.LABEL)) {
      selection.setAttribute(ARIA.LABEL, select.getAttribute(ARIA.LABEL));
    } else if (labels.length > 0) {
      const ids = labels.map((label, index) => {
        if (!label.id) {
          label.id = `${baseId}-label-${index}`;
          this._generatedLabelIds.push(label);
        }
        return label.id;
      });
      selection.setAttribute(ARIA.LABELLEDBY, ids.join(" "));
    }

    // Description
    const describedBy =
      this.options.get("ariaDescribedBy") ||
      select.getAttribute(ARIA.DESCRIBEDBY);
    if (describedBy) {
      selection.setAttribute(ARIA.DESCRIBEDBY, describedBy);
    }

    // A label click focuses its control. The hidden select cannot take
    // focus, so send it to the combobox instead.
    this._labels = labels;
    this._labelClickHandler = (e) => {
      const container = this.instance.container;
      if (this.instance.isDisabled) return;
      // Clicks inside the component (a label wrapping the select also
      // wraps the rendered container) are handled by the component itself
      if (container && container.contains(e.target)) return;

      this.instance.focus();
    };
    labels.forEach((label) => {
      label.addEventListener("click", this._labelClickHandler);
    });
  }

  /**
   * Announce message to screen readers
   * @param {string} message - Message to announce
   */
  announce(message) {
    if (!this.liveRegion) return;

    // Clear previous message
    this.liveRegion.textContent = "";

    // Set new message with a small delay to ensure screen reader picks it up.
    // Track the timeout so destroy() can cancel it — otherwise the callback
    // fires against the nulled liveRegion after the instance is destroyed.
    clearTimeout(this._announceTimeout);
    this._announceTimeout = setTimeout(() => {
      this._announceTimeout = null;
      if (this.liveRegion) {
        this.liveRegion.textContent = message;
      }
    }, 100);
  }

  /**
   * Announce results count
   * @param {number} count - Number of results
   */
  announceResultsCount(count) {
    const language = this.options.get("language");

    if (count === 0) {
      this.announce(language.noResultsAvailable);
    } else if (count === 1) {
      this.announce(language.resultsAvailable?.one || "1 result available");
    } else {
      const message =
        typeof language.resultsAvailable?.other === "function"
          ? language.resultsAvailable.other({ count })
          : `${count} results available`;
      this.announce(message);
    }
  }

  /**
   * Announce selection
   * @param {Object} item - Selected item
   */
  announceSelection(item) {
    if (!item) return;

    const language = this.options.get("language");
    const message =
      typeof language.selected === "function"
        ? language.selected({ text: item.text })
        : `Selected: ${item.text}`;

    this.announce(message);
  }

  /**
   * Update aria-activedescendant when navigating
   * @param {number} index - Index of highlighted item
   */
  updateActiveDescendant(index) {
    if (!this.selectionElement || !this.resultsElement) return;

    const results = this.resultsElement.querySelectorAll(".vs-result");

    if (index >= 0 && index < results.length) {
      const activeItem = results[index];

      // Ensure item has an ID
      if (!activeItem.id) {
        // Prefixed per instance: two selects on a page must not share ids
        activeItem.id = `${this._baseId || "vs"}-result-${index}`;
      }

      this.selectionElement.setAttribute(
        "aria-activedescendant",
        activeItem.id,
      );
    } else {
      this.selectionElement.removeAttribute("aria-activedescendant");
    }
  }

  /**
   * Update ARIA when dropdown opens
   */
  onOpen() {
    if (this.selectionElement) {
      this.selectionElement.setAttribute("aria-expanded", "true");
    }
  }

  /**
   * Update ARIA when dropdown closes
   */
  onClose() {
    if (this.selectionElement) {
      this.selectionElement.setAttribute("aria-expanded", "false");
      this.selectionElement.removeAttribute("aria-activedescendant");
    }
  }

  /**
   * Destroy the manager
   */
  destroy() {
    clearTimeout(this._announceTimeout);
    this._announceTimeout = null;

    // Leave the labels as they were found
    if (this._labelClickHandler) {
      this._labels.forEach((label) => {
        label.removeEventListener("click", this._labelClickHandler);
      });
      this._labelClickHandler = null;
    }
    this._generatedLabelIds.forEach((label) => {
      label.removeAttribute("id");
    });
    this._labels = [];
    this._generatedLabelIds = [];

    if (this.liveRegion && this.liveRegion.parentNode) {
      this.liveRegion.parentNode.removeChild(this.liveRegion);
    }
    this.liveRegion = null;
    this.selectionElement = null;
    this.dropdownElement = null;
    this.resultsElement = null;
  }
}

export default AccessibilityManager;
