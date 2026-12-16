/**
 * In-memory LibraryFiles for Jest (docs/TESTING.md#native-boundaries-and-mocks).
 * Never imported by app code.
 *
 * It keeps the native contract of LibraryFiles (VoxStorage):
 *
 * - calls run one at a time, in call order, on one queue: a read made after
 *   a write sees what that write left, also when the write's result reached
 *   JavaScript early as unknown (a "late" write, as after a timeout);
 * - a write replaces a file atomically: the file holds the old or the new
 *   text, never a mix; a confirmed failure leaves it unchanged; an unknown
 *   outcome may have replaced it or not;
 * - preserving renames a document to an evidence name and never overwrites;
 * - only launch collection can remove unreferenced images;
 * - every call settles asynchronously, except after a simulated termination
 *   of the process, when pending and later calls never settle until
 *   restart() starts a new process over the same files.
 *
 * Tests plan the outcome of the next write or preserve of a document, hold
 * the queue to interleave calls, and inspect the files and the call journal.
 *
 * @format
 */

import type {
  DocumentKind,
  DocumentRead,
  DocumentReads,
  LibraryFiles,
  ImageSource,
  ImageImport,
  PreserveResult,
  StoreListing,
  WriteResult,
} from '../LibraryFiles';
import { isIdentifier } from '../validation';
import type { ImageAssetV1 } from '../types';
import { sequentialIds } from './fixtures';

/** What a document file holds on the fake device. */
export type StoredFile =
  | { readonly kind: 'missing' }
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'unreadable' }
  | { readonly kind: 'notText' };

export const MISSING: StoredFile = { kind: 'missing' };

export function textFile(text: string): StoredFile {
  return { kind: 'text', text };
}

/** The outcome of the next write (or preserve) of a document. */
export type Plan =
  | { readonly result: 'done' }
  /** Confirmed failure: nothing replaced. */
  | { readonly result: 'failed' }
  /** Reported as unknown when the device finished; applied or not. */
  | { readonly result: 'unknown'; readonly applied: boolean }
  /**
   * Reported to JavaScript as unknown at once (a timeout), while the device
   * finishes later, in queue order, when the test calls finishLate().
   */
  | { readonly result: 'late'; readonly applied: boolean }
  /**
   * The process is terminated before or after the atomic replacement. The
   * call, and every later call, never settles until restart().
   */
  | { readonly result: 'terminate'; readonly at: 'beforeReplace' | 'afterReplace' };

const FILE_NAMES: Record<DocumentKind, string> = {
  current: 'library.json',
  recovery: 'library.recovery.json',
};

function evidenceName(kind: DocumentKind, id: string): string {
  return kind === 'current'
    ? `library.damaged-${id}.json`
    : `library.recovery.damaged-${id}.json`;
}

const never = <T>() => new Promise<T>(() => {});

/** The results that a write and a preserve share. */
type Unsuccessful =
  | { readonly kind: 'failed'; readonly detail: string }
  | { readonly kind: 'unknown'; readonly detail: string };

export class FakeLibraryFiles implements LibraryFiles {
  lastExport: LibraryFiles['lastExport'] = async () => null;
  exportBackup: LibraryFiles['exportBackup'] = async () => 'cancelled';
  openBackup: LibraryFiles['openBackup'] = async () => ({
    status: 'cancelled',
  });
  installBackup: LibraryFiles['installBackup'] = async () => false;
  discardBackup: LibraryFiles['discardBackup'] = async () => {};
  /** The two document files. */
  readonly files: Record<DocumentKind, StoredFile> = {
    current: MISSING,
    recovery: MISSING,
  };
  /** Preserved documents, by evidence name. */
  readonly evidence = new Map<string, StoredFile>();
  /** Other entries of the VoxTacta directory and of images/. */
  extraDocuments: string[] = [];
  images: string[] = [];
  nextImage: ImageImport = { kind: 'cancelled' };
  private reads = 0;
  private canCollect = false;
  /** When set, inspectStore fails. */
  listingFails = false;
  /** When set, the next readDocuments reports both files unreadable. */
  nextReadFails = false;
  /** Every call that reached the device, in the order it ran there. */
  readonly journal: string[] = [];

  readonly createIdentifier: () => string = sequentialIds(0x9000);

  private plans: { op: string; plan: Plan }[] = [];
  private chain: Promise<unknown> = Promise.resolve();
  private held = false;
  private waiting: (() => void)[] = [];
  private lateGates: (() => void)[] = [];
  private terminated = false;
  private generation = 0;

  /** Plans the outcome of the next write of a document. */
  planWrite(kind: DocumentKind, plan: Plan): void {
    this.plans.push({ op: `write ${kind}`, plan });
  }

  /** Plans the outcome of the next preserve of a document. */
  planPreserve(kind: DocumentKind, plan: Plan): void {
    this.plans.push({ op: `preserve ${kind}`, plan });
  }

  /** Calls wait on the device until release() lets them run, one each. */
  hold(): void {
    this.held = true;
  }

  /** Runs the next waiting call (or the next n). */
  release(n = 1): void {
    for (let i = 0; i < n; i++) {
      this.waiting.shift()?.();
    }
  }

  /** Stops holding and runs every waiting call. */
  resume(): void {
    this.held = false;
    while (this.waiting.length > 0) {
      this.waiting.shift()?.();
    }
  }

  get waitingCalls(): number {
    return this.waiting.length;
  }

  /** Lets the oldest late write finish on the device. */
  finishLate(): void {
    this.lateGates.shift()?.();
  }

  get isTerminated(): boolean {
    return this.terminated;
  }

  /**
   * A new process over the same files: calls of the terminated process never
   * settle, later calls run normally.
   */
  restart(): void {
    this.terminated = false;
    this.generation += 1;
    this.reads = 0;
    this.canCollect = false;
    this.chain = Promise.resolve();
    this.waiting = [];
    this.lateGates = [];
    this.held = false;
    this.plans = [];
  }

  // LibraryFiles

  imageUri(asset: ImageAssetV1): string {
    return (
      'file:///images/' +
      asset.id +
      (asset.mediaType === 'image/png' ? '.png' : '.jpg')
    );
  }

  importImage(source: ImageSource, id: string): Promise<ImageImport> {
    return this.schedule('import ' + source, () => {
      this.canCollect = false;
      const result = this.nextImage;
      this.nextImage = { kind: 'cancelled' };
      if (result.kind === 'imported') {
        const asset = { ...result.asset, id };
        const name = id + (asset.mediaType === 'image/png' ? '.png' : '.jpg');
        if (this.images.some(file => file.slice(0, -4) === id)) {
          return { kind: 'failed' } as const;
        }
        this.images.push(name);
        return { kind: 'imported', asset } as const;
      }
      return result;
    });
  }

  collectImages(keep: readonly string[]): Promise<void> {
    return this.schedule('collect', () => {
      if (!this.canCollect || this.listingFails) {
        return;
      }
      this.canCollect = false;
      this.images = this.images.filter(name => {
        const id = name.slice(0, -4);
        return (
          !isIdentifier(id) || !/\.(png|jpg)$/.test(name) || keep.includes(id)
        );
      });
    });
  }

  readDocuments(): Promise<DocumentReads> {
    return this.schedule('read', () => {
      this.canCollect = ++this.reads === 1;
      if (this.nextReadFails) {
        this.nextReadFails = false;
        const unreadable: DocumentRead = { kind: 'unreadable', detail: 'EIO' };
        return { current: unreadable, recovery: unreadable };
      }
      return {
        current: this.read(this.files.current),
        recovery: this.read(this.files.recovery),
      };
    });
  }

  writeDocument(kind: DocumentKind, text: string): Promise<WriteResult> {
    const op = `write ${kind}`;
    const plan = this.takePlan(op);
    const replace = () => {
      this.files[kind] = { kind: 'text', text };
    };
    if (plan.result === 'late') {
      let open: () => void = () => {};
      const gate = new Promise<void>(resolve => {
        open = resolve;
      });
      this.lateGates.push(open);
      // The device finishes later; JavaScript hears 'unknown' now.
      this.schedule(op, () =>
        gate.then(() => (plan.applied ? replace() : undefined)),
      );
      return Promise.resolve({ kind: 'unknown', detail: 'timeout' });
    }
    return this.schedule(op, () =>
      this.perform<WriteResult>(plan, replace, { kind: 'written' }),
    );
  }

  preserveDocument(
    kind: DocumentKind,
    evidenceId: string,
  ): Promise<PreserveResult> {
    const op = `preserve ${kind}`;
    const plan = this.takePlan(op);
    return this.schedule(op, (): PreserveResult | Promise<PreserveResult> => {
      if (this.files[kind].kind === 'missing') {
        return { kind: 'missing' };
      }
      const name = evidenceName(kind, evidenceId);
      if (this.evidence.has(name)) {
        // Like rename without replacing: an existing file is never overwritten.
        return { kind: 'failed', detail: 'EEXIST' };
      }
      return this.perform<PreserveResult>(
        plan,
        () => {
          this.evidence.set(name, this.files[kind]);
          this.files[kind] = MISSING;
        },
        { kind: 'preserved' },
      );
    });
  }

  inspectStore(): Promise<StoreListing> {
    return this.schedule('inspect', () => {
      if (this.listingFails) {
        return { kind: 'failed', detail: 'EACCES' } as const;
      }
      const documents = [
        ...(['current', 'recovery'] as const)
          .filter(kind => this.files[kind].kind !== 'missing')
          .map(kind => FILE_NAMES[kind]),
        ...this.evidence.keys(),
        ...this.extraDocuments,
      ];
      return { kind: 'listed', documents, images: [...this.images] } as const;
    });
  }

  // Device side

  private read(file: StoredFile): DocumentRead {
    switch (file.kind) {
      case 'missing':
        return { kind: 'missing' };
      case 'unreadable':
        return { kind: 'unreadable', detail: 'EACCES' };
      case 'notText':
        return { kind: 'notText' };
      case 'text':
        return { kind: 'text', text: file.text };
    }
  }

  private takePlan(op: string): Plan {
    const index = this.plans.findIndex(entry => entry.op === op);
    if (index < 0) {
      return { result: 'done' };
    }
    return this.plans.splice(index, 1)[0].plan;
  }

  private perform<T extends WriteResult | PreserveResult>(
    plan: Plan,
    replace: () => void,
    success: T,
  ): Promise<T> | T | Unsuccessful {
    switch (plan.result) {
      case 'done':
        replace();
        return success;
      case 'failed':
        return { kind: 'failed', detail: 'ENOSPC' };
      case 'unknown':
        if (plan.applied) {
          replace();
        }
        return { kind: 'unknown', detail: 'EIO' };
      case 'terminate':
        if (plan.at === 'afterReplace') {
          replace();
        }
        this.terminated = true;
        return never<T>();
      case 'late':
        throw new Error('a late plan is handled by writeDocument');
    }
  }

  /**
   * Runs a call after every earlier call, asynchronously, unless the queue is
   * held or the process was terminated.
   */
  private schedule<T>(op: string, work: () => T | Promise<T>): Promise<T> {
    const generation = this.generation;
    const run = this.chain.then(async () => {
      if (this.terminated || generation !== this.generation) {
        return never<T>();
      }
      if (this.held) {
        await new Promise<void>(resolve => this.waiting.push(resolve));
        if (this.terminated || generation !== this.generation) {
          return never<T>();
        }
      }
      this.journal.push(op);
      return work();
    });
    this.chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
