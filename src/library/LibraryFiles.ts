/**
 * The LibraryFiles boundary between the library store and the device's files
 * (docs/ARCHITECTURE.md#boundaries). It has two implementations: the native
 * adapter over VoxStorage (nativeLibraryFiles.ts) and an in-memory fake for
 * Jest (testing/FakeLibraryFiles.ts), which keeps this contract.
 *
 * JavaScript names documents by kind and never sends file paths. Every method
 * settles; none rejects. Calls run one at a time, in the order they were
 * made, on one queue shared by the whole process: a call starts only after
 * every earlier call has finished on the device, also one whose result
 * already reached JavaScript as unknown (for example after a timeout). A read
 * made after a write therefore always sees what that write left.
 *
 * Pure types: no React, React Native or native imports.
 *
 * After a native rename or directory flush with an unknown outcome, the
 * next read first synchronizes the directory on the same queue. Both files
 * remain unreadable on failure. Retry checks again without a new write.
 *
 * @format
 */

import type { BackupSelection } from './backup';
import type { ImageAssetV1 } from './types';

export type ImageSource = 'photos' | 'files';
export type ImageImport =
  | { readonly kind: 'imported'; readonly asset: ImageAssetV1 }
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'failed' };

/** The current document (library.json) or the recovery document. */
export type DocumentKind = 'current' | 'recovery';

/** What reading one document file found. */
export type DocumentRead =
  /** The file does not exist. */
  | { readonly kind: 'missing' }
  /**
   * The file exists, or might, but could not be read: input/output error,
   * permission, data protection, a timeout. Never evidence of absence.
   */
  | { readonly kind: 'unreadable'; readonly detail: string }
  /** Invalid UTF-8 within the v1 size limit. Larger or unknown sizes are unreadable. */
  | { readonly kind: 'notText' }
  /** UTF-8 containing NUL. Only the digest identifies the original bytes. */
  | { readonly kind: 'nulText'; readonly scanText: string; readonly sha256: string }
  /** The file's complete content. */
  | { readonly kind: 'text'; readonly text: string };

export type DocumentReads = {
  readonly current: DocumentRead;
  readonly recovery: DocumentRead;
};

/**
 * The result of replacing a document atomically (temporary file, flush,
 * rename, directory flush).
 */
export type WriteResult =
  /** The new content replaced the file and was flushed. */
  | { readonly kind: 'written' }
  /** Confirmed failure: the file was not replaced and holds what it held. */
  | { readonly kind: 'failed'; readonly detail: string }
  /**
   * Unknown outcome: the file may hold the old or the new content. Never a
   * confirmed failure (P-6).
   */
  | { readonly kind: 'unknown'; readonly detail: string };

/**
 * The result of keeping a damaged document as evidence: it is renamed to a
 * name that no document reads (library.damaged-<id>.json or
 * library.recovery.damaged-<id>.json), never overwritten or deleted.
 */
export type PreserveResult =
  | { readonly kind: 'preserved' }
  /** There was no file to keep. */
  | { readonly kind: 'missing' }
  /** Confirmed failure: the file is still in place. */
  | { readonly kind: 'failed'; readonly detail: string }
  /** The file may or may not have been renamed. */
  | { readonly kind: 'unknown'; readonly detail: string };

/**
 * The names of the entries of the VoxTacta directory and of its images
 * directory. A missing directory lists as empty; a directory that cannot be
 * listed is a failure, never empty (P-8).
 */
export type StoreListing =
  | {
      readonly kind: 'listed';
      readonly documents: readonly string[];
      readonly images: readonly string[];
    }
  | { readonly kind: 'failed'; readonly detail: string };

export interface LibraryFiles {
  lastExport(): Promise<number | null>;
  exportBackup(
    text: string,
    metadata: string,
    assets: string,
  ): Promise<'exported' | 'cancelled' | 'failed'>;
  openBackup(token: string, assets: string): Promise<BackupSelection>;
  installBackup(
    token: string,
    assets: string,
    targets: string,
  ): Promise<boolean>;
  discardBackup(token: string): Promise<void>;
  /** Only a fully published, immutable asset can be returned. */
  importImage(source: ImageSource, id: string): Promise<ImageImport>;
  /** Best effort, at safe startup only. */
  collectImages(keep: readonly string[]): Promise<void>;
  /** Local location only. No file read or availability claim. */
  imageUri(asset: ImageAssetV1): string;
  /** Reads both documents. */
  readDocuments(): Promise<DocumentReads>;
  /** Replaces a document atomically with the given text. */
  writeDocument(kind: DocumentKind, text: string): Promise<WriteResult>;
  /**
   * Keeps a damaged document under an evidence name built from evidenceId
   * (an identifier from createIdentifier). Never overwrites another file.
   */
  preserveDocument(
    kind: DocumentKind,
    evidenceId: string,
  ): Promise<PreserveResult>;
  /** Lists the stored files, to tell a first launch from missing documents. */
  inspectStore(): Promise<StoreListing>;
  /** A new random identifier (lower-case version 4 UUID). Synchronous. */
  createIdentifier(): string;
}
