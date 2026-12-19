import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { App } from '../src/app/App';
import { keyboards } from '../src/communicate/keyboards';
import { catalogs } from '../src/i18n';
import { languages, locales } from '../src/preferences';
import {
  FakeLibraryFiles,
  textFile,
} from '../src/library/testing/FakeLibraryFiles';
import { sampleDocument } from '../src/library/testing/fixtures';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';
import { parseDocumentText } from '../src/library/validation';

const button = (name: string) => screen.getByRole('button', { name });
const press = async (name: string) => fireEvent.press(button(name));
const panel = (title: string) =>
  screen.getByRole('button', { name: new RegExp(`^${title}, `) });
/** Opens Settings with the language and voice lists expanded. */
async function openSettings() {
  await press('Impostazioni');
  await fireEvent.press(panel('Lingua'));
  await fireEvent.press(panel('Voce'));
}
const legacy = JSON.stringify(
  { schemaVersion: 1, grids: sampleDocument().grids, images: [] },
  null,
  2,
);
function existing() {
  const files = new FakeLibraryFiles();
  files.files.current = textFile(legacy);
  return files;
}
test('v1 migrates in memory with the original Italian voice behavior', () => {
  expect(parseDocumentText(legacy)).toMatchObject({
    state: 'VALID',
    document: {
      schemaVersion: 3,
      settings: {
        language: 'it',
        voice: 'automatic',
        keyboardAudioEnabled: true,
      },
      grids: sampleDocument().grids,
    },
  });
});
test('three destinations, no app title, atomic settings save with original backup, restart and Spanish cards', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  const view = await render(
    <App files={files} speaker={speaker} deviceLanguage="fr-CA" />,
  );
  await screen.findByText('Le mie griglie');
  expect(screen.queryByText('VoxTacta')).toBeNull();
  expect(screen.getAllByRole('button')).toHaveLength(3);
  await openSettings();
  expect(files.files.current).toEqual(textFile(legacy));
  await press('Español');
  await screen.findByText('Ajustes');
  expect(files.files.recovery).toEqual(textFile(legacy));
  await press('Leo');
  await waitFor(() => expect(button('Leo')).toBeSelected());
  expect(speaker.requests).toEqual([]);
  await view.unmount();
  files.restart();
  await render(<App files={files} speaker={speaker} />);
  await screen.findByText('Teclado');
  await press('Teclado');
  expect(button('Ñ')).toHaveProp('accessibilityLanguage', 'es-ES');
  await press('Ñ');
  expect(speaker.requests[0]).toMatchObject({
    text: 'eñe',
    language: 'es-ES',
    voice: 'id:m',
  });
  await press('Inicio');
  await press('Mis tableros');
  await fireEvent.press(screen.getByRole('button', { name: /^Casa,/ }));
  await fireEvent.layout(screen.getByTestId('communication-grid'), {
    width: 1200,
    height: 800,
  });
  await press('Sì');
  expect(speaker.requests[1]).toMatchObject({
    text: 'Sì',
    language: 'es-ES',
    voice: 'id:m',
  });
});
test('rapid repeated letters, extras, mute stops only echo, Read works while muted and text is session only', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  const view = await render(<App files={files} speaker={speaker} />);
  await press('Tastiera');
  expect(button('Leggi')).toBeDisabled();
  await press('L');
  await press('L');
  expect(speaker.requests.map(r => r.text)).toEqual(['elle', 'elle']);
  await press('Altre lettere');
  await press('È');
  expect(screen.getByText('LLÈ')).toBeVisible();
  await fireEvent.press(screen.getByRole('switch', { name: 'Audio lettere' }));
  expect(speaker.currentRequest).toBeNull();
  await press('A');
  await press('Leggi');
  expect(speaker.requests.map(r => r.text)).toEqual([
    'elle',
    'elle',
    'e con accento grave',
    'LLÈA',
  ]);
  await press('B');
  expect(speaker.currentRequest).toBeNull();
  await view.unmount();
  files.restart();
  await render(<App files={files} speaker={speaker} />);
  await press('Tastiera');
  expect(button('Leggi')).toBeDisabled();
  await press('A');
  expect(speaker.requests).toHaveLength(4);
});
test('no automatic speech until durable preferences are known', async () => {
  const files = existing();
  files.hold();
  const speaker = new FakeSpeaker();
  await render(<App files={files} speaker={speaker} />);
  await press('Tastiera');
  await press('B');
  expect(screen.getAllByText('B')).toHaveLength(2);
  expect(speaker.requests).toHaveLength(0);
  await act(async () => files.resume());
  await press('B');
  expect(speaker.requests.map(r => r.text)).toEqual(['bi']);
});

test.each([
  [
    'it-IT',
    'Tastiera',
    'Sì',
    'ABCDEFGHILMNOPQRSTUVZ',
    'Altre lettere',
    'JKWXYÀÈÉÌÒÙ',
  ],
  ['en-GB', 'Keyboard', 'Yes', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '', ''],
  [
    'es-MX',
    'Teclado',
    'Sí',
    'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ',
    'Más letras',
    'ÁÉÍÓÚÜ',
  ],
  [
    'fr-CA',
    'Clavier',
    'Oui',
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    'Autres lettres',
    'ÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ',
  ],
  [
    'de-AT',
    'Tastatur',
    'Ja',
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    'Weitere Buchstaben',
    'ÄÖÜß',
  ],
  [
    'nl-NL',
    'Tastiera',
    'Sì',
    'ABCDEFGHILMNOPQRSTUVZ',
    'Altre lettere',
    'JKWXYÀÈÉÌÒÙ',
  ],
])(
  'first launch %s has the requested keyboard, localized starter and all letters',
  async (tag, keyboard, yes, letters, more, extras) => {
    const files = new FakeLibraryFiles();
    const speaker = new FakeSpeaker();
    await render(<App files={files} speaker={speaker} deviceLanguage={tag} />);
    await press(keyboard);
    expect(files.files.current.kind).toBe('text');
    if (files.files.current.kind === 'text') {
      const parsed = parseDocumentText(files.files.current.text);
      expect(parsed.state).toBe('VALID');
      if (parsed.state === 'VALID')
        expect(parsed.document.grids[0].cards[0].label).toBe(yes);
    }
    const alphabet = () =>
      screen
        .getAllByRole('button', { name: /^.$/ })
        .map(item => item.props.accessibilityLabel)
        .join('');
    expect(alphabet()).toEqual(letters);
    if (extras) {
      await press(more);
      expect(alphabet()).toEqual(extras);
      await press(extras.at(-1)!);
      expect(alphabet()).toEqual(letters);
      expect(speaker.requests).toHaveLength(1);
      expect(speaker.requests[0].text.length).toBeGreaterThan(1);
    }
  },
);
test.each(Object.entries(keyboards))(
  'the %s keyboard has exactly one nonempty spoken name per key in both panels',
  (_, { main, extra, names }) => {
    const letters = Array.from(main + extra);
    expect(Object.keys(names).sort()).toEqual(letters.sort());
    letters.forEach(letter => expect(names[letter]).toMatch(/\S/));
  },
);

test('failed save keeps the chosen language unchanged. Fallback does not overwrite preference', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  await render(<App files={files} speaker={speaker} />);
  await openSettings();
  files.planWrite('current', { result: 'failed' });
  await press('Deutsch');
  expect(button('Italiano')).toBeSelected();
  expect(screen.getByText(/Non è stato possibile salvare/)).toBeVisible();
  speaker.status = 'fallback';
  await press('Eva');
  expect(await screen.findByText(/un’altra voce italiana/)).toBeVisible();
  expect(button('Eva')).toBeSelected();
  await press('Inizio');
  await press('Tastiera');
  await press('B');
  expect(speaker.currentRequest).toMatchObject({
    voice: 'id:f',
    language: 'it-IT',
    text: 'bi',
  });
  expect(speaker.requests).toHaveLength(1);
});

test('a failed mute save warns and keeps letters quiet until re-enabled in this session', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  await render(<App files={files} speaker={speaker} />);
  await press('Tastiera');
  files.planWrite('current', { result: 'failed' });
  const audio = () => screen.getByRole('switch', { name: 'Audio lettere' });
  await fireEvent.press(audio());
  expect(screen.getByText(/Non è stato possibile salvare/)).toBeVisible();
  await press('B');
  expect(speaker.requests).toHaveLength(0);
  await press('Leggi');
  expect(speaker.requests.map(r => r.text)).toEqual(['B']);
  await press('Inizio');
  await press('Tastiera');
  await press('C');
  expect(speaker.requests).toHaveLength(1);
  await fireEvent.press(audio());
  await press('B');
  expect(speaker.requests.map(r => r.text)).toEqual(['B', 'bi']);
});

async function startFallback(speaker: FakeSpeaker) {
  speaker.queueEvent({
    type: 'started',
    requestId: speaker.currentRequest!.id,
    voiceFallback: true,
  });
  await act(() => speaker.deliver());
}

// Simulate a message wrapping beyond the visible area without assuming
// that the renderer measures text.
async function wrapFeedback(text: string) {
  await fireEvent(screen.getByText(text), 'textLayout', {
    nativeEvent: { lines: [0, 60, 120].map(y => ({ y, height: 60 })) },
  });
}

test.each(languages)(
  '%s: a failed mute stays visible alongside Read results without repeated announcements',
  async language => {
    const files = existing();
    const doc = sampleDocument();
    files.files.current = textFile(
      JSON.stringify({
        ...doc,
        settings: { ...doc.settings, language, voice: 'id:m' },
      }),
    );
    const speaker = new FakeSpeaker();
    const t = catalogs[language];
    const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);
    announce.mockClear();
    await render(<App files={files} speaker={speaker} />);
    await press(t.keyboard);
    files.planWrite('current', { result: 'failed' });
    await fireEvent.press(screen.getByRole('switch'));
    await press('V');
    expect(speaker.requests).toHaveLength(0);
    await press(t.read);
    await startFallback(speaker);
    expect(screen.getByText(t.saveFailed)).toBeVisible();
    expect(screen.getByText(t.voiceFallback)).toBeVisible();
    await wrapFeedback(t.saveFailed);
    await wrapFeedback(t.voiceFallback);
    expect(screen.getByText(`${t.saveFailedTitle} ↓`)).toBeVisible();
    expect(screen.getByText(`${t.voiceFallbackTitle} ↓`)).toBeVisible();
    expect(screen.getByRole('text', { name: t.voiceFallback })).toHaveProp(
      'accessibilityLanguage',
      locales[language],
    );
    await press(t.read);
    speaker.fail('voiceUnavailable');
    await act(() => speaker.deliver());
    await wrapFeedback(t.speechErrorNoVoice);
    expect(screen.queryByText(t.voiceFallback)).toBeNull();
    expect(screen.queryByText(`${t.voiceFallbackTitle} ↓`)).toBeNull();
    expect(screen.getByText(`${t.speechErrorNoVoiceTitle} ↓`)).toBeVisible();
    expect(screen.getByRole('alert', { name: t.saveFailed })).toBeVisible();
    expect(
      screen.getByRole('alert', { name: t.speechErrorNoVoice }),
    ).toBeVisible();
    await press(t.read);
    speaker.start();
    await act(() => speaker.deliver());
    expect(screen.queryByText(t.speechErrorNoVoice)).toBeNull();
    expect(screen.getByText(t.saveFailed)).toBeVisible();
    expect(announce.mock.calls).toEqual([
      [t.saveFailed],
      [t.speechErrorNoVoice],
    ]);
  },
);

test('Read reports a missing voice even when settings cannot be loaded', async () => {
  const files = existing();
  files.files.current = textFile('{');
  const speaker = new FakeSpeaker();
  await render(<App files={files} speaker={speaker} />);
  await press('Tastiera');
  await press('V');
  await press('Leggi');
  speaker.fail('voiceUnavailable');
  await act(() => speaker.deliver());
  expect(screen.getByText(catalogs.it.settingsUnavailable)).toBeVisible();
  expect(screen.getByText(catalogs.it.speechErrorNoVoice)).toBeVisible();
});

// Jest can check the reserved space. Fixed-coordinate hits require native layout.
test.each(['keyboard', 'grid'])(
  '%s keeps its feedback space across repeated input and voice recovery',
  async surface => {
    const speaker = new FakeSpeaker();
    await render(<App files={existing()} speaker={speaker} />);
    await openSettings();
    await press('Leo');
    await press('Inizio');
    const keyboard = surface === 'keyboard';
    await press(keyboard ? 'Tastiera' : 'Le mie griglie');
    if (!keyboard) {
      await fireEvent.press(screen.getByRole('button', { name: /^Casa,/ }));
      await fireEvent.layout(screen.getByTestId('communication-grid'), {
        width: 1000,
        height: 600,
      });
    }
    const region = () => screen.getByTestId('communication-feedback');
    const height = () => StyleSheet.flatten(region().props.style).height;
    const before = height();
    expect(before).toBeGreaterThan(0);
    await press(keyboard ? 'V' : 'Sì');
    await startFallback(speaker);
    const notice = catalogs.it.voiceFallback;
    expect(region()).toContainElement(screen.getByText(notice));
    expect(height()).toBe(before);
    await press(keyboard ? 'V' : 'No');
    speaker.start();
    speaker.queueEvent({
      type: 'started',
      requestId: speaker.requests[0].id,
      voiceFallback: true,
    });
    await act(() => speaker.deliver());
    expect(screen.queryByText(notice)).toBeNull();
    expect(height()).toBe(before);
    expect(speaker.requests.map(r => r.text)).toEqual(
      keyboard ? ['vu', 'vu'] : ['Sì', 'No'],
    );
    if (keyboard) expect(screen.getByText('VV')).toBeVisible();
  },
);

const namedVoice = {
  identifier: 'local.it.1',
  name: 'Elio',
  gender: 'unspecified',
  quality: 'default',
} as const;

test('preview is explicit and independent of selecting a named voice, which survives restart', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  speaker.voices = [namedVoice];
  const view = await render(<App files={files} speaker={speaker} />);
  await openSettings();
  expect(screen.queryByRole('button', { name: 'Maschile' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Elio' })).not.toBeSelected();
  expect(speaker.requests).toEqual([]);
  await press('Ascolta Elio');
  expect(speaker.currentRequest).toMatchObject({
    language: 'it-IT',
    voice: 'id:local.it.1',
    preview: true,
    text: catalogs.it.voiceSample,
  });
  expect(button('Automatica')).toBeSelected();
  expect(files.files.current).toEqual(textFile(legacy));
  await press('Ferma Elio');
  expect(speaker.currentRequest).toBeNull();
  await press('Elio');
  expect(button('Elio')).toBeSelected();
  expect(speaker.requests).toHaveLength(1);
  expect(files.files.recovery).toEqual(textFile(legacy));
  await view.unmount();
  files.restart();
  await render(<App files={files} speaker={speaker} />);
  await openSettings();
  expect(button('Elio')).toBeSelected();
  await press('Inizio');
  await press('Tastiera');
  await press('V');
  await press('Leggi');
  expect(speaker.requests.slice(1).map(r => [r.voice, r.text])).toEqual([
    ['id:local.it.1', 'vu'],
    ['id:local.it.1', 'V'],
  ]);
  await press('Inizio');
  await press('Le mie griglie');
  await fireEvent.press(screen.getByRole('button', { name: /^Casa,/ }));
  await fireEvent.layout(screen.getByTestId('communication-grid'), {
    width: 1200,
    height: 800,
  });
  await press('Sì');
  expect(speaker.currentRequest).toMatchObject({
    language: 'it-IT',
    voice: 'id:local.it.1',
    text: 'Sì',
  });
});

test('preview stops on change or exit. A late start does not restart it or save anything', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  speaker.voices = [namedVoice];
  await render(<App files={files} speaker={speaker} />);
  await openSettings();
  await press('Ascolta Elio');
  speaker.start();
  await press('Elio');
  await act(() => speaker.deliver());
  expect(speaker.currentRequest).toBeNull();
  expect(button('Elio')).toBeSelected();
  await press('Ascolta Elio');
  await press('Inizio');
  expect(speaker.cancels).toHaveLength(2);
  expect(speaker.currentRequest).toBeNull();
  expect(speaker.requests).toHaveLength(2);
});

test('voice choices offer only automatic and named voices with a preview for each', async () => {
  const speaker = new FakeSpeaker();
  await render(<App files={existing()} speaker={speaker} />);
  await openSettings();
  expect(button('Automatica')).toBeSelected();
  expect(button('Eva')).toBeEnabled();
  expect(button('Leo')).toBeEnabled();
  expect(screen.getAllByRole('button', { name: /^Ascolta / })).toHaveLength(3);
  expect(screen.queryByText(/Maschile|Femminile/)).toBeNull();
  expect(speaker.requests).toEqual([]);
});

test('a single voice has no pitch switch or pitch instructions', async () => {
  const speaker = new FakeSpeaker();
  speaker.voices = [namedVoice];
  await render(<App files={existing()} speaker={speaker} />);
  await openSettings();
  expect(button('Ascolta Elio')).toBeEnabled();
  expect(screen.queryByText('Tono più grave')).toBeNull();
  expect(screen.queryByText('Abbassa il tono della stessa voce.')).toBeNull();
});

test.each([
  ['male', 'Automatica', 'automatic'],
  ['female', 'Automatica', 'automatic'],
  ['id:f', 'Eva', 'id:f'],
])(
  'saved %s uses the visible choice at normal pitch without rewriting the library',
  async (voice, label, effective) => {
    const doc = sampleDocument();
    const files = existing();
    const original = textFile(
      JSON.stringify({
        ...doc,
        settings: { ...doc.settings, voice, lowerPitch: true },
      }),
    );
    files.files.current = original;
    const speaker = Object.assign(new FakeSpeaker(), { prepare: jest.fn() });
    const status = jest.spyOn(speaker, 'voiceStatus');
    await render(<App files={files} speaker={speaker} />);
    await openSettings();
    expect(button(label)).toBeSelected();
    expect(screen.queryByText(/Maschile|Femminile|Voce salvata/)).toBeNull();
    const options = { language: 'it-IT', voice: effective };
    expect(speaker.prepare).toHaveBeenCalledWith(options);
    expect(status).toHaveBeenCalledWith(options);
    expect(speaker.requests).toEqual([]);
    await press(`Ascolta ${label}`);
    await press('Inizio');
    await press('Tastiera');
    await press('A');
    await press('Leggi');
    await press('Inizio');
    await press('Le mie griglie');
    await fireEvent.press(screen.getByRole('button', { name: /^Casa,/ }));
    await fireEvent.layout(screen.getByTestId('communication-grid'), {
      width: 1200,
      height: 800,
    });
    await press('Sì');
    expect(speaker.requests.map(r => r.text)).toEqual([
      catalogs.it.voiceSample,
      'a',
      'A',
      'Sì',
    ]);
    for (const request of speaker.requests) {
      expect(request).toMatchObject(options);
      expect(request).not.toHaveProperty('lowerPitch', true);
    }
    expect(files.files.current).toEqual(original);
  },
);

test('an explicit voice change clears the old pitch setting and preserves recovery', async () => {
  const doc = sampleDocument();
  const files = existing();
  const original = textFile(
    JSON.stringify({
      ...doc,
      settings: { ...doc.settings, voice: 'female', lowerPitch: true },
    }),
  );
  files.files.current = original;
  const speaker = new FakeSpeaker();
  await render(<App files={files} speaker={speaker} />);
  await openSettings();
  await press('Leo');
  expect(button('Leo')).toBeSelected();
  expect(files.files.recovery).toEqual(original);
  const saved = files.files.current;
  expect(saved.kind === 'text' && parseDocumentText(saved.text)).toMatchObject({
    state: 'VALID',
    document: { settings: { voice: 'id:m', lowerPitch: false } },
  });
  expect(speaker.requests).toEqual([]);
});

test('a late voice list cannot replace the current language, and unknown inventory can be retried', async () => {
  const speaker = new FakeSpeaker();
  let deliver!: (voices: typeof speaker.voices) => void;
  const old = new Promise<typeof speaker.voices>(resolve => {
    deliver = resolve;
  });
  const list = jest
    .spyOn(speaker, 'listVoices')
    .mockReturnValueOnce(old)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce([
      { ...namedVoice, identifier: 'local.en.1', name: 'Alex' },
    ]);
  await render(<App files={existing()} speaker={speaker} />);
  await openSettings();
  await press('English');
  expect(screen.getByText(catalogs.en.voiceListError)).toBeVisible();
  expect(screen.queryByText(catalogs.en.speechErrorNoVoice)).toBeNull();
  await press(catalogs.en.retry);
  await act(async () => {
    deliver([namedVoice]);
    await old;
  });
  expect(screen.queryByText('Elio')).toBeNull();
  expect(list.mock.calls.map(call => call[0])).toEqual([
    'it-IT',
    'en-US',
    'en-US',
  ]);
  await press('Listen Alex');
  expect(speaker.currentRequest).toMatchObject({
    language: 'en-US',
    text: catalogs.en.voiceSample,
    voice: 'id:local.en.1',
  });
  await press('Italiano');
  expect(speaker.currentRequest).toBeNull();
});

test('same-name voices stay distinct, a failed preview or save never selects another voice', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  speaker.voices = [
    namedVoice,
    { ...namedVoice, identifier: 'local.it.2' },
    { ...namedVoice, identifier: 'local.it.3', quality: 'enhanced' },
  ];
  await render(<App files={files} speaker={speaker} />);
  await openSettings();
  await press('Ascolta Elio (2)');
  expect(speaker.currentRequest?.voice).toBe('id:local.it.2');
  speaker.fail('voiceUnavailable');
  await act(() => speaker.deliver());
  expect(screen.getByText(catalogs.it.previewUnavailable)).toBeVisible();
  await press('Ascolta Elio · Qualità avanzata');
  expect(screen.queryByText(catalogs.it.previewUnavailable)).toBeNull();
  expect(speaker.currentRequest?.voice).toBe('id:local.it.3');
  files.planWrite('current', { result: 'failed' });
  await press('Elio');
  expect(button('Automatica')).toBeSelected();
  expect(files.files.current).toEqual(textFile(legacy));
});

test('missing named voice falls back without forgetting the selection and returns on a fresh visit', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  speaker.voices = [namedVoice];
  await render(<App files={files} speaker={speaker} />);
  await openSettings();
  await press('Elio');
  await press('Inizio');
  const saved = files.files.current;
  speaker.voices = [
    { ...namedVoice, name: 'Eva', gender: 'female', identifier: 'local.it.2' },
  ];
  speaker.status = 'fallback';
  await openSettings();
  expect(button('Voce salvata')).toBeSelected();
  expect(button('Ascolta Voce salvata')).toBeDisabled();
  expect(screen.getByText(catalogs.it.voiceFallback)).toBeVisible();
  await press('Inizio');
  speaker.voices = [namedVoice];
  speaker.status = 'available';
  await openSettings();
  expect(button('Elio')).toBeSelected();
  expect(screen.queryByText(catalogs.it.voiceFallback)).toBeNull();
  expect(files.files.current).toEqual(saved);
  expect(speaker.requests).toEqual([]);
});

test('language and voice start collapsed and name their current values', async () => {
  const speaker = new FakeSpeaker();
  speaker.voices = [namedVoice];
  await render(<App files={existing()} speaker={speaker} />);
  await press('Impostazioni');
  expect(button('Lingua, Italiano')).toBeCollapsed();
  expect(button('Voce, Automatica')).toBeCollapsed();
  expect(screen.queryByRole('button', { name: 'Deutsch' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Ascolta Elio' })).toBeNull();
  expect(button('Alfabetica')).toBeSelected();
  expect(button('La storia di VoxTacta')).toBeEnabled();
  await fireEvent.press(panel('Voce'));
  await press('Elio');
  expect(button('Voce, Elio')).toBeExpanded();
  expect(button('Elio')).toBeSelected();
  expect(speaker.requests).toEqual([]);
});

test('the language panel stays open across a language change and follows it', async () => {
  await render(<App files={existing()} speaker={new FakeSpeaker()} />);
  await press('Impostazioni');
  await fireEvent.press(panel('Lingua'));
  expect(button('Lingua, Italiano')).toBeExpanded();
  await press('Deutsch');
  expect(
    await screen.findByRole('button', { name: 'Sprache, Deutsch' }),
  ).toBeExpanded();
  expect(button('Deutsch')).toBeSelected();
  expect(button('Stimme, Automatisch')).toBeCollapsed();
  await fireEvent.press(panel('Sprache'));
  expect(screen.queryByRole('button', { name: 'Italiano' })).toBeNull();
});

test('closing the voice panel ends a preview without replay', async () => {
  const speaker = new FakeSpeaker();
  speaker.voices = [namedVoice];
  await render(<App files={existing()} speaker={speaker} />);
  await press('Impostazioni');
  await fireEvent.press(panel('Voce'));
  await press('Ascolta Elio');
  speaker.start();
  await act(() => speaker.deliver());
  expect(speaker.currentRequest).not.toBeNull();
  await fireEvent.press(panel('Voce'));
  expect(speaker.currentRequest).toBeNull();
  expect(speaker.cancels).toHaveLength(1);
  expect(screen.queryByRole('button', { name: /^Ascolta / })).toBeNull();
  await fireEvent.press(panel('Voce'));
  expect(button('Ascolta Elio')).toBeEnabled();
  expect(speaker.requests).toHaveLength(1);
});

test('voice warnings and the list retry stay visible while the panel is closed', async () => {
  const files = existing();
  const speaker = new FakeSpeaker();
  speaker.voices = [namedVoice];
  await render(<App files={files} speaker={speaker} />);
  await press('Impostazioni');
  await fireEvent.press(panel('Voce'));
  await press('Elio');
  await press('Inizio');
  speaker.voices = [];
  speaker.status = 'fallback';
  await press('Impostazioni');
  expect(button('Voce, Voce salvata')).toBeCollapsed();
  expect(screen.getByText(catalogs.it.voiceFallback)).toBeVisible();
  await press('Inizio');
  speaker.status = 'missing';
  jest.spyOn(speaker, 'listVoices').mockResolvedValueOnce(null);
  await press('Impostazioni');
  expect(button('Voce, Voce salvata')).toBeCollapsed();
  expect(screen.getByText(catalogs.it.speechErrorNoVoice)).toBeVisible();
  expect(screen.getByText(catalogs.it.voiceListError)).toBeVisible();
  expect(button('Riprova')).toBeEnabled();
});
