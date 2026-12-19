/**
 * @format
 */

import { GRID_GAP_TARGET, RECOMMENDED_CELL_SIZE } from '../gridGeometry';
import { layout, themes, type Theme } from '../tokens';

// WCAG 2.x contrast ratio, used here as a measurement, not as a claim of
// compliance (docs/ROADMAP.md, DSF).
function relativeLuminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(start => {
    const s = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string) {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

test('the contrast measurement matches known reference values', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
});

// Every text and background combination that the components draw, by
// semantic role. Keep in step with the components and docs/DESIGN_SYSTEM.md.
const textPairs: ReadonlyArray<[string, (theme: Theme) => [string, string]]> = [
  [
    'primary text on the screen background',
    t => [t.colors.app.textPrimary, t.colors.app.background],
  ],
  [
    'secondary text on the screen background',
    t => [t.colors.app.textSecondary, t.colors.app.background],
  ],
  [
    'button label on the screen background',
    t => [t.colors.app.accent, t.colors.app.background],
  ],
  [
    'pressed button label',
    t => [t.colors.app.accent, t.colors.app.accentPressed],
  ],
  ['selected button label', t => [t.colors.app.onAccent, t.colors.app.accent]],
  [
    'pressed selected button label',
    t => [t.colors.app.onAccent, t.colors.app.accentStrong],
  ],
  ['card label on a card', t => [t.colors.card.label, t.colors.card.surface]],
  [
    'card label on a pressed card',
    t => [t.colors.card.label, t.colors.card.pressedSurface],
  ],
  [
    'card label on a speaking card',
    t => [t.colors.card.speakingLabel, t.colors.card.speakingSurface],
  ],
  // M2A: grid tiles, sheets and text fields draw on the surface color.
  [
    'primary text on a surface',
    t => [t.colors.app.textPrimary, t.colors.app.surface],
  ],
  [
    'secondary text on a surface',
    t => [t.colors.app.textSecondary, t.colors.app.surface],
  ],
  ['button label on a surface', t => [t.colors.app.accent, t.colors.app.surface]],
  [
    'notice text on the screen background',
    t => [t.colors.app.notice, t.colors.app.background],
  ],
  ['notice text on a surface', t => [t.colors.app.notice, t.colors.app.surface]],
  [
    'pressed destructive button label',
    t => [t.colors.app.notice, t.colors.app.accentPressed],
  ],
  [
    'title of a pressed Start card',
    t => [t.colors.app.textPrimary, t.colors.app.accentPressed],
  ],
  [
    'description of a pressed Start card',
    t => [t.colors.app.textSecondary, t.colors.app.accentPressed],
  ],
];

// Boundaries that locate a control or a card against what surrounds it.
const boundaryPairs: ReadonlyArray<
  [string, (theme: Theme) => [string, string]]
> = [
  [
    'card border against the screen background',
    t => [t.colors.card.border, t.colors.app.background],
  ],
  [
    'card border against the card surface',
    t => [t.colors.card.border, t.colors.card.surface],
  ],
  [
    'pressed card border against the screen background',
    t => [t.colors.card.pressedBorder, t.colors.app.background],
  ],
  [
    'button border against the screen background',
    t => [t.colors.app.accent, t.colors.app.background],
  ],
  [
    'speaking card border against the screen background',
    t => [t.colors.card.speakingBorder, t.colors.app.background],
  ],
  // The speaking state must stand out from a resting card, not only by hue.
  [
    'speaking card surface against a resting card surface',
    t => [t.colors.card.speakingSurface, t.colors.card.surface],
  ],
  [
    'notice border against the screen background',
    t => [t.colors.app.notice, t.colors.app.background],
  ],
  [
    'surface outline against the screen background',
    t => [t.colors.app.border, t.colors.app.background],
  ],
  [
    'surface outline against the surface',
    t => [t.colors.app.border, t.colors.app.surface],
  ],
  [
    'notice outline of a field against the surface',
    t => [t.colors.app.notice, t.colors.app.surface],
  ],
  [
    'disabled button border against the screen background',
    t => [t.colors.app.textSecondary, t.colors.app.background],
  ],
];

describe.each(
  Object.values(themes).map(theme => [theme.scheme, theme] as const),
)('%s theme', (_scheme, theme) => {
  test.each(textPairs)('%s reaches at least 4.5:1', (_name, pick) => {
    const [foreground, background] = pick(theme);
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(boundaryPairs)('%s reaches at least 3:1', (_name, pick) => {
    const [foreground, background] = pick(theme);
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(3);
  });

  test('every color is an opaque six-digit hex value', () => {
    const colors = [
      ...Object.values(theme.colors.app),
      ...Object.values(theme.colors.card),
    ];
    for (const color of colors) {
      expect(color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});

test('both appearances define the same semantic roles', () => {
  expect(Object.keys(themes.dark.colors.app).sort()).toEqual(
    Object.keys(themes.light.colors.app).sort(),
  );
  expect(Object.keys(themes.dark.colors.card).sort()).toEqual(
    Object.keys(themes.light.colors.card).sort(),
  );
});

test('the brand teal is the light accent', () => {
  expect(themes.light.colors.app.accent).toBe('#176B70');
});

test('layout tokens follow the D14 recommendation and spacing target', () => {
  expect(layout.gridGap).toBeGreaterThanOrEqual(GRID_GAP_TARGET);
  expect(layout.recommendedCellSize).toBe(RECOMMENDED_CELL_SIZE);
  expect(layout.minControlSize).toBeGreaterThanOrEqual(44);
});
