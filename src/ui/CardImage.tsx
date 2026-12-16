/**
 * @format
 */

import { useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useTheme } from './theme';

type Props = {
  source: ImageSourcePropType;
  testID: string;
  preview?: { label: string; unavailable: string };
};

/** Only the editor preview has its own accessible name. Keep the same
 * bounded area on errors, without changing the enclosing label or action. */
export function CardImage(props: Props) {
  return (
    <Picture
      key={
        typeof props.source === 'object' && 'uri' in props.source
          ? props.source.uri
          : undefined
      }
      {...props}
    />
  );
}

function Picture({ source, testID, preview }: Props) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (
    failed ||
    (typeof source === 'object' && 'uri' in source && !source.uri)
  ) {
    return (
      <View
        testID="image-unavailable"
        accessible={!!preview}
        accessibilityElementsHidden={!preview}
        importantForAccessibility={preview ? 'yes' : 'no-hide-descendants'}
        accessibilityRole="image"
        accessibilityLabel={preview?.unavailable}
        style={[
          styles.area,
          styles.unavailable,
          { borderColor: colors.card.emptyBorder },
        ]}
      >
        <Text
          accessible={false}
          allowFontScaling={false}
          style={[styles.mark, { color: colors.card.label }]}
        >
          ?
        </Text>
      </View>
    );
  }
  return (
    <Image
      testID={testID}
      source={source}
      resizeMode="contain"
      style={styles.area}
      accessible={!!preview}
      accessibilityElementsHidden={!preview}
      importantForAccessibility={preview ? 'yes' : 'no-hide-descendants'}
      accessibilityLabel={preview?.label}
      accessibilityIgnoresInvertColors
      onError={() => setFailed(true)}
    />
  );
}

const styles = StyleSheet.create({
  area: { width: '100%', height: '100%' },
  unavailable: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
  },
  mark: { fontSize: 24, fontWeight: '600' },
});
