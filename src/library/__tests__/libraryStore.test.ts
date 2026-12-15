/**
 * The library store over the in-memory LibraryFiles: load states (V-R1),
 * first launch (V-R7), commits and their failures (V-R2), unknown outcomes
 * and reconciliation (V-R3), ordering and late settlement (V-R4),
 * termination at each commit step (V-R5), recovery, and the empty library.
 *
 * @format
 */

import { defaultPreferences } from '../../preferences';
import { LibraryStore, type LibrarySnapshot } from '../libraryStore';
import type { FileState } from '../loadState';
import {
  FakeLibraryFiles,
  MISSING,
  textFile,
  type StoredFile,
} from '../testing/FakeLibraryFiles';
import { idNumber, sampleDocument, sequentialIds } from '../testing/fixtures';
import type { LibraryDocument } from '../types';
import { parseDocumentText, serializeDocument } from '../validation';

const CASA = idNumber(1);
const SI = idNumber(2);
const VUOTA = idNumber(5);

/** Lets every pending promise of the store and the fake run. */
async function flush() {
  for (let i = 0; i < 20; i++) {
    await new Promise<void>(resolve => setImmediate(() => resolve()));
  }
}

function stored(document: LibraryDocument): StoredFile {
  return textFile(serializeDocument(document));
}

const SAMPLE = stored(sampleDocument());

/** A library saved before: both files valid, the recovery an older one. */
function savedFiles(): FakeLibraryFiles {
  const files = new FakeLibraryFiles();
  const older: LibraryDocument = {
    ...sampleDocument(),
    grids: sampleDocument().grids.slice(0, 1),
  };
  files.files.current = SAMPLE;
  files.files.recovery = stored(older);
  return files;
}

async function storeOver(files: FakeLibraryFiles): Promise<LibraryStore> {
  const store = new LibraryStore(files);
  store.start();
  await flush();
  return store;
}

function snapshotsOf(store: LibraryStore): LibrarySnapshot[] {
  const seen: LibrarySnapshot[] = [];
  store.subscribe(() => seen.push(store.getSnapshot()));
  return seen;
}

function shownDocument(store: LibraryStore): LibraryDocument {
  const snapshot = store.getSnapshot();
  if (snapshot.status !== 'ready') {
    throw new Error(`the library is ${snapshot.status}`);
  }
  return snapshot.document;
}

function fileDocument(file: StoredFile): LibraryDocument {
  if (file.kind !== 'text') {
    throw new Error(`the file is ${file.kind}`);
  }
  const parsed = parseDocumentText(file.text);
  if (parsed.state !== 'VALID') {
    throw new Error(`the file is ${parsed.state}`);
  }
  return parsed.document;
}

function gridNames(document: LibraryDocument) {
  return document.grids.map(grid => grid.name);
}

/** The writes, preserves and deletions the store asked for. */
function changes(files: FakeLibraryFiles) {
  return files.journal.filter(call => call !== 'read' && call !== 'inspect');
}

describe('first launch (D10, V-R7)', () => {
  test('both documents missing and an empty store: the starter grid is written, then shown', async () => {
    const files = new FakeLibraryFiles();
    files.images = ['.tmp-leftover'];
    const store = new LibraryStore(files);
    const seen = snapshotsOf(store);
    expect(store.getSnapshot()).toEqual({ status: 'loading' });

    store.start();
    await flush();

    expect(files.journal).toEqual(['read', 'inspect', 'write current']);
    expect(files.files.recovery).toEqual(MISSING);
    const written = fileDocument(files.files.current);
    expect(gridNames(written)).toEqual(['Comunicazione quotidiana']);
    expect(shownDocument(store)).toEqual(written);
    // Nothing was shown before the write succeeded.
    expect(seen.map(s => s.status)).toEqual(['ready']);
  });

  test.each([
    ['an image asset', (f: FakeLibraryFiles) => (f.images = [`${idNumber(9)}.jpg`])],
    ['a preserved damaged document', (f: FakeLibraryFiles) => f.evidence.set(`library.damaged-${idNumber(9)}.json`, MISSING)],
    ['a store that cannot be listed', (f: FakeLibraryFiles) => (f.listingFails = true)],
  ])('missing documents next to %s: nothing is written or initialized', async (_name, arrange) => {
    const files = new FakeLibraryFiles();
    arrange(files);
    const store = await storeOver(files);

    expect(changes(files)).toEqual([]);
    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      problem: { current: 'MISSING', recovery: 'MISSING', cause: 'load' },
      canRestore: false,
    });
  });

  test('a failed first write is reported, shows nothing, and an explicit retry writes again', async () => {
    const files = new FakeLibraryFiles();
    files.planWrite('current', { result: 'failed' });
    const store = await storeOver(files);

    expect(store.getSnapshot()).toEqual({ status: 'starterFailed' });
    expect(files.files.current).toEqual(MISSING);

    await store.retry();
    await flush();
    expect(gridNames(shownDocument(store))).toEqual(['Comunicazione quotidiana']);
  });

  test('an unknown first write that happened is found by the reconciling read', async () => {
    const files = new FakeLibraryFiles();
    files.planWrite('current', { result: 'unknown', applied: true });
    const store = await storeOver(files);

    expect(files.journal).toEqual(['read', 'inspect', 'write current', 'read']);
    expect(shownDocument(store)).toEqual(fileDocument(files.files.current));
  });

  test('an unknown first write that did not happen gives the first-launch failure again', async () => {
    const files = new FakeLibraryFiles();
    files.planWrite('current', { result: 'unknown', applied: false });
    const store = await storeOver(files);

    expect(files.journal).toEqual([
      'read',
      'inspect',
      'write current',
      'read',
      'inspect',
    ]);
    expect(store.getSnapshot()).toEqual({ status: 'starterFailed' });
  });

  test('an unknown first write whose reconciling read fails requires recovery', async () => {
    const files = new FakeLibraryFiles();
    files.planWrite('current', { result: 'late', applied: true });
    const store = await storeOver(files);
    files.nextReadFails = true;
    files.finishLate();
    await flush();

    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      problem: { current: 'UNREADABLE', cause: 'reconciliation' },
    });
  });

  test('a library whose last grid was deleted stays empty: no starter content', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = stored({
      schemaVersion: 3,
      settings: defaultPreferences(),
      grids: [],
      images: [],
    });
    const store = await storeOver(files);

    expect(shownDocument(store).grids).toEqual([]);
    expect(changes(files)).toEqual(['collect']);
  });
});

describe('loading every pair of file states (V-R1)', () => {
  const variants: Record<string, StoredFile[]> = {
    MISSING: [MISSING],
    UNREADABLE: [{ kind: 'unreadable' }],
    CORRUPT: [textFile('{"schemaVersion":1,'), textFile('{"schemaVersion":1}'), { kind: 'notText' }],
    UNSUPPORTED_VERSION: [textFile('{"schemaVersion":4,"grids":[]}')],
    VALID: [SAMPLE],
  };
  const expected = (current: FileState, recovery: FileState) => {
    if (current === 'UNSUPPORTED_VERSION' || recovery === 'UNSUPPORTED_VERSION') {
      return 'unsupported';
    }
    if (current === 'VALID' && recovery !== 'UNREADABLE') {
      return 'ready';
    }
    return 'recoveryRequired';
  };
  const states = Object.keys(variants) as FileState[];

  for (const current of states) {
    for (const recovery of states) {
      if (current === 'MISSING' && recovery === 'MISSING') {
        continue;
      }
      test(`current ${current}, recovery ${recovery}`, async () => {
        for (const currentFile of variants[current]) {
          for (const recoveryFile of variants[recovery]) {
            const files = new FakeLibraryFiles();
            files.files.current = currentFile;
            files.files.recovery = recoveryFile;
            files.images = [`${idNumber(9)}.png`];
            const store = await storeOver(files);

            const snapshot = store.getSnapshot();
            expect(snapshot.status).toBe(expected(current, recovery));
            const safe = current === 'VALID' && (recovery === 'VALID' || recovery === 'MISSING');
            expect(changes(files)).toEqual(safe ? ['collect'] : []);
            expect(files.images).toEqual(safe ? [] : [`${idNumber(9)}.png`]);
            expect(files.files.current).toBe(currentFile);
            expect(files.files.recovery).toBe(recoveryFile);
            if (snapshot.status === 'recoveryRequired') {
              expect(snapshot.problem).toEqual({
                current,
                recovery,
                store: null,
                cause: 'load',
              });
              expect(snapshot.canRestore).toBe(recovery === 'VALID' && current !== 'UNREADABLE');
            }
          }
        }
      });
    }
  }
});

describe('commits', () => {
  test('a change writes the previous document as recovery, then the new one, then shows it', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    const before = shownDocument(store);

    const outcome = await store.createGrid({ name: 'Scuola', rows: 3, columns: 4 });

    expect(outcome).toEqual({ status: 'saved', createdId: expect.any(String) });
    expect(changes(files)).toEqual(['collect', 'write recovery', 'write current']);
    expect(fileDocument(files.files.recovery)).toEqual(before);
    const after = shownDocument(store);
    expect(fileDocument(files.files.current)).toEqual(after);
    expect(gridNames(after)).toEqual(['Casa', 'Vuota', 'Scuola']);
    expect(after.grids[2]).toMatchObject({
      id: outcome.status === 'saved' ? outcome.createdId : '',
      rows: 3,
      columns: 4,
      cards: [],
    });
  });

  test('each command applies to the latest durable document, with stable identities', async () => {
    const files = savedFiles();
    const store = await storeOver(files);

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({ status: 'saved' });
    const added = await store.addCard(VUOTA, { row: 0, column: 0, label: 'Acqua' });
    expect(added).toEqual({ status: 'saved', createdId: expect.any(String) });
    const cardId = added.status === 'saved' ? added.createdId : '';
    expect(await store.editCard(VUOTA, cardId!, 'Acqua fresca')).toEqual({
      status: 'saved',
    });
    expect(await store.deleteCard(CASA, SI)).toEqual({ status: 'saved' });

    const document = shownDocument(store);
    expect(gridNames(document)).toEqual(['Cucina', 'Vuota']);
    expect(document.grids[1].cards).toEqual([
      { id: cardId, label: 'Acqua fresca', row: 0, column: 0, imageId: null },
    ]);
    expect(document.grids[0].cards.map(c => c.id)).not.toContain(SI);
    // The recovery document is always the previous durable document.
    expect(fileDocument(files.files.current)).toEqual(document);
    expect(gridNames(fileDocument(files.files.recovery))).toEqual([
      'Cucina',
      'Vuota',
    ]);
  });

  test('a refused change writes nothing and keeps the shown document', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    const before = shownDocument(store);

    expect(
      await store.addCard(CASA, { row: 0, column: 0, label: 'Occupata' }),
    ).toEqual({ status: 'rejected', failure: { ok: false, reason: 'cellOccupied' } });
    expect(await store.renameGrid(CASA, '   ')).toEqual({
      status: 'rejected',
      failure: { ok: false, reason: 'invalidName', problem: 'blank' },
    });
    expect(changes(files)).toEqual(['collect']);
    expect(shownDocument(store)).toBe(before);
  });

  test('a change that changes nothing writes nothing', async () => {
    const files = savedFiles();
    const store = await storeOver(files);

    expect(await store.renameGrid(CASA, ' Casa ')).toEqual({ status: 'saved' });
    expect(changes(files)).toEqual(['collect']);
  });

  test('deleting the last grid saves an empty library', async () => {
    const files = savedFiles();
    const store = await storeOver(files);

    await store.deleteGrid(CASA);
    expect(await store.deleteGrid(VUOTA)).toEqual({ status: 'saved' });

    expect(shownDocument(store).grids).toEqual([]);
    expect(fileDocument(files.files.current).grids).toEqual([]);
  });

  test('a corrupt recovery file is preserved as evidence before it is replaced, never overwritten', async () => {
    const files = savedFiles();
    files.files.recovery = textFile('{"broken":');
    const store = await storeOver(files);
    expect(shownDocument(store)).toEqual(sampleDocument());

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({ status: 'saved' });

    expect(changes(files)).toEqual([
      'preserve recovery',
      'write recovery',
      'write current',
    ]);
    expect([...files.evidence.values()]).toEqual([textFile('{"broken":')]);
    expect(fileDocument(files.files.recovery)).toEqual(sampleDocument());
  });

  test('commands are refused while the library is not ready', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = { kind: 'unreadable' };
    const store = await storeOver(files);

    expect(await store.createGrid({ name: 'X', rows: 1, columns: 1 })).toEqual({
      status: 'notSaved',
      reason: 'recoveryRequired',
    });
    expect(changes(files)).toEqual([]);
  });
});

describe('a failed write at each commit step (V-R2)', () => {
  test('the recovery write fails: reported, nothing changes, the next change succeeds', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    const before = shownDocument(store);
    const recoveryBefore = files.files.recovery;
    files.planWrite('recovery', { result: 'failed' });

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({
      status: 'notSaved',
      reason: 'writeFailed',
    });
    expect(shownDocument(store)).toBe(before);
    expect(files.files.current).toEqual(SAMPLE);
    expect(files.files.recovery).toBe(recoveryBefore);
    expect(changes(files)).toEqual(['collect', 'write recovery']);

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({ status: 'saved' });
    expect(gridNames(fileDocument(files.files.current))).toEqual(['Cucina', 'Vuota']);
  });

  test('the current write fails: reported, the recovery holds the durable document, the next change writes only the current file', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    const before = shownDocument(store);
    files.planWrite('current', { result: 'failed' });

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({
      status: 'notSaved',
      reason: 'writeFailed',
    });
    expect(shownDocument(store)).toBe(before);
    expect(files.files.current).toEqual(SAMPLE);
    expect(fileDocument(files.files.recovery)).toEqual(before);

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({ status: 'saved' });
    expect(changes(files)).toEqual([
      'collect',
      'write recovery',
      'write current',
      'write current',
    ]);
  });

  test('keeping a corrupt recovery file fails: nothing is written and the file stays', async () => {
    const files = savedFiles();
    files.files.recovery = textFile('{"broken":');
    const store = await storeOver(files);
    files.planPreserve('recovery', { result: 'failed' });

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({
      status: 'notSaved',
      reason: 'writeFailed',
    });
    expect(changes(files)).toEqual(['preserve recovery']);
    expect(files.files.recovery).toEqual(textFile('{"broken":'));
    expect(shownDocument(store)).toEqual(sampleDocument());
  });
});

describe('an unknown outcome at each commit step (V-R3)', () => {
  test.each([
    ['recovery', true],
    ['recovery', false],
  ] as const)(
    'unknown at the %s write (applied: %s): the change is not saved, reported only after the reconciling read',
    async (kind, applied) => {
      const files = savedFiles();
      const store = await storeOver(files);
      const before = shownDocument(store);
      files.planWrite(kind, { result: 'unknown', applied });

      const outcome = await store.renameGrid(CASA, 'Cucina');

      expect(outcome).toEqual({ status: 'notSaved', reason: 'unchanged' });
      expect(files.journal.slice(-2)).toEqual(['write recovery', 'read']);
      expect(shownDocument(store)).toEqual(before);
      // The next change works and knows what the recovery file holds.
      expect(await store.renameGrid(CASA, 'Cucina')).toEqual({ status: 'saved' });
      expect(fileDocument(files.files.recovery)).toEqual(before);
    },
  );

  test('unknown at the current write that happened: saved, shown only after the reconciling read', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.hold();
    const seen = snapshotsOf(store);
    files.planWrite('current', { result: 'unknown', applied: true });

    const outcome = store.renameGrid(CASA, 'Cucina');
    await flush();
    files.release(); // write recovery
    await flush();
    files.release(); // write current: unknown
    await flush();
    // Neither saved nor failed yet: checking, still showing the durable document.
    expect(store.getSnapshot()).toMatchObject({
      status: 'ready',
      activity: 'checking',
      document: sampleDocument(),
    });
    // No change runs while reconciling.
    expect(
      await store.createGrid({ name: 'Durante', rows: 1, columns: 1 }),
    ).toEqual({ status: 'notSaved', reason: 'blocked' });

    files.resume();
    expect(await outcome).toEqual({ status: 'saved' });
    expect(gridNames(shownDocument(store))).toEqual(['Cucina', 'Vuota']);
    expect(
      seen.filter(s => s.status === 'ready' && gridNames(s.document)[0] === 'Cucina'),
    ).toHaveLength(1);
    expect(files.journal.filter(c => c.startsWith('write'))).toHaveLength(2);
  });

  test('unknown at the current write that did not happen: not saved, the durable document stays', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.planWrite('current', { result: 'unknown', applied: false });

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({
      status: 'notSaved',
      reason: 'unchanged',
    });
    expect(shownDocument(store)).toEqual(sampleDocument());
    expect(store.getSnapshot()).toMatchObject({ activity: 'idle' });
  });

  test('a reconciling read that fails requires recovery; nothing is published', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.planWrite('current', { result: 'late', applied: true });

    const outcome = store.renameGrid(CASA, 'Cucina');
    await flush();
    files.nextReadFails = true;
    files.finishLate();

    expect(await outcome).toEqual({ status: 'notSaved', reason: 'recoveryRequired' });
    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      problem: { current: 'UNREADABLE', recovery: 'UNREADABLE', cause: 'reconciliation' },
    });
    expect(await store.renameGrid(CASA, 'Altro')).toEqual({
      status: 'notSaved',
      reason: 'recoveryRequired',
    });
  });

  test('a new document without the previous one as recovery is not accepted (P-7)', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.planWrite('current', { result: 'late', applied: true });

    const outcome = store.renameGrid(CASA, 'Cucina');
    await flush();
    // Something else changed the recovery file meanwhile.
    files.files.recovery = MISSING;
    files.finishLate();

    expect(await outcome).toEqual({ status: 'notSaved', reason: 'recoveryRequired' });
    expect(store.getSnapshot().status).toBe('recoveryRequired');
  });

  test('a current file that is neither the old nor the new document requires recovery', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.planWrite('current', { result: 'late', applied: false });

    const outcome = store.renameGrid(CASA, 'Cucina');
    await flush();
    files.files.current = stored({
      schemaVersion: 3,
      settings: defaultPreferences(),
      grids: [],
      images: [],
    });
    files.finishLate();

    expect(await outcome).toEqual({ status: 'notSaved', reason: 'recoveryRequired' });
  });

  test('unknown while keeping a corrupt recovery file: reconciled, then the next change preserves nothing twice', async () => {
    const files = savedFiles();
    files.files.recovery = textFile('{"broken":');
    const store = await storeOver(files);
    files.planPreserve('recovery', { result: 'unknown', applied: true });

    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({
      status: 'notSaved',
      reason: 'unchanged',
    });
    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({ status: 'saved' });
    expect(changes(files)).toEqual([
      'preserve recovery',
      'write recovery',
      'write current',
    ]);
    expect(files.evidence.size).toBe(1);
  });

  test('changes requested before an unknown outcome are not applied after it', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.planWrite('current', { result: 'unknown', applied: true });

    const first = store.renameGrid(CASA, 'Cucina');
    const second = store.renameGrid(VUOTA, 'Seconda');

    expect(await first).toEqual({ status: 'saved' });
    expect(await second).toEqual({ status: 'notSaved', reason: 'blocked' });
    expect(gridNames(shownDocument(store))).toEqual(['Cucina', 'Vuota']);
  });
});

describe('ordering and late settlement (V-R4)', () => {
  test('concurrent changes apply in request order, each to the previous result', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.hold();
    const seen = snapshotsOf(store);

    const a = store.createGrid({ name: 'A', rows: 1, columns: 1 });
    const b = store.createGrid({ name: 'B', rows: 1, columns: 1 });
    const c = store.renameGrid(CASA, 'C');
    await flush();
    // One call at a time reaches the device.
    expect(files.waitingCalls).toBe(1);
    files.resume();

    expect(await a).toMatchObject({ status: 'saved' });
    expect(await b).toMatchObject({ status: 'saved' });
    expect(await c).toEqual({ status: 'saved' });
    expect(gridNames(shownDocument(store))).toEqual(['C', 'Vuota', 'A', 'B']);
    // Every published document extends the previous one: none out of order.
    const published = seen
      .filter((s): s is Extract<LibrarySnapshot, { status: 'ready' }> => s.status === 'ready')
      .map(s => gridNames(s.document).join(','));
    expect([...new Set(published)]).toEqual([
      'Casa,Vuota',
      'Casa,Vuota,A',
      'Casa,Vuota,A,B',
      'C,Vuota,A,B',
    ]);
  });

  test('a late write finishes before the reconciling read, which therefore sees it', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.planWrite('current', { result: 'late', applied: true });

    const outcome = store.renameGrid(CASA, 'Cucina');
    await flush();
    // JavaScript heard "unknown"; the device has not finished the write, so
    // the reconciling read waits behind it.
    expect(store.getSnapshot()).toMatchObject({ activity: 'checking' });
    expect(files.journal.slice(-2)).toEqual(['write recovery', 'write current']);
    expect(files.files.current).toEqual(SAMPLE);

    files.finishLate();
    expect(await outcome).toEqual({ status: 'saved' });
    expect(files.journal.slice(-2)).toEqual(['write current', 'read']);
    expect(shownDocument(store)).toEqual(fileDocument(files.files.current));
  });
});

describe('termination at each commit step (V-R5, docs/DATA_MODEL.md#crash-consistency)', () => {
  test.each([
    ['before the recovery rename', 'recovery', 'beforeReplace', ['Casa', 'Vuota'], ['Casa']],
    ['after the recovery rename', 'recovery', 'afterReplace', ['Casa', 'Vuota'], ['Casa', 'Vuota']],
    ['before the current rename', 'current', 'beforeReplace', ['Casa', 'Vuota'], ['Casa', 'Vuota']],
    ['after the current rename, before publishing', 'current', 'afterReplace', ['Cucina', 'Vuota'], ['Casa', 'Vuota']],
  ] as const)(
    'terminated %s: the next launch is READY with the table outcome',
    async (_name, kind, at, currentNames, recoveryNames) => {
      const files = savedFiles();
      const store = await storeOver(files);
      const seen = snapshotsOf(store);
      files.planWrite(kind, { result: 'terminate', at });

      let settled = false;
      const outcome = store.renameGrid(CASA, 'Cucina').then(() => {
        settled = true;
      });
      await flush();
      expect(files.isTerminated).toBe(true);
      // The terminated process never reported or showed the change as saved.
      expect(settled).toBe(false);
      expect(
        seen.some(s => s.status === 'ready' && gridNames(s.document)[0] === 'Cucina'),
      ).toBe(false);

      files.restart();
      const next = await storeOver(files);
      expect(gridNames(shownDocument(next))).toEqual(currentNames);
      expect(gridNames(fileDocument(files.files.recovery))).toEqual(recoveryNames);
      // The old call still never settles.
      expect(
        await Promise.race([outcome.then(() => 'settled'), Promise.resolve('pending')]),
      ).toBe('pending');
    },
  );

  test('terminated after publishing: the next launch shows the change', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({ status: 'saved' });

    files.restart();
    const next = await storeOver(files);
    expect(gridNames(shownDocument(next))).toEqual(['Cucina', 'Vuota']);
    expect(gridNames(fileDocument(files.files.recovery))).toEqual(['Casa', 'Vuota']);
  });

  test('terminated during the first-launch write: the next launch writes the starter grid', async () => {
    const files = new FakeLibraryFiles();
    files.planWrite('current', { result: 'terminate', at: 'beforeReplace' });
    await storeOver(files);
    files.restart();

    const next = await storeOver(files);
    expect(gridNames(shownDocument(next))).toEqual(['Comunicazione quotidiana']);
  });
});

describe('recovery', () => {
  const recoveryDocument: LibraryDocument = {
    ...sampleDocument(),
    grids: sampleDocument().grids.slice(0, 1),
  };

  test('a corrupt current file with a valid recovery: restore keeps the damaged file and uses the recovery', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = textFile('{"schemaVersion":1,"grids":[');
    files.files.recovery = stored(recoveryDocument);
    const store = await storeOver(files);
    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      canRestore: true,
      activity: 'idle',
    });

    expect(await store.restoreFromRecovery()).toBe('restored');

    expect(changes(files)).toEqual(['preserve current', 'write current']);
    expect([...files.evidence.values()]).toEqual([
      textFile('{"schemaVersion":1,"grids":['),
    ]);
    expect(shownDocument(store)).toEqual(recoveryDocument);
    expect(files.files.recovery).toEqual(stored(recoveryDocument));
    // The next change needs no recovery write: it already holds the document.
    expect(await store.renameGrid(CASA, 'Cucina')).toEqual({ status: 'saved' });
    expect(changes(files).slice(-1)).toEqual(['write current']);
  });

  test('a missing current file with a valid recovery is restored without preserving anything', async () => {
    const files = new FakeLibraryFiles();
    files.files.recovery = stored(recoveryDocument);
    const store = await storeOver(files);

    expect(await store.restoreFromRecovery()).toBe('restored');
    expect(changes(files)).toEqual(['write current']);
    expect(shownDocument(store)).toEqual(recoveryDocument);
  });

  test('restoring fails when the damaged file cannot be kept: nothing is written', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = textFile('{');
    files.files.recovery = stored(recoveryDocument);
    const store = await storeOver(files);
    files.planPreserve('current', { result: 'failed' });

    expect(await store.restoreFromRecovery()).toBe('failed');
    expect(changes(files)).toEqual(['preserve current']);
    expect(files.files.current).toEqual(textFile('{'));
    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      canRestore: true,
    });
  });

  test('restoring fails when the write fails: the evidence stays and restoring can be retried', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = { kind: 'notText' };
    files.files.recovery = stored(recoveryDocument);
    const store = await storeOver(files);
    files.planWrite('current', { result: 'failed' });

    expect(await store.restoreFromRecovery()).toBe('failed');
    expect(files.evidence.size).toBe(1);
    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      problem: { current: 'MISSING', recovery: 'VALID' },
      canRestore: true,
    });

    expect(await store.restoreFromRecovery()).toBe('restored');
    expect(shownDocument(store)).toEqual(recoveryDocument);
  });

  test('without a valid recovery document there is nothing to restore', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = textFile('nope');
    const store = await storeOver(files);

    expect(store.getSnapshot()).toMatchObject({ canRestore: false });
    expect(await store.restoreFromRecovery()).toBe('unavailable');
    expect(changes(files)).toEqual([]);
  });

  test('an unsupported newer document is never modified; retry only reads again', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = textFile('{"schemaVersion":4}');
    files.files.recovery = stored(recoveryDocument);
    const store = await storeOver(files);

    expect(store.getSnapshot()).toMatchObject({ status: 'unsupported' });
    expect(await store.restoreFromRecovery()).toBe('unavailable');
    await store.retry();
    await flush();
    expect(changes(files)).toEqual([]);
    expect(files.journal).toEqual(['read', 'read']);
  });

  test('retry reads again: a file that became readable loads', async () => {
    const files = new FakeLibraryFiles();
    files.files.current = { kind: 'unreadable' };
    const store = await storeOver(files);
    expect(store.getSnapshot().status).toBe('recoveryRequired');

    files.files.current = SAMPLE;
    await store.retry();
    await flush();
    expect(shownDocument(store)).toEqual(sampleDocument());
    expect(changes(files)).toEqual([]);
  });
});

test('identifiers of new grids and cards come from LibraryFiles and are never reused', async () => {
  const files = savedFiles();
  const store = await storeOver(files);
  const ids = sequentialIds(0x9000);
  const first = ids();
  const second = ids();

  expect(await store.createGrid({ name: 'A', rows: 1, columns: 1 })).toEqual({
    status: 'saved',
    createdId: first,
  });
  expect(await store.addCard(first, { row: 0, column: 0, label: 'Sì' })).toEqual({
    status: 'saved',
    createdId: second,
  });
});

test.each(['current', 'recovery'] as const)(
  'unknown version in %s blocks replacement and restore',
  async kind => {
    const files = savedFiles();
    files.files[kind] = { kind: 'unreadable' };
    const store = await storeOver(files);
    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      canRestore: false,
    });
    expect(await store.restoreFromRecovery()).toBe('unavailable');
    expect((await store.renameGrid(CASA, 'No')).status).toBe('notSaved');
    expect(changes(files)).toEqual([]);
  },
);

test('a document that becomes unreadable between offer and confirmation cannot be restored over', async () => {
  const files = savedFiles();
  files.files.current = textFile('{');
  const store = await storeOver(files);
  expect(store.getSnapshot()).toMatchObject({ canRestore: true });
  files.files.current = { kind: 'unreadable' };
  expect(await store.restoreFromRecovery()).toBe('unavailable');
  expect(changes(files)).toEqual([]);
});

test('retry cannot release a visible candidate without its expected recovery copy', async () => {
  const files = savedFiles();
  const store = await storeOver(files);
  files.planWrite('current', { result: 'unknown', applied: true });
  files.nextReadFails = true;
  await store.renameGrid(CASA, 'Nuova');
  files.files.recovery = MISSING;
  await store.retry();
  expect(store.getSnapshot().status).toBe('recoveryRequired');
  await store.acceptStoredLibrary();
  expect(store.getSnapshot().status).toBe('recoveryRequired');
  files.files.recovery = SAMPLE;
  await store.retry();
  expect(gridNames(shownDocument(store))[0]).toBe('Nuova');
  expect(changes(files)).toEqual(['collect', 'write recovery', 'write current']);
});

describe.each(['current', 'recovery'] as const)(
  'protected versions in %s',
  kind => {
    test.each(['9'.repeat(310), '1.0000000000000000001', '1e0'])(
      'neither load nor restore recheck can authorize %s',
      async token => {
        const file = textFile(
          serializeDocument(sampleDocument()).replace(
            '"schemaVersion":3',
            '"schemaVersion":' + token,
          ),
        );
        const files = savedFiles();
        files.files[kind] = file;
        const before = { ...files.files };
        const store = await storeOver(files);
        expect(await store.restoreFromRecovery()).toBe('unavailable');
        expect((await store.renameGrid(CASA, 'No')).status).toBe('notSaved');
        expect(files.journal).toEqual(['read']);
        expect(files.files).toEqual(before);

        const changed = savedFiles();
        changed.files.current = textFile('{');
        const offered = await storeOver(changed);
        expect(offered.getSnapshot()).toMatchObject({ canRestore: true });
        changed.files[kind] = file;
        expect(await offered.restoreFromRecovery()).toBe('unavailable');
        expect(changed.journal).toEqual(['read', 'read']);
        expect(changed.files[kind]).toEqual(file);
      },
    );
  },
);

describe('restore confirmation', () => {
  test.each(['current', 'recovery'] as const)(
    'a late restore cannot publish with different valid %s bytes',
    async kind => {
      const files = savedFiles();
      const expected = files.files.recovery;
      files.files.current = textFile('{');
      const store = await storeOver(files);
      const seen = snapshotsOf(store);
      files.planWrite('current', { result: 'late', applied: true });
      const restoring = store.restoreFromRecovery();
      await flush();
      expect(files.journal).toEqual([
        'read',
        'read',
        'preserve current',
        'write current',
      ]);
      files.nextReadFails = true;
      files.finishLate();
      expect(await restoring).toBe('unconfirmed');
      files.files[kind] = textFile(
        serializeDocument(fileDocument(expected)) + ' ',
      );
      await store.retry();
      expect(store.getSnapshot()).toMatchObject({
        status: 'recoveryRequired',
        canRestore: false,
      });
      expect(await store.restoreFromRecovery()).toBe('unavailable');
      expect((await store.deleteGrid(CASA)).status).toBe('notSaved');
      files.files.current = files.files.recovery = MISSING;
      await store.retry();
      expect(seen.some(s => s.status === 'ready')).toBe(false);
      files.files.current = files.files.recovery = expected;
      await store.retry();
      expect(shownDocument(store)).toEqual(fileDocument(expected));
      expect([...files.evidence.values()]).toEqual([textFile('{')]);
      expect(files.journal).toEqual([
        'read',
        'read',
        'preserve current',
        'write current',
        'read',
        'read',
        'read',
        'read',
      ]);
    },
  );

  test('a successful write still requires exact verification of both files', async () => {
    const files = savedFiles();
    files.files.current = MISSING;
    const store = await storeOver(files);
    files.hold();
    const restoring = store.restoreFromRecovery();
    await flush();
    files.release();
    await flush();
    files.release();
    await flush();
    expect(files.files.current).toEqual(files.files.recovery);
    files.files.recovery = SAMPLE;
    files.resume();
    expect(await restoring).toBe('unconfirmed');
    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      canRestore: false,
    });
    files.files.recovery = files.files.current;
    await store.retry();
    expect(shownDocument(store)).toEqual(fileDocument(files.files.current));
    expect(changes(files)).toEqual(['write current']);
  });

  test('unknown preservation stops the restore, even after confirmation', async () => {
    const files = savedFiles();
    files.files.current = textFile('{');
    const store = await storeOver(files);
    files.planPreserve('current', { result: 'unknown', applied: true });
    files.hold();
    const restoring = store.restoreFromRecovery();
    await flush();
    files.release();
    await flush();
    files.nextReadFails = true;
    files.resume();
    expect(await restoring).toBe('unconfirmed');
    expect(store.getSnapshot()).toMatchObject({ canRestore: false });
    await store.retry();
    expect(store.getSnapshot()).toMatchObject({
      status: 'recoveryRequired',
      canRestore: true,
    });
    expect(files.journal).toEqual([
      'read',
      'read',
      'preserve current',
      'read',
      'read',
    ]);
    expect([...files.evidence.values()]).toEqual([textFile('{')]);
  });

  test.each([true, false])(
    'unknown write resolved by exact readback, applied %s',
    async applied => {
      const files = savedFiles();
      files.files.current = MISSING;
      const store = await storeOver(files);
      files.planWrite('current', { result: 'unknown', applied });
      expect(await store.restoreFromRecovery()).toBe(
        applied ? 'restored' : 'failed',
      );
      expect(store.getSnapshot().status).toBe(
        applied ? 'ready' : 'recoveryRequired',
      );
      expect(files.journal).toEqual(['read', 'read', 'write current', 'read']);
    },
  );
});

test('a restore requested while blocked cannot run behind a read-only retry', async () => {
  const files = savedFiles();
  files.files.current = MISSING;
  const store = await storeOver(files);
  files.planWrite('current', { result: 'late', applied: false });
  const first = store.restoreFromRecovery();
  await flush();
  files.nextReadFails = true;
  files.finishLate();
  expect(await first).toBe('unconfirmed');
  expect(store.getSnapshot()).toMatchObject({ canRestore: false });
  const retry = store.retry();
  const blocked = store.restoreFromRecovery();
  await retry;
  expect(await blocked).toBe('unavailable');
  expect(files.files.current).toEqual(MISSING);
  expect(files.journal).toEqual([
    'read',
    'read',
    'write current',
    'read',
    'read',
  ]);
  expect(store.getSnapshot()).toMatchObject({
    canRestore: true,
    problem: { cause: 'restoreFailed' },
  });
});

describe('V-R6: launch collection and shared images', () => {
  function shared(n: number): LibraryDocument {
    const id = idNumber(n);
    const doc = sampleDocument();
    return {
      ...doc,
      images: [{ id, mediaType: 'image/png', width: 8, height: 4 }],
      grids: doc.grids.map(grid => ({
        ...grid,
        cards: grid.cards.map(card => ({ ...card, imageId: id })),
      })),
    };
  }
  test('protects the union by ID, including recovery only, then collects only at next safe launch', async () => {
    const files = savedFiles();
    files.files.current = stored(shared(10));
    files.files.recovery = stored(shared(11));
    const current = `${idNumber(10)}.png`;
    const recovery = `${idNumber(11)}.png`;
    files.images = [current, recovery, 'other.png', `${idNumber(12)}.jpg`];
    const store = await storeOver(files);
    expect(files.images).toEqual([current, recovery, 'other.png']);
    expect(await store.deleteCard(CASA, SI)).toMatchObject({ status: 'saved' });
    expect(shownDocument(store).images).toEqual(shared(10).images);
    expect(await store.deleteGrid(CASA)).toMatchObject({ status: 'saved' });
    expect(shownDocument(store).images).toEqual([]);
    expect(files.images).toEqual([current, recovery, 'other.png']);
    files.restart();
    await storeOver(files);
    expect(files.images).toEqual([current, 'other.png']);
  });
  test('failed first load then retry cannot collect', async () => {
    const files = savedFiles();
    files.images = [`${idNumber(12)}.png`];
    files.nextReadFails = true;
    const store = await storeOver(files);
    await store.retry();
    expect(store.getSnapshot().status).toBe('ready');
    expect(files.images).toHaveLength(1);
  });
  test('editing or removing the last reference updates only the current manifest', async () => {
    const files = savedFiles();
    files.files.current = stored(shared(10));
    const store = await storeOver(files);
    for (const card of shared(10).grids[0].cards) {
      expect(
        await store.editCard(CASA, card.id, card.label, null),
      ).toMatchObject({ status: 'saved' });
    }
    expect(shownDocument(store).images).toEqual([]);
    expect(fileDocument(files.files.recovery).images).toEqual(
      shared(10).images,
    );
  });
});

test('a queued add cannot substitute an unimported asset after submission', async () => {
  const files = savedFiles();
  const store = await storeOver(files);
  const request = {
    row: 0,
    column: 1,
    label: 'Acqua',
    image: null as LibraryDocument['images'][number] | null,
  };
  const saving = store.addCard(CASA, request);
  request.image = {
    id: idNumber(9),
    mediaType: 'image/png',
    width: 2,
    height: 3,
  };
  expect(await saving).toMatchObject({ status: 'saved' });
  expect(shownDocument(store).images).toEqual([]);
  expect(await store.editCard(CASA, SI, 'Sì', request.image)).toMatchObject({
    status: 'notSaved',
  });
});

test('reload cannot reclaim a completed import waiting for its document', async () => {
  const files = savedFiles();
  const first = await storeOver(files);
  files.nextImage = {
    kind: 'imported',
    asset: {
      id: idNumber(0x9000),
      mediaType: 'image/png',
      width: 10,
      height: 20,
    },
  };
  const result = await first.importImage('photos');
  expect(result.kind).toBe('imported');
  await storeOver(files);
  expect(files.images).toEqual([`${idNumber(0x9000)}.png`]);
  files.restart();
  await storeOver(files);
  expect(files.images).toEqual([]);
});

describe('move and insertion through the serialized commit (M3A)', () => {
  const [source, other, destination] = sampleDocument().grids[0].cards;
  const insertion = {
    gridId: CASA,
    source,
    row: 1,
    column: 1,
    destination,
    between: [null, other, null],
  };
  const reordered = [
    { ...source, row: 1, column: 1 },
    { ...other, row: 0, column: 1 },
    { ...destination, row: 1, column: 0 },
  ];

  test.each([true, false])(
    'late insertion applied %s, no replay or partial publication',
    async applied => {
      const files = savedFiles();
      const store = await storeOver(files);
      const seen = snapshotsOf(store);
      files.journal.length = 0;
      files.planWrite('current', { result: 'late', applied });
      const requested = {
        ...insertion,
        source: { ...source },
        destination: { ...destination },
        between: [null, { ...other }, null],
      };
      const result = store.moveCard(requested);
      requested.between[1]!.label = 'Changed';
      requested.between.length = 0;
      requested.row = 0;
      requested.source.id = other.id;
      requested.destination.id = source.id;
      const queued = store.deleteCard(CASA, other.id);
      await flush();
      expect(store.getSnapshot()).toMatchObject({
        activity: 'checking',
        document: sampleDocument(),
      });
      expect(files.files.current).toEqual(SAMPLE);
      expect(files.files.recovery).toEqual(SAMPLE);
      expect(await store.moveCard(insertion)).toMatchObject({
        status: 'notSaved',
      });
      files.finishLate();
      expect(await result).toEqual(
        applied
          ? { status: 'saved' }
          : { status: 'notSaved', reason: 'unchanged' },
      );
      expect(await queued).toEqual({ status: 'notSaved', reason: 'blocked' });
      expect(changes(files)).toEqual(['write recovery', 'write current']);
      for (const snapshot of seen.slice(0, -1)) {
        expect(snapshot).toMatchObject({ document: sampleDocument() });
      }
      expect(shownDocument(store).grids[0].cards).toEqual(
        applied ? reordered : sampleDocument().grids[0].cards,
      );
      files.restart();
      expect(shownDocument(await storeOver(files))).toEqual(
        shownDocument(store),
      );
    },
  );

  test('a duplicate cannot retry a failed write, a later explicit request can', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    files.journal.length = 0;
    files.planWrite('current', { result: 'failed' });
    const first = store.moveCard(insertion);
    const second = store.moveCard(insertion);
    expect(await first).toEqual({ status: 'notSaved', reason: 'writeFailed' });
    expect(await second).toMatchObject({ status: 'notSaved' });
    expect(shownDocument(store)).toEqual(sampleDocument());
    expect(changes(files)).toEqual(['write recovery', 'write current']);
    expect(await store.moveCard(insertion)).toEqual({ status: 'saved' });
    expect(shownDocument(store).grids[0].cards).toEqual(reordered);
    expect(await store.moveCard(insertion)).toMatchObject({
      status: 'rejected',
    });
    expect(changes(files)).toEqual([
      'write recovery',
      'write current',
      'write current',
    ]);
  });

  test.each(['intermediate card', 'intermediate hole'])(
    'rejects a queued insertion after a change to an %s',
    async cell => {
      const files = savedFiles();
      const store = await storeOver(files);
      files.journal.length = 0;
      const editing =
        cell === 'intermediate card'
          ? store.editCard(CASA, other.id, 'Nuova')
          : store.addCard(CASA, { row: 0, column: 1, label: 'Altra' });
      const moving = store.moveCard(insertion);
      expect(await editing).toEqual(
        cell === 'intermediate card'
          ? { status: 'saved' }
          : { status: 'saved', createdId: idNumber(0x9000) },
      );
      expect(await moving).toMatchObject({
        status: 'rejected',
        failure: { reason: 'staleMove' },
      });
      expect(changes(files)).toEqual(['write recovery', 'write current']);
      expect(shownDocument(store)).toEqual(fileDocument(files.files.current));
    },
  );

  test.each(['source', 'occupied', 'empty'])(
    'rechecks a queued move after a change to the %s cell',
    async cell => {
      const files = savedFiles();
      const store = await storeOver(files);
      files.journal.length = 0;
      const empty = cell === 'empty';
      const editing = empty
        ? store.addCard(CASA, { row: 1, column: 2, label: 'Altro' })
        : store.deleteCard(
            CASA,
            cell === 'source' ? source.id : destination.id,
          );
      const moving = store.moveCard(
        empty
          ? { ...insertion, column: 2, destination: null, between: [] }
          : insertion,
      );
      expect(await editing).toMatchObject({ status: 'saved' });
      expect(await moving).toMatchObject({ status: 'rejected' });
      expect(changes(files)).toEqual(['write recovery', 'write current']);
      expect(shownDocument(store)).toEqual(fileDocument(files.files.current));
    },
  );
});

describe('V-R8: settings, mixed versions and recovery', () => {
  test('legacy images and coordinates survive first write, persisted backup and restore', async () => {
    const files = savedFiles();
    const { grids } = sampleDocument();
    const image = {
      id: idNumber(30),
      mediaType: 'image/png',
      width: 10,
      height: 20,
    };
    const source = {
      schemaVersion: 1,
      grids: [
        { ...grids[0], cards: [{ ...grids[0].cards[1], imageId: image.id }] },
      ],
      images: [image],
    };
    const raw = textFile(JSON.stringify(source, null, 2));
    files.files.current = raw;
    const store = await storeOver(files);
    expect(files.files.current).toEqual(raw);
    expect(shownDocument(store)).toEqual({
      ...source,
      schemaVersion: 3,
      settings: defaultPreferences(),
    });
    files.planWrite('current', { result: 'unknown', applied: true });
    expect(await store.updateSettings({ language: 'de' })).toEqual({
      status: 'saved',
    });
    expect(files.files.recovery).toEqual(raw);
    expect(fileDocument(files.files.current)).toEqual({
      ...source,
      schemaVersion: 3,
      settings: defaultPreferences('de'),
    });
    files.restart();
    files.files.current = textFile('{');
    const restore = await storeOver(files);
    expect(await restore.restoreFromRecovery()).toBe('restored');
    expect(files.files.current).toEqual(raw);
    expect(shownDocument(restore).settings).toEqual(defaultPreferences());
  });
  test('queued settings patches merge with edits and failed writes do not leak', async () => {
    const files = savedFiles();
    const store = await storeOver(files);
    await Promise.all([
      store.updateSettings({ voice: 'male' }),
      store.renameGrid(CASA, 'Test'),
      store.updateSettings({ keyboardAudioEnabled: false }),
    ]);
    const saved = shownDocument(store);
    expect(saved.settings).toEqual({
      language: 'it',
      voice: 'male',
      lowerPitch: false,
      keyboardAudioEnabled: false,
    });
    expect(saved.grids[0].name).toBe('Test');
    files.planWrite('current', { result: 'failed' });
    expect(await store.updateSettings({ language: 'es' })).toMatchObject({
      status: 'notSaved',
    });
    expect(shownDocument(store)).toEqual(saved);
    expect(fileDocument(files.files.current)).toEqual(saved);
  });
});

test('v2 to v3 preserves the original and the library when selecting a named voice', async () => {
  const files = savedFiles();
  const original = {
    ...sampleDocument(),
    schemaVersion: 2,
    settings: { language: 'it', voice: 'male', keyboardAudioEnabled: false },
  };
  const raw = textFile(JSON.stringify(original, null, 2));
  files.files.current = raw;
  const store = await storeOver(files);
  expect(shownDocument(store)).toEqual({
    ...original,
    schemaVersion: 3,
    settings: { ...original.settings, lowerPitch: false },
  });
  expect(files.files.current).toEqual(raw);
  expect(await store.updateSettings({ voice: 'id:local.it.1' })).toEqual({
    status: 'saved',
  });
  expect(files.files.recovery).toEqual(raw);
  files.restart();
  expect(shownDocument(await storeOver(files))).toEqual({
    ...original,
    schemaVersion: 3,
    settings: {
      ...original.settings,
      lowerPitch: false,
      voice: 'id:local.it.1',
    },
  });
});
