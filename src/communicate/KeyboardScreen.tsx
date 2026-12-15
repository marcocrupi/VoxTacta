import {
  useEffect,
  useLayoutEffect,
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
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing, typography } from '../ui/tokens';
import {
  CommunicationFeedback,
  type StorageError,
} from './CommunicationFeedback';
import { keyboards } from './keyboards';

function canSeparateWords(text: string) {
  return text.length > 0 && !text.endsWith(' ');
}

type KeyboardProps = {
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
  const showEnd = () => output.current?.scrollToEnd({ animated: false });
  useEffect(showEnd, [message]);
  useLayoutEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') speech.cancel();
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
  function toggle() {
    if (!canSave) return;
    if (audio) {
      muted.current = true;
      speech.silenceLetter();
    }
    onAudioChange(!audio);
  }
  function insert(letter: string) {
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
              layout.buttonMinHeight * 2 + spacing.xs,
              controlsHeight,
            ),
          },
        ]}
      >
        <View
          style={styles.navigation}
          onLayout={event => setControlsHeight(event.nativeEvent.layout.height)}
        >
          <Button label={t('start')} disabled={busy} onPress={onStart} />
          <Button
            label={t('read')}
            disabled={!message}
            emphasis="primary"
            onPress={() => speech.read(message, options)}
          />
        </View>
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
            accessibilityLanguage={locale}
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
              onPress={() => setExtra(!more)}
            />
          )}
          <Key
            label={t('space')}
            action
            fontSize={fontSize}
            width={profile.extra ? 2.5 : 4}
            disabled={!canSeparateWords(message)}
            onPress={() => {
              speech.cancel();
              setMessage(previous =>
                canSeparateWords(previous) ? previous + ' ' : previous,
              );
            }}
          />
          <Key
            label={t('backspace')}
            hint={t('backspaceHint')}
            action
            fontSize={fontSize}
            width={1.6}
            disabled={!message}
            onPress={() => {
              speech.cancel();
              setMessage(previous => previous.slice(0, -1));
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
