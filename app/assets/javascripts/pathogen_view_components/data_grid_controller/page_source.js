import {
  PageCache,
  pagesForRowRange,
  pagesForRowRangeWithPrefetch,
} from "pathogen_view_components/data_grid_controller/page_cache";
import { INTERACTIVE_SELECTOR } from "pathogen_view_components/data_grid_controller/widget_mode";

const ROW_SELECTOR = '[role="row"]';
const ACTIVE_ATTRIBUTE = "data-pathogen--data-grid-active";
const TAB_STOP_SELECTOR = `[role="gridcell"], [role="rowheader"], [tabindex], ${INTERACTIVE_SELECTOR}`;

// The controller owns the grid's single tab stop. A fragment may arrive marked
// active (for example when the endpoint's grid has its own first row), so every
// cell and widget starts out of the tab order.
function deactivate(container) {
  container.querySelectorAll(`[${ACTIVE_ATTRIBUTE}]`).forEach((cell) => cell.removeAttribute(ACTIVE_ATTRIBUTE));
  container.querySelectorAll(TAB_STOP_SELECTOR).forEach((element) => {
    element.tabIndex = -1;
  });
}
const DEFAULT_PREFETCH_PAGES = 2;

/**
 * Parses fetched row HTML fragments into global-indexed row elements.
 * @param {object} payload
 * @param {Array<{ index: number, html: string }>} payload.rows
 * @returns {Map<number, HTMLElement>}
 */
export function parseRows(payload) {
  const rows = new Map();
  if (!payload || !Array.isArray(payload.rows)) return rows;

  const entries = payload.rows.filter(
    (entry) => Number.isInteger(entry?.index) && entry.index >= 0 && typeof entry.html === "string",
  );
  if (entries.length === 0) return rows;

  // One parse for the whole page is about three times faster than one per
  // entry. It is only trusted when every row lines up with its own entry: an
  // entry with no row or extra rows would shift later rows onto the wrong
  // index, so then each entry is parsed on its own.
  const container = document.createElement("div");
  container.innerHTML = entries.map((entry) => entry.html).join("");
  const parsed = container.querySelectorAll(ROW_SELECTOR);
  const aligned =
    parsed.length === entries.length && entries.every((entry, index) => rowMatches(parsed[index], entry.index));

  if (aligned) {
    entries.forEach((entry, index) => rows.set(entry.index, parsed[index]));
  } else {
    entries.forEach((entry) => {
      container.innerHTML = entry.html;
      const entryRows = container.querySelectorAll(ROW_SELECTOR);
      if (entryRows.length === 1 && rowMatches(entryRows[0], entry.index)) rows.set(entry.index, entryRows[0]);
    });
  }

  rows.forEach((row) => deactivate(row));
  return rows;
}

function rowMatches(row, globalIndex) {
  return (
    row.dataset.pvcDataGridGlobalRowIndex === String(globalIndex) &&
    row.getAttribute("aria-rowindex") === String(globalIndex + 2)
  );
}

// Builds a rows request URL: caller search params are overlaid first, then
// pagination params win (a null-valued param is deleted rather than set).
export function buildRowsUrl({ url, origin = window.location.origin, searchParams, params }) {
  const requestUrl = new URL(url, origin);
  // Row responses are inserted as HTML, so they may only come from this origin.
  if (requestUrl.origin !== new URL(origin).origin) {
    throw rowsError("Rows can only be loaded from the same origin as the page.", true);
  }
  const base = searchParams instanceof URLSearchParams ? searchParams : new URLSearchParams(searchParams || undefined);
  new Set(base.keys()).forEach((key) => {
    requestUrl.searchParams.delete(key);
    base.getAll(key).forEach((value) => requestUrl.searchParams.append(key, value));
  });
  for (const [key, value] of Object.entries(params)) {
    requestUrl.searchParams.delete(key);
    if (value !== null && value !== undefined) requestUrl.searchParams.set(key, String(value));
  }
  return requestUrl;
}

// Client errors mean the request itself can no longer succeed: the query or
// cursor no longer matches (400/409/410/422) or the session ended (401/403).
// Retrying them is futile; the user needs a fresh result set.
const REFRESH_REQUIRED_STATUSES = new Set([400, 401, 403, 409, 410, 422]);

export function rowsError(message, refreshRequired) {
  const error = new Error(message);
  error.refreshRequired = refreshRequired;
  return error;
}

// Fetches and decodes a rows payload, classifying failures for recovery.
export async function fetchRowsPayload(fetchFn, url, signal) {
  const response = await fetchFn(url, { headers: { Accept: "application/json" }, signal });
  if (!response.ok) {
    throw rowsError(
      `Failed to fetch virtual grid rows (status ${response.status})`,
      REFRESH_REQUIRED_STATUSES.has(response.status),
    );
  }

  try {
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw error;
    // An expired session typically redirects to an HTML sign-in page.
    throw rowsError("The virtual grid rows response was not JSON.", true);
  }
}

// Deduplicates concurrent requests for the same key, clearing the entry once settled.
export function trackInFlight(map, key, start) {
  if (map.has(key)) return map.get(key);
  const request = start().finally(() => map.delete(key));
  map.set(key, request);
  return request;
}

export class PaginatedRowSource {
  #cache;
  #inFlight = new Map();
  #fetchFn;
  #origin;
  #parseRows;
  #prefetchPages;
  #retainedRowIndex;
  #searchParams;
  #totalRows;
  #url;
  #pageSize;

  constructor({
    url,
    pageSize,
    totalRows,
    searchParams = null,
    prefetchPages = DEFAULT_PREFETCH_PAGES,
    retainedRowIndex = () => null,
    cache = new PageCache(),
    fetchFn = (...args) => fetch(...args),
    origin = window.location.origin,
    rowParser = parseRows,
  }) {
    this.#cache = cache;
    this.#fetchFn = fetchFn;
    this.#origin = origin;
    this.#parseRows = rowParser;
    this.#prefetchPages = prefetchPages;
    this.#retainedRowIndex = retainedRowIndex;
    this.#searchParams = new URLSearchParams(searchParams || undefined);
    this.#totalRows = totalRows;
    this.#url = url;
    this.#pageSize = pageSize;
  }

  get totalRows() {
    return this.#totalRows;
  }

  get pageSize() {
    return this.#pageSize;
  }

  get isFetching() {
    return this.#inFlight.size > 0;
  }

  get hasMore() {
    return false;
  }

  seedFromRows(rows) {
    this.#cache.seedFromRows(rows);
  }

  getRow(globalIndex) {
    return this.#cache.getRow(globalIndex);
  }

  getCachedRows() {
    return this.#cache.getCachedRows();
  }

  needsRow(globalIndex) {
    if (!Number.isFinite(globalIndex) || globalIndex < 0 || globalIndex >= this.#totalRows) return false;

    return this.#cache.getRow(globalIndex) === null;
  }

  evictOutsideRange(startIndex, endIndex, bufferRows) {
    // Retain the rows we intentionally prefetch (see #prefetchPages) so scrolling
    // does not re-request pages that were just fetched and evicted. This matters
    // most for horizontal scrolling, which never changes the visible row range yet
    // still triggers a scroll-settled fetch. The extra page absorbs the visible
    // range's offset from a page boundary so every prefetched page is kept whole.
    const prefetchBuffer = (this.#prefetchPages + 1) * this.#pageSize;
    const retainRows = Math.max(bufferRows, prefetchBuffer);
    return this.#cache.evictOutsideRange(startIndex, endIndex, retainRows, this.#totalRows, this.#retainedRowIndex());
  }

  // Pages a range needs, including prefetch, whether cached or not.
  wantedPagesForRange(startIndex, endIndex) {
    return pagesForRowRangeWithPrefetch(startIndex, endIndex, this.#pageSize, this.#prefetchPages, this.#totalRows);
  }

  missingPagesForRange(startIndex, endIndex) {
    if (startIndex < 0 || endIndex <= startIndex) return [];

    const pages = pagesForRowRangeWithPrefetch(
      startIndex,
      endIndex,
      this.#pageSize,
      this.#prefetchPages,
      this.#totalRows,
    );
    const visiblePages = new Set(pagesForRowRange(startIndex, endIndex, this.#pageSize));

    return pages
      .filter((page) => this.#needsPage(page))
      .sort((left, right) => {
        const leftVisible = visiblePages.has(left) ? 0 : 1;
        const rightVisible = visiblePages.has(right) ? 0 : 1;
        return leftVisible - rightVisible;
      });
  }

  fetchPage(page, { signal } = {}) {
    return trackInFlight(this.#inFlight, page, () => this.#requestPage(page, signal));
  }

  #needsPage(page) {
    if (this.#inFlight.has(page)) return false;

    return this.#cache.needsPage(page, this.#pageSize, this.#totalRows);
  }

  #coversPage(rows, page) {
    const start = (page - 1) * this.#pageSize;
    const end = Math.min(start + this.#pageSize, this.#totalRows);
    if (rows.size !== end - start) return false;

    for (let index = start; index < end; index += 1) {
      if (!rows.has(index)) return false;
    }
    return true;
  }

  async #requestPage(page, signal) {
    const requestUrl = buildRowsUrl({
      url: this.#url,
      origin: this.#origin,
      searchParams: this.#searchParams,
      params: { page, limit: this.#pageSize },
    });

    try {
      const payload = await fetchRowsPayload(this.#fetchFn, requestUrl.toString(), signal);
      if (signal?.aborted) return { rows: new Map(), aborted: true };

      const rows = this.#parseRows(payload);
      if (!this.#coversPage(rows, page)) {
        // A shrunken result, a clamped limit or a mismatched page size. The
        // missing rows would otherwise stay as loading placeholders forever.
        throw rowsError("The page response no longer matches this grid.", true);
      }
      const cacheChanged = this.#cache.storeRows(rows, this.#retainedRowIndex());

      return { rows, aborted: false, cacheChanged };
    } catch (error) {
      if (signal?.aborted || error.name === "AbortError") {
        return { rows: new Map(), aborted: true };
      }

      throw error;
    }
  }
}
