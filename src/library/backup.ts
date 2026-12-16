import type { ImageAssetV1, LibraryDocument } from './types';
import {
  isIdentifier,
  parseDocumentText,
  serializeDocument,
  validateDocument,
} from './validation';

export type BackupResult =
  | 'cancelled'
  | 'failed'
  | 'exported'
  | 'restored'
  | 'unconfirmed';
export type BackupPreview = ReturnType<typeof counts> & { createdAt: string };
export type BackupSelection =
  | { status: 'cancelled' | 'failed' }
  | { status: 'staged'; text: string; manifest: string; inventory: string };

export function counts(document: LibraryDocument) {
  return {
    grids: document.grids.length,
    cards: document.grids.reduce((sum, g) => sum + g.cards.length, 0),
    images: document.images.length,
  };
}

export function metadata(document: LibraryDocument, createdAt: string) {
  return {
    formatVersion: 1,
    schemaVersion: document.schemaVersion,
    createdAt,
    ...counts(document),
  };
}

function filename(asset: ImageAssetV1) {
  return asset.id + (asset.mediaType === 'image/png' ? '.png' : '.jpg');
}

export function assets(document: LibraryDocument) {
  return document.images
    .map(a => [filename(a), a.width, a.height].join(' '))
    .join('\n');
}

// Compare the canonical manifest to an independently computed inventory.
// No entry name, count, size, digest or version from the archive is trusted.
export function validateBackup(
  selection: Extract<BackupSelection, { status: 'staged' }>,
) {
  try {
    const parsed = parseDocumentText(selection.text);
    if (
      parsed.state !== 'VALID' ||
      serializeDocument(parsed.document) !== selection.text
    )
      return null;
    const doc = parsed.document;
    const lines = selection.inventory.split('\n');
    if (lines.length !== doc.images.length + 1 || doc.images.length > 8192)
      return null;
    const hashes = lines.map(line => line.slice(0, 64));
    if (
      !hashes.every(hash => /^[0-9a-f]{64}$/.test(hash)) ||
      lines[0] !== hashes[0]
    )
      return null;
    const expected = assets(doc).split('\n');
    if (
      doc.images.some(
        (a, i) =>
          a.width > 1600 ||
          a.height > 1600 ||
          lines[i + 1] !== hashes[i + 1] + ' ' + expected[i],
      )
    )
      return null;
    // Only a flat header and an array of hex strings are valid.
    if (
      selection.manifest.length > 1048576 ||
      !/^\{[^{}[\]]*\[[^{}[\]]*\]\}$/.test(selection.manifest)
    )
      return null;
    const { createdAt, platform, appVersion } = JSON.parse(selection.manifest);
    if (
      typeof createdAt !== 'string' ||
      new Date(createdAt).toISOString() !== createdAt ||
      (platform !== 'ios' && platform !== 'android') ||
      typeof appVersion !== 'string' ||
      !/^[0-9]+(\.[0-9]+){0,3}$/.test(appVersion)
    )
      return null;
    if (
      JSON.stringify({
        ...metadata(doc, createdAt),
        platform,
        appVersion,
        sha256: hashes,
      }) !== selection.manifest
    )
      return null;
    return {
      document: doc,
      hashes,
      preview: Object.freeze({ createdAt, ...counts(doc) }),
    };
  } catch {
    return null;
  }
}

// A restored asset is a new immutable local copy, even on a round trip
// to the same device. Keep shared references shared.
export function remapImages(
  doc: LibraryDocument,
  hashes: string[],
  reserved: Set<string>,
  nextId: () => string,
) {
  const ids = new Map<string, string>();
  doc.images.forEach(asset => reserved.add(asset.id));
  for (const asset of doc.images) {
    const id = nextId();
    if (!isIdentifier(id) || reserved.has(id)) return null;
    reserved.add(id);
    ids.set(asset.id, id);
  }
  const check = validateDocument({
    ...doc,
    images: doc.images.map(a => ({ ...a, id: ids.get(a.id) })),
    grids: doc.grids.map(g => ({
      ...g,
      cards: g.cards.map(c => ({
        ...c,
        imageId: c.imageId === null ? null : ids.get(c.imageId),
      })),
    })),
  });
  if (!check.ok) return null;
  return {
    document: check.document,
    targets: check.document.images
      .map((a, i) => filename(a) + ' ' + hashes[i + 1])
      .join('\n'),
  };
}
