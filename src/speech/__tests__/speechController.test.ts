/**
 * The D6 speech policy (V-S1) against the in-memory Speaker, whose events the
 * tests deliver when they choose.
 *
 * @format
 */

import type { Speaker } from '../Speaker';
import { FakeSpeaker } from '../testing/FakeSpeaker';
import {
  SPEECH_LANGUAGE,
  SpeechController,
  type CardSpeech,
  type SpeechSnapshot,
} from '../speechController';

const si: CardSpeech = { id: 'card-si', text: 'Sì' };
const no: CardSpeech = { id: 'card-no', text: 'No' };
const acqua: CardSpeech = { id: 'card-acqua', text: 'Acqua' };
// Same label as `si`, different card.
const siAgain: CardSpeech = { id: 'card-si-2', text: 'Sì' };

function setup() {
  const speaker = new FakeSpeaker();
  const controller = new SpeechController(speaker);
  const detach = controller.attach();
  return { speaker, controller, detach };
}

function phaseOf(snapshot: SpeechSnapshot) {
  const { playback } = snapshot;
  return playback.phase === 'idle'
    ? 'idle'
    : `${playback.phase}:${playback.cardId}`;
}

describe('activation', () => {
  test('one activation sends one request with the card text in Italian', () => {
    const { speaker, controller } = setup();

    expect(controller.activate(si)).toBe('accepted');

    expect(speaker.requests).toHaveLength(1);
    expect(speaker.requests[0]).toMatchObject({
      text: 'Sì',
      language: SPEECH_LANGUAGE,
    });
    expect(SPEECH_LANGUAGE).toBe('it-IT');
  });

  test('an accepted request is pending, not speaking, until the device starts it', () => {
    const { speaker, controller } = setup();

    controller.activate(si);
    expect(phaseOf(controller.getSnapshot())).toBe('pending:card-si');

    speaker.start();
    // Queued on the device but not delivered yet: still pending.
    expect(phaseOf(controller.getSnapshot())).toBe('pending:card-si');

    speaker.deliver();
    expect(phaseOf(controller.getSnapshot())).toBe('speaking:card-si');
  });

  test('completion returns to idle', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.finish();
    speaker.deliver();

    expect(controller.getSnapshot()).toEqual({
      playback: { phase: 'idle' },
      failure: null,
    });
  });

  test('a request that finishes without a start event also ends', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.finish();
    speaker.deliver();

    expect(phaseOf(controller.getSnapshot())).toBe('idle');
  });

  test('request ids are unique, also across controllers', () => {
    const first = setup();
    const second = setup();
    first.controller.activate(si);
    first.controller.activate(no);
    second.controller.activate(si);

    const ids = [...first.speaker.requests, ...second.speaker.requests].map(
      request => request.id,
    );
    expect(new Set(ids).size).toBe(3);
    expect(ids.every(id => id.length > 0)).toBe(true);
  });
});

describe('the same card', () => {
  test('is ignored while its request is pending', () => {
    const { speaker, controller } = setup();
    controller.activate(si);

    expect(controller.activate(si)).toBe('ignored');
    expect(speaker.requests).toHaveLength(1);
    expect(speaker.cancels).toHaveLength(0);
  });

  test('is ignored while it is speaking', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.deliver();

    expect(controller.activate(si)).toBe('ignored');
    expect(speaker.requests).toHaveLength(1);
    expect(phaseOf(controller.getSnapshot())).toBe('speaking:card-si');
  });

  test('can be spoken again once its speech has completed', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.finish();
    speaker.deliver();

    expect(controller.activate(si)).toBe('accepted');
    expect(speaker.requests).toHaveLength(2);
    expect(speaker.requests[1].id).not.toBe(speaker.requests[0].id);
  });

  test.each([
    ['failed', (speaker: FakeSpeaker) => speaker.fail('startTimeout')],
    ['interrupted', (speaker: FakeSpeaker) => speaker.interrupt()],
    [
      'cancelled by the background',
      (speaker: FakeSpeaker) => speaker.interrupt('background'),
    ],
  ])('can be spoken again after its request %s', (_name, settle) => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.deliver();
    settle(speaker);
    speaker.deliver();

    expect(controller.activate(si)).toBe('accepted');
    expect(speaker.requests).toHaveLength(2);
  });

  test('is a card identity, not a label: two cards with the same label are distinct', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.deliver();

    expect(controller.activate(siAgain)).toBe('accepted');
    expect(speaker.requests.map(request => request.text)).toEqual(['Sì', 'Sì']);
    expect(phaseOf(controller.getSnapshot())).toBe('pending:card-si-2');
  });
});

describe('a different card', () => {
  test('replaces the speaking card at once, without a queue', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.deliver();

    expect(controller.activate(no)).toBe('accepted');

    expect(speaker.requests.map(request => request.text)).toEqual(['Sì', 'No']);
    // Replacing is the device's job: speak() replaces the current request.
    expect(speaker.currentRequest?.text).toBe('No');
    expect(phaseOf(controller.getSnapshot())).toBe('pending:card-no');

    // The replaced request settles first; it does not touch the new one.
    speaker.deliver();
    expect(phaseOf(controller.getSnapshot())).toBe('pending:card-no');
    speaker.start();
    speaker.deliver();
    expect(phaseOf(controller.getSnapshot())).toBe('speaking:card-no');
  });

  test('replaces a pending card too', () => {
    const { speaker, controller } = setup();
    controller.activate(si);

    expect(controller.activate(no)).toBe('accepted');
    expect(speaker.requests).toHaveLength(2);
    expect(phaseOf(controller.getSnapshot())).toBe('pending:card-no');
  });

  test('A, B, A: the latest distinct card wins each time', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    controller.activate(no);
    expect(controller.activate(si)).toBe('accepted');

    expect(speaker.requests.map(request => request.text)).toEqual([
      'Sì',
      'No',
      'Sì',
    ]);
    speaker.deliver();
    speaker.start();
    speaker.deliver();
    expect(controller.getSnapshot().playback).toEqual({
      phase: 'speaking',
      cardId: 'card-si',
      requestId: speaker.requests[2].id,
    });
  });
});

describe('late and stale events', () => {
  test('rapid A, B, C: only C changes the state; every late event of A and B is ignored', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    controller.activate(no);
    controller.activate(acqua);
    const [a, b, c] = speaker.requests.map(request => request.id);
    expect(speaker.requests).toHaveLength(3);

    speaker.queueEvent({ type: 'started', requestId: a });
    speaker.queueEvent({ type: 'started', requestId: b });
    speaker.queueEvent({ type: 'finished', requestId: b });
    speaker.queueEvent({
      type: 'failed',
      requestId: a,
      error: 'audioSessionFailed',
    });
    speaker.queueEvent({ type: 'cancelled', requestId: a, reason: 'system' });
    speaker.deliver();

    expect(controller.getSnapshot()).toEqual({
      playback: { phase: 'pending', cardId: 'card-acqua', requestId: c },
      failure: null,
    });

    speaker.start();
    speaker.deliver();
    expect(phaseOf(controller.getSnapshot())).toBe('speaking:card-acqua');

    // Late settlements after C has started still change nothing.
    speaker.queueEvent({ type: 'finished', requestId: a });
    speaker.queueEvent({ type: 'cancelled', requestId: b, reason: 'replaced' });
    speaker.deliver();
    expect(phaseOf(controller.getSnapshot())).toBe('speaking:card-acqua');
  });

  test('a delayed start of a replaced request never shows it as speaking', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    const a = speaker.requests[0].id;
    controller.activate(no);

    speaker.deliver();
    speaker.queueEvent({ type: 'started', requestId: a });
    speaker.deliver();

    expect(phaseOf(controller.getSnapshot())).toBe('pending:card-no');
  });

  test('events of unknown requests are ignored, also while idle', () => {
    const { speaker, controller } = setup();
    speaker.queueEvent({ type: 'started', requestId: 'unknown' });
    speaker.queueEvent({
      type: 'failed',
      requestId: 'unknown',
      error: 'voiceUnavailable',
    });
    speaker.deliver();

    expect(controller.getSnapshot()).toEqual({
      playback: { phase: 'idle' },
      failure: null,
    });
  });

  test('a repeated start event changes nothing', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.start();
    speaker.deliver();

    expect(phaseOf(controller.getSnapshot())).toBe('speaking:card-si');
  });

  test('an event after the request settled is ignored, even if it is the same request', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    const a = speaker.requests[0].id;
    speaker.start();
    speaker.finish();
    speaker.deliver();

    speaker.queueEvent({ type: 'started', requestId: a });
    speaker.queueEvent({
      type: 'failed',
      requestId: a,
      error: 'startTimeout',
    });
    speaker.deliver();

    expect(controller.getSnapshot()).toEqual({
      playback: { phase: 'idle' },
      failure: null,
    });
  });
});

describe('failures', () => {
  test('a request settled inside speak() still settles: the card never stays pending', () => {
    // A Speaker that breaks the asynchronous contract and fails at once.
    let listener: Parameters<Speaker['subscribe']>[0] = () => {};
    const eager: Speaker = {
      listVoices: async () => [],
      voiceStatus: async () => 'available',
      speak: request =>
        listener({
          type: 'failed',
          requestId: request.id,
          error: 'voiceUnavailable',
        }),
      cancel: () => {},
      subscribe: next => {
        listener = next;
        return () => {};
      },
    };
    const controller = new SpeechController(eager);
    controller.attach();

    controller.activate(si);

    expect(controller.getSnapshot()).toMatchObject({
      playback: { phase: 'idle' },
      failure: { cardId: 'card-si', error: 'voiceUnavailable' },
    });
  });

  test('an unavailable Italian voice is reported, never shown as speech', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.fail('voiceUnavailable');
    speaker.deliver();

    expect(controller.getSnapshot()).toEqual({
      playback: { phase: 'idle' },
      failure: {
        cardId: 'card-si',
        requestId: speaker.requests[0].id,
        error: 'voiceUnavailable',
      },
    });
  });

  test('a failed replacement reports the failure of the new card; the replaced one stays silent', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.deliver();
    controller.activate(no);
    const a = speaker.requests[0].id;
    speaker.fail('audioSessionFailed');
    speaker.deliver();
    // Late events of the replaced request.
    speaker.queueEvent({ type: 'started', requestId: a });
    speaker.queueEvent({ type: 'finished', requestId: a });
    speaker.deliver();

    expect(controller.getSnapshot()).toEqual({
      playback: { phase: 'idle' },
      failure: {
        cardId: 'card-no',
        requestId: speaker.requests[1].id,
        error: 'audioSessionFailed',
      },
    });
  });

  test('the failure stays visible while a new request is pending and clears when speech starts', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.fail('voiceUnavailable');
    speaker.deliver();

    controller.activate(no);
    expect(controller.getSnapshot().failure?.error).toBe('voiceUnavailable');

    speaker.start();
    speaker.deliver();
    expect(controller.getSnapshot().failure).toBeNull();
    expect(phaseOf(controller.getSnapshot())).toBe('speaking:card-no');
  });

  test('a new failure replaces the previous one', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.fail('voiceUnavailable');
    speaker.deliver();
    const first = controller.getSnapshot().failure;

    controller.activate(si);
    speaker.fail('startTimeout');
    speaker.deliver();

    const second = controller.getSnapshot().failure;
    expect(second).toEqual({
      cardId: 'card-si',
      requestId: speaker.requests[1].id,
      error: 'startTimeout',
    });
    expect(second).not.toBe(first);
  });
});

describe('interruption, background and disposal', () => {
  test.each(['interrupted', 'background', 'system'] as const)(
    'a cancellation (%s) ends the speech and is never replayed',
    reason => {
      const { speaker, controller } = setup();
      controller.activate(si);
      speaker.start();
      speaker.deliver();

      speaker.interrupt(reason);
      speaker.deliver();

      expect(controller.getSnapshot()).toEqual({
        playback: { phase: 'idle' },
        failure: null,
      });
      expect(speaker.requests).toHaveLength(1);
    },
  );

  test('cancel() stops the current request and ignores its late settlement', () => {
    const { speaker, controller } = setup();
    controller.activate(si);
    speaker.start();
    speaker.deliver();
    const a = speaker.requests[0].id;

    controller.cancel();

    expect(speaker.cancels).toEqual([a]);
    expect(phaseOf(controller.getSnapshot())).toBe('idle');
    speaker.deliver();
    speaker.queueEvent({ type: 'started', requestId: a });
    speaker.deliver();
    expect(phaseOf(controller.getSnapshot())).toBe('idle');
  });

  test('cancel() while idle sends nothing', () => {
    const { speaker, controller } = setup();
    controller.cancel();

    expect(speaker.cancels).toHaveLength(0);
  });

  test('detaching cancels the current request and stops listening', () => {
    const { speaker, controller, detach } = setup();
    controller.activate(si);
    const a = speaker.requests[0].id;

    detach();

    expect(speaker.cancels).toEqual([a]);
    expect(speaker.listenerCount).toBe(0);
    expect(phaseOf(controller.getSnapshot())).toBe('idle');
  });

  test('a controller can attach again after detaching', () => {
    const { speaker, controller, detach } = setup();
    detach();
    const detachAgain = controller.attach();

    controller.activate(si);
    speaker.start();
    speaker.deliver();

    expect(phaseOf(controller.getSnapshot())).toBe('speaking:card-si');
    expect(speaker.listenerCount).toBe(1);
    detachAgain();
  });

  test('attaching twice keeps a single subscription', () => {
    const { speaker, controller } = setup();
    controller.attach();

    expect(speaker.listenerCount).toBe(1);
  });
});

describe('snapshots', () => {
  test('a snapshot changes only when the state changes, and listeners hear about each change', () => {
    const { speaker, controller } = setup();
    const listener = jest.fn();
    const unsubscribe = controller.subscribe(listener);
    const initial = controller.getSnapshot();
    expect(controller.getSnapshot()).toBe(initial);

    controller.activate(si);
    const pending = controller.getSnapshot();
    expect(pending).not.toBe(initial);
    expect(listener).toHaveBeenCalledTimes(1);

    // Ignored activations and stale events change nothing.
    controller.activate(si);
    speaker.queueEvent({ type: 'finished', requestId: 'stale' });
    speaker.deliver();
    expect(controller.getSnapshot()).toBe(pending);
    expect(listener).toHaveBeenCalledTimes(1);

    speaker.start();
    speaker.deliver();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    speaker.finish();
    speaker.deliver();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(phaseOf(controller.getSnapshot())).toBe('idle');
  });
});

describe('keyboard speech', () => {
  const options = { language: 'fr-FR', voice: 'female' } as const;
  test('read preserves every character over multiple chunks and never continues on replacement', () => {
    const { controller, speaker } = setup();
    const text = 'ÉCOLE '.repeat(200);
    controller.read(text, options);
    speaker.finish();
    expect(speaker.requests).toHaveLength(1);
    speaker.deliver();
    expect(speaker.requests).toHaveLength(2);
    speaker.finish();
    speaker.deliver();
    expect(speaker.requests).toHaveLength(3);
    expect(speaker.requests.map(r => r.text).join('')).toEqual(text);
    expect(
      speaker.requests.every(
        r =>
          r.voice === 'female' &&
          r.language === 'fr-FR' &&
          r.text.length <= 500,
      ),
    ).toBe(true);
    controller.read(text, options);
    speaker.finish();
    controller.letter('elle', options);
    speaker.deliver();
    expect(speaker.currentRequest?.text).toBe('elle');
    expect(speaker.requests).toHaveLength(5);
  });
  test('mute only stops letter feedback. Cancellation and stale finish drop subsequent chunks', () => {
    const { controller, speaker } = setup();
    controller.read('A'.repeat(1002), options);
    controller.silenceLetter();
    expect(speaker.cancels).toHaveLength(0);
    speaker.finish();
    controller.leaveScreen();
    speaker.deliver();
    expect(speaker.requests).toHaveLength(1);
    controller.read('B'.repeat(999), options);
    speaker.interrupt('background');
    speaker.deliver();
    expect(speaker.requests).toHaveLength(2);
    controller.letter('bé', options);
    controller.silenceLetter();
    expect(speaker.currentRequest).toBeNull();
  });
});
