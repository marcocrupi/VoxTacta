/**
 * The Speaker native adapter: the only code that talks to the VoxSpeech
 * Turbo Native Module (docs/ARCHITECTURE.md#dependency-direction-approved).
 * It forwards requests unchanged and turns native events into typed Speaker
 * events. It never throws: a missing module or a failing call becomes a
 * failed event, delivered asynchronously like a native one.
 *
 * @format
 */

import { validVoiceIdentifier } from '../preferences';
import NativeVoxSpeech, { type Spec } from './NativeVoxSpeech';
import type {
  Speaker,
  LocalVoice,
  SpeakerEvent,
  SpeakerListener,
  SpeechCancelReason,
  SpeechError,
} from './Speaker';

const CANCEL_REASONS: readonly SpeechCancelReason[] = [
  'replaced',
  'stopped',
  'interrupted',
  'background',
  'system',
];

const ERRORS: readonly SpeechError[] = [
  'voiceUnavailable',
  'audioSessionFailed',
  'startTimeout',
  'completionUnconfirmed',
  'speechTimeout',
  'synthesizerFailed',
  'invalidRequest',
  'moduleUnavailable',
];

function oneOf<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return (
    typeof value === 'string' && (values as readonly string[]).includes(value)
  );
}

/**
 * Reads a native event. An event without a request id or with an unknown
 * type cannot belong to any request and is ignored. A terminal event is never
 * dropped, since that would leave its request in progress for ever: an
 * unknown reason or error becomes a generic one.
 */
export function parseSpeakerEvent(payload: unknown): SpeakerEvent | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const { requestId, type, reason, error } = payload as Record<string, unknown>;
  if (typeof requestId !== 'string' || requestId.length === 0) {
    return null;
  }
  switch (type) {
    case 'started':
      return 'voiceFallback' in payload && payload.voiceFallback === 'true'
        ? { type, requestId, voiceFallback: true }
        : { type, requestId };
    case 'finished':
      return { type, requestId };
    case 'cancelled':
      return {
        type,
        requestId,
        reason: oneOf(CANCEL_REASONS, reason) ? reason : 'system',
      };
    case 'failed':
      return {
        type,
        requestId,
        error: oneOf(ERRORS, error) ? error : 'synthesizerFailed',
      };
    default:
      return null;
  }
}

/**
 * A Speaker over the VoxSpeech module. Listeners share one native
 * subscription, opened with the first listener and closed with the last.
 */
export function createNativeSpeaker(
  module: Spec | null | undefined = NativeVoxSpeech,
): Speaker {
  const listeners = new Set<SpeakerListener>();
  let subscription: { remove(): void } | null = null;
  let preparationRequested = false;

  const emit = (event: SpeakerEvent) => {
    for (const listener of [...listeners]) {
      listener(event);
    }
  };

  // The native module never answers synchronously, and neither does this.
  const failLater = (requestId: string) => {
    setTimeout(() => {
      emit({ type: 'failed', requestId, error: 'moduleUnavailable' });
    }, 0);
  };

  return {
    prepare({ language, voice }) {
      if (preparationRequested || !module) return;
      preparationRequested = true;
      try {
        module.prepare(language, voice);
      } catch {
        // The first request can still initialize the synthesizer.
      }
    },
    async listVoices(language) {
      try {
        const voices = await module?.listVoices(language);
        if (!Array.isArray(voices)) return null;
        const result: LocalVoice[] = [];
        const seen = new Set<string>();
        for (const { identifier, name, gender, quality } of voices) {
          if (
            !validVoiceIdentifier(identifier) ||
            seen.has(identifier) ||
            typeof name !== 'string' ||
            !name.trim() ||
            !oneOf(['male', 'female', 'unspecified'] as const, gender) ||
            !oneOf(['default', 'enhanced', 'premium'] as const, quality)
          )
            return null;
          seen.add(identifier);
          result.push({ identifier, name, gender, quality });
        }
        return result;
      } catch {
        return null;
      }
    },
    async voiceStatus({ language, voice }) {
      try {
        const result = await module?.voiceStatus(language, voice);
        if (
          result === 'available' ||
          result === 'missing' ||
          result === 'fallback'
        )
          return result;
      } catch {
        /* Device inspection failed. No inference about installed voices. */
      }
      return 'unknown';
    },
    speak(request) {
      if (!module) {
        failLater(request.id);
        return;
      }
      try {
        module.speak(
          request.id,
          request.text,
          request.language,
          request.voice ?? 'automatic',
          false, // Keep the native pitch argument in its original position.
          request.preview ?? false,
        );
      } catch {
        failLater(request.id);
      }
    },

    cancel(requestId) {
      try {
        module?.stop(requestId);
      } catch {
        // The request then settles through the native module or failLater.
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      if (module && !subscription) {
        subscription = module.onSpeechEvent(payload => {
          const event = parseSpeakerEvent(payload);
          if (event) {
            emit(event);
          }
        });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && subscription) {
          subscription.remove();
          subscription = null;
        }
      };
    },
  };
}
