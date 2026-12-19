import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, BackHandler } from 'react-native';
import { App } from '../src/app/App';
import {
  FakeLibraryFiles,
  textFile,
} from '../src/library/testing/FakeLibraryFiles';
import { sampleDocument } from '../src/library/testing/fixtures';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(button(name));
const mute = () =>
  fireEvent.press(screen.getByRole('switch', { name: 'Audio lettere' }));
const word = 'Suggerimento BISOGNO';
async function open(layout = 'alphabetical') {
  const files = new FakeLibraryFiles();
  const original = textFile(JSON.stringify(sampleDocument()));
  files.files.current = original;
  const speaker = new FakeSpeaker();
  const layoutFile = {
    readLayout: async () => ({ status: 'text', text: layout }),
    writeLayout: async () => ({ status: 'written' }),
  };
  const view = await render(<App {...{ files, speaker, layoutFile }} />);
  await press('Tastiera');
  await press('H');
  await press('O');
  await press('Spazio');
  await press('B');
  return { files, original, speaker, view };
}

test('only explicit completion speaks the word, and Delete restores the exact prefix once', async () => {
  const { files, original, speaker } = await open();
  expect(screen.getByText('HO B')).toBeVisible();
  expect(button(word)).toHaveProp('accessibilityLanguage', 'it-IT');
  await fireEvent(button(word), 'responderGrant', touch('onResponderGrant'));
  expect(speaker.requests.map(r => r.text)).toEqual(['acca', 'o', 'bi']);
  await fireEvent(
    button(word),
    'responderRelease',
    touch('onResponderRelease'),
  );
  expect(screen.getByText('HO BISOGNO ')).toBeVisible();
  expect(button('Spazio')).toBeDisabled();
  expect(speaker.currentRequest?.text).toBe('BISOGNO');
  await press('Cancella');
  expect(speaker.currentRequest).toBeNull();
  expect(screen.getByText('HO B')).toBeVisible();
  await press('Cancella');
  expect(screen.getByText('HO ')).toBeVisible();
  expect(files.files.current).toEqual(original);
});

test('the icon-only Start button returns home without clearing the message', async () => {
  await open();
  const home = button('Inizio');
  expect(home).toHaveProp('accessibilityLanguage', 'it-IT');
  expect(screen.queryByText('Inizio')).toBeNull();
  await fireEvent.press(home);
  expect(button('Le mie griglie')).toBeVisible();
  await press('Tastiera');
  expect(screen.getByText('HO B')).toBeVisible();
});

test('the icon-only clear button silently removes the entire message and stops reading', async () => {
  const { speaker, files, original } = await open();
  await press('Leggi');
  expect(speaker.currentRequest?.text).toBe('HO B');
  const clear = button('Cancella tutto');
  expect(clear).toHaveProp('accessibilityLanguage', 'it-IT');
  expect(screen.queryByText('Cancella tutto')).toBeNull();
  await fireEvent.press(clear);
  expect(screen.getByText('Tocca le lettere')).toBeVisible();
  expect(button('Cancella tutto')).toBeDisabled();
  expect(button('Cancella')).toBeDisabled();
  expect(button('Leggi')).toBeDisabled();
  expect(speaker.currentRequest).toBeNull();
  expect(speaker.requests).toHaveLength(4);
  await press('Inizio');
  await press('Tastiera');
  expect(screen.getByText('Tocca le lettere')).toBeVisible();
  expect(files.files.current).toEqual(original);
});

test('clear discards completion undo and rejects a pending suggestion release', async () => {
  const { speaker } = await open();
  await press(word);
  expect(screen.getByText('HO BISOGNO ')).toBeVisible();
  const stale = queued('Suggerimento DI');
  const clear = queued('Cancella tutto');
  await act(async () => {
    clear();
    stale();
  });
  expect(screen.getByText('Tocca le lettere')).toBeVisible();
  expect(button('Cancella')).toHaveProp(
    'accessibilityHint',
    'Cancella solo l’ultimo carattere.',
  );
  expect(speaker.currentRequest).toBeNull();
  expect(speaker.requests).toHaveLength(4);
  await press('A');
  await press('Cancella');
  expect(screen.getByText('Tocca le lettere')).toBeVisible();
});

test('a queued clear after leaving the keyboard preserves the session message', async () => {
  await open();
  const start = queued('Inizio');
  const clear = queued('Cancella tutto');
  await act(async () => {
    start();
    clear();
  });
  await press('Tastiera');
  expect(screen.getByText('HO B')).toBeVisible();
});

test('muting cancels echo, explicit reading and ordinary deletion remain independent', async () => {
  const { speaker } = await open();
  await press(word);
  await mute();
  expect(speaker.currentRequest).toBeNull();
  await press('Suggerimento DI');
  expect(speaker.currentRequest).toBeNull();
  await press('Leggi');
  expect(speaker.currentRequest?.text).toBe('HO BISOGNO DI ');
  await press('Cancella');
  expect(screen.getByText('HO BISOGNO DI')).toBeVisible();
  await press('L');
  await press('L');
  expect(screen.getByText('HO BISOGNO DILL')).toBeVisible();
  expect(speaker.currentRequest).toBeNull();
});

test('queued double activation and a stale release cannot insert or speak twice', async () => {
  const { speaker } = await open();
  const accept = button(word).props.onClick;
  expect(typeof accept).toBe('function');
  const activate = () =>
    accept({
      nativeEvent: {},
      currentTarget: 1,
      target: 1,
      stopPropagation() {},
    });
  await act(async () => {
    activate();
    activate();
  });
  expect(screen.getByText('HO BISOGNO ')).toBeVisible();
  await press('D');
  await act(async () => {
    activate();
    speaker.deliver();
  });
  expect(screen.getByText('HO BISOGNO D')).toBeVisible();
  expect(speaker.requests.slice(3).map(r => r.text)).toEqual(['BISOGNO', 'di']);
  expect(speaker.currentRequest?.text).toBe('di');
});

test('changing language reuses only the session text and discards prior suggestions', async () => {
  const { speaker } = await open();
  await press(word);
  await press('Inizio');
  expect(speaker.currentRequest).toBeNull();
  await press('Impostazioni');
  await press('Lingua, Italiano');
  await press('English');
  await press('Start');
  await press('Keyboard');
  expect(screen.getByText('HO BISOGNO ')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Suggestion DI' })).toBeNull();
  await press('Delete');
  expect(screen.getByText('HO BISOGNO')).toBeVisible();
});

function touch(registrationName: string) {
  return {
    nativeEvent: {
      changedTouches: [],
      identifier: 0,
      locationX: 0,
      locationY: 0,
      pageX: 0,
      pageY: 0,
      target: 0,
      timestamp: Date.now(),
      touches: [],
    },
    currentTarget: { measure: () => {} },
    dispatchConfig: { registrationName },
    persist: () => {},
    isDefaultPrevented: () => false,
    isPropagationStopped: () => false,
    preventDefault: () => {},
    stopPropagation: () => {},
  };
}

test('a held suggestion cannot change its target when the active keyboard changes', async () => {
  const files = new FakeLibraryFiles();
  files.files.current = textFile(JSON.stringify(sampleDocument()));
  files.hold();
  const speaker = new FakeSpeaker();
  await render(<App files={files} speaker={speaker} deviceLanguage="en" />);
  await press('Keyboard');
  const held = button('Suggestion I');
  await fireEvent(held, 'responderGrant', touch('onResponderGrant'));
  const release = held.props.onResponderRelease;
  await act(async () => files.resume());
  expect(button('Suggerimento IO')).toBeEnabled();
  await act(async () => {
    release(touch('onResponderRelease'));
  });
  expect(button('Leggi')).toBeDisabled();
  expect(speaker.requests).toHaveLength(0);
});

test('same-slot bounce is ignored, a later deliberate next word is accepted and undone', async () => {
  const { speaker } = await open();
  const time = jest.spyOn(Date, 'now').mockReturnValue(2000);
  try {
    await press(word);
    time.mockReturnValue(2050);
    await press('Suggerimento DI');
    expect(screen.getByText('HO BISOGNO ')).toBeVisible();
    time.mockReturnValue(2600);
    await press('Suggerimento DI');
    expect(screen.getByText('HO BISOGNO DI ')).toBeVisible();
    expect(speaker.requests.slice(3).map(r => r.text)).toEqual([
      'BISOGNO',
      'DI',
    ]);
    await press('Cancella');
    expect(screen.getByText('HO BISOGNO ')).toBeVisible();
  } finally {
    time.mockRestore();
  }
});

function queued(name: string, role: 'switch' | 'button' = 'button') {
  const click = screen.getByRole(role, { name }).props.onClick;
  return () =>
    click({
      nativeEvent: {},
      currentTarget: 1,
      target: 1,
      stopPropagation() {},
    });
}

test('Start invalidates a held release before the keyboard unmounts', async () => {
  const { speaker } = await open();
  const held = button(word);
  await fireEvent(held, 'responderGrant', touch('onResponderGrant'));
  const release = held.props.onResponderRelease;
  const start = queued('Inizio');
  await act(async () => {
    start();
    release(touch('onResponderRelease'));
  });
  await press('Tastiera');
  expect(speaker.requests).toHaveLength(3);
  expect(screen.getByText('HO B')).toBeVisible();
  await press(word);
  expect(speaker.currentRequest?.text).toBe('BISOGNO');
});

test('opposite edits renew the row, reject its old callback and allow exactly one new activation', async () => {
  const { speaker } = await open();
  const old = queued(word);
  const type = queued('A');
  const erase = queued('Cancella');
  await act(async () => {
    type();
    erase();
    old();
  });
  await act(async () => {
    old();
  });
  expect(screen.getByText('HO B')).toBeVisible();
  expect(speaker.requests).toHaveLength(4);
  const fresh = queued(word);
  await act(async () => {
    fresh();
    fresh();
  });
  expect(speaker.requests.slice(4).map(r => r.text)).toEqual(['BISOGNO']);
  expect(screen.getByText('HO BISOGNO ')).toBeVisible();
  await press('Cancella');
  expect(screen.getByText('HO B')).toBeVisible();
});

test('long suggestions wrap in a stable narrow slot and retain their full label and exact undo', async () => {
  const files = new FakeLibraryFiles();
  const doc = sampleDocument();
  files.files.current = textFile(
    JSON.stringify({ ...doc, settings: { ...doc.settings, language: 'de' } }),
  );
  const speaker = new FakeSpeaker();
  await render(<App files={files} speaker={speaker} />);
  await press('Tastatur');
  for (const letter of 'NATURW') await press(letter);
  const first = 'NATURWISSENSCHAFTEN';
  expect(screen.getByText(first)).not.toHaveProp('numberOfLines', 1);
  const row = screen.getByTestId('keyboard-suggestions');
  await fireEvent.layout(row, { width: 186, height: 66 });
  const visible = () => screen.getAllByRole('button', { name: /^Vorschlag / });
  expect(visible()).toHaveLength(1);
  await press('Vorschlag ' + first);
  expect(screen.getByLabelText(first + ' ')).toBeVisible();
  expect(speaker.currentRequest?.text).toBe(first);
  expect(visible()).toHaveLength(1);
  await press('Löschen');
  expect(screen.getByLabelText('NATURW')).toBeVisible();
  await fireEvent.layout(row, { width: 409, height: 66 });
  expect(visible()).toHaveLength(2);
  await fireEvent.layout(row, { width: 680, height: 66 });
  expect(visible()).toHaveLength(3);
  for (const c of [
    'Löschen',
    'Löschen',
    'Löschen',
    'Löschen',
    'Löschen',
    'Löschen',
    ...'FUSSB',
  ])
    await press(c);
  await press('Vorschlag FUSSBALL');
  expect(button('Vorschlag SPIELEN')).toBeEnabled();
  await press('Löschen');
  expect(screen.getByLabelText('FUSSB')).toBeVisible();
});

test('system Back also wins over a queued accessible click', async () => {
  const handlers = jest.spyOn(BackHandler, 'addEventListener');
  try {
    const { speaker } = await open();
    const back = handlers.mock.calls.at(-1)![1];
    const accept = queued(word);
    await act(async () => {
      expect(back({} as Parameters<typeof back>[0])).toBe(true);
      accept();
    });
    await press('Tastiera');
    expect(screen.getByText('HO B')).toBeVisible();
    expect(speaker.requests).toHaveLength(3);
  } finally {
    handlers.mockRestore();
  }
});

test('a refused exit during a settings write leaves the current row usable', async () => {
  const { files, speaker } = await open();
  const exit = queued('Inizio');
  files.hold();
  try {
    await mute();
    expect(button('Inizio')).toBeDisabled();
    await act(async () => {
      exit();
    });
    await press(word);
    expect(screen.getByText('HO BISOGNO ')).toBeVisible();
    expect(speaker.requests).toHaveLength(3);
  } finally {
    await act(async () => files.resume());
  }
});

test('a release held across an interruption is obsolete after returning', async () => {
  const state = jest.mocked(AppState.addEventListener).mockClear();
  try {
    const { speaker } = await open();
    const change = state.mock.calls.find(([type]) => type === 'change')![1] as (
      value: string,
    ) => void;
    const accept = queued(word);
    await act(async () => {
      change('background');
      change('active');
      accept();
    });
    expect(screen.getByText('HO B')).toBeVisible();
    expect(speaker.requests).toHaveLength(3);
    await press(word);
    expect(speaker.currentRequest?.text).toBe('BISOGNO');
  } finally {
    state.mockClear();
  }
});

test('a key with no room for the measured lines has no accessible action', async () => {
  const { speaker } = await open();
  const old = queued(word);
  const strip = screen.getByTestId('keyboard-suggestions');
  await fireEvent.layout(strip, { width: 70, height: 48 });
  expect(
    screen.queryAllByRole('button', { name: /Suggerimento / }),
  ).toHaveLength(0);
  await act(async () => {
    old();
  });
  expect(speaker.requests).toHaveLength(3);
  await fireEvent.layout(strip, { width: 186, height: 66 });
  await press(word);
  expect(speaker.currentRequest?.text).toBe('BISOGNO');
});

describe.each(['alphabetical', 'qwerty'])('%s keyboard visit', layout => {
  test.each(['L', 'Spazio', 'Cancella', 'Leggi', 'Audio lettere'])(
    'Back revokes a held %s before unmount without changing the next visit',
    async name => {
      const handlers = jest.spyOn(BackHandler, 'addEventListener');
      try {
        const { speaker, files, original } = await open(layout);
        const held = screen.getByRole(
          name === 'Audio lettere' ? 'switch' : 'button',
          { name },
        );
        await fireEvent(held, 'responderGrant', touch('onResponderGrant'));
        const release = held.props.onResponderRelease;
        const back = handlers.mock.calls.at(-1)![1];
        await act(async () => {
          expect(back({} as Parameters<typeof back>[0])).toBe(true);
          release(touch('onResponderRelease'));
        });
        await press('Tastiera');
        expect(screen.getByLabelText('HO B').props.children).toBe('HO B');
        expect(files.files.current).toEqual(original);
        expect(speaker.requests).toHaveLength(3);
        await press(word);
        await press('Cancella');
        expect(screen.getByLabelText('HO B').props.children).toBe('HO B');
        expect(speaker.requests.slice(3).map(r => r.text)).toEqual(['BISOGNO']);
      } finally {
        handlers.mockRestore();
      }
    },
  );

  test('queued accessible actions lose authority at Start', async () => {
    const { speaker, files, original } = await open(layout);
    const old = [
      'Inizio',
      'L',
      'Leggi',
      word,
      'Altre lettere',
      'Cancella tutto',
    ].map(name => queued(name));
    old.push(queued('Audio lettere', 'switch'));
    await act(async () => old.forEach(click => click()));
    await press('Tastiera');
    expect(screen.getByLabelText('HO B').props.children).toBe('HO B');
    expect(files.files.current).toEqual(original);
    expect(speaker.requests).toHaveLength(3);
    const type = queued('L');
    await act(async () => {
      old.forEach(click => click());
      type();
      type();
    });
    expect(screen.getByLabelText('HO BLL')).toBeVisible();
    expect(speaker.requests.slice(3).map(r => r.text)).toEqual([
      'elle',
      'elle',
    ]);
  });

  test('a refused exit still permits a valid release while muted', async () => {
    const { files, speaker } = await open(layout);
    const start = queued('Inizio');
    files.hold();
    try {
      await mute();
      const held = button('L');
      await fireEvent(held, 'responderGrant', touch('onResponderGrant'));
      const release = held.props.onResponderRelease;
      await act(async () => {
        start();
        release(touch('onResponderRelease'));
      });
      expect(screen.getByLabelText('HO BL')).toBeVisible();
      expect(speaker.requests).toHaveLength(3);
    } finally {
      await act(async () => files.resume());
    }
  });
});

test.each(['alphabetical', 'qwerty'])(
  '%s refuses a held key and queued panel change across an app interruption',
  async layout => {
    const state = jest.mocked(AppState.addEventListener).mockClear();
    try {
      const { speaker } = await open(layout);
      const change = state.mock.calls.find(
        ([type]) => type === 'change',
      )![1] as (value: string) => void;
      const held = button('L');
      await fireEvent(held, 'responderGrant', touch('onResponderGrant'));
      const release = held.props.onResponderRelease;
      const more = queued('Altre lettere');
      await act(async () => {
        change('background');
        change('active');
        release(touch('onResponderRelease'));
        more();
      });
      expect(screen.getByText('HO B')).toBeVisible();
      expect(button('L')).toBeEnabled();
      expect(speaker.requests).toHaveLength(3);
      await press('L');
      expect(screen.getByText('HO BL')).toBeVisible();
    } finally {
      state.mockClear();
    }
  },
);
