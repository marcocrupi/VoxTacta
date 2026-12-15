/**
 * In-memory Speaker for Jest (docs/TESTING.md#native-boundaries-and-mocks).
 * Never imported by app code.
 *
 * It keeps the native contract of Speaker: a new request replaces the one in
 * progress, which settles as cancelled ('replaced') before any event of the
 * new one; cancel(id) settles only the current request; every request
 * settles once. Events are asynchronous: the device side queues them and the
 * test delivers them with deliver(), which plays the role of the native
 * module posting events to the JavaScript thread. queueEvent() injects any
 * event, for example a late event of a replaced request.
 *
 * @format
 */

import type {
  VoiceStatus,
  LocalVoice,
  SpeakerEvent,
  SpeakerListener,
  Speaker,
  SpeechCancelReason,
  SpeechError,
  SpeechRequest,
} from '../Speaker';

export class FakeSpeaker implements Speaker {
  voices: readonly LocalVoice[] | null = [
    { identifier: 'f', name: 'Eva', gender: 'female', quality: 'default' },
    { identifier: 'm', name: 'Leo', gender: 'male', quality: 'default' },
  ];
  async listVoices(_language: string) {
    return this.voices;
  }
  status: VoiceStatus = 'available';
  async voiceStatus() {
    return this.status;
  }
  /** Every request passed to speak(), in order. */
  readonly requests: SpeechRequest[] = [];
  /** Every id passed to cancel(), in order. */
  readonly cancels: string[] = [];

  private current: SpeechRequest | null = null;
  private queue: SpeakerEvent[] = [];
  private readonly listeners = new Set<SpeakerListener>();

  speak(request: SpeechRequest): void {
    this.requests.push(request);
    if (this.current) {
      this.queueEvent({
        type: 'cancelled',
        requestId: this.current.id,
        reason: 'replaced',
      });
    }
    this.current = request;
  }

  cancel(requestId: string): void {
    this.cancels.push(requestId);
    if (this.current?.id === requestId) {
      this.settle({ type: 'cancelled', requestId, reason: 'stopped' });
    }
  }

  subscribe(listener: SpeakerListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** The request the device is working on, if any. */
  get currentRequest(): SpeechRequest | null {
    return this.current;
  }

  get listenerCount(): number {
    return this.listeners.size;
  }

  /** Events queued and not delivered yet. */
  get pendingEvents(): readonly SpeakerEvent[] {
    return this.queue;
  }

  // Device side: what the synthesizer does with the current request.

  start(): void {
    this.queueEvent({ type: 'started', requestId: this.requireCurrent().id });
  }

  finish(): void {
    this.settle({ type: 'finished', requestId: this.requireCurrent().id });
  }

  fail(error: SpeechError): void {
    this.settle({ type: 'failed', requestId: this.requireCurrent().id, error });
  }

  /** A system interruption, a background transition or a system cancel. */
  interrupt(reason: SpeechCancelReason = 'interrupted'): void {
    this.settle({
      type: 'cancelled',
      requestId: this.requireCurrent().id,
      reason,
    });
  }

  /** Queues any event as is, without changing the device state. */
  queueEvent(event: SpeakerEvent): void {
    this.queue.push(event);
  }

  /** Delivers the queued events, in order, to the current listeners. */
  deliver(): void {
    while (this.queue.length > 0) {
      const event = this.queue.shift() as SpeakerEvent;
      for (const listener of [...this.listeners]) {
        listener(event);
      }
    }
  }

  private settle(event: SpeakerEvent): void {
    this.current = null;
    this.queueEvent(event);
  }

  private requireCurrent(): SpeechRequest {
    if (!this.current) {
      throw new Error('FakeSpeaker: no request in progress');
    }
    return this.current;
  }
}
