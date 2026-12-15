/**
 * @format
 */

import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { CardImage } from './CardImage';
import { textStyles } from './AppText';
import { labelLineHeight } from './labelSizing';
import { useTheme } from './theme';
import { cardMetrics, radius, typography } from './tokens';

export type CommunicationCardProps = {
  /** Shown on the card and used as its accessible name. */
  label: string;
  /**
   * BCP 47 language of the label, so that VoiceOver reads it in that
   * language whatever the device language (accessibilityLanguage).
   */
  labelLanguage?: string;
  /** A local image, shown above the label. Decorative for VoiceOver. */
  image?: ImageSourcePropType;
  onPress?: () => void;
  /** Editor only. Make touch coordinates relative to the card itself. */
  onLongPress?: (event: GestureResponderEvent) => void;
  /** Sposta has already selected this card. Its entire surface is a grip. */
  onDragStart?: (event: GestureResponderEvent) => void;
  /** What activating the card does, when it is not speaking its label. */
  accessibilityHint?: string;
  /** Editor actions can name a location as well as the complete label. */
  accessibilityLabel?: string;
  selected?: boolean;
  disabled?: boolean;
  /** Position and size, set by the grid. */
  style?: StyleProp<ViewStyle>;
  /**
   * Font size of the label in points at the default text size; Dynamic Type
   * applies on top. Set by the grid from the cell and the label (see
   * labelSizing); the card label text style by default.
   */
  labelSize?: number;
  /**
   * The card's speech is playing. Shown by colors only: the geometry, the
   * label and the accessible name do not change.
   */
  speaking?: boolean;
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
 *
 * The card activates on a completed press only (onPress, on release), never
 * on touch-down, focus or a long press of its own. While pressed it shows the
 * pressed colors, also when it is speaking; otherwise a speaking card shows
 * the speaking colors.
 */
export function CommunicationCard({
  label,
  labelLanguage,
  image,
  onPress,
  onLongPress,
  onDragStart,
  accessibilityHint,
  accessibilityLabel,
  selected,
  disabled,
  style,
  labelSize = typography.cardLabel.fontSize,
  speaking = false,
}: CommunicationCardProps) {
  const { colors } = useTheme();
  const cardColors = (pressed: boolean) => {
    if (selected) {
      return {
        surface: pressed ? colors.app.accentStrong : colors.app.accent,
        border: colors.app.accent,
        label: colors.app.onAccent,
      };
    }
    if (pressed) {
      return {
        surface: colors.card.pressedSurface,
        border: colors.card.pressedBorder,
        label: colors.card.label,
      };
    }
    if (speaking) {
      return {
        surface: colors.card.speakingSurface,
        border: colors.card.speakingBorder,
        label: colors.card.speakingLabel,
      };
    }
    return {
      surface: colors.card.surface,
      border: colors.card.border,
      label: colors.card.label,
    };
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={selected ? { selected } : undefined}
      disabled={disabled}
      accessibilityLanguage={labelLanguage}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      pointerEvents={onLongPress || onDragStart ? 'box-only' : undefined}
      onTouchStart={onDragStart}
      onLongPress={onLongPress}
      delayLongPress={onLongPress ? 350 : undefined}
      style={({ pressed }) => [
        styles.card,
        image ? styles.withImage : styles.textOnly,
        {
          backgroundColor: cardColors(pressed).surface,
          borderColor: cardColors(pressed).border,
        },
        style,
      ]}
    >
      {({ pressed }) => (
        <>
          {selected ? (
            <View
              pointerEvents="none"
              accessible={false}
              style={[styles.selection, { borderColor: colors.app.onAccent }]}
            />
          ) : null}
          {onDragStart ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              style={[styles.grip, { backgroundColor: cardColors(pressed).surface }]}
            >
              {[0, 1, 2, 3, 4].map(dot => (
                <View
                  key={dot}
                  style={[styles.dot, { backgroundColor: colors.app.onAccent }]}
                />
              ))}
            </View>
          ) : null}
          {image ? (
            <View style={styles.imageArea}>
              <CardImage testID="communication-card-image" source={image} />
            </View>
          ) : null}
          <Text
            dynamicTypeRamp={typography.cardLabel.dynamicTypeRamp}
            style={[
              labelTextStyle(labelSize),
              { color: cardColors(pressed).label },
            ]}
          >
            {label}
          </Text>
        </>
      )}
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
  // An extra outline within the padding. Keep the label and image areas intact.
  selection: {
    position: 'absolute',
    top: cardMetrics.borderWidth,
    bottom: cardMetrics.borderWidth,
    left: cardMetrics.borderWidth,
    right: cardMetrics.borderWidth,
    borderRadius: radius.control,
    borderWidth: cardMetrics.borderWidth,
  },
  // Interrupt only the inner outline. The dots fit in the existing padding.
  grip: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    height: cardMetrics.padding,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 4,
  },
  dot: { width: 4, height: 4, borderRadius: 2 },
  textOnly: {
    justifyContent: 'center',
  },
  withImage: {
    justifyContent: 'flex-start',
    gap: cardMetrics.imageLabelGap,
  },
  imageArea: {
    flex: 1,
    overflow: 'hidden',
  },
  label: {
    textAlign: 'center',
  },
  wordsProbe: {
    // Sized by its own words, never stretched by its container.
    alignSelf: 'flex-start',
  },
});
