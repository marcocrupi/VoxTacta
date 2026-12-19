import { fireEvent, render, screen } from '@testing-library/react-native';
import { App } from '../src/app/App';
import { catalogs } from '../src/i18n';
import {
  FakeLibraryFiles,
  textFile,
} from '../src/library/testing/FakeLibraryFiles';
import { sampleDocument } from '../src/library/testing/fixtures';
import { locales, type Language } from '../src/preferences';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';

const press = (name: string) =>
  fireEvent.press(screen.getByRole('button', { name }));
const toggle = () =>
  screen.getByRole('switch', { name: 'Suggerimenti personalizzati' });
const suggestion = () =>
  screen.queryByRole('button', { name: 'Suggerimento ZEFULI' });
const clear = async () => {
  for (let i = 0; i < 6; i++) await press('Cancella');
};
async function setup(language: Language = 'it', device: Language = 'it') {
  const files = new FakeLibraryFiles();
  const doc = sampleDocument();
  const original = textFile(
    JSON.stringify({ ...doc, settings: { ...doc.settings, language } }),
  );
  files.files.current = original;
  const speaker = new FakeSpeaker();
  let saved = '';
  const adaptive = {
    readAdaptive: async () =>
      saved ? { status: 'text', text: saved } : { status: 'missing' },
    writeAdaptive: jest.fn(async (text: string) => {
      saved = text;
      return { status: 'written' };
    }),
  };
  const mount = () =>
    render(
      <App
        files={files}
        speaker={speaker}
        adaptive={adaptive}
        deviceLanguage={locales[device]}
      />,
    );
  const view = await mount();
  return {
    files,
    original,
    speaker,
    adaptive,
    mount,
    view,
    saved: () => saved,
  };
}
// Nothing written yet means nothing learned.
const learned = (text: string) => (text ? JSON.parse(text).models : {});
async function compose() {
  for (const key of 'ZEFULI') await press(key);
}

async function openWithLearning(language: Language, device: Language) {
  const fixture = await setup(language, device);
  const ready = catalogs[language];
  await press(ready.settings);
  // Learning is on by default (PO): no consent write is needed.
  expect(screen.getByRole('switch', { name: ready.personalized })).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: true }),
  );
  await press(ready.start);
  await press(ready.keyboard);
  async function interruptSave(applied: boolean) {
    fixture.files.planWrite('current', { result: 'unknown', applied });
    fixture.files.nextReadFails = true;
    await fireEvent.press(
      screen.getByRole('switch', { name: ready.keyboardAudio }),
    );
  }
  return { ...fixture, ready, fallback: catalogs[device], interruptSave };
}

test.each([
  { language: 'en', device: 'it', applied: false, replace: true },
  { language: 'en', device: 'it', applied: true, replace: false },
  { language: 'it', device: 'en', applied: true, replace: true },
  { language: 'it', device: 'it', applied: false, replace: false },
] as const)(
  'edits during $device recovery stay ineligible after $language returns (write applied: $applied)',
  async ({ language, device, applied, replace }) => {
    const { files, speaker, adaptive, saved, ready, fallback, interruptSave } =
      await openWithLearning(language, device);
    await press('L');
    await interruptSave(applied);

    if (replace) await press(fallback.backspace);
    for (const key of replace ? 'LUNA' : 'UNA') await press(key);
    await press(fallback.read);
    expect(speaker.currentRequest).toMatchObject({
      text: 'LUNA',
      language: locales[device],
    });
    expect(learned(saved())).toEqual({});
    await press(fallback.start);
    await press(fallback.settings);
    files.nextReadFails = true;
    await press(fallback.retry);
    await press(fallback.retry);
    await press(ready.start);
    await press(ready.keyboard);
    expect(screen.getByText('LUNA')).toBeVisible();
    await press(ready.read);
    expect(speaker.currentRequest).toMatchObject({
      text: 'LUNA',
      language: locales[language],
    });
    expect(learned(saved())).toEqual({});
    await press('R');
    await press(ready.read);
    expect(speaker.currentRequest?.text).toBe('LUNAR');
    expect(learned(saved())).toEqual({});
    expect(adaptive.writeAdaptive).not.toHaveBeenCalled();

    for (let i = 0; i < 5; i++) await press(ready.backspace);
    for (const key of 'MINT') await press(key);
    await press(ready.read);
    await press(ready.read);
    expect(adaptive.writeAdaptive).toHaveBeenCalledTimes(1);
    expect(JSON.parse(saved())).toEqual({
      version: 2,
      enabled: true,
      models: {
        [language]: { step: 1, words: [['mint', 1]], pairs: [], triples: [] },
      },
    });
  },
);

test('clearing in recovery lets the same word count again in a new ready draft', async () => {
  const { saved, interruptSave } = await openWithLearning('en', 'it');
  await press('L');
  await press('Read aloud');
  await interruptSave(false);
  await press('Cancella');
  await press('Inizio');
  await press('Impostazioni');
  await press('Riprova');
  await press('Start');
  await press('Keyboard');
  expect(screen.getByRole('button', { name: 'Read aloud' })).toBeDisabled();
  await press('L');
  await press('Read aloud');
  expect(JSON.parse(saved()).models).toEqual({
    en: { step: 2, words: [['l', 2]], pairs: [], triples: [] },
  });
});

test('an untouched draft retains its language and counted words through recovery', async () => {
  const { adaptive, saved, interruptSave } = await openWithLearning('en', 'it');
  await press('G');
  await press('O');
  await press('Read aloud');
  await interruptSave(true);
  await press('Leggi');
  await press('Inizio');
  await press('Impostazioni');
  await press('Riprova');
  await press('Start');
  await press('Keyboard');
  await press('Read aloud');
  expect(adaptive.writeAdaptive).toHaveBeenCalledTimes(1);
  await press('Space');
  await press('O');
  await press('N');
  await press('Read aloud');
  expect(JSON.parse(saved()).models).toEqual({
    en: {
      step: 1,
      words: [
        ['go', 1],
        ['on', 1],
      ],
      pairs: [['go on', 1]],
      triples: [],
    },
  });
});

test('only explicit independent Reads teach, navigation and playback do not', async () => {
  const { files, original, speaker, adaptive, view, mount, saved } =
    await setup();
  await press('Impostazioni');
  expect(toggle()).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: true }),
  );
  await press('Inizio');
  await press('Tastiera');
  await compose();
  expect(saved()).not.toContain('zefuli');
  await press('Leggi');
  await press('Leggi');
  await press('Inizio');
  await press('Tastiera');
  await press('Leggi');
  await press('A');
  await press('Cancella');
  await press('Leggi');
  expect(speaker.requests.filter(r => r.text === 'ZEFULI')).toHaveLength(4);
  expect(adaptive.writeAdaptive).toHaveBeenCalledTimes(1);
  await clear();
  await press('Z');
  expect(suggestion()).toBeNull();
  await press('Cancella');
  await compose();
  await press('Leggi');
  expect(files.files.current).toEqual(original);
  await view.unmount();
  await mount();
  await press('Tastiera');
  await press('Z');
  expect(suggestion()).toBeVisible();
  await press('E');
  expect(screen.getByText('ZE')).toBeVisible();
  expect(suggestion()).toBeVisible();
  await press('Cancella');
  expect(speaker.currentRequest?.text).not.toBe('ZEFULI');
  await press('Inizio');
  await press('Impostazioni');
  await fireEvent.press(toggle());
  await press('Inizio');
  await press('Tastiera');
  expect(suggestion()).toBeNull();
  await press('Cancella');
  await compose();
  await press('Leggi');
  expect(adaptive.writeAdaptive).toHaveBeenCalledTimes(3);
  expect(saved()).toContain('zefuli');
  await press('Inizio');
  await press('Impostazioni');
  await press('Cancella parole apprese');
  await press('Annulla');
  expect(saved()).toContain('zefuli');
  await press('Cancella parole apprese');
  await press('Cancella in tutte le lingue');
  expect(saved()).not.toContain('zefuli');
  expect(files.files.current).toEqual(original);
});

test('unreadable learning data stays off and a reset failure is explicit without blocking communication', async () => {
  const files = new FakeLibraryFiles();
  files.files.current = textFile(JSON.stringify(sampleDocument()));
  const speaker = new FakeSpeaker();
  const adaptive = {
    readAdaptive: async () => ({
      status: 'text',
      text: '{"version":99,"enabled":true}',
    }),
    writeAdaptive: jest.fn(async () => ({ status: 'failed' })),
  };
  await render(<App files={files} speaker={speaker} adaptive={adaptive} />);
  await press('Impostazioni');
  expect(toggle()).toBeDisabled();
  await press('Riprova suggerimenti');
  expect(toggle()).toBeDisabled();
  await press('Cancella parole apprese');
  await press('Cancella in tutte le lingue');
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.queryByText('Parole apprese cancellate.')).toBeNull();
  await press('Inizio');
  await press('Tastiera');
  await compose();
  await press('Leggi');
  expect(speaker.currentRequest?.text).toBe('ZEFULI');
  expect(adaptive.writeAdaptive).toHaveBeenCalledTimes(1);
  await press('Inizio');
  await press('Le mie griglie');
  expect(screen.getByText('Nuova griglia')).toBeVisible();
});

test.each(['alphabetical', 'qwerty'])(
  '%s: two-word contexts learned by Read survive a restart and stop when disabled',
  async layout => {
    const files = new FakeLibraryFiles();
    const original = textFile(JSON.stringify(sampleDocument()));
    files.files.current = original;
    const speaker = new FakeSpeaker();
    let saved = '';
    const adaptive = {
      readAdaptive: async () =>
        saved ? { status: 'text', text: saved } : { status: 'missing' },
      writeAdaptive: jest.fn(async (text: string) => {
        saved = text;
        return { status: 'written' };
      }),
    };
    const layoutFile = {
      readLayout: async () => ({ status: 'text', text: layout }),
      writeLayout: async () => ({ status: 'written' }),
    };
    const mount = () =>
      render(<App {...{ files, speaker, adaptive, layoutFile }} />);
    const view = await mount();
    const type = async (text: string) => {
      for (const key of text) await press(key === ' ' ? 'Spazio' : key);
    };
    const offered = (word: string) =>
      screen.queryByRole('button', { name: 'Suggerimento ' + word });
    await press('Tastiera');
    for (let i = 0; i < 2; i++) {
      for (const phrase of [
        'VOGLIO CAMBIARE POSIZIONE',
        'POSSIAMO CAMBIARE CANALE',
      ]) {
        await type(phrase);
        await press('Leggi');
        await press('Leggi');
        await press('Cancella tutto');
      }
    }
    expect(JSON.parse(saved).models.it.triples).toEqual([
      ['possiamo cambiare canale', 2],
      ['voglio cambiare posizione', 2],
    ]);
    await type('POSSIAMO CAMBIARE ');
    expect(offered('CANALE')).toBeVisible();
    expect(offered('POSIZIONE')).toBeNull();
    await press('Cancella tutto');
    await type('VOGLIO CAMBIARE ');
    expect(offered('POSIZIONE')).toBeVisible();
    expect(offered('CANALE')).toBeNull();

    await view.unmount();
    await mount();
    await press('Tastiera');
    await type('VOGLIO CAMBIARE PO');
    await press('Suggerimento POSIZIONE');
    expect(screen.getByText('VOGLIO CAMBIARE POSIZIONE')).toBeVisible();
    expect(speaker.currentRequest?.text).toBe('POSIZIONE');
    await press('Cancella');
    expect(screen.getByText('VOGLIO CAMBIARE PO')).toBeVisible();
    await press('Inizio');
    await press('Impostazioni');
    await fireEvent.press(toggle());
    await press('Inizio');
    await press('Tastiera');
    await press('Cancella tutto');
    await type('VOGLIO CAMBIARE ');
    expect(offered('POSIZIONE')).toBeNull();
    expect(files.files.current).toEqual(original);
  },
);
