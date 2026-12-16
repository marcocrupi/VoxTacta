/**
 * The LibraryFiles native adapter over a fake VoxStorage module object: it
 * forwards calls unchanged and reads native results conservatively. An
 * unknown, malformed, rejected or late result is never read as absence, as
 * success or as a confirmed failure (P-6, P-8).
 *
 * @format
 */

import { MAX_DOCUMENT_BYTES } from '../limits';
import { createNativeLibraryFiles } from '../nativeLibraryFiles';
import type { Spec } from '../NativeVoxStorage';

type Calls = { method: string; args: unknown[] }[];

function moduleWith(overrides: Partial<Record<keyof Spec, unknown>>) {
  const calls: Calls = [];
  const record =
    (method: string, result: () => unknown) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
      return result();
    };
  const module = {
    readDocuments: record('readDocuments', () =>
      Promise.resolve({
        current: { status: 'missing' },
        recovery: { status: 'missing' },
      }),
    ),
    writeDocument: record('writeDocument', () =>
      Promise.resolve({ status: 'written' }),
    ),
    preserveDocument: record('preserveDocument', () =>
      Promise.resolve({ status: 'preserved' }),
    ),
    inspectStore: record('inspectStore', () =>
      Promise.resolve({ status: 'listed', documents: [], images: [] }),
    ),
    generateIdentifier: record('generateIdentifier', () => 'ABC'),
    getConstants: () => ({}),
  } as Record<string, unknown>;
  for (const [key, value] of Object.entries(overrides)) {
    module[key] = record(key, () => value);
  }
  return { module: module as unknown as Spec, calls };
}

const resolved = (value: unknown) => Promise.resolve(value);

describe('reading', () => {
  test('passes on missing, text, not text and unreadable files', async () => {
    const { module } = moduleWith({
      readDocuments: resolved({
        current: { status: 'text', text: '{"a":1}' },
        recovery: { status: 'unreadable', detail: 'EACCES' },
      }),
    });
    expect(await createNativeLibraryFiles(module).readDocuments()).toEqual({
      current: { kind: 'text', text: '{"a":1}' },
      recovery: { kind: 'unreadable', detail: 'EACCES' },
    });

    const other = moduleWith({
      readDocuments: resolved({
        current: { status: 'missing' },
        recovery: { status: 'notText', byteCount: 1 },
      }),
    });
    expect(await createNativeLibraryFiles(other.module).readDocuments()).toEqual({
      current: { kind: 'missing' },
      recovery: { kind: 'notText' },
    });
  });

  test.each([
    ['missing NUL digest', { status: 'nulText', text: '\u0001' }],
    ['invalid NUL digest', { status: 'nulText', text: '\u0001', sha256: 'x' }],
    ['missing NUL marker', { status: 'nulText', text: '{}', sha256: 'a'.repeat(64) }],
    ['missing byte count', { status: 'notText' }],
    ['fractional byte count', { status: 'notText', byteCount: 1.5 }],
    ['zero byte count', { status: 'notText', byteCount: 0 }],
    ['an unknown status', { status: 'gone' }],
    ['text without text', { status: 'text' }],
    ['text that is not a string', { status: 'text', text: 3 }],
    ['nothing', undefined],
  ])('%s is unreadable, never missing', async (_name, payload) => {
    const { module } = moduleWith({
      readDocuments: resolved({ current: payload, recovery: payload }),
    });
    const reads = await createNativeLibraryFiles(module).readDocuments();
    expect(reads.current.kind).toBe('unreadable');
    expect(reads.recovery.kind).toBe('unreadable');
  });

  test('a rejected read is unreadable', async () => {
    const { module } = moduleWith({
      readDocuments: Promise.reject(new Error('native')),
    });
    const reads = await createNativeLibraryFiles(module).readDocuments();
    expect(reads.current).toEqual({ kind: 'unreadable', detail: 'rejected' });
  });
});

describe('writing', () => {
  test('forwards the kind and the exact text', async () => {
    const { module, calls } = moduleWith({});
    const text = '{"schemaVersion":1,"label":"Sì \\u00e8"}';
    expect(
      await createNativeLibraryFiles(module).writeDocument('recovery', text),
    ).toEqual({ kind: 'written' });
    expect(calls).toEqual([{ method: 'writeDocument', args: ['recovery', text] }]);
  });

  test.each([
    [{ status: 'failed', detail: 'ENOSPC' }, { kind: 'failed', detail: 'ENOSPC' }],
    [{ status: 'unknown', detail: 'EIO' }, { kind: 'unknown', detail: 'EIO' }],
    [{ status: 'saved' }, { kind: 'unknown', detail: 'unexpected result' }],
    [null, { kind: 'unknown', detail: 'unexpected result' }],
  ])('%j is %j: only "failed" is a confirmed failure', async (payload, result) => {
    const { module } = moduleWith({ writeDocument: resolved(payload) });
    expect(
      await createNativeLibraryFiles(module).writeDocument('current', 'x'),
    ).toEqual(result);
  });

  test('a rejected write has an unknown outcome', async () => {
    const { module } = moduleWith({
      writeDocument: Promise.reject(new Error('native')),
    });
    expect(
      await createNativeLibraryFiles(module).writeDocument('current', 'x'),
    ).toEqual({ kind: 'unknown', detail: 'rejected' });
  });

  test('preserving: preserved, missing, failed, else unknown', async () => {
    for (const [status, kind] of [
      ['preserved', 'preserved'],
      ['missing', 'missing'],
      ['failed', 'failed'],
      ['renamed', 'unknown'],
    ]) {
      const { module, calls } = moduleWith({
        preserveDocument: resolved({ status }),
      });
      const result = await createNativeLibraryFiles(module).preserveDocument(
        'current',
        '00000000-0000-4000-8000-000000000001',
      );
      expect(result.kind).toBe(kind);
      expect(calls).toEqual([
        {
          method: 'preserveDocument',
          args: ['current', '00000000-0000-4000-8000-000000000001'],
        },
      ]);
    }
  });
});

describe('listing', () => {
  test('passes on the names', async () => {
    const { module } = moduleWith({
      inspectStore: resolved({
        status: 'listed',
        documents: ['library.damaged-x.json'],
        images: ['a.jpg'],
      }),
    });
    expect(await createNativeLibraryFiles(module).inspectStore()).toEqual({
      kind: 'listed',
      documents: ['library.damaged-x.json'],
      images: ['a.jpg'],
    });
  });

  test.each([
    { status: 'failed', detail: 'EACCES' },
    { status: 'listed' },
    { status: 'listed', documents: [], images: [3] },
    { status: 'empty' },
  ])('%j is a failure, never an empty store', async payload => {
    const { module } = moduleWith({ inspectStore: resolved(payload) });
    expect((await createNativeLibraryFiles(module).inspectStore()).kind).toBe(
      'failed',
    );
  });
});

describe('timeouts', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test('a call that does not answer in time is unknown, and its late answer changes nothing', async () => {
    let answer: (value: unknown) => void = () => {};
    const late = new Promise(resolve => {
      answer = resolve;
    });
    const { module } = moduleWith({
      writeDocument: late,
      readDocuments: new Promise(() => {}),
      preserveDocument: new Promise(() => {}),
      inspectStore: new Promise(() => {}),
    });
    const files = createNativeLibraryFiles(module, 1000);

    const write = files.writeDocument('current', 'x');
    const read = files.readDocuments();
    const preserve = files.preserveDocument('current', 'id');
    const listing = files.inspectStore();
    let settled = false;
    const tracked = write.then(result => {
      settled = true;
      return result;
    });
    await jest.advanceTimersByTimeAsync(999);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);

    expect(await tracked).toEqual({ kind: 'unknown', detail: 'timeout' });
    expect((await read).current).toEqual({ kind: 'unreadable', detail: 'timeout' });
    expect(await preserve).toEqual({ kind: 'unknown', detail: 'timeout' });
    expect(await listing).toEqual({ kind: 'failed', detail: 'timeout' });
    answer({ status: 'written' });
    await jest.advanceTimersByTimeAsync(0);
    expect(await write).toEqual({ kind: 'unknown', detail: 'timeout' });
  });

  test('an answer in time cancels its timer', async () => {
    const { module } = moduleWith({});
    const files = createNativeLibraryFiles(module, 1000);
    expect(await files.writeDocument('current', 'x')).toEqual({ kind: 'written' });
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('a missing module (as in Jest)', () => {
  test('reads are unreadable, never missing; nothing is written', async () => {
    const files = createNativeLibraryFiles(null);
    expect(await files.readDocuments()).toEqual({
      current: { kind: 'unreadable', detail: 'moduleUnavailable' },
      recovery: { kind: 'unreadable', detail: 'moduleUnavailable' },
    });
    expect(await files.writeDocument('current', 'x')).toEqual({
      kind: 'failed',
      detail: 'moduleUnavailable',
    });
    expect((await files.inspectStore()).kind).toBe('failed');
    expect(() => files.createIdentifier()).toThrow();
  });
});

test('identifiers come from the native module, in lower case', () => {
  const { module } = moduleWith({
    generateIdentifier: '5F0C7F0E-9C1B-4A7E-B2B4-1F0E9F4C2D3A',
  });
  expect(createNativeLibraryFiles(module).createIdentifier()).toBe(
    '5f0c7f0e-9c1b-4a7e-b2b4-1f0e9f4c2d3a',
  );
});

test.each(['current', 'recovery'] as const)(
  'invalid UTF-8 in %s is recoverable only up to the v1 byte limit',
  async kind => {
    for (const byteCount of [MAX_DOCUMENT_BYTES, MAX_DOCUMENT_BYTES + 1]) {
      const { module } = moduleWith({
        readDocuments: resolved({ [kind]: { status: 'notText', byteCount } }),
      });
      const reads = await createNativeLibraryFiles(module).readDocuments();
      expect(reads[kind].kind).toBe(
        byteCount === MAX_DOCUMENT_BYTES ? 'notText' : 'unreadable',
      );
    }
  },
);

test('only normalized assets with the requested ID can reach a draft', async () => {
  const id = '00000000-0000-4000-8000-000000000010';
  const asset = { id, width: 1600, height: 800, mediaType: 'image/jpeg' };
  const pick = (payload: unknown) =>
    createNativeLibraryFiles(
      moduleWith({ importImage: resolved(payload) }).module,
    ).importImage('photos', id);
  expect(await pick({ status: 'imported', ...asset })).toEqual({
    kind: 'imported',
    asset,
  });
  expect(await pick({ status: 'cancelled' })).toEqual({ kind: 'cancelled' });
  for (const bad of [
    { width: 1601 },
    { height: 0 },
    { width: 1.2 },
    { id: 'other' },
    { mediaType: 'image/svg+xml' },
  ]) {
    expect(await pick({ status: 'imported', ...asset, ...bad })).toEqual({
      kind: 'failed',
    });
  }
});
