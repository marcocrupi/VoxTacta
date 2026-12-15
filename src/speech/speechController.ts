/**
 * The speech controller: the D6 policy over a Speaker, and the playback state
 * that the communication screen shows (docs/PRODUCT.md#d6-speech-concurrency,
 * docs/INVARIANTS.md#speech-s).
 *
 * Pure TypeScript: no React, React Native or native imports. Components read
 * it with useSyncExternalStore (subscribe, getSnapshot).
 *
 * @format
 */

import type { Speaker, SpeakerEvent, SpeechError } from './Speaker';

/** The only speech language (D7): an offline Italian voice, no fallback. */
export const SPEECH_LANGUAGE = 'it-IT';

/** What a card asks to speak: its identity and its label. */
export type CardSpeech = { readonly id: string; readonly text: string };

/**
 * Pending: the device accepted the request but has not reported its start.
 * Speaking: the device reported its start. Both end when the request settles.
 */
export type Playback =
  | { readonly phase: 'idle' }
  | {
      readonly phase: 'pending' | 'speaking';
      readonly cardId: string;
      readonly requestId: string;
    };

/** The last request that failed, until speech starts or the visit ends. */
export type SpeechFailure = {
  readonly cardId: string;
  readonly requestId: string;
  readonly error: SpeechError;
};

export type SpeechSnapshot = {
  readonly playback: Playback;
  readonly failure: SpeechFailure | null;
};

export type ActivationResult = 'accepted' | 'ignored';

const IDLE: Playback = { phase: 'idle' };

/** Distinguishes the request ids of controllers in the same JS runtime. */
let controllerCount = 0;

/**
 * Applies D6 to card activations:
 *
 * - the latest distinct card wins: activating another card replaces the
 *   request in progress (the Speaker replaces it on the device), with no
 *   queue;
 * - activating the card whose request is pending or speaking is ignored;
 * - once a request has settled, the same card can be spoken again;
 * - a cancellation (interruption, background, system) ends the request and is
 *   never replayed; a failure is reported and never shown as speech;
 * - only events of the current request change the state: the settlement or
 *   the delayed start of a replaced or cancelled request is ignored (S-4).
 *
 * "Speaking" follows the device: it starts only with the device's start
 * event, never with the acceptance of the request.
 */
export class SpeechController {
  private snapshot: SpeechSnapshot = { playback: IDLE, failure: null };
  private readonly listeners = new Set<() => void>();
  private unsubscribeSpeaker: (() => void) | null = null;
  private readonly idPrefix: string;
  private requestCount = 0;

  constructor(
    private readonly speaker: Speaker,
    private readonly language: string = SPEECH_LANGUAGE,
  ) {
    controllerCount += 1;
    this.idPrefix = `s${controllerCount}`;
  }

  /**
   * Starts listening to the Speaker. Returns the function that stops
   * listening and cancels the request in progress. Attaching again while
   * attached does nothing more.
   */
  attach = (): (() => void) => {
    if (!this.unsubscribeSpeaker) {
      this.unsubscribeSpeaker = this.speaker.subscribe(this.onSpeakerEvent);
    }
    return this.detach;
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SpeechSnapshot => this.snapshot;

  /** A user's activation of a card (S-1). */
  activate(card: CardSpeech): ActivationResult {
    const { playback } = this.snapshot;
    if (playback.phase !== 'idle' && playback.cardId === card.id) {
      return 'ignored';
    }
    this.requestCount += 1;
    const requestId = `${this.idPrefix}-r${this.requestCount}`;
    // The state changes before the request leaves, so that no event of the
    // new request can find an older state.
    this.update({
      playback: { phase: 'pending', cardId: card.id, requestId },
      failure: this.snapshot.failure,
    });
    this.speaker.speak({
      id: requestId,
      text: card.text,
      language: this.language,
    });
    return 'accepted';
  }

  /** A visit ends even if its final request already failed. */
  leaveScreen(): void {
    this.cancel();
    if (this.snapshot.failure) {
      this.update({ playback: IDLE, failure: null });
    }
  }

  /** Stops the request in progress, if any; its settlement is ignored. */
  cancel(): void {
    const { playback } = this.snapshot;
    if (playback.phase === 'idle') {
      return;
    }
    this.update({ playback: IDLE, failure: this.snapshot.failure });
    this.speaker.cancel(playback.requestId);
  }

  private detach = (): void => {
    this.cancel();
    this.unsubscribeSpeaker?.();
    this.unsubscribeSpeaker = null;
  };

  private onSpeakerEvent = (event: SpeakerEvent): void => {
    const { playback, failure } = this.snapshot;
    if (playback.phase === 'idle' || event.requestId !== playback.requestId) {
      return;
    }
    switch (event.type) {
      case 'started':
        if (playback.phase === 'pending') {
          this.update({
            playback: { ...playback, phase: 'speaking' },
            failure: null,
          });
        }
        return;
      case 'finished':
      case 'cancelled':
        this.update({ playback: IDLE, failure });
        return;
      case 'failed':
        this.update({
          playback: IDLE,
          failure: {
            cardId: playback.cardId,
            requestId: playback.requestId,
            error: event.error,
          },
        });
        return;
    }
  };

  private update(snapshot: SpeechSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of [...this.listeners]) {
      listener();
    }
  }
}
