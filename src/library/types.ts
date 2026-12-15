/**
 * The library document, schemas v1 to v3 (docs/DATA_MODEL.md#library-document-v1).
 *
 * Pure types: no React, React Native or native imports.
 *
 * @format
 */

import type { Preferences, PresetVoice } from '../preferences';

/** The schema version this build reads and writes. */
export const SCHEMA_VERSION = 3;

/** Lower-case random (version 4) UUID; see docs/DATA_MODEL.md#identifiers. */
export type GridId = string;
export type CardId = string;
export type ImageId = string;

/**
 * A card at a fixed cell (D1). Letters, words and phrases are all cards with
 * a label (D4); the label is what is shown and spoken (D5).
 */
export type CardV1 = {
  readonly id: CardId;
  readonly label: string;
  /** Integer, 0 <= row < grid.rows. */
  readonly row: number;
  /** Integer, 0 <= column < grid.columns. */
  readonly column: number;
  /** null: the card has no image. Never absent (DI-8). */
  readonly imageId: ImageId | null;
};

export type GridV1 = {
  readonly id: GridId;
  /** Shown in the grid list; not an identifier: names may repeat. */
  readonly name: string;
  /** Integer, 1 to 6 (D2). */
  readonly rows: number;
  /** Integer, 1 to 6 (D2). */
  readonly columns: number;
  /** Array order carries no meaning; an empty cell has no entry. */
  readonly cards: readonly CardV1[];
};

/** An immutable image file. */
export type ImageAssetV1 = {
  readonly id: ImageId;
  readonly mediaType: 'image/jpeg' | 'image/png';
  /** Pixels, after normalization. */
  readonly width: number;
  readonly height: number;
};

export type LibraryDocumentV1 = {
  readonly schemaVersion: 1;
  /** Array order is the grid list order: creation order (D3). */
  readonly grids: readonly GridV1[];
  /** Each asset that the document references, once. */
  readonly images: readonly ImageAssetV1[];
};

export type LibraryDocumentV2 = Omit<LibraryDocumentV1, 'schemaVersion'> & {
  readonly schemaVersion: 2;
  readonly settings: Omit<Preferences, 'voice' | 'lowerPitch'> & {
    readonly voice: PresetVoice;
  };
};

/** The current schema. */
export type LibraryDocument = Omit<LibraryDocumentV1, 'schemaVersion'> & {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly settings: Preferences;
};
export type Grid = GridV1;
export type Card = CardV1;
