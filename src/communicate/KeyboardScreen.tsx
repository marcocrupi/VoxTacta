import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  AppState,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type ImageRequireSource,
} from 'react-native';
import { useI18n } from '../i18n';
import { effectiveVoice, type Preferences } from '../preferences';
import {
  useSpeechController,
  useSpeechSnapshot,
} from '../speech/SpeechContext';
import { Button, StartButton } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing, typography } from '../ui/tokens';
import {
  CommunicationFeedback,
  type StorageError,
} from './CommunicationFeedback';
import type { Model } from '../library/adaptive';
import type { Grid } from '../library/types';
import { complete, createPredictor } from './prediction';
import { keyboards } from './keyboards';

function canSeparateWords(text: string) {
  return text.length > 0 && !text.endsWith(' ');
}

type KeyboardProps = {
  isOpen: () => boolean;
  grids?: readonly Grid[];
  model?: Model;
  onRead: () => void;
  message: string;
  setMessage: Dispatch<SetStateAction<string>>;
  onStart: () => void;
  settings: Preferences;
  canSave: boolean;
  busy: boolean;
  onAudioChange: (enabled: boolean) => void;
  error?: StorageError;
};

export function KeyboardScreen({
  isOpen,
  grids,
  model,
  onRead,
  message,
  setMessage,
  onStart,
  settings,
  canSave,
  busy,
  onAudioChange,
  error,
}: KeyboardProps) {
  const { t, locale, language } = useI18n();
  const { app } = useTheme().colors;
  const speech = useSpeechController();
  const { failure, voiceFallback } = useSpeechSnapshot();
  const options = {
    language: locale,
    voice: effectiveVoice(settings.voice),
  };
  const predict = useMemo(
    () => createPredictor(language, grids ?? []),
    [language, grids],
  );
  const { fontScale } = useWindowDimensions();
  const [strip, setStrip] = useState({ width: 0, height: 48 });
  // Reserve 150 points per slot where possible. Typing never changes it.
  const slots = strip.width
    ? Math.max(
        1,
        Math.min(
          3,
          Math.floor((strip.width + spacing.xs) / (150 + spacing.xs)),
        ),
      )
    : 3;
  const slotWidth = (strip.width - (slots - 1) * spacing.xs) / slots;
  // Even when two edits cancel out, the old responders must stay obsolete.
  const [revision, setRevision] = useState(0);
  const row = useMemo(
    () => ({
      words: predict(message, model),
      id: [language, revision, strip.width, strip.height, fontScale].join(':'),
    }),
    [language, predict, model, message, revision, strip, fontScale],
  );
  const active = useRef<typeof row | null>(null);
  function invalidate() {
    active.current = null;
    setRevision(previous => previous + 1);
  }
  const background = useRef(false);
  const recent = useRef<{ slot: number; time: number } | null>(null);
  const [undo, setUndo] = useState<string | null>(null);
  useLayoutEffect(() => {
    active.current = row;
    return () => {
      active.current = null;
    };
  }, [row]);
  const [outputHeight, setOutputHeight] = useState(0);
  const output = useRef<ScrollViewInstance>(null);
  const [controlsHeight, setControlsHeight] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [extra, setExtra] = useState(false);
  const profile = keyboards[language];
  const more = extra && !!profile.extra;
  const letters = more ? profile.extra : profile.main;
  const columns = size.width > 0 && size.width < 370 ? 5 : 7;
  const rows = Math.ceil(letters.length / columns);
  const gap =
    size.width < 600 || size.height < 400 ? spacing.xs : layout.gridGap;
  const keyWidth = (size.width - (columns - 1) * gap) / columns;
  const keyHeight = (size.height - rows * gap) / (rows + 1);
  const fontSize = Math.max(
    typography.cardLabel.fontSize,
    Math.min(keyWidth, keyHeight) * 0.48,
  );
  const lineLimit = Math.max(12, (outputHeight - 6) / 1.5);
  const messageSize = Math.min(
    lineLimit,
    message ? fontSize : typography.title.fontSize,
  );
  const showEnd = () => output.current?.scrollToEnd({ animated: false });
  useEffect(showEnd, [message]);
  useLayoutEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      background.current = state !== 'active';
      if (background.current) {
        invalidate();
        speech.cancel();
      }
    });
    return () => {
      sub.remove();
      speech.leaveScreen();
    };
  }, [speech]);
  useEffect(() => setExtra(false), [language]);

  const audio = settings.keyboardAudioEnabled && !busy;
  const muted = useRef(!audio);
  useLayoutEffect(() => {
    muted.current = !audio;
  }, [audio]);
  function forgetCompletion() {
    recent.current = null;
    setUndo(null);
  }
  function accept(slot: number) {
    if (!isOpen() || background.current || active.current !== row) return;
    const time = Date.now();
    // A quick second tap at the same point belongs to the old row.
    if (
      recent.current?.slot === slot &&
      time >= recent.current.time &&
      time - recent.current.time < 300
    )
      return;
    recent.current = { slot, time };
    invalidate();
    const word = row.words[slot];
    setUndo(message);
    setMessage(complete(message, word));
    setExtra(false);
    if (muted.current) speech.cancel();
    else speech.letter(word, options);
  }
  function toggle() {
    forgetCompletion();
    if (!canSave) return;
    if (audio) {
      muted.current = true;
      speech.silenceLetter();
    }
    onAudioChange(!audio);
  }
  function insert(letter: string) {
    invalidate();
    forgetCompletion();
    setMessage(previous => previous + letter);
    setExtra(false);
    if (muted.current) speech.cancel();
    else speech.letter(profile.names[letter], options);
  }
  const rowStyle = [styles.row, { gap }];
  return (
    <Screen>
      <View
        style={[
          styles.top,
          {
            gap,
            minHeight: Math.max(
              layout.buttonMinHeight * 3 + spacing.xs * 2,
              controlsHeight,
            ),
          },
        ]}
      >
        <View
          style={styles.navigation}
          onLayout={event => setControlsHeight(event.nativeEvent.layout.height)}
        >
          <StartButton label={t('start')} disabled={busy} onPress={onStart} />
          <Button
            label={t('read')}
            disabled={!message}
            emphasis="primary"
            onPress={() => {
              forgetCompletion();
              speech.read(message, options);
              onRead();
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLanguage={locale}
            accessibilityLabel={t('clearMessage')}
            accessibilityState={{ disabled: !message }}
            disabled={!message}
            pressRetentionOffset={spacing.xxs}
            onPress={() => {
              if (!isOpen() || background.current) return;
              invalidate();
              forgetCompletion();
              speech.cancel();
              setMessage('');
            }}
            style={({ pressed }) => [
              styles.clear,
              {
                backgroundColor: app.notice,
                opacity: !message ? 0.4 : pressed ? 0.75 : 1,
              },
            ]}
          >
            <Image
              source={require('../ui/icons/trash.png')}
              accessible={false}
              style={[styles.trash, { tintColor: app.onAccent }]}
            />
          </Pressable>
        </View>
        <View style={styles.composer}>
          <ScrollView
            ref={output}
            style={[
              styles.output,
              { backgroundColor: app.surface, borderColor: app.border },
            ]}
            contentContainerStyle={styles.content}
            onContentSizeChange={showEnd}
            onLayout={event => {
              setOutputHeight(event.nativeEvent.layout.height);
              showEnd();
            }}
            alwaysBounceVertical={false}
          >
            <Text
              maxFontSizeMultiplier={Math.max(1, lineLimit / messageSize)}
              adjustsFontSizeToFit={!message}
              numberOfLines={message ? undefined : 1}
              accessibilityLanguage={locale}
              accessibilityLabel={message || t('keyboardPrompt')}
              dynamicTypeRamp={typography.title.dynamicTypeRamp}
              style={[
                styles.message,
                {
                  fontSize: messageSize,
                  color: message ? app.textPrimary : app.textSecondary,
                },
              ]}
            >
              {message || t('keyboardPrompt')}
            </Text>
          </ScrollView>
          <View
            testID="keyboard-suggestions"
            style={styles.suggestions}
            onLayout={({
              nativeEvent: {
                layout: { width, height },
              },
            }) => setStrip({ width, height })}
          >
            {Array.from({ length: slots }, (_, slot) => {
              const word = row.words[slot];
              return (
                <View key={slot} style={styles.slot}>
                  {word && (
                    <Suggestion
                      key={row.id + ':' + word}
                      word={word}
                      width={slotWidth}
                      height={strip.height}
                      onPress={() => accept(slot)}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </View>
      </View>
      <CommunicationFeedback
        storageError={error}
        failure={failure}
        voiceFallback={voiceFallback}
      />
      <View
        style={[styles.board, { gap }]}
        onLayout={({
          nativeEvent: {
            layout: { width, height },
          },
        }) => setSize({ width, height })}
      >
        {Array.from({ length: rows }, (_, index) => (
          <View style={rowStyle} key={index}>
            {Array.from(
              letters.slice(index * columns, (index + 1) * columns),
              letter => (
                <Key
                  key={letter}
                  label={letter}
                  fontSize={fontSize}
                  onPress={() => insert(letter)}
                />
              ),
            )}
          </View>
        ))}
        <View style={rowStyle}>
          {!!profile.extra && (
            <Key
              label={more ? 'ABC' : t('moreLetters')}
              symbol={
                more
                  ? 'ABC'
                  : language === 'it'
                  ? 'À È +'
                  : profile.extra.slice(0, 2) + ' +'
              }
              action
              fontSize={fontSize}
              width={1.5}
              onPress={() => {
                forgetCompletion();
                setExtra(!more);
              }}
            />
          )}
          <Key
            label={t('space')}
            action
            fontSize={fontSize}
            width={profile.extra ? 2.5 : 4}
            disabled={!canSeparateWords(message)}
            onPress={() => {
              invalidate();
              forgetCompletion();
              speech.cancel();
              setMessage(previous =>
                canSeparateWords(previous) ? previous + ' ' : previous,
              );
            }}
          />
          <Key
            label={t('backspace')}
            hint={undo === null ? t('backspaceHint') : t('undoSuggestionHint')}
            action
            fontSize={fontSize}
            width={1.6}
            disabled={!message}
            onPress={() => {
              invalidate();
              forgetCompletion();
              speech.cancel();
              setMessage(previous =>
                previous === message && undo !== null
                  ? undo
                  : previous.slice(0, -1),
              );
            }}
          />
          <Key
            label={t('keyboardAudio')}
            hint={t('audioHint')}
            action
            fontSize={fontSize}
            checked={audio}
            disabled={!canSave}
            image={
              audio
                ? require('../ui/icons/speaker.png')
                : require('../ui/icons/muted.png')
            }
            onPress={toggle}
          />
        </View>
      </View>
    </Screen>
  );
}

function Suggestion({
  word,
  width,
  height,
  onPress,
}: {
  word: string;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const { app } = useTheme().colors;
  const { t, locale } = useI18n();
  const [fits, setFits] = useState(false);
  const [compact, setCompact] = useState(false);
  const innerWidth = width - 2 * (spacing.xxs + 2);
  const innerHeight = height - 4;
  // Estimate a comfortable size, then check the entire native layout before
  // exposing the action. Never let a clipped label stand for a longer word.
  const singleLine = Math.min(
    innerHeight / 1.3,
    (1.35 * innerWidth) / word.length,
  );
  const twoLines = Math.min(
    innerHeight / 2.5,
    (2.8 * innerWidth) / word.length,
  );
  const limit = compact ? 15 : Math.max(15, singleLine, twoLines);
  const fontSize = Math.min(24, limit);
  return (
    <Pressable
      accessible={fits}
      accessibilityElementsHidden={!fits}
      importantForAccessibility={fits ? 'auto' : 'no-hide-descendants'}
      accessibilityRole="button"
      accessibilityLanguage={locale}
      accessibilityLabel={t('suggestion')(word)}
      accessibilityHint={t('suggestionHint')}
      disabled={!fits}
      onPress={fits ? onPress : undefined}
      pressRetentionOffset={spacing.xxs}
      style={({ pressed }) => [
        styles.key,
        styles.slot,
        {
          opacity: fits ? 1 : 0,
          borderColor: app.accent,
          backgroundColor: pressed ? app.accent : app.accentPressed,
        },
      ]}
    >
      {({ pressed }) => (
        <Text
          key={String(compact)}
          testID="suggestion-text"
          accessible={false}
          dynamicTypeRamp={typography.title.dynamicTypeRamp}
          maxFontSizeMultiplier={limit / fontSize}
          style={[
            styles.letter,
            styles.word,
            { fontSize, color: pressed ? app.onAccent : app.accent },
          ]}
          onTextLayout={({ nativeEvent: { lines } }) => {
            const last = lines.at(-1);
            const completeWord =
              !!last &&
              last.y + last.height <= innerHeight &&
              lines.map(line => line.text).join('') === word &&
              lines.every(line => width <= 0 || line.width <= innerWidth + 1);
            setFits(completeWord);
            if (!completeWord) setCompact(true);
          }}
        >
          {word}
        </Text>
      )}
    </Pressable>
  );
}

type KeyProps = {
  label: string;
  hint?: string;
  fontSize: number;
  disabled?: boolean;
  action?: boolean;
  image?: ImageRequireSource;
  checked?: boolean;
  symbol?: string;
  width?: number;
  onPress: () => void;
};

function Key({
  label,
  hint,
  fontSize,
  disabled = false,
  action,
  image,
  checked,
  symbol,
  width = 1,
  onPress,
}: KeyProps) {
  const { app } = useTheme().colors;
  const { locale } = useI18n();
  const color = disabled
    ? app.textSecondary
    : action
    ? app.accent
    : app.textPrimary;
  return (
    <Pressable
      accessibilityRole={image ? 'switch' : 'button'}
      accessibilityLanguage={locale}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={
        checked === undefined ? { disabled } : { disabled, checked }
      }
      disabled={disabled}
      onPress={onPress}
      pressRetentionOffset={spacing.xxs}
      style={({ pressed }) => [
        styles.key,
        {
          flex: width,
          borderColor: pressed ? app.accent : action ? color : app.border,
          backgroundColor: pressed
            ? app.accent
            : action && !disabled
            ? app.accentPressed
            : app.surface,
        },
      ]}
    >
      {({ pressed }) =>
        image ? (
          <Image
            source={image}
            accessible={false}
            style={[styles.icon, { tintColor: pressed ? app.onAccent : color }]}
            resizeMode="contain"
          />
        ) : (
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
            {symbol ?? label}
          </Text>
        )
      }
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { height: '19%', flexDirection: 'row' },
  navigation: { gap: spacing.xs, alignSelf: 'center', maxWidth: '41%' },
  clear: {
    minHeight: layout.buttonMinHeight,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trash: { width: spacing.xl, height: spacing.xl },
  composer: { flex: 1, gap: spacing.xxs },
  suggestions: {
    flexDirection: 'row',
    gap: spacing.xs,
    height: '40%',
    minHeight: layout.buttonMinHeight,
    maxHeight: 88,
  },
  slot: { flex: 1 },
  word: { width: '100%', includeFontPadding: false },
  output: { flex: 1, borderRadius: radius.card, borderWidth: 2 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  message: { fontWeight: typography.title.fontWeight },
  board: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  key: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    borderWidth: 2,
    paddingHorizontal: spacing.xxs,
    overflow: 'hidden',
  },
  icon: { width: '65%', height: '65%', maxWidth: 64, maxHeight: 64 },
  letter: { fontWeight: typography.title.fontWeight, textAlign: 'center' },
});
