/**
 * The states of the stored files and of the library
 * (docs/DATA_MODEL.md#reading, P-8, P-9). UNKNOWN is never ABSENT: a file
 * that cannot be read is not missing, and a store that cannot be listed is
 * not empty.
 *
 * Pure TypeScript: no React, React Native or native imports.
 *
 * @format
 */

import type { DocumentRead, StoreListing } from './LibraryFiles';
import type { LibraryDocument } from './types';
import { parseDocumentText } from './validation';

export type FileState =
  | 'MISSING'
  | 'UNREADABLE'
  | 'CORRUPT'
  | 'UNSUPPORTED_VERSION'
  | 'VALID';

export type ImageStoreState = 'EMPTY' | 'ASSETS' | 'UNKNOWN';

export type LibraryState =
  | 'UNSUPPORTED'
  | 'MISSING'
  | 'RECOVERY_REQUIRED'
  | 'READY';

export type ClassifiedFile =
  | { readonly state: 'MISSING' }
  | { readonly state: 'UNREADABLE'; readonly detail: string }
  | {
      readonly state: 'CORRUPT';
      readonly reason: string;
      /** Exact text or a native digest for NUL. Neither for invalid UTF-8. */
      readonly text: string | null;
      readonly sha256?: string;
    }
  | { readonly state: 'UNSUPPORTED_VERSION'; readonly version: number }
  | {
      readonly state: 'VALID';
      readonly document: LibraryDocument;
      /** The file's exact text. */
      readonly text: string;
    };

export function classifyDocument(read: DocumentRead): ClassifiedFile {
  switch (read.kind) {
    case 'missing':
      return { state: 'MISSING' };
    case 'unreadable':
      return { state: 'UNREADABLE', detail: read.detail };
    case 'notText':
      return { state: 'CORRUPT', reason: 'not UTF-8 text', text: null };
    case 'nulText': {
      // Apply the same size, depth and version checks. Never publish scan text.
      const parsed = parseDocumentText(read.scanText);
      return parsed.state === 'CORRUPT'
        ? { ...parsed, text: null, sha256: read.sha256 }
        : { state: 'UNREADABLE', detail: 'unknown version' };
    }
    case 'text': {
      const parsed = parseDocumentText(read.text);
      if (parsed.state === 'VALID' || parsed.state === 'CORRUPT') {
        return { ...parsed, text: read.text };
      }
      return parsed;
    }
  }
}

/** Leftover temporary files: written by VoxStorage, never referenced. */
function isTemporary(name: string): boolean {
  return name.startsWith('.tmp-');
}

/** The image directory itself, whose content is listed separately. */
const IMAGES_DIRECTORY = 'images';

/**
 * Whether stored data may exist besides the two documents. Only leftover
 * temporary files are ignored: an image asset, a preserved damaged document
 * or any other entry counts as data (ASSETS), so that the starter grid is
 * never written next to it (P-9). A failed listing is UNKNOWN.
 */
export function classifyStore(listing: StoreListing): ImageStoreState {
  if (listing.kind === 'failed') {
    return 'UNKNOWN';
  }
  const data =
    listing.documents.some(
      name => name !== IMAGES_DIRECTORY && !isTemporary(name),
    ) || listing.images.some(name => !isTemporary(name));
  return data ? 'ASSETS' : 'EMPTY';
}

/**
 * The library state from the two files and, when both are missing, the
 * image store (the table in docs/DATA_MODEL.md#library-states). Without a
 * listing, the store is UNKNOWN.
 */
export function libraryState(
  current: FileState,
  recovery: FileState,
  store: ImageStoreState = 'UNKNOWN',
): LibraryState {
  if (current === 'UNSUPPORTED_VERSION' || recovery === 'UNSUPPORTED_VERSION') {
    return 'UNSUPPORTED';
  }
  if (current === 'MISSING' && recovery === 'MISSING') {
    return store === 'EMPTY' ? 'MISSING' : 'RECOVERY_REQUIRED';
  }
  if (current === 'VALID' && recovery !== 'UNREADABLE') {
    return 'READY';
  }
  return 'RECOVERY_REQUIRED';
}

export type CommitPermission = 'all' | 'starterOnly' | 'none';

/** Which commits a library state allows. */
export function commitPermission(state: LibraryState): CommitPermission {
  switch (state) {
    case 'READY':
      return 'all';
    case 'MISSING':
      return 'starterOnly';
    default:
      return 'none';
  }
}
