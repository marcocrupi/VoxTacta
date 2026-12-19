import { AdaptiveStore } from '../adaptiveStore';

function deferred<T>() {
  let finish!: (value: T) => void;
  return {
    promise: new Promise<T>(resolve => {
      finish = resolve;
    }),
    resolve: (value: T) => finish(value),
  };
}

test('late read and stale write settlements cannot restore reset data or undo the latest switch', async () => {
  const initial = deferred<{ status: string; text: string }>();
  const write = deferred<{ status: string }>();
  const io = {
    readAdaptive: () => initial.promise,
    writeAdaptive: jest
      .fn(async (_text: string) => ({ status: 'written' }))
      .mockImplementationOnce(() => write.promise),
  };
  const store = new AdaptiveStore(io);
  const loading = store.load();
  const resetting = store.reset();
  initial.resolve({
    status: 'text',
    text: '{"version":1,"enabled":true,"models":{}}',
  });
  await loading;
  expect(store.snapshot().data.enabled).toBe(false);
  await store.setEnabled(true);
  await store.setEnabled(false);
  write.resolve({ status: 'failed' });
  await resetting;
  expect(store.snapshot().status).toBe('ready');
  expect(store.snapshot().data).toEqual({
    version: 2,
    enabled: false,
    models: {},
  });
});

test('serial bridge receives reset after the in-flight write, regardless of promise ordering', async () => {
  const delayed = deferred<{ status: string }>();
  const io = {
    readAdaptive: async () => ({ status: 'missing' }),
    writeAdaptive: jest.fn(async (_text: string) => ({ status: 'written' })),
  };
  const store = new AdaptiveStore(io);
  await store.load();
  await store.setEnabled(true);
  store.edit('it', true, false);
  io.writeAdaptive.mockImplementationOnce(() => delayed.promise);
  const pending = store.read('it', 'ZEFULI');
  await store.reset();
  delayed.resolve({ status: 'written' });
  await pending;
  await store.read('it', 'ZEFULI');
  expect(
    io.writeAdaptive.mock.calls.map(([text]) => text.includes('zefuli')),
  ).toEqual([false, true, false]);
  expect(store.snapshot().data.models).toEqual({});
});

test('corrupt data never grants consent, and failures stay local and retryable', async () => {
  const io = {
    readAdaptive: async () => ({ status: 'text', text: '{"enabled":true' }),
    writeAdaptive: jest.fn(async (_text: string) => ({ status: 'written' })),
  };
  const store = new AdaptiveStore(io);
  await store.load();
  expect(store.snapshot().status).toBe('unavailable');
  await store.read('it', 'SEGRETO');
  expect(io.writeAdaptive).not.toHaveBeenCalled();
  await store.reset();
  await store.setEnabled(true);
  store.edit('it', true, false);
  await store.read('it', 'ZEFULI');
  io.writeAdaptive.mockRejectedValueOnce(new Error());
  await store.setEnabled(false);
  expect(store.snapshot().data.enabled).toBe(false);
  expect(store.snapshot().status).toBe('failed');
  expect(store.snapshot().data.models.it?.words).toEqual([['zefuli', 1]]);
  await store.retry();
  expect(store.snapshot().status).toBe('ready');
  expect(io.writeAdaptive.mock.calls.at(-1)?.[0]).toContain('"enabled":false');
});

test('five languages, no mixed or pre-consent drafts, retained while off and cleared together', async () => {
  let saved = '';
  const io = {
    readAdaptive: async () =>
      saved ? { status: 'text', text: saved } : { status: 'missing' },
    writeAdaptive: async (text: string) => {
      saved = text;
      return { status: 'written' };
    },
  };
  const store = new AdaptiveStore(io);
  await store.load();
  store.edit('it', true, false);
  await store.setEnabled(true);
  await store.read('it', 'PRIMA');
  store.edit('it', true, false);
  await store.read('es', 'DOPO');
  store.edit('es', false, false);
  await store.read('it', 'MISTO');
  expect(store.snapshot().data.models).toEqual({});
  for (const lang of ['it', 'en', 'fr', 'de', 'es'] as const) {
    store.edit(lang, true, false);
    await store.read(lang, 'NOME' + lang);
    expect(store.snapshot().data.models[lang]?.words).toEqual([
      ['nome' + lang, 1],
    ]);
  }
  await store.setEnabled(false);
  const other = new AdaptiveStore(io);
  await other.load();
  expect(other.snapshot().data).toEqual(store.snapshot().data);
  await other.setEnabled(true);
  expect(Object.keys(other.snapshot().data.models)).toHaveLength(5);
  await other.reset();
  expect(saved).toEqual('{"version":2,"enabled":true,"models":{}}');
});

test('turning off during an outstanding write stops new Reads synchronously and retains the prior aggregate', async () => {
  const pending = deferred<{ status: string }>();
  const io = {
    readAdaptive: async () => ({ status: 'missing' }),
    writeAdaptive: jest.fn(async (_text: string) => ({ status: 'written' })),
  };
  const store = new AdaptiveStore(io);
  await store.load();
  await store.setEnabled(true);
  store.edit('it', true, false);
  io.writeAdaptive.mockImplementationOnce(() => pending.promise);
  const ongoing = store.read('it', 'VORREI IL CUSCINO BLU');
  const disabled = store.setEnabled(false);
  expect(store.snapshot().data.enabled).toBe(false);
  store.edit('it', true, false);
  await store.read('it', 'SEGRETO');
  pending.resolve({ status: 'written' });
  await Promise.all([ongoing, disabled]);
  const writes = io.writeAdaptive.mock.calls.map(([text]) => text);
  expect(writes).toHaveLength(3);
  expect(writes.at(-1)).toContain('"enabled":false');
  expect(writes.at(-1)).toContain('cuscino');
  // P4 stores three-word sequences verbatim. The four-word message is not
  // one stored string, yet its overlapping sequences can rebuild it: the
  // negative check covers only the literal text. The Read made after
  // turning off is not stored at all.
  expect(writes.at(-1)).toContain('vorrei il cuscino');
  expect(writes.join('')).not.toMatch(/segreto|vorrei il cuscino blu/i);
});

function memory(initial = '') {
  let saved = initial;
  return {
    saved: () => saved,
    io: {
      readAdaptive: async () =>
        saved ? { status: 'text', text: saved } : { status: 'missing' },
      writeAdaptive: jest.fn(async (text: string) => {
        saved = text;
        return { status: 'written' };
      }),
    },
  };
}

test('P3 statistics load as version 2 without a rewrite and keep words, pairs and the switch', async () => {
  const p3 = JSON.stringify({
    version: 1,
    enabled: true,
    models: {
      it: {
        step: 3,
        words: [
          ['cambiare', 2],
          ['voglio', 2],
        ],
        pairs: [['voglio cambiare', 2]],
      },
    },
  });
  const file = memory(p3);
  const store = new AdaptiveStore(file.io);
  await store.load();
  expect(store.snapshot()).toEqual({
    status: 'ready',
    data: {
      version: 2,
      enabled: true,
      models: {
        it: {
          step: 3,
          words: [
            ['cambiare', 2],
            ['voglio', 2],
          ],
          pairs: [['voglio cambiare', 2]],
          triples: [],
        },
      },
    },
  });
  expect(file.io.writeAdaptive).not.toHaveBeenCalled();
  store.edit('it', true, false);
  await store.read('it', 'VOGLIO CAMBIARE CANALE');
  expect(JSON.parse(file.saved())).toEqual({
    version: 2,
    enabled: true,
    models: {
      it: {
        step: 4,
        words: [
          ['cambiare', 3],
          ['voglio', 3],
          ['canale', 1],
        ],
        pairs: [
          ['voglio cambiare', 3],
          ['cambiare canale', 1],
        ],
        triples: [['voglio cambiare canale', 1]],
      },
    },
  });
  const restarted = new AdaptiveStore(file.io);
  await restarted.load();
  expect(restarted.snapshot().data).toEqual(JSON.parse(file.saved()));
});

test('two-word contexts stay in their language and composition, and reset clears them everywhere', async () => {
  const file = memory();
  const store = new AdaptiveStore(file.io);
  await store.load();
  await store.setEnabled(true);
  for (let i = 0; i < 2; i++) {
    store.edit('it', true, false);
    await store.read('it', 'VOGLIO CAMBIARE CANALE');
    store.edit('it', false, true);
  }
  store.edit('es', true, false);
  await store.read('es', 'QUIERO CAMBIAR CANAL');
  // A language change during the composition revokes it.
  store.edit('it', false, false);
  await store.read('it', 'QUIERO CAMBIAR CANAL OTRA');
  // Separate compositions never join into one context.
  store.edit('it', false, true);
  store.edit('it', true, false);
  await store.read('it', 'VOGLIO');
  store.edit('it', false, true);
  store.edit('it', true, false);
  await store.read('it', 'CAMBIARE POSTO');
  const { models } = JSON.parse(file.saved());
  expect(models.it.triples).toEqual([['voglio cambiare canale', 2]]);
  expect(models.es.triples).toEqual([['quiero cambiar canal', 1]]);
  expect(file.saved()).not.toMatch(/otra|voglio cambiare posto/);
  await store.setEnabled(false);
  store.edit('it', true, false);
  await store.read('it', 'VOGLIO CAMBIARE MAGLIETTA');
  expect(file.saved()).not.toContain('maglietta');
  await store.reset();
  expect(file.saved()).toBe('{"version":2,"enabled":false,"models":{}}');
});

test('a new installation learns by default, an explicit off persists and unreadable data stays off', async () => {
  const file = memory();
  const store = new AdaptiveStore(file.io);
  await store.load();
  expect(store.snapshot()).toEqual({
    status: 'ready',
    data: { version: 2, enabled: true, models: {} },
  });
  expect(file.io.writeAdaptive).not.toHaveBeenCalled();
  store.edit('it', true, false);
  await store.read('it', 'CIAO');
  expect(JSON.parse(file.saved()).models.it.words).toEqual([['ciao', 1]]);
  await store.setEnabled(false);
  const restarted = new AdaptiveStore(file.io);
  await restarted.load();
  expect(restarted.snapshot().data.enabled).toBe(false);
  await restarted.reset();
  expect(file.saved()).toBe('{"version":2,"enabled":false,"models":{}}');

  for (const readAdaptive of [
    async () => ({ status: 'text', text: '{"version":2,"enabled":true' }),
    async () => ({ status: 'unreadable' }),
    async () => {
      throw new Error('bridge');
    },
  ]) {
    const writeAdaptive = jest.fn(async () => ({ status: 'written' }));
    const broken = new AdaptiveStore({ readAdaptive, writeAdaptive });
    await broken.load();
    expect(broken.snapshot()).toEqual({
      status: 'unavailable',
      data: { version: 2, enabled: false, models: {} },
    });
    broken.edit('it', true, false);
    await broken.read('it', 'SEGRETO');
    expect(writeAdaptive).not.toHaveBeenCalled();
  }
});
