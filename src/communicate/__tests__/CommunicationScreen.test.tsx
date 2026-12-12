/**
 * The communication screen with the real speech controller and the
 * in-memory Speaker: card activations, speaking feedback, errors and
 * disposal. Native speech and assistive technology are verified on a device.
 *
 * @format
 */

import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { t } from '../../i18n';
import { SpeechProvider } from '../../speech/SpeechContext';
import { SpeechController } from '../../speech/speechController';
import { FakeSpeaker } from '../../speech/testing/FakeSpeaker';
import { themes } from '../../ui/tokens';
import {
  CommunicationScreen,
  type CommunicationGrid,
} from '../CommunicationScreen';

// Two cards share the label "Sì": they are different cards (D6).
const grid: CommunicationGrid = {
  id: 'test-grid',
  rows: 2,
  columns: 3,
  cards: [
    { key: 'g-si', row: 0, column: 0, label: 'Sì' },
    { key: 'g-no', row: 0, column: 1, label: 'No' },
    { key: 'g-acqua', row: 0, column: 2, label: 'Acqua' },
    { key: 'g-si-2', row: 1, column: 0, label: 'Sì' },
    // (1, 1) and (1, 2) are empty.
  ],
};

const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);

beforeEach(() => {
  announce.mockClear();
});

async function renderScreen() {
  const speaker = new FakeSpeaker();
  const controller = new SpeechController(speaker);
  const detach = controller.attach();
  const view = await render(
    <SpeechProvider controller={controller}>
      <CommunicationScreen
        grid={grid}
        controls={<Text>Controlli di prova</Text>}
      />
    </SpeechProvider>,
  );
  await fireEvent.layout(screen.getByTestId('communication-grid'), {
    width: 1000,
    height: 600,
  });
  /** Delivers the device's queued events, as React Native would. */
  const deliver = async () => {
    await act(() => speaker.deliver());
  };
  return { speaker, controller, detach, view, deliver };
}

/** The cards, in reading order. */
function cardButtons() {
  return screen.getAllByRole('button');
}

function surfaceOf(button: ReturnType<typeof cardButtons>[number]) {
  return StyleSheet.flatten(button.props.style).backgroundColor;
}

const colors = themes.light.colors.card;

test('a press speaks the card label once, in Italian', async () => {
  const user = userEvent.setup();
  const { speaker } = await renderScreen();

  await user.press(screen.getByRole('button', { name: 'Acqua' }));

  expect(speaker.requests).toHaveLength(1);
  expect(speaker.requests[0]).toMatchObject({
    text: 'Acqua',
    language: 'it-IT',
  });
});

test('the card shows the speaking colors only once the device starts speaking, until it finishes', async () => {
  const user = userEvent.setup();
  const { speaker, deliver } = await renderScreen();
  const acqua = () => screen.getByRole('button', { name: 'Acqua' });

  await user.press(acqua());
  // Accepted, not started: no speaking feedback.
  expect(surfaceOf(acqua())).toBe(colors.surface);

  speaker.start();
  await deliver();
  expect(surfaceOf(acqua())).toBe(colors.speakingSurface);
  // Only that card.
  for (const button of cardButtons()) {
    if (button !== acqua()) {
      expect(surfaceOf(button)).toBe(colors.surface);
    }
  }

  speaker.finish();
  await deliver();
  expect(surfaceOf(acqua())).toBe(colors.surface);
});

test('speaking keeps every card in place, with its name', async () => {
  const user = userEvent.setup();
  const { speaker, deliver } = await renderScreen();
  const frames = cardButtons().map(button => {
    const { left, top, width, height } = StyleSheet.flatten(button.props.style);
    return { left, top, width, height };
  });

  await user.press(screen.getByRole('button', { name: 'No' }));
  speaker.start();
  await deliver();

  const buttons = cardButtons();
  expect(buttons.map(button => button.props.accessibilityLabel)).toEqual([
    'Sì',
    'No',
    'Acqua',
    'Sì',
  ]);
  buttons.forEach((button, index) => {
    expect(button).toHaveStyle(frames[index]);
  });
});

test('pressing the card that is pending or speaking again does nothing', async () => {
  const user = userEvent.setup();
  const { speaker, deliver } = await renderScreen();
  const no = () => screen.getByRole('button', { name: 'No' });

  await user.press(no());
  await user.press(no());
  expect(speaker.requests).toHaveLength(1);

  speaker.start();
  await deliver();
  await user.press(no());
  expect(speaker.requests).toHaveLength(1);
  expect(surfaceOf(no())).toBe(colors.speakingSurface);
});

test('another card replaces the speaking one at once', async () => {
  const user = userEvent.setup();
  const { speaker, deliver } = await renderScreen();
  await user.press(screen.getByRole('button', { name: 'No' }));
  speaker.start();
  await deliver();

  await user.press(screen.getByRole('button', { name: 'Acqua' }));

  expect(speaker.requests.map(request => request.text)).toEqual([
    'No',
    'Acqua',
  ]);
  // The replaced card stops showing speech at once.
  expect(surfaceOf(screen.getByRole('button', { name: 'No' }))).toBe(
    colors.surface,
  );
  speaker.start();
  await deliver();
  expect(surfaceOf(screen.getByRole('button', { name: 'Acqua' }))).toBe(
    colors.speakingSurface,
  );
});

test('the card can be spoken again after its speech completed', async () => {
  const user = userEvent.setup();
  const { speaker, deliver } = await renderScreen();
  const no = () => screen.getByRole('button', { name: 'No' });

  await user.press(no());
  speaker.start();
  speaker.finish();
  await deliver();
  await user.press(no());

  expect(speaker.requests.map(request => request.text)).toEqual(['No', 'No']);
});

test('two cards with the same label are two cards', async () => {
  const user = userEvent.setup();
  const { speaker, deliver } = await renderScreen();
  const [firstSi, , , secondSi] = cardButtons();

  await user.press(firstSi);
  speaker.start();
  await deliver();
  await user.press(secondSi);
  await deliver();
  speaker.start();
  await deliver();

  expect(speaker.requests.map(request => request.text)).toEqual(['Sì', 'Sì']);
  const [first, , , second] = cardButtons();
  expect(surfaceOf(first)).toBe(colors.surface);
  expect(surfaceOf(second)).toBe(colors.speakingSurface);
});

test('VoiceOver reads every card label as Italian', async () => {
  await renderScreen();

  for (const button of cardButtons()) {
    expect(button).toHaveProp('accessibilityLanguage', 'it-IT');
  }
});

// W-J1 (M1.1): the native watchdog ends a started request whose end the
// device never reported. The card leaves the speaking state, the failure is
// shown, never success, and the same card can be spoken again; nothing is
// replayed by itself.
test.each(['completionUnconfirmed', 'speechTimeout'] as const)(
  'a speaking card ended by the watchdog (%s) shows the failure and can be spoken again',
  async error => {
    const user = userEvent.setup();
    const { speaker, deliver } = await renderScreen();
    const acqua = () => screen.getByRole('button', { name: 'Acqua' });
    await user.press(acqua());
    speaker.start();
    await deliver();
    expect(surfaceOf(acqua())).toBe(colors.speakingSurface);

    speaker.fail(error);
    await deliver();

    expect(surfaceOf(acqua())).toBe(colors.surface);
    expect(screen.getByRole('alert')).toHaveTextContent(
      t('speechErrorGeneric'),
    );
    expect(speaker.requests).toHaveLength(1);
    await user.press(acqua());
    expect(speaker.requests).toHaveLength(2);
    expect(speaker.requests[1].text).toBe('Acqua');
  },
);

test('empty cells never speak', async () => {
  const { speaker } = await renderScreen();
  const empty = screen.getAllByTestId(/^communication-grid-empty-/, {
    includeHiddenElements: true,
  });
  expect(empty).toHaveLength(2);

  for (const cell of empty) {
    await fireEvent.press(cell);
  }

  expect(speaker.requests).toHaveLength(0);
});

describe('errors', () => {
  test.each([
    ['voiceUnavailable', t('speechErrorNoVoice')],
    ['audioSessionFailed', t('speechErrorAudio')],
    ['startTimeout', t('speechErrorGeneric')],
    ['completionUnconfirmed', t('speechErrorGeneric')],
    ['speechTimeout', t('speechErrorGeneric')],
    ['synthesizerFailed', t('speechErrorGeneric')],
    ['invalidRequest', t('speechErrorGeneric')],
    ['moduleUnavailable', t('speechErrorGeneric')],
  ] as const)(
    'a %s failure shows and announces an Italian message, above the grid',
    async (error, message) => {
      const user = userEvent.setup();
      const { speaker, deliver } = await renderScreen();
      await user.press(screen.getByRole('button', { name: 'Acqua' }));

      speaker.fail(error);
      await deliver();

      const notice = screen.getByRole('alert');
      expect(notice).toHaveTextContent(message);
      expect(announce).toHaveBeenCalledWith(message);
      // Not inside the grid, and no card is hidden or shown as speaking.
      expect(screen.getByTestId('communication-grid')).not.toContainElement(
        notice,
      );
      expect(cardButtons()).toHaveLength(grid.cards.length);
      for (const button of cardButtons()) {
        expect(surfaceOf(button)).toBe(colors.surface);
      }
    },
  );

  test('every failure is announced, also the same one again', async () => {
    const user = userEvent.setup();
    const { speaker, deliver } = await renderScreen();
    const acqua = () => screen.getByRole('button', { name: 'Acqua' });

    await user.press(acqua());
    speaker.fail('voiceUnavailable');
    await deliver();
    await user.press(acqua());
    speaker.fail('voiceUnavailable');
    await deliver();

    expect(announce).toHaveBeenCalledTimes(2);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  test('the message stays until a later request starts speaking', async () => {
    const user = userEvent.setup();
    const { speaker, deliver } = await renderScreen();
    await user.press(screen.getByRole('button', { name: 'Acqua' }));
    speaker.fail('audioSessionFailed');
    await deliver();

    await user.press(screen.getByRole('button', { name: 'No' }));
    expect(screen.getByRole('alert')).toBeOnTheScreen();

    speaker.start();
    await deliver();
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
  });

  test('no message before anything fails', async () => {
    await renderScreen();

    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(announce).not.toHaveBeenCalled();
    expect(screen.getByText('Controlli di prova')).toBeOnTheScreen();
  });
});

describe('interruption and disposal', () => {
  test.each(['interrupted', 'background'] as const)(
    'speech cancelled (%s) ends without a message and is not replayed',
    async reason => {
      const user = userEvent.setup();
      const { speaker, deliver } = await renderScreen();
      await user.press(screen.getByRole('button', { name: 'Acqua' }));
      speaker.start();
      await deliver();

      speaker.interrupt(reason);
      await deliver();

      expect(surfaceOf(screen.getByRole('button', { name: 'Acqua' }))).toBe(
        colors.surface,
      );
      expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
      expect(speaker.requests).toHaveLength(1);
    },
  );

  test('leaving the screen stops its speech', async () => {
    const user = userEvent.setup();
    const { speaker, deliver, view } = await renderScreen();
    await user.press(screen.getByRole('button', { name: 'Acqua' }));
    speaker.start();
    await deliver();

    await view.unmount();

    expect(speaker.cancels).toEqual([speaker.requests[0].id]);
    expect(speaker.currentRequest).toBeNull();
  });

  test('leaving the screen while idle sends nothing', async () => {
    const { speaker, view } = await renderScreen();

    await view.unmount();

    expect(speaker.cancels).toHaveLength(0);
  });
});
