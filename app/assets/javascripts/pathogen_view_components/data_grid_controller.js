import { Controller } from "@hotwired/stimulus";

import {
  columnIndexOf,
  firstDataCell,
  nextCellForKey,
  nextVirtualCoordinate,
  rowIndexOf,
} from "pathogen_view_components/data_grid_controller/navigation";

import { ensureCellFullyVisible } from "pathogen_view_components/data_grid_controller/scroll";

import {
  activateInteractiveElement,
  consumesArrowKeys,
  focusInteractiveElement,
  handleInteractiveKeydown,
  hasInteractiveElements,
  interactiveElements,
  resolveInteractiveTarget,
} from "pathogen_view_components/data_grid_controller/widget_mode";

import { PaginationCoordinator } from "pathogen_view_components/data_grid_controller/pagination_coordinator";
import { VirtualViewport } from "pathogen_view_components/data_grid_controller/virtual_viewport";
import { CellIndex } from "pathogen_view_components/data_grid_controller/cell_index";

const CELL_SELECTOR = '[data-pathogen--data-grid-target~="cell"]';
const ACTIVE_CELL_SELECTOR = `${CELL_SELECTOR}[data-pathogen--data-grid-active="true"]`;
const FOCUSABLE_CELL_SELECTOR = `${CELL_SELECTOR}[tabindex="0"]`;

const NAVIGATION_KEYS = new Set([
  "ArrowRight",
  "ArrowLeft",
  "ArrowDown",
  "ArrowUp",
  "Home",
  "End",
  "PageDown",
  "PageUp",
]);

const NATIVE_CLICK_SELECTOR = 'label, summary, [contenteditable]:not([contenteditable="false"])';
const ENTER_WIDGET_MODE_KEYS = new Set(["Enter", "F2"]);
const GRID_EDGE_SHORTCUT_KEYS = new Set(["Home", "End"]);

export default class extends Controller {
  static targets = [
    "cell",
    "grid",
    "scrollContainer",
    "viewport",
    "scrollHint",
    "virtualStatus",
    "errorState",
    "errorMessage",
    "paginationStatus",
    "paginationPosition",
    "paginationRetry",
    "paginationRefresh",
  ];
  #abortController = null;
  // Tracks the previously-active cell so #setActiveCell only touches two cells per call.
  #lastActiveCell = null;
  #pendingFocusCoordinate = null;
  #paginationCoordinator = null;

  #virtualViewport = null;

  #cellIndex = new CellIndex(() => this.#readCells());

  connect() {
    this.#abortController?.abort();
    this.#abortController = new AbortController();
    this.#bindEvents(this.#abortController.signal);
    this.#hideErrorState();

    try {
      if (this.#isVirtual()) {
        this.#initVirtualMode();
      }

      this.#syncScrollAffordance();
    } catch (error) {
      this.#reportError(error);
    }
  }

  disconnect() {
    this.#teardown();
  }

  #teardown() {
    this.#abortController?.abort();
    this.#abortController = null;
    this.#virtualViewport?.disconnect();
    this.#virtualViewport = null;
    this.#pendingFocusCoordinate = null;
    this.#paginationCoordinator?.reset();
    this.#paginationCoordinator = null;
    this.#lastActiveCell = null;
    this.#invalidateCellCaches();
    this.element.removeAttribute("data-virtual-ready");
  }

  cellTargetConnected() {
    if (!this.#virtualViewport) this.#invalidateCellCaches();
  }

  cellTargetDisconnected() {
    if (!this.#virtualViewport) this.#invalidateCellCaches();
  }

  handleFocusin(event) {
    const cell = this.#resolveCell(event.target);
    if (!cell) return;

    this.#pendingFocusCoordinate = null;
    this.#setActiveCell(cell);

    const interactiveTarget = resolveInteractiveTarget(event.target, cell);
    if (interactiveTarget) {
      activateInteractiveElement(cell, interactiveTarget);
    }
  }

  handleClick(event) {
    this.#paginationCoordinator?.resetBoundaryIntent();
    const cell = this.#resolveCell(event.target);
    if (!cell) return;

    const interactiveTarget = resolveInteractiveTarget(event.target, cell);
    if (interactiveTarget) {
      this.#setActiveCell(cell);
      activateInteractiveElement(cell, interactiveTarget);
      return;
    }

    // Prevent default to avoid text-selection flicker when clicking to focus a
    // plain cell. Labels, summaries and editable regions act on click itself.
    if (!event.target.closest(NATIVE_CLICK_SELECTOR)) event.preventDefault();
    this.#focusCell(cell);
  }

  handleKeydown(event) {
    this.#paginationCoordinator?.resetBoundaryIntent();
    if (!this.hasGridTarget) return;

    const targetCell = this.#resolveCell(event.target);
    if (!targetCell) return;

    // A virtual grid's keydown target is the focused cell; resolving it through
    // the cell index would rebuild an index of every cached cell per key press.
    const activeCell = this.#isVirtual() ? targetCell : this.#activeCell();
    if (!activeCell) return;

    if (event.defaultPrevented) return;

    // Alt combinations and Ctrl/Command with anything but Home/End are browser
    // and system shortcuts (history, tab switching, line edges); leave them.
    const commandKey = event.ctrlKey || event.metaKey;
    const isGridEdge = commandKey && GRID_EDGE_SHORTCUT_KEYS.has(event.key);
    if (event.altKey || (commandKey && !isGridEdge)) return;

    const isInteractiveTarget = resolveInteractiveTarget(event.target, activeCell) !== null;

    // Text fields own Ctrl/Command+Home and End for caret movement.
    if (isInteractiveTarget && (!isGridEdge || consumesArrowKeys(event.target))) {
      handleInteractiveKeydown(event, activeCell, {
        exitWidgetMode: (cell) => this.#focusCell(cell),
        moveToInteractiveCell: (cell, direction) => this.#focusAdjacentInteractiveCell(cell, direction),
      });
      return;
    }

    if (hasInteractiveElements(activeCell) && ENTER_WIDGET_MODE_KEYS.has(event.key)) {
      if (focusInteractiveElement(activeCell, null, (cell) => this.#scrollCellIntoView(cell))) {
        event.preventDefault();
      }
      return;
    }

    // Space on a cell would scroll the container a page while focus stays put.
    if (event.key === " " && event.target === activeCell) {
      event.preventDefault();
      return;
    }

    if (!NAVIGATION_KEYS.has(event.key)) return;

    if (this.#navigateCursorBoundary(event, activeCell)) return;

    if (this.#isVirtual()) {
      const next = nextVirtualCoordinate({
        rowIndex: rowIndexOf(activeCell),
        columnIndex: columnIndexOf(activeCell),
        event,
        totalRows: this.#virtualViewport.totalRows,
        lastColumnIndex: this.#virtualViewport.lastColumnIndex,
        pageSize: this.#pageSize(),
      });
      if (!next) return;

      event.preventDefault();
      this.#focusCoordinate(next.rowIndex, next.columnIndex);
    } else {
      const nextCell = nextCellForKey(activeCell, event, this.#navigationCellMap(), this.#pageSize());
      if (!nextCell) return;

      event.preventDefault();
      this.#focusCell(nextCell);
    }

    if ((event.ctrlKey || event.metaKey) && event.key === "Home" && this.hasScrollContainerTarget) {
      if (this.#virtualViewport) {
        this.#virtualViewport.resetScroll();
      } else {
        this.scrollContainerTarget.scrollTop = 0;
        this.scrollContainerTarget.scrollLeft = 0;
      }
    }
  }

  retryRows() {
    this.#virtualViewport?.retry();
  }

  refreshRows(event) {
    const refresh = new CustomEvent("pathogen--data-grid:refresh", { bubbles: true, cancelable: true });
    if (!this.element.dispatchEvent(refresh)) event.preventDefault();
  }

  #navigateCursorBoundary(event, activeCell) {
    return this.#paginationCoordinator?.navigateCursorBoundary(event, activeCell) || false;
  }

  handleErrorEvent(event) {
    const detail = event instanceof CustomEvent ? event.detail : null;
    const message =
      typeof detail?.message === "string" && detail.message.trim().length > 0 ? detail.message.trim() : null;
    this.#showErrorState(message);
  }

  #activeCell() {
    /* v8 ignore next -- defensive: handleKeydown verifies hasGridTarget before resolving the active cell */
    if (!this.hasGridTarget) return null;

    if (this.#lastActiveCell && this.#hasCachedCell(this.#lastActiveCell)) return this.#lastActiveCell;

    const cells = this.#allCells();
    const fromFocused = this.#resolveCell(document.activeElement);
    if (fromFocused && this.#hasCachedCell(fromFocused)) {
      const rowIndex = rowIndexOf(fromFocused);
      const columnIndex = columnIndexOf(fromFocused);
      if (rowIndex !== null && columnIndex !== null) {
        const mappedCell = this.#cellByCoordinate(rowIndex, columnIndex);
        /* v8 ignore next -- defensive: a cached focused cell always resolves to a mapped coordinate */
        return mappedCell || fromFocused;
      }
      return fromFocused;
    }

    return (
      cells.find((cell) => cell.matches(ACTIVE_CELL_SELECTOR)) ||
      cells.find((cell) => cell.matches(FOCUSABLE_CELL_SELECTOR)) ||
      firstDataCell(cells)
    );
  }

  #allCells() {
    return this.#cellIndex.cells;
  }

  #readCells() {
    if (this.#virtualViewport) return this.#virtualViewport.cells;
    /* v8 ignore next -- defensive: a keyboard target only resolves when cell targets exist */
    return this.hasCellTarget ? [...this.cellTargets] : [];
  }

  #focusCell(cell) {
    const rowIndex = rowIndexOf(cell);
    const columnIndex = columnIndexOf(cell);
    if (rowIndex === null || columnIndex === null) {
      this.#activateCell(cell);
      return;
    }

    this.#focusCoordinate(rowIndex, columnIndex);
  }

  // Focuses a logical cell, rendering it first. When its row is not loaded yet
  // the coordinate stays pending and #restorePendingFocus completes the move.
  #focusCoordinate(rowIndex, columnIndex) {
    this.#pendingFocusCoordinate = { rowIndex, columnIndex };
    this.#virtualViewport?.ensureVisible(rowIndex - 1, columnIndex);

    const targetCell = this.#resolveConnectedCellByCoordinate(rowIndex, columnIndex);

    // Cursor rows still loading keep the coordinate pending; focus moves when they arrive.
    if (
      !targetCell?.isConnected ||
      (this.#virtualViewport?.cursorMode && targetCell.closest('[role="row"][aria-busy="true"]'))
    )
      return;

    this.#activateCell(targetCell);
  }

  #activateCell(cell) {
    this.#pendingFocusCoordinate = null;
    this.#setActiveCell(cell);
    cell.focus({ preventScroll: true });
    this.#scrollCellIntoView(cell);
  }

  #scrollCellIntoView(cell) {
    ensureCellFullyVisible(
      cell,
      this.hasScrollContainerTarget ? this.scrollContainerTarget : null,
      /* v8 ignore next -- defensive: the grid target is always present when a cell is scrolled into view */
      this.hasGridTarget ? this.gridTarget : null,
      {
        pinnedWidth: this.#virtualViewport?.pinnedWidth ?? null,
      },
    );
  }

  #focusAdjacentInteractiveCell(cell, direction) {
    const cells = this.#allCells();
    const startIndex = this.#cellPosition(cell);
    /* v8 ignore next -- defensive: the active cell is always present in the cell index */
    if (startIndex === -1) return false;

    let index = startIndex + direction;
    while (index >= 0 && index < cells.length) {
      const candidate = cells[index];
      if (hasInteractiveElements(candidate) && interactiveElements(candidate).length > 0) {
        const rowIndex = rowIndexOf(candidate);
        const columnIndex = columnIndexOf(candidate);
        this.#focusCell(candidate);

        let focusCandidate = candidate;
        /* v8 ignore next 3 -- defensive: interactive candidates carry numeric coordinates and stay mapped */
        if (rowIndex !== null && columnIndex !== null) {
          const mappedCell = this.#cellByCoordinate(rowIndex, columnIndex);
          if (mappedCell) focusCandidate = mappedCell;
        }
        /* v8 ignore next 4 -- defensive: guards a candidate detached by a re-render triggered while focusing */
        if (!focusCandidate.isConnected) {
          index += direction;
          continue;
        }

        // Rendering a detached candidate can change widget visibility. Check
        // the connected cell once, then share that list with focus placement.
        const elements = interactiveElements(focusCandidate);
        const focused = focusInteractiveElement(
          focusCandidate,
          direction < 0 ? elements.at(-1) : null,
          (activeCandidate) => this.#scrollCellIntoView(activeCandidate),
          elements,
        );
        if (focused) return true;
      }
      index += direction;
    }

    return false;
  }

  #pageSize() {
    const rowHeight = this.#isVirtual()
      ? /* v8 ignore next -- defensive: the virtual viewport always reports a positive row height */
        this.#virtualViewport?.rowHeight || 40
      : this.gridTarget.querySelector("tbody tr")?.offsetHeight || 1;

    const hasStickyHeader = this.hasGridTarget && this.gridTarget.querySelector('[role="columnheader"]') !== null;
    const headerAdjustment = hasStickyHeader ? 1 : 0;

    if (
      this.hasScrollContainerTarget &&
      this.scrollContainerTarget.clientHeight !== this.scrollContainerTarget.scrollHeight
    ) {
      return Math.max(1, Math.floor(this.scrollContainerTarget.clientHeight / rowHeight) - headerAdjustment);
    }

    return Math.max(1, Math.floor(window.innerHeight / rowHeight) - headerAdjustment);
  }

  #resolveCell(target) {
    if (!(target instanceof HTMLElement)) return null;
    const cell = target.closest(CELL_SELECTOR);
    return cell && this.element.contains(cell) ? cell : null;
  }

  #setActiveCell(cell) {
    if (this.#lastActiveCell === null) {
      // First call: normalize server-rendered initial state.
      // In virtual mode, only sweep DOM-connected cells to avoid touching
      // every detached row element (can be thousands in large datasets).
      const targets = this.#isVirtual() && this.hasCellTarget ? this.cellTargets : this.#allCells();
      targets.forEach((node) => {
        node.removeAttribute("data-pathogen--data-grid-active");
        node.tabIndex = -1;
        node.querySelectorAll("a, button, input, select, textarea").forEach((el) => {
          el.tabIndex = -1;
        });
      });
    } else if (this.#lastActiveCell !== cell) {
      const prev = this.#lastActiveCell;
      prev.removeAttribute("data-pathogen--data-grid-active");
      prev.tabIndex = -1;
      prev.querySelectorAll("a, button, input, select, textarea").forEach((el) => {
        el.tabIndex = -1;
      });
    }

    cell.tabIndex = 0;
    cell.querySelectorAll("a, button, input, select, textarea").forEach((el) => {
      el.tabIndex = -1;
    });
    cell.setAttribute("data-pathogen--data-grid-active", "true");
    this.#lastActiveCell = cell;
  }

  #invalidateCellCaches() {
    this.#cellIndex.invalidate();
  }

  #navigationCellMap() {
    return this.#cellIndex.rows;
  }

  #hasCachedCell(cell) {
    return this.#cellIndex.has(cell);
  }

  #cellByCoordinate(rowIndex, columnIndex) {
    return this.#cellIndex.at(rowIndex, columnIndex);
  }

  #resolveConnectedCellByCoordinate(rowIndex, columnIndex) {
    if (this.hasViewportTarget) {
      const viewportCell = this.viewportTarget.querySelector(
        `${CELL_SELECTOR}[data-pathogen--data-grid-row-index="${rowIndex}"][data-pathogen--data-grid-column-index="${columnIndex}"]`,
      );
      if (viewportCell) return viewportCell;
    }

    if (this.hasGridTarget && rowIndex === 0) {
      const headerCell = this.gridTarget.querySelector(
        `${CELL_SELECTOR}[data-pathogen--data-grid-row-index="0"][data-pathogen--data-grid-column-index="${columnIndex}"]`,
      );
      /* v8 ignore next -- defensive: a header row always exposes the requested column cell */
      if (headerCell) return headerCell;
    }

    const cachedCell = this.#cellByCoordinate(rowIndex, columnIndex);
    /* v8 ignore next -- defensive: cached coordinate cells are connected during focus resolution */
    return cachedCell?.isConnected ? cachedCell : null;
  }

  #restorePendingFocus() {
    if (!this.#pendingFocusCoordinate) return;

    const { rowIndex, columnIndex } = this.#pendingFocusCoordinate;
    const cell = this.#resolveConnectedCellByCoordinate(rowIndex, columnIndex);
    /* v8 ignore next -- defensive: pending focus is cleared before its cell can disconnect */
    if (!cell?.isConnected || (this.#virtualViewport?.cursorMode && cell.closest('[role="row"][aria-busy="true"]')))
      return;

    this.#pendingFocusCoordinate = null;
    this.#setActiveCell(cell);
    cell.focus({ preventScroll: true });
  }

  #cellPosition(cell) {
    return this.#cellIndex.indexOf(cell);
  }

  #bindEvents(signal) {
    document.addEventListener(
      "focusin",
      (event) => {
        if (!this.hasGridTarget || !this.gridTarget.contains(event.target)) {
          this.#paginationCoordinator?.resetBoundaryIntent();
          this.#pendingFocusCoordinate = null;
        }
      },
      { signal },
    );
    document.addEventListener(
      "turbo:before-cache",
      () => {
        this.#teardown();
        this.#resumeIfStillConnected();
      },
      { signal },
    );
    this.element.addEventListener("keydown", (event) => this.handleKeydown(event), {
      signal,
      capture: true,
    });

    this.element.addEventListener("focusin", (event) => this.handleFocusin(event), {
      signal,
    });

    this.element.addEventListener("click", (event) => this.handleClick(event), {
      signal,
    });

    this.element.addEventListener("pathogen:data-grid:error", (event) => this.handleErrorEvent(event), {
      signal,
    });

    this.element.addEventListener("pathogen:data-grid:clear-error", () => this.#hideErrorState(), {
      signal,
    });

    if (this.hasScrollContainerTarget) {
      const scrollContainer = this.scrollContainerTarget;

      scrollContainer.addEventListener(
        "scroll",
        () => {
          // A virtual grid syncs the affordance in its render frame, alongside
          // the layout reads that frame already makes.
          if (this.#virtualViewport) this.#virtualViewport.handleScroll();
          else this.#syncScrollAffordance();
        },
        {
          signal,
          passive: true,
        },
      );

      scrollContainer.addEventListener(
        "scrollend",
        () => {
          this.#virtualViewport?.handleScrollEnd();
        },
        {
          signal,
          passive: true,
        },
      );
    }

    window.addEventListener(
      "resize",
      () => {
        if (this.#isVirtual()) {
          this.#virtualViewport?.handleResize();
        } else {
          this.#syncScrollAffordance();
        }
      },
      {
        signal,
        passive: true,
      },
    );
  }

  // Teardown restores server markup for Turbo's snapshot. Usually the page is
  // then replaced and Stimulus disconnects this controller, but a morph
  // refresh or a permanent element keeps it in the document, and Stimulus
  // would never call connect() again.
  #resumeIfStillConnected() {
    const resume = () => {
      document.removeEventListener("turbo:render", resume);
      document.removeEventListener("turbo:load", resume);
      if (this.element.isConnected && !this.#abortController) this.connect();
    };
    document.addEventListener("turbo:render", resume);
    document.addEventListener("turbo:load", resume);
  }

  #isVirtual() {
    return this.hasViewportTarget;
  }

  #initVirtualMode() {
    const loadingText = this.#virtualStatusMessage(
      "loadingText",
      this.hasVirtualStatusTarget ? this.virtualStatusTarget.textContent.trim() : null,
    );
    const loadedText = this.#virtualStatusMessage("loadedText", null);
    this.gridTarget.setAttribute("aria-busy", "true");
    if (this.hasVirtualStatusTarget && loadingText) this.virtualStatusTarget.textContent = loadingText;

    // Remember the server-rendered tab stop. Its row can be detached when the
    // next cell is promoted, so the connected-cells sweep would miss it.
    this.#lastActiveCell = this.viewportTarget.querySelector(FOCUSABLE_CELL_SELECTOR);

    this.#paginationCoordinator = new PaginationCoordinator({
      paginationStatus: this.hasPaginationStatusTarget ? this.paginationStatusTarget : null,
      paginationPosition: this.hasPaginationPositionTarget ? this.paginationPositionTarget : null,
      paginationRetry: this.hasPaginationRetryTarget ? this.paginationRetryTarget : null,
      paginationRefresh: this.hasPaginationRefreshTarget ? this.paginationRefreshTarget : null,
      virtualStatusMessage: (key, fallback) => this.#virtualStatusMessage(key, fallback),
      viewport: () => this.#virtualViewport,
      pageSize: () => this.#pageSize(),
      focusCell: (cell) => this.#focusCell(cell),
      cellByCoordinate: (row, column) => this.#cellByCoordinate(row, column),
    });

    this.#virtualViewport = new VirtualViewport({
      element: this.element,
      grid: this.gridTarget,
      viewport: this.viewportTarget,
      scrollContainer: this.hasScrollContainerTarget ? this.scrollContainerTarget : null,
      cellSelector: CELL_SELECTOR,
      focus: {
        resolveCell: (target) => this.#resolveCell(target),
        resolveFocusCell: (row, column) => this.#resolveConnectedCellByCoordinate(row, column),
        getPendingFocusCoordinate: () => this.#pendingFocusCoordinate,
        setActiveCell: (cell) => this.#setActiveCell(cell),
        ensureFocusableCell: (firstVisibleIndex) => this.#ensureRenderedFocusableCell(firstVisibleIndex),
        restorePendingFocus: () => this.#restorePendingFocus(),
      },
      onCellsChanged: () => this.#invalidateCellCaches(),
      /* v8 ignore next -- defensive: forwards asynchronous virtual render errors to the shared error surface */
      onError: (error) => this.#reportError(error),
      syncScrollAffordance: () => this.#syncScrollAffordance(),
      setBusy: (busy, waiting) => this.#paginationCoordinator?.setBusy(busy, waiting),
      onPageError: (error) => this.#paginationCoordinator?.handleError(error),
      onPositionChanged: (position) => this.#paginationCoordinator?.updatePosition(position),
      onPageSuccess: (hasPageErrors) => {
        if (!hasPageErrors) {
          this.#hideErrorState();
          const retryHadFocus = this.#paginationCoordinator?.handlePageSuccess(document.activeElement) || false;
          if (retryHadFocus) {
            this.#focusCell(this.#activeCell());
          }
        }
      },
    });
    this.#virtualViewport.connect();
    this.element.setAttribute("data-virtual-ready", "");
    this.gridTarget.setAttribute("aria-busy", "false");
    if (this.hasVirtualStatusTarget && loadedText) {
      this.virtualStatusTarget.textContent = loadedText;
      this.virtualStatusTarget.hidden = true;
    }
    this.#virtualViewport.fetchVisiblePages();
  }

  // Tab returns to the grid's tab stop, so keep it on a row the user can see:
  // the browser would otherwise scroll to an overscan row under the header.
  #ensureRenderedFocusableCell(firstVisibleIndex) {
    if (this.viewportTarget.querySelector(FOCUSABLE_CELL_SELECTOR)) return;
    const visibleRow = `${CELL_SELECTOR}[data-pathogen--data-grid-row-index="${firstVisibleIndex + 1}"]`;
    const fallbackCell =
      this.viewportTarget.querySelector(visibleRow) || this.viewportTarget.querySelector(CELL_SELECTOR);
    /* v8 ignore next -- defensive: a rendered virtual window always contains at least one cell */
    if (fallbackCell) this.#setActiveCell(fallbackCell);
  }

  #syncScrollAffordance() {
    if (!this.hasScrollContainerTarget) return;

    const scrollContainer = this.scrollContainerTarget;
    const { scrollLeft, scrollWidth, clientWidth } = scrollContainer;
    const horizontalOverflow = scrollWidth - clientWidth > 1;
    const atStart = scrollLeft <= 1;
    const atEnd = scrollLeft + clientWidth >= scrollWidth - 1;
    let position = null;
    if (horizontalOverflow) position = atStart ? "start" : atEnd ? "end" : "middle";

    // Unchanged writes still invalidate style, and this runs on every scroll.
    this.#setRootData("pvcDataGridOverflowing", horizontalOverflow ? "true" : null);
    this.#setRootData("pvcDataGridScrollPosition", position);
    const hintHidden = !horizontalOverflow || !atStart;
    if (this.hasScrollHintTarget && this.scrollHintTarget.hidden !== hintHidden) {
      this.scrollHintTarget.hidden = hintHidden;
    }
  }

  #setRootData(key, value) {
    const dataset = this.element.dataset;
    if (value === null) {
      if (key in dataset) delete dataset[key];
    } else if (dataset[key] !== value) {
      dataset[key] = value;
    }
  }

  #virtualStatusMessage(datasetKey, fallback = null) {
    if (!this.hasVirtualStatusTarget) return fallback;

    const datasetValue = this.virtualStatusTarget.dataset[datasetKey];
    if (typeof datasetValue === "string" && datasetValue.trim().length > 0) {
      return datasetValue;
    }

    return fallback;
  }

  #errorStateMessage(fallback = null) {
    if (!this.hasErrorStateTarget) return fallback;

    const datasetValue = this.errorStateTarget.dataset.defaultMessage;
    if (typeof datasetValue === "string" && datasetValue.trim().length > 0) {
      return datasetValue;
    }

    return fallback;
  }

  #showErrorState(message = null) {
    if (!this.hasErrorStateTarget) return;

    const resolvedMessage =
      typeof message === "string" && message.trim().length > 0 ? message.trim() : this.#errorStateMessage(null);

    if (resolvedMessage && this.hasErrorMessageTarget) {
      this.errorMessageTarget.textContent = resolvedMessage;
    }

    // The error hides the grid; focus inside it would fall back to the page.
    const gridHadFocus = this.hasGridTarget && this.gridTarget.contains(document.activeElement);
    if (this.hasGridTarget) {
      this.gridTarget.setAttribute("aria-busy", "false");
    }

    this.element.dataset.pvcDataGridState = "error";
    this.errorStateTarget.hidden = false;
    if (gridHadFocus) {
      this.errorStateTarget.tabIndex = -1;
      this.errorStateTarget.focus();
    }
  }

  #hideErrorState() {
    if (!this.hasErrorStateTarget) return;

    const errorHadFocus = this.errorStateTarget.contains(document.activeElement);
    delete this.element.dataset.pvcDataGridState;
    this.errorStateTarget.hidden = true;
    // The host may have replaced the rows while the error was shown.
    const cell = errorHadFocus ? this.#activeCell() : null;
    if (cell) this.#focusCell(cell);

    const defaultMessage = this.#errorStateMessage(null);
    if (defaultMessage && this.hasErrorMessageTarget) {
      this.errorMessageTarget.textContent = defaultMessage;
    }
  }

  #reportError(error) {
    console.error("[pathogen--data-grid] Runtime error", error);

    this.element.dispatchEvent(
      new CustomEvent("pathogen:data-grid:error", {
        bubbles: true,
        detail: {
          message: this.#errorStateMessage("Something went wrong while rendering this grid. Refresh or try again."),
        },
      }),
    );
  }
}
