import { expect, test } from "@playwright/test";

// A counted virtual grid in a real browser: layout, scroll clamping and focus
// scrolling that jsdom cannot model. 2,000 rows arrive in offset pages of 50.
const grid = (page) => page.getByRole("grid", { name: "Samples" });
const scroller = (page) => page.locator(".pvc-data-grid__scroll");
const activeRowIndex = (page) =>
  page.evaluate(() => Number(document.activeElement.getAttribute("data-pathogen--data-grid-row-index")));

async function scrollToRow(page, rowIndex) {
  await scroller(page).evaluate((element, index) => {
    // Use the pitch the grid positions rows with, not the rendered fractional height.
    const [first, second] = element.querySelectorAll('.pvc-data-grid__viewport [role="row"]');
    element.scrollTop = index * (parseFloat(second.style.top) - parseFloat(first.style.top));
  }, rowIndex);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/grid");
  await expect(page.locator("[data-virtual-ready]")).toBeAttached();
});

test("scrolling deep into the grid loads the rows in view at their positions", async ({ page }) => {
  await scrollToRow(page, 1500);

  const row = grid(page).locator('[role="row"][aria-rowindex="1502"]');
  await expect(row).toContainText("Sample 1501");
  await expect(row).not.toHaveAttribute("aria-busy", "true");
  await expect(row).toBeInViewport();
});

test("keyboard edge keys reach rows that were never loaded and keep them in view", async ({ page }) => {
  await grid(page).getByRole("gridcell", { name: "SAM-0001" }).focus();

  await page.keyboard.press("Control+End");
  await expect.poll(() => activeRowIndex(page)).toBe(2000);
  await expect(page.locator(":focus")).toBeInViewport();

  await page.keyboard.press("ArrowUp");
  await expect.poll(() => activeRowIndex(page)).toBe(1999);
  // Ctrl+End also moved to the last column; the row still names its sample.
  await expect(grid(page).locator('[role="row"]', { has: page.locator(":focus") })).toContainText("SAM-1999");

  await page.keyboard.press("Control+Home");
  await expect.poll(() => activeRowIndex(page)).toBe(0);
});

test("returning with Tab after scrolling lands on a visible row clear of the header", async ({ page }) => {
  await grid(page).getByRole("gridcell", { name: "SAM-0001" }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#before")).toBeFocused();

  // Leave the top row partly under the sticky header.
  await scrollToRow(page, 800.4);
  await expect(grid(page).locator('[aria-rowindex="803"]')).toContainText("Sample 802");
  await page.keyboard.press("Tab");

  const focused = page.locator(":focus");
  await expect(focused).toHaveAttribute("role", /gridcell|rowheader/);
  const headerBottom = await grid(page)
    .locator(".pvc-data-grid__row--header")
    .evaluate((header) => header.getBoundingClientRect().bottom);
  const focusedTop = await focused.evaluate((cell) => cell.getBoundingClientRect().top);
  expect(focusedTop).toBeGreaterThanOrEqual(headerBottom - 1);
  expect(await activeRowIndex(page)).toBeGreaterThan(800);
});

test("the grid page has no automated WCAG A/AA violations", async ({ page }) => {
  await page.addScriptTag({ url: "/axe.js" });
  const results = await page.evaluate(() =>
    window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
    }),
  );
  expect(results.violations.map(({ id, nodes }) => ({ id, count: nodes.length }))).toEqual([]);
});
