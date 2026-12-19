/**
 * @format
 */

import { useAccessibilityLocale } from './accessibilityLocale';
import { StyleSheet, Text, type TextProps } from 'react-native';
import { useTheme } from './theme';
import { typography, type TypographyToken } from './tokens';

function metrics({ fontSize, lineHeight, fontWeight }: TypographyToken) {
  return { fontSize, lineHeight, fontWeight };
}

/**
 * Font metrics of each typography token. Pass the token's dynamicTypeRamp to
 * the Text as well, so the text scales along its iOS text style.
 */
export const textStyles = StyleSheet.create({
  title: metrics(typography.title),
  heading: metrics(typography.heading),
  body: metrics(typography.body),
  caption: metrics(typography.caption),
  button: metrics(typography.button),
  cardLabel: metrics(typography.cardLabel),
});

type AppTextProps = TextProps & {
  variant: 'title' | 'heading' | 'body' | 'caption';
  tone?: 'primary' | 'secondary';
};

/**
 * Screen text in the system font, scaled with Dynamic Type along the
 * variant's iOS text style. Never shrunk to fit.
 */
export function AppText({
  variant,
  tone = 'primary',
  style,
  ...props
}: AppTextProps) {
  const { colors } = useTheme();
  const locale = useAccessibilityLocale();
  return (
    <Text
      accessibilityLanguage={locale}
      {...props}
      dynamicTypeRamp={typography[variant].dynamicTypeRamp}
      style={[
        textStyles[variant],
        {
          color:
            tone === 'primary'
              ? colors.app.textPrimary
              : colors.app.textSecondary,
        },
        style,
      ]}
    />
  );
}
