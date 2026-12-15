import { columnIndexOf, rowIndexOf } from "pathogen_view_components/data_grid_controller/navigation";

const FORWARD_KEYS = new Set(["ArrowDown", "PageDown"]);

// Handles forward keys whose target lies past the loaded rows of a cursor grid.
// Focus first moves as far as the loaded rows allow, so the key always has a
// visible effect, then continues to the target once the next batch arrives.
// While a batch has failed, keys do not re-request it; Retry resumes loading.
export function navigateCursorBoundary({
  event,
  activeCell,
  viewport,
  pageSize,
  boundaryIntent,
  setBoundaryIntent,
  hasPaginationError,
  focusCell,
  cellByCoordinate,
}) {
  if (!viewport?.hasMore || !FORWARD_KEYS.has(event.key)) return false;

  const current = rowIndexOf(activeCell);
  const column = columnIndexOf(activeCell);
  const target = current + (event.key === "PageDown" ? pageSize : 1);
  if (target <= viewport.totalRows) return false;

  event.preventDefault();
  if (current < viewport.totalRows) focusRow(viewport.totalRows, column, { viewport, focusCell, cellByCoordinate });
  if (hasPaginationError()) return true;

  const intent = { active: document.activeElement, target, column };
  setBoundaryIntent(intent);

  viewport.loadNext().then(() => {
    if (boundaryIntent() !== intent || document.activeElement !== intent.active || hasPaginationError()) return;

    setBoundaryIntent(null);
    focusRow(Math.min(intent.target, viewport.totalRows), intent.column, { viewport, focusCell, cellByCoordinate });
  });

  return true;
}

function focusRow(row, column, { viewport, focusCell, cellByCoordinate }) {
  viewport.ensureVisible(row - 1, column);
  const cell = cellByCoordinate(row, column);
  if (cell) focusCell(cell);
}
