/**
 * @format
 */

import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Button } from './Button';
import { spacing } from './tokens';

type StepperProps = {
  /** Visible name of the value, e.g. "Righe". */
  label: string;
  value: number;
  /** Accessible text of the value, e.g. "2 righe". */
  valueText: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Accessible names of the two buttons. */
  decreaseLabel: string;
  increaseLabel: string;
  disabled?: boolean;
};

/**
 * A whole number changed one step at a time with two separate buttons, so
 * that it works with a single tap, Switch Control and Voice Control. A
 * button is disabled at its bound; the value never leaves [min, max].
 */
export function Stepper({
  label,
  value,
  valueText,
  min,
  max,
  onChange,
  decreaseLabel,
  increaseLabel,
  disabled = false,
}: StepperProps) {
  return (
    <View style={styles.stepper}>
      <AppText variant="body" style={styles.label} accessible={false}>
        {label}
      </AppText>
      <Button
        label="−"
        accessibilityLabel={decreaseLabel}
        disabled={disabled || value <= min}
        onPress={() => onChange(Math.max(min, value - 1))}
      />
      <AppText
        variant="title"
        accessibilityLabel={valueText}
        style={styles.value}
      >
        {String(value)}
      </AppText>
      <Button
        label="+"
        accessibilityLabel={increaseLabel}
        disabled={disabled || value >= max}
        onPress={() => onChange(Math.min(max, value + 1))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  label: {
    minWidth: 96,
  },
  value: {
    minWidth: 40,
    textAlign: 'center',
  },
});
