import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, Platform } from 'react-native';
import { App } from '../src/app/App';
import { FakeLibraryFiles } from '../src/library/testing/FakeLibraryFiles';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }));

test('Back leaves one level, stops output and keeps the keyboard draft', async () => {
  const handlers = new Set<
    Parameters<typeof BackHandler.addEventListener>[1]
  >();
  const subscription = jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_, handler) => {
      handlers.add(handler);
      return { remove: () => handlers.delete(handler) };
    });
  const back = async () => {
    expect(handlers.size).toBe(1);
    await act(() => {
      for (const handler of [...handlers]) {
        expect(handler({} as Parameters<typeof handler>[0])).toBe(true);
      }
    });
  };
  try {
    const speaker = new FakeSpeaker();
    const files = new FakeLibraryFiles();
    await render(
      <App files={files} speaker={speaker} deviceLanguage="en-US" />,
    );
    await press('Keyboard');
    await press('L');
    await press('L');
    await back();
    expect(speaker.currentRequest).toBeNull();
    expect(handlers.size).toBe(0);
    await press('Keyboard');
    expect(screen.getByText('LL')).toBeVisible();
    await back();
    await press('My grids');
    await press(/^Everyday communication,/);
    await press('Edit');
    const before = files.files.current;
    await fireEvent.layout(screen.getByTestId('editor-grid'), {
      width: 900,
      height: 600,
    });
    await press('Yes');
    await press('Move');
    await back();
    expect(screen.getByText('Editing')).toBeVisible();
    expect(files.files.current).toEqual(before);
    await back();
    expect(screen.getByTestId('communication-grid')).toBeVisible();
    await back();
    expect(screen.getByText('New grid')).toBeVisible();
    await back();
    await press('Settings');
    await press('Language, English');
    files.hold();
    await press('Italiano');
    expect(files.waitingCalls).toBe(1);
    await back();
    expect(screen.getByText('Language')).toBeVisible();
    await act(async () => files.resume());
    await screen.findByText('Lingua');
    await press('English');
    await screen.findByText('Language');
    await back();
    expect(screen.getByText('Keyboard')).toBeVisible();
  } finally {
    subscription.mockRestore();
  }
});

test('each Android catalog describes the system picker and offline speech on a tablet', () => {
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({
      Platform: { ...Platform, OS: 'android' },
    }));
    const { catalogs } = require('../src/i18n') as typeof import('../src/i18n');
    for (const strings of Object.values(catalogs)) {
      expect(JSON.stringify(strings)).not.toMatch(/iPad/);
      expect(strings.imagePickerHint).not.toMatch(/Photos|Fotos?/);
      expect(strings.speechErrorNoVoice).toMatch(
        /offline|hors connexion|sin conexión/i,
      );
    }
  });
  jest.dontMock('react-native');
});
