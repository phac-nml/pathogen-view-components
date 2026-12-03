import { afterEach, describe, expect, it } from "vitest";
import { PaginationStatusPresenter } from "pathogen_view_components/data_grid_controller/pagination_status_presenter";

function makePresenter({ withRefresh = true } = {}) {
  const grid = document.createElement("div");
  const status = document.createElement("p");
  status.dataset.loadingText = "Loading";
  status.dataset.loadedText = "%{count} rows loaded";
  status.dataset.endText = "All %{count} rows loaded";
  status.dataset.fetchErrorText = "Retry";
  status.dataset.mismatchText = "Refresh";
  status.dataset.rangeText = "Rows %{start}-%{end} of %{count}";
  status.dataset.rangeTotalText = "Rows %{start}-%{end} of %{total}";
  const position = document.createElement("p");
  const retry = document.createElement("button");
  const refresh = withRefresh ? document.createElement("a") : null;
  document.body.append(grid, status, position, retry);
  if (refresh) document.body.append(refresh);

  const presenter = new PaginationStatusPresenter({
    grid,
    status,
    position,
    retry,
    refresh,
    virtualStatusMessage: (key, fallback) => (key === "loadedText" ? "Rows ready" : fallback),
  });

  return { presenter, grid, status, position, retry, refresh };
}

describe("PaginationStatusPresenter", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    document.documentElement.removeAttribute("lang");
  });

  it("returns false when no status region is provided", () => {
    const presenter = new PaginationStatusPresenter({
      grid: null,
      status: null,
      position: null,
      retry: null,
      refresh: null,
      virtualStatusMessage: () => "",
    });

    expect(
      presenter.setBusy({
        isBusy: true,
        paginationError: null,
        hasMore: true,
        cursorMode: true,
        totalRows: 0,
      }),
    ).toBe(false);
    expect(presenter.showError(true)).toBe(null);
    expect(presenter.clearRecovery(document.body)).toBe(false);
    expect(presenter.message("rangeText", { start: 1 })).toBe("");
  });

  const busy = (presenter, isBusy, waiting, extra = {}) =>
    presenter.setBusy({
      isBusy,
      waiting,
      paginationError: null,
      hasMore: true,
      cursorMode: true,
      totalRows: 4,
      ...extra,
    });

  it("announces loading the user is waiting for, then its completion", () => {
    const { presenter, status } = makePresenter();

    expect(busy(presenter, true, true)).toBe(true);
    expect(status.textContent).toBe("Loading");

    busy(presenter, false, false, { hasMore: false, cursorMode: false });
    expect(status.textContent).toBe("Rows ready");
  });

  it("announces completion once the awaited rows arrive, even while prefetching continues", () => {
    const { presenter, status } = makePresenter();
    busy(presenter, true, true);

    busy(presenter, true, false);

    expect(status.textContent).toBe("4 rows loaded");
  });

  it("stays silent while loading rows the user is not waiting for", () => {
    const { presenter, status } = makePresenter();
    status.textContent = "Earlier";

    expect(busy(presenter, true, false)).toBe(true);
    busy(presenter, false, false);

    expect(status.textContent).toBe("Earlier");
  });

  it("leaves the busy state to the rows that are loading, not the whole grid", () => {
    const { presenter, grid } = makePresenter();

    busy(presenter, true, true);
    busy(presenter, false, false);

    expect(grid.hasAttribute("aria-busy")).toBe(false);
  });

  it("does not rewrite an unchanged announcement", () => {
    const { presenter, status } = makePresenter();
    busy(presenter, true, true);
    const node = status.firstChild;

    busy(presenter, true, true);

    expect(status.firstChild).toBe(node);
  });

  it("replaces an error once loading succeeds, even when the retry was silent", () => {
    const { presenter, status } = makePresenter();
    presenter.showError(false);
    busy(presenter, false, false, { paginationError: "fetchErrorText" });
    expect(status.textContent).toBe("Retry");

    busy(presenter, false, false);

    expect(status.textContent).toBe("4 rows loaded");
  });

  it("renders mismatch recovery when refresh is available", () => {
    const { presenter, status, retry, refresh } = makePresenter();

    const key = presenter.showError(true);

    expect(key).toBe("mismatchText");
    expect(status.textContent).toBe("Refresh");
    expect(retry.hidden).toBe(true);
    expect(refresh.hidden).toBe(false);
  });

  it("falls back to retry messaging when refresh is unavailable", () => {
    const { presenter, status, retry } = makePresenter({ withRefresh: false });

    const key = presenter.showError(true);

    expect(key).toBe("fetchErrorText");
    expect(status.textContent).toBe("Retry");
    expect(retry.hidden).toBe(false);
    expect(presenter.clearRecovery(document.body)).toBe(false);
  });

  it("clears recovery controls and reports retry focus handoff", () => {
    const { presenter, retry, refresh } = makePresenter();
    document.body.append(retry, refresh);
    retry.focus();

    const retryHadFocus = presenter.clearRecovery(document.activeElement);

    expect(retryHadFocus).toBe(true);
    expect(retry.hidden).toBe(true);
    expect(refresh.hidden).toBe(true);
  });

  it("updates the position label for unknown and known totals", () => {
    const { presenter, position } = makePresenter();

    presenter.updatePosition({ start: 1, end: 20, count: 40, total: null });
    expect(position.textContent).toBe("Rows 1-20 of 40");

    presenter.updatePosition({ start: 21, end: 40, count: 40, total: 100 });
    expect(position.textContent).toBe("Rows 21-40 of 100");
  });

  it("interpolates missing placeholders as empty strings", () => {
    const { presenter } = makePresenter();

    expect(presenter.message("rangeTotalText", { start: 1 })).toBe("Rows 1- of ");
  });

  it("picks the plural form for the count", () => {
    const { presenter, status } = makePresenter();
    status.dataset.loadedTextOne = "%{count} row loaded";
    status.dataset.loadedTextOther = "%{count} rows loaded";

    expect(presenter.message("loadedText", { count: 1 })).toBe("1 row loaded");
    expect(presenter.message("loadedText", { count: 2 })).toBe("2 rows loaded");
  });

  it("follows the page language's plural rules and number format", () => {
    document.documentElement.lang = "fr";
    const { presenter, status } = makePresenter();
    status.dataset.loadedTextOne = "%{count} ligne chargée";
    status.dataset.loadedTextOther = "%{count} lignes chargées";

    expect(presenter.message("loadedText", { count: 0 })).toBe("0 ligne chargée");
    expect(presenter.message("loadedText", { count: 200000 })).toBe(
      `${new Intl.NumberFormat("fr").format(200000)} lignes chargées`,
    );
  });

  it("groups digits in counts and row positions", () => {
    document.documentElement.lang = "en";
    const { presenter, position } = makePresenter();

    presenter.updatePosition({ start: 199981, end: 200000, count: 200000, total: 245310 });

    expect(position.textContent).toBe("Rows 199,981-200,000 of 245,310");
  });

  it("falls back to the single template when no plural forms are given", () => {
    const { presenter } = makePresenter();

    expect(presenter.message("loadedText", { count: 1 })).toBe("1 rows loaded");
  });
});
