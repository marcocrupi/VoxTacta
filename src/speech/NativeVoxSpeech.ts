/**
 * Codegen specification of the VoxSpeech Turbo Native Module
 * (docs/adr/0004-first-party-native-modules.md). Only the Speaker native
 * adapter (nativeSpeaker.ts) imports it.
 *
 * Native contract, implemented in ios/VoxTacta/Native/VoxSpeech:
 *
 * - prepare(language, preference): prepares a voice without playback or
 *   events. Speaking does not require successful preparation.
 * - speak(requestId, text, language, preference): speaks text with the installed voice
 *   whose language is exactly `language`, never another one. A request in
 *   progress is first settled as cancelled ('replaced') and removed from the
 *   synthesizer, so at most one utterance is queued.
 * - stop(requestId): cancels that request ('stopped') if it is still in
 *   progress; otherwise nothing.
 * - voiceStatus reports available, fallback or missing without speaking.
 * - onSpeechEvent: { requestId, type, reason?, error?, voiceFallback? }
 *   reports voiceFallback as "true" only on a fallback start. The type is
 *   'started', 'finished', 'cancelled' (with a reason) or 'failed' (with an
 *   error). Every request gets exactly one terminal event; 'started' only
 *   when the synthesizer actually starts it. Events are posted in the order
 *   the native module produced them.
 * - The system ends speech on its own: an audio interruption or a pause by
 *   the system ('interrupted'), the app moving to the background
 *   ('background'), a media services reset ('system'). Nothing is resumed.
 *   A request not started within the start timeout fails ('startTimeout').
 * - A started request is watched until it settles. If the synthesizer pauses
 *   it, or stops speaking it, without reporting it for longer than a short
 *   grace, it settles as cancelled ('interrupted') or failed
 *   ('completionUnconfirmed'); if it still speaks at the emergency ceiling
 *   after its start, it is stopped and fails ('speechTimeout'). Never as
 *   'finished', and never replayed.
 * - When the module is invalidated (JavaScript reload), speech stops, the
 *   audio session is released and no further event is sent.
 *
 * @format
 */

import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type SpeechEventPayload = {
  requestId: string;
  type: string;
  reason?: string;
  error?: string;
  voiceFallback?: string;
};

export interface Spec extends TurboModule {
  prepare(language: string, preference: string): void;
  voiceStatus(language: string, preference: string): Promise<string>;
  speak(
    requestId: string,
    text: string,
    language: string,
    preference: string,
  ): void;
  stop(requestId: string): void;
  readonly onSpeechEvent: CodegenTypes.EventEmitter<SpeechEventPayload>;
}

/** Absent (null) when the app binary has no VoxSpeech module, as in Jest. */
export default TurboModuleRegistry.get<Spec>('VoxSpeech');
