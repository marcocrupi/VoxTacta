/**
 * @format
 */

import { StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { CardImage } from './CardImage';
import { useTheme } from './theme';
import { radius, spacing } from './tokens';

export type PreviewCard = {
  key: string;
  row: number;
  column: number;
  label: string;
  image?: ImageSourcePropType;
};

type GridPreviewProps = {
  rows: number;
  columns: number;
  cards: readonly PreviewCard[];
  testID?: string;
};

/** Font size of a thumbnail label, in points; not scaled with Dynamic Type. */
const PREVIEW_LABEL_SIZE = 11;

/**
 * A thumbnail of a grid: every cell in place, each card with the start of
 * its label. It is decorative and hidden from assistive technology as a
 * whole: the grid's name and size are told next to it. Its labels keep to
 * their cells (two lines at most, then an ellipsis) and do not grow with
 * Dynamic Type, since the thumbnail keeps its size; the stored label is
 * never changed. The preview fills the area it is given.
 */
export function GridPreview({
  rows,
  columns,
  cards,
  testID,
}: GridPreviewProps) {
  const { colors } = useTheme();
  const cells = new Map(
    cards.map(card => [`${card.row},${card.column}`, card]),
  );

  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.preview}
    >
      {Array.from({ length: rows }, (_, row) => (
        <View
          key={row}
          testID={testID && `${testID}-row-${row}`}
          style={styles.row}
        >
          {Array.from({ length: columns }, (__, column) => {
            const card = cells.get(`${row},${column}`);
            return (
              <View
                key={column}
                testID={testID && `${testID}-cell-${row}-${column}`}
                style={[
                  styles.cell,
                  card === undefined
                    ? [styles.empty, { borderColor: colors.card.emptyBorder }]
                    : {
                        backgroundColor: colors.card.surface,
                        borderColor: colors.card.border,
                      },
                ]}
              >
                {card === undefined ? null : (
                  <>
                    {card.image ? (
                      <View style={styles.picture}>
                        <CardImage
                          testID="grid-preview-image"
                          source={card.image}
                        />
                      </View>
                    ) : null}
                    <Text
                      numberOfLines={card.image ? 1 : 2}
                      ellipsizeMode="tail"
                      allowFontScaling={false}
                      style={[styles.label, { color: colors.card.label }]}
                    >
                      {card.label}
                    </Text>
                  </>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    flex: 1,
    gap: spacing.xxs,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.xxs,
  },
  cell: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.card / 4,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  picture: { flex: 1, width: '100%', overflow: 'hidden' },
  empty: {
    borderStyle: 'dashed',
  },
  label: {
    fontSize: PREVIEW_LABEL_SIZE,
    lineHeight: PREVIEW_LABEL_SIZE + 2,
    fontWeight: '600',
    textAlign: 'center',
  },
});
