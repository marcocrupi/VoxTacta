import type { Language } from '../preferences';
import { type AdaptiveData, decode, observe } from './adaptive';

export type AdaptiveFile = {
  readAdaptive(): Promise<{ status: string; text?: string }>;
  writeAdaptive(text: string): Promise<{ status: string }>;
};
type State = {
  data: AdaptiveData;
  status: 'loading' | 'unavailable' | 'ready' | 'saving' | 'failed' | 'cleared';
};
// Learning is on by default (PO). Only a confirmed missing file means a
// new installation; loading, unreadable or invalid data never learns.
const empty: AdaptiveData = { version: 2, enabled: false, models: {} };
const fresh: AdaptiveData = { ...empty, enabled: true };

export class AdaptiveStore {
  private state: State = { data: empty, status: 'loading' };
  private listeners = new Set<() => void>();
  private revision = 0;
  private origin?: Language;
  private seen = new Set<string>();

  constructor(private file: AdaptiveFile | null) {}
  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(data: AdaptiveData, status: State['status']) {
    this.state = { data, status };
    this.listeners.forEach(listener => listener());
  }
  async load() {
    const revision = ++this.revision;
    let data;
    try {
      const result = await this.file?.readAdaptive();
      if (result?.status === 'missing') data = fresh;
      if (result?.status === 'text' && typeof result.text === 'string')
        data = decode(result.text);
    } catch {}
    if (revision === this.revision)
      this.publish(data ?? empty, data ? 'ready' : 'unavailable');
  }

  // Issue each replacement directly to the process-wide native FIFO. Never
  // schedule a follow-up write from a callback, even after a bridge reload.
  private async save(data: AdaptiveData, clearing = false) {
    const revision = ++this.revision;
    this.publish(data, 'saving');
    let written = false;
    try {
      written =
        (await this.file?.writeAdaptive(JSON.stringify(data)))?.status ===
        'written';
    } catch {}
    if (revision === this.revision)
      this.publish(data, written ? (clearing ? 'cleared' : 'ready') : 'failed');
  }
  retry() {
    return this.state.status === 'unavailable'
      ? this.load()
      : this.save(this.state.data);
  }
  private forget() {
    this.origin = undefined;
    this.seen.clear();
  }
  reset() {
    this.forget();
    return this.save({ ...empty, enabled: this.state.data.enabled }, true);
  }
  setEnabled(enabled: boolean) {
    if (this.state.status === 'unavailable' || this.state.status === 'loading')
      return;
    this.forget();
    return this.save({ ...this.state.data, enabled });
  }
  // An edit without a confirmed language revokes eligibility until a fresh start.
  edit(language: Language | undefined, wasEmpty: boolean, isEmpty: boolean) {
    if (isEmpty || this.origin !== language) this.forget();
    if (wasEmpty && !isEmpty && this.state.data.enabled) this.origin = language;
  }
  async read(language: Language, message: string) {
    const { data } = this.state;
    if (!data.enabled || this.origin !== language) return;
    try {
      const previous = data.models[language];
      const next = observe(previous, message, this.seen);
      if (next !== previous)
        await this.save({
          ...data,
          models: { ...data.models, [language]: next },
        });
    } catch {
      this.publish(data, 'failed');
    }
  }
}
