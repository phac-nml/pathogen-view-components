import { describe, expect, it } from "vitest";

import {
  PageCache,
  maxPageForCount,
  pagesForRowRange,
  pagesForRowRangeWithPrefetch,
} from "../../../app/assets/javascripts/pathogen_view_components/data_grid_controller/page_cache";
import {
  PaginatedRowSource,
  parseRows,
} from "../../../app/assets/javascripts/pathogen_view_components/data_grid_controller/page_source";
import {
  paginationContract,
  cachedVirtualCells,
} from "../../../app/assets/javascripts/pathogen_view_components/data_grid_controller/pagination_mode";
import { CenterColumnWindow } from "../../../app/assets/javascripts/pathogen_view_components/data_grid_controller/virtual_columns";

// A valid page payload: a page must cover its expected row indexes.
const fullPage = (page, pageSize = 20) => ({
  rows: Array.from({ length: pageSize }, (_, offset) => {
    const index = (page - 1) * pageSize + offset;
    return {
      index,
      html: `<div role="row" aria-rowindex="${index + 2}" data-pvc-data-grid-global-row-index="${index}">Row ${index}</div>`,
    };
  }),
});

const CELL_SELECTOR = '[data-pathogen--data-grid-target~="cell"]';

const laneRowHTML = (rowIndex) => `
  <div role="row" aria-rowindex="${rowIndex + 1}">
    <div data-pvc-data-grid-lane="pinned">
      <div role="gridcell" data-pathogen--data-grid-target="cell"
        data-pathogen--data-grid-row-index="${rowIndex}"
        data-pathogen--data-grid-column-index="0">P0</div>
    </div>
    <div data-pvc-data-grid-lane="center">
      <div role="gridcell" data-pathogen--data-grid-target="cell"
        data-pathogen--data-grid-row-index="${rowIndex}"
        data-pathogen--data-grid-column-index="1">C1</div>
      <div role="gridcell" data-pathogen--data-grid-target="cell"
        data-pathogen--data-grid-row-index="${rowIndex}"
        data-pathogen--data-grid-column-index="2">C2</div>
      <div role="gridcell" data-pathogen--data-grid-target="cell"
        data-pathogen--data-grid-row-index="${rowIndex}"
        data-pathogen--data-grid-column-index="3">C3</div>
    </div>
  </div>`;

describe("page_cache", () => {
  it("maps row ranges to page numbers", () => {
    expect(pagesForRowRange(0, 1, 20)).toEqual([1]);
    expect(pagesForRowRange(20, 41, 20)).toEqual([2, 3]);
  });

  it("prefetches neighboring pages around the visible range", () => {
    expect(pagesForRowRangeWithPrefetch(40, 61, 20, 2)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("does not prefetch pages beyond the dataset", () => {
    expect(maxPageForCount(5000, 50)).toBe(100);
    expect(pagesForRowRangeWithPrefetch(4950, 5000, 50, 2, 5000)).toEqual([98, 99, 100]);
  });

  it("does not request pages beyond the dataset", () => {
    const cache = new PageCache();
    expect(cache.hasAllRowsForPage(101, 50, 5000)).toBeNull();
    expect(cache.needsPage(101, 50, 5000)).toBe(false);
  });

  it("requests loading rows again when reconnecting from placeholder seeds", () => {
    const placeholder = document.createElement("div");
    placeholder.dataset.pvcDataGridGlobalRowIndex = "0";
    placeholder.setAttribute("aria-busy", "true");
    const loadedRow = document.createElement("div");
    loadedRow.dataset.pvcDataGridGlobalRowIndex = "1";
    const source = new PaginatedRowSource({ url: "/samples/rows.json", pageSize: 1, totalRows: 2 });

    source.seedFromRows([placeholder, loadedRow]);

    expect(source.needsRow(0)).toBe(true);
    expect(source.getRow(0)).toBeNull();
    expect(source.getRow(1)).toBe(loadedRow);
    expect(source.missingPagesForRange(0, 1)).toEqual([1]);
  });

  it("parses row HTML payloads by global index", () => {
    const rows = parseRows({
      rows: [
        {
          index: 20,
          html: '<div role="row" aria-rowindex="22" data-pvc-data-grid-global-row-index="20"><div role="gridcell">Alpha</div></div>',
        },
      ],
    });

    expect(rows.size).toBe(1);
    expect(rows.get(20)?.getAttribute("role")).toBe("row");
  });

  it("dedupes in-flight page fetches", async () => {
    let fetchCount = 0;
    const source = new PaginatedRowSource({
      url: "/demo/samples/rows.json",
      pageSize: 20,
      totalRows: 100,
      fetchFn: async () => {
        fetchCount += 1;
        return {
          ok: true,
          async json() {
            return fullPage(2);
          },
        };
      },
    });

    const [first, second] = await Promise.all([source.fetchPage(2), source.fetchPage(2)]);

    expect(fetchCount).toBe(1);
    expect(first.aborted).toBe(false);
    expect(second.aborted).toBe(false);
  });

  it("appends additional search params to page requests", async () => {
    let requestedUrl = null;
    const source = new PaginatedRowSource({
      url: "/demo/samples/rows.json",
      pageSize: 20,
      totalRows: 100,
      searchParams: { sort: "name", direction: "asc", q: "salmonella" },
      origin: "https://example.test",
      fetchFn: async (url) => {
        requestedUrl = new URL(url);
        return {
          ok: true,
          async json() {
            return fullPage(3);
          },
        };
      },
    });

    await source.fetchPage(3);

    expect(requestedUrl.searchParams.get("page")).toBe("3");
    expect(requestedUrl.searchParams.get("limit")).toBe("20");
    expect(requestedUrl.searchParams.get("sort")).toBe("name");
    expect(requestedUrl.searchParams.get("direction")).toBe("asc");
    expect(requestedUrl.searchParams.get("q")).toBe("salmonella");
  });

  it("overrides conflicting page and limit search params", async () => {
    let requestedUrl = null;
    const source = new PaginatedRowSource({
      url: "/demo/samples/rows.json",
      pageSize: 20,
      totalRows: 100,
      searchParams: { page: "99", limit: "5", sort: "id" },
      origin: "https://example.test",
      fetchFn: async (url) => {
        requestedUrl = new URL(url);
        return {
          ok: true,
          async json() {
            return fullPage(2);
          },
        };
      },
    });

    await source.fetchPage(2);

    expect(requestedUrl.searchParams.get("page")).toBe("2");
    expect(requestedUrl.searchParams.get("limit")).toBe("20");
    expect(requestedUrl.searchParams.get("sort")).toBe("id");
  });

  it("preserves repeated search params in page requests", async () => {
    let requestedUrl = null;
    const source = new PaginatedRowSource({
      url: "/demo/samples/rows.json",
      pageSize: 20,
      totalRows: 100,
      searchParams: new URLSearchParams([
        ["status", "open"],
        ["status", "closed"],
      ]),
      origin: "https://example.test",
      fetchFn: async (url) => {
        requestedUrl = new URL(url);
        return {
          ok: true,
          async json() {
            return fullPage(2);
          },
        };
      },
    });

    await source.fetchPage(2);

    expect(requestedUrl.searchParams.getAll("status")).toEqual(["open", "closed"]);
  });

  it("does not refetch a page while rows remain cached after partial eviction", () => {
    const cache = new PageCache();
    const pageSize = 50;

    for (let index = 1400; index < 1450; index += 1) {
      const row = document.createElement("div");
      row.dataset.pvcDataGridGlobalRowIndex = String(index);
      cache.storeRows(new Map([[index, row]]));
    }

    expect(cache.hasAllRowsForPage(29, pageSize, 5000)).toBe(true);
    cache.evictOutsideRange(1420, 1440, 10, 5000);
    expect(cache.hasAllRowsForPage(29, pageSize, 5000)).toBe(false);
    expect(cache.needsPage(29, pageSize, 5000)).toBe(true);
  });

  it("retains prefetched pages through eviction so scrolling does not re-request them", () => {
    const cache = new PageCache();
    const pageSize = 20;
    const totalRows = 1000;
    const source = new PaginatedRowSource({
      url: "/demo/samples/rows.json",
      pageSize,
      totalRows,
      prefetchPages: 2,
      cache,
    });

    // Seed the visible range plus its 2-page prefetch window on each side, mirroring
    // what a scroll-settled fetch loads for a visible range of rows [200, 220).
    for (let index = 160; index < 260; index += 1) {
      const row = document.createElement("div");
      row.dataset.pvcDataGridGlobalRowIndex = String(index);
      cache.storeRows(new Map([[index, row]]));
    }

    expect(source.missingPagesForRange(200, 220)).toEqual([]);

    // Evicting with a small overscan buffer must not drop the prefetched pages.
    source.evictOutsideRange(200, 220, 20);

    // Horizontal scrolling re-runs the same visible-range fetch; nothing is missing.
    expect(source.missingPagesForRange(200, 220)).toEqual([]);
  });

  it("returns cached rows in global row order", () => {
    const cache = new PageCache();

    [40, 0, 20].forEach((globalIndex) => {
      const row = document.createElement("div");
      row.dataset.pvcDataGridGlobalRowIndex = String(globalIndex);
      cache.storeRows(new Map([[globalIndex, row]]));
    });

    expect(cache.getCachedRows().map((row) => row.dataset.pvcDataGridGlobalRowIndex)).toEqual(["0", "20", "40"]);
  });

  it("guards page math against invalid inputs", () => {
    expect(maxPageForCount(Number.NaN, 50)).toBe(0);
    expect(maxPageForCount(0, 50)).toBe(0);
    expect(maxPageForCount(100, Number.NaN)).toBe(0);
    expect(maxPageForCount(100, 0)).toBe(0);

    expect(pagesForRowRange(0, 1, Number.NaN)).toEqual([]);
    expect(pagesForRowRange(0, 1, 0)).toEqual([]);
    expect(pagesForRowRange(5, 5, 20)).toEqual([]);

    expect(pagesForRowRangeWithPrefetch(0, 20, 20, 0)).toEqual([1]);
    expect(pagesForRowRangeWithPrefetch(5, 5, 20, 2)).toEqual([]);
  });

  it("reports size, seeds by dataset index, and ignores rows without one", () => {
    const cache = new PageCache();
    expect(cache.size).toBe(0);

    const valid = document.createElement("div");
    valid.dataset.pvcDataGridGlobalRowIndex = "7";
    const missing = document.createElement("div");

    cache.seedFromRows([valid, missing]);

    expect(cache.size).toBe(1);
    expect(cache.getRow(7)).toBe(valid);
    expect(cache.getRow(999)).toBeNull();
  });

  it("reports changed row elements while preserving an unchanged retained row", () => {
    const cache = new PageCache();
    const originalRow = document.createElement("div");
    const replacementRow = document.createElement("div");

    expect(cache.storeRows(new Map([[0, originalRow]]))).toBe(true);
    expect(cache.storeRows(new Map([[0, originalRow]]))).toBe(false);
    expect(cache.storeRows(new Map([[0, replacementRow]]), 0)).toBe(false);
    expect(cache.getRow(0)).toBe(originalRow);

    expect(cache.storeRows(new Map([[0, replacementRow]]))).toBe(true);
    expect(cache.getRow(0)).toBe(replacementRow);
  });

  it("preserves the initial row offset in the pagination contract", () => {
    const grid = document.createElement("div");
    grid.dataset.pvcDataGridTotalCount = "5000";
    grid.dataset.pvcDataGridRowsUrl = "/rows.json";
    grid.dataset.pvcDataGridPageSize = "20";
    grid.dataset.pvcDataGridRowOffset = "40";

    expect(paginationContract(grid, 20)).toEqual({
      mode: "offset",
      nextCursor: null,
      knownTotal: 5000,
      totalRows: 5000,
      rowsUrl: "/rows.json",
      searchParams: null,
      pageSize: 20,
      rowOffset: 40,
    });
  });

  it("returns no pages when the dataset or page size is not a positive number", () => {
    expect(maxPageForCount(0, 50)).toBe(0);
    expect(maxPageForCount(5000, 0)).toBe(0);
    expect(pagesForRowRange(0, 5, 0)).toEqual([]);
  });

  it("returns the visible pages unchanged when prefetch is disabled", () => {
    expect(pagesForRowRangeWithPrefetch(40, 61, 20, 0)).toEqual([3, 4]);
  });

  it("exposes the number of cached rows", () => {
    const cache = new PageCache();
    expect(cache.size).toBe(0);

    cache.storeRows(new Map([[0, document.createElement("div")]]));

    expect(cache.size).toBe(1);
  });

  it("ignores busy placeholders and rows without a finite global index when seeding", () => {
    const cache = new PageCache();

    const busyRow = document.createElement("div");
    busyRow.dataset.pvcDataGridGlobalRowIndex = "0";
    busyRow.setAttribute("aria-busy", "true");

    const unindexedRow = document.createElement("div");

    const loadedRow = document.createElement("div");
    loadedRow.dataset.pvcDataGridGlobalRowIndex = "1";

    cache.seedFromRows([busyRow, unindexedRow, loadedRow]);

    expect(cache.getRow(0)).toBeNull();
    expect(cache.getRow(1)).toBe(loadedRow);
    expect(cache.size).toBe(1);
  });

  it("returns an empty row map when the payload is missing or malformed", () => {
    expect(parseRows(null).size).toBe(0);
    expect(parseRows({ rows: "not-an-array" }).size).toBe(0);
  });

  it("skips payload entries whose HTML does not contain a row element", () => {
    const rows = parseRows({
      rows: [
        {
          index: 5,
          html: '<div role="row" aria-rowindex="7" data-pvc-data-grid-global-row-index="5"><div role="gridcell">Row</div></div>',
        },
        { index: 6, html: "<span>not a row</span>" },
      ],
    });

    expect(rows.size).toBe(1);
    expect(rows.get(5)?.getAttribute("role")).toBe("row");
    expect(rows.has(6)).toBe(false);
  });

  it("never needs rows outside the dataset bounds", () => {
    const source = new PaginatedRowSource({ url: "/rows.json", pageSize: 20, totalRows: 100 });

    expect(source.needsRow(-1)).toBe(false);
    expect(source.needsRow(Number.NaN)).toBe(false);
    expect(source.needsRow(100)).toBe(false);
  });

  it("returns no missing pages for an invalid row range", () => {
    const source = new PaginatedRowSource({ url: "/rows.json", pageSize: 20, totalRows: 100 });

    expect(source.missingPagesForRange(-1, 5)).toEqual([]);
    expect(source.missingPagesForRange(5, 5)).toEqual([]);
  });
});

describe("cachedVirtualCells", () => {
  it("includes detached center-lane cells after column window slicing", () => {
    document.body.innerHTML = `
      <div role="grid">
        <div role="row" class="pvc-data-grid__row--header" aria-rowindex="1">
          <div data-pvc-data-grid-lane="pinned">
            <div role="columnheader" data-pathogen--data-grid-target="cell"
              data-pathogen--data-grid-row-index="0"
              data-pathogen--data-grid-column-index="0">H0</div>
          </div>
          <div data-pvc-data-grid-lane="center">
            <div role="columnheader" data-pathogen--data-grid-target="cell"
              data-pathogen--data-grid-row-index="0"
              data-pathogen--data-grid-column-index="1">H1</div>
            <div role="columnheader" data-pathogen--data-grid-target="cell"
              data-pathogen--data-grid-row-index="0"
              data-pathogen--data-grid-column-index="2">H2</div>
            <div role="columnheader" data-pathogen--data-grid-target="cell"
              data-pathogen--data-grid-row-index="0"
              data-pathogen--data-grid-column-index="3">H3</div>
          </div>
        </div>
      </div>`;

    const grid = document.querySelector('[role="grid"]');
    const headerRow = grid.querySelector('[role="row"]');
    const bodyRow = document.createElement("div");
    bodyRow.innerHTML = laneRowHTML(1);
    const row = bodyRow.firstElementChild;

    const centerColumnWindow = new CenterColumnWindow({
      pinnedCount: () => 1,
      cellSelector: CELL_SELECTOR,
    });
    centerColumnWindow.apply(headerRow, { startIndex: 1, endIndex: 3 });
    centerColumnWindow.apply(row, { startIndex: 1, endIndex: 3 });

    expect(row.querySelectorAll(CELL_SELECTOR)).toHaveLength(3);

    const cells = cachedVirtualCells({
      grid,
      rows: [row],
      cellSelector: CELL_SELECTOR,
      allCellsForRow: (laneRow) => centerColumnWindow.allCellsForRow(laneRow),
    });

    const bodyColumnIndexes = cells
      .filter((cell) => cell.getAttribute("data-pathogen--data-grid-row-index") === "1")
      .map((cell) => Number(cell.getAttribute("data-pathogen--data-grid-column-index")));

    expect(bodyColumnIndexes).toEqual([0, 1, 2, 3]);
    document.body.innerHTML = "";
  });
});
