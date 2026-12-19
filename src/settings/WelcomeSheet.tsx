/**
 * @format
 */

import { Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import type { Strings } from '../i18n/strings';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { ORIENTATIONS } from '../ui/Sheet';
import { useTheme } from '../ui/theme';
import { spacing, typography } from '../ui/tokens';

/** The body of the letter, between its opening line and its dedication. */
const PARAGRAPHS = [
  'welcomeStroke',
  'welcomeWish',
  'welcomeOrigin',
  'welcomeShare',
  'welcomeFree',
  'welcomeReview',
] as const satisfies ReadonlyArray<keyof Strings>;

/**
 * The story of VoxTacta, a letter from its author: on Start until it is
 * dismissed (`first`), and again from Settings. A large sheet with one
 * reading column; the action stays below the letter, always in reach.
 * Closing it never speaks.
 */
export function WelcomeSheet({
  first,
  onClose,
}: {
  first: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { app } = useTheme().colors;
  const insets = useSafeAreaInsets();
  // As in Sheet: Android modals cover the whole window, insets included.
  const android = Platform.OS === 'android';
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      supportedOrientations={[...ORIENTATIONS]}
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.sheet,
          { backgroundColor: app.background },
          android && {
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          alwaysBounceVertical={false}
        >
          <View style={styles.column}>
            <AppText variant="title" accessibilityRole="header">
              {t('welcomeTitle')}
            </AppText>
            <AppText
              variant="title"
              style={[styles.lead, { color: app.accent }]}
            >
              {t('welcomeLead')}
            </AppText>
            <View style={styles.paragraphs}>
              {PARAGRAPHS.map(key => (
                <AppText key={key} variant="body" style={styles.paragraph}>
                  {t(key)}
                </AppText>
              ))}
            </View>
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.rule, { backgroundColor: app.accent }]}
            />
            <AppText variant="body" style={[styles.paragraph, styles.italic]}>
              {t('welcomeDedication')}
            </AppText>
            <View style={styles.signature}>
              <AppText variant="body" tone="secondary" style={styles.italic}>
                {t('welcomeClosing')}
              </AppText>
              <AppText variant="title" style={styles.name}>
                {t('welcomeSignature')}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {t('welcomeRole')}
              </AppText>
            </View>
          </View>
        </ScrollView>
        <View
          style={[
            styles.footer,
            {
              borderTopColor: app.border,
              // A page sheet reaches the bottom edge: clear the home indicator.
              paddingBottom: spacing.md + (android ? 0 : insets.bottom),
            },
          ]}
        >
          <View style={styles.column}>
            <Button
              large
              emphasis="primary"
              label={first ? t('welcomeContinue') : t('welcomeClose')}
              onPress={onClose}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Body lines of about 70 characters: a comfortable reading measure. */
const MEASURE = 560;

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl + spacing.md,
    paddingBottom: spacing.xl,
  },
  column: { width: '100%', maxWidth: MEASURE, alignSelf: 'center' },
  lead: {
    marginTop: spacing.lg,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '600',
  },
  paragraphs: { marginTop: spacing.lg, gap: spacing.md },
  paragraph: { lineHeight: Math.round(typography.body.fontSize * 1.5) },
  italic: { fontStyle: 'italic' },
  rule: {
    width: spacing.xl,
    height: 3,
    borderRadius: 2,
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
  },
  signature: { marginTop: spacing.lg, gap: spacing.xxs },
  name: { marginTop: spacing.xxs },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
});
