/**
 * @format
 */

import { useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';
import {
  CardLabelProbe,
  CardWordsProbe,
  CommunicationCard,
} from './CommunicationCard';
import { computeGridGeometry, type CellFrame, type Size } from './gridGeometry';
import {
  baseLabelSize,
  cardLabelArea,
  commonLabelSize,
  shrinkForHeight,
  shrinkForWidth,
} from './labelSizing';
import { textStyles } from './AppText';
import { useTheme } from './theme';
import { cardMetrics, layout, radius, typography } from './tokens';

/** Wide enough that no single word wraps while it is measured. */
const MEASURE_WIDTH = 10000;

/** What the probes of one card reported at one size. */
type ProbeReports = {
  fitKey: string;
  size: number;
  widestWord?: number;
  labelHeight?: number;
};

/**
 * The largest size at which each card's label is known or expected to fit,
 * by card key, for one fit. A card without an entry has the base size.
 */
type Fit = { key: string; sizes: ReadonlyMap<string, number> };

/** A card at a fixed coordinate. Plain values: features map their data. */
export type GridCard = {
  key: string;
  row: number;
  column: number;
  label: string;
  image?: ImageSourcePropType;
  accessibilityLabel?: string;
  selected?: boolean;
  disabled?: boolean;
};

type CardGridProps = {
  rows: number;
  columns: number;
  cards: readonly GridCard[];
  onCardPress?: (key: string) => void;
  drag?: GridDrag;
  /** The card whose speech is playing, shown by colors only; or none. */
  speakingCardKey?: string | null;
  /** BCP 47 language of the card labels, for VoiceOver. */
  labelLanguage?: string;
  /**
   * Makes every empty cell a button, for editing: its accessible name and
   * hint, its visible text and its action. Without it, empty cells have no
   * action and are hidden from assistive technology.
   */
  emptyCell?: EmptyCellAction;
  /** Hint of every card, telling what activating it does. */
  cardAccessibilityHint?: string;
  testID?: string;
};

export type GridDrag = {
  /** When set, only this preselected card can move, without a long press. */
  immediateKey?: string;
  lifted: {
    source: { id: string };
    origin: CellFrame;
    offset: Animated.ValueXY;
  } | null;
  onLift: (
    key: string,
    origin: CellFrame,
    cells: readonly CellFrame[],
    event: GestureResponderEvent,
  ) => void;
  onTouchMove: (event: GestureResponderEvent) => void;
  onTouchEnd: (event: GestureResponderEvent) => void;
  cancel: () => void;
};

export type EmptyCellAction = {
  /** Accessible name of the cell at a coordinate (0-based). */
  name: (row: number, column: number) => string;
  hint?: string;
  disabled?: boolean;
  /** Short visible text, in the accent color. */
  text?: string;
  onPress: (row: number, column: number) => void;
};

function coordinate(row: number, column: number) {
  return `${row},${column}`;
}

/**
 * Indexes the cards by coordinate. A card outside the grid, on an occupied
 * cell or with a repeated key could only be hidden or misplaced, so it is a
 * programming error: the stored data is validated before it reaches the UI.
 */
function indexCards(rows: number, columns: number, cards: readonly GridCard[]) {
  const byCoordinate = new Map<string, GridCard>();
  const keys = new Set<string>();
  for (const card of cards) {
    const { key, row, column } = card;
    if (
      !Number.isInteger(row) ||
      !Number.isInteger(column) ||
      row < 0 ||
      row >= rows ||
      column < 0 ||
      column >= columns
    ) {
      throw new RangeError(
        `Card ${key} at (${row}, ${column}) lies outside a ${rows} x ${columns} grid`,
      );
    }
    if (keys.has(key)) {
      throw new Error(`Card key ${key} is used more than once`);
    }
    const at = coordinate(row, column);
    if (byCoordinate.has(at)) {
      throw new Error(`Cell (${row}, ${column}) holds more than one card`);
    }
    keys.add(key);
    byCoordinate.set(at, card);
  }
  return byCoordinate;
}

function frameStyle(cell: CellFrame) {
  return {
    position: 'absolute',
    left: cell.x,
    top: cell.y,
    width: cell.width,
    height: cell.height,
  } as const;
}

/**
 * A communication grid with fixed coordinates (D1, D14). It measures the area
 * it is given and always fills it exactly, so every cell is visible: nothing
 * scrolls. Empty cells keep their place; they are visible but hidden from
 * assistive technology, which reads the cards in row-major order. For
 * editing, `emptyCell` makes each empty cell a named button instead, read in
 * row-major order with the cards. The grid never changes the cards it
 * receives.
 *
 * Labels take their size from the cells (D14, see labelSizing): every label
 * starts at the base size of the cells, Dynamic Type applies on top, and
 * equivalent cards (text cards; image cards) share a common size at which
 * most of their labels fit. A label that does not fit at that size shrinks on
 * its own until it does, so one long label does not shrink the others.
 * Probes measure each label at the size its card shows, in an invisible layer
 * outside every card, hidden from assistive technology and touch. The fit
 * starts again from the base size, with fresh probes, whenever the area, the
 * cards or the text size change.
 */
export function CardGrid({
  rows,
  columns,
  cards,
  onCardPress,
  drag,
  speakingCardKey = null,
  labelLanguage,
  emptyCell,
  cardAccessibilityHint,
  testID,
}: CardGridProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [viewport, setViewport] = useState<Size | null>(null);
  const [fit, setFit] = useState<Fit>({ key: '', sizes: new Map() });

  const byCoordinate = indexCards(rows, columns, cards);
  const lifted = drag?.lifted;
  const floating = lifted && cards.find(card => card.key === lifted.source.id);
  const geometry = viewport
    ? computeGridGeometry({ rows, columns, viewport, gap: layout.gridGap })
    : null;

  const cell = geometry
    ? { width: geometry.cellWidth, height: geometry.cellHeight }
    : { width: 0, height: 0 };
  const textArea = cardLabelArea(cell, false);
  const imageArea = cardLabelArea(cell, true);
  const base = baseLabelSize(cell);
  // Everything the label measurements depend on, except the sizes.
  const fitKey = [
    viewport?.width,
    viewport?.height,
    rows,
    columns,
    fontScale,
    ...cards.map(card => `${card.key}:${card.label}:${card.image ? 1 : 0}`),
  ].join('|');

  const ownSize = (card: GridCard) =>
    (fit.key === fitKey ? fit.sizes.get(card.key) : undefined) ?? base;
  const common = (hasImage: boolean) => {
    const group = cards.filter(card => Boolean(card.image) === hasImage);
    return group.length > 0 ? commonLabelSize(group.map(ownSize)) : base;
  };
  const commonSizes = { text: common(false), image: common(true) };
  const shownSize = (card: GridCard) =>
    Math.min(commonSizes[card.image ? 'image' : 'text'], ownSize(card));

  // Measurements from an earlier area, set of cards or text size are ignored.
  const currentFitKey = useRef(fitKey);
  useLayoutEffect(() => {
    currentFitKey.current = fitKey;
  }, [fitKey]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (lifted && (width !== viewport?.width || height !== viewport.height)) {
      drag.cancel();
    }
    setViewport(previous =>
      previous?.width === width && previous.height === height
        ? previous
        : { width, height },
    );
  };

  const reports = useRef(new Map<string, ProbeReports>());

  const shrinkTo = (key: string, cardKey: string, size: number) => {
    setFit(previous => {
      const sizes = previous.key === key ? previous.sizes : new Map();
      const current = sizes.get(cardKey);
      if (current !== undefined && current <= size) {
        return previous;
      }
      return { key, sizes: new Map(sizes).set(cardKey, size) };
    });
  };

  // The probes of a card report at the size the card shows. A widest word
  // wider than the label area shrinks the card's size in proportion. A label
  // taller than its area counts only once its words are known to fit at the
  // same size, since a broken word inflates the height. The probes then
  // measure again at the new size, until the label fits. Sizes never grow
  // within one fit, so the fit cannot oscillate, and it ends at the
  // technical minimum size at the latest.
  const report = (
    key: string,
    card: GridCard,
    size: number,
    measurement: Pick<ProbeReports, 'widestWord' | 'labelHeight'>,
  ) => {
    if (key !== currentFitKey.current) {
      return;
    }
    const previous = reports.current.get(card.key);
    const latest: ProbeReports = {
      ...(previous?.fitKey === key && previous.size === size
        ? previous
        : { fitKey: key, size }),
      ...measurement,
    };
    reports.current.set(card.key, latest);

    const { widestWord, labelHeight } = latest;
    if (widestWord === undefined) {
      return;
    }
    if (widestWord > textArea.width) {
      shrinkTo(key, card.key, shrinkForWidth(size, widestWord, textArea.width));
      return;
    }
    const available = (card.image ? imageArea : textArea).height;
    if (labelHeight !== undefined && labelHeight > available) {
      shrinkTo(key, card.key, shrinkForHeight(size, labelHeight, available));
    }
  };

  return (
    <View
      testID={testID}
      style={styles.container}
      onLayout={onLayout}
      onTouchStart={lifted ? drag.cancel : undefined}
      onTouchMove={drag?.onTouchMove}
      onTouchEnd={drag?.onTouchEnd}
      onTouchCancel={drag?.cancel}
    >
      <View
        testID={testID && `${testID}-measure`}
        style={styles.measureLayer}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {geometry
          ? cards.map(card => {
              const size = shownSize(card);
              return (
                <View
                  // New probes for every fit and every size, so that their
                  // first layout is always reported and belongs to that size.
                  key={`${fitKey}#${card.key}@${size}`}
                  testID={testID && `${testID}-measure-${card.key}`}
                >
                  <CardWordsProbe
                    label={card.label}
                    size={size}
                    onWidestWordChange={width =>
                      report(fitKey, card, size, { widestWord: width })
                    }
                  />
                  <CardLabelProbe
                    label={card.label}
                    size={size}
                    width={textArea.width}
                    onHeightChange={height =>
                      report(fitKey, card, size, { labelHeight: height })
                    }
                  />
                </View>
              );
            })
          : null}
      </View>
      {geometry?.cells.map(frame => {
        const card = byCoordinate.get(coordinate(frame.row, frame.column));
        if (card) {
          const lift = drag
            ? (event: GestureResponderEvent) =>
                drag.onLift(card.key, frame, geometry.cells, event)
            : undefined;
          return (
            <CommunicationCard
              key={card.key}
              label={card.label}
              labelLanguage={labelLanguage}
              image={card.image}
              labelSize={shownSize(card)}
              speaking={card.key === speakingCardKey}
              onPress={onCardPress ? () => onCardPress(card.key) : undefined}
              onLongPress={drag?.immediateKey === undefined ? lift : undefined}
              onDragStart={drag?.immediateKey === card.key ? lift : undefined}
              accessibilityHint={cardAccessibilityHint}
              accessibilityLabel={card.accessibilityLabel}
              selected={card === floating || card.selected}
              disabled={card.disabled}
              style={[frameStyle(frame), card === floating && styles.hidden]}
            />
          );
        }
        if (emptyCell) {
          const { row, column } = frame;
          return (
            <Pressable
              key={`empty-${coordinate(row, column)}`}
              testID={testID && `${testID}-empty-${row}-${column}`}
              accessibilityRole="button"
              accessibilityLanguage={labelLanguage}
              accessibilityLabel={emptyCell.name(row, column)}
              accessibilityHint={emptyCell.hint}
              disabled={emptyCell.disabled}
              onPress={() => emptyCell.onPress(row, column)}
              style={({ pressed }) => [
                styles.emptyCell,
                styles.emptyAction,
                {
                  // An actionable cell is outlined like a card (3:1).
                  borderColor: colors.card.border,
                  backgroundColor: pressed
                    ? colors.app.accentPressed
                    : 'transparent',
                },
                frameStyle(frame),
              ]}
            >
              {emptyCell.text ? (
                <Text
                  adjustsFontSizeToFit
                  numberOfLines={2}
                  dynamicTypeRamp={typography.button.dynamicTypeRamp}
                  style={[
                    textStyles.button,
                    styles.emptyText,
                    { color: colors.app.accent },
                  ]}
                >
                  {emptyCell.text}
                </Text>
              ) : null}
            </Pressable>
          );
        }
        return (
          <View
            key={`empty-${coordinate(frame.row, frame.column)}`}
            testID={testID && `${testID}-empty-${frame.row}-${frame.column}`}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.emptyCell,
              { borderColor: colors.card.emptyBorder },
              frameStyle(frame),
            ]}
          />
        );
      })}
      {floating && lifted && geometry ? (
        <>
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              frameStyle(
                geometry.cells[floating.row * columns + floating.column],
              ),
              styles.emptyCell,
              {
                borderColor: colors.app.accent,
                backgroundColor: colors.app.accentPressed,
              },
            ]}
          />
          <Animated.View
            testID={testID && `${testID}-lifted`}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              frameStyle(lifted.origin),
              { transform: lifted.offset.getTranslateTransform() },
            ]}
          >
            <CommunicationCard
              label={floating.label}
              image={floating.image}
              labelSize={shownSize(floating)}
              selected
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  measureLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: MEASURE_WIDTH,
    alignItems: 'flex-start',
    opacity: 0,
    pointerEvents: 'none',
  },
  emptyCell: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radius.card,
  },
  emptyAction: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: cardMetrics.padding,
    overflow: 'hidden',
  },
  emptyText: {
    textAlign: 'center',
  },
});
