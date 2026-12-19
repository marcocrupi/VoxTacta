/**
 * The LibraryFiles native adapter: the only code that talks to the VoxStorage
 * Turbo Native Module (docs/ARCHITECTURE.md#dependency-direction-approved).
 * It forwards calls unchanged and reads native results conservatively: a
 * result it does not recognize, a rejected call or a call that does not
 * answer in time is never read as a missing file, an empty store, a success
 * or a confirmed failure (P-6, P-8). It never rejects.
 *
 * A timeout only stops waiting: the native call goes on, and VoxStorage runs
 * every later call after it on its serial queue, so a later read sees what
 * the late call left (LibraryFiles contract).
 *
 * @format
 */

import type {
  DocumentKind,
  DocumentRead,
  DocumentReads,
  LibraryFiles,
  ImageImport,
  PreserveResult,
  StoreListing,
  WriteResult,
} from './LibraryFiles';
import { isIdentifier } from './validation';
import { MAX_DOCUMENT_BYTES } from './limits';
import NativeVoxStorage, { type Spec } from './NativeVoxStorage';

/** How long a native call may take before its outcome counts as unknown. */
export const NATIVE_CALL_TIMEOUT_MS = 30000;

const UNEXPECTED = 'unexpected result';

function fields(payload: unknown): Record<string, unknown> {
  return typeof payload === 'object' && payload !== null
    ? (payload as Record<string, unknown>)
    : {};
}

function detailOf(payload: Record<string, unknown>, fallback: string): string {
  return typeof payload.detail === 'string' ? payload.detail : fallback;
}

function readOf(value: unknown): DocumentRead {
  const payload = fields(value);
  switch (payload.status) {
    case 'missing':
      return { kind: 'missing' };
    case 'notText': {
      const { byteCount } = payload;
      if (
        typeof byteCount !== 'number' ||
        !Number.isSafeInteger(byteCount) ||
        byteCount <= 0
      ) {
        return { kind: 'unreadable', detail: UNEXPECTED };
      }
      return byteCount > MAX_DOCUMENT_BYTES
        ? { kind: 'unreadable', detail: 'unknown version' }
        : { kind: 'notText' };
    }
    case 'nulText': {
      const { text, sha256 } = payload;
      if (
        typeof text === 'string' &&
        text.includes('\u0001') &&
        typeof sha256 === 'string' &&
        /^[0-9a-f]{64}$/.test(sha256)
      ) {
        return { kind: 'nulText', scanText: text, sha256 };
      }
      return { kind: 'unreadable', detail: UNEXPECTED };
    }
    case 'text':
      if (typeof payload.text === 'string') {
        return { kind: 'text', text: payload.text };
      }
      return { kind: 'unreadable', detail: UNEXPECTED };
    case 'unreadable':
      return { kind: 'unreadable', detail: detailOf(payload, 'unreadable') };
    default:
      return { kind: 'unreadable', detail: UNEXPECTED };
  }
}

function readsOf(value: unknown): DocumentReads {
  const payload = fields(value);
  return {
    current: readOf(payload.current),
    recovery: readOf(payload.recovery),
  };
}

function writeOf(value: unknown): WriteResult {
  const payload = fields(value);
  switch (payload.status) {
    case 'written':
      return { kind: 'written' };
    case 'failed':
      return { kind: 'failed', detail: detailOf(payload, 'failed') };
    case 'unknown':
      return { kind: 'unknown', detail: detailOf(payload, 'unknown') };
    default:
      return { kind: 'unknown', detail: UNEXPECTED };
  }
}

function preserveOf(value: unknown): PreserveResult {
  const payload = fields(value);
  switch (payload.status) {
    case 'preserved':
      return { kind: 'preserved' };
    case 'missing':
      return { kind: 'missing' };
    case 'failed':
      return { kind: 'failed', detail: detailOf(payload, 'failed') };
    default:
      return { kind: 'unknown', detail: detailOf(payload, UNEXPECTED) };
  }
}

function isNameList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(name => typeof name === 'string');
}

function listingOf(value: unknown): StoreListing {
  const payload = fields(value);
  if (
    payload.status === 'listed' &&
    isNameList(payload.documents) &&
    isNameList(payload.images)
  ) {
    return {
      kind: 'listed',
      documents: payload.documents,
      images: payload.images,
    };
  }
  return { kind: 'failed', detail: detailOf(payload, UNEXPECTED) };
}

/**
 * Settles with the native result read by `read`, or with `onTimeout` if
 * none arrives in time, or with `onRejection` if the call fails. A late
 * native result is ignored.
 */
function call<T>(
  start: () => Promise<unknown>,
  read: (value: unknown) => T,
  onRejection: T,
  onTimeout: T,
  timeoutMs: number,
): Promise<T> {
  return new Promise<T>(resolve => {
    let done = false;
    const finish = (result: T) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve(result);
      }
    };
    const timer = setTimeout(() => finish(onTimeout), timeoutMs);
    let pending: Promise<unknown>;
    try {
      pending = start();
    } catch {
      finish(onRejection);
      return;
    }
    Promise.resolve(pending).then(
      value => finish(read(value)),
      () => finish(onRejection),
    );
  });
}

function imageOf(value: unknown, requested: string): ImageImport {
  const { status, id, width, height, mediaType } = fields(value);
  if (status === 'cancelled') {
    return { kind: 'cancelled' };
  }
  function dimension(n: unknown): n is number {
    return typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 1600;
  }
  if (
    status === 'imported' &&
    id === requested &&
    isIdentifier(id) &&
    dimension(width) &&
    dimension(height) &&
    (mediaType === 'image/png' || mediaType === 'image/jpeg')
  ) {
    return { kind: 'imported', asset: { id, width, height, mediaType } };
  }
  return { kind: 'failed' };
}

/** A LibraryFiles over the VoxStorage module. */
export function createNativeLibraryFiles(
  module: Spec | null | undefined = NativeVoxStorage,
  timeoutMs: number = NATIVE_CALL_TIMEOUT_MS,
): LibraryFiles {
  if (!module) {
    // Nothing can be read, and nothing was written.
    const unreadable: DocumentRead = {
      kind: 'unreadable',
      detail: 'moduleUnavailable',
    };
    const unavailable = {
      kind: 'failed',
      detail: 'moduleUnavailable',
    } as const;
    return {
      lastExport: async () => null,
      exportBackup: async () => 'failed',
      openBackup: async () => ({ status: 'failed' }),
      installBackup: async () => false,
      discardBackup: async () => {},
      importImage: async () => ({ kind: 'failed' }),
      collectImages: async () => {},
      imageUri: () => '',
      readDocuments: () =>
        Promise.resolve({ current: unreadable, recovery: unreadable }),
      writeDocument: () => Promise.resolve(unavailable),
      preserveDocument: () => Promise.resolve(unavailable),
      inspectStore: () => Promise.resolve(unavailable),
      createIdentifier: () => {
        throw new Error('VoxStorage is not available');
      },
    };
  }

  let directory: string | undefined;
  return {
    lastExport: () =>
      call(
        () => module.lastExport(),
        value => {
          const { status, detail } = fields(value);
          const ms = Number(detail);
          return status === 'exported' &&
            typeof detail === 'string' &&
            Number.isSafeInteger(ms) &&
            ms > 0 &&
            ms <= 8640000000000000
            ? ms
            : null;
        },
        null,
        null,
        timeoutMs,
      ),
    exportBackup: async (text, metadata, assets) => {
      try {
        const { status } = await module.exportBackup(text, metadata, assets);
        if (status === 'exported' || status === 'cancelled') return status;
      } catch {}
      return 'failed';
    },
    openBackup: async (token, assets) => {
      try {
        const { status, text, manifest, inventory } = await module.openBackup(
          token,
          assets,
        );
        if (status === 'cancelled') return { status };
        if (
          status === 'staged' &&
          typeof text === 'string' &&
          typeof manifest === 'string' &&
          typeof inventory === 'string'
        )
          return { status, text, manifest, inventory };
      } catch {}
      return { status: 'failed' };
    },
    installBackup: (token, assets, targets) =>
      call(
        () => module.installBackup(token, assets, targets),
        value => fields(value).status === 'installed',
        false,
        false,
        Math.max(timeoutMs, 120000),
      ),
    discardBackup: token =>
      call(
        () => module.discardBackup(token),
        () => undefined,
        undefined,
        undefined,
        timeoutMs,
      ),
    imageUri: asset => {
      try {
        directory ??= module.imagesDirectory();
        if (directory?.startsWith('file:///') && isIdentifier(asset.id)) {
          return (
            directory +
            asset.id +
            (asset.mediaType === 'image/png' ? '.png' : '.jpg')
          );
        }
      } catch {
        // The view can still show the label and the unavailable placeholder.
      }
      return '';
    },
    importImage: async (source, id) => {
      // No deadline while the user is choosing. Native bounds provider work.
      try {
        return imageOf(await module.importImage(source, id), id);
      } catch {
        return { kind: 'failed' };
      }
    },
    collectImages: keep =>
      call<void>(
        () => module.collectImages(JSON.stringify(keep)),
        () => undefined,
        undefined,
        undefined,
        timeoutMs,
      ),
    readDocuments: () =>
      call(
        () => module.readDocuments(),
        readsOf,
        {
          current: { kind: 'unreadable', detail: 'rejected' },
          recovery: { kind: 'unreadable', detail: 'rejected' },
        },
        {
          current: { kind: 'unreadable', detail: 'timeout' },
          recovery: { kind: 'unreadable', detail: 'timeout' },
        },
        timeoutMs,
      ),
    writeDocument: (kind: DocumentKind, text: string) =>
      call(
        () => module.writeDocument(kind, text),
        writeOf,
        { kind: 'unknown', detail: 'rejected' },
        { kind: 'unknown', detail: 'timeout' },
        timeoutMs,
      ),
    preserveDocument: (kind: DocumentKind, evidenceId: string) =>
      call(
        () => module.preserveDocument(kind, evidenceId),
        preserveOf,
        { kind: 'unknown', detail: 'rejected' },
        { kind: 'unknown', detail: 'timeout' },
        timeoutMs,
      ),
    inspectStore: () =>
      call(
        () => module.inspectStore(),
        listingOf,
        { kind: 'failed', detail: 'rejected' },
        { kind: 'failed', detail: 'timeout' },
        timeoutMs,
      ),
    createIdentifier: () => module.generateIdentifier().toLowerCase(),
  };
}

/** Same bridge, separate file and queue. Never part of LibraryFiles. */
export const nativeLayoutFile = NativeVoxStorage;
export const nativeAdaptiveFile = NativeVoxStorage;
export const nativeWelcomeFile = NativeVoxStorage;
