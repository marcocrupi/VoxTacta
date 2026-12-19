/**
 * @format
 */

import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { useTheme } from './theme';
import { radius, spacing } from './tokens';

type SheetProps = {
  title: string;
  /** Short context beside the title, e.g. the cell a card is in. */
  subtitle?: string;
  /** Set the last row apart from other actions in a longer form. */
  separateActions?: boolean;
  /**
   * The system asks to close the sheet. On iPadOS a form sheet is not
   * dismissed by a swipe (React Native sets modalInPresentation), so a draft
   * is closed only by the sheet's own buttons.
   */
  onRequestClose: () => void;
  children: ReactNode;
  /** The sheet's buttons, at its end. */
  actions: ReactNode;
};

// The sheet follows the device: iPad apps support every orientation.
export const ORIENTATIONS = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
] as const;

/**
 * A form sheet over the current screen, for a draft (D11: changes are saved
 * only by an explicit action). Its content scrolls when the keyboard or a
 * large text size needs it. Render it only while it is open: unmounting it
 * closes it and drops its draft.
 */
export function Sheet({
  title,
  subtitle,
  separateActions = false,
  onRequestClose,
  children,
  actions,
}: SheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Android modals have a full edge-to-edge window, including the navigation
  // area. The iPad form sheet manages its own safe area and keyboard insets.
  const android = Platform.OS === 'android';
  const Frame = android ? KeyboardAvoidingView : View;
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="formSheet"
      supportedOrientations={[...ORIENTATIONS]}
      onRequestClose={onRequestClose}
    >
      <Frame
        {...(android ? { behavior: 'padding' as const } : {})}
        style={[styles.sheet, { backgroundColor: colors.app.background }]}
      >
        <ScrollView
          style={
            android && {
              marginTop: insets.top,
              marginBottom: insets.bottom,
              marginLeft: insets.left,
              marginRight: insets.right,
            }
          }
          contentContainerStyle={[
            styles.content,
            separateActions && styles.fill,
          ]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={subtitle ? styles.heading : undefined}>
            <AppText variant="title" accessibilityRole="header">
              {title}
            </AppText>
            {subtitle ? (
              <View
                style={[
                  styles.badge,
                  { backgroundColor: colors.app.accentPressed },
                ]}
              >
                <AppText variant="caption" style={{ color: colors.app.accent }}>
                  {subtitle}
                </AppText>
              </View>
            ) : null}
          </View>
          {children}
          <View
            style={[
              styles.actions,
              separateActions && [
                styles.footer,
                { borderTopColor: colors.app.border },
              ],
            ]}
          >
            {actions}
          </View>
        </ScrollView>
      </Frame>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  badge: {
    maxWidth: '100%',
    borderRadius: radius.card,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  fill: { flexGrow: 1 },
  footer: {
    marginTop: 'auto',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.lg,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
});
