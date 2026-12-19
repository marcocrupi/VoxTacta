import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import type { LayoutFile } from '../src/app/useKeyboardLayout';
import { App } from '../src/app/App';
import {
  FakeLibraryFiles,
  textFile,
} from '../src/library/testing/FakeLibraryFiles';
import { sampleDocument } from '../src/library/testing/fixtures';
import { serializeDocument } from '../src/library/validation';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';

const before = textFile(serializeDocument(sampleDocument()));
const after = serializeDocument({ ...sampleDocument(), grids: [] });
const hash = 'a'.repeat(64);
const manifest = JSON.stringify({
  formatVersion: 1,
  schemaVersion: 3,
  createdAt: '2026-10-11T09:30:00.000Z',
  grids: 0,
  cards: 0,
  images: 0,
  platform: 'android',
  appVersion: '1.0',
  sha256: [hash],
});
const press = async (name: string) =>
  fireEvent.press(screen.getByRole('button', { name }));
async function setup(raw = manifest, layoutFile?: LayoutFile) {
  const files = new FakeLibraryFiles();
  files.files.current = before;
  files.openBackup = jest.fn(async () => ({
    status: 'staged' as const,
    text: after,
    manifest: raw,
    inventory: hash,
  }));
  files.installBackup = jest.fn(async () => true);
  await render(
    <App files={files} speaker={new FakeSpeaker()} layoutFile={layoutFile} />,
  );
  await screen.findByText('Impostazioni');
  await press('Impostazioni');
  return files;
}
test('warn about private exports and never advance history for a cancelled picker', async () => {
  const files = await setup();
  expect(screen.getByText(/non è cifrato/)).toBeVisible();
  await press('Crea backup');
  expect(
    screen.getByRole('text', { name: /Ultima esportazione.*non disponibile/ }),
  ).toBeVisible();
  expect(files.files.current).toEqual(before);
});
test('preview is read-only, cancel drops consent and replacement retains original bytes', async () => {
  const files = await setup();
  await press('Ripristina backup');
  await screen.findByText('Sostituisci tutto');
  expect(screen.getByText(/^Backup · .+2026/)).toBeVisible();
  expect(files.files.current).toEqual(before);
  await press('Annulla');
  expect(files.installBackup).not.toHaveBeenCalled();
  await press('Ripristina backup');
  await press('Sostituisci tutto');
  await waitFor(() => expect(files.files.current).toEqual(textFile(after)));
  expect(files.files.recovery).toEqual(before);
  expect(files.installBackup).toHaveBeenCalledTimes(1);
});
test.each([
  manifest.replace(hash, 'b'.repeat(64)),
  manifest.replace('Version":1', 'Version":2'),
  manifest.replace('"cards":0', '"cards":1'),
])('reject invalid manifest %s', async raw => {
  const files = await setup(raw);
  await press('Ripristina backup');
  await screen.findByRole('alert');
  expect(screen.queryByText('Sostituisci tutto')).toBeNull();
  expect(files.files.current).toEqual(before);
  expect(files.installBackup).not.toHaveBeenCalled();
});

test('only confirmed export refreshes the recorded time and does not change library data', async () => {
  const files = await setup();
  const when = Date.UTC(2026, 1, 1);
  files.lastExport = async () => when;
  files.exportBackup = jest.fn(async () => 'exported' as const);
  await press('Crea backup');
  await screen.findByRole('text', { name: /Ultima esportazione.*2026/ });
  expect(screen.getByText(/Backup esportato/)).toBeVisible();
  files.exportBackup = async () => 'failed';
  await press('Crea backup');
  expect(
    screen.getByRole('text', { name: /Ultima esportazione.*2026/ }),
  ).toBeVisible();
  expect(screen.queryByText(/Backup esportato/)).toBeNull();
  expect(files.files.current).toEqual(before);
});

test('a provider failure cannot open a preview', async () => {
  const files = await setup();
  files.openBackup = async () => ({ status: 'failed' });
  await press('Ripristina backup');
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.queryByText('Sostituisci tutto')).toBeNull();
  expect(files.files.current).toEqual(before);
});

test('restoring the library keeps the tablet layout and never writes it', async () => {
  const layoutFile = {
    readLayout: async () => ({ status: 'text', text: 'qwerty' }),
    writeLayout: jest.fn(async () => ({ status: 'written' })),
  };
  const files = await setup(manifest, layoutFile);
  await press('Ripristina backup');
  await screen.findByText('Sostituisci tutto');
  await press('Sostituisci tutto');
  await waitFor(() => expect(files.files.current).toEqual(textFile(after)));
  expect(screen.getByRole('button', { name: 'QWERTY' })).toBeSelected();
  expect(layoutFile.writeLayout).not.toHaveBeenCalled();
});

test('opening a list after a backup stops keeping the result in view', async () => {
  const files = await setup();
  files.exportBackup = jest.fn(async () => 'exported' as const);
  const toEnd = jest.spyOn(ScrollView.prototype, 'scrollToEnd');
  const grow = async () => {
    toEnd.mockClear();
    await fireEvent(screen.getByTestId('settings-scroll'), 'contentSizeChange');
    await act(() => new Promise(requestAnimationFrame));
  };
  await press('Crea backup');
  await screen.findByText(/Backup esportato/);
  await grow();
  expect(toEnd).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: /^Voce, / }));
  await grow();
  expect(toEnd).not.toHaveBeenCalled();
  toEnd.mockRestore();
});
