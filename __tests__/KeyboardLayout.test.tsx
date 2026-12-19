import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DeviceEventEmitter, Dimensions, StyleSheet } from 'react-native';
import { App } from '../src/app/App';
import { catalogs } from '../src/i18n';
import {
  FakeLibraryFiles,
  textFile,
} from '../src/library/testing/FakeLibraryFiles';
import { sampleDocument } from '../src/library/testing/fixtures';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(button(name));
const letters = () =>
  screen
    .getAllByRole('button', { name: /^.$/ })
    .map(el => el.props.accessibilityLabel)
    .join('');
function device(initial?: string) {
  let stored = initial;
  return {
    readLayout: jest.fn(
      async (): Promise<{ status: string; text?: string }> =>
        stored === undefined
          ? { status: 'missing' }
          : { status: 'text', text: stored },
    ),
    writeLayout: jest.fn(async (value: string) => {
      stored = value;
      return { status: 'written' };
    }),
  };
}

test.each([
  ['it', 'it-IT', 'Numeri'],
  ['en', 'en-US', 'Numbers'],
  ['es', 'es-ES', 'Números'],
  ['fr', 'fr-FR', 'Chiffres'],
  ['de', 'de-DE', 'Ziffern'],
] as const)(
  '%s offers 123 alongside the existing keys in both layouts',
  async (language, locale, numbers) => {
    const t = catalogs[language];
    const speaker = new FakeSpeaker();
    await render(
      <App
        files={new FakeLibraryFiles()}
        speaker={speaker}
        deviceLanguage={language}
        layoutFile={device()}
      />,
    );
    for (const layout of ['alphabetical', 'qwerty']) {
      if (layout === 'qwerty') {
        await press(t.start);
        await press(t.settings);
        await press('QWERTY');
        await press(t.start);
      }
      await press(t.keyboard);
      const main = letters();
      expect(main[0]).toBe(layout === 'qwerty' ? 'Q' : 'A');
      const numeric = button(numbers);
      expect(numeric).toHaveProp('accessibilityLanguage', locale);
      expect(numeric).toHaveTextContent('123');
      const actions = numeric.parent!.children;
      if (language === 'en') expect(actions[0]).toBe(numeric);
      else {
        expect(actions[0]).toBe(button(t.moreLetters));
        expect(actions[1]).toBe(numeric);
      }
      await press(numbers);
      expect(screen.getByText(t.numberPrompt)).toBeVisible();
      expect(button('ABC')).toHaveTextContent('ABC');
      expect(letters()).toBe('1234567890');
      expect(button('1').parent).toBe(button('5').parent);
      expect(button('6').parent).not.toBe(button('5').parent);
      expect(button('6').parent).toBe(button('0').parent);
      expect(button(t.read)).toBeDisabled();
      await press('0');
      await press('0');
      await press('7');
      expect(screen.getByText('007')).toBeVisible();
      expect(speaker.currentRequest).toMatchObject({
        text: '7',
        language: locale,
      });
      await press('ABC');
      expect(letters()).toBe(main);
      expect(screen.getByText('007')).toBeVisible();
      await press(t.clearMessage);
    }
    expect(speaker.requests.map(r => r.text)).toEqual(Array.from('007007'));
  },
);

test('switches directly between digits and extras, preserving edits, mute and explicit reading', async () => {
  const speaker = new FakeSpeaker();
  await render(<App files={new FakeLibraryFiles()} speaker={speaker} />);
  await press('Tastiera');
  await press('A');
  await press('Altre lettere');
  await press('Numeri');
  await press('1');
  await press('2');
  await press('Cancella');
  await press('Spazio');
  expect(button('Spazio')).toBeDisabled();
  await fireEvent.press(screen.getByRole('switch', { name: 'Audio lettere' }));
  await press('3');
  await press('Leggi');
  expect(speaker.currentRequest?.text).toBe('A1 3');
  await press('4');
  expect(speaker.currentRequest).toBeNull();
  await press('Altre lettere');
  await press('È');
  await press('Z');
  expect(screen.getByText('A1 34ÈZ')).toBeVisible();
  expect(speaker.requests.map(r => r.text)).toEqual(['a', '1', '2', 'A1 3']);
  await press('Numeri');
  await press('Inizio');
  await press('Tastiera');
  expect(button('A')).toBeEnabled();
  expect(screen.getByText('A1 34ÈZ')).toBeVisible();
});

const latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
test.each([
  [
    'it',
    'Tipo di tastiera',
    'Alfabetica',
    'ABCDEFGHILMNOPQRSTUVZ',
    'JKWXYÀÈÉÌÒÙ',
    'ÀÈÉÌÒÙ',
  ],
  ['en', 'Keyboard layout', 'Alphabetical', latin, '', ''],
  [
    'es',
    'Distribución del teclado',
    'Alfabética',
    'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ',
    'ÁÉÍÓÚÜ',
    'ÁÉÍÓÚÜ',
  ],
  [
    'fr',
    'Disposition du clavier',
    'Alphabétique',
    latin,
    'ÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ',
    'ÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ',
  ],
  ['de', 'Tastaturlayout', 'Alphabetisch', latin, 'ÄÖÜß', 'ÄÖÜß'],
] as const)(
  '%s offers both complete layouts in reading order',
  async (language, heading, alpha, main, extra, accents) => {
    const t = catalogs[language];
    const layoutFile = device();
    await render(
      <App
        files={new FakeLibraryFiles()}
        speaker={new FakeSpeaker()}
        deviceLanguage={language}
        layoutFile={layoutFile}
      />,
    );
    await press(t.keyboard);
    expect(letters()).toBe(main);
    if (extra) {
      await press(t.moreLetters);
      expect(letters()).toBe(extra);
      await press('ABC');
    }
    await press(t.start);
    await press(t.settings);
    expect(screen.getByRole('header', { name: heading })).toBeVisible();
    expect(button(alpha)).toBeSelected();
    expect(button('QWERTY')).not.toBeSelected();
    expect(layoutFile.writeLayout).not.toHaveBeenCalled();
    await press('QWERTY');
    expect(button(alpha)).not.toBeSelected();
    expect(button('QWERTY')).toBeSelected();
    await press(t.start);
    await press(t.keyboard);
    const rows = [
      'QWERTYUIOP',
      language === 'es' ? 'ASDFGHJKLÑ' : 'ASDFGHJKL',
      'ZXCVBNM',
    ];
    expect(letters()).toBe(rows.join(''));
    for (const row of rows) {
      const first = button(row[0]);
      for (const key of row) expect(button(key).parent).toBe(first.parent);
    }
    expect(button('A').parent).not.toBe(button('Q').parent);
    expect(button('Z').parent).not.toBe(button('A').parent);
    if (accents) {
      await press(t.moreLetters);
      expect(letters()).toBe(accents);
      await press(accents[0]);
      expect(letters()).toBe(rows.join(''));
    } else
      expect(screen.queryByRole('button', { name: t.moreLetters })).toBeNull();
  },
);

test('layout preserves the live composition, learning, undo, letter names and mute across navigation', async () => {
  const files = new FakeLibraryFiles();
  const original = textFile(JSON.stringify(sampleDocument()));
  files.files.current = original;
  const speaker = new FakeSpeaker();
  const layoutFile = device();
  const adaptive = {
    readAdaptive: async () => ({
      status: 'text',
      text: JSON.stringify({ version: 1, enabled: true, models: {} }),
    }),
    writeAdaptive: jest.fn(async (_text: string) => ({ status: 'written' })),
  };
  await render(<App {...{ files, speaker, layoutFile, adaptive }} />);
  for (const key of [
    'Tastiera',
    'H',
    'O',
    'Spazio',
    'B',
    'Inizio',
    'Impostazioni',
    'QWERTY',
    'Inizio',
    'Tastiera',
  ])
    await press(key);
  expect(screen.getByText('HO B')).toBeVisible();
  expect(files.files.current).toEqual(original);
  expect(adaptive.writeAdaptive).not.toHaveBeenCalled();
  await press('Suggerimento BISOGNO');
  expect(screen.getByText('HO BISOGNO ')).toBeVisible();
  await press('Cancella');
  expect(screen.getByText('HO B')).toBeVisible();
  await press('J');
  await press('J');
  expect(speaker.requests.map(r => r.text)).toEqual([
    'acca',
    'o',
    'bi',
    'BISOGNO',
    'i lunga',
    'i lunga',
  ]);
  await fireEvent.press(screen.getByRole('switch', { name: 'Audio lettere' }));
  await press('W');
  await press('Leggi');
  expect(speaker.requests.slice(6).map(r => r.text)).toEqual(['HO BJJW']);
  expect(
    JSON.parse(adaptive.writeAdaptive.mock.calls[0][0]).models.it.words,
  ).toContainEqual(['bjjw', 1]);
  await press('Inizio');
  await press('Impostazioni');
  await press('Cancella parole apprese');
  await press('Cancella in tutte le lingue');
  expect(screen.getByText(catalogs.it.wordsCleared)).toBeVisible();
  expect(button('QWERTY')).toBeSelected();
  expect(layoutFile.writeLayout).toHaveBeenCalledTimes(1);
  for (const key of ['Alfabetica', 'Inizio', 'Tastiera']) await press(key);
  expect(screen.getByText('HO BJJW')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'J' })).toBeNull();
});

test('saved choice survives a language change and fresh app process independently of library v1', async () => {
  const files = new FakeLibraryFiles();
  const original = textFile(
    JSON.stringify({
      schemaVersion: 1,
      grids: sampleDocument().grids,
      images: [],
    }),
  );
  files.files.current = original;
  const layoutFile = device();
  const mount = () =>
    render(
      <App files={files} speaker={new FakeSpeaker()} layoutFile={layoutFile} />,
    );
  const view = await mount();
  await press('Impostazioni');
  expect(button('Alfabetica')).toBeSelected();
  await press('QWERTY');
  expect(files.files.current).toEqual(original);
  await press('Lingua, Italiano');
  await press('Español');
  expect(button('QWERTY')).toBeSelected();
  expect(layoutFile.writeLayout.mock.calls).toEqual([['qwerty']]);
  await view.unmount();
  files.restart();
  await mount();
  await press('Teclado');
  expect(letters()).toBe('QWERTYUIOPASDFGHJKLÑZXCVBNM');
});

test.each(['azerty', 'QWERTY', 'qwerty ', ''])(
  'invalid value %p falls back without rewriting',
  async value => {
    const layoutFile = device(value);
    await render(
      <App
        files={new FakeLibraryFiles()}
        speaker={new FakeSpeaker()}
        layoutFile={layoutFile}
      />,
    );
    await press('Impostazioni');
    expect(button('Alfabetica')).toBeSelected();
    expect(layoutFile.writeLayout).not.toHaveBeenCalled();
    await press('QWERTY');
    expect(layoutFile.writeLayout).toHaveBeenCalledWith('qwerty');
  },
);

test('unreadable layout and unconfirmed writes are visible and retryable without blocking communication', async () => {
  const layoutFile = device();
  layoutFile.readLayout.mockRejectedValueOnce(new Error());
  layoutFile.writeLayout
    .mockResolvedValueOnce({ status: 'unknown' })
    .mockRejectedValueOnce(new Error());
  await render(
    <App
      files={new FakeLibraryFiles()}
      speaker={new FakeSpeaker()}
      layoutFile={layoutFile}
    />,
  );
  await press('Impostazioni');
  expect(button('Alfabetica')).toBeSelected();
  expect(
    screen.getByRole('alert', { name: catalogs.it.layoutError }),
  ).toBeVisible();
  await press('QWERTY');
  expect(
    screen.getByRole('alert', { name: catalogs.it.layoutError }),
  ).toBeVisible();
  await press('Inizio');
  await press('Tastiera');
  await press('W');
  await press('Inizio');
  await press('Impostazioni');
  await press('QWERTY');
  expect(
    screen.getByRole('alert', { name: catalogs.it.layoutError }),
  ).toBeVisible();
  await press('QWERTY');
  expect(screen.queryByText(catalogs.it.layoutError)).toBeNull();
  expect(layoutFile.writeLayout).toHaveBeenCalledTimes(3);
});

test('late read and earlier write failure cannot override a newer choice', async () => {
  const layoutFile = device();
  let resolveRead!: (result: { status: string; text: string }) => void;
  let resolveWrite!: (result: { status: string }) => void;
  layoutFile.readLayout.mockImplementationOnce(
    () =>
      new Promise(r => {
        resolveRead = r;
      }),
  );
  layoutFile.writeLayout.mockImplementationOnce(
    () =>
      new Promise(r => {
        resolveWrite = r;
      }),
  );
  await render(
    <App
      files={new FakeLibraryFiles()}
      speaker={new FakeSpeaker()}
      layoutFile={layoutFile}
    />,
  );
  await press('Impostazioni');
  await press('QWERTY');
  expect(button('QWERTY')).toBeSelected();
  await press('Alfabetica');
  await act(async () => {
    resolveRead({ status: 'text', text: 'qwerty' });
    resolveWrite({ status: 'failed' });
  });
  expect(layoutFile.writeLayout.mock.calls).toEqual([
    ['qwerty'],
    ['alphabetical'],
  ]);
  expect(button('Alfabetica')).toBeSelected();
  expect(screen.queryByText(catalogs.it.layoutError)).toBeNull();
});

test('startup cannot move targets during typing, then the saved board opens with the same message', async () => {
  const layoutFile = device();
  let resolve!: (result: { status: string; text: string }) => void;
  layoutFile.readLayout.mockImplementationOnce(
    () =>
      new Promise(r => {
        resolve = r;
      }),
  );
  await render(
    <App
      files={new FakeLibraryFiles()}
      speaker={new FakeSpeaker()}
      layoutFile={layoutFile}
    />,
  );
  await press('Tastiera');
  await press('L');
  await act(async () => {
    resolve({ status: 'text', text: 'qwerty' });
  });
  expect(letters()).toBe('ABCDEFGHILMNOPQRSTUVZ');
  await press('L');
  await press('Inizio');
  await press('Tastiera');
  expect(screen.getByText('LL')).toBeVisible();
  expect(letters()).toBe('QWERTYUIOPASDFGHJKLZXCVBNM');
});

test('resizing keeps the alphabet breakpoint and equal QWERTY pitches on centered rows', async () => {
  const layoutFile = device();
  await render(
    <App
      files={new FakeLibraryFiles()}
      speaker={new FakeSpeaker()}
      layoutFile={layoutFile}
    />,
  );
  await press('Tastiera');
  const rowOf = (key: string) => button(key).parent!;
  const resize = (width: number) =>
    fireEvent.layout(rowOf('Q').parent!, { width, height: 480 });
  await resize(369);
  expect(rowOf('A')).toBe(rowOf('E'));
  expect(rowOf('A')).not.toBe(rowOf('F'));
  await resize(370);
  expect(rowOf('A')).toBe(rowOf('G'));
  expect(rowOf('A')).not.toBe(rowOf('H'));
  for (const key of ['Inizio', 'Impostazioni', 'QWERTY', 'Inizio', 'Tastiera'])
    await press(key);
  for (const [width, gap] of [
    [288, 4],
    [568, 8],
    [788, 12],
  ]) {
    await resize(width);
    const pitch = (width + gap) / 10;
    for (const [letter, missing] of [
      ['Q', 0],
      ['A', 1],
      ['Z', 3],
    ] as const) {
      expect(rowOf(letter)).toHaveStyle({
        gap,
        paddingHorizontal: (pitch * missing) / 2,
      });
      expect(button(letter)).toHaveStyle({ flex: 1 });
    }
    expect(letters()).toBe('QWERTYUIOPASDFGHJKLZXCVBNM');
  }
});

test.each(['alphabetical', 'qwerty'])(
  '%s reserves room for keys even when Read aloud would wrap at double scale',
  async layout => {
    const window = Dimensions.get('window');
    const metrics = Dimensions.get('screen');
    const resize = (width: number, height: number) =>
      act(() => {
        DeviceEventEmitter.emit('didUpdateDimensions', {
          window: { ...window, width, height, fontScale: 2 },
          screen: metrics,
        });
      });
    try {
      await resize(400, 360);
      await render(
        <App
          files={new FakeLibraryFiles()}
          speaker={new FakeSpeaker()}
          deviceLanguage="en"
          layoutFile={device(layout)}
        />,
      );
      await press('Keyboard');
      const navigation = button('Start').parent!;
      // Reproduce the old native measurement, including a late layout event.
      await fireEvent.layout(navigation, { width: 150, height: 202 });
      const top = () =>
        StyleSheet.flatten(button('Start').parent!.parent!.props.style);
      expect(top().minHeight).toBeLessThanOrEqual(100);
      expect(screen.getByText('Read aloud')).toHaveProp(
        'adjustsFontSizeToFit',
        true,
      );
      const header = top();
      await press('Suggestion I');
      await press('Delete');
      await press('L');
      expect(top()).toEqual(header);
      expect(button('Read aloud')).toBeEnabled();
      // At the smallest height, avoid six short rows plus actions.
      await resize(320, 280);
      await fireEvent.layout(button('Q').parent!.parent!, {
        width: 312,
        height: 124,
      });
      expect(screen.queryByTestId('keyboard-suggestions')).toBeNull();
      const rows = new Set(
        screen.getAllByRole('button', { name: /^.$/ }).map(key => key.parent),
      );
      expect(rows.size).toBeLessThanOrEqual(4);
      expect(letters()).toHaveLength(26);
      await resize(820, 1180);
      expect(screen.getByTestId('keyboard-suggestions')).toBeOnTheScreen();
      expect(button('Start').parent!.parent!).toHaveStyle({ height: '19%' });
      expect(screen.getAllByLabelText('L')).toHaveLength(2);
    } finally {
      await act(() => {
        DeviceEventEmitter.emit('didUpdateDimensions', {
          window,
          screen: metrics,
        });
      });
    }
  },
);
