/**
 * The Speaker adapter over the VoxSpeech Turbo Native Module. The native
 * module is replaced at its boundary by an object with the Codegen shape;
 * this proves the requests the app makes and how it reads native events, not
 * what the device does with them (docs/TESTING.md).
 *
 * @format
 */

import type { Spec, SpeechEventPayload } from '../NativeVoxSpeech';
import { createNativeSpeaker, parseSpeakerEvent } from '../nativeSpeaker';
import type { SpeakerEvent } from '../Speaker';
import { SpeechController } from '../speechController';

type Handler = (payload: SpeechEventPayload) => void | Promise<void>;

/** The native module's JavaScript surface, recording what the app calls. */
function fakeNativeModule() {
  const calls: string[] = [];
  const handlers = new Set<Handler>();
  const module: Spec = {
    prepare: (language, voice) => calls.push(`prepare ${language} ${voice}`),
    listVoices: async () => [],
    voiceStatus: async () => 'available',
    speak: (requestId, text, language) => {
      calls.push(`speak ${requestId} ${text} ${language}`);
    },
    stop: requestId => {
      calls.push(`stop ${requestId}`);
    },
    onSpeechEvent: handler => {
      handlers.add(handler);
      calls.push('subscribe');
      return {
        remove: () => {
          handlers.delete(handler);
          calls.push('remove');
        },
      };
    },
  };
  /** Posts a native event, as the module does on the JavaScript thread. */
  const post = async (payload: unknown) => {
    for (const handler of [...handlers]) {
      await handler(payload as SpeechEventPayload);
    }
  };
  return { module, calls, handlers, post };
}

afterEach(() => {
  jest.useRealTimers();
});

test('prepares speech once without a request, even across a remount', () => {
  const native = fakeNativeModule();
  const controller = new SpeechController(createNativeSpeaker(native.module));
  const detach = controller.attach();
  controller.prepare({ language: 'de-DE', voice: 'female' });
  detach();
  controller.attach();
  controller.prepare({ language: 'de-DE', voice: 'female' });
  expect(native.calls).toEqual([
    'subscribe',
    'prepare de-DE female',
    'remove',
    'subscribe',
  ]);
  expect(controller.getSnapshot().playback.phase).toBe('idle');
});

test('a failed preparation does not block the first letter or its events', async () => {
  const native = fakeNativeModule();
  native.module.prepare = jest.fn(() => {
    throw new Error('preparation unavailable');
  });
  const controller = new SpeechController(createNativeSpeaker(native.module));
  controller.attach();
  controller.prepare({ language: 'it-IT', voice: 'automatic' });
  expect(native.module.prepare).toHaveBeenCalledTimes(1);
  controller.letter('A', { language: 'it-IT', voice: 'automatic' });
  const playback = controller.getSnapshot().playback;
  expect(playback.phase).toBe('pending');
  if (playback.phase !== 'pending') throw new Error('missing request');
  expect(native.calls).toEqual([
    'subscribe',
    `speak ${playback.requestId} A it-IT`,
  ]);
  await native.post({ requestId: playback.requestId, type: 'started' });
  expect(controller.getSnapshot().playback.phase).toBe('speaking');
});

test('speak and cancel reach the native module with the request id, the exact text and the language', () => {
  const native = fakeNativeModule();
  const speaker = createNativeSpeaker(native.module);

  speaker.speak({
    id: 's1-r1',
    text: 'Ho bisogno di una pausa',
    language: 'it-IT',
  });
  speaker.cancel('s1-r1');

  expect(native.calls).toEqual([
    'speak s1-r1 Ho bisogno di una pausa it-IT',
    'stop s1-r1',
  ]);
});

test('native events reach every listener as typed Speaker events, in order', async () => {
  const native = fakeNativeModule();
  const speaker = createNativeSpeaker(native.module);
  const first: SpeakerEvent[] = [];
  const second: SpeakerEvent[] = [];
  speaker.subscribe(event => first.push(event));
  speaker.subscribe(event => second.push(event));

  await native.post({ requestId: 'r1', type: 'started' });
  await native.post({ requestId: 'r1', type: 'cancelled', reason: 'replaced' });
  await native.post({ requestId: 'r2', type: 'finished' });
  await native.post({
    requestId: 'r3',
    type: 'failed',
    error: 'voiceUnavailable',
  });

  const expected: SpeakerEvent[] = [
    { type: 'started', requestId: 'r1' },
    { type: 'cancelled', requestId: 'r1', reason: 'replaced' },
    { type: 'finished', requestId: 'r2' },
    { type: 'failed', requestId: 'r3', error: 'voiceUnavailable' },
  ];
  expect(first).toEqual(expected);
  expect(second).toEqual(expected);
});

test('listeners share one native subscription, removed with the last listener', async () => {
  const native = fakeNativeModule();
  const speaker = createNativeSpeaker(native.module);
  const events: SpeakerEvent[] = [];

  const stopFirst = speaker.subscribe(event => events.push(event));
  const stopSecond = speaker.subscribe(() => {});
  expect(native.handlers.size).toBe(1);

  stopFirst();
  expect(native.handlers.size).toBe(1);
  await native.post({ requestId: 'r1', type: 'started' });
  expect(events).toHaveLength(0);

  stopSecond();
  expect(native.handlers.size).toBe(0);
  expect(native.calls.filter(call => call === 'subscribe')).toHaveLength(1);
  expect(native.calls.filter(call => call === 'remove')).toHaveLength(1);
});

describe('reading native events', () => {
  test.each([
    ['started', { requestId: 'r', type: 'started' }],
    ['finished', { requestId: 'r', type: 'finished' }],
  ])('%s', (_name, payload) => {
    expect(parseSpeakerEvent(payload)).toEqual({
      type: payload.type,
      requestId: 'r',
    });
  });

  test.each([
    'replaced',
    'stopped',
    'interrupted',
    'background',
    'system',
  ] as const)('cancelled (%s)', reason => {
    expect(
      parseSpeakerEvent({ requestId: 'r', type: 'cancelled', reason }),
    ).toEqual({ type: 'cancelled', requestId: 'r', reason });
  });

  test.each([
    'voiceUnavailable',
    'audioSessionFailed',
    'startTimeout',
    'completionUnconfirmed',
    'speechTimeout',
    'synthesizerFailed',
    'invalidRequest',
  ] as const)('failed (%s)', error => {
    expect(
      parseSpeakerEvent({ requestId: 'r', type: 'failed', error }),
    ).toEqual({ type: 'failed', requestId: 'r', error });
  });

  // A terminal event is never dropped: losing it would leave the card
  // pending for ever.
  test('a terminal event with an unknown reason or error is kept, with a generic one', () => {
    expect(
      parseSpeakerEvent({ requestId: 'r', type: 'cancelled', reason: 'new' }),
    ).toEqual({ type: 'cancelled', requestId: 'r', reason: 'system' });
    expect(parseSpeakerEvent({ requestId: 'r', type: 'cancelled' })).toEqual({
      type: 'cancelled',
      requestId: 'r',
      reason: 'system',
    });
    expect(
      parseSpeakerEvent({ requestId: 'r', type: 'failed', error: 'new' }),
    ).toEqual({ type: 'failed', requestId: 'r', error: 'synthesizerFailed' });
    expect(parseSpeakerEvent({ requestId: 'r', type: 'failed' })).toEqual({
      type: 'failed',
      requestId: 'r',
      error: 'synthesizerFailed',
    });
  });

  test.each([
    ['no payload', undefined],
    ['not an object', 'started'],
    ['no request id', { type: 'started' }],
    ['an empty request id', { requestId: '', type: 'finished' }],
    ['a request id that is not a string', { requestId: 7, type: 'finished' }],
    ['an unknown type', { requestId: 'r', type: 'paused' }],
  ])('an event with %s is ignored', (_name, payload) => {
    expect(parseSpeakerEvent(payload)).toBeNull();
  });

  test('an unreadable native event reaches no listener', async () => {
    const native = fakeNativeModule();
    const speaker = createNativeSpeaker(native.module);
    const events: SpeakerEvent[] = [];
    speaker.subscribe(event => events.push(event));

    await native.post({ type: 'started' });
    await native.post(null);

    expect(events).toHaveLength(0);
  });
});

// W-J1 (M1.1): a request that started and whose end the synthesizer never
// reports is ended by the native watchdog with a typed failure, never as
// finished; the card is then free to be activated again.
describe('a request ended by the native watchdog', () => {
  test.each(['completionUnconfirmed', 'speechTimeout'] as const)(
    '%s ends the speaking card with that failure, and the card can speak again',
    async error => {
      const native = fakeNativeModule();
      const controller = new SpeechController(
        createNativeSpeaker(native.module),
      );
      controller.attach();
      const card = { id: 'card-aiuto', text: 'Aiuto' };

      expect(controller.activate(card)).toBe('accepted');
      const { playback } = controller.getSnapshot();
      const id = playback.phase === 'pending' ? playback.requestId : '';
      expect(id).not.toBe('');
      await native.post({ requestId: id, type: 'started' });
      expect(controller.activate(card)).toBe('ignored');

      await native.post({ requestId: id, type: 'failed', error });

      expect(controller.getSnapshot()).toEqual({
        playback: { phase: 'idle' },
        failure: { cardId: card.id, requestId: id, error },
      });
      expect(controller.activate(card)).toBe('accepted');
      expect(
        native.calls.filter(call => call.startsWith('speak')),
      ).toHaveLength(2);
    },
  );
});

describe('without a native module', () => {
  test('every request fails asynchronously as module unavailable', () => {
    jest.useFakeTimers();
    const speaker = createNativeSpeaker(null);
    const events: SpeakerEvent[] = [];
    speaker.subscribe(event => events.push(event));

    speaker.speak({ id: 'r1', text: 'Sì', language: 'it-IT' });
    expect(events).toHaveLength(0);

    jest.runAllTimers();
    expect(events).toEqual([
      { type: 'failed', requestId: 'r1', error: 'moduleUnavailable' },
    ]);
    expect(() => speaker.cancel('r1')).not.toThrow();
  });

  test('Jest has no VoxSpeech module, so the default adapter reports it', () => {
    jest.useFakeTimers();
    const speaker = createNativeSpeaker();
    const events: SpeakerEvent[] = [];
    speaker.subscribe(event => events.push(event));

    speaker.speak({ id: 'r1', text: 'Sì', language: 'it-IT' });
    jest.runAllTimers();

    expect(events).toEqual([
      { type: 'failed', requestId: 'r1', error: 'moduleUnavailable' },
    ]);
  });

  test('a native call that throws is reported as a failure, not thrown', () => {
    jest.useFakeTimers();
    const native = fakeNativeModule();
    const broken: Spec = {
      ...native.module,
      speak: () => {
        throw new Error('native failure');
      },
      stop: () => {
        throw new Error('native failure');
      },
    };
    const speaker = createNativeSpeaker(broken);
    const events: SpeakerEvent[] = [];
    speaker.subscribe(event => events.push(event));

    expect(() =>
      speaker.speak({ id: 'r1', text: 'Sì', language: 'it-IT' }),
    ).not.toThrow();
    expect(() => speaker.cancel('r1')).not.toThrow();
    jest.runAllTimers();

    expect(events).toEqual([
      { type: 'failed', requestId: 'r1', error: 'moduleUnavailable' },
    ]);
  });
});

test('voice preference and actual fallback cross the native boundary unchanged', async () => {
  const native = fakeNativeModule();
  const speak = jest.spyOn(native.module, 'speak');
  const status = jest
    .spyOn(native.module, 'voiceStatus')
    .mockResolvedValue('fallback');
  const speaker = createNativeSpeaker(native.module);
  const options = { language: 'de-DE', voice: 'female' } as const;
  expect(await speaker.voiceStatus(options)).toBe('fallback');
  expect(status).toHaveBeenCalledWith('de-DE', 'female');
  speaker.speak({ id: 's', text: 'Hallo', ...options });
  expect(speak).toHaveBeenCalledWith(
    's',
    'Hallo',
    'de-DE',
    'female',
    false,
    false,
  );
  expect(
    parseSpeakerEvent({
      type: 'started',
      requestId: 's',
      voiceFallback: 'true',
    }),
  ).toEqual({ requestId: 's', type: 'started', voiceFallback: true });
  status.mockRejectedValue(new Error('no reply'));
  expect(await speaker.voiceStatus(options)).toBe('unknown');
});

test('named previews use normal pitch and strict preview in the native call', () => {
  const native = fakeNativeModule();
  const speak = jest.spyOn(native.module, 'speak');
  const speaker = createNativeSpeaker(native.module);
  speaker.speak({
    id: 's',
    text: 'Hi',
    language: 'en-US',
    voice: 'id:abc',
    preview: true,
  });
  expect(speak).toHaveBeenCalledWith('s', 'Hi', 'en-US', 'id:abc', false, true);
});

test('inventory differentiates empty, missing bridge, malformed and ambiguous results', async () => {
  const native = fakeNativeModule();
  const voice = {
    identifier: 'abc',
    name: 'Alex',
    quality: 'default',
    gender: 'unspecified',
  };
  const list = jest
    .spyOn(native.module, 'listVoices')
    .mockResolvedValueOnce([voice])
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ ...voice, gender: '?' }])
    .mockResolvedValueOnce([voice, voice])
    .mockRejectedValueOnce(new Error('no reply'));
  const speaker = createNativeSpeaker(native.module);
  expect(await speaker.listVoices('en-US')).toEqual([voice]);
  expect(list).toHaveBeenCalledWith('en-US');
  expect(await speaker.listVoices('en-US')).toEqual([]);
  expect(await speaker.listVoices('en-US')).toBeNull();
  expect(await speaker.listVoices('en-US')).toBeNull();
  expect(await speaker.listVoices('en-US')).toBeNull();
  expect(await createNativeSpeaker(null).listVoices('en-US')).toBeNull();
});
