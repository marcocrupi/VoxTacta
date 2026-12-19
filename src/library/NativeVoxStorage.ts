/**
 * Codegen specification of the VoxStorage Turbo Native Module
 * (docs/adr/0004-first-party-native-modules.md). Only the LibraryFiles
 * native adapter (nativeLibraryFiles.ts) imports it.
 *
 * Native contract, implemented in ios/VoxTacta/Native/VoxStorage. The files
 * live in <Application Support>/VoxTacta: library.json (kind 'current'),
 * library.recovery.json (kind 'recovery') and images/.
 *
 * - The two adaptive methods use their own process-wide serial queue and
 *   a separate directory outside the library. Writes never create recovery
 *   copies. Only "written" confirms replacement.
 * - Every library call runs on one serial queue shared by the process, in the
 *   order the calls were made, also across module instances (a JavaScript
 *   reload). A call starts only after the previous one has finished.
 * - readDocuments(): { status, text?, sha256?, byteCount?, detail? } per document.
 *   status is 'missing' (the file does not exist), 'text' (its complete
 *   UTF-8 content), 'notText' (invalid UTF-8, with byteCount) or 'unreadable' (any
 *   other error: detail names it, for example 'EACCES'). For 'nulText', sha256
 *   identifies the original bytes. text replaces raw NUL with U+0001 for
 *   the bounded JSON scan only. It must never identify or restore a file.
 * - writeDocument(kind, text): writes text to a new temporary file in the
 *   same directory, flushes it (F_FULLFSYNC), renames it over the document
 *   and flushes the directory. { status, detail? }: 'written'; 'failed' when
 *   the document was certainly not replaced; 'unknown' when it may have
 *   been (rename failing with EIO, or the directory flush failing after the
 *   rename).
 * - preserveDocument(kind, evidenceId): renames the document, without ever
 *   replacing another file, to library.damaged-<evidenceId>.json or
 *   library.recovery.damaged-<evidenceId>.json. { status, detail? }:
 *   'preserved', 'missing', 'failed' or 'unknown'. evidenceId must be a
 *   lower-case UUID; anything else fails.
 * - inspectStore(): { status: 'listed', documents, images } with the names
 *   in the VoxTacta directory and in images/ (a missing directory lists as
 *   empty), or { status: 'failed', detail }.
 * - importImage(source, id): single selection, then queued normalization and
 *   exclusive publication. Only 'imported' includes asset metadata.
 * - collectImages(keep): first read only, JSON array of protected IDs.
 * - imagesDirectory(): synchronous file URL, no disk access.
 * - generateIdentifier(): a new random UUID (NSUUID), synchronously. (Not
 *   "newIdentifier": an Objective-C method named new... returns a retained
 *   object under ARC, which React Native's method invocation would leak.)
 * - Only owned temporaries and unreferenced assets are eligible for deletion.
 *
 * After a native rename or directory flush with an unknown outcome, the
 * next read first synchronizes the directory on the same queue. Both files
 * remain unreadable on failure. Retry checks again without a new write.
 *
 * @format
 */

import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type DocumentReadPayload = {
  status: string;
  text?: string;
  sha256?: string;
  byteCount?: number;
  detail?: string;
};

export type DocumentsPayload = {
  current: DocumentReadPayload;
  recovery: DocumentReadPayload;
};

export type OutcomePayload = {
  status: string;
  detail?: string;
};

export type ListingPayload = {
  status: string;
  documents?: string[];
  images?: string[];
  detail?: string;
};

export type ImagePayload = {
  status: string;
  id?: string;
  width?: number;
  height?: number;
  mediaType?: string;
};

export type BackupPayload = {
  status: string;
  manifest?: string;
  text?: string;
  inventory?: string;
};

export interface Spec extends TurboModule {
  // Separate process-wide serial queue, isolated from library I/O.
  // Device-only, separate directory. Only "written" confirms a save.
  readLayout(): Promise<DocumentReadPayload>;
  writeLayout(text: string): Promise<OutcomePayload>;
  // Beside the layout: "1" once the welcome message has been dismissed.
  readWelcome(): Promise<DocumentReadPayload>;
  writeWelcome(text: string): Promise<OutcomePayload>;
  readAdaptive(): Promise<DocumentReadPayload>;
  writeAdaptive(text: string): Promise<OutcomePayload>;
  lastExport(): Promise<OutcomePayload>;
  exportBackup(
    text: string,
    metadata: string,
    assets: string,
  ): Promise<OutcomePayload>;
  openBackup(token: string, assets: string): Promise<BackupPayload>;
  installBackup(
    token: string,
    assets: string,
    targets: string,
  ): Promise<OutcomePayload>;
  discardBackup(token: string): Promise<OutcomePayload>;
  readDocuments(): Promise<DocumentsPayload>;
  writeDocument(kind: string, text: string): Promise<OutcomePayload>;
  preserveDocument(kind: string, evidenceId: string): Promise<OutcomePayload>;
  importImage(source: string, id: string): Promise<ImagePayload>;
  collectImages(keep: string): Promise<OutcomePayload>;
  imagesDirectory(): string;
  inspectStore(): Promise<ListingPayload>;
  generateIdentifier(): string;
}

/** Absent (null) when the app binary has no VoxStorage module, as in Jest. */
export default TurboModuleRegistry.get<Spec>('VoxStorage');
