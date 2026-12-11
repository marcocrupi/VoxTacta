/**
 * Pure, deterministic geometry of a communication grid (D1, D2, D14).
 *
 * The grid always fills its content area exactly, so every cell is visible:
 * nothing scrolls and nothing extends beyond the area. Every card keeps its
 * (row, column) coordinate whatever the window; cells are never hidden or
 * reordered. Cells take the size the area allows: 72 pt is a recommendation,
 * reported when a cell is smaller, never enforced. See docs/DESIGN_SYSTEM.md.
 *
 * This module imports nothing from React, React Native or native code.
 *
 * @format
 */

/** Recommended smallest communication cell, in points (D14). */
export const RECOMMENDED_CELL_SIZE = 72;
/** Spacing target between cells, in points (D14). */
export const GRID_GAP_TARGET = 8;
/** Rows and columns are each configured from 1 to 6 (D2). */
export const MIN_GRID_DIMENSION = 1;
export const MAX_GRID_DIMENSION = 6;

export type Size = { width: number; height: number };

export type GridGeometryInput = {
  rows: number;
  columns: number;
  /** The area available to the grid, after safe areas and screen chrome. */
  viewport: Size;
  /** Requested space between neighboring cells; at least GRID_GAP_TARGET. */
  gap: number;
};

export type CellFrame = {
  row: number;
  column: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type GridGeometry = {
  cellWidth: number;
  cellHeight: number;
  /** Space between neighboring columns: the requested gap unless too small. */
  columnGap: number;
  /** Space between neighboring rows: the requested gap unless too small. */
  rowGap: number;
  /** The axes along which the cells are smaller than RECOMMENDED_CELL_SIZE. */
  belowRecommended: { horizontal: boolean; vertical: boolean };
  /** One frame per coordinate, in row-major order, inside the viewport. */
  cells: CellFrame[];
};

function assertDimension(name: string, value: number) {
  if (
    !Number.isInteger(value) ||
    value < MIN_GRID_DIMENSION ||
    value > MAX_GRID_DIMENSION
  ) {
    throw new RangeError(
      `${name} must be an integer from ${MIN_GRID_DIMENSION} to ${MAX_GRID_DIMENSION}, got ${value}`,
    );
  }
}

function assertLength(name: string, value: number, minimum: number) {
  if (!Number.isFinite(value) || value < minimum) {
    throw new RangeError(
      `${name} must be a finite number of at least ${minimum}, got ${value}`,
    );
  }
}

/**
 * Shares `available` points between `count` cells and the gaps between them,
 * exactly. The requested gap is kept while it leaves cells at least as large
 * as the gap. In a smaller area the gap gives way: gap and cell become equal,
 * so every cell stays inside the area with a positive size. Both rules agree
 * at the threshold, so the size changes continuously when a window resizes.
 */
function divide(available: number, count: number, gap: number) {
  const cell = (available - gap * (count - 1)) / count;
  if (count === 1 || cell >= gap) {
    return { cell, gap };
  }
  const shared = available / (2 * count - 1);
  return { cell: shared, gap: shared };
}

export function computeGridGeometry(input: GridGeometryInput): GridGeometry {
  const { rows, columns, viewport, gap } = input;
  assertDimension('rows', rows);
  assertDimension('columns', columns);
  assertLength('viewport.width', viewport.width, 0);
  assertLength('viewport.height', viewport.height, 0);
  assertLength('gap', gap, GRID_GAP_TARGET);

  const horizontal = divide(viewport.width, columns, gap);
  const vertical = divide(viewport.height, rows, gap);

  const cells: CellFrame[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      cells.push({
        row,
        column,
        x: column * (horizontal.cell + horizontal.gap),
        y: row * (vertical.cell + vertical.gap),
        width: horizontal.cell,
        height: vertical.cell,
      });
    }
  }

  return {
    cellWidth: horizontal.cell,
    cellHeight: vertical.cell,
    columnGap: horizontal.gap,
    rowGap: vertical.gap,
    belowRecommended: {
      horizontal: horizontal.cell < RECOMMENDED_CELL_SIZE,
      vertical: vertical.cell < RECOMMENDED_CELL_SIZE,
    },
    cells,
  };
}
