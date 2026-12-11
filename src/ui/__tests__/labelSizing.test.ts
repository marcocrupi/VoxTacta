/**
 * @format
 */

import { computeGridGeometry, type Size } from '../gridGeometry';
import {
  baseLabelSize,
  cardLabelArea,
  commonLabelSize,
  labelLineHeight,
  shrinkForHeight,
  shrinkForWidth,
} from '../labelSizing';
import { cardLabelSizing, cardMetrics, layout, typography } from '../tokens';

const chrome = 2 * cardMetrics.borderWidth + 2 * cardMetrics.padding;
const lineRatio =
  typography.cardLabel.lineHeight / typography.cardLabel.fontSize;
const {
  wordEms,
  textLines,
  imageLines,
  minBaseSize,
  maxBaseSize,
  minFontSize,
} = cardLabelSizing;

// Content areas of iPad (A16) at full screen (see gridGeometry.test.ts).
const landscape = { width: 1148, height: 684 };
const portrait = { width: 788, height: 1044 };

function cellOf(viewport: Size, rows: number, columns: number): Size {
  const geometry = computeGridGeometry({
    rows,
    columns,
    viewport,
    gap: layout.gridGap,
  });
  return { width: geometry.cellWidth, height: geometry.cellHeight };
}

describe('label area', () => {
  test('a text card gives its label the cell less border and padding', () => {
    expect(cardLabelArea({ width: 200, height: 150 }, false)).toEqual({
      width: 200 - chrome,
      height: 150 - chrome,
    });
  });

  test('an image card keeps at least half its inner height for the picture', () => {
    const inner = 150 - chrome;
    expect(cardLabelArea({ width: 200, height: 150 }, true)).toEqual({
      width: 200 - chrome,
      height:
        inner * (1 - cardMetrics.imageMinShare) - cardMetrics.imageLabelGap,
    });
    expect(cardMetrics.imageMinShare).toBeGreaterThanOrEqual(0.5);
  });

  test('a cell smaller than its own padding leaves no room, never a negative one', () => {
    expect(cardLabelArea({ width: 10, height: 10 }, false)).toEqual({
      width: 0,
      height: 0,
    });
    expect(cardLabelArea({ width: 10, height: 30 }, true)).toEqual({
      width: 0,
      height: 0,
    });
  });
});

test('the line height keeps the proportion of the card label style', () => {
  expect(labelLineHeight(typography.cardLabel.fontSize)).toBe(
    typography.cardLabel.lineHeight,
  );
  expect(labelLineHeight(44)).toBe(56);
});

describe('the base size comes from the cell', () => {
  test.each([
    ['landscape', landscape],
    ['portrait', portrait],
  ])(
    'in %s, larger cells get visibly larger labels: 2 x 3 > 4 x 6 >= 6 x 6',
    (_name, viewport) => {
      const large = baseLabelSize(cellOf(viewport, 2, 3));
      const medium = baseLabelSize(cellOf(viewport, 4, 6));
      const small = baseLabelSize(cellOf(viewport, 6, 6));

      expect(large).toBeGreaterThanOrEqual(medium * 1.4);
      expect(medium).toBeGreaterThanOrEqual(small);
    },
  );

  test('a 2 x 3 grid is not undersized: its labels start at twice the card label style or more', () => {
    for (const viewport of [landscape, portrait]) {
      expect(baseLabelSize(cellOf(viewport, 2, 3))).toBeGreaterThanOrEqual(
        2 * typography.cardLabel.fontSize,
      );
    }
  });

  test('never below the card label style, never above the maximum', () => {
    expect(minBaseSize).toBe(typography.cardLabel.fontSize);
    expect(baseLabelSize({ width: 30, height: 30 })).toBe(minBaseSize);
    expect(baseLabelSize({ width: 0, height: 0 })).toBe(minBaseSize);
    expect(baseLabelSize({ width: 3000, height: 3000 })).toBe(maxBaseSize);
  });

  test('between the bounds, a nine-character word fits the width, two and a half lines fit a text card and one line fits below a picture', () => {
    const cases: Size[] = [
      cellOf(landscape, 2, 3),
      cellOf(landscape, 4, 6),
      cellOf(landscape, 6, 6),
      cellOf(portrait, 2, 3),
      { width: 400, height: 120 },
      { width: 140, height: 400 },
      // Low and wide: the line below the picture binds.
      { width: 400, height: 96 },
    ];
    let checked = 0;
    for (const cell of cases) {
      const base = baseLabelSize(cell);
      if (base > minBaseSize && base < maxBaseSize) {
        checked += 1;
        const text = cardLabelArea(cell, false);
        const image = cardLabelArea(cell, true);
        expect(base * wordEms).toBeLessThanOrEqual(text.width + 1e-9);
        expect(textLines * labelLineHeight(base)).toBeLessThanOrEqual(
          text.height + 1e-9,
        );
        expect(imageLines * labelLineHeight(base)).toBeLessThanOrEqual(
          image.height + 1e-9,
        );
        // And it is the largest such size: one of the three binds.
        expect(
          Math.min(
            text.width / wordEms,
            text.height / (textLines * lineRatio),
            image.height / (imageLines * lineRatio),
          ),
        ).toBeCloseTo(base, 9);
      }
    }
    // Every case lies between the bounds: the checks above ran for all.
    expect(checked).toBe(cases.length);
  });

  test('grows with the cell and never shrinks when the cell grows', () => {
    let previous = 0;
    for (let side = 40; side <= 1200; side += 20) {
      const size = baseLabelSize({ width: side, height: side * 0.8 });
      expect(size).toBeGreaterThanOrEqual(previous);
      previous = size;
    }
    expect(previous).toBe(maxBaseSize);
  });
});

describe('the common size of a group of equivalent cards', () => {
  test('a single card keeps its own size', () => {
    expect(commonLabelSize([17])).toBe(17);
  });

  test('one unusually long label does not shrink the others', () => {
    expect(commonLabelSize([30, 30, 12, 30, 30])).toBe(30);
    expect(commonLabelSize([30, 12])).toBe(30);
    expect(commonLabelSize([30, 30, 12])).toBe(30);
  });

  test('at least 80 % of the labels fit at the common size', () => {
    const fourLong = [...Array(16).fill(30), 10, 11, 12, 13];
    expect(commonLabelSize(fourLong)).toBe(30);

    // A fifth long label is more than a fifth of twenty: the common size now
    // follows the largest of the long labels.
    const fiveLong = [...Array(15).fill(30), 10, 11, 12, 13, 14];
    expect(commonLabelSize(fiveLong)).toBe(14);
    expect(fiveLong.filter(size => size >= 14).length).toBeGreaterThanOrEqual(
      0.8 * fiveLong.length,
    );
  });

  test('does not depend on the order of the cards', () => {
    const sizes = [22, 9, 18, 22, 15, 22, 21, 22, 20, 22];
    const reversed = [...sizes].reverse();
    expect(commonLabelSize(reversed)).toBe(commonLabelSize(sizes));
    expect(commonLabelSize(sizes)).toBe(18);
  });

  test('never changes its input', () => {
    const sizes = Object.freeze([30, 12, 30]);
    commonLabelSize(sizes);
    expect(sizes).toEqual([30, 12, 30]);
  });
});

describe('shrinking steps', () => {
  test('a word too wide shrinks the size in proportion', () => {
    expect(shrinkForWidth(30, 150, 100)).toBeCloseTo(20, 9);
  });

  test('a label too tall shrinks the size by the square root of the ratio', () => {
    expect(shrinkForHeight(30, 200, 100)).toBeCloseTo(30 * Math.SQRT1_2, 9);
  });

  test('every step shrinks by at least 2 %, so that it shows', () => {
    expect(shrinkForWidth(30, 100.1, 100)).toBeCloseTo(
      30 * cardLabelSizing.maxShrinkStep,
      9,
    );
    expect(shrinkForHeight(30, 100.1, 100)).toBeCloseTo(
      30 * cardLabelSizing.maxShrinkStep,
      9,
    );
  });

  test('never below the technical minimum font size', () => {
    expect(shrinkForWidth(1.01, 500, 1)).toBe(minFontSize);
    expect(shrinkForHeight(1.01, 500, 0)).toBe(minFontSize);
  });
});
