/**
 * @format
 */

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { t } from '../i18n';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing, typography } from '../ui/tokens';

const rows = ['ABCDEF', 'GHIJKL', 'MNOPQR', 'STUVWX'];

function canSeparateWords(text: string) {
  return text.length > 0 && !text.endsWith(' ');
}

type KeyboardProps = {
  message: string;
  setMessage: Dispatch<SetStateAction<string>>;
  onStart: () => void;
};

/** The message can scroll. The keys never move as the user types. */
export function KeyboardScreen({
  message,
  setMessage,
  onStart,
}: KeyboardProps) {
  const { app } = useTheme().colors;
  const output = useRef<ScrollViewInstance>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const gap = size.width < 600 ? spacing.xs : layout.gridGap;
  const keyWidth = (size.width - 5 * gap) / 6;
  const keyHeight = (size.height - 4 * gap) / 5;
  const fontSize = Math.max(
    typography.cardLabel.fontSize,
    Math.min(keyWidth, keyHeight) * 0.48,
  );
  const showEnd = () => output.current?.scrollToEnd({ animated: false });
  useEffect(showEnd, [message]);

  const rowStyle = [styles.row, { gap }];
  const letters = (row: string) =>
    Array.from(row, letter => (
      <Key
        key={letter}
        label={letter}
        fontSize={fontSize}
        onPress={() => setMessage(previous => previous + letter)}
      />
    ));

  return (
    <Screen>
      <View style={[styles.top, size.width < 600 && styles.compactTop]}>
        <Button label={t('start')} onPress={onStart} />
        <ScrollView
          ref={output}
          style={[
            styles.output,
            { backgroundColor: app.surface, borderColor: app.border },
          ]}
          contentContainerStyle={styles.content}
          onContentSizeChange={showEnd}
          onLayout={showEnd}
          alwaysBounceVertical={false}
        >
          <Text
            adjustsFontSizeToFit={!message}
            numberOfLines={message ? undefined : 1}
            accessibilityLanguage="it-IT"
            accessibilityLabel={message || t('keyboardPrompt')}
            dynamicTypeRamp={typography.title.dynamicTypeRamp}
            style={[
              styles.message,
              {
                fontSize: message ? fontSize : typography.title.fontSize,
                color: message ? app.textPrimary : app.textSecondary,
              },
            ]}
          >
            {message || t('keyboardPrompt')}
          </Text>
        </ScrollView>
      </View>
      <View
        style={[styles.board, { gap }]}
        onLayout={({
          nativeEvent: {
            layout: { width, height },
          },
        }) => setSize({ width, height })}
      >
        {rows.map(row => (
          <View key={row} style={rowStyle}>
            {letters(row)}
          </View>
        ))}
        {/* Three equal pairs of columns, including the gaps inside each pair. */}
        <View style={rowStyle}>
          <View style={rowStyle}>{letters('YZ')}</View>
          <View style={styles.pair}>
            <Key
              label={t('space')}
              action
              disabled={!canSeparateWords(message)}
              fontSize={fontSize}
              onPress={() =>
                setMessage(previous =>
                  canSeparateWords(previous) ? previous + ' ' : previous,
                )
              }
            />
          </View>
          <View style={styles.pair}>
            <Key
              label={t('backspace')}
              hint={t('backspaceHint')}
              action
              disabled={!message}
              fontSize={fontSize}
              onPress={() => setMessage(previous => previous.slice(0, -1))}
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}

type KeyProps = {
  label: string;
  hint?: string;
  fontSize: number;
  disabled?: boolean;
  action?: boolean;
  onPress: () => void;
};

function Key({ label, hint, fontSize, disabled, action, onPress }: KeyProps) {
  const { app } = useTheme().colors;
  const color = disabled
    ? app.textSecondary
    : action
    ? app.accent
    : app.textPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLanguage="it-IT"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      pressRetentionOffset={spacing.xxs}
      style={({ pressed }) => [
        styles.key,
        {
          borderColor: pressed ? app.accent : action ? color : app.border,
          backgroundColor: pressed
            ? app.accent
            : action && !disabled
            ? app.accentPressed
            : app.surface,
        },
      ]}
    >
      {({ pressed }) => (
        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          dynamicTypeRamp={typography.title.dynamicTypeRamp}
          style={[
            styles.letter,
            {
              fontSize: action ? fontSize * 0.56 : fontSize,
              color: pressed ? app.onAccent : color,
            },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: {
    height: '18%',
    minHeight: layout.buttonMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  compactTop: { marginTop: spacing.lg, gap: spacing.xs },
  output: {
    flex: 1,
    alignSelf: 'stretch',
    borderRadius: radius.card,
    borderWidth: 2,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  message: { fontWeight: typography.title.fontWeight },
  board: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  key: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    borderWidth: 2,
    paddingHorizontal: spacing.xxs,
    overflow: 'hidden',
  },
  pair: { flex: 1 },
  letter: { fontWeight: typography.title.fontWeight, textAlign: 'center' },
});
