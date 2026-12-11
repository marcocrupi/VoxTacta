/**
 * @format
 */

import {
  computeGridGeometry,
  GRID_GAP_TARGET,
  RECOMMENDED_CELL_SIZE,
  type GridGeometry,
  type Size,
} from '../gridGeometry';

const GAP = 12;
const EPSILON = 1e-6;

// Content areas the grid can receive: what is left of the window after safe
// areas, screen margins and the screen's own controls (the status bar, the
// home indicator, 16 pt margins and a 60 pt control row). The full-screen
// areas are those of the smallest current iPad (iPad mini, 744 x 1133 pt), of
// iPad (A16) (820 x 1180 pt) and of the largest (iPad Pro 13-inch,
// 1032 x 1376 pt).
const fullScreenAreas: ReadonlyArray<[string, Size]> = [
  ['full screen, iPad mini portrait', { width: 712, height: 997 }],
  ['full screen, iPad mini landscape', { width: 1101, height: 608 }],
  ['full screen, iPad (A16) portrait', { width: 788, height: 1044 }],
  ['full screen, iPad (A16) landscape', { width: 1148, height: 684 }],
  ['full screen, iPad Pro 13-inch portrait', { width: 1000, height: 1240 }],
  ['full screen, iPad Pro 13-inch landscape', { width: 1344, height: 896 }],
];
// Multitasking windows and areas smaller than any real window: cells shrink
// to stay visible, and in the smallest areas the gaps shrink too.
const smallAreas: ReadonlyArray<[string, Size]> = [
  ['narrow window (Slide Over, one third)', { width: 288, height: 900 }],
  ['one-third Split View, iPad mini landscape', { width: 288, height: 608 }],
  ['half Split View, iPad Pro 13-inch landscape', { width: 640, height: 896 }],
  ['small Stage Manager window', { width: 343, height: 236 }],
  ['undersized window', { width: 200, height: 160 }],
  ['area smaller than its gaps', { width: 40, height: 30 }],
];
const areas = [...fullScreenAreas, ...smallAreas];

const dimensions = [1, 2, 3, 4, 5, 6];
const allDimensionPairs = dimensions.flatMap(rows =>
  dimensions.map(columns => [rows, columns] as const),
);

function expectFiniteGeometry(geometry: GridGeometry) {
  const numbers = [
    geometry.cellWidth,
    geometry.cellHeight,
    geometry.columnGap,
    geometry.rowGap,
    ...geometry.cells.flatMap(cell => [
      cell.x,
      cell.y,
      cell.width,
      cell.height,
    ]),
  ];
  for (const value of numbers) {
    expect(Number.isFinite(value)).toBe(true);
  }
}

/**
 * One axis shares its length exactly between `count` cells and the gaps
 * between them. The gap is the requested one whenever that leaves cells at
 * least as large as the gap; otherwise gap and cell are equal, so that the
 * cells stay inside the area.
 */
function expectAxis(
  available: number,
  count: number,
  cell: number,
  gap: number,
) {
  expect(count * cell + (count - 1) * gap).toBeCloseTo(available, 6);
  expect(gap).toBeLessThanOrEqual(GAP);
  if (available > 0) {
    expect(cell).toBeGreaterThan(0);
  }
  if (count > 1) {
    const withRequestedGap = (available - GAP * (count - 1)) / count;
    if (withRequestedGap >= GAP) {
      expect(gap).toBe(GAP);
    } else {
      expect(gap).toBeCloseTo(cell, 6);
    }
    // The 8 pt spacing target holds whenever the cells are at least 8 pt.
    if (cell >= GRID_GAP_TARGET) {
      expect(gap).toBeGreaterThanOrEqual(GRID_GAP_TARGET);
    }
  }
}

test('72 pt cells are a recommendation and 8 pt gaps a target', () => {
  expect(RECOMMENDED_CELL_SIZE).toBe(72);
  expect(GRID_GAP_TARGET).toBe(8);
});

test('covers all 36 dimension pairs from 1 x 1 to 6 x 6', () => {
  expect(allDimensionPairs).toHaveLength(36);
  expect(new Set(allDimensionPairs.map(pair => pair.join('x'))).size).toBe(36);
});

describe.each(areas)('content area: %s', (_name, viewport) => {
  test.each(allDimensionPairs)(
    '%i rows x %i columns: every cell is visible inside the area at its fixed coordinate',
    (rows, columns) => {
      const geometry = computeGridGeometry({
        rows,
        columns,
        viewport,
        gap: GAP,
      });

      expectFiniteGeometry(geometry);

      // The cells and gaps share the area exactly: nothing scrolls, nothing
      // is hidden, and nothing extends beyond the area.
      expectAxis(
        viewport.width,
        columns,
        geometry.cellWidth,
        geometry.columnGap,
      );
      expectAxis(viewport.height, rows, geometry.cellHeight, geometry.rowGap);

      // Every coordinate is present once, in row-major order: no cell is
      // hidden, added or reordered.
      expect(geometry.cells).toHaveLength(rows * columns);
      geometry.cells.forEach((cell, index) => {
        expect(cell.row).toBe(Math.floor(index / columns));
        expect(cell.column).toBe(index % columns);
        expect(cell.width).toBe(geometry.cellWidth);
        expect(cell.height).toBe(geometry.cellHeight);
        // The frame follows the coordinate alone.
        expect(cell.x).toBeCloseTo(
          cell.column * (geometry.cellWidth + geometry.columnGap),
          6,
        );
        expect(cell.y).toBeCloseTo(
          cell.row * (geometry.cellHeight + geometry.rowGap),
          6,
        );
        // Inside the area, so it is always on screen.
        expect(cell.x).toBeGreaterThanOrEqual(0);
        expect(cell.y).toBeGreaterThanOrEqual(0);
        expect(cell.x + cell.width).toBeLessThanOrEqual(
          viewport.width + EPSILON,
        );
        expect(cell.y + cell.height).toBeLessThanOrEqual(
          viewport.height + EPSILON,
        );
      });
      const last = geometry.cells[geometry.cells.length - 1];
      expect(last.x + last.width).toBeCloseTo(viewport.width, 6);
      expect(last.y + last.height).toBeCloseTo(viewport.height, 6);

      // Neighbors never overlap and are separated by exactly the gap.
      for (const cell of geometry.cells) {
        const right = geometry.cells.find(
          other => other.row === cell.row && other.column === cell.column + 1,
        );
        const below = geometry.cells.find(
          other => other.row === cell.row + 1 && other.column === cell.column,
        );
        if (right) {
          expect(right.x - (cell.x + cell.width)).toBeCloseTo(
            geometry.columnGap,
            6,
          );
          expect(right.x - (cell.x + cell.width)).toBeGreaterThan(0);
        }
        if (below) {
          expect(below.y - (cell.y + cell.height)).toBeCloseTo(
            geometry.rowGap,
            6,
          );
          expect(below.y - (cell.y + cell.height)).toBeGreaterThan(0);
        }
      }

      // The geometry says on which axes the cells are smaller than the
      // recommended size; it never refuses or hides them.
      expect(geometry.belowRecommended).toEqual({
        horizontal: geometry.cellWidth < RECOMMENDED_CELL_SIZE,
        vertical: geometry.cellHeight < RECOMMENDED_CELL_SIZE,
      });
    },
  );
});

describe.each(fullScreenAreas)('%s', (_name, viewport) => {
  test.each(allDimensionPairs)(
    '%i x %i keeps the recommended size and the requested gap',
    (rows, columns) => {
      const geometry = computeGridGeometry({
        rows,
        columns,
        viewport,
        gap: GAP,
      });

      expect(geometry.cellWidth).toBeGreaterThanOrEqual(RECOMMENDED_CELL_SIZE);
      expect(geometry.cellHeight).toBeGreaterThanOrEqual(RECOMMENDED_CELL_SIZE);
      expect(geometry.columnGap).toBe(GAP);
      expect(geometry.rowGap).toBe(GAP);
      expect(geometry.belowRecommended).toEqual({
        horizontal: false,
        vertical: false,
      });
    },
  );
});

describe('resizing', () => {
  test.each(allDimensionPairs)(
    '%i x %i: the same coordinates keep the same order in every content area',
    (rows, columns) => {
      const layouts = areas.map(([, viewport]) =>
        computeGridGeometry({ rows, columns, viewport, gap: GAP }),
      );
      const coordinates = (geometry: GridGeometry) =>
        geometry.cells.map(cell => `${cell.row},${cell.column}`);

      for (const geometry of layouts) {
        expect(coordinates(geometry)).toEqual(coordinates(layouts[0]));
        // Left-to-right follows the column and top-to-bottom the row.
        for (const a of geometry.cells) {
          for (const b of geometry.cells) {
            if (a.column < b.column) {
              expect(a.x).toBeLessThan(b.x);
            }
            if (a.row < b.row) {
              expect(a.y).toBeLessThan(b.y);
            }
          }
        }
      }
    },
  );

  test('a 4 x 6 grid fills a landscape area exactly', () => {
    const geometry = computeGridGeometry({
      rows: 4,
      columns: 6,
      viewport: { width: 1000, height: 700 },
      gap: GAP,
    });

    expect(geometry.cellWidth).toBeCloseTo((1000 - 5 * GAP) / 6, 6);
    expect(geometry.cellHeight).toBeCloseTo((700 - 3 * GAP) / 4, 6);
    expect(geometry.belowRecommended).toEqual({
      horizontal: false,
      vertical: false,
    });
    const last = geometry.cells[geometry.cells.length - 1];
    expect(last).toMatchObject({ row: 3, column: 5 });
    expect(last.x + last.width).toBeCloseTo(1000, 6);
    expect(last.y + last.height).toBeCloseTo(700, 6);
  });

  test('a 6 x 6 grid in a narrow window stays visible, smaller than recommended horizontally only', () => {
    const geometry = computeGridGeometry({
      rows: 6,
      columns: 6,
      viewport: { width: 288, height: 900 },
      gap: GAP,
    });

    expect(geometry.cellWidth).toBeCloseTo((288 - 5 * GAP) / 6, 6);
    expect(geometry.cellWidth).toBeLessThan(RECOMMENDED_CELL_SIZE);
    expect(geometry.columnGap).toBe(GAP);
    expect(geometry.belowRecommended).toEqual({
      horizontal: true,
      vertical: false,
    });
    const last = geometry.cells[geometry.cells.length - 1];
    expect(last.x + last.width).toBeCloseTo(288, 6);
  });

  test('accepts the target gap', () => {
    const geometry = computeGridGeometry({
      rows: 2,
      columns: 2,
      viewport: { width: 400, height: 400 },
      gap: GRID_GAP_TARGET,
    });

    expect(geometry.columnGap).toBe(GRID_GAP_TARGET);
    expect(geometry.rowGap).toBe(GRID_GAP_TARGET);
    expect(geometry.cells[1].x - geometry.cells[0].width).toBeCloseTo(
      GRID_GAP_TARGET,
      6,
    );
  });

  test('in an area smaller than its gaps, gaps and cells share it equally and stay inside', () => {
    // Six columns with 12 pt gaps need 60 pt of gaps alone.
    const geometry = computeGridGeometry({
      rows: 6,
      columns: 6,
      viewport: { width: 40, height: 30 },
      gap: GAP,
    });

    expectFiniteGeometry(geometry);
    expect(geometry.cellWidth).toBeCloseTo(40 / 11, 6);
    expect(geometry.columnGap).toBeCloseTo(40 / 11, 6);
    expect(geometry.cellHeight).toBeCloseTo(30 / 11, 6);
    expect(geometry.rowGap).toBeCloseTo(30 / 11, 6);
    const last = geometry.cells[geometry.cells.length - 1];
    expect(last.x + last.width).toBeCloseTo(40, 6);
    expect(last.y + last.height).toBeCloseTo(30, 6);
  });

  test('a gap shrinks only on the axis that needs it', () => {
    const geometry = computeGridGeometry({
      rows: 6,
      columns: 2,
      viewport: { width: 400, height: 60 },
      gap: GAP,
    });

    expect(geometry.columnGap).toBe(GAP);
    expect(geometry.rowGap).toBeCloseTo(60 / 11, 6);
    expect(geometry.rowGap).toBeCloseTo(geometry.cellHeight, 6);
  });

  test('the change of gap is continuous: at the threshold both rules agree', () => {
    // 6 cells and 5 gaps of 12 pt, each cell exactly 12 pt: 132 pt.
    const at = computeGridGeometry({
      rows: 1,
      columns: 6,
      viewport: { width: 132, height: 100 },
      gap: GAP,
    });
    const below = computeGridGeometry({
      rows: 1,
      columns: 6,
      viewport: { width: 131.9, height: 100 },
      gap: GAP,
    });

    expect(at.columnGap).toBe(GAP);
    expect(at.cellWidth).toBeCloseTo(GAP, 6);
    expect(below.columnGap).toBeCloseTo(131.9 / 11, 6);
    expect(Math.abs(below.cellWidth - at.cellWidth)).toBeLessThan(0.01);
  });

  test('a zero area gives zero-size cells at the origin, never negative or outside', () => {
    const geometry = computeGridGeometry({
      rows: 6,
      columns: 6,
      viewport: { width: 0, height: 0 },
      gap: GAP,
    });

    expectFiniteGeometry(geometry);
    for (const cell of geometry.cells) {
      expect(cell).toMatchObject({ x: 0, y: 0, width: 0, height: 0 });
    }
    expect(geometry.belowRecommended).toEqual({
      horizontal: true,
      vertical: true,
    });
  });

  test('computing the geometry never changes its input', () => {
    const input = Object.freeze({
      rows: 4,
      columns: 6,
      viewport: Object.freeze({ width: 1148, height: 684 }),
      gap: GAP,
    });

    computeGridGeometry(input);
    computeGridGeometry({ ...input, viewport: { width: 200, height: 160 } });

    expect(input).toEqual({
      rows: 4,
      columns: 6,
      viewport: { width: 1148, height: 684 },
      gap: GAP,
    });
  });
});

describe('invalid input is rejected, never laid out', () => {
  const valid = {
    rows: 3,
    columns: 3,
    viewport: { width: 500, height: 500 },
    gap: GAP,
  };

  test.each([0, 7, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rows = %p',
    rows => {
      expect(() => computeGridGeometry({ ...valid, rows })).toThrow(RangeError);
    },
  );

  test.each([0, 7, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'columns = %p',
    columns => {
      expect(() => computeGridGeometry({ ...valid, columns })).toThrow(
        RangeError,
      );
    },
  );

  test.each([
    { width: -1, height: 500 },
    { width: 500, height: -1 },
    { width: Number.NaN, height: 500 },
    { width: 500, height: Number.POSITIVE_INFINITY },
  ])('viewport = %p', viewport => {
    expect(() => computeGridGeometry({ ...valid, viewport })).toThrow(
      RangeError,
    );
  });

  // The requested gap is the spacing target or more; only a too small area
  // makes the gap smaller.
  test.each([7.9, 0, -4, Number.NaN, Number.POSITIVE_INFINITY])(
    'gap = %p',
    gap => {
      expect(() => computeGridGeometry({ ...valid, gap })).toThrow(RangeError);
    },
  );
});
