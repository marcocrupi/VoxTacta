/**
 * The library store: the only owner of the durable library document and of
 * its load state (docs/ARCHITECTURE.md#state-ownership). It loads the stored
 * documents, commits every change through LibraryFiles and publishes a
 * document only once it is durable (P-5). Components read it with
 * useSyncExternalStore (subscribe, getSnapshot) and submit changes as
 * commands, which apply to the latest durable document (P-4).
 *
 * Every load, change, retry and restore runs in one queue, one at a time, in
 * request order. A change whose outcome is unknown is never reported as
 * saved or failed until the stored documents have been read again and
 * reconciled (P-6); meanwhile, and for every change requested before it, no
 * further change runs. LibraryFiles runs its calls in order on one native
 * queue, so the reconciling read always sees what the uncertain write left,
 * also when that write finishes late.
 *
 * Pure TypeScript: no React, React Native or native imports.
 *
 * @format
 */

import {
  assets,
  metadata,
  remapImages,
  validateBackup,
  type BackupPreview,
  type BackupResult,
} from './backup';
import type {
  DocumentReads,
  ImageImport,
  ImageSource,
  LibraryFiles,
} from './LibraryFiles';
import {
  classifyDocument,
  classifyStore,
  libraryState,
  type ClassifiedFile,
  type FileState,
  type ImageStoreState,
} from './loadState';
import {
  addCard,
  createGrid,
  deleteCard,
  deleteGrid,
  editCard,
  moveCard,
  renameGrid,
  type CardMove,
  type OperationFailure,
  type OperationResult,
} from './operations';
import type { Language, Preferences } from '../preferences';
import { createStarterDocument } from './starter';
import type { CardId, GridId, ImageAssetV1, LibraryDocument } from './types';
import {
  isIdentifier,
  serializeDocument,
  validateDocument,
} from './validation';

/** What the store is doing with a ready library. */
export type StoreActivity =
  | 'backup'
  | 'idle'
  /** Writing a change. */
  | 'saving'
  /** Reading the documents again after a write whose outcome is unknown. */
  | 'checking';

/** What was found when the library could not be used. */
export type LibraryProblem = {
  readonly current: FileState;
  readonly recovery: FileState;
  /** The image store, listed only when both documents are missing. */
  readonly store: ImageStoreState | null;
  /** Why the library needs attention, also after a read-only retry. */
  readonly cause:
    | 'load'
    | 'reconciliation'
    | 'restoreUnconfirmed'
    | 'restoreFailed';
};

export type LibrarySnapshot =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly document: LibraryDocument;
      readonly activity: StoreActivity;
      /** A retried check found the original bytes. Only then resume editing. */
      readonly resumeDraft?: boolean;
    }
  /** No data exists, and writing the starter grid failed (D10). */
  | { readonly status: 'starterFailed' }
  /**
   * Stored data exists but cannot be used as is. Nothing is written or
   * deleted unless the user restores the recovery document.
   */
  | {
      readonly status: 'recoveryRequired';
      readonly problem: LibraryProblem;
      /** The recovery document is valid and can replace the current one. */
      readonly canRestore: boolean;
      /** A different valid library requires an explicit choice. */
      readonly conflict?: boolean;
      readonly activity: 'idle' | 'restoring';
    }
  /** A document of a newer version: never modified (P-2). */
  | { readonly status: 'unsupported'; readonly problem: LibraryProblem };

export type MutationOutcome =
  /** Durable and shown. createdId names the grid or card created. */
  | { readonly status: 'saved'; readonly createdId?: string }
  /** The change does not apply; nothing was written. */
  | {
      readonly status: 'rejected';
      readonly failure:
        | ({ readonly ok: false } & OperationFailure)
        | { readonly reason: 'invalidDocument' };
    }
  | {
      readonly status: 'notSaved';
      readonly reason: /** Confirmed failure: the durable document is unchanged. */
      | 'writeFailed'
        /** The outcome was unknown; reading again showed it did not apply. */
        | 'unchanged'
        /** Refused: a save is being checked, or the library is loading. */
        | 'blocked'
        /** The library cannot be used; see the recovery snapshot. */
        | 'recoveryRequired';
    };

export type RestoreOutcome =
  | 'restored'
  | 'failed'
  | 'unconfirmed'
  | 'unavailable';

type RestoreCheck = {
  readonly expected: string;
  readonly result: 'preserveUnknown' | 'unknown' | 'written';
};

/** A document together with its exact stored text. */
type Durable = { readonly document: LibraryDocument; readonly text: string };

/** What the recovery file is known to hold. */
type RecoveryFile = {
  readonly state: FileState;
  readonly text: string | null;
  readonly sha256?: string;
};

const NOT_SAVED = {
  writeFailed: { status: 'notSaved', reason: 'writeFailed' },
  unchanged: { status: 'notSaved', reason: 'unchanged' },
  blocked: { status: 'notSaved', reason: 'blocked' },
  recoveryRequired: { status: 'notSaved', reason: 'recoveryRequired' },
} as const satisfies Record<string, MutationOutcome>;

function textOf(file: ClassifiedFile): string | null {
  return file.state === 'VALID' ? file.text : null;
}

function recoveryFile(file: ClassifiedFile): RecoveryFile {
  return {
    state: file.state,
    text: file.state === 'CORRUPT' ? file.text : textOf(file),
    sha256: file.state === 'CORRUPT' ? file.sha256 : undefined,
  };
}

export class LibraryStore {
  private snapshot: LibrarySnapshot = { status: 'loading' };
  private readonly listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private started = false;
  private images = new Map<string, ImageAssetV1>();
  private readonly imports = new WeakSet<ImageAssetV1>();
  private durable: Durable | null = null;
  private recovery: RecoveryFile = { state: 'MISSING', text: null };
  /** A reconciliation is in progress: changes are refused. */
  private reconciling = false;
  private backingUp = false;
  private staged: {
    token: string;
    before: Durable;
    backup: NonNullable<ReturnType<typeof validateBackup>>;
  } | null = null;
  private moving = false;
  /** Grows with every unknown outcome; older pending changes are refused. */
  private epoch = 0;
  // Preserve the exact comparison across read or confirmation failures.
  // Never enqueue the command again, even if both files disappear.
  private pendingRestore: RestoreCheck | null = null;
  private interrupted: {
    before: Durable;
    after: Durable | null;
    conflictText: string | null;
  } | null = null;

  constructor(
    private readonly files: LibraryFiles,
    private readonly initialLanguage: Language = 'it',
  ) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): LibrarySnapshot => this.snapshot;

  /** Loads the library once; later calls do nothing. */
  start(): void {
    if (!this.started) {
      this.started = true;
      this.enqueue(() => this.load(true));
    }
  }

  /** Reads the stored documents again (an explicit user action). */
  retry(): Promise<void> {
    return this.enqueue(async () => {
      const { status } = this.snapshot;
      if (status === 'ready' || status === 'loading') {
        return;
      }
      this.publish({ status: 'loading' });
      if (this.pendingRestore) {
        await this.verifyRestore(this.pendingRestore);
      } else if (this.interrupted) {
        const { before, after } = this.interrupted;
        await this.reconcile(before, after);
      } else {
        await this.load();
      }
    });
  }

  /** Explicitly abandon a conflicting edit. Recheck before using stored data. */
  acceptStoredLibrary(): Promise<void> {
    const choice = this.snapshot;
    return this.enqueue(async () => {
      if (
        this.snapshot !== choice ||
        choice.status !== 'recoveryRequired' ||
        !choice.conflict
      ) {
        return;
      }
      const reads = await this.readDocuments();
      const current = classifyDocument(reads.current);
      const recovery = classifyDocument(reads.recovery);
      if (
        current.state === 'VALID' &&
        current.text === this.interrupted?.conflictText &&
        libraryState(current.state, recovery.state) === 'READY'
      ) {
        this.interrupted = null;
        await this.settleLoad(current, recovery, null);
      } else {
        if (this.interrupted) {
          this.interrupted.conflictText = null;
        }
        this.requireRecovery(
          current.state,
          recovery.state,
          null,
          'reconciliation',
        );
      }
    });
  }

  /**
   * Replaces a damaged or missing current document with the valid recovery
   * document, after the user confirmed it. The damaged file is kept as
   * evidence, never overwritten or deleted. The documents are read again
   * first. Success requires exact readback of both copies.
   */
  restoreFromRecovery(): Promise<RestoreOutcome> {
    // A queued request cannot inherit permission from a later Retry.
    const before = this.snapshot;
    return this.enqueue(async (): Promise<RestoreOutcome> => {
      if (
        this.snapshot !== before ||
        before.status !== 'recoveryRequired' ||
        !before.canRestore
      ) {
        return 'unavailable';
      }
      this.publish({ ...before, activity: 'restoring' });
      const reads = await this.readDocuments();
      const current = classifyDocument(reads.current);
      const recovery = classifyDocument(reads.recovery);
      if (
        current.state === 'UNREADABLE' ||
        recovery.state !== 'VALID' ||
        libraryState(current.state, recovery.state) !== 'RECOVERY_REQUIRED'
      ) {
        await this.settleLoad(current, recovery, null);
        return 'unavailable';
      }
      if (current.state !== 'MISSING') {
        const kept = await this.files
          .preserveDocument('current', this.newIdentifier())
          .catch(() => ({ kind: 'unknown' as const }));
        if (kept.kind === 'failed') {
          this.requireRecovery(current.state, 'VALID', null, 'restoreFailed');
          return 'failed';
        }
        if (kept.kind === 'unknown') {
          return this.verifyRestore({
            expected: recovery.text,
            result: 'preserveUnknown',
          });
        }
      }
      const written = await this.files
        .writeDocument('current', recovery.text)
        .catch(() => ({ kind: 'unknown' as const }));
      if (written.kind === 'failed') {
        // Current was missing or moved to evidence before the failed write.
        this.requireRecovery('MISSING', 'VALID', null, 'restoreFailed');
        return 'failed';
      }
      return this.verifyRestore({
        expected: recovery.text,
        result: written.kind,
      });
    });
  }

  /** Read only, including after a timeout. Never resume a stopped restore. */
  private async verifyRestore(check: RestoreCheck): Promise<RestoreOutcome> {
    const reads = await this.readDocuments();
    const current = classifyDocument(reads.current);
    const recovery = classifyDocument(reads.recovery);
    if (textOf(recovery) === check.expected) {
      if (
        check.result !== 'preserveUnknown' &&
        textOf(current) === check.expected
      ) {
        this.pendingRestore = null;
        await this.settleLoad(current, recovery, null);
        return 'restored';
      }
      // Preservation alone can only move the damaged file aside. An
      // unapplied write leaves no current file. Both need new consent.
      if (
        (check.result !== 'written' && current.state === 'MISSING') ||
        (check.result === 'preserveUnknown' && current.state === 'CORRUPT')
      ) {
        this.pendingRestore = null;
        this.requireRecovery(
          current.state,
          recovery.state,
          null,
          'restoreFailed',
        );
        return 'failed';
      }
    }
    this.pendingRestore = check;
    this.requireRecovery(
      current.state,
      recovery.state,
      null,
      'restoreUnconfirmed',
    );
    return 'unconfirmed';
  }

  lastExport() {
    return this.files.lastExport();
  }

  // The synchronous guard covers double activation before the next render.
  // An older queued edit must finish first and invalidates the request.
  private beginBackup(): Durable | null {
    if (
      this.backingUp ||
      this.snapshot.status !== 'ready' ||
      this.snapshot.activity !== 'idle' ||
      !this.durable
    )
      return null;
    this.backingUp = true;
    this.setActivity('backup');
    return this.durable;
  }

  private async endBackup(before: Durable, token?: string) {
    if (token) await this.files.discardBackup(token).catch(() => {});
    // Keep edits locked through cleanup. Even a cancelled picker or failed
    // install can leave the original in-memory library out of date.
    if (this.durable === before) await this.checkBackupState(before, 'close');
    this.backingUp = false;
    this.setActivity('idle');
  }

  private async checkBackupState(
    before: Durable,
    phase: 'export' | 'restore' | 'close',
  ) {
    if (before !== this.durable || this.snapshot.status !== 'ready')
      return false;
    const reads = await this.readDocuments();
    const current = classifyDocument(reads.current);
    const recovery = classifyDocument(reads.recovery);
    const observed = recoveryFile(recovery);
    if (
      textOf(current) === before.text &&
      observed.state === this.recovery.state &&
      observed.text === this.recovery.text &&
      observed.sha256 === this.recovery.sha256
    ) {
      // Invalid UTF-8 has no comparable bytes on the bridge. Only export
      // reads current alone. Reload on exit, never grant restore consent.
      if (
        observed.state === 'CORRUPT' &&
        observed.text === null &&
        observed.sha256 === undefined
      ) {
        if (phase === 'close') await this.settleLoad(current, recovery, null);
        return phase === 'export';
      }
      return true;
    }
    // Once the disk disagrees, even an ordinary later edit must not use
    // the old snapshot. Retry reopens through the normal loading rules.
    if (
      current.state === 'UNSUPPORTED_VERSION' ||
      recovery.state === 'UNSUPPORTED_VERSION'
    ) {
      await this.settleLoad(current, recovery, null);
    } else {
      this.requireRecovery(current.state, recovery.state, null, 'load');
    }
    return false;
  }

  async exportBackup(): Promise<BackupResult> {
    const before = this.beginBackup();
    if (!before) return 'failed';
    return this.enqueue(async (): Promise<BackupResult> => {
      try {
        if (
          !(await this.checkBackupState(before, 'export')) ||
          !validateDocument(before.document).ok
        )
          return 'failed';
        const doc = before.document;
        return await this.files.exportBackup(
          serializeDocument(doc),
          JSON.stringify(metadata(doc, new Date().toISOString())),
          assets(doc),
        );
      } catch {
        return 'failed';
      } finally {
        await this.endBackup(before);
      }
    });
  }

  async previewBackup(): Promise<BackupPreview | 'cancelled' | 'failed'> {
    const before = this.beginBackup();
    if (!before) return 'failed';
    return this.enqueue(
      async (): Promise<BackupPreview | 'cancelled' | 'failed'> => {
        const token = this.newIdentifier();
        try {
          if (
            !isIdentifier(token) ||
            !(await this.checkBackupState(before, 'restore'))
          )
            return 'failed';
          const selected = await this.files.openBackup(
            token,
            assets(before.document),
          );
          if (selected.status !== 'staged') return selected.status;
          const backup = validateBackup(selected);
          if (!backup) return 'failed';
          this.staged = { before, token, backup };
          return backup.preview;
        } catch {
          return 'failed';
        } finally {
          if (!this.staged) await this.endBackup(before, token);
        }
      },
    );
  }

  async finishBackup(
    preview: BackupPreview,
    confirmed: boolean,
  ): Promise<BackupResult> {
    const staged = this.staged;
    if (!staged || staged.backup.preview !== preview) return 'failed';
    this.staged = null;
    const { before, token, backup } = staged;
    return this.enqueue(async (): Promise<BackupResult> => {
      try {
        if (!confirmed) return 'cancelled';
        if (!(await this.checkBackupState(before, 'restore'))) return 'failed';
        const reserved = new Set(this.images.keys());
        if (this.recovery.state === 'VALID' && this.recovery.text) {
          const recovery = classifyDocument({
            kind: 'text',
            text: this.recovery.text,
          });
          if (recovery.state !== 'VALID') return 'failed';
          recovery.document.images.forEach(a => reserved.add(a.id));
        }
        const mapped = remapImages(
          backup.document,
          backup.hashes,
          reserved,
          () => this.newIdentifier(),
        );
        if (
          !mapped ||
          !(await this.files
            .installBackup(token, assets(before.document), mapped.targets)
            .catch(() => false))
        )
          return 'failed';
        // Publishing many images can take time. Recheck both identities
        // inside the same store job just before entering the commit protocol.
        if (!(await this.checkBackupState(before, 'restore'))) return 'failed';
        const text = serializeDocument(mapped.document);
        if (text === before.text) return 'restored';
        const result = await this.commit(before, {
          document: mapped.document,
          text,
        });
        if (result.status === 'saved') return 'restored';
        return result.status === 'notSaved' &&
          result.reason === 'recoveryRequired'
          ? 'unconfirmed'
          : 'failed';
      } finally {
        await this.endBackup(before, token);
      }
    });
  }

  updateSettings(change: Partial<Preferences>): Promise<MutationOutcome> {
    const submitted = { ...change };
    return this.mutate(() => {
      const latest = this.latest();
      return {
        ok: true,
        document: { ...latest, settings: { ...latest.settings, ...submitted } },
      };
    });
  }

  createGrid(grid: {
    name: string;
    rows: number;
    columns: number;
  }): Promise<MutationOutcome> {
    return this.mutate(id => createGrid(this.latest(), { ...grid, id }), true);
  }

  renameGrid(gridId: GridId, name: string): Promise<MutationOutcome> {
    return this.mutate(() => renameGrid(this.latest(), { gridId, name }));
  }

  /** Deletes a grid and its cards; the user has confirmed it (D11). */
  deleteGrid(gridId: GridId): Promise<MutationOutcome> {
    return this.mutate(() => deleteGrid(this.latest(), { gridId }));
  }

  imageSource(image: string | ImageAssetV1 | null) {
    const asset = typeof image === 'string' ? this.images.get(image) : image;
    return asset ? { uri: this.files.imageUri(asset) } : undefined;
  }

  importImage(source: ImageSource): Promise<ImageImport> {
    if (this.backingUp) return Promise.resolve({ kind: 'failed' });
    const before = this.snapshot;
    return this.enqueue(async (): Promise<ImageImport> => {
      if (
        before.status !== 'ready' ||
        before.activity !== 'idle' ||
        before !== this.snapshot
      ) {
        return { kind: 'failed' };
      }
      const id = this.newIdentifier();
      if (
        !isIdentifier(id) ||
        this.images.has(id) ||
        (this.recovery.state === 'VALID' && this.recovery.text?.includes(id))
      ) {
        return { kind: 'failed' };
      }
      const result = await this.files
        .importImage(source, id)
        .catch(() => ({ kind: 'failed' } as const));
      if (result.kind === 'imported') {
        if (result.asset.id !== id) {
          return { kind: 'failed' };
        }
        this.imports.add(Object.freeze(result.asset));
      }
      return result;
    });
  }

  addCard(
    gridId: GridId,
    card: {
      row: number;
      column: number;
      label: string;
      image?: ImageAssetV1 | null;
    },
  ): Promise<MutationOutcome> {
    const submitted = { ...card };
    if (submitted.image && !this.imports.has(submitted.image)) {
      return Promise.resolve(NOT_SAVED.blocked);
    }
    return this.mutate(
      cardId => addCard(this.latest(), { ...submitted, gridId, cardId }),
      true,
    );
  }

  async moveCard(move: CardMove): Promise<MutationOutcome> {
    // A second activation must not become a queued retry if the first fails.
    if (this.moving) {
      return NOT_SAVED.blocked;
    }
    const submitted = {
      ...move,
      source: { ...move.source },
      destination: move.destination === null ? null : { ...move.destination },
      between: move.between.map(card => (card === null ? null : { ...card })),
    };
    this.moving = true;
    try {
      return await this.mutate(() => moveCard(this.latest(), submitted));
    } finally {
      this.moving = false;
    }
  }

  editCard(
    gridId: GridId,
    cardId: CardId,
    label: string,
    image?: ImageAssetV1 | null,
  ): Promise<MutationOutcome> {
    if (image && !this.imports.has(image)) {
      return Promise.resolve(NOT_SAVED.blocked);
    }
    return this.mutate(() =>
      editCard(this.latest(), { gridId, cardId, label, image }),
    );
  }

  /** Deletes a card; the user has confirmed it (D11). */
  deleteCard(gridId: GridId, cardId: CardId): Promise<MutationOutcome> {
    return this.mutate(() => deleteCard(this.latest(), { gridId, cardId }));
  }

  // Queue

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private publish(snapshot: LibrarySnapshot): void {
    this.snapshot = snapshot;
    for (const listener of [...this.listeners]) {
      listener();
    }
  }

  private setActivity(activity: StoreActivity): void {
    if (this.backingUp && activity === 'idle') activity = 'backup';
    if (
      this.snapshot.status === 'ready' &&
      this.snapshot.activity !== activity
    ) {
      this.publish({ ...this.snapshot, activity });
    }
  }

  private latest(): LibraryDocument {
    if (!this.durable) {
      throw new Error('LibraryStore: no durable document');
    }
    return this.durable.document;
  }

  private newIdentifier(): string {
    try {
      return this.files.createIdentifier();
    } catch {
      // Refused by every operation as an invalid identifier.
      return '';
    }
  }

  private async readDocuments(): Promise<DocumentReads> {
    try {
      return await this.files.readDocuments();
    } catch {
      const unreadable = { kind: 'unreadable', detail: 'exception' } as const;
      return { current: unreadable, recovery: unreadable };
    }
  }

  // Loading

  private async load(initial = false): Promise<void> {
    const reads = await this.readDocuments();
    const current = classifyDocument(reads.current);
    const recovery = classifyDocument(reads.recovery);
    let store: ImageStoreState | null = null;
    if (current.state === 'MISSING' && recovery.state === 'MISSING') {
      store = classifyStore(
        await this.files
          .inspectStore()
          .catch(() => ({ kind: 'failed', detail: 'exception' } as const)),
      );
    }
    // Never on Retry, reconciliation or restore. Finish before publishing ready.
    if (
      initial &&
      current.state === 'VALID' &&
      (recovery.state === 'MISSING' || recovery.state === 'VALID')
    ) {
      const keep = new Set(current.document.images.map(image => image.id));
      if (recovery.state === 'VALID') {
        recovery.document.images.forEach(image => keep.add(image.id));
      }
      await this.files.collectImages([...keep]).catch(() => {});
    }
    await this.settleLoad(current, recovery, store);
  }

  /** Publishes what a load found; writes only the starter grid (P-9). */
  private async settleLoad(
    current: ClassifiedFile,
    recovery: ClassifiedFile,
    store: ImageStoreState | null,
  ): Promise<void> {
    const state = libraryState(
      current.state,
      recovery.state,
      store ?? undefined,
    );
    switch (state) {
      case 'READY':
        if (current.state === 'VALID') {
          this.becomeReady(
            { document: current.document, text: current.text },
            recoveryFile(recovery),
          );
        }
        return;
      case 'MISSING':
        await this.commitStarter();
        return;
      case 'UNSUPPORTED':
        this.durable = null;
        this.publish({
          status: 'unsupported',
          problem: {
            current: current.state,
            recovery: recovery.state,
            store,
            cause: 'load',
          },
        });
        return;
      case 'RECOVERY_REQUIRED':
        this.requireRecovery(current.state, recovery.state, store, 'load');
        return;
    }
  }

  private becomeReady(
    durable: Durable,
    recovery: RecoveryFile,
    resumeDraft = false,
  ): void {
    this.interrupted = null;
    this.durable = durable;
    this.images = new Map(
      durable.document.images.map(asset => [asset.id, asset]),
    );
    this.recovery = recovery;
    this.publish({
      status: 'ready',
      document: durable.document,
      activity: this.backingUp ? 'backup' : 'idle',
      ...(resumeDraft && { resumeDraft: true }),
    });
  }

  private requireRecovery(
    current: FileState,
    recovery: FileState,
    store: ImageStoreState | null,
    cause: LibraryProblem['cause'],
  ): void {
    this.durable = null;
    this.publish({
      status: 'recoveryRequired',
      problem: { current, recovery, store, cause },
      conflict: !!this.interrupted?.conflictText,
      canRestore:
        !this.interrupted &&
        !this.pendingRestore &&
        current !== 'UNREADABLE' &&
        recovery === 'VALID' &&
        libraryState(current, recovery, store ?? undefined) ===
          'RECOVERY_REQUIRED',
      activity: 'idle',
    });
  }

  /**
   * The first launch: no document and no stored data. The starter grid is
   * written as the current document; there is no recovery document yet.
   */
  private async commitStarter(): Promise<void> {
    const document = createStarterDocument(
      () => this.newIdentifier(),
      this.initialLanguage,
    );
    const check = validateDocument(document);
    if (!check.ok) {
      this.publish({ status: 'starterFailed' });
      return;
    }
    const starter: Durable = {
      document: check.document,
      text: serializeDocument(check.document),
    };
    const result = await this.files
      .writeDocument('current', starter.text)
      .catch(() => ({ kind: 'unknown' as const }));
    if (result.kind === 'written') {
      this.becomeReady(starter, { state: 'MISSING', text: null });
      return;
    }
    if (result.kind === 'failed') {
      this.publish({ status: 'starterFailed' });
      return;
    }
    // Unknown: read again. The starter found gives READY; no data at all
    // gives the first-launch failure again; anything else needs recovery.
    const reads = await this.readDocuments();
    const current = classifyDocument(reads.current);
    const recovery = classifyDocument(reads.recovery);
    if (
      current.state === 'VALID' &&
      current.text === starter.text &&
      recovery.state === 'MISSING'
    ) {
      this.becomeReady(starter, { state: 'MISSING', text: null });
      return;
    }
    if (current.state === 'MISSING' && recovery.state === 'MISSING') {
      const store = classifyStore(
        await this.files
          .inspectStore()
          .catch(() => ({ kind: 'failed', detail: 'exception' } as const)),
      );
      if (store === 'EMPTY') {
        this.publish({ status: 'starterFailed' });
        return;
      }
      this.requireRecovery(
        current.state,
        recovery.state,
        store,
        'reconciliation',
      );
      return;
    }
    this.requireRecovery(current.state, recovery.state, null, 'reconciliation');
  }

  // Changes

  /**
   * Queues a change. apply runs on the latest durable document; a change
   * that creates a grid or a card receives a new identifier, which a saved
   * outcome reports.
   */
  private mutate(
    apply: (newId: string) => OperationResult,
    creates = false,
  ): Promise<MutationOutcome> {
    if (this.snapshot.status === 'recoveryRequired') {
      return Promise.resolve(NOT_SAVED.recoveryRequired);
    }
    if (this.backingUp) return Promise.resolve(NOT_SAVED.blocked);
    if (this.reconciling || this.snapshot.status !== 'ready') {
      return Promise.resolve(NOT_SAVED.blocked);
    }
    const epoch = this.epoch;
    return this.enqueue(async (): Promise<MutationOutcome> => {
      if (epoch !== this.epoch || this.reconciling) {
        return NOT_SAVED.blocked;
      }
      const before = this.durable;
      if (this.snapshot.status !== 'ready' || !before) {
        return this.snapshot.status === 'recoveryRequired'
          ? NOT_SAVED.recoveryRequired
          : NOT_SAVED.blocked;
      }
      const newId = creates ? this.newIdentifier() : '';
      const result = apply(newId);
      if (!result.ok) {
        return { status: 'rejected', failure: result };
      }
      const check = validateDocument(result.document);
      if (!check.ok) {
        return { status: 'rejected', failure: { reason: 'invalidDocument' } };
      }
      const after: Durable = {
        document: check.document,
        text: serializeDocument(check.document),
      };
      if (after.text === before.text) {
        return { status: 'saved' };
      }
      const outcome = await this.commit(before, after);
      return outcome.status === 'saved' && creates
        ? { status: 'saved', createdId: newId }
        : outcome;
    });
  }

  /**
   * The commit protocol (docs/DATA_MODEL.md#commit-protocol): the recovery
   * file is made to hold the durable document `before`, then `after`
   * replaces the current document and is published.
   */
  private async commit(
    before: Durable,
    after: Durable,
  ): Promise<MutationOutcome> {
    this.setActivity('saving');
    try {
      if (this.recovery.text !== before.text) {
        if (this.recovery.state === 'CORRUPT') {
          // Never overwritten: kept as evidence first.
          const kept = await this.files
            .preserveDocument('recovery', this.newIdentifier())
            .catch(() => ({ kind: 'unknown' as const }));
          if (kept.kind === 'failed') {
            return NOT_SAVED.writeFailed;
          }
          if (kept.kind === 'unknown') {
            return await this.reconcile(before, null);
          }
          this.recovery = { state: 'MISSING', text: null };
        }
        const saved = await this.files
          .writeDocument('recovery', before.text)
          .catch(() => ({ kind: 'unknown' as const }));
        if (saved.kind === 'failed') {
          return NOT_SAVED.writeFailed;
        }
        if (saved.kind === 'unknown') {
          return await this.reconcile(before, null);
        }
        this.recovery = { state: 'VALID', text: before.text };
      }
      const written = await this.files
        .writeDocument('current', after.text)
        .catch(() => ({ kind: 'unknown' as const }));
      if (written.kind === 'written') {
        this.becomeReady(after, this.recovery);
        return { status: 'saved' };
      }
      if (written.kind === 'failed') {
        return NOT_SAVED.writeFailed;
      }
      return await this.reconcile(before, after);
    } finally {
      this.setActivity('idle');
    }
  }

  /**
   * After an unknown outcome: reads both documents and publishes what they
   * hold, if it is what the interrupted commit can have left. The current
   * document is `before`, or `after` if the commit reached its last step, in
   * which case the recovery document must be `before` (P-7). The recovery
   * file holds what it held or `before`. Anything else, or a failed read,
   * requires recovery.
   */
  private async reconcile(
    before: Durable,
    after: Durable | null,
  ): Promise<MutationOutcome> {
    this.epoch += 1;
    this.reconciling = true;
    this.setActivity('checking');
    try {
      const reads = await this.readDocuments();
      const current = classifyDocument(reads.current);
      const recovery = classifyDocument(reads.recovery);
      const currentText = textOf(current);
      const recoveryText = textOf(recovery);

      if (after && currentText === after.text) {
        if (recoveryText === before.text) {
          this.becomeReady(after, { state: 'VALID', text: before.text });
          return { status: 'saved' };
        }
      } else if (currentText === before.text) {
        const knownBefore = this.recovery;
        const recoveryExpected =
          recovery.state === 'VALID'
            ? recoveryText === before.text ||
              (knownBefore.state === 'VALID' &&
                recoveryText === knownBefore.text)
            : (recovery.state === 'MISSING' || recovery.state === 'CORRUPT') &&
              knownBefore.state !== 'VALID';
        if (recoveryExpected) {
          this.becomeReady(
            before,
            recoveryFile(recovery),
            !!this.interrupted,
          );
          return NOT_SAVED.unchanged;
        }
      }
      // A third valid document may be opened only by explicit choice.
      // Never use this path to accept D′ without the P-7 recovery copy.
      const conflictText =
        currentText !== before.text &&
        currentText !== after?.text &&
        libraryState(current.state, recovery.state) === 'READY'
          ? currentText
          : null;
      this.interrupted = { before, after, conflictText };
      this.requireRecovery(
        current.state,
        recovery.state,
        null,
        'reconciliation',
      );
      return NOT_SAVED.recoveryRequired;
    } finally {
      this.reconciling = false;
    }
  }
}
