import { Application } from "@hotwired/stimulus";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DataGridController from "../../../app/assets/javascripts/pathogen_view_components/data_grid_controller";

// Keyboard navigation must follow logical row positions even after the user
// scrolls away from the focused row and the rows between are evicted.
const settle = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));
const ROW_HEIGHT = 40;
let application;

const target = (name) => document.querySelector(`[data-pathogen--data-grid-target="${name}"]`);
const cellAt = (row, column = 0) =>
  document.querySelector(
    `[data-pathogen--data-grid-row-index="${row}"][data-pathogen--data-grid-column-index="${column}"]`,
  );
const activeRow = () => Number(document.activeElement.getAttribute("data-pathogen--data-grid-row-index"));
const key = (element, name, options = {}) =>
  element.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: name, ...options }));

function row(index) {
  return `<div role="row" aria-rowindex="${index + 2}" data-pvc-data-grid-global-row-index="${index}">
  <div role="gridcell" tabindex="${index === 0 ? 0 : -1}" data-pathogen--data-grid-target="cell" data-pathogen--data-grid-row-index="${index + 1}" data-pathogen--data-grid-column-index="0">Row ${index + 1}</div></div>`;
}

const rowsPayload = (start, count, extra = {}) => ({
  ok: true,
  json: async () => ({
    rows: Array.from({ length: count }, (_, i) => ({ index: start + i, html: row(start + i) })),
    ...extra,
  }),
});

async function start({ mode, count = 4, total = null, cursor = "", serverTabStop = true, header = false }) {
  const seedRows = Array.from({ length: count }, (_, i) => row(i)).join("");
  const rowsHtml = serverTabStop ? seedRows : seedRows.replace('tabindex="0"', 'tabindex="-1"');
  document.body.innerHTML = `<div data-controller="pathogen--data-grid">
    <div data-pathogen--data-grid-target="scrollContainer"><div role="grid" data-pathogen--data-grid-target="grid"
      data-pvc-data-grid-pagination-mode="${mode}" data-pvc-data-grid-next-cursor="${cursor}" data-pvc-data-grid-page-size="4"
      ${total === null ? "" : `data-pvc-data-grid-total-count="${total}"`}
      data-pvc-data-grid-column-widths="100" data-pvc-data-grid-row-height="${ROW_HEIGHT}" data-pvc-data-grid-row-overscan="0" data-pvc-data-grid-rows-url="/rows">
    ${header ? '<div role="row" class="pvc-data-grid__row--header" aria-rowindex="1"></div>' : ""}
    <div data-pathogen--data-grid-target="viewport"><div class="pvc-data-grid__spacer"></div>${rowsHtml}</div></div></div>
    <p data-pathogen--data-grid-target="paginationStatus" role="status" data-loading-text="Loading" data-loaded-text="%{count} loaded" data-end-text="All %{count} loaded" data-fetch-error-text="Try again" data-mismatch-text="Refresh"></p>
    <button hidden data-pathogen--data-grid-target="paginationRetry">Retry</button>
    </div>`;
  Object.defineProperties(target("scrollContainer"), {
    clientHeight: { value: 80 },
    clientWidth: { value: 100 },
    scrollHeight: { value: 160 },
  });
  application = Application.start();
  application.register("pathogen--data-grid", DataGridController);
  await settle();
}

async function wheelTo(top) {
  const container = target("scrollContainer");
  container.scrollTop = top;
  container.dispatchEvent(new Event("scroll"));
  await settle();
  container.dispatchEvent(new Event("scrollend"));
  await settle(30);
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("requestAnimationFrame", (callback) => setTimeout(callback, 0));
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
});

afterEach(async () => {
  document.body.innerHTML = "";
  await settle();
  application?.stop();
  vi.unstubAllGlobals();
});

describe("virtual keyboard navigation after scrolling away from focus", () => {
  function offsetPages() {
    return vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return rowsPayload((page - 1) * 4, 4);
    });
  }

  it("ArrowDown moves to the next logical row, not the nearest cached row (offset)", async () => {
    offsetPages();
    await start({ mode: "offset", total: 400 });
    cellAt(1).focus();

    await wheelTo(200 * ROW_HEIGHT);
    expect(activeRow()).toBe(1);

    key(cellAt(1), "ArrowDown");
    await vi.waitFor(() => expect(activeRow()).toBe(2));
    expect(target("scrollContainer").scrollTop).toBeLessThanOrEqual(ROW_HEIGHT);
  });

  it("ArrowUp and ArrowDown from a far row stay adjacent after scrolling to the top (offset)", async () => {
    offsetPages();
    await start({ mode: "offset", total: 400 });
    await wheelTo(150 * ROW_HEIGHT);
    cellAt(151).focus();

    await wheelTo(0);
    expect(activeRow()).toBe(151);

    key(document.activeElement, "ArrowDown");
    await vi.waitFor(() => expect(activeRow()).toBe(152));

    await wheelTo(0);
    key(document.activeElement, "ArrowUp");
    await vi.waitFor(() => expect(activeRow()).toBe(151));
  });

  it("Ctrl+End reaches the last logical row even when it was never cached (offset)", async () => {
    offsetPages();
    await start({ mode: "offset", total: 400 });
    cellAt(1).focus();

    key(cellAt(1), "End", { ctrlKey: true });
    await vi.waitFor(() => expect(activeRow()).toBe(400));
  });

  it("ArrowUp waits on the focused row until the evicted previous row reloads (cursor)", async () => {
    // Rows 17-20 (indexes 16-19) arrive in the batch continued by cursor "c16".
    let holdRefetch = false;
    let releaseRefetch;
    const refetches = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const cursor = new URL(url).searchParams.get("cursor");
      const startIndex = cursor === null ? 0 : Number(cursor.slice(1));
      if (holdRefetch && startIndex === 16) {
        refetches.push(cursor);
        await new Promise((resolve) => {
          releaseRefetch = resolve;
        });
      }
      return rowsPayload(startIndex, 4, { next_cursor: `c${startIndex + 4}` });
    });
    await start({ mode: "cursor", cursor: "c4" });
    for (let step = 0; step < 6; step += 1) {
      const loaded = Number(target("grid").dataset.pvcDataGridLoadedCount);
      await wheelTo((loaded - 2) * ROW_HEIGHT);
    }
    expect(Number(target("grid").dataset.pvcDataGridLoadedCount)).toBeGreaterThanOrEqual(24);
    await wheelTo(20 * ROW_HEIGHT);
    cellAt(21).focus();

    holdRefetch = true;
    await wheelTo(0);
    expect(activeRow()).toBe(21);
    expect(cellAt(20)).toBeNull();

    key(cellAt(21), "ArrowUp");
    await vi.waitFor(() => expect(refetches).toEqual(["c16"]));
    await settle(30);
    // Focus stays on the real row while the target row is a loading placeholder.
    expect(activeRow()).toBe(21);
    expect(document.activeElement.closest('[role="row"]').getAttribute("aria-busy")).toBeNull();

    releaseRefetch();
    await vi.waitFor(() => expect(activeRow()).toBe(20));
    expect(document.activeElement.textContent).toBe("Row 20");
  });
});

describe("virtual roving tabindex", () => {
  const tabStops = () => document.querySelectorAll('[role="grid"] [tabindex="0"]');

  it("keeps one tab stop after the server's active row scrolls out and back", async () => {
    // An exhausted cursor grid keeps every row cached, so row 1 returns as the same node.
    vi.spyOn(globalThis, "fetch").mockResolvedValue(rowsPayload(0, 0));
    await start({ mode: "cursor", count: 40, cursor: "" });
    expect(tabStops()).toHaveLength(1);

    await wheelTo(ROW_HEIGHT);
    expect(tabStops()).toHaveLength(1);
    await wheelTo(0);

    expect(tabStops()).toHaveLength(1);
  });

  it("normalizes mounted cells when the server rendered no tab stop", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(rowsPayload(0, 0));
    await start({ mode: "cursor", count: 4, cursor: "", serverTabStop: false });
    const button = document.createElement("button");
    cellAt(2).append(button);

    cellAt(2).focus();

    expect(tabStops()).toHaveLength(1);
    expect(document.activeElement).toBe(cellAt(2));
    expect(button.tabIndex).toBe(-1);
  });

  it("keeps one tab stop when fetched fragments arrive marked active", async () => {
    const activeRow = (index) =>
      `<div role="row" aria-rowindex="${index + 2}" data-pvc-data-grid-global-row-index="${index}">
      <div role="gridcell" tabindex="0" data-pathogen--data-grid-active="true" data-pathogen--data-grid-target="cell" data-pathogen--data-grid-row-index="${index + 1}" data-pathogen--data-grid-column-index="0"><button type="button">Edit ${index + 1}</button></div></div>`;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      const start = (page - 1) * 4;
      return {
        ok: true,
        json: async () => ({ rows: [0, 1, 2, 3].map((i) => ({ index: start + i, html: activeRow(start + i) })) }),
      };
    });
    await start({ mode: "offset", total: 40 });
    cellAt(1).focus();

    await wheelTo(10 * ROW_HEIGHT);
    await vi.waitFor(() => expect(cellAt(11)?.textContent).toBe("Edit 11"));

    expect(tabStops()).toHaveLength(1);
    expect(document.querySelectorAll('[role="grid"] button:not([tabindex="-1"])')).toHaveLength(0);
  });
});

describe("cursor edge navigation while the next batch fails", () => {
  it("PageDown reaches the last loaded row and does not re-request on every press", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    await start({ mode: "cursor", count: 4, cursor: "c4" });
    cellAt(1).focus();
    key(cellAt(1), "ArrowDown");
    key(cellAt(2), "ArrowDown");
    expect(activeRow()).toBe(3);

    key(cellAt(3), "PageDown");
    expect(activeRow()).toBe(4);
    await vi.waitFor(() => expect(target("paginationRetry").hidden).toBe(false));
    const requests = fetch.mock.calls.length;
    expect(activeRow()).toBe(4);

    key(cellAt(4), "PageDown");
    key(cellAt(4), "ArrowDown");
    await settle(30);
    expect(activeRow()).toBe(4);
    expect(fetch).toHaveBeenCalledTimes(requests);
  });
});

describe("offset pages that no longer match the result", () => {
  it("reports an empty page once instead of refetching it on every scroll", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => ({ ok: true, json: async () => ({ rows: [] }) }));
    await start({ mode: "offset", total: 100 });

    await wheelTo(40 * ROW_HEIGHT);
    await vi.waitFor(() => expect(target("paginationStatus").textContent).toBe("Try again"));
    const requests = fetch.mock.calls.length;

    for (let jiggle = 1; jiggle <= 3; jiggle += 1) await wheelTo(40 * ROW_HEIGHT + jiggle);

    expect(fetch).toHaveBeenCalledTimes(requests);
    expect(target("paginationRetry").hidden).toBe(false);
  });
});

describe("Turbo snapshots of a grid that stays in the document", () => {
  it("resumes after a morph render keeps the element connected", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(rowsPayload(0, 0));
    await start({ mode: "cursor", count: 4, cursor: "" });
    const root = document.querySelector("[data-controller]");

    document.dispatchEvent(new Event("turbo:before-cache"));
    expect(root.hasAttribute("data-virtual-ready")).toBe(false);

    document.dispatchEvent(new Event("turbo:render"));
    await settle();

    expect(root.hasAttribute("data-virtual-ready")).toBe(true);
    cellAt(1).focus();
    key(cellAt(1), "ArrowDown");
    expect(activeRow()).toBe(2);
  });

  it("leaves a grid that Turbo replaced to Stimulus", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(rowsPayload(0, 0));
    await start({ mode: "cursor", count: 4, cursor: "" });
    const root = document.querySelector("[data-controller]");

    document.dispatchEvent(new Event("turbo:before-cache"));
    root.remove();
    document.dispatchEvent(new Event("turbo:render"));
    await settle();

    expect(root.hasAttribute("data-virtual-ready")).toBe(false);
  });
});

describe("cursor lookahead while scrolling", () => {
  function batches() {
    return vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const cursor = new URL(url).searchParams.get("cursor");
      const startIndex = cursor === null ? 0 : Number(cursor.slice(1));
      return rowsPayload(startIndex, 4, { next_cursor: `c${startIndex + 4}` });
    });
  }

  function scrollWithoutSettling(top) {
    const container = target("scrollContainer");
    container.scrollTop = top;
    container.dispatchEvent(new Event("scroll"));
  }

  it("requests the next batch during scrolling once within a page of the loaded end", async () => {
    const fetch = batches();
    await start({ mode: "cursor", count: 8, cursor: "c8" });
    expect(fetch).not.toHaveBeenCalled();

    scrollWithoutSettling(2 * ROW_HEIGHT);
    await settle(0);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("cursor")).toBe("c8");
  });

  it("does not request the next batch while far from the loaded end", async () => {
    const fetch = batches();
    await start({ mode: "cursor", count: 40, cursor: "c40" });

    scrollWithoutSettling(10 * ROW_HEIGHT);
    await settle(0);

    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("layout reads while scrolling", () => {
  function countReads(element, property, value) {
    const reads = { count: 0 };
    Object.defineProperty(element, property, {
      configurable: true,
      get() {
        reads.count += 1;
        return value;
      },
    });
    return reads;
  }

  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return rowsPayload((page - 1) * 4, 4);
    });
  });

  it("syncs the horizontal scroll affordance in the render frame, not the scroll event", async () => {
    await start({ mode: "offset", total: 400 });
    const container = target("scrollContainer");
    const scrollWidth = countReads(container, "scrollWidth", 300);
    container.scrollLeft = 100;

    container.dispatchEvent(new Event("scroll"));
    expect(scrollWidth.count).toBe(0);

    await settle();
    const root = document.querySelector('[data-controller="pathogen--data-grid"]');
    expect(root.dataset.pvcDataGridOverflowing).toBe("true");
    expect(root.dataset.pvcDataGridScrollPosition).toBe("middle");
  });

  it("leaves the affordance attributes untouched when they have not changed", async () => {
    await start({ mode: "offset", total: 400 });
    const container = target("scrollContainer");
    countReads(container, "scrollWidth", 300);
    await wheelTo(ROW_HEIGHT);
    const root = document.querySelector('[data-controller="pathogen--data-grid"]');
    const writes = [];
    const observer = new MutationObserver((records) => writes.push(...records));
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-pvc-data-grid-overflowing", "data-pvc-data-grid-scroll-position"],
    });

    await wheelTo(4 * ROW_HEIGHT);

    expect([...writes, ...observer.takeRecords()]).toEqual([]);
    observer.disconnect();
    expect(root.dataset.pvcDataGridScrollPosition).toBe("start");
  });

  it("measures the header once per resize rather than after every render", async () => {
    await start({ mode: "offset", total: 400, header: true });
    const header = document.querySelector(".pvc-data-grid__row--header");
    const offsetHeight = countReads(header, "offsetHeight", 40);

    await wheelTo(20 * ROW_HEIGHT);
    await wheelTo(60 * ROW_HEIGHT);
    expect(offsetHeight.count).toBe(0);

    window.dispatchEvent(new Event("resize"));
    await settle(150);
    expect(offsetHeight.count).toBe(1);
  });
});

describe("returning to the grid with Tab", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return rowsPayload((page - 1) * 4, 4);
    });
  });

  const tabStop = () => document.querySelector('[role="grid"] [tabindex="0"]');

  it("makes the first fully visible row the tab stop once the user has scrolled away", async () => {
    await start({ mode: "offset", total: 400 });
    cellAt(1).focus();
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();

    // Row 201 is partly scrolled under the header; row 202 is the first fully visible.
    await wheelTo(200 * ROW_HEIGHT + 10);

    await vi.waitFor(() => expect(Number(tabStop().getAttribute("data-pathogen--data-grid-row-index"))).toBe(202));
  });

  it("keeps the scroll padding clear of the sticky header for browser focus scrolling", async () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function () {
      return this.classList.contains("pvc-data-grid__row--header") ? 36 : 0;
    });
    await start({ mode: "offset", total: 400, header: true });

    expect(target("scrollContainer").style.getPropertyValue("--pvc-data-grid-header-height")).toBe("36px");
  });
});
