import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useI18n } from '../i18n';
import type { SpeechError } from '../speech/Speaker';
import type { SpeechSnapshot } from '../speech/speechController';
import { AppText } from '../ui/AppText';
import { useTheme } from '../ui/theme';
import { layout, radius, spacing, typography } from '../ui/tokens';

export type StorageError = 'settingsUnavailable' | 'saveFailed';
type Props = Pick<SpeechSnapshot, 'failure' | 'voiceFallback'> & {
  storageError?: StorageError;
};

const borderWidth = 2;

export function feedbackHeight(fontScale: number) {
  return Math.max(
    layout.minControlSize,
    Math.ceil(typography.caption.lineHeight * fontScale) + 2 * borderWidth,
  );
}

function failureMessage(error: SpeechError) {
  switch (error) {
    case 'voiceUnavailable':
      return 'speechErrorNoVoice';
    case 'audioSessionFailed':
      return 'speechErrorAudio';
    default:
      return 'speechErrorGeneric';
  }
}

// Reserve space before the first request. No message can resize the board.
export function CommunicationFeedback({
  storageError,
  failure,
  voiceFallback,
}: Props) {
  const { fontScale } = useWindowDimensions();
  const height = feedbackHeight(fontScale);
  const speech = failure
    ? failureMessage(failure.error)
    : voiceFallback
    ? 'voiceFallback'
    : null;
  return (
    <View testID="communication-feedback" style={[styles.row, { height }]}>
      {storageError && (
        <FeedbackMessage
          key={storageError}
          message={storageError}
          height={height}
        />
      )}
      {speech && (
        <FeedbackMessage
          key={failure?.requestId ?? 'fallback'}
          message={speech}
          height={height}
        />
      )}
    </View>
  );
}

type Message =
  | StorageError
  | ReturnType<typeof failureMessage>
  | 'voiceFallback';

// Keep one accessible name and one announcement per failure, even when both
// categories are present. Only long details need to scroll inside their box.
function FeedbackMessage({
  message,
  height,
}: {
  message: Message;
  height: number;
}) {
  const { t, locale } = useI18n();
  const { app } = useTheme().colors;
  const text = t(message);
  const error = message !== 'voiceFallback';
  const [lineOffsets, setLineOffsets] = useState<number[]>([]);
  const innerHeight = height - 2 * borderWidth;
  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(text);
  }, [text, error]);

  return (
    <View
      accessible
      accessibilityLanguage={locale}
      accessibilityLabel={text}
      accessibilityRole={error ? 'alert' : 'text'}
      style={[
        styles.box,
        {
          borderColor: error ? app.notice : app.border,
          backgroundColor: app.surface,
        },
      ]}
    >
      <ScrollView
        alwaysBounceVertical={false}
        decelerationRate="fast"
        snapToOffsets={lineOffsets}
        contentContainerStyle={styles.content}
      >
        {lineOffsets.length > 0 && (
          <View style={[styles.summary, { minHeight: innerHeight }]}>
            <AppText accessible={false} variant="caption" style={styles.title}>
              {t(`${message}Title`)} ↓
            </AppText>
          </View>
        )}
        <AppText
          accessible={false}
          variant="caption"
          onTextLayout={({ nativeEvent: { lines } }) => {
            // A small viewport can otherwise stop between two large lines.
            const last = lines.at(-1);
            setLineOffsets(
              last && last.y + last.height > innerHeight
                ? [0, ...lines.map(line => innerHeight + line.y)]
                : [],
            );
          }}
        >
          {text}
        </AppText>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs, marginVertical: spacing.xxs },
  box: {
    flex: 1,
    borderWidth,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  summary: { justifyContent: 'center' },
  title: { fontWeight: typography.button.fontWeight },
});
