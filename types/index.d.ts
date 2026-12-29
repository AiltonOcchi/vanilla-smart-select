/**
 * Type definitions for vanilla-smart-select.
 *
 * Written by hand: the library is plain JavaScript. Keep this file in sync
 * with src/ and API.md when the public surface changes (types/test.ts is
 * checked by `npm run test:types`).
 */

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

/** An item as given to the library (`data`, `addOption`, AJAX results). */
export interface DataItem {
  /** Value of the item. Falls back to `text` when omitted. */
  id?: string | number;
  text?: string | number;
  disabled?: boolean;
  selected?: boolean;
  /** Present on a group; a group itself cannot be selected. */
  children?: DataItem[];
  /** Custom properties are kept and handed to templates and matchers. */
  [key: string]: unknown;
}

/** An item as the library hands it back (events, `getSelected()`, templates). */
export interface NormalizedItem {
  id: string | number;
  /** Always a string, even when the item was given a number. */
  text: string;
  disabled: boolean;
  selected: boolean;
  children?: NormalizedItem[];
  /** The `<option>` (or `<optgroup>`) behind the item, when there is one. */
  element?: HTMLOptionElement | HTMLOptGroupElement;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// i18n
// ---------------------------------------------------------------------------

export type LanguageString<Args> = string | ((args: Args) => string);

export interface Language {
  noResults: string;
  searching: string;
  searchPlaceholder: string;
  inputTooShort: LanguageString<{ minimum: number }>;
  inputTooLong: LanguageString<{ excess: number }>;
  maximumSelected: LanguageString<{ maximum: number }>;
  loading: string;
  loadingMore: string;
  errorLoading: string;
  createNewTag: LanguageString<{ term: string }>;
  tagAdded: LanguageString<{ text: string }>;
  loadMore: string;
  searchLabel: string;
  clearSelection: string;
  removeItem: LanguageString<{ text: string }>;
  selectOptions: string;
  noResultsAvailable: string;
  resultsAvailable: {
    one: string;
    other: LanguageString<{ count: number }>;
  };
  selected: LanguageString<{ text: string }>;
}

/** Locale codes bundled with the library. Regional variants fall back to the base language. */
export type LocaleCode = 'en' | 'pt-BR' | 'es' | (string & {});

/** Language object for a locale code; English when the code is unknown. */
export function getLanguage(locale?: LocaleCode | null): Language;
/** Best bundled locale for the browser; `'en'` outside a browser. */
export function detectBrowserLanguage(): string;
export function getAvailableLanguages(): string[];

export const i18n: {
  LANGUAGES: Record<string, Language>;
  getLanguage: typeof getLanguage;
  detectBrowserLanguage: typeof detectBrowserLanguage;
  getAvailableLanguages: typeof getAvailableLanguages;
  isLanguageAvailable(locale: string): boolean;
};

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface AjaxParams {
  term: string;
  page: number;
}

export interface AjaxResults {
  results: DataItem[];
  pagination?: { more: boolean };
}

/** What `transport` may return. `abort()` is optional. */
export type AjaxRequest<T = unknown> = Promise<T> & { abort?: () => void };

export interface AjaxOptions<Response = any, RequestData = any> {
  url?: string;
  method?: string;
  dataType?: string;
  /** Delay, in milliseconds, between typing and the request. Default 250. */
  delay?: number;
  headers?: Record<string, string>;
  cache?: boolean;
  /** Builds the request parameters from the search term and page. */
  data?: (params: AjaxParams) => RequestData;
  /** Maps the response to `{ results, pagination }`. */
  processResults?: (response: Response, params: AjaxParams) => AjaxResults;
  /** Replaces the default `fetch` transport. */
  transport?: (
    params: RequestData,
    config: AjaxOptions<Response, RequestData>
  ) => AjaxRequest<Response>;
}

export type MatchStrategy = 'startsWith' | 'contains' | 'exact';

export interface VanillaSmartSelectOptions {
  // Display
  placeholder?: string;
  theme?: string;
  width?: string;
  containerCssClass?: string;
  dropdownCssClass?: string;

  // Behavior
  multiple?: boolean;
  searchable?: boolean;
  allowClear?: boolean;
  disabled?: boolean;
  closeOnSelect?: boolean;

  // Data
  data?: DataItem[] | null;

  // Search
  searchMinimumLength?: number;
  /** Delay, in milliseconds, between typing and filtering. Default 250. */
  searchDelay?: number;
  searchPlaceholder?: string | null;
  matcher?: ((term: string, item: NormalizedItem) => boolean) | null;
  matchStrategy?: MatchStrategy;

  // Templates
  templateResult?: ((item: NormalizedItem) => string | HTMLElement) | null;
  templateSelection?: ((item: NormalizedItem) => string | HTMLElement) | null;
  /**
   * Applied to strings returned by the templates before they are inserted
   * as HTML. The default returns the markup unchanged: pass a real escape
   * function when templates include untrusted data.
   */
  escapeMarkup?: (markup: string) => string;

  // Dropdown
  /** Element, or selector of the element, that receives the dropdown. */
  dropdownParent?: HTMLElement | string | null;

  // AJAX
  ajax?: AjaxOptions | null;

  // Tagging
  tags?: boolean;
  createTag?: (params: { term: string }) => DataItem | null;
  insertTag?: (data: DataItem[], tag: DataItem) => void;

  // i18n
  /** A locale code, or an object merged over the detected language. */
  language?: LocaleCode | Partial<Language>;

  // Accessibility
  ariaLabel?: string | null;
  ariaDescribedBy?: string | null;

  /** Maximum number of selected items in a multiple select. 0 = unlimited. */
  maximumSelectionLength?: number;

  // Callbacks (`this` is the instance)
  onInit?: ((this: VanillaSmartSelect) => void) | null;
  onOpen?: ((this: VanillaSmartSelect) => void) | null;
  onClose?: ((this: VanillaSmartSelect) => void) | null;
  onChange?:
    | ((this: VanillaSmartSelect, value: SelectValue) => void)
    | null;
  onSelect?: ((this: VanillaSmartSelect, item: NormalizedItem) => void) | null;
  onUnselect?:
    | ((this: VanillaSmartSelect, item: NormalizedItem) => void)
    | null;
  onClear?: ((this: VanillaSmartSelect) => void) | null;
}

/** `string | null` for a single select, `string[]` for a multiple one. */
export type SelectValue = string | string[] | null;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const EVENTS: {
  readonly INIT: 'vs:init';
  readonly DESTROY: 'vs:destroy';
  readonly SELECT: 'vs:select';
  readonly SELECTING: 'vs:selecting';
  readonly UNSELECT: 'vs:unselect';
  readonly UNSELECTING: 'vs:unselecting';
  readonly CHANGE: 'vs:change';
  readonly CLEAR: 'vs:clear';
  readonly CLEARING: 'vs:clearing';
  readonly SELECTION_LIMIT_REACHED: 'vs:selectionLimitReached';
  readonly OPEN: 'vs:open';
  readonly OPENING: 'vs:opening';
  readonly CLOSE: 'vs:close';
  readonly CLOSING: 'vs:closing';
  readonly QUERY: 'vs:query';
  readonly RESULTS: 'vs:results';
  readonly DATA_LOADED: 'vs:dataLoaded';
  readonly AJAX_LOADING: 'vs:ajaxLoading';
  readonly AJAX_SUCCESS: 'vs:ajaxSuccess';
  readonly AJAX_ERROR: 'vs:ajaxError';
  readonly FOCUS: 'vs:focus';
  readonly BLUR: 'vs:blur';
};

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

export const KEYS: {
  readonly BACKSPACE: 8;
  readonly TAB: 9;
  readonly ENTER: 13;
  readonly SHIFT: 16;
  readonly CTRL: 17;
  readonly ALT: 18;
  readonly ESC: 27;
  readonly SPACE: 32;
  readonly PAGE_UP: 33;
  readonly PAGE_DOWN: 34;
  readonly END: 35;
  readonly HOME: 36;
  readonly LEFT: 37;
  readonly UP: 38;
  readonly RIGHT: 39;
  readonly DOWN: 40;
  readonly DELETE: 46;
};

/** ARIA attribute and role names used by the library. */
export const ARIA: Readonly<Record<string, string>>;

/** Default value of every option. */
export const DEFAULTS: Readonly<Required<VanillaSmartSelectOptions>> &
  Readonly<Record<string, unknown>>;

// ---------------------------------------------------------------------------
// Classes
// ---------------------------------------------------------------------------

export class EventEmitter {
  on(eventName: string, handler: (data?: any) => void): this;
  once(eventName: string, handler: (data?: any) => void): this;
  /** Without a handler, removes every listener of the event. */
  off(eventName: string, handler?: (data?: any) => void): this;
  emit(eventName: string, data?: unknown): this;
  /**
   * Dispatches a DOM CustomEvent on the element.
   * @returns false when a listener called `preventDefault()`.
   */
  trigger(
    element: Element,
    eventName: string,
    detail?: unknown,
    options?: CustomEventInit
  ): boolean;
  removeAllListeners(): this;
  listenerCount(eventName: string): number;
  eventNames(): string[];
}

export class Options {
  constructor(options?: VanillaSmartSelectOptions, defaults?: object);
  get<K extends keyof VanillaSmartSelectOptions>(
    key: K
  ): VanillaSmartSelectOptions[K];
  get(key: string): unknown;
  set(key: string, value: unknown): this;
  merge(options: VanillaSmartSelectOptions): this;
  getAll(): Record<string, unknown>;
  has(key: string): boolean;
}

export class VanillaSmartSelect extends EventEmitter {
  /**
   * @param element A `<select>` element or a selector for one.
   * @throws When the element is not a `<select>` attached to a parent.
   */
  constructor(
    element: HTMLSelectElement | string,
    options?: VanillaSmartSelectOptions
  );

  /** The original `<select>`. */
  readonly element: HTMLSelectElement;
  /** The rendered container, inserted right after the `<select>`. */
  readonly container: HTMLElement;
  readonly options: Options;
  readonly isDisabled: boolean;

  /** Current value: `string | null` (single) or `string[]` (multiple). */
  val(): SelectValue;
  /** Sets the value. `null` or `[]` clears the selection. */
  val(value: string | number | Array<string | number> | null): this;

  /** The current items. */
  data(): NormalizedItem[];
  /** Replaces the items. */
  data(data: DataItem[]): this;

  open(): void;
  /** Pass `{ focus: false }` to leave focus where it is. */
  close(options?: { focus?: boolean }): void;
  toggle(): void;
  isOpen(): boolean;

  enable(): void;
  disable(): void;
  focus(): void;

  select(id: string | number): this;
  unselect(id: string | number): this;
  clear(): this;
  /** The selected item (single), items (multiple) or `null`. */
  getSelected(): NormalizedItem | NormalizedItem[] | null;

  addOption(option: DataItem): this;
  removeOption(id: string | number): this;
  /** Reads options and selection again from the `<select>`. */
  refresh(): this;

  checkValidity(): boolean;
  reportValidity(): boolean;
  setCustomValidity(message: string): this;
  validationMessage(): string;
  willValidate(): boolean;

  updateLanguage(language: LocaleCode | Partial<Language>): this;
  destroy(): void;

  // The named exports are also available on the class, which is what the
  // <script> build exposes as `window.VanillaSmartSelect`.
  static vanillaSmartSelect: typeof vanillaSmartSelect;
  static EventEmitter: typeof EventEmitter;
  static Options: typeof Options;
  static EVENTS: typeof EVENTS;
  static ARIA: typeof ARIA;
  static KEYS: typeof KEYS;
  static DEFAULTS: typeof DEFAULTS;
  static dom: typeof dom;
  static decorators: typeof decorators;
  static removeDiacritics: typeof removeDiacritics;
  static diacritics: typeof diacritics;
  static i18n: typeof i18n;
  static getLanguage: typeof getLanguage;
  static detectBrowserLanguage: typeof detectBrowserLanguage;
  static getAvailableLanguages: typeof getAvailableLanguages;
}

/** Shorthand for `new VanillaSmartSelect(element, options)`. */
export function vanillaSmartSelect(
  element: HTMLSelectElement | string,
  options?: VanillaSmartSelectOptions
): VanillaSmartSelect;

export default VanillaSmartSelect;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

/** Map from accented characters to their plain equivalents. */
export const diacritics: Record<string, string>;
export function removeDiacritics(text: string): string;

/** DOM helpers used internally, exposed for integrators. */
export const dom: {
  createElement(
    tag: string,
    attributes?: Record<string, unknown>,
    children?: unknown
  ): HTMLElement;
  querySelector(selector: string, context?: ParentNode): Element | null;
  querySelectorAll(selector: string, context?: ParentNode): Element[];
  removeElement(element: Element): void;
  emptyElement(element: Element): void;
  escapeHtml(text: string): string;
  [helper: string]: (...args: any[]) => any;
};

/** Function helpers used internally, exposed for integrators. */
export const decorators: {
  debounce<F extends (...args: any[]) => any>(
    func: F,
    wait?: number,
    immediate?: boolean
  ): F;
  throttle<F extends (...args: any[]) => any>(func: F, wait?: number): F;
  once<F extends (...args: any[]) => any>(func: F): F;
  memoize<F extends (...args: any[]) => any>(
    func: F,
    resolver?: (...args: any[]) => unknown
  ): F;
  delay(func: (...args: any[]) => any, wait?: number): unknown;
  negate<F extends (...args: any[]) => boolean>(predicate: F): F;
};

// ---------------------------------------------------------------------------
// DOM events fired on the <select>
// ---------------------------------------------------------------------------

export interface VanillaSmartSelectEventMap {
  'vs:init': CustomEvent<{ instance: VanillaSmartSelect }>;
  'vs:destroy': CustomEvent<null>;
  /** Cancelable: `preventDefault()` stops the selection. */
  'vs:selecting': CustomEvent<{ data: NormalizedItem }>;
  'vs:select': CustomEvent<{ data: NormalizedItem }>;
  /** Cancelable: `preventDefault()` keeps the item selected. */
  'vs:unselecting': CustomEvent<{ data: NormalizedItem }>;
  'vs:unselect': CustomEvent<{ data: NormalizedItem }>;
  'vs:change': CustomEvent<{ value: SelectValue }>;
  /** Cancelable. */
  'vs:clearing': CustomEvent<unknown>;
  'vs:clear': CustomEvent<null>;
  /** Cancelable. */
  'vs:opening': CustomEvent<unknown>;
  'vs:open': CustomEvent<null>;
  /** Cancelable. */
  'vs:closing': CustomEvent<unknown>;
  'vs:close': CustomEvent<null>;
  'vs:query': CustomEvent<{ term: string }>;
  'vs:results': CustomEvent<{ results: NormalizedItem[] }>;
  'vs:ajaxLoading': CustomEvent<{ params: AjaxParams }>;
  'vs:ajaxSuccess': CustomEvent<{
    results: { results: NormalizedItem[]; pagination: { more: boolean } };
    params: AjaxParams;
  }>;
  'vs:ajaxError': CustomEvent<{ error: unknown; params: AjaxParams }>;
  'vs:selectionLimitReached': CustomEvent<unknown>;
}

declare global {
  interface HTMLElementEventMap extends VanillaSmartSelectEventMap {}
}
