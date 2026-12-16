import { LibraryStore } from '../libraryStore';
import { createNativeLibraryFiles } from '../nativeLibraryFiles';
import type { Spec } from '../NativeVoxStorage';
import {
  FakeLibraryFiles,
  MISSING,
  textFile,
  type StoredFile,
} from '../testing/FakeLibraryFiles';
import { sampleDocument, idNumber, grid, card } from '../testing/fixtures';
import { serializeDocument } from '../validation';
import type { LibraryDocument } from '../types';

const id = idNumber(33);
const old: LibraryDocument = {
  ...sampleDocument(),
  grids: [
    grid(1, 'Casa', 2, 3, [{ ...card(2, 1, 2, 'Caffè ☕️'), imageId: id }]),
  ],
  images: [{ id, mediaType: 'image/png', width: 23, height: 25 }],
};
const before = textFile(serializeDocument(old));
const next: LibraryDocument = {
  ...old,
  settings: { ...old.settings, language: 'de', voice: 'id:unavailable' },
};
const digest = 'd'.repeat(64);
const photo = 'f'.repeat(64);
const staged = {
  status: 'staged' as const,
  text: serializeDocument(next),
  inventory: digest + '\n' + photo + ' ' + id + '.png 23 25',
  manifest: JSON.stringify({
    formatVersion: 1,
    schemaVersion: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
    grids: 1,
    cards: 1,
    images: 1,
    platform: 'ios',
    appVersion: '1.0',
    sha256: [digest, photo],
  }),
};
async function setup(recovery: StoredFile = MISSING) {
  const files = new FakeLibraryFiles();
  files.files.current = before;
  files.files.recovery = recovery;
  files.images = [id + '.png'];
  files.openBackup = jest.fn(async () => staged);
  files.installBackup = jest.fn(async () => true);
  const store = new LibraryStore(files);
  store.start();
  await new Promise<void>(resolve => setImmediate(resolve));
  return { files, store };
}
test('image IDs are remapped before recovery-first commit and later writes cannot slip in', async () => {
  const { files, store } = await setup();
  const request = store.previewBackup();
  expect(await store.deleteGrid(idNumber(1))).toMatchObject({
    status: 'notSaved',
  });
  const preview = await request;
  if (typeof preview === 'string') throw Error(preview);
  expect(await store.exportBackup()).toBe('failed');
  const first = store.finishBackup(preview, true);
  expect(await store.finishBackup(preview, true)).toBe('failed');
  expect(await first).toBe('restored');
  expect(files.files.recovery).toEqual(before);
  const file = files.files.current;
  if (file.kind !== 'text') throw Error();
  const saved = JSON.parse(file.text);
  const fresh = saved.images[0].id;
  expect(fresh).not.toBe(id);
  expect(files.installBackup).toHaveBeenCalledWith(
    expect.any(String),
    id + '.png 23 25',
    fresh + '.png ' + photo,
  );
  expect(saved.grids[0].cards[0]).toEqual({
    ...old.grids[0].cards[0],
    imageId: fresh,
  });
  expect(saved.settings).toEqual(next.settings);
});
test.each(['missing', 'wrong size', 'schema', 'stale', 'storage', 'publish'])(
  'leave library untouched on %s',
  async failure => {
    const { files, store } = await setup();
    if (failure === 'missing')
      files.openBackup = async () => ({ ...staged, inventory: digest });
    if (failure === 'wrong size')
      files.openBackup = async () => ({
        ...staged,
        inventory: staged.inventory.replace('23', '22'),
      });
    if (failure === 'schema')
      files.openBackup = async () => ({
        ...staged,
        text: staged.text.replace('Version":3', 'Version":4'),
      });
    if (failure === 'storage')
      files.openBackup = async () => ({ status: 'failed' });
    const preview = await store.previewBackup();
    if (failure === 'publish' || failure === 'stale') {
      if (typeof preview === 'string') throw Error(preview);
      if (failure === 'publish') files.installBackup = async () => false;
      else files.files.recovery = textFile('{"schemaVersion":4}');
      expect(await store.finishBackup(preview, true)).toBe('failed');
    } else expect(preview).toBe('failed');
    expect(files.files.current).toEqual(before);
    expect(files.journal.filter(x => x.startsWith('write'))).toEqual([]);
  },
);
test.each([true, false])(
  'uncertain current write (applied=%s) reconciles once',
  async applied => {
    const { files, store } = await setup();
    files.planWrite('current', { result: 'unknown', applied });
    const preview = await store.previewBackup();
    if (typeof preview === 'string') throw Error(preview);
    expect(await store.finishBackup(preview, true)).toBe(
      applied ? 'restored' : 'failed',
    );
    expect(files.files.recovery).toEqual(before);
    expect(files.journal.filter(x => x === 'write current')).toHaveLength(1);
    if (!applied) expect(files.files.current).toEqual(before);
  },
);

test('discovering newer recovery during confirmation also blocks subsequent edits', async () => {
  const { files, store } = await setup();
  const preview = await store.previewBackup();
  if (typeof preview === 'string') throw Error(preview);
  const future = textFile('{"schemaVersion":4}');
  files.files.recovery = future;
  expect(await store.finishBackup(preview, true)).toBe('failed');
  expect(await store.deleteGrid(idNumber(1))).toMatchObject({
    status: 'notSaved',
  });
  expect(files.files.recovery).toEqual(future);
});

test.each(['cancel', 'install', 'open', 'export'])(
  'a change during %s blocks the next edit until a read-only retry',
  async exit => {
    const { files, store } = await setup();
    const changed = textFile(serializeDocument(next));
    const change = () => {
      files.files.current = changed;
    };
    if (exit === 'export') {
      files.exportBackup = async () => {
        change();
        return 'cancelled';
      };
      expect(await store.exportBackup()).toBe('cancelled');
    } else if (exit === 'open') {
      files.openBackup = async () => {
        change();
        return { status: 'failed' };
      };
      expect(await store.previewBackup()).toBe('failed');
    } else {
      const preview = await store.previewBackup();
      if (typeof preview === 'string') throw Error(preview);
      if (exit === 'cancel') change();
      files.installBackup = async () => {
        change();
        return false;
      };
      expect(await store.finishBackup(preview, exit === 'install')).toBe(
        exit === 'cancel' ? 'cancelled' : 'failed',
      );
      expect(await store.finishBackup(preview, true)).toBe('failed');
    }
    expect(await store.deleteGrid(idNumber(1))).toMatchObject({
      status: 'notSaved',
    });
    expect(store.getSnapshot().status).toBe('recoveryRequired');
    await store.retry();
    expect(store.getSnapshot()).toMatchObject({
      status: 'ready',
      document: next,
    });
    expect(files.files).toEqual({ current: changed, recovery: MISSING });
    expect(files.images).toEqual([id + '.png']);
    expect(files.journal.filter(x => x.startsWith('write'))).toEqual([]);
    expect(await store.updateSettings({ language: 'es' })).toEqual({
      status: 'saved',
    });
    expect(files.files.recovery).toEqual(changed);
  },
);

test('cancellation rechecks recovery after cleanup before allowing writes', async () => {
  const { files, store } = await setup();
  const preview = await store.previewBackup();
  if (typeof preview === 'string') throw Error(preview);
  const future = textFile('{"schemaVersion":4}');
  files.discardBackup = async () => {
    files.files.recovery = future;
  };
  expect(await store.finishBackup(preview, false)).toBe('cancelled');
  expect(await store.updateSettings({ language: 'de' })).toMatchObject({
    status: 'notSaved',
  });
  expect(store.getSnapshot().status).toBe('unsupported');
  expect(files.files).toEqual({ current: before, recovery: future });
});

test.each([true, false])(
  'an edit after cancellation requires a confirmed read (read fails=%s)',
  async fails => {
    const { files, store } = await setup();
    const preview = await store.previewBackup();
    if (typeof preview === 'string') throw Error(preview);
    files.nextReadFails = fails;
    expect(await store.finishBackup(preview, false)).toBe('cancelled');
    expect(files.installBackup).not.toHaveBeenCalled();
    expect(files.files).toEqual({ current: before, recovery: MISSING });
    const edit = await store.updateSettings({ language: 'fr' });
    expect(edit.status).toBe(fails ? 'notSaved' : 'saved');
    if (fails) {
      expect(store.getSnapshot().status).toBe('recoveryRequired');
      await store.retry();
      expect(files.files).toEqual({ current: before, recovery: MISSING });
    } else expect(files.files.recovery).toEqual(before);
  },
);

test.each(['before', 'during', 'unchanged'])(
  'restore compares exact malformed recovery text (%s installation)',
  async when => {
    const original = textFile('{"a":');
    const changed = textFile('{"b":');
    const { files, store } = await setup(original);
    const preview = await store.previewBackup();
    if (typeof preview === 'string') throw Error(preview);
    if (when === 'before') files.files.recovery = changed;
    if (when === 'during') {
      files.installBackup = async () => {
        files.files.recovery = changed;
        return true;
      };
    }
    const result = await store.finishBackup(preview, true);
    if (when === 'unchanged') {
      expect(result).toBe('restored');
      expect([...files.evidence.values()]).toEqual([original]);
      expect(files.files.recovery).toEqual(before);
      return;
    }
    expect(result).toBe('failed');
    if (when === 'before') expect(files.installBackup).not.toHaveBeenCalled();
    expect(files.evidence.size).toBe(0);
    expect(files.files).toEqual({ current: before, recovery: changed });
    expect(files.journal.filter(x => /^(preserve|write)/.test(x))).toEqual([]);
    await store.retry();
    expect(await store.finishBackup(preview, true)).toBe('failed');
    const fresh = await store.previewBackup();
    if (typeof fresh === 'string') throw Error(fresh);
    expect(await store.finishBackup(fresh, true)).toBe('restored');
    expect([...files.evidence.values()]).toEqual([changed]);
  },
);

test.each(['before', 'during', 'unchanged'])(
  'restore uses raw recovery bytes even with identical NUL scan text (%s installation)',
  async when => {
    // Both 00 00 and 00 01 become 01 01 for the JSON scanner.
    const original = textFile('{"a":\0\0');
    const changed = textFile('{"a":\0\u0001');
    const files = new FakeLibraryFiles();
    files.files.current = before;
    files.files.recovery = original;
    const native = {
      readDocuments: async () => ({
        current: { status: 'text', text: serializeDocument(old) },
        recovery: {
          status: 'nulText',
          text: '{"a":\u0001\u0001',
          sha256:
            files.files.recovery === original
              ? 'a3db4f590259467ac11205c016ad2848521bc4150497e193d5b957abcf887143'
              : '8f70faf1d5a3d016f4241ba97e775fb42370fbbd3f87d9354c963df41fdb8720',
        },
      }),
    };
    files.readDocuments = createNativeLibraryFiles(native as Spec).readDocuments;
    files.openBackup = async () => staged;
    files.installBackup = jest.fn(async () => {
      if (when === 'during') files.files.recovery = changed;
      return true;
    });
    const store = new LibraryStore(files);
    store.start();
    await new Promise<void>(resolve => setImmediate(resolve));
    const preview = await store.previewBackup();
    if (typeof preview === 'string') throw Error(preview);
    if (when === 'before') files.files.recovery = changed;
    const result = await store.finishBackup(preview, true);
    if (when === 'unchanged') {
      expect(result).toBe('restored');
      expect([...files.evidence.values()]).toEqual([original]);
      expect(files.files.recovery).toEqual(before);
      return;
    }
    expect(result).toBe('failed');
    expect(files.installBackup).toHaveBeenCalledTimes(when === 'before' ? 0 : 1);
    expect(files.files).toEqual({ current: before, recovery: changed });
    expect(files.journal.filter(x => /^(preserve|write)/.test(x))).toEqual([]);
    await store.retry();
    expect(await store.finishBackup(preview, true)).toBe('failed');
  },
);

test('unidentifiable recovery blocks portable restore but local edits preserve it', async () => {
  const damaged = { kind: 'notText' } as const;
  const { files, store } = await setup(damaged);
  expect(await store.previewBackup()).toBe('failed');
  expect(files.openBackup).not.toHaveBeenCalled();
  expect(files.files).toEqual({ current: before, recovery: damaged });
  await store.retry();
  expect(await store.updateSettings({ language: 'fr' })).toEqual({
    status: 'saved',
  });
  expect([...files.evidence.values()]).toEqual([damaged]);
});

test('a valid current document can still be exported with non-UTF-8 recovery', async () => {
  const damaged = { kind: 'notText' } as const;
  const { files, store } = await setup(damaged);
  files.exportBackup = jest.fn(async () => 'exported' as const);
  expect(await store.exportBackup()).toBe('exported');
  expect(files.exportBackup).toHaveBeenCalledWith(
    serializeDocument(old),
    expect.any(String),
    id + '.png 23 25',
  );
  expect(store.getSnapshot()).toMatchObject({
    status: 'ready',
    activity: 'idle',
  });
  expect(files.files).toEqual({ current: before, recovery: damaged });
  expect(files.evidence.size).toBe(0);
});

test('export offers only canonical committed data and the referenced image list', async () => {
  const { files, store } = await setup();
  files.extraDocuments = [
    'library.damaged-' + idNumber(8) + '.json',
    '.tmp-' + idNumber(7),
  ];
  files.images.push(idNumber(8) + '.png');
  files.exportBackup = jest.fn(async () => 'exported' as const);
  expect(await store.exportBackup()).toBe('exported');
  expect(files.exportBackup).toHaveBeenCalledWith(
    serializeDocument(old),
    expect.stringContaining('"grids":1,"cards":1,"images":1'),
    id + '.png 23 25',
  );
  expect(files.files.current).toEqual(before);
});

test('unverified replacement blocks writes and retry checks without replay', async () => {
  const { files, store } = await setup();
  const preview = await store.previewBackup();
  if (typeof preview === 'string') throw Error(preview);
  files.planWrite('current', { result: 'unknown', applied: true });
  const write = files.writeDocument.bind(files);
  files.writeDocument = async (kind, text) => {
    const result = await write(kind, text);
    if (kind === 'current') files.nextReadFails = true;
    return result;
  };
  expect(await store.finishBackup(preview, true)).toBe('unconfirmed');
  expect(store.getSnapshot().status).toBe('recoveryRequired');
  expect(await store.previewBackup()).toBe('failed');
  await store.retry();
  expect(store.getSnapshot()).toMatchObject({
    status: 'ready',
    document: { settings: next.settings },
  });
  expect(files.journal.filter(x => x.startsWith('write'))).toEqual([
    'write recovery',
    'write current',
  ]);
  expect(files.installBackup).toHaveBeenCalledTimes(1);
});

test.each(['beforeReplace', 'afterReplace'] as const)(
  'termination %s of current never leaves a mixed document',
  async at => {
    const { files, store } = await setup();
    const preview = await store.previewBackup();
    if (typeof preview === 'string') throw Error(preview);
    files.planWrite('current', { result: 'terminate', at });
    const pending = store.finishBackup(preview, true);
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(files.isTerminated).toBe(true);
    expect(files.files.recovery).toEqual(before);
    files.restart();
    const restarted = new LibraryStore(files);
    restarted.start();
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(restarted.getSnapshot()).toMatchObject({
      status: 'ready',
      document: {
        settings: at === 'beforeReplace' ? old.settings : next.settings,
      },
    });
    expect(await Promise.race([pending, Promise.resolve('pending')])).toBe(
      'pending',
    );
  },
);

test('changing current during image publication cannot authorize a stale replacement', async () => {
  const { files, store } = await setup();
  const preview = await store.previewBackup();
  if (typeof preview === 'string') throw Error(preview);
  const changed = textFile(serializeDocument(sampleDocument()));
  files.installBackup = async () => {
    files.files.current = changed;
    return true;
  };
  expect(await store.finishBackup(preview, true)).toBe('failed');
  expect(files.files.current).toEqual(changed);
  expect(files.journal.filter(x => x.startsWith('write'))).toEqual([]);
});
