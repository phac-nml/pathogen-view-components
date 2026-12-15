import { afterEach, describe, expect, it, vi } from "vitest";
import { navigateCursorBoundary } from "pathogen_view_components/data_grid_controller/cursor_boundary_navigator";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function buildCell({ row = 4, column = 0 } = {}) {
  const cell = document.createElement("div");
  cell.setAttribute("data-pathogen--data-grid-row-index", String(row));
  cell.setAttribute("data-pathogen--data-grid-column-index", String(column));
  return cell;
}

describe("navigateCursorBoundary", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("returns false for non-forward keys", () => {
    const event = { key: "ArrowUp", preventDefault: vi.fn() };
    const result = navigateCursorBoundary({
      event,
      activeCell: buildCell(),
      viewport: { hasMore: true, totalRows: 4, loadNext: vi.fn() },
      pageSize: 4,
      boundaryIntent: () => null,
      setBoundaryIntent: vi.fn(),
      hasPaginationError: () => false,
      focusCell: vi.fn(),
      cellByCoordinate: vi.fn(),
    });

    expect(result).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("returns false when the requested target stays inside loaded rows", () => {
    const event = { key: "ArrowDown", preventDefault: vi.fn() };
    const result = navigateCursorBoundary({
      event,
      activeCell: buildCell({ row: 2 }),
      viewport: { hasMore: true, totalRows: 4, loadNext: vi.fn() },
      pageSize: 4,
      boundaryIntent: () => null,
      setBoundaryIntent: vi.fn(),
      hasPaginationError: () => false,
      focusCell: vi.fn(),
      cellByCoordinate: vi.fn(),
    });

    expect(result).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("loads the next batch and focuses the resolved cell", async () => {
    const active = document.createElement("button");
    document.body.append(active);
    active.focus();

    const event = { key: "ArrowDown", preventDefault: vi.fn() };
    const focusedCell = document.createElement("div");
    const focusCell = vi.fn();
    const viewport = {
      hasMore: true,
      totalRows: 4,
      loadNext: vi.fn().mockImplementation(async () => {
        viewport.totalRows = 8;
      }),
      ensureVisible: vi.fn(),
    };

    let currentIntent = null;

    const result = navigateCursorBoundary({
      event,
      activeCell: buildCell({ row: 4, column: 2 }),
      viewport,
      pageSize: 4,
      boundaryIntent: () => currentIntent,
      setBoundaryIntent: (intent) => {
        currentIntent = intent;
      },
      hasPaginationError: () => false,
      focusCell,
      cellByCoordinate: vi.fn().mockReturnValue(focusedCell),
    });

    expect(result).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);

    await settle();

    expect(viewport.ensureVisible).toHaveBeenCalledWith(4, 2);
    expect(focusCell).toHaveBeenCalledWith(focusedCell);
    expect(currentIntent).toBe(null);
  });

  function navigate({ key = "PageDown", row = 4, column = 1, totalRows = 4, pageSize = 4, error = () => false } = {}) {
    const event = { key, preventDefault: vi.fn() };
    const cells = new Map();
    const cellByCoordinate = vi.fn((r, c) => {
      const id = `${r}:${c}`;
      if (!cells.has(id)) cells.set(id, buildCell({ row: r, column: c }));
      return cells.get(id);
    });
    let resolveLoad;
    const viewport = {
      hasMore: true,
      totalRows,
      loadNext: vi.fn(
        () =>
          new Promise((resolve) => {
            resolveLoad = (loaded) => {
              viewport.totalRows = loaded;
              resolve();
            };
          }),
      ),
      ensureVisible: vi.fn(),
    };
    let currentIntent = null;
    const focusCell = vi.fn();
    const result = navigateCursorBoundary({
      event,
      activeCell: buildCell({ row, column }),
      viewport,
      pageSize,
      boundaryIntent: () => currentIntent,
      setBoundaryIntent: (intent) => {
        currentIntent = intent;
      },
      hasPaginationError: error,
      focusCell,
      cellByCoordinate,
    });
    const focusedRows = () =>
      focusCell.mock.calls.map(([cell]) => Number(cell.getAttribute("data-pathogen--data-grid-row-index")));
    return { result, event, viewport, focusedRows, intent: () => currentIntent, load: (n) => resolveLoad(n) };
  }

  it("moves to the last loaded row at once, then on to the target after the batch loads", async () => {
    const { result, event, viewport, focusedRows, intent, load } = navigate({ row: 2, pageSize: 10, totalRows: 4 });

    expect(result).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(viewport.ensureVisible).toHaveBeenCalledWith(3, 1);
    expect(focusedRows()).toEqual([4]);

    load(20);
    await settle();

    expect(viewport.ensureVisible).toHaveBeenLastCalledWith(11, 1);
    expect(focusedRows()).toEqual([4, 12]);
    expect(intent()).toBe(null);
  });

  it("stays on the reachable row when the batch fails", async () => {
    let failed = false;
    const { viewport, focusedRows, intent, load } = navigate({ row: 3, pageSize: 2, error: () => failed });

    expect(focusedRows()).toEqual([4]);
    failed = true;
    load(4);
    await settle();

    expect(viewport.loadNext).toHaveBeenCalledTimes(1);
    expect(focusedRows()).toEqual([4]);
    expect(intent()).not.toBe(null);
  });

  it("does not request a failed batch again from the keyboard", () => {
    const fromLoaded = navigate({ row: 2, pageSize: 10, error: () => true });
    expect(fromLoaded.result).toBe(true);
    expect(fromLoaded.viewport.loadNext).not.toHaveBeenCalled();
    expect(fromLoaded.focusedRows()).toEqual([4]);

    const fromEdge = navigate({ key: "ArrowDown", row: 4, error: () => true });
    expect(fromEdge.result).toBe(true);
    expect(fromEdge.event.preventDefault).toHaveBeenCalledTimes(1);
    expect(fromEdge.viewport.loadNext).not.toHaveBeenCalled();
    expect(fromEdge.focusedRows()).toEqual([]);
  });

  it("skips focus when the edge cell cannot be resolved", () => {
    const event = { key: "PageDown", preventDefault: vi.fn() };
    const focusCell = vi.fn();
    navigateCursorBoundary({
      event,
      activeCell: buildCell({ row: 1 }),
      viewport: { hasMore: true, totalRows: 4, loadNext: vi.fn(), ensureVisible: vi.fn() },
      pageSize: 10,
      boundaryIntent: () => null,
      setBoundaryIntent: vi.fn(),
      hasPaginationError: () => true,
      focusCell,
      cellByCoordinate: () => null,
    });

    expect(focusCell).not.toHaveBeenCalled();
  });
});
