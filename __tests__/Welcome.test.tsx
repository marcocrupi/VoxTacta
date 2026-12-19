/**
 * The welcome message: shown on Start until it is dismissed on this device,
 * and available again from Settings.
 *
 * @format
 */

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { App } from '../src/app/App';
import { FakeLibraryFiles } from '../src/library/testing/FakeLibraryFiles';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';

const TITLE = 'La storia di VoxTacta';
// The letter as the PO wrote it, in reading order.
const LETTER = [
  'Una stretta di mano per dire sì, due per dire no.',
  'È così che io e mio padre abbiamo iniziato a comunicare dopo che un grave ictus gli ha tolto la possibilità di parlare.',
  'Ma mio padre aveva ancora tante cose da dirmi, e io avevo ancora tanta voglia di ascoltarlo.',
  'Da questo desiderio è nata VoxTacta.',
  'Ho deciso di condividere quest’app con tutti, nella speranza che possa aiutare altre persone e altre famiglie che, come la mia, si trovano ad affrontare le difficoltà di una comunicazione che un tempo davano per scontata.',
  'Credo profondamente che poter comunicare con le persone che amiamo sia un diritto di tutti. Per questo VoxTacta è gratuita, senza pubblicità, senza abbonamenti e lo sarà sempre.',
  'Se quest’app è riuscita ad aiutarti, anche solo un po’, e ti fa piacere lasciare una recensione sullo store, contribuirai a farla conoscere ad altre famiglie che potrebbero averne bisogno.',
  'A mio padre e a tutte le persone che hanno ancora tanto da dire.',
  'Con affetto,',
  'Marco Crupi',
  'Ideatore e sviluppatore di VoxTacta',
];
const STORY = LETTER[1];
const SIGNATURE = 'Marco Crupi';

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(button(name));
const title = () => screen.queryByRole('header', { name: TITLE });

type Read = { status: string; text?: string };

function device(initial?: string) {
  const state = { stored: initial, writeStatus: 'written' };
  return {
    state,
    readWelcome: jest.fn(
      async (): Promise<Read> =>
        state.stored === undefined
          ? { status: 'missing' }
          : { status: 'text', text: state.stored },
    ),
    writeWelcome: jest.fn(async (value: string) => {
      if (state.writeStatus === 'written') state.stored = value;
      return { status: state.writeStatus };
    }),
  };
}

async function launch(welcomeFile: ReturnType<typeof device> | null) {
  const files = new FakeLibraryFiles();
  const speaker = new FakeSpeaker();
  await render(
    <App files={files} speaker={speaker} welcomeFile={welcomeFile} />,
  );
  return { files, speaker };
}

test('the first launch shows the message on Start until Continue', async () => {
  const welcome = device();
  const { speaker } = await launch(welcome);
  expect(await screen.findByRole('header', { name: TITLE })).toBeVisible();
  const shown = screen
    .getAllByText(/./)
    .map(node => node.props.children)
    .filter(text => LETTER.includes(text));
  expect(shown).toEqual(LETTER);
  expect(welcome.writeWelcome).not.toHaveBeenCalled();

  await press('Continua');
  expect(title()).toBeNull();
  expect(welcome.writeWelcome.mock.calls).toEqual([['1']]);
  expect(button('Tastiera')).toBeEnabled();
  expect(speaker.requests).toEqual([]);
});

test('a dismissed message does not come back at the next launch', async () => {
  const welcome = device();
  await launch(welcome);
  await press('Continua');
  await screen.unmount();

  await launch(welcome);
  expect(welcome.readWelcome).toHaveBeenCalledTimes(2);
  expect(button('Tastiera')).toBeEnabled();
  expect(title()).toBeNull();
});

test('a message closed without a confirmed save comes back next time', async () => {
  const welcome = device();
  welcome.state.writeStatus = 'failed';
  await launch(welcome);
  await press('Continua');
  expect(title()).toBeNull();
  await screen.unmount();

  welcome.state.writeStatus = 'written';
  await launch(welcome);
  expect(await screen.findByRole('header', { name: TITLE })).toBeVisible();
});

test.each([
  ['an unreadable file', async (): Promise<Read> => ({ status: 'unreadable' })],
  [
    'a rejected read',
    async (): Promise<Read> => {
      throw new Error('storage');
    },
  ],
])('%s never shows the message', async (_, read) => {
  const welcome = device();
  welcome.readWelcome.mockImplementation(read);
  await launch(welcome);
  await act(async () => {});
  expect(welcome.readWelcome).toHaveBeenCalledTimes(1);
  expect(title()).toBeNull();
  expect(button('Tastiera')).toBeEnabled();
});

test('without device storage the message is not shown', async () => {
  await launch(null);
  await act(async () => {});
  expect(title()).toBeNull();
});

test('the message waits for Start when the user leaves before it is read', async () => {
  const welcome = device();
  let finish: (value: Read) => void = () => {};
  welcome.readWelcome.mockImplementation(
    () => new Promise<Read>(resolve => (finish = resolve)),
  );
  await launch(welcome);
  await press('Tastiera');
  await act(async () => finish({ status: 'missing' }));
  expect(title()).toBeNull();
  await press('Inizio');
  expect(screen.getByRole('header', { name: TITLE })).toBeVisible();
});

test('Settings opens the message again without saving anything', async () => {
  const welcome = device('1');
  await launch(welcome);
  await press('Impostazioni');
  await screen.findByRole('header', { name: 'Impostazioni' });
  expect(screen.getByRole('header', { name: 'Informazioni' })).toBeVisible();

  await press(TITLE);
  expect(screen.getByRole('header', { name: TITLE })).toBeVisible();
  expect(screen.getByText(SIGNATURE)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Continua' })).toBeNull();

  await press('Chiudi');
  expect(screen.queryByText(STORY)).toBeNull();
  expect(screen.getByRole('header', { name: 'Impostazioni' })).toBeVisible();
  expect(welcome.writeWelcome).not.toHaveBeenCalled();
});

test('the message follows the interface language', async () => {
  const welcome = device();
  const files = new FakeLibraryFiles();
  await render(
    <App
      files={files}
      speaker={new FakeSpeaker()}
      deviceLanguage="en"
      welcomeFile={welcome}
    />,
  );
  expect(
    await screen.findByRole('header', { name: 'The story of VoxTacta' }),
  ).toBeVisible();
  expect(screen.getByText('Creator and developer of VoxTacta')).toBeVisible();
  await press('Continue');
  expect(welcome.writeWelcome.mock.calls).toEqual([['1']]);
});
