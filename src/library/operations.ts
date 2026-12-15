/**
 * Pure operations on the library document. Each takes the latest
 * durable document and returns a new one, or the reason it cannot apply;
 * the input is never changed. Only an explicit move changes cells
 * (DI-4), and a card is removed only by deleting it
 * or its grid, both confirmed by the user (DI-5, D11). Names and labels are
 * stored without leading and trailing white space and are never truncated.
 *
 * The store validates every result in full before writing it (DI-7).
 *
 * Pure TypeScript: no React, React Native or native imports.
 *
 * @format
 */

import { MAX_GRID_DIMENSION, MIN_GRID_DIMENSION } from './limits';
import type {
  CardId,
  CardV1,
  GridId,
  GridV1,
  ImageAssetV1,
  LibraryDocument,
} from './types';
import {
  checkCardLabel,
  checkGridName,
  isIdentifier,
  normalizeText,
  type TextProblem,
} from './validation';

export type OperationFailure =
  | { readonly reason: 'gridNotFound' }
  | { readonly reason: 'cardNotFound' }
  | { readonly reason: 'staleMove' }
  | { readonly reason: 'cellOccupied' }
  | { readonly reason: 'cellOutOfRange' }
  | { readonly reason: 'invalidDimensions' }
  | { readonly reason: 'duplicateId' }
  | { readonly reason: 'invalidName'; readonly problem: TextProblem }
  | { readonly reason: 'invalidLabel'; readonly problem: TextProblem };

export type OperationResult =
  | { readonly ok: true; readonly document: LibraryDocument }
  | ({ readonly ok: false } & OperationFailure);

function ok(
  document: LibraryDocument,
  image?: ImageAssetV1 | null,
): OperationResult {
  if (!image && !document.images.length) {
    return { ok: true, document };
  }
  const referenced = new Set(
    document.grids.flatMap(grid => grid.cards.map(card => card.imageId)),
  );
  const images = document.images.filter(asset => referenced.has(asset.id));
  if (image) {
    if (!isNewIdentifier(document, image.id)) {
      return failure({ reason: 'duplicateId' });
    }
    images.push(image);
  }
  return { ok: true, document: { ...document, images } };
}

function failure(result: OperationFailure): OperationResult {
  return { ok: false, ...result };
}

function isUsedIdentifier(document: LibraryDocument, id: string): boolean {
  return (
    document.images.some(image => image.id === id) ||
    document.grids.some(
      grid => grid.id === id || grid.cards.some(card => card.id === id),
    )
  );
}

function isNewIdentifier(document: LibraryDocument, id: string): boolean {
  return isIdentifier(id) && !isUsedIdentifier(document, id);
}

function isDimension(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= MIN_GRID_DIMENSION &&
    value <= MAX_GRID_DIMENSION
  );
}

/** Replaces one grid, keeping the others and the order. */
function withGrid(
  document: LibraryDocument,
  gridId: GridId,
  change: (grid: GridV1) => GridV1 | OperationFailure,
  image?: ImageAssetV1 | null,
): OperationResult {
  const index = document.grids.findIndex(grid => grid.id === gridId);
  if (index < 0) {
    return failure({ reason: 'gridNotFound' });
  }
  const changed = change(document.grids[index]);
  if ('reason' in changed) {
    return failure(changed);
  }
  const grids = document.grids.slice();
  grids[index] = changed;
  return ok({ ...document, grids }, image);
}

/** Adds a named, empty grid after the existing ones (creation order, D3). */
export function createGrid(
  document: LibraryDocument,
  grid: { id: GridId; name: string; rows: number; columns: number },
): OperationResult {
  if (!isDimension(grid.rows) || !isDimension(grid.columns)) {
    return failure({ reason: 'invalidDimensions' });
  }
  const name = normalizeText(grid.name);
  const problem = checkGridName(name);
  if (problem) {
    return failure({ reason: 'invalidName', problem });
  }
  if (!isNewIdentifier(document, grid.id)) {
    return failure({ reason: 'duplicateId' });
  }
  const created: GridV1 = {
    id: grid.id,
    name,
    rows: grid.rows,
    columns: grid.columns,
    cards: [],
  };
  return ok({ ...document, grids: [...document.grids, created] });
}

export function renameGrid(
  document: LibraryDocument,
  change: { gridId: GridId; name: string },
): OperationResult {
  const name = normalizeText(change.name);
  const problem = checkGridName(name);
  if (problem) {
    return failure({ reason: 'invalidName', problem });
  }
  return withGrid(document, change.gridId, grid => ({ ...grid, name }));
}

/** Removes a grid and its cards; the other grids keep their order. */
export function deleteGrid(
  document: LibraryDocument,
  change: { gridId: GridId },
): OperationResult {
  if (!document.grids.some(grid => grid.id === change.gridId)) {
    return failure({ reason: 'gridNotFound' });
  }
  return ok({
    ...document,
    grids: document.grids.filter(grid => grid.id !== change.gridId),
  });
}

function inBounds(grid: GridV1, row: number, column: number) {
  return (
    Number.isInteger(row) &&
    row >= 0 &&
    row < grid.rows &&
    Number.isInteger(column) &&
    column >= 0 &&
    column < grid.columns
  );
}

/** Both cells as seen by the user. Only explicit null means empty. */
export type CardMove = {
  readonly gridId: GridId;
  readonly source: CardV1;
  readonly row: number;
  readonly column: number;
  readonly destination: CardV1 | null;
};

function matches(card: CardV1 | undefined, expected: CardV1) {
  return (
    card !== undefined &&
    card.id === expected.id &&
    card.row === expected.row &&
    card.column === expected.column &&
    card.label === expected.label &&
    card.imageId === expected.imageId
  );
}

/** Check again inside the queue even when the editor offered a retry. */
export function moveProblem(
  grid: GridV1,
  move: CardMove,
): OperationFailure | null {
  const { gridId, source, row, column, destination } = move;
  if (!inBounds(grid, row, column)) {
    return { reason: 'cellOutOfRange' };
  }
  const from = grid.cards.find(card => card.id === source.id);
  const to = grid.cards.find(
    card => card.row === row && card.column === column,
  );
  if (
    grid.id !== gridId ||
    !matches(from, source) ||
    from === to ||
    (destination === null ? to !== undefined : !matches(to, destination))
  ) {
    return { reason: 'staleMove' };
  }
  return null;
}

/** Update only coordinates, retaining the durable cards and their array order. */
export function moveCard(
  document: LibraryDocument,
  move: CardMove,
): OperationResult {
  const { gridId, source, row, column, destination } = move;
  return withGrid(document, gridId, grid => {
    const problem = moveProblem(grid, move);
    if (problem) {
      return problem;
    }
    const cards = grid.cards.map(card => {
      if (card.id === source.id) {
        return { ...card, row, column };
      }
      return card.id === destination?.id
        ? { ...card, row: source.row, column: source.column }
        : card;
    });
    return { ...grid, cards };
  });
}

/** Adds a card at an empty cell. */
export function addCard(
  document: LibraryDocument,
  card: {
    gridId: GridId;
    cardId: CardId;
    row: number;
    column: number;
    label: string;
    image?: ImageAssetV1 | null;
  },
): OperationResult {
  const label = normalizeText(card.label);
  const problem = checkCardLabel(label);
  if (problem) {
    return failure({ reason: 'invalidLabel', problem });
  }
  if (!isNewIdentifier(document, card.cardId)) {
    return failure({ reason: 'duplicateId' });
  }
  return withGrid(
    document,
    card.gridId,
    grid => {
      if (!inBounds(grid, card.row, card.column)) {
        return { reason: 'cellOutOfRange' };
      }
      if (
        grid.cards.some(c => c.row === card.row && c.column === card.column)
      ) {
        return { reason: 'cellOccupied' };
      }
      const added: CardV1 = {
        id: card.cardId,
        label,
        row: card.row,
        column: card.column,
        imageId: card.image?.id ?? null,
      };
      return { ...grid, cards: [...grid.cards, added] };
    },
    card.image,
  );
}

/** Omitted image keeps the reference, null removes it. Identity and cell stay. */
export function editCard(
  document: LibraryDocument,
  change: {
    gridId: GridId;
    cardId: CardId;
    label: string;
    image?: ImageAssetV1 | null;
  },
): OperationResult {
  const label = normalizeText(change.label);
  const problem = checkCardLabel(label);
  if (problem) {
    return failure({ reason: 'invalidLabel', problem });
  }
  return withGrid(
    document,
    change.gridId,
    grid => {
      const index = grid.cards.findIndex(card => card.id === change.cardId);
      if (index < 0) {
        return { reason: 'cardNotFound' };
      }
      const cards = grid.cards.slice();
      cards[index] = {
        ...cards[index],
        label,
        imageId:
          change.image === undefined
            ? cards[index].imageId
            : change.image?.id ?? null,
      };
      return { ...grid, cards };
    },
    change.image,
  );
}

/** Removes one card; its cell becomes empty and no other card moves. */
export function deleteCard(
  document: LibraryDocument,
  change: { gridId: GridId; cardId: CardId },
): OperationResult {
  return withGrid(document, change.gridId, grid => {
    if (!grid.cards.some(card => card.id === change.cardId)) {
      return { reason: 'cardNotFound' };
    }
    return {
      ...grid,
      cards: grid.cards.filter(card => card.id !== change.cardId),
    };
  });
}
