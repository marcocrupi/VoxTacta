/**
 * Design tokens: semantic colors for each appearance, typography, spacing,
 * radii and layout floors (D14). Rationale and measured contrast are in
 * docs/DESIGN_SYSTEM.md.
 *
 * Pure values: this module imports only types.
 *
 * @format
 */

import type { TextProps } from 'react-native';
import { RECOMMENDED_CELL_SIZE } from './gridGeometry';

export type ColorScheme = 'light' | 'dark';

/** Colors of the application chrome: screens, text and controls. */
export type AppColors = {
  background: string;
  textPrimary: string;
  textSecondary: string;
  /** Brand teal: control labels and borders, selected control fill. */
  accent: string;
  /** Text drawn on an accent fill. */
  onAccent: string;
  /** Fill of a pressed control that is not selected. */
  accentPressed: string;
  /** Fill of a pressed selected control. */
  accentStrong: string;
  /**
   * Outline of a notice, such as a speech error; also the text of an error
   * message and the label and outline of a destructive action.
   */
  notice: string;
  /** Fill of a grid tile, a text field or another raised area. */
  surface: string;
  /** Outline of a surface or a text field. */
  border: string;
};

/**
 * Default style of communication cards. Kept apart from the application
 * colors: per-card colors, if they are ever approved, replace these values
 * only and must keep the label contrast measured for them.
 */
export type CardColors = {
  surface: string;
  label: string;
  border: string;
  pressedSurface: string;
  pressedBorder: string;
  /** Outline of an empty cell; decorative. */
  emptyBorder: string;
  /** Fill, outline and label of the card whose speech is playing. */
  speakingSurface: string;
  speakingBorder: string;
  speakingLabel: string;
};

export type Theme = {
  scheme: ColorScheme;
  statusBarStyle: 'dark-content' | 'light-content';
  colors: { app: AppColors; card: CardColors };
};

const light: Theme = {
  scheme: 'light',
  statusBarStyle: 'dark-content',
  colors: {
    app: {
      background: '#F3F6F6',
      textPrimary: '#102A2B',
      textSecondary: '#3F5859',
      accent: '#176B70',
      onAccent: '#FFFFFF',
      accentPressed: '#DCEDED',
      accentStrong: '#12585C',
      notice: '#B3261E',
      surface: '#FFFFFF',
      border: '#6F8A8B',
    },
    card: {
      surface: '#FFFFFF',
      label: '#102A2B',
      border: '#6F8A8B',
      pressedSurface: '#D7ECEC',
      pressedBorder: '#176B70',
      emptyBorder: '#A9BDBD',
      speakingSurface: '#176B70',
      speakingBorder: '#12585C',
      speakingLabel: '#FFFFFF',
    },
  },
};

const dark: Theme = {
  scheme: 'dark',
  statusBarStyle: 'light-content',
  colors: {
    app: {
      background: '#0F1A1B',
      textPrimary: '#E6F0F0',
      textSecondary: '#A3B9B9',
      accent: '#5BC0C3',
      onAccent: '#0B2224',
      accentPressed: '#17393B',
      accentStrong: '#4AA7AA',
      notice: '#F2B8B5',
      surface: '#1B2829',
      border: '#6B8A8B',
    },
    card: {
      surface: '#1B2829',
      label: '#F1F7F7',
      border: '#6B8A8B',
      pressedSurface: '#1F4547',
      pressedBorder: '#5BC0C3',
      emptyBorder: '#3A5051',
      speakingSurface: '#5BC0C3',
      speakingBorder: '#8ED6D8',
      speakingLabel: '#0B2224',
    },
  },
};

export const themes: Readonly<Record<ColorScheme, Theme>> = { light, dark };

export type TypographyToken = {
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '600' | '700';
  /** iOS Dynamic Type text style whose scaling the text follows. */
  dynamicTypeRamp: NonNullable<TextProps['dynamicTypeRamp']>;
};

/**
 * Apple system font (the platform default) at the sizes of the matching
 * iOS text styles at the default text size. Text scales with Dynamic Type
 * along each style's ramp. Screen text is never shrunk to fit; card labels
 * take their size from their cells (cardLabelSizing) and keep the weight,
 * the line height ratio and the ramp of `cardLabel`.
 */
export const typography = {
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    dynamicTypeRamp: 'title1',
  },
  /** Section heading inside a screen, such as the groups of Settings. */
  heading: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '600',
    dynamicTypeRamp: 'title3',
  },
  body: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '400',
    dynamicTypeRamp: 'body',
  },
  caption: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
    dynamicTypeRamp: 'subheadline',
  },
  button: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    dynamicTypeRamp: 'headline',
  },
  cardLabel: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
    dynamicTypeRamp: 'title2',
  },
} as const satisfies Record<string, TypographyToken>;

/** Spacing scale on a 4-point grid. */
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  control: 12,
  card: 16,
} as const;

export const layout = {
  /** Recommended smallest communication cell (D14); never enforced. */
  recommendedCellSize: RECOMMENDED_CELL_SIZE,
  /**
   * Requested space between grid cells; at least GRID_GAP_TARGET (D14). Only
   * an area too small for it makes the gap smaller (see gridGeometry).
   */
  gridGap: spacing.sm,
  /** Margin between the safe area and the screen content. */
  screenMargin: spacing.md,
  /** Apple's recommended minimum control size. */
  minControlSize: 44,
  /** Minimum height of an application button. */
  buttonMinHeight: 48,
} as const;

/** Internal metrics of a communication card. */
export const cardMetrics = {
  borderWidth: 2,
  padding: spacing.xs,
  /**
   * Share of a card's inner height that the picture of an image card keeps
   * at least; the label has the rest, less the gap.
   */
  imageMinShare: 0.5,
  imageLabelGap: spacing.xs,
} as const;

/**
 * How card labels take their size from their cells (Recommended values; see
 * docs/DESIGN_SYSTEM.md#card-labels). Sizes are in points at the default
 * text size: Dynamic Type applies on top of them.
 */
export const cardLabelSizing = {
  /**
   * Width, in ems, of the longest word that a label of the base size fits on
   * one line: about nine characters of the system font.
   */
  wordEms: 5,
  /** Lines of label that the base size fits in the height of a text card. */
  textLines: 2.5,
  /** Lines of label that the base size fits below the picture of a card. */
  imageLines: 1,
  /** The smallest base size: the card label text style at the default size. */
  minBaseSize: typography.cardLabel.fontSize,
  /** The largest base size, reached by cells of one or two columns. */
  maxBaseSize: 96,
  /**
   * Share of a group of equivalent cards whose labels fit at the group's
   * common size; the other labels shrink on their own.
   */
  commonShare: 0.8,
  /** Smallest factor of one shrinking step, so that every step shows. */
  maxShrinkStep: 0.98,
  /**
   * Technical guard against a zero font size in an area too small for any
   * text. Not a readability claim: far below it, text is not readable.
   */
  minFontSize: 1,
} as const;
