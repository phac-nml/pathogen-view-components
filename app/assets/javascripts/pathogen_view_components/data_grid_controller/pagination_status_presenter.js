export class PaginationStatusPresenter {
  #status;
  #position;
  #retry;
  #refresh;
  #virtualStatusMessage;
  #formatters = null;
  // The status shows loading or an error that a later state must replace.
  #pending = false;

  constructor({ status, position, retry, refresh, virtualStatusMessage }) {
    this.#status = status;
    this.#position = position;
    this.#retry = retry;
    this.#refresh = refresh;
    this.#virtualStatusMessage = virtualStatusMessage;
  }

  get hasStatus() {
    return this.#status instanceof HTMLElement;
  }

  // Announces loading only while the user waits for it. Background requests
  // leave the live region alone so they do not interrupt a screen reader, and
  // the grid is not marked busy: placeholder rows carry their own aria-busy.
  setBusy({ isBusy, waiting = false, paginationError, hasMore, cursorMode, totalRows }) {
    if (!this.hasStatus) return false;

    if (isBusy && waiting) {
      this.#announce(this.message("loadingText", { count: totalRows }));
      this.#pending = true;
      return true;
    }
    // Nothing was announced that this state needs to replace.
    if (!this.#pending) return true;

    const key = paginationError || (hasMore ? "loadedText" : "endText");
    this.#announce(
      !paginationError && !cursorMode
        ? this.#virtualStatusMessage("loadedText", "")
        : this.message(key, { count: totalRows }),
    );
    this.#pending = Boolean(paginationError);
    return true;
  }

  #announce(text) {
    if (this.#status.textContent !== text) this.#status.textContent = text;
  }

  showError(refreshRequired) {
    if (!this.hasStatus) return null;

    const recoverWithRefresh = refreshRequired === true && this.#hasRefreshControl();
    const key = recoverWithRefresh ? "mismatchText" : "fetchErrorText";

    this.#announce(this.message(key));
    this.#pending = true;
    if (this.#retry instanceof HTMLElement) this.#retry.hidden = recoverWithRefresh;
    if (this.#refresh instanceof HTMLElement) this.#refresh.hidden = !recoverWithRefresh;

    return key;
  }

  #hasRefreshControl() {
    return this.#refresh instanceof HTMLElement && this.#refresh.isConnected;
  }

  clearRecovery(activeElement) {
    if (!this.hasStatus) return false;

    const retryHadFocus = this.#retry instanceof HTMLElement && activeElement === this.#retry;
    if (this.#retry instanceof HTMLElement) this.#retry.hidden = true;
    if (this.#refresh instanceof HTMLElement) this.#refresh.hidden = true;

    return retryHadFocus;
  }

  updatePosition({ start, end, count, total }) {
    if (!(this.#position instanceof HTMLElement) || !this.hasStatus) return;

    this.#position.textContent = this.message(total === null ? "rangeText" : "rangeTotalText", {
      start,
      end,
      count,
      total,
    });
  }

  // Fills %{token} placeholders the server left in the template. The token names
  // are the contract shared with PaginationStatusComponent#message (Ruby side).
  // A counted message may also carry one template per plural category, such as
  // data-loaded-text-one, chosen with the page language's plural rules.
  message(key, values = {}) {
    const dataset = this.#status?.dataset || {};
    const template = this.#pluralTemplate(dataset, key, values.count) || dataset[key] || "";
    return template.replace(/%\{(\w+)\}/g, (_, name) => this.#formatValue(values[name]));
  }

  #pluralTemplate(dataset, key, count) {
    if (typeof count !== "number") return null;

    const category = this.#intl().plural.select(count);
    return dataset[`${key}${category[0].toUpperCase()}${category.slice(1)}`] || null;
  }

  #formatValue(value) {
    return typeof value === "number" ? this.#intl().number.format(value) : String(value ?? "");
  }

  #intl() {
    if (!this.#formatters) {
      const locale = this.#status?.closest("[lang]")?.lang || undefined;
      this.#formatters = { plural: new Intl.PluralRules(locale), number: new Intl.NumberFormat(locale) };
    }
    return this.#formatters;
  }
}
