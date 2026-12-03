import { Application } from "@hotwired/stimulus";
import { afterEach, describe, expect, it } from "vitest";

import DataGridController from "../../../app/assets/javascripts/pathogen_view_components/data_grid_controller";

// The grid only claims keys the APG grid pattern assigns to it. Browser
// shortcuts and text-editing keys belong to the browser and to the control.
let application;

const key = (target, name, options = {}) =>
  target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: name, ...options }));
const cellAt = (row, column) =>
  document.querySelector(
    `[data-pathogen--data-grid-row-index="${row}"][data-pathogen--data-grid-column-index="${column}"]`,
  );

function cell(row, column, content = `R${row}C${column}`, interactive = false) {
  return `<td role="gridcell" tabindex="${row === 1 && column === 0 ? 0 : -1}" data-pathogen--data-grid-target="cell"
    data-pathogen--data-grid-row-index="${row}" data-pathogen--data-grid-column-index="${column}"
    data-pathogen--data-grid-has-interactive="${interactive}">${content}</td>`;
}

async function start() {
  document.body.innerHTML = `<div data-controller="pathogen--data-grid">
    <div data-pathogen--data-grid-target="scrollContainer">
      <table role="grid" data-pathogen--data-grid-target="grid"><tbody>
        <tr role="row">${cell(1, 0)}${cell(1, 1, '<input type="text" tabindex="-1" value="note">', true)}${cell(1, 2)}</tr>
        <tr role="row">${cell(2, 0)}${cell(2, 1, '<button type="button" tabindex="-1">Edit</button>', true)}${cell(2, 2)}</tr>
      </tbody></table>
    </div></div>`;
  application = Application.start();
  application.register("pathogen--data-grid", DataGridController);
  await Promise.resolve();
}

afterEach(() => {
  application?.stop();
  document.body.innerHTML = "";
});

describe("keys the grid leaves alone", () => {
  it.each([
    ["ArrowLeft", { altKey: true }],
    ["ArrowRight", { altKey: true }],
    ["ArrowLeft", { metaKey: true }],
    ["ArrowDown", { ctrlKey: true }],
    ["PageDown", { ctrlKey: true }],
    ["Home", { altKey: true }],
  ])("does not treat %s with %o as cell navigation", async (name, modifiers) => {
    await start();
    cellAt(1, 1).focus();

    const notPrevented = key(cellAt(1, 1), name, modifiers);

    expect(notPrevented).toBe(true);
    expect(document.activeElement).toBe(cellAt(1, 1));
  });

  it("still handles Ctrl+Home and Ctrl+End on cells", async () => {
    await start();
    cellAt(1, 1).focus();

    expect(key(cellAt(1, 1), "End", { ctrlKey: true })).toBe(false);
    expect(document.activeElement).toBe(cellAt(2, 2));
  });

  it("leaves Ctrl+Home and Ctrl+End to a text field in widget mode", async () => {
    await start();
    const input = cellAt(1, 1).querySelector("input");
    cellAt(1, 1).focus();
    key(cellAt(1, 1), "Enter");
    expect(document.activeElement).toBe(input);

    expect(key(input, "End", { ctrlKey: true })).toBe(true);
    expect(key(input, "Home", { metaKey: true })).toBe(true);
    expect(document.activeElement).toBe(input);
  });

  it("keeps Ctrl+End as a grid shortcut from a button in widget mode", async () => {
    await start();
    const button = cellAt(2, 1).querySelector("button");
    cellAt(2, 1).focus();
    key(cellAt(2, 1), "Enter");
    expect(document.activeElement).toBe(button);

    expect(key(button, "End", { ctrlKey: true })).toBe(false);
    expect(document.activeElement).toBe(cellAt(2, 2));
  });
});

describe("F2 toggles widget mode", () => {
  it("returns to grid navigation on a second F2", async () => {
    await start();
    const button = cellAt(2, 1).querySelector("button");
    cellAt(2, 1).focus();

    key(cellAt(2, 1), "F2");
    expect(document.activeElement).toBe(button);

    expect(key(button, "F2")).toBe(false);
    expect(document.activeElement).toBe(cellAt(2, 1));
  });
});

describe("Space on a focused cell", () => {
  it.each([[{}], [{ shiftKey: true }]])("does not scroll the grid from a plain cell (%o)", async (modifiers) => {
    await start();
    cellAt(1, 0).focus();

    const notPrevented = key(cellAt(1, 0), " ", modifiers);

    expect(notPrevented).toBe(false);
    expect(document.activeElement).toBe(cellAt(1, 0));
  });

  it("leaves Space to a focused control inside the cell", async () => {
    await start();
    const button = cellAt(2, 1).querySelector("button");
    cellAt(2, 1).focus();
    key(cellAt(2, 1), "Enter");
    expect(document.activeElement).toBe(button);

    expect(key(button, " ")).toBe(true);
  });
});
