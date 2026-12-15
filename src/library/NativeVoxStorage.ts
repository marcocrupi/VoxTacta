/**
 * Codegen specification of the VoxStorage Turbo Native Module
 * (docs/adr/0004-first-party-native-modules.md). Only the LibraryFiles
 * native adapter (nativeLibraryFiles.ts) imports it.
 *
 * Native contract, implemented in ios/VoxTacta/Native/VoxStorage. The files
 * live in <Application Support>/VoxTacta: library.json (kind 'current'),
 * library.recovery.json (kind 'recovery') and images/.
 *
 * - Every call runs on one serial queue shared by the whole process, in the
 *   order the calls were made, also across module instances (a JavaScript
 *   reload). A call starts only after the previous one has finished.
 * - readDocuments(): for each document { status, text?, byteCount?, detail? } where
 *   status is 'missing' (the file does not exist), 'text' (its complete
 *   UTF-8 content), 'notText' (invalid UTF-8, with byteCount) or 'unreadable' (any
 *   other error: detail names it, for example 'EACCES').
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

export interface Spec extends TurboModule {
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
