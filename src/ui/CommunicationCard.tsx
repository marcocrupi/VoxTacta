/**
 * @format
 */

import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { textStyles } from './AppText';
import { labelLineHeight } from './labelSizing';
import { useTheme } from './theme';
import { cardMetrics, radius, typography } from './tokens';

export type CommunicationCardProps = {
  /** Shown on the card and used as its accessible name. */
  label: string;
  /** A local image, shown above the label. Decorative for VoiceOver. */
  image?: ImageSourcePropType;
  onPress?: () => void;
  /** Position and size, set by the grid. */
  style?: StyleProp<ViewStyle>;
  /**
   * Font size of the label in points at the default text size; Dynamic Type
   * applies on top. Set by the grid from the cell and the label (see
   * labelSizing); the card label text style by default.
   */
  labelSize?: number;
};

/**
 * The label typography at a size: the card label token's weight and ramp,
 * with the line height in the token's proportion. The card and the probes
 * share it, so that what is measured is what is shown.
 */
function labelTextStyle(size: number) {
  return [
    textStyles.cardLabel,
    styles.label,
    { fontSize: size, lineHeight: labelLineHeight(size) },
  ];
}

/**
 * A communication card: one button named by its full label. A card with an
 * image shows it above the label; a text-only card centers its label. The
 * label wraps between words over as many lines as it needs and is never
 * truncated. The grid sets its size from the cell, measured with the probes
 * below (D14); Dynamic Type applies on top.
 */
export function CommunicationCard({
  label,
  image,
  onPress,
  style,
  labelSize = typography.cardLabel.fontSize,
}: CommunicationCardProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        image ? styles.withImage : styles.textOnly,
        {
          backgroundColor: pressed
            ? colors.card.pressedSurface
            : colors.card.surface,
          borderColor: pressed ? colors.card.pressedBorder : colors.card.border,
        },
        style,
      ]}
    >
      {image ? (
        <View style={styles.imageArea}>
          <Image
            testID="communication-card-image"
            source={image}
            resizeMode="contain"
            style={styles.image}
            accessible={false}
            accessibilityElementsHidden
            accessibilityIgnoresInvertColors
          />
        </View>
      ) : null}
      <Text
        dynamicTypeRamp={typography.cardLabel.dynamicTypeRamp}
        style={[labelTextStyle(labelSize), { color: colors.card.label }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/*
 * Probes measure a card label in the same typography as the card, at the size
 * the card shows, so that the grid can shrink a label until it fits. Render
 * them only in an invisible layer that does not constrain their width and
 * that assistive technology and touch never reach, outside any card: see
 * CardGrid.
 */

type CardWordsProbeProps = {
  label: string;
  size: number;
  /** Reports the width of the widest word, rounded up. */
  onWidestWordChange: (width: number) => void;
};

/**
 * Lays out each word of a label on its own line, so that its width is the
 * width of the widest word: the cell must be at least that wide for no word
 * to be broken.
 */
export function CardWordsProbe({
  label,
  size,
  onWidestWordChange,
}: CardWordsProbeProps) {
  const words = label.split(/\s+/).filter(Boolean).join('\n');
  const onLayout = (event: LayoutChangeEvent) => {
    onWidestWordChange(Math.ceil(event.nativeEvent.layout.width));
  };

  return (
    <Text
      testID="card-words-probe"
      accessible={false}
      onLayout={onLayout}
      dynamicTypeRamp={typography.cardLabel.dynamicTypeRamp}
      style={[labelTextStyle(size), styles.wordsProbe]}
    >
      {words}
    </Text>
  );
}

type CardLabelProbeProps = {
  label: string;
  size: number;
  /** Width of the label area of the cards (see cardLabelArea). */
  width: number;
  /** Reports the height of the wrapped label, rounded up. */
  onHeightChange: (height: number) => void;
};

/** Lays out a label exactly as a card of the given label width shows it. */
export function CardLabelProbe({
  label,
  size,
  width,
  onHeightChange,
}: CardLabelProbeProps) {
  const onLayout = (event: LayoutChangeEvent) => {
    onHeightChange(Math.ceil(event.nativeEvent.layout.height));
  };

  return (
    <View testID="card-label-probe-box" style={{ width }}>
      <Text
        testID="card-label-probe"
        accessible={false}
        onLayout={onLayout}
        dynamicTypeRamp={typography.cardLabel.dynamicTypeRamp}
        style={labelTextStyle(size)}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: cardMetrics.borderWidth,
    borderRadius: radius.card,
    padding: cardMetrics.padding,
    overflow: 'hidden',
  },
  textOnly: {
    justifyContent: 'center',
  },
  withImage: {
    justifyContent: 'flex-start',
    gap: cardMetrics.imageLabelGap,
  },
  imageArea: {
    flex: 1,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  label: {
    textAlign: 'center',
  },
  wordsProbe: {
    // Sized by its own words, never stretched by its container.
    alignSelf: 'flex-start',
  },
});
