/**
 * @format
 */

import {
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from '@testing-library/react-native';
import { StyleSheet, useColorScheme } from 'react-native';
import {
  CardLabelProbe,
  CardWordsProbe,
  CommunicationCard,
} from '../CommunicationCard';
import { themes, typography } from '../tokens';

// The jest preset replaces useColorScheme (an OS service) with a jest.fn that
// returns 'light'. Tests that need another appearance override it here.
const mockedColorScheme = jest.mocked(useColorScheme);

afterEach(() => {
  mockedColorScheme.mockReset();
  mockedColorScheme.mockReturnValue('light');
});

const image = { uri: 'file:///synthetic/acqua.png' };
const WORDS = 'card-words-probe';
const LABEL = 'card-label-probe';

function byTestId(id: string) {
  return screen.getByTestId(id, { includeHiddenElements: true });
}

test('a card is one button named by its label', async () => {
  await render(<CommunicationCard label="Ciao" />);

  const card = screen.getByRole('button', { name: 'Ciao' });
  expect(card).toBeOnTheScreen();
  expect(screen.getByText('Ciao')).toBeOnTheScreen();
});

test('pressing a card reports one activation', async () => {
  const onPress = jest.fn();
  const user = userEvent.setup();
  await render(<CommunicationCard label="Grazie" onPress={onPress} />);

  await user.press(screen.getByRole('button', { name: 'Grazie' }));

  expect(onPress).toHaveBeenCalledTimes(1);
});

test('a text-only card centers its label', async () => {
  await render(<CommunicationCard label="Per favore" />);

  expect(screen.getByRole('button', { name: 'Per favore' })).toHaveStyle({
    justifyContent: 'center',
  });
  expect(screen.getByText('Per favore')).toHaveStyle({ textAlign: 'center' });
  expect(
    screen.queryByTestId('communication-card-image', {
      includeHiddenElements: true,
    }),
  ).not.toBeOnTheScreen();
});

test('an image card shows a decorative image and keeps the label as its name', async () => {
  await render(<CommunicationCard label="Acqua" image={image} />);

  const card = screen.getByRole('button', { name: 'Acqua' });
  expect(card).toHaveAccessibleName('Acqua');
  // Decorative: hidden from assistive technology, so it adds no stop.
  expect(
    screen.queryByTestId('communication-card-image'),
  ).not.toBeOnTheScreen();
  const picture = screen.getByTestId('communication-card-image', {
    includeHiddenElements: true,
  });
  expect(picture).toHaveProp('source', image);
  expect(picture).toHaveProp('resizeMode', 'contain');
  expect(picture).toHaveProp('accessibilityIgnoresInvertColors', true);
  expect(screen.getByText('Acqua')).toHaveStyle({ textAlign: 'center' });
});

test('long labels wrap instead of being truncated or shrunk', async () => {
  await render(<CommunicationCard label="Ho bisogno di una pausa" />);

  const label = screen.getByText('Ho bisogno di una pausa');
  expect(label).not.toHaveProp('numberOfLines');
  expect(label).not.toHaveProp('adjustsFontSizeToFit', true);
  expect(label).not.toHaveProp('ellipsizeMode');
});

test('a small label keeps its full text and the card its full name', async () => {
  const label =
    'Precipitevolissimevolmente, per favore, vorrei tornare a casa adesso';
  await render(<CommunicationCard label={label} labelSize={3} />);

  expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
  expect(screen.getByText(label)).toHaveStyle({ fontSize: 3 });
});

test('the label follows Dynamic Type along the title 2 ramp', async () => {
  await render(<CommunicationCard label="Sì" />);

  const label = screen.getByText('Sì');
  expect(label).toHaveProp('dynamicTypeRamp', 'title2');
  expect(label).not.toHaveProp('allowFontScaling', false);
});

describe('label size', () => {
  test('a label size sets the font size, with a line height in the card label proportion', async () => {
    await render(<CommunicationCard label="Ancora" labelSize={44} />);

    expect(screen.getByText('Ancora')).toHaveStyle({
      fontSize: 44,
      lineHeight: 56,
      fontWeight: typography.cardLabel.fontWeight,
      textAlign: 'center',
    });
  });

  test('a large label size still follows Dynamic Type along the title 2 ramp', async () => {
    await render(<CommunicationCard label="Ancora" labelSize={70} />);

    const label = screen.getByText('Ancora');
    expect(label).toHaveProp('dynamicTypeRamp', 'title2');
    expect(label).not.toHaveProp('allowFontScaling', false);
  });

  test('without a size the label keeps the card label typography', async () => {
    await render(<CommunicationCard label="Ancora" />);

    expect(screen.getByText('Ancora')).toHaveStyle({
      fontSize: typography.cardLabel.fontSize,
      lineHeight: typography.cardLabel.lineHeight,
    });
  });
});

describe('label probes', () => {
  test('the words probe lays each word on its own line, in the label typography at the given size', async () => {
    await render(
      <CardWordsProbe
        label="Ho bisogno  di una pausa"
        size={33}
        onWidestWordChange={jest.fn()}
      />,
    );

    const words = byTestId(WORDS);
    expect(words.props.children).toBe('Ho\nbisogno\ndi\nuna\npausa');
    expect(words).toHaveStyle({
      fontSize: 33,
      lineHeight: 42,
      fontWeight: typography.cardLabel.fontWeight,
    });
    expect(words).toHaveProp('dynamicTypeRamp', 'title2');
    expect(words).not.toHaveProp('numberOfLines');
    expect(words).not.toHaveProp('allowFontScaling', false);
    // Sized by its own words: a container that stretched it would report the
    // container width instead of the widest word.
    expect(words).toHaveStyle({ alignSelf: 'flex-start' });
    // Never an accessibility element of its own.
    expect(words).toHaveProp('accessible', false);
  });

  test('the words probe reports the width of the widest word, rounded up', async () => {
    const onWidestWordChange = jest.fn();
    await render(
      <CardWordsProbe
        label="Ho bisogno di una pausa"
        size={22}
        onWidestWordChange={onWidestWordChange}
      />,
    );

    await fireEvent.layout(byTestId(WORDS), { width: 101.3, height: 140 });

    expect(onWidestWordChange).toHaveBeenLastCalledWith(102);
  });

  test('the label probe lays the label out exactly like the card, at the width of its label area', async () => {
    await render(
      <>
        <CardLabelProbe
          label="Ho bisogno di una pausa"
          size={31}
          width={180}
          onHeightChange={jest.fn()}
        />
        <CommunicationCard label="Ho bisogno di una pausa" labelSize={31} />
      </>,
    );

    const measured = byTestId(LABEL);
    const shown = within(
      screen.getByRole('button', { name: 'Ho bisogno di una pausa' }),
    ).getByText('Ho bisogno di una pausa');
    expect(measured.props.children).toBe('Ho bisogno di una pausa');
    // Same typography, alignment and Dynamic Type ramp; only the color, which
    // does not affect layout, may differ.
    expect(StyleSheet.flatten(measured.props.style)).toEqual({
      ...StyleSheet.flatten(shown.props.style),
      color: undefined,
    });
    expect(measured).toHaveProp('dynamicTypeRamp', 'title2');
    expect(measured).not.toHaveProp('numberOfLines');
    expect(measured).toHaveProp('accessible', false);
    expect(byTestId(`${LABEL}-box`)).toHaveStyle({ width: 180 });
  });

  test('the label probe reports the label height, rounded up so text is never clipped', async () => {
    const onHeightChange = jest.fn();
    await render(
      <CardLabelProbe
        label="Ho bisogno di una pausa"
        size={22}
        width={180}
        onHeightChange={onHeightChange}
      />,
    );

    await fireEvent.layout(byTestId(LABEL), { width: 180, height: 83.2 });

    expect(onHeightChange).toHaveBeenLastCalledWith(84);
  });

  // A measurement inside the card would be a child of its button, wider than
  // the card: iOS exposed it as an unnamed element beside the card.
  test('a card holds no measurement of its own', async () => {
    await render(<CommunicationCard label="Ciao" image={image} />);

    for (const id of [WORDS, LABEL]) {
      expect(
        screen.queryByTestId(id, { includeHiddenElements: true }),
      ).not.toBeOnTheScreen();
    }
    expect(
      screen.getAllByText('Ciao', { includeHiddenElements: true }),
    ).toHaveLength(1);
  });
});

describe('appearance', () => {
  test.each(['light', 'dark'] as const)(
    'uses the %s card colors',
    async scheme => {
      mockedColorScheme.mockReturnValue(scheme);
      await render(<CommunicationCard label="Basta" />);

      const colors = themes[scheme].colors.card;
      expect(screen.getByRole('button', { name: 'Basta' })).toHaveStyle({
        backgroundColor: colors.surface,
        borderColor: colors.border,
      });
      expect(screen.getByText('Basta')).toHaveStyle({ color: colors.label });
    },
  );

  // useColorScheme returns null when the native Appearance module is
  // unavailable.
  test('an unavailable system appearance falls back to light', async () => {
    mockedColorScheme.mockReturnValue(null);
    await render(<CommunicationCard label="Basta" />);

    expect(screen.getByRole('button', { name: 'Basta' })).toHaveStyle({
      backgroundColor: themes.light.colors.card.surface,
    });
  });
});
