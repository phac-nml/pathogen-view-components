import { describe, expect, it } from "vitest";

import { buildRowsUrl, PaginatedRowSource, parseRows } from "pathogen_view_components/data_grid_controller/page_source";

const makeSource = (overrides = {}) =>
  new PaginatedRowSource({
    url: "/rows.json",
    pageSize: 20,
    totalRows: 100,
    origin: "https://example.test",
    fetchFn: async () => ({ ok: true, json: async () => ({ rows: [] }) }),
    ...overrides,
  });

describe("parseRows", () => {
  it("parses fragments as inactive so the grid keeps one tab stop", () => {
    const rows = parseRows({
      rows: [
        {
          index: 0,
          html: `<div role="row" aria-rowindex="2" data-pvc-data-grid-global-row-index="0"><div role="gridcell" tabindex="0" data-pathogen--data-grid-target="cell" data-pathogen--data-grid-active="true"><button type="button">Edit</button><a href="/s/1">View</a><span tabindex="0">Custom</span></div></div>`,
        },
      ],
    });
    const row = rows.get(0);

    expect(row.querySelector('[role="gridcell"]').getAttribute("tabindex")).toBe("-1");
    expect(row.querySelector("[data-pathogen--data-grid-active]")).toBeNull();
    expect(row.querySelector("button").getAttribute("tabindex")).toBe("-1");
    expect(row.querySelector("a").getAttribute("tabindex")).toBe("-1");
    expect(row.querySelector("span").getAttribute("tabindex")).toBe("-1");
  });

  it("returns an empty map for missing or malformed payloads", () => {
    expect(parseRows(null).size).toBe(0);
    expect(parseRows({}).size).toBe(0);
    expect(parseRows({ rows: [{ index: 1, html: "   " }] }).size).toBe(0);
  });

  const indexedRow = (index, text = `Row ${index + 1}`) =>
    `<div role="row" aria-rowindex="${index + 2}" data-pvc-data-grid-global-row-index="${index}">${text}</div>`;

  it("skips entries that do not parse into a row element", () => {
    const rows = parseRows({
      rows: [
        { index: 0, html: indexedRow(0) },
        { index: 1, html: "<span>not a row</span>" },
      ],
    });

    expect(rows.size).toBe(1);
    expect(rows.get(0)?.getAttribute("role")).toBe("row");
  });

  it("keeps each later row at its own index when an earlier entry is malformed", () => {
    const rows = parseRows({
      rows: [
        { index: 0, html: "<span>not a row</span>" },
        { index: 1, html: indexedRow(1, "Sample 2") },
        { index: 2, html: indexedRow(2, "Sample 3") + indexedRow(3, "Sample 4") },
        { index: 3, html: indexedRow(3, "Sample 4") },
      ],
    });

    expect([...rows.keys()]).toEqual([1, 3]);
    expect(rows.get(1).textContent).toBe("Sample 2");
    expect(rows.get(3).textContent).toBe("Sample 4");
  });

  it("skips a row whose own index attributes disagree with its entry", () => {
    const rows = parseRows({
      rows: [
        { index: 4, html: indexedRow(5) },
        { index: 6, html: indexedRow(6).replace('aria-rowindex="8"', 'aria-rowindex="3"') },
        { index: "7", html: indexedRow(7) },
        { index: 8, html: indexedRow(8) },
      ],
    });

    expect([...rows.keys()]).toEqual([8]);
    expect(rows.get(8).ownerDocument).toBe(document);
  });
});

describe("PaginatedRowSource.needsRow", () => {
  it("guards against non-finite or out-of-range indexes", () => {
    const source = makeSource();
    expect(source.needsRow(Number.NaN)).toBe(false);
    expect(source.needsRow(-1)).toBe(false);
    expect(source.needsRow(100)).toBe(false);
    expect(source.needsRow(5)).toBe(true);
  });
});

describe("PaginatedRowSource.missingPagesForRange", () => {
  it("returns nothing for invalid ranges", () => {
    const source = makeSource();
    expect(source.missingPagesForRange(-1, 5)).toEqual([]);
    expect(source.missingPagesForRange(5, 5)).toEqual([]);
  });
});

describe("PaginatedRowSource.fetchPage error handling", () => {
  it("throws when the response is not ok", async () => {
    const source = makeSource({
      fetchFn: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    });

    await expect(source.fetchPage(1)).rejects.toThrow(/status 500/);
  });

  it.each([
    [500, false],
    [503, false],
    [400, true],
    [401, true],
    [403, true],
    [409, true],
    [410, true],
    [422, true],
  ])("marks HTTP %s as refresh required: %s", async (status, refreshRequired) => {
    const source = makeSource({ fetchFn: async () => ({ ok: false, status, json: async () => ({}) }) });

    await expect(source.fetchPage(1)).rejects.toMatchObject({ refreshRequired });
  });

  it("treats a non-JSON response, such as a login page after a redirect, as refresh required", async () => {
    const source = makeSource({
      fetchFn: async () => ({ ok: true, redirected: true, json: async () => JSON.parse("<!DOCTYPE html>") }),
    });

    await expect(source.fetchPage(1)).rejects.toMatchObject({ refreshRequired: true });
  });

  it("resolves as aborted when the request is aborted while reading the body", async () => {
    const source = makeSource({
      fetchFn: async () => ({
        ok: true,
        json: async () => {
          throw Object.assign(new Error("aborted"), { name: "AbortError" });
        },
      }),
    });

    await expect(source.fetchPage(1)).resolves.toMatchObject({ aborted: true });
  });

  it("resolves as aborted when the request is aborted", async () => {
    const source = makeSource({
      fetchFn: async () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      },
    });

    const result = await source.fetchPage(1);

    expect(result.aborted).toBe(true);
    expect(result.rows.size).toBe(0);
  });

  it("rethrows non-abort fetch errors", async () => {
    const source = makeSource({
      fetchFn: async () => {
        throw new Error("network down");
      },
    });

    await expect(source.fetchPage(1)).rejects.toThrow(/network down/);
  });
});

describe("PaginatedRowSource page coverage", () => {
  const row = (index) => ({
    index,
    html: `<div role="row" aria-rowindex="${index + 2}" data-pvc-data-grid-global-row-index="${index}">R${index}</div>`,
  });
  const sourceReturning = (rows) =>
    makeSource({ pageSize: 4, totalRows: 10, fetchFn: async () => ({ ok: true, json: async () => ({ rows }) }) });

  it("accepts a full page and a short final page", async () => {
    await expect(sourceReturning([4, 5, 6, 7].map(row)).fetchPage(2)).resolves.toMatchObject({ aborted: false });
    await expect(sourceReturning([8, 9].map(row)).fetchPage(3)).resolves.toMatchObject({ aborted: false });
  });

  it.each([
    ["an empty page", []],
    ["a short page before the end", [4, 5].map(row)],
    ["rows from another page", [40, 41, 42, 43].map(row)],
  ])("rejects %s as refresh required", async (_label, rows) => {
    await expect(sourceReturning(rows).fetchPage(2)).rejects.toMatchObject({ refreshRequired: true });
  });
});

describe("buildRowsUrl", () => {
  it("resolves relative row URLs against the page origin", () => {
    const url = buildRowsUrl({ url: "/rows?q=1", origin: "https://example.test", params: { page: 2 } });

    expect(url.toString()).toBe("https://example.test/rows?q=1&page=2");
  });

  it("refuses rows from another origin, whose HTML the grid would insert", () => {
    let error;
    try {
      buildRowsUrl({ url: "https://elsewhere.test/rows", origin: "https://example.test", params: {} });
    } catch (caught) {
      error = caught;
    }

    expect(error.message).toMatch(/same origin/);
    expect(error.refreshRequired).toBe(true);
  });
});
