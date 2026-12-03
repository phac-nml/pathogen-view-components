import { Application } from "@hotwired/stimulus";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DataGridController from "../../../app/assets/javascripts/pathogen_view_components/data_grid_controller";

const flush = async () => Promise.resolve();

const dispatchKey = (target, key, options = {}) => {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    key,
    ...options,
  });

  target.dispatchEvent(event);

  return event;
};

describe("data_grid_controller", () => {
  let application;

  beforeEach(async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Alpha
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="true"
                >
                  <a href="/samples/S-001" tabindex="-1">Open</a>
                  <button type="button" tabindex="-1">Edit</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p data-pathogen--data-grid-target="scrollHint" hidden>Scroll horizontally to view more columns.</p>
        <div
          data-pathogen--data-grid-target="errorState"
          data-default-message="Something went wrong while rendering this grid. Refresh or try again."
          hidden
        >
          <p data-pathogen--data-grid-target="errorMessage">
            Something went wrong while rendering this grid. Refresh or try again.
          </p>
        </div>
      </div>
    `;

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();
  });

  afterEach(() => {
    application?.stop();
    document.body.innerHTML = "";
  });

  it("does not move focus into the grid on initialization", () => {
    const firstCell = document.querySelector('[data-pathogen--data-grid-column-index="0"]');

    expect(document.activeElement).toBe(document.body);
    expect(firstCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });

  it("does not navigate the grid from an input outside a cell", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    const search = document.createElement("input");
    search.type = "search";
    gridRoot.prepend(search);
    search.focus();

    const event = dispatchKey(search, "ArrowRight");

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(search);
  });

  it("shows the error state when a runtime error event is dispatched", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    const errorState = document.querySelector('[data-pathogen--data-grid-target="errorState"]');
    const errorMessage = document.querySelector('[data-pathogen--data-grid-target="errorMessage"]');

    gridRoot.dispatchEvent(
      new CustomEvent("pathogen:data-grid:error", {
        bubbles: true,
        detail: { message: "Grid render failed. Please retry." },
      }),
    );

    expect(gridRoot.dataset.pvcDataGridState).toBe("error");
    expect(errorState.hidden).toBe(false);
    expect(errorMessage.textContent).toContain("Grid render failed. Please retry.");
  });

  it("clears the error state when clear-error is dispatched", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    const errorState = document.querySelector('[data-pathogen--data-grid-target="errorState"]');

    gridRoot.dispatchEvent(
      new CustomEvent("pathogen:data-grid:error", {
        bubbles: true,
        detail: { message: "Grid render failed. Please retry." },
      }),
    );
    expect(errorState.hidden).toBe(false);

    gridRoot.dispatchEvent(new CustomEvent("pathogen:data-grid:clear-error", { bubbles: true }));

    expect(errorState.hidden).toBe(true);
    expect(gridRoot.dataset.pvcDataGridState).toBeUndefined();
  });

  it("moves focus from the hidden grid to the error, and back once it clears", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    const errorState = document.querySelector('[data-pathogen--data-grid-target="errorState"]');
    const secondCell = document.querySelector('[data-pathogen--data-grid-column-index="1"]');
    secondCell.focus();

    gridRoot.dispatchEvent(new CustomEvent("pathogen:data-grid:error", { bubbles: true }));
    expect(document.activeElement).toBe(errorState);
    expect(errorState.tabIndex).toBe(-1);

    gridRoot.dispatchEvent(new CustomEvent("pathogen:data-grid:clear-error", { bubbles: true }));
    expect(document.activeElement).toBe(secondCell);
  });

  it("clears an error safely when the grid's rows were replaced while it showed", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    document.querySelector('[data-pathogen--data-grid-column-index="0"]').focus();
    gridRoot.dispatchEvent(new CustomEvent("pathogen:data-grid:error", { bubbles: true }));
    document.querySelector('[role="grid"] tbody').innerHTML = "";

    gridRoot.dispatchEvent(new CustomEvent("pathogen:data-grid:clear-error", { bubbles: true }));

    expect(document.querySelector('[data-pathogen--data-grid-target="errorState"]').hidden).toBe(true);
  });

  it("leaves focus outside the grid alone when an error appears and clears", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();

    gridRoot.dispatchEvent(new CustomEvent("pathogen:data-grid:error", { bubbles: true }));
    expect(document.activeElement).toBe(outside);

    gridRoot.dispatchEvent(new CustomEvent("pathogen:data-grid:clear-error", { bubbles: true }));
    expect(document.activeElement).toBe(outside);
  });

  it("shows horizontal overflow affordance and hint at the starting edge", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    const scrollHint = document.querySelector('[data-pathogen--data-grid-target="scrollHint"]');

    Object.defineProperty(scrollContainer, "clientWidth", { configurable: true, value: 200 });
    Object.defineProperty(scrollContainer, "scrollWidth", { configurable: true, value: 420 });
    Object.defineProperty(scrollContainer, "scrollLeft", { configurable: true, writable: true, value: 0 });

    scrollContainer.dispatchEvent(new Event("scroll"));

    expect(gridRoot.dataset.pvcDataGridOverflowing).toBe("true");
    expect(gridRoot.dataset.pvcDataGridScrollPosition).toBe("start");
    expect(scrollHint.hidden).toBe(false);
  });

  it("updates horizontal overflow state as the user scrolls", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    const scrollHint = document.querySelector('[data-pathogen--data-grid-target="scrollHint"]');

    Object.defineProperty(scrollContainer, "clientWidth", { configurable: true, value: 200 });
    Object.defineProperty(scrollContainer, "scrollWidth", { configurable: true, value: 420 });
    Object.defineProperty(scrollContainer, "scrollLeft", { configurable: true, writable: true, value: 80 });
    scrollContainer.dispatchEvent(new Event("scroll"));

    expect(gridRoot.dataset.pvcDataGridScrollPosition).toBe("middle");
    expect(scrollHint.hidden).toBe(true);

    scrollContainer.scrollLeft = 220;
    scrollContainer.dispatchEvent(new Event("scroll"));

    expect(gridRoot.dataset.pvcDataGridScrollPosition).toBe("end");
  });

  it("clears the overflow affordance once the grid fits its container", () => {
    const gridRoot = document.querySelector('[data-controller="pathogen--data-grid"]');
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    const scrollHint = document.querySelector('[data-pathogen--data-grid-target="scrollHint"]');
    let clientWidth = 200;
    Object.defineProperty(scrollContainer, "clientWidth", { configurable: true, get: () => clientWidth });
    Object.defineProperty(scrollContainer, "scrollWidth", { configurable: true, value: 420 });
    scrollContainer.dispatchEvent(new Event("scroll"));
    expect(scrollHint.hidden).toBe(false);

    clientWidth = 420;
    window.dispatchEvent(new Event("resize"));

    expect(gridRoot.dataset.pvcDataGridOverflowing).toBeUndefined();
    expect(gridRoot.dataset.pvcDataGridScrollPosition).toBeUndefined();
    expect(scrollHint.hidden).toBe(true);
  });

  it("keeps focus on the cell during grid navigation until widget mode is entered", () => {
    const firstCell = document.querySelector('[data-pathogen--data-grid-column-index="0"]');
    const interactiveCell = document.querySelector('[data-pathogen--data-grid-column-index="1"]');
    const link = interactiveCell.querySelector("a");

    firstCell.focus();
    dispatchKey(firstCell, "ArrowRight");

    expect(document.activeElement).toBe(interactiveCell);
    expect(interactiveCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
    expect(link.tabIndex).toBe(-1);
  });

  it("does not wrap ArrowRight past the end of the row", () => {
    const interactiveCell = document.querySelector('[data-pathogen--data-grid-column-index="1"]');

    interactiveCell.focus();
    const event = dispatchKey(interactiveCell, "ArrowRight");

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(interactiveCell);
    expect(interactiveCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });

  it("enters widget mode with Enter and exits with Escape", () => {
    const interactiveCell = document.querySelector('[data-pathogen--data-grid-column-index="1"]');
    const link = interactiveCell.querySelector("a");
    const button = interactiveCell.querySelector("button");

    interactiveCell.focus();
    dispatchKey(interactiveCell, "Enter");

    expect(document.activeElement).toBe(link);
    expect(link.tabIndex).toBe(0);
    expect(button.tabIndex).toBe(-1);

    dispatchKey(link, "Escape");

    expect(document.activeElement).toBe(interactiveCell);
    expect(interactiveCell.tabIndex).toBe(0);
    expect(link.tabIndex).toBe(-1);
    expect(button.tabIndex).toBe(-1);
  });

  it("does not hijack arrow keys while focus is inside an interactive descendant", () => {
    const firstCell = document.querySelector('[data-pathogen--data-grid-column-index="0"]');
    const interactiveCell = document.querySelector('[data-pathogen--data-grid-column-index="1"]');
    const link = interactiveCell.querySelector("a");

    interactiveCell.focus();
    dispatchKey(interactiveCell, "F2");
    const event = dispatchKey(link, "ArrowLeft");

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(link);
    expect(firstCell.getAttribute("data-pathogen--data-grid-active")).toBeNull();
    expect(interactiveCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });

  it("uses arrow keys to move between widgets in widget mode", () => {
    const interactiveCell = document.querySelector('[data-pathogen--data-grid-column-index="1"]');
    const link = interactiveCell.querySelector("a");
    const button = interactiveCell.querySelector("button");

    interactiveCell.focus();
    dispatchKey(interactiveCell, "Enter");

    const forward = dispatchKey(link, "ArrowRight");
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(button);
    expect(button.tabIndex).toBe(0);
    expect(link.tabIndex).toBe(-1);

    const backward = dispatchKey(button, "ArrowLeft");
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(link);
    expect(link.tabIndex).toBe(0);
    expect(button.tabIndex).toBe(-1);
  });

  it("passes arrow keys through to text inputs in widget mode", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="true"
                >
                  <input type="text" value="abc" tabindex="-1" />
                  <button type="button" tabindex="-1">Apply</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const interactiveCell = document.querySelector('[data-pathogen--data-grid-column-index="0"]');
    const input = interactiveCell.querySelector("input");

    interactiveCell.focus();
    dispatchKey(interactiveCell, "Enter");
    const event = dispatchKey(input, "ArrowRight");

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  it("moves focus to the last body cell with Ctrl+End", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  ID
                </th>
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Name
                </th>
              </tr>
            </thead>
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Alpha
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  A-1
                </td>
              </tr>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Beta
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  B-1
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const firstCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    const lastCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="2"][data-pathogen--data-grid-column-index="1"]',
    );

    firstCell.focus();
    dispatchKey(firstCell, "End", { ctrlKey: true });

    expect(document.activeElement).toBe(lastCell);
    expect(lastCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
    expect(lastCell.tabIndex).toBe(0);
  });

  it("ArrowRight scrolls horizontally when target cell is out of view", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Left
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Right
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    const leftCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    const rightCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );

    scrollContainer.scrollLeft = 0;
    scrollContainer.scrollTop = 0;
    scrollContainer.getBoundingClientRect = () => ({
      left: 0,
      right: 100,
      top: 0,
      bottom: 100,
    });
    leftCell.getBoundingClientRect = () => ({
      left: 10,
      right: 50,
      top: 10,
      bottom: 30,
    });
    rightCell.getBoundingClientRect = () => ({
      left: 150,
      right: 230,
      top: 10,
      bottom: 30,
    });

    leftCell.focus();
    dispatchKey(leftCell, "ArrowRight");

    expect(document.activeElement).toBe(rightCell);
    expect(scrollContainer.scrollLeft).toBe(130);
  });

  it("ArrowDown scrolls vertically when target cell is out of view", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Row 1
                </td>
              </tr>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Row 2
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    const firstRowCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    const secondRowCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="2"][data-pathogen--data-grid-column-index="0"]',
    );

    scrollContainer.scrollLeft = 0;
    scrollContainer.scrollTop = 0;
    scrollContainer.getBoundingClientRect = () => ({
      left: 0,
      right: 120,
      top: 0,
      bottom: 100,
    });
    firstRowCell.getBoundingClientRect = () => ({
      left: 10,
      right: 90,
      top: 10,
      bottom: 30,
    });
    secondRowCell.getBoundingClientRect = () => ({
      left: 10,
      right: 90,
      top: 150,
      bottom: 190,
    });

    firstRowCell.focus();
    dispatchKey(firstRowCell, "ArrowDown");

    expect(document.activeElement).toBe(secondRowCell);
    expect(scrollContainer.scrollTop).toBe(90);
  });

  it("ArrowUp keeps focused body cell visible below sticky header", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th
                  role="columnheader"
                  class="pvc-data-grid__cell pvc-data-grid__cell--header"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Header
                </th>
              </tr>
            </thead>
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Row 1
                </td>
              </tr>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Row 2
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    const headerCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="0"][data-pathogen--data-grid-column-index="0"]',
    );
    const firstRowCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    const secondRowCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="2"][data-pathogen--data-grid-column-index="0"]',
    );

    scrollContainer.scrollTop = 40;
    scrollContainer.getBoundingClientRect = () => ({
      left: 0,
      right: 120,
      top: 0,
      bottom: 100,
    });
    headerCell.getBoundingClientRect = () => ({
      left: 0,
      right: 120,
      top: 0,
      bottom: 24,
    });
    firstRowCell.getBoundingClientRect = () => ({
      left: 10,
      right: 90,
      top: 10,
      bottom: 30,
    });
    secondRowCell.getBoundingClientRect = () => ({
      left: 10,
      right: 90,
      top: 45,
      bottom: 65,
    });

    secondRowCell.focus();
    dispatchKey(secondRowCell, "ArrowUp");

    expect(document.activeElement).toBe(firstRowCell);
    expect(scrollContainer.scrollTop).toBe(26);
  });

  it("does not intercept Tab in grid mode — allows browser to exit the grid", () => {
    const firstCell = document.querySelector('[data-pathogen--data-grid-column-index="0"]');
    const interactiveCell = document.querySelector('[data-pathogen--data-grid-column-index="1"]');

    // Tab from a plain cell
    firstCell.focus();
    const tabFromPlain = dispatchKey(firstCell, "Tab");
    expect(tabFromPlain.defaultPrevented).toBe(false);

    // Tab from a cell that has multiple interactive elements (grid mode, not widget mode)
    interactiveCell.focus();
    const tabFromInteractive = dispatchKey(interactiveCell, "Tab");
    expect(tabFromInteractive.defaultPrevented).toBe(false);
  });

  it("Tab cycles between interactive elements only in widget mode when there is no next interactive cell", () => {
    const interactiveCell = document.querySelector('[data-pathogen--data-grid-column-index="1"]');
    const link = interactiveCell.querySelector("a");
    const button = interactiveCell.querySelector("button");

    // Enter widget mode
    interactiveCell.focus();
    dispatchKey(interactiveCell, "Enter");
    expect(document.activeElement).toBe(link);

    // Tab from link → button (widget mode cycling)
    const tabEvent = dispatchKey(link, "Tab");
    expect(tabEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(button);

    // Tab from last interactive element with no next interactive cell → not prevented
    const tabFromLast = dispatchKey(button, "Tab");
    expect(tabFromLast.defaultPrevented).toBe(false);
  });

  it("Tab moves to the next interactive cell while staying in widget mode", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="true"
                >
                  <a href="/samples/S-001" tabindex="-1">Open</a>
                  <button type="button" tabindex="-1">Edit</button>
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="true"
                >
                  <a href="/samples/S-002" tabindex="-1">Inspect</a>
                  <button type="button" tabindex="-1">Queue</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const firstInteractiveCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    const editButton = firstInteractiveCell.querySelector("button");
    const secondInteractiveCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );
    const secondLink = secondInteractiveCell.querySelector("a");

    firstInteractiveCell.focus();
    dispatchKey(firstInteractiveCell, "Enter");
    dispatchKey(firstInteractiveCell.querySelector("a"), "Tab");
    const tabFromLast = dispatchKey(editButton, "Tab");

    expect(tabFromLast.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(secondLink);
    expect(secondInteractiveCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
    expect(secondLink.tabIndex).toBe(0);
  });

  it("Shift+Tab moves to the previous interactive cell while staying in widget mode", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="true"
                >
                  <a href="/samples/S-001" tabindex="-1">Open</a>
                  <button type="button" tabindex="-1">Edit</button>
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="true"
                >
                  <a href="/samples/S-002" tabindex="-1">Inspect</a>
                  <button type="button" tabindex="-1">Queue</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const secondInteractiveCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );
    const secondLink = secondInteractiveCell.querySelector("a");
    const firstInteractiveCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    const firstButton = firstInteractiveCell.querySelector("button");

    secondInteractiveCell.focus();
    dispatchKey(secondInteractiveCell, "Enter");
    const shiftTabFromFirst = dispatchKey(secondLink, "Tab", { shiftKey: true });

    expect(shiftTabFromFirst.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(firstButton);
    expect(firstInteractiveCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
    expect(firstButton.tabIndex).toBe(0);
  });

  it("moves focus to the first header cell with Ctrl+Home", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  ID
                </th>
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Name
                </th>
              </tr>
            </thead>
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Alpha
                </td>
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  A-1
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const lastCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );
    const firstHeaderCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="0"][data-pathogen--data-grid-column-index="0"]',
    );

    lastCell.focus();
    dispatchKey(lastCell, "Home", { ctrlKey: true });

    expect(document.activeElement).toBe(firstHeaderCell);
    expect(firstHeaderCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
    expect(firstHeaderCell.tabIndex).toBe(0);
  });

  it("moves focus to the last body cell with Ctrl+End from widget mode", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  ID
                </th>
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Alpha
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="true"
                >
                  <a href="/samples/S-001" tabindex="-1">Open</a>
                  <button type="button" tabindex="-1">Edit</button>
                </td>
              </tr>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Beta
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Done
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const interactiveCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );
    const link = interactiveCell.querySelector("a");
    const lastCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="2"][data-pathogen--data-grid-column-index="1"]',
    );

    interactiveCell.focus();
    dispatchKey(interactiveCell, "Enter");
    dispatchKey(link, "End", { ctrlKey: true });

    expect(document.activeElement).toBe(lastCell);
    expect(lastCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
    expect(link.tabIndex).toBe(-1);
  });

  it("Home moves focus to first cell in current row", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  ID
                </th>
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Name
                </th>
              </tr>
            </thead>
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Alpha
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  A-1
                </td>
              </tr>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Beta
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  B-1
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const secondColumn = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );
    const firstColumn = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );

    secondColumn.focus();
    dispatchKey(secondColumn, "Home");

    expect(document.activeElement).toBe(firstColumn);
    expect(firstColumn.getAttribute("data-pathogen--data-grid-active")).toBe("true");
    expect(firstColumn.tabIndex).toBe(0);
  });

  it("End moves focus to last cell in current row", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  ID
                </th>
                <th
                  role="columnheader"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Name
                </th>
              </tr>
            </thead>
            <tbody>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="0"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-active="true"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Alpha
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="1"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  A-1
                </td>
              </tr>
              <tr role="row">
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  Beta
                </td>
                <td
                  role="gridcell"
                  tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="2"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false"
                >
                  B-1
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const firstColumn = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    const lastColumn = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );

    firstColumn.focus();
    dispatchKey(firstColumn, "End");

    expect(document.activeElement).toBe(lastColumn);
    expect(lastColumn.getAttribute("data-pathogen--data-grid-active")).toBe("true");
    expect(lastColumn.tabIndex).toBe(0);
  });

  it("PageDown moves focus down by page size preserving column", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">ID</th>
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false">Name</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from({ length: 5 }, (_, i) => {
                const r = i + 1;
                const isFirst = r === 1;
                return `
              <tr role="row">
                <td role="gridcell" tabindex="${isFirst ? "0" : "-1"}"
                  ${isFirst ? 'data-pathogen--data-grid-active="true"' : ""}
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">R${r}-C0</td>
                <td role="gridcell" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false">R${r}-C1</td>
              </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    // Mock dimensions so pageSize = Math.floor(3 / 1) - 1 = 2 (sticky header adjusts by 1)
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scrollContainer, "clientHeight", { configurable: true, value: 3 });
    Object.defineProperty(scrollContainer, "scrollHeight", { configurable: true, value: 10 });

    const startCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );
    const expectedCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="3"][data-pathogen--data-grid-column-index="1"]',
    );

    startCell.focus();
    dispatchKey(startCell, "PageDown");

    expect(document.activeElement).toBe(expectedCell);
    expect(expectedCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });

  it("PageUp moves focus up by page size preserving column", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">ID</th>
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false">Name</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from({ length: 5 }, (_, i) => {
                const r = i + 1;
                const isFirst = r === 1;
                return `
              <tr role="row">
                <td role="gridcell" tabindex="${isFirst ? "0" : "-1"}"
                  ${isFirst ? 'data-pathogen--data-grid-active="true"' : ""}
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">R${r}-C0</td>
                <td role="gridcell" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false">R${r}-C1</td>
              </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    // Mock dimensions so pageSize = Math.floor(3 / 1) - 1 = 2 (sticky header adjusts by 1)
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scrollContainer, "clientHeight", { configurable: true, value: 3 });
    Object.defineProperty(scrollContainer, "scrollHeight", { configurable: true, value: 10 });

    const startCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="5"][data-pathogen--data-grid-column-index="1"]',
    );
    const expectedCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="3"][data-pathogen--data-grid-column-index="1"]',
    );

    startCell.focus();
    dispatchKey(startCell, "PageUp");

    expect(document.activeElement).toBe(expectedCell);
    expect(expectedCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });

  it("PageDown clamps to last row when near bottom", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">ID</th>
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false">Name</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from({ length: 5 }, (_, i) => {
                const r = i + 1;
                const isFirst = r === 1;
                return `
              <tr role="row">
                <td role="gridcell" tabindex="${isFirst ? "0" : "-1"}"
                  ${isFirst ? 'data-pathogen--data-grid-active="true"' : ""}
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">R${r}-C0</td>
                <td role="gridcell" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false">R${r}-C1</td>
              </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scrollContainer, "clientHeight", { configurable: true, value: 2 });
    Object.defineProperty(scrollContainer, "scrollHeight", { configurable: true, value: 10 });

    const startCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="4"][data-pathogen--data-grid-column-index="0"]',
    );
    const lastRowCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="5"][data-pathogen--data-grid-column-index="0"]',
    );

    startCell.focus();
    dispatchKey(startCell, "PageDown");

    expect(document.activeElement).toBe(lastRowCell);
    expect(lastRowCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });

  it("PageUp clamps to first body row when near top", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">ID</th>
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false">Name</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from({ length: 5 }, (_, i) => {
                const r = i + 1;
                const isFirst = r === 1;
                return `
              <tr role="row">
                <td role="gridcell" tabindex="${isFirst ? "0" : "-1"}"
                  ${isFirst ? 'data-pathogen--data-grid-active="true"' : ""}
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">R${r}-C0</td>
                <td role="gridcell" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="1"
                  data-pathogen--data-grid-has-interactive="false">R${r}-C1</td>
              </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scrollContainer, "clientHeight", { configurable: true, value: 2 });
    Object.defineProperty(scrollContainer, "scrollHeight", { configurable: true, value: 10 });

    const startCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="2"][data-pathogen--data-grid-column-index="0"]',
    );
    const firstBodyCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );

    startCell.focus();
    dispatchKey(startCell, "PageUp");

    expect(document.activeElement).toBe(firstBodyCell);
    expect(firstBodyCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });

  it("PageDown reduces page size by 1 when sticky header is present", async () => {
    document.body.innerHTML = `
      <div data-controller="pathogen--data-grid">
        <div data-pathogen--data-grid-target="scrollContainer">
          <table role="grid" data-pathogen--data-grid-target="grid">
            <thead>
              <tr role="row">
                <th role="columnheader" tabindex="-1"
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="0"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">ID</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from({ length: 5 }, (_, i) => {
                const r = i + 1;
                const isFirst = r === 1;
                return `
              <tr role="row">
                <td role="gridcell" tabindex="${isFirst ? "0" : "-1"}"
                  ${isFirst ? 'data-pathogen--data-grid-active="true"' : ""}
                  data-pathogen--data-grid-target="cell"
                  data-pathogen--data-grid-row-index="${r}"
                  data-pathogen--data-grid-column-index="0"
                  data-pathogen--data-grid-has-interactive="false">R${r}</td>
              </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    application.stop();
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    // clientHeight=2, rowHeight=1 → raw page size = 2
    // With sticky header adjustment: pageSize = max(1, 2 - 1) = 1
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scrollContainer, "clientHeight", { configurable: true, value: 2 });
    Object.defineProperty(scrollContainer, "scrollHeight", { configurable: true, value: 10 });

    const startCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    const expectedCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="2"][data-pathogen--data-grid-column-index="0"]',
    );

    startCell.focus();
    dispatchKey(startCell, "PageDown");

    expect(document.activeElement).toBe(expectedCell);
    expect(expectedCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });
});

describe("data_grid_controller (virtual mode)", () => {
  let application;

  /**
   * Generates virtual grid HTML with N rows.
   * NOTE: This markup must stay in sync with virtual_state_component.html.erb.
   */
  const virtualGridHTML = (rowCount, { viewportHeight = 200 } = {}) => {
    const headerCells = `
      <div role="columnheader" tabindex="-1"
        data-pathogen--data-grid-target="cell"
        data-pathogen--data-grid-row-index="0"
        data-pathogen--data-grid-column-index="0"
        data-pathogen--data-grid-has-interactive="false">
        ID
      </div>
      <div role="columnheader" tabindex="-1"
        data-pathogen--data-grid-target="cell"
        data-pathogen--data-grid-row-index="0"
        data-pathogen--data-grid-column-index="1"
        data-pathogen--data-grid-has-interactive="false">
        Name
      </div>`;

    const rows = Array.from({ length: rowCount }, (_, i) => {
      const rowIndex = i + 1;
      const isFirst = i === 0;
      return `
        <div role="row" aria-rowindex="${rowIndex + 1}" style="grid-template-columns: 120px 200px; height: 40px;">
          <div role="gridcell"
            tabindex="${isFirst ? "0" : "-1"}"
            ${isFirst ? 'data-pathogen--data-grid-active="true"' : ""}
            data-pathogen--data-grid-target="cell"
            data-pathogen--data-grid-row-index="${rowIndex}"
            data-pathogen--data-grid-column-index="0"
            data-pathogen--data-grid-has-interactive="false">
            ID-${String(rowIndex).padStart(3, "0")}
          </div>
          <div role="gridcell"
            tabindex="-1"
            data-pathogen--data-grid-target="cell"
            data-pathogen--data-grid-row-index="${rowIndex}"
            data-pathogen--data-grid-column-index="1"
            data-pathogen--data-grid-has-interactive="false">
            Name ${rowIndex}
          </div>
        </div>`;
    });

    return `
      <div data-controller="pathogen--data-grid" class="pvc-data-grid">
        <div data-pathogen--data-grid-target="scrollContainer"
             class="pvc-data-grid__scroll"
             style="height: ${viewportHeight}px; overflow: auto;">
          <div role="grid" data-pathogen--data-grid-target="grid"
               aria-rowcount="${rowCount + 1}" aria-colcount="2">
            <div class="pvc-data-grid__virtual-status"
                 data-pathogen--data-grid-target="virtualStatus"
                 data-loading-text="Loading rows…"
                 data-loaded-text="Rows loaded."
                 role="status"
                 aria-live="polite">
              Loading rows…
            </div>
            <div role="row" class="pvc-data-grid__row pvc-data-grid__row--header"
                 aria-rowindex="1" style="grid-template-columns: 120px 200px;">
              ${headerCells}
            </div>
            <div class="pvc-data-grid__viewport" data-pathogen--data-grid-target="viewport">
              <div class="pvc-data-grid__spacer"></div>
              ${rows.join("\n")}
            </div>
          </div>
        </div>
      </div>`;
  };

  const virtualPaginatedGridHTML = ({
    totalRows = 5000,
    seedRows = 20,
    viewportHeight = 200,
    rowOffset = 0,
    searchParams = null,
  } = {}) => {
    const seededRows = Array.from({ length: seedRows }, (_, i) => {
      const globalIndex = i + rowOffset;
      const rowIndex = globalIndex + 1;
      const isFirst = i === 0;
      return `
        <div role="row" aria-rowindex="${globalIndex + 2}" data-pvc-data-grid-global-row-index="${globalIndex}" style="height: 40px;">
          <div role="gridcell"
            tabindex="${isFirst ? "0" : "-1"}"
            ${isFirst ? 'data-pathogen--data-grid-active="true"' : ""}
            data-pathogen--data-grid-target="cell"
            data-pathogen--data-grid-row-index="${rowIndex}"
            data-pathogen--data-grid-column-index="0"
            data-pathogen--data-grid-has-interactive="false">
            ID-${String(rowIndex).padStart(3, "0")}
          </div>
          <div role="gridcell"
            tabindex="-1"
            data-pathogen--data-grid-target="cell"
            data-pathogen--data-grid-row-index="${rowIndex}"
            data-pathogen--data-grid-column-index="1"
            data-pathogen--data-grid-has-interactive="false">
            Name ${rowIndex}
          </div>
        </div>`;
    });

    return `
      <div data-controller="pathogen--data-grid" class="pvc-data-grid pvc-data-grid--virtual">
        <div data-pathogen--data-grid-target="scrollContainer"
             class="pvc-data-grid__scroll"
             style="height: ${viewportHeight}px; overflow: auto;">
          <div role="grid" data-pathogen--data-grid-target="grid"
               aria-rowcount="${totalRows + 1}"
               aria-colcount="2"
               data-pvc-data-grid-total-count="${totalRows}"
               data-pvc-data-grid-rows-url="/demo/samples/rows.json"
               data-pvc-data-grid-page-size="20"
               data-pvc-data-grid-row-offset="${rowOffset}"
               ${searchParams ? `data-pvc-data-grid-search-params="${searchParams.replaceAll("&", "&amp;")}"` : ""}>
            <div class="pvc-data-grid__virtual-status"
                 data-pathogen--data-grid-target="virtualStatus"
                 data-loading-text="Loading rows…"
                 data-loaded-text="Rows loaded."
                 data-loading-more-text="Loading more rows…"
                 data-fetch-error-text="Unable to load more rows."
                 role="status"
                 aria-live="polite">
              Loading rows…
            </div>
            <div data-pathogen--data-grid-target="errorState" hidden>
              <p data-pathogen--data-grid-target="errorMessage"></p>
            </div>
            <div role="row" class="pvc-data-grid__row pvc-data-grid__row--header" aria-rowindex="1">
              <div role="columnheader" tabindex="-1"
                data-pathogen--data-grid-target="cell"
                data-pathogen--data-grid-row-index="0"
                data-pathogen--data-grid-column-index="0"
                data-pathogen--data-grid-has-interactive="false">ID</div>
              <div role="columnheader" tabindex="-1"
                data-pathogen--data-grid-target="cell"
                data-pathogen--data-grid-row-index="0"
                data-pathogen--data-grid-column-index="1"
                data-pathogen--data-grid-has-interactive="false">Name</div>
            </div>
            <div class="pvc-data-grid__viewport" data-pathogen--data-grid-target="viewport">
              <div class="pvc-data-grid__spacer"></div>
              ${seededRows.join("\n")}
            </div>
          </div>
        </div>
      </div>`;
  };

  const virtualInteractiveGridHTML = (rowCount, { viewportHeight = 200 } = {}) => {
    const headerCells = `
      <div role="columnheader" tabindex="-1"
        data-pathogen--data-grid-target="cell"
        data-pathogen--data-grid-row-index="0"
        data-pathogen--data-grid-column-index="0"
        data-pathogen--data-grid-has-interactive="false">
        Actions
      </div>`;

    const rows = Array.from({ length: rowCount }, (_, i) => {
      const rowIndex = i + 1;
      const isFirst = i === 0;
      return `
        <div role="row" aria-rowindex="${rowIndex + 1}" style="grid-template-columns: 260px; height: 40px;">
          <div role="gridcell"
            tabindex="${isFirst ? "0" : "-1"}"
            ${isFirst ? 'data-pathogen--data-grid-active="true"' : ""}
            data-pathogen--data-grid-target="cell"
            data-pathogen--data-grid-row-index="${rowIndex}"
            data-pathogen--data-grid-column-index="0"
            data-pathogen--data-grid-has-interactive="true">
            <a href="/samples/${rowIndex}" tabindex="-1">Open ${rowIndex}</a>
            <button type="button" tabindex="-1">Edit ${rowIndex}</button>
          </div>
        </div>`;
    });

    return `
      <div data-controller="pathogen--data-grid" class="pvc-data-grid pvc-data-grid--virtual">
        <div data-pathogen--data-grid-target="scrollContainer"
             class="pvc-data-grid__scroll"
             style="height: ${viewportHeight}px; overflow: auto;">
          <div role="grid" data-pathogen--data-grid-target="grid"
               aria-rowcount="${rowCount + 1}" aria-colcount="1">
            <div class="pvc-data-grid__virtual-status"
                 data-pathogen--data-grid-target="virtualStatus"
                 data-loading-text="Loading rows…"
                 data-loaded-text="Rows loaded."
                 role="status"
                 aria-live="polite">
              Loading rows…
            </div>
            <div role="row" class="pvc-data-grid__row pvc-data-grid__row--header"
                 aria-rowindex="1" style="grid-template-columns: 260px;">
              ${headerCells}
            </div>
            <div class="pvc-data-grid__viewport" data-pathogen--data-grid-target="viewport">
              <div class="pvc-data-grid__spacer"></div>
              ${rows.join("\n")}
            </div>
          </div>
        </div>
      </div>`;
  };

  afterEach(() => {
    application?.stop();
    document.body.innerHTML = "";
  });

  it("detaches rows and sets spacer height on connect", async () => {
    document.body.innerHTML = virtualGridHTML(50);
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const spacer = document.querySelector(".pvc-data-grid__spacer");
    const viewport = document.querySelector(".pvc-data-grid__viewport");
    const renderedRows = viewport.querySelectorAll('[role="row"]');

    // Spacer should have height representing all rows
    // (jsdom doesn't compute offsetHeight, so rowHeight falls back to 40)
    expect(spacer.style.height).toBe("2000px"); // 50 × 40

    // Not all rows should be in the DOM (only visible + buffer)
    // With viewport=200, rowHeight=40, that's 5 visible + 10 buffer = 15 max
    // But clamped to totalRows if less
    expect(renderedRows.length).toBeLessThanOrEqual(50);
  });

  it("toggles aria-busy and updates virtual status text when initialization completes", async () => {
    document.body.innerHTML = virtualGridHTML(25);
    const grid = document.querySelector('[data-pathogen--data-grid-target="grid"]');
    const status = document.querySelector('[data-pathogen--data-grid-target="virtualStatus"]');
    const setAttributeSpy = vi.spyOn(grid, "setAttribute");

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    expect(setAttributeSpy).toHaveBeenCalledWith("aria-busy", "true");
    expect(setAttributeSpy).toHaveBeenCalledWith("aria-busy", "false");
    expect(grid.getAttribute("aria-busy")).toBe("false");
    expect(status.textContent.trim()).toBe("Rows loaded.");

    setAttributeSpy.mockRestore();
  });

  it("registers one scroll and resize listener in virtual mode", async () => {
    document.body.innerHTML = virtualGridHTML(25);
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    const scrollListenerSpy = vi.spyOn(scrollContainer, "addEventListener");
    const resizeListenerSpy = vi.spyOn(window, "addEventListener");

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    expect(scrollListenerSpy.mock.calls.filter(([eventName]) => eventName === "scroll")).toHaveLength(1);
    expect(resizeListenerSpy.mock.calls.filter(([eventName]) => eventName === "resize")).toHaveLength(1);

    scrollListenerSpy.mockRestore();
    resizeListenerSpy.mockRestore();
  });

  it("preserves keyboard navigation between visible cells in virtual mode", async () => {
    document.body.innerHTML = virtualGridHTML(20);
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const firstCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );

    // First cell should exist and be focusable
    expect(firstCell).not.toBeNull();
    firstCell.focus();

    // Navigate right
    dispatchKey(firstCell, "ArrowRight");
    const rightCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="1"]',
    );
    expect(document.activeElement).toBe(rightCell);
  });

  it("navigates down through virtual rows", async () => {
    document.body.innerHTML = virtualGridHTML(20);
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const firstCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );

    firstCell.focus();
    dispatchKey(firstCell, "ArrowDown");

    const secondRowCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="2"][data-pathogen--data-grid-column-index="0"]',
    );
    expect(secondRowCell).not.toBeNull();
    expect(document.activeElement).toBe(secondRowCell);
    expect(secondRowCell.getAttribute("data-pathogen--data-grid-active")).toBe("true");
  });

  it("keeps one rendered virtual cell tabbable after scrolling the active row out of the window", async () => {
    document.body.innerHTML = virtualGridHTML(80);
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback();
      return 1;
    });

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    scrollContainer.scrollTop = 1200;
    scrollContainer.dispatchEvent(new Event("scroll"));

    const focusableCells = document.querySelectorAll(
      '.pvc-data-grid__viewport [data-pathogen--data-grid-target~="cell"][tabindex="0"]',
    );

    expect(focusableCells).toHaveLength(1);
    // 1200px / 40px rows: row 31 is the first visible; rows from 21 are overscan.
    expect(focusableCells[0].getAttribute("data-pathogen--data-grid-row-index")).toBe("31");
    expect(focusableCells[0].getAttribute("data-pathogen--data-grid-column-index")).toBe("0");

    rafSpy.mockRestore();
  });

  it("header cells are accessible for Ctrl+Home navigation", async () => {
    document.body.innerHTML = virtualGridHTML(10);
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    // Navigate to a data cell first
    const dataCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    dataCell.focus();

    // Ctrl+Home should go to first header cell
    dispatchKey(dataCell, "Home", { ctrlKey: true });

    const headerCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="0"][data-pathogen--data-grid-column-index="0"]',
    );
    expect(document.activeElement).toBe(headerCell);
  });

  it("moves Ctrl+End to the absolute last cell in a paginated virtual grid", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      async json() {
        return { rows: [] };
      },
    });

    document.body.innerHTML = virtualPaginatedGridHTML({ totalRows: 5000, seedRows: 20 });
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const firstCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    firstCell.focus();

    dispatchKey(firstCell, "End", { ctrlKey: true });

    const renderedLastCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="5000"][data-pathogen--data-grid-column-index="1"]',
    );
    expect(renderedLastCell).not.toBeNull();
    expect(document.activeElement?.getAttribute("data-pathogen--data-grid-row-index")).toBe("5000");
    expect(document.activeElement?.getAttribute("data-pathogen--data-grid-column-index")).toBe("1");

    fetchSpy.mockRestore();
  });

  it("includes configured search parameters in paginated row requests", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      async json() {
        return { rows: [] };
      },
    });

    document.body.innerHTML = virtualPaginatedGridHTML({
      totalRows: 100,
      seedRows: 20,
      searchParams: "status%5B%5D=open&status%5B%5D=closed&sort=name",
    });
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();
    await flush();

    expect(fetchSpy).toHaveBeenCalled();
    const requestUrl = new URL(fetchSpy.mock.calls[0][0], window.location.origin);
    expect(requestUrl.searchParams.getAll("status[]")).toEqual(["open", "closed"]);
    expect(requestUrl.searchParams.get("sort")).toBe("name");

    fetchSpy.mockRestore();
  });

  it("rerenders top rows after Ctrl+Home from the bottom of a paginated virtual grid", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      async json() {
        return { rows: [] };
      },
    });

    document.body.innerHTML = virtualPaginatedGridHTML({ totalRows: 5000, seedRows: 20 });
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const firstCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    firstCell.focus();
    dispatchKey(firstCell, "End", { ctrlKey: true });

    const lastCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="5000"][data-pathogen--data-grid-column-index="1"]',
    );
    expect(lastCell).not.toBeNull();
    expect(document.querySelector('[data-pathogen--data-grid-row-index="1"]')).toBeNull();

    dispatchKey(lastCell, "Home", { ctrlKey: true });

    const headerCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="0"][data-pathogen--data-grid-column-index="0"]',
    );
    const topRowCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="1"][data-pathogen--data-grid-column-index="0"]',
    );
    expect(document.activeElement).toBe(headerCell);
    expect(topRowCell).not.toBeNull();

    fetchSpy.mockRestore();
  });

  it("positions the initial viewport at a non-zero paginated row offset", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      async json() {
        return { rows: [] };
      },
    });

    document.body.innerHTML = virtualPaginatedGridHTML({ totalRows: 5000, seedRows: 20, rowOffset: 20 });
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scrollContainer, "clientHeight", { configurable: true, value: 200 });
    Object.defineProperty(scrollContainer, "clientWidth", { configurable: true, value: 400 });
    Object.defineProperty(scrollContainer, "scrollTop", { configurable: true, writable: true, value: 0 });

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    expect(scrollContainer.scrollTop).toBe(800);
    expect(document.querySelector('[data-pathogen--data-grid-row-index="21"]')).not.toBeNull();

    fetchSpy.mockRestore();
  });

  it("sizes the scroll range before restoring a row offset so the browser does not clamp it", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, json: async () => ({ rows: [] }) });
    document.body.innerHTML = virtualPaginatedGridHTML({ totalRows: 5000, seedRows: 20, rowOffset: 20 });
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    const spacer = scrollContainer.querySelector(".pvc-data-grid__spacer");
    let scrollTop = 0;
    Object.defineProperty(scrollContainer, "clientHeight", { configurable: true, value: 200 });
    Object.defineProperty(scrollContainer, "clientWidth", { configurable: true, value: 400 });
    Object.defineProperty(scrollContainer, "scrollTop", {
      configurable: true,
      get: () => scrollTop,
      // A browser clamps scrollTop to the scrollable height.
      set: (value) => {
        scrollTop = Math.max(0, Math.min(value, (Number.parseFloat(spacer.style.height) || 0) - 200));
      },
    });

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    expect(scrollContainer.scrollTop).toBe(800);
  });

  it("clears the pagination error after a successful page load", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const requestUrl = new URL(url);
      const limit = Number(requestUrl.searchParams.get("limit"));
      const start = (Number(requestUrl.searchParams.get("page")) - 1) * limit;
      const count = Math.max(0, Math.min(limit, 100 - start));
      const rows = Array.from({ length: count }, (_, offset) => {
        const index = start + offset;
        return {
          index,
          html: `<div role="row" aria-rowindex="${index + 2}" data-pvc-data-grid-global-row-index="${index}"></div>`,
        };
      });
      return { ok: true, json: async () => ({ rows }) };
    });
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback();
      return 1;
    });

    document.body.innerHTML = virtualPaginatedGridHTML({ totalRows: 100, seedRows: 60 });
    const grid = document.querySelector('[data-pathogen--data-grid-target="grid"]');
    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scrollContainer, "clientHeight", { configurable: true, value: 200 });
    Object.defineProperty(scrollContainer, "scrollTop", { configurable: true, writable: true, value: 0 });

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();
    await flush();

    const errorState = document.querySelector('[data-pathogen--data-grid-target="errorState"]');
    grid.dispatchEvent(
      new CustomEvent("pathogen:data-grid:error", {
        bubbles: true,
        detail: { message: "Unable to load more rows." },
      }),
    );
    expect(errorState.hidden).toBe(false);

    scrollContainer.scrollTop = 2400;
    scrollContainer.dispatchEvent(new Event("scroll"));
    scrollContainer.dispatchEvent(new Event("scrollend"));
    await vi.waitFor(() => expect(errorState.hidden).toBe(true));

    expect(fetchSpy).toHaveBeenCalled();
    expect(errorState.hidden).toBe(true);
    expect(grid.getAttribute("aria-busy")).toBe("false");

    rafSpy.mockRestore();
    fetchSpy.mockRestore();
  });

  it("Tab moves to the next logical interactive row across a virtual window boundary", async () => {
    document.body.innerHTML = virtualInteractiveGridHTML(40);
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback();
      return 1;
    });

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    scrollContainer.scrollTop = 600;
    scrollContainer.dispatchEvent(new Event("scroll"));

    const currentCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="30"][data-pathogen--data-grid-column-index="0"]',
    );
    expect(currentCell).not.toBeNull();

    currentCell.focus();
    dispatchKey(currentCell, "Enter");
    const currentButton = currentCell.querySelector("button");
    const tabFromLast = dispatchKey(currentButton, "Tab");

    const nextLink = document.querySelector(
      '[data-pathogen--data-grid-row-index="31"][data-pathogen--data-grid-column-index="0"] a',
    );
    expect(tabFromLast.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(nextLink);

    rafSpy.mockRestore();
  });

  it("Shift+Tab moves to the previous logical interactive row across a virtual window boundary", async () => {
    document.body.innerHTML = virtualInteractiveGridHTML(40);
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback();
      return 1;
    });

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    scrollContainer.scrollTop = 600;
    scrollContainer.dispatchEvent(new Event("scroll"));

    const currentCell = document.querySelector(
      '[data-pathogen--data-grid-row-index="6"][data-pathogen--data-grid-column-index="0"]',
    );
    expect(currentCell).not.toBeNull();

    currentCell.focus();
    dispatchKey(currentCell, "Enter");
    const currentLink = currentCell.querySelector("a");
    const shiftTabFromFirst = dispatchKey(currentLink, "Tab", { shiftKey: true });

    const previousButton = document.querySelector(
      '[data-pathogen--data-grid-row-index="5"][data-pathogen--data-grid-column-index="0"] button',
    );
    expect(shiftTabFromFirst.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(previousButton);

    rafSpy.mockRestore();
  });

  it("coalesces multiple scroll events into one animation-frame render", async () => {
    document.body.innerHTML = virtualGridHTML(200);
    const rafSpy = vi.spyOn(window, "requestAnimationFrame");

    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const scrollContainer = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    scrollContainer.dispatchEvent(new Event("scroll"));
    scrollContainer.dispatchEvent(new Event("scroll"));

    expect(rafSpy).toHaveBeenCalledTimes(1);
    rafSpy.mockRestore();
  });

  it("keeps loading cells and refetches after reconnecting with an empty page cache", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    );
    document.body.innerHTML = virtualPaginatedGridHTML({ totalRows: 1000, seedRows: 20 });
    const root = document.querySelector('[data-controller="pathogen--data-grid"]');
    const scroll = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scroll, "clientHeight", { configurable: true, value: 200 });
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await vi.advanceTimersByTimeAsync(20);
    scroll.scrollTop = 20000;
    scroll.dispatchEvent(new Event("scroll"));
    await vi.advanceTimersByTimeAsync(180);
    const requestsBeforeReconnect = fetchSpy.mock.calls.length;

    root.remove();
    await flush();
    document.body.append(root);
    await vi.advanceTimersByTimeAsync(30);

    expect(root.querySelector('[role="row"][aria-busy="true"] [role="gridcell"]')).not.toBeNull();
    expect(root.querySelectorAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1);
    expect(fetchSpy.mock.calls.length).toBeGreaterThan(requestsBeforeReconnect);
    vi.useRealTimers();
  });

  it("fetches newly visible pages after the viewport grows", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      const rowIndex = page - 1;
      return {
        ok: true,
        json: async () => ({
          rows: [
            {
              index: rowIndex,
              html: `<div role="row" aria-rowindex="${rowIndex + 2}" data-pvc-data-grid-global-row-index="${rowIndex}" style="height:40px"><div role="gridcell" tabindex="-1" data-pathogen--data-grid-target="cell" data-pathogen--data-grid-row-index="${page}" data-pathogen--data-grid-column-index="0">Row ${page}</div></div>`,
            },
          ],
        }),
      };
    });
    document.body.innerHTML = virtualPaginatedGridHTML({ totalRows: 100, seedRows: 1 }).replace(
      'data-pvc-data-grid-page-size="20"',
      'data-pvc-data-grid-page-size="1"',
    );
    const scroll = document.querySelector('[data-pathogen--data-grid-target="scrollContainer"]');
    Object.defineProperty(scroll, "clientHeight", { configurable: true, value: 200 });
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await vi.advanceTimersByTimeAsync(30);
    const previousRequests = fetchSpy.mock.calls.length;

    Object.defineProperty(scroll, "clientHeight", { configurable: true, value: 800 });
    window.dispatchEvent(new Event("resize"));
    await vi.advanceTimersByTimeAsync(180);

    expect(fetchSpy.mock.calls.length).toBeGreaterThan(previousRequests);
    expect(document.querySelector('[role="row"][aria-busy="true"]')).toBeNull();
    vi.useRealTimers();
  });

  it("updates row measurements on debounced resize", async () => {
    vi.useFakeTimers();
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback();
      return 1;
    });

    document.body.innerHTML = virtualGridHTML(20);
    application = Application.start();
    application.register("pathogen--data-grid", DataGridController);
    await flush();

    const viewport = document.querySelector(".pvc-data-grid__viewport");
    const firstRenderedRow = viewport.querySelector('[role="row"]');
    Object.defineProperty(firstRenderedRow, "offsetHeight", { value: 60, configurable: true });

    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(120);

    const spacer = document.querySelector(".pvc-data-grid__spacer");
    expect(spacer.style.height).toBe("1200px");

    rafSpy.mockRestore();
    vi.useRealTimers();
  });
});
