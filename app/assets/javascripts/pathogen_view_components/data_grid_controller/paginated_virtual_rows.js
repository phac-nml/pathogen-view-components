import { CursorRowSource } from "pathogen_view_components/data_grid_controller/cursor_source";
import { PaginatedRowSource } from "pathogen_view_components/data_grid_controller/page_source";

const SCROLL_SETTLE_MS = 150;
// Held keys fire a programmatic scrollend per repeat (about every 33 ms).
const SCROLL_END_SETTLE_MS = 50;

export class PaginatedVirtualRows {
  #source;
  #cursorMode;
  #placeholderTemplate;
  // One placeholder per uncached row index, so each render frame reuses the
  // element already in the viewport instead of cloning a full row again.
  #placeholders = new Map();
  #fetchAbort = new AbortController();
  // Offset pages, so a request the user scrolled away from can be cancelled.
  #pageAborts = new Map();
  #failedPages = new Set();
  // Pages whose failure no retry can fix; scrolling must not re-request them.
  #refreshFailedPages = new Set();
  #fetchTimerId = null;
  #reportedWaiting = false;
  #cellSelector;
  #rowHeight;
  #visibleRange;
  #renderedRange = null;
  #onCacheChanged;
  #onRowsChanged;
  #onVisibleRowsChanged;
  #setBusy;
  #handleError;

  constructor({
    rows,
    contract,
    cellSelector,
    rowHeight,
    visibleRange,
    retainedRowIndex = () => null,
    onCacheChanged = () => {},
    onRowsChanged,
    onVisibleRowsChanged,
    setBusy,
    handleError,
  }) {
    this.#cursorMode = contract.mode === "cursor";
    const Source = this.#cursorMode ? CursorRowSource : PaginatedRowSource;
    this.#source = new Source({
      nextCursor: contract.nextCursor,
      url: contract.rowsUrl,
      pageSize: contract.pageSize,
      totalRows: contract.totalRows,
      searchParams: contract.searchParams,
      retainedRowIndex,
    });
    this.#source.seedFromRows(rows);
    this.#cellSelector = cellSelector;
    this.#placeholderTemplate = this.#createPlaceholderTemplate(rows[0]);
    this.#rowHeight = rowHeight;
    this.#visibleRange = visibleRange;
    this.#onCacheChanged = onCacheChanged;
    this.#onRowsChanged = onRowsChanged;
    this.#onVisibleRowsChanged = onVisibleRowsChanged;
    this.#setBusy = setBusy;
    this.#handleError = handleError;
  }

  get cursorMode() {
    return this.#cursorMode;
  }

  get hasMore() {
    return this.#source.hasMore;
  }

  loadNext() {
    return this.#fetchPages([this.#source.nextPage]);
  }

  retry() {
    this.#refreshFailedPages.clear();
    return this.#fetchPages([...this.#failedPages]);
  }

  get totalRows() {
    return this.#source.totalRows;
  }

  get pageSize() {
    return this.#source.pageSize;
  }

  getCachedRows() {
    return this.#source.getCachedRows();
  }

  rowAt(globalIndex) {
    const row = this.#source.getRow(globalIndex);
    if (row) {
      this.#placeholders.delete(globalIndex);
      return row;
    }

    let placeholder = this.#placeholders.get(globalIndex);
    if (!placeholder) {
      placeholder = this.#createPlaceholderRow(globalIndex);
      this.#placeholders.set(globalIndex, placeholder);
    }
    return placeholder;
  }

  afterRender(startIndex, endIndex, bufferRows) {
    this.#renderedRange = { startIndex, endIndex, bufferRows };
    this.#placeholders.forEach((_, index) => {
      if (index < startIndex - bufferRows || index >= endIndex + bufferRows) this.#placeholders.delete(index);
    });
    if (this.#evictRows()) this.#onCacheChanged();
  }

  handleScroll() {
    if (this.#fetchAbort.signal.aborted) return;

    this.#scheduleScrollSettledFetch();
  }

  // Requests the next cursor batch once the given row is within a page of the
  // loaded end, without waiting for scrolling to settle. Only the frontier is
  // requested here; restoring evicted batches still waits for the settle.
  loadFrontierNear(endIndex) {
    const total = this.#source.totalRows;
    if (!this.#cursorMode || endIndex < total - this.pageSize) return;

    // No checkpoint covers rows at or beyond the loaded end, so this range
    // resolves to the frontier batch alone, or nothing if it is in flight.
    this.flushRange(total, total + 1);
  }

  handleScrollEnd() {
    if (this.#fetchAbort.signal.aborted) return;

    this.#scheduleFlush(SCROLL_END_SETTLE_MS);
  }

  ensureRowLoaded(rowIndex) {
    if (!this.#source.needsRow(rowIndex)) return;

    const pageStart = Math.floor(rowIndex / this.pageSize) * this.pageSize;
    this.flushRange(pageStart, pageStart + this.pageSize);
  }

  flushRange(startIndex, endIndex) {
    if (this.#fetchAbort.signal.aborted || startIndex < 0 || endIndex <= startIndex) return;

    if (!this.#cursorMode) {
      const wanted = new Set(this.#source.wantedPagesForRange(startIndex, endIndex));
      this.#cancelPagesOutside(wanted);
      this.#forgetTransientFailuresOutside(wanted);
    }
    const missingPages = this.#source.missingPagesForRange(startIndex, endIndex);
    // Cursor loading pauses on any failure; offset pages retry transient
    // failures as the user scrolls, but never ones that need a refresh.
    const paused = this.#cursorMode ? this.#failedPages : this.#refreshFailedPages;
    return this.#fetchPages(missingPages.filter((page) => !paused.has(page)));
  }

  #fetchPages(pages) {
    if (this.#fetchAbort.signal.aborted || pages.length === 0) return Promise.resolve();
    const lifetime = this.#fetchAbort.signal;
    const waiting = this.#userIsWaiting();
    if (!this.#source.isFetching || (waiting && !this.#reportedWaiting)) this.#reportBusy(true, waiting);

    return Promise.all(
      pages.map((page) => {
        const controller = this.#cursorMode ? null : new AbortController();
        if (controller) this.#pageAborts.set(page, controller);
        const signal = controller ? controller.signal : lifetime;
        const request = this.#source.fetchPage(page, { signal });

        return request
          .then((result) => {
            if (signal.aborted || result.aborted) return;

            this.#failedPages.delete(page);
            this.#refreshFailedPages.delete(page);
            const evicted = this.#evictRows();
            if (result.cacheChanged || evicted) this.#onCacheChanged();
            this.#onRowsChanged({ hasPageErrors: this.#failedPages.size > 0 });

            const pageStart = (page - 1) * this.pageSize;
            const pageEnd = pageStart + this.pageSize;
            const { startIndex: visibleStart, endIndex: visibleEnd } = this.#visibleRange();
            const overlapsVisible = pageEnd > visibleStart && pageStart < visibleEnd;

            if (this.#cursorMode || overlapsVisible) this.#onVisibleRowsChanged();
          })
          .catch((error) => {
            if (signal.aborted || error.name === "AbortError") return;

            this.#failedPages.add(page);
            if (error.refreshRequired) this.#refreshFailedPages.add(page);
            this.#handleError(error);
          })
          .finally(() => {
            if (this.#pageAborts.get(page) === controller) this.#pageAborts.delete(page);
            if (lifetime.aborted) return;

            const busy = this.#source.isFetching;
            this.#reportBusy(busy, busy && this.#userIsWaiting());
          });
      }),
    );
  }

  disconnect() {
    if (this.#fetchAbort.signal.aborted) return;

    this.#fetchAbort.abort();
    this.#pageAborts.forEach((controller) => controller.abort());
    this.#pageAborts.clear();
    if (this.#fetchTimerId) clearTimeout(this.#fetchTimerId);
    this.#fetchTimerId = null;
    this.#reportBusy(false, false);
  }

  #reportBusy(busy, waiting) {
    this.#reportedWaiting = waiting;
    this.#setBusy(busy, waiting);
  }

  // The user is waiting when a row in view is still a placeholder, or when a
  // cursor grid's loaded end is in view. Other requests load ahead of the user
  // and should not interrupt a screen reader.
  #userIsWaiting() {
    const { startIndex, endIndex } = this.#visibleRange();
    if (this.#cursorMode && endIndex >= this.#source.totalRows && this.#source.hasMore) return true;

    for (let index = startIndex; index < endIndex; index += 1) {
      if (!this.#source.getRow(index)) return true;
    }
    return false;
  }

  #evictRows() {
    if (!this.#renderedRange) return false;

    // Controller range indexes may be invalid while the next render is scheduled.
    const { startIndex, endIndex, bufferRows } = this.#renderedRange;
    return this.#source.evictOutsideRange(startIndex, endIndex, bufferRows);
  }

  #scheduleScrollSettledFetch() {
    this.#scheduleFlush(SCROLL_SETTLE_MS);
  }

  #scheduleFlush(delay) {
    if (this.#fetchTimerId) clearTimeout(this.#fetchTimerId);
    this.#fetchTimerId = setTimeout(() => {
      this.#fetchTimerId = null;
      this.#flushCurrentRange();
    }, delay);
  }

  // A request still in flight for a position the user has left only costs
  // bandwidth and main-thread parsing when it lands, so cancel it.
  #cancelPagesOutside(wanted) {
    this.#pageAborts.forEach((controller, page) => {
      if (wanted.has(page)) return;
      controller.abort();
      this.#pageAborts.delete(page);
    });
  }

  // An offset page that failed transiently is requested again when the user
  // scrolls back to it, so a failure the user has left no longer needs Retry.
  #forgetTransientFailuresOutside(wanted) {
    if (this.#failedPages.size === 0) return;

    this.#failedPages.forEach((page) => {
      if (!wanted.has(page) && !this.#refreshFailedPages.has(page)) this.#failedPages.delete(page);
    });
    if (this.#failedPages.size === 0) this.#onRowsChanged({ hasPageErrors: false });
  }

  #flushCurrentRange() {
    const { startIndex, endIndex } = this.#visibleRange();
    this.flushRange(startIndex, endIndex);
  }

  #createPlaceholderTemplate(firstRow) {
    if (!firstRow) return null;

    const template = firstRow.cloneNode(true);
    template.querySelectorAll(this.#cellSelector).forEach((cell) => {
      cell.textContent = "";
      cell.setAttribute("tabindex", "-1");
      cell.removeAttribute("data-pathogen--data-grid-active");
    });
    return template;
  }

  #createPlaceholderRow(globalIndex) {
    const dataRowIndex = globalIndex + 1;
    const ariaRowIndex = globalIndex + 2;
    const rowHeight = this.#rowHeight();

    if (this.#placeholderTemplate) {
      const row = this.#placeholderTemplate.cloneNode(true);
      row.dataset.pvcDataGridGlobalRowIndex = String(globalIndex);
      row.setAttribute("aria-rowindex", String(ariaRowIndex));
      row.setAttribute("aria-busy", "true");
      row.style.height = `${rowHeight}px`;
      row.style.minHeight = `${rowHeight}px`;
      row.querySelectorAll(this.#cellSelector).forEach((cell) => {
        cell.setAttribute("data-pathogen--data-grid-row-index", String(dataRowIndex));
      });
      return row;
    }

    const row = document.createElement("div");
    row.className = "pvc-data-grid__row flex min-w-max";
    row.setAttribute("role", "row");
    row.setAttribute("aria-rowindex", String(ariaRowIndex));
    row.setAttribute("aria-busy", "true");
    row.dataset.pvcDataGridGlobalRowIndex = String(globalIndex);
    row.style.height = `${rowHeight}px`;
    row.style.minHeight = `${rowHeight}px`;
    return row;
  }
}
