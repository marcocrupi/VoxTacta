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
    version: 1,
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
  expect(saved).toEqual('{"version":1,"enabled":true,"models":{}}');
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
  const ongoing = store.read('it', 'VORREI IL CUSCINO');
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
  expect(writes.join('')).not.toMatch(/segreto|vorrei il cuscino/i);
});
