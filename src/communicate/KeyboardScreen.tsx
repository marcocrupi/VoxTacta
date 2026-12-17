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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import {
  effectiveVoice,
  type KeyboardLayout,
  type Preferences,
} from '../preferences';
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
  feedbackHeight,
  type StorageError,
} from './CommunicationFeedback';
import type { Model } from '../library/adaptive';
import type { Grid } from '../library/types';
import { complete, createPredictor } from './prediction';
import { keyboards, qwertyRows } from './keyboards';

function canSeparateWords(text: string) {
  return text.length > 0 && !text.endsWith(' ');
}

const compactLine = 36;
type KeyboardPanel = 'main' | 'extra' | 'numbers';
const numberRows = ['12345', '67890'];

function alphabetColumns(width: number) {
  return width > 0 && width < 370 ? 5 : 7;
}

// Budget for the main panel, even while showing accents or numbers. Never use the
// measured compact controls to decide whether to switch back to a stack.
function keyboardHeader(
  width: number,
  height: number,
  fontScale: number,
  alphabetLength: number | null,
) {
  const rows = (margin: number) =>
    1 +
    (alphabetLength === null
      ? 3
      : Math.ceil(alphabetLength / alphabetColumns(width - 2 * margin)));
  const available = height - feedbackHeight(fontScale) - 2 * spacing.xxs;
  const stack =
    2 * (layout.buttonMinHeight + spacing.xs) +
    Math.max(
      layout.buttonMinHeight,
      2 * typography.button.lineHeight * fontScale + 2 * spacing.xs + 4,
    );
  const regular = available - 2 * layout.screenMargin - stack;
  if (
    regular + spacing.xs >=
    rows(layout.screenMargin) * (layout.minControlSize + spacing.xs)
  )
    return {
      short: false,
      showSuggestions: true,
      margin: layout.screenMargin,
      height: 0,
    };

  const room = available - 2 * spacing.xs;
  // Keep a full line of text above the predictions. If even that would
  // squeeze the keys below half a normal button, give the strip to the board.
  const header = Math.floor(
    Math.min(
      2 * layout.buttonMinHeight + spacing.xxs,
      room * 0.35,
      room -
        rows(spacing.xs) * (layout.buttonMinHeight / 2 + spacing.xxs) +
        spacing.xxs,
    ),
  );
  const showSuggestions = header >= 2 * compactLine + spacing.xxs;
  return {
    short: true,
    showSuggestions,
    margin: showSuggestions ? spacing.xs : spacing.xxs,
    height: showSuggestions ? header : layout.buttonMinHeight,
  };
}

type KeyboardProps = {
  initialLayout: KeyboardLayout;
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
  initialLayout,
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
  const {
    fontScale,
    width: windowWidth,
    height: windowHeight,
  } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // A slow startup read must never move keys under an active hand.
  const [keyboardLayout] = useState(initialLayout);
  const profile = keyboards[language];
  const qwerty = keyboardLayout === 'qwerty' ? qwertyRows(language) : null;
  const header = keyboardHeader(
    windowWidth - insets.left - insets.right,
    windowHeight - insets.top - insets.bottom,
    fontScale,
    qwerty ? null : profile.main.length,
  );
  const { short, showSuggestions } = header;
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
      words: showSuggestions ? predict(message, model) : [],
      id: [language, revision, strip.width, strip.height, fontScale].join(':'),
    }),
    [
      language,
      predict,
      model,
      message,
      revision,
      strip,
      fontScale,
      showSuggestions,
    ],
  );
  const active = useRef<typeof row | null>(null);
  function invalidate() {
    active.current = null;
    setRevision(previous => previous + 1);
  }
  // The parent closes synchronously, before React unmounts this visit.
  // Its isOpen flag can become true again, but this visit cannot.
  const [session, setSession] = useState(0);
  const interactive = useRef<number | null>(0);
  function whileOpen(action: () => void) {
    return () => {
      if (interactive.current === session && isOpen()) action();
    };
  }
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
  const [panel, setPanel] = useState<KeyboardPanel>('main');
  const extras = qwerty
    ? Array.from(profile.extra)
        .filter(letter => !qwerty.some(keys => keys.includes(letter)))
        .join('')
    : profile.extra;
  const more = panel === 'extra' && !!extras;
  const numbers = panel === 'numbers';
  const prompt = numbers ? t('numberPrompt') : t('keyboardPrompt');
  const letters = more ? extras : profile.main;
  const fixedRows = numbers ? numberRows : more ? null : qwerty;
  // When height is the limiting axis, keep seven columns even on a
  // narrow board. Six alphabet rows would leave very little letter height.
  const columns = fixedRows
    ? fixedRows[0].length
    : showSuggestions
    ? alphabetColumns(size.width)
    : 7;
  const rows = fixedRows?.length ?? Math.ceil(letters.length / columns);
  const gap = short
    ? spacing.xxs
    : size.width < 600 || size.height < 400
    ? spacing.xs
    : layout.gridGap;
  // Keep the 48-point target where possible before shrinking the keys.
  const compact =
    !!fixedRows &&
    size.width < columns * layout.buttonMinHeight + (columns - 1) * gap;
  const letterGap = compact ? spacing.xxs : gap;
  const keyWidth = (size.width - (columns - 1) * letterGap) / columns;
  const rowGap = !showSuggestions
    ? spacing.xxs / 2
    : qwerty && size.height < (rows + 1) * layout.buttonMinHeight + rows * gap
    ? spacing.xxs
    : gap;
  const keyHeight = (size.height - rows * rowGap) / (rows + 1);
  const fontSize = Math.max(
    typography.cardLabel.fontSize,
    Math.min(keyWidth, keyHeight) * 0.48,
  );
  // Android can retain a text fit from an intermediate resize frame.
  // Refresh only the glyphs at a new board size, preserving touch targets.
  const keyText = {
    fontSize,
    fitKey: [size.width, size.height, rows].join(':'),
  };
  const lineLimit = Math.max(12, (outputHeight - 6) / 1.5);
  const messageSize = Math.min(
    lineLimit,
    message ? fontSize : typography.title.fontSize,
  );
  const showEnd = () => output.current?.scrollToEnd({ animated: false });
  useEffect(showEnd, [message]);
  useLayoutEffect(() => {
    let current = 0;
    interactive.current = current;
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        interactive.current = null;
        invalidate();
        speech.cancel();
      } else if (interactive.current === null) {
        // Renew the responders as well as their callbacks. A held press
        // from before the interruption must not use a new onPress.
        current += 1;
        interactive.current = current;
        setSession(current);
      }
    });
    return () => {
      sub.remove();
      interactive.current = null;
      speech.leaveScreen();
    };
  }, [speech]);
  useEffect(() => setPanel('main'), [language]);

  const audio = settings.keyboardAudioEnabled && !busy;
  const muted = useRef(!audio);
  useLayoutEffect(() => {
    muted.current = !audio;
  }, [audio]);
  function forgetCompletion() {
    recent.current = null;
    setUndo(null);
  }
  function togglePanel(next: 'extra' | 'numbers') {
    forgetCompletion();
    setPanel(panel === next ? 'main' : next);
  }
  function accept(slot: number) {
    if (active.current !== row) return;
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
    setPanel('main');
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
  function insert(character: string) {
    invalidate();
    forgetCompletion();
    setMessage(previous => previous + character);
    if (more) setPanel('main');
    if (muted.current) speech.cancel();
    else speech.letter(numbers ? character : profile.names[character], options);
  }
  const readButton = (
    <Button
      label={t('read')}
      compact={short}
      disabled={!message}
      emphasis="primary"
      onPress={whileOpen(() => {
        forgetCompletion();
        speech.read(message, options);
        onRead();
      })}
    />
  );
  const rowStyle = [styles.row, { gap }];
  return (
    <Screen margin={header.margin}>
      <View
        style={[
          styles.top,
          { gap },
          short
            ? { height: header.height, minHeight: header.height }
            : {
                minHeight: Math.max(
                  layout.buttonMinHeight * 3 + spacing.xs * 2,
                  controlsHeight,
                ),
              },
        ]}
      >
        <View
          key={session}
          style={[styles.navigation, short && styles.shortNavigation]}
          onLayout={event => setControlsHeight(event.nativeEvent.layout.height)}
        >
          <StartButton
            label={t('start')}
            compact={short}
            disabled={busy}
            onPress={whileOpen(onStart)}
          />
          {short ? (
            <View style={styles.shortRead}>{readButton}</View>
          ) : (
            readButton
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLanguage={locale}
            accessibilityLabel={t('clearMessage')}
            accessibilityState={{ disabled: !message }}
            disabled={!message}
            pressRetentionOffset={spacing.xxs}
            onPress={whileOpen(() => {
              invalidate();
              forgetCompletion();
              speech.cancel();
              setMessage('');
            })}
            style={({ pressed }) => [
              styles.clear,
              short && styles.shortClear,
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
            contentContainerStyle={[
              styles.content,
              short && styles.shortContent,
            ]}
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
              accessibilityLabel={message || prompt}
              dynamicTypeRamp={typography.title.dynamicTypeRamp}
              style={[
                styles.message,
                {
                  fontSize: messageSize,
                  color: message ? app.textPrimary : app.textSecondary,
                },
              ]}
            >
              {message || prompt}
            </Text>
          </ScrollView>
          {showSuggestions && (
            <View
              testID="keyboard-suggestions"
              style={[styles.suggestions, short && styles.shortSuggestions]}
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
                        onPress={whileOpen(() => accept(slot))}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
      <CommunicationFeedback
        storageError={error}
        failure={failure}
        voiceFallback={voiceFallback}
      />
      <View
        key={session}
        style={[styles.board, { gap: rowGap }]}
        onLayout={({
          nativeEvent: {
            layout: { width, height },
          },
        }) => setSize({ width, height })}
      >
        {Array.from({ length: rows }, (_, index) => {
          const keys =
            fixedRows?.[index] ??
            letters.slice(index * columns, (index + 1) * columns);
          // Half the missing key pitches on either side keeps all keys equal.
          const inset = ((columns - keys.length) * (keyWidth + letterGap)) / 2;
          return (
            <View
              style={
                fixedRows
                  ? [styles.row, { gap: letterGap, paddingHorizontal: inset }]
                  : rowStyle
              }
              key={index}
            >
              {Array.from(keys, character => (
                <Key
                  key={character}
                  label={character}
                  compact={short || compact}
                  {...keyText}
                  onPress={whileOpen(() => insert(character))}
                />
              ))}
            </View>
          );
        })}
        <View style={rowStyle}>
          {!!extras && (
            <Key
              label={more ? 'ABC' : t('moreLetters')}
              symbol={
                more
                  ? 'ABC'
                  : language === 'it'
                  ? 'À È +'
                  : extras.slice(0, 2) + ' +'
              }
              action
              {...keyText}
              width={1.1}
              onPress={whileOpen(() => togglePanel('extra'))}
            />
          )}
          <Key
            label={numbers ? 'ABC' : t('numbers')}
            symbol={numbers ? 'ABC' : '123'}
            action
            {...keyText}
            width={extras ? 1.1 : 1.5}
            onPress={whileOpen(() => togglePanel('numbers'))}
          />
          <Key
            label={t('space')}
            action
            {...keyText}
            width={extras ? 1.8 : 2.5}
            disabled={!canSeparateWords(message)}
            onPress={whileOpen(() => {
              invalidate();
              forgetCompletion();
              speech.cancel();
              setMessage(previous =>
                canSeparateWords(previous) ? previous + ' ' : previous,
              );
            })}
          />
          <Key
            label={t('backspace')}
            hint={undo === null ? t('backspaceHint') : t('undoSuggestionHint')}
            action
            {...keyText}
            width={1.6}
            disabled={!message}
            onPress={whileOpen(() => {
              invalidate();
              forgetCompletion();
              speech.cancel();
              setMessage(previous =>
                previous === message && undo !== null
                  ? undo
                  : previous.slice(0, -1),
              );
            })}
          />
          <Key
            label={t('keyboardAudio')}
            hint={t('audioHint')}
            action
            {...keyText}
            checked={audio}
            disabled={!canSave}
            image={
              audio
                ? require('../ui/icons/speaker.png')
                : require('../ui/icons/muted.png')
            }
            onPress={whileOpen(toggle)}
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
  fitKey: string;
  disabled?: boolean;
  compact?: boolean;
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
  fitKey,
  disabled = false,
  action,
  compact,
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
        compact && styles.compactKey,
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
            key={fitKey}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={compact ? 1.25 : undefined}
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
  shortNavigation: {
    flexDirection: 'row',
    gap: spacing.xxs,
    width: '58%',
    maxWidth: 300,
  },
  shortRead: { flex: 1 },
  shortClear: { minWidth: layout.minControlSize },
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
  shortSuggestions: { minHeight: compactLine, height: '45%' },
  slot: { flex: 1 },
  word: { width: '100%', includeFontPadding: false },
  output: { flex: 1, borderRadius: radius.card, borderWidth: 2 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  shortContent: { paddingHorizontal: spacing.xxs },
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
  compactKey: { paddingHorizontal: 0, borderRadius: radius.control },
  icon: { width: '65%', height: '65%', maxWidth: 64, maxHeight: 64 },
  letter: { fontWeight: typography.title.fontWeight, textAlign: 'center' },
});
