/**
 * Sizes of communication card labels (D14): pure functions of the cell and of
 * label measurements. CardGrid measures the labels and applies these rules;
 * docs/DESIGN_SYSTEM.md#card-labels explains them.
 *
 * Sizes are font sizes in points at the default text size. Dynamic Type
 * scales the rendered text on top of them, and the measurements that the
 * shrinking steps receive already include it.
 *
 * This module depends only on the design tokens and the geometry types: it
 * runs no React, React Native or native code.
 *
 * @format
 */

import type { Size } from './gridGeometry';
import { cardLabelSizing, cardMetrics, typography } from './tokens';

/** Border and padding on each axis. */
const chrome = 2 * cardMetrics.borderWidth + 2 * cardMetrics.padding;

/**
 * The room a cell of the given size leaves for a card label: the cell less
 * border and padding. On an image card, the picture keeps at least
 * `imageMinShare` of that height and the label sits below it, after the gap.
 */
export function cardLabelArea(cell: Size, hasImage: boolean): Size {
  const width = Math.max(0, cell.width - chrome);
  const height = Math.max(0, cell.height - chrome);
  return {
    width,
    height: hasImage
      ? Math.max(
          0,
          height * (1 - cardMetrics.imageMinShare) - cardMetrics.imageLabelGap,
        )
      : height,
  };
}

/** The line height of a label of the given size: the card label proportion. */
export function labelLineHeight(size: number) {
  return (
    (size * typography.cardLabel.lineHeight) / typography.cardLabel.fontSize
  );
}

/**
 * The size every label of a grid starts from. It depends on the cell alone,
 * so it is the same for every card of the grid, and it grows with the cell.
 * It is the largest size at which a word of about nine characters fits the
 * label width, two and a half lines fit a text card and one line fits below
 * the picture of an image card; never smaller than the card label text style
 * and never larger than `maxBaseSize`.
 */
export function baseLabelSize(cell: Size) {
  const text = cardLabelArea(cell, false);
  const image = cardLabelArea(cell, true);
  const { wordEms, textLines, imageLines, minBaseSize, maxBaseSize } =
    cardLabelSizing;
  // Line height per point of font size.
  const lineRatio = labelLineHeight(1);
  const fitting = Math.min(
    text.width / wordEms,
    text.height / (textLines * lineRatio),
    image.height / (imageLines * lineRatio),
  );
  return Math.min(maxBaseSize, Math.max(minBaseSize, fitting));
}

/**
 * The common size of a group of equivalent cards: the largest of their sizes
 * at which at least `commonShare` of the group fit (always at least one
 * card). One unusually long label therefore does not shrink the others,
 * while a size that most labels need is shared by the whole group.
 *
 * @param sizes the largest size at which each card's label is known to fit.
 */
export function commonLabelSize(sizes: readonly number[]) {
  const descending = [...sizes].sort((a, b) => b - a);
  const fitting = Math.max(
    1,
    Math.floor(cardLabelSizing.commonShare * descending.length),
  );
  return descending[fitting - 1];
}

function shrink(size: number, factor: number) {
  return Math.max(
    cardLabelSizing.minFontSize,
    size * Math.min(cardLabelSizing.maxShrinkStep, factor),
  );
}

/**
 * The next size for a label whose widest word, measured at `size`, is wider
 * than the label area: in proportion, since word width is about linear in
 * the size. Every step shrinks by at least 2 %.
 */
export function shrinkForWidth(size: number, width: number, available: number) {
  return shrink(size, available / width);
}

/**
 * The next size for a label whose wrapped text, measured at `size`, is taller
 * than the label area: by the square root of the ratio, since wrapped text
 * grows about with the square of its size. Every step shrinks by at least 2 %.
 */
export function shrinkForHeight(
  size: number,
  height: number,
  available: number,
) {
  return shrink(size, Math.sqrt(available / height));
}
