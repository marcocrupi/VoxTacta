/**
 * @format
 */

import { render, screen } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';
import { AppText } from '../AppText';
import { themes, typography } from '../tokens';

const mockedColorScheme = jest.mocked(useColorScheme);

afterEach(() => {
  mockedColorScheme.mockReset();
  mockedColorScheme.mockReturnValue('light');
});

test.each(['title', 'heading', 'body', 'caption'] as const)(
  'the %s variant uses its typography token and follows its Dynamic Type ramp',
  async variant => {
    await render(<AppText variant={variant}>Testo</AppText>);

    const text = screen.getByText('Testo');
    const { fontSize, lineHeight, fontWeight, dynamicTypeRamp } =
      typography[variant];
    expect(text).toHaveStyle({ fontSize, lineHeight, fontWeight });
    expect(text).toHaveProp('dynamicTypeRamp', dynamicTypeRamp);
    expect(text).not.toHaveProp('allowFontScaling', false);
    expect(text).not.toHaveProp('adjustsFontSizeToFit', true);
  },
);

test.each(['light', 'dark'] as const)(
  'uses the %s text colors for each tone',
  async scheme => {
    mockedColorScheme.mockReturnValue(scheme);
    await render(
      <>
        <AppText variant="body">Principale</AppText>
        <AppText variant="body" tone="secondary">
          Secondario
        </AppText>
      </>,
    );

    const colors = themes[scheme].colors.app;
    expect(screen.getByText('Principale')).toHaveStyle({
      color: colors.textPrimary,
    });
    expect(screen.getByText('Secondario')).toHaveStyle({
      color: colors.textSecondary,
    });
  },
);

test('keeps text props such as an accessibility role', async () => {
  await render(
    <AppText variant="title" accessibilityRole="header">
      Titolo
    </AppText>,
  );

  expect(screen.getByRole('header', { name: 'Titolo' })).toBeOnTheScreen();
});
