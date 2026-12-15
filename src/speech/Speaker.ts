/**
 * The Speaker boundary between the speech policy and the device's speech
 * synthesis (docs/ARCHITECTURE.md#boundaries). It has two implementations:
 * the native adapter over VoxSpeech (nativeSpeaker.ts) and an in-memory fake
 * for Jest (testing/FakeSpeaker.ts), which keeps this contract.
 *
 * Pure types: no React, React Native or native imports.
 *
 * @format
 */

import type { Voice } from '../preferences';
export type VoiceStatus = 'available' | 'missing' | 'fallback' | 'unknown';
export type LocalVoice = {
  readonly identifier: string;
  readonly name: string;
  readonly gender: 'male' | 'female' | 'unspecified';
  readonly quality: 'default' | 'enhanced' | 'premium';
};
export type SpeechOptions = {
  readonly language: string;
  readonly voice: Voice;
};

/** One utterance to speak. The id identifies it in every event. */
export type SpeechRequest = {
  /**
   * Unique in the JavaScript runtime, never reused there. A JavaScript reload
   * starts a new runtime, whose ids may repeat earlier ones; it also starts a
   * new native module, so no event of the old one reaches it.
   */
  readonly id: string;
  /** Spoken exactly as given. */
  readonly text: string;
  /** BCP 47 tag of the only voice language allowed, for example it-IT. */
  readonly language: string;
  readonly voice?: Voice;
  /** A preview must not substitute a different voice. */
  readonly preview?: boolean;
};

/** Why a request ended before it was spoken to its end. */
export type SpeechCancelReason =
  /** A newer request replaced it. */
  | 'replaced'
  /** cancel(id) stopped it. */
  | 'stopped'
  /**
   * The system interrupted the audio session (call, Siri, alarm, ...) or
   * paused the speech; it is never resumed.
   */
  | 'interrupted'
  /** The app moved to the background. */
  | 'background'
  /** The synthesizer or the system ended it on its own. */
  | 'system';

/** Why a request could not be spoken. */
export type SpeechError =
  /** No installed voice for the requested language; no other is used. */
  | 'voiceUnavailable'
  /** The audio session could not be activated. */
  | 'audioSessionFailed'
  /** The synthesizer did not start speaking in time. */
  | 'startTimeout'
  /**
   * After its start, the synthesizer stopped speaking the request without
   * reporting how it ended (native watchdog). Whether it was heard to its
   * end is unknown; it is never reported as finished.
   */
  | 'completionUnconfirmed'
  /**
   * The request was still speaking at the emergency ceiling after its start
   * and was stopped (native watchdog).
   */
  | 'speechTimeout'
  /**
   * A failure the native module reported without a known reason (an error
   * this version does not know). VoxSpeech itself never sends it.
   */
  | 'synthesizerFailed'
  /** Empty id or text. */
  | 'invalidRequest'
  /** The native speech module is missing from the app. */
  | 'moduleUnavailable';

/**
 * What the device reports about a request. Every request settles with exactly
 * one terminal event: finished, cancelled or failed. `started` is reported
 * when the device actually starts speaking it; a request can settle without
 * having started. Events arrive asynchronously, in the order the device
 * produced them, and may concern a request that is no longer current.
 */
export type SpeakerEvent =
  | {
      readonly type: 'started';
      readonly requestId: string;
      readonly voiceFallback?: boolean;
    }
  | { readonly type: 'finished'; readonly requestId: string }
  | {
      readonly type: 'cancelled';
      readonly requestId: string;
      readonly reason: SpeechCancelReason;
    }
  | {
      readonly type: 'failed';
      readonly requestId: string;
      readonly error: SpeechError;
    };

export type SpeakerListener = (event: SpeakerEvent) => void;

export interface Speaker {
  /** Best effort, without playback or events. Never required for speak. */
  prepare?(options: SpeechOptions): void;
  /** null means the inventory could not be inspected. */
  listVoices(language: string): Promise<readonly LocalVoice[] | null>;
  voiceStatus(options: SpeechOptions): Promise<VoiceStatus>;
  /**
   * Speaks a request. A request still in progress is replaced: it settles as
   * cancelled ('replaced') before any event of the new one. At most one
   * utterance is ever queued on the device. Never throws: every problem is
   * reported as a failed event.
   */
  speak(request: SpeechRequest): void;
  /**
   * Stops the request if it is still in progress; it then settles as
   * cancelled ('stopped'). Does nothing for a request that has settled.
   */
  cancel(requestId: string): void;
  /** Receives every event from now on. Returns the unsubscribe function. */
  subscribe(listener: SpeakerListener): () => void;
}
