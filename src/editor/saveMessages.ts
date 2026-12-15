/**
 * The localized message for each outcome of a change (docs/DATA_MODEL.md,
 * save outcomes). A change is shown as saved only when the store reports it
 * durable; every other outcome has a message, and none claims more than the
 * store knows: an outcome that was unknown is reported only after the store
 * checked it.
 *
 * @format
 */

import type { Translate } from '../i18n';
import { MAX_CARD_LABEL_LENGTH, MAX_GRID_NAME_LENGTH } from '../library/limits';
import type { MutationOutcome } from '../library/libraryStore';
import type { TextProblem } from '../library/validation';

export function gridNameProblem(t: Translate, problem: TextProblem): string {
  switch (problem) {
    case 'blank':
      return t('gridNameBlank');
    case 'tooLong':
      return t('gridNameTooLong')(MAX_GRID_NAME_LENGTH);
    case 'malformed':
      return t('gridNameMalformed');
  }
}

export function cardLabelProblem(t: Translate, problem: TextProblem): string {
  switch (problem) {
    case 'blank':
      return t('cardLabelBlank');
    case 'tooLong':
      return t('cardLabelTooLong')(MAX_CARD_LABEL_LENGTH);
    case 'malformed':
      return t('cardLabelMalformed');
  }
}

/** What went wrong with a change that was not saved. */
export type SaveProblem =
  /** The text of the draft: shown with its field. */
  | { readonly field: true; readonly text: string }
  /** The save itself: shown as an error notice. */
  | { readonly field: false; readonly text: string };

/** The problem of an outcome, or null when it was saved. */
export function saveProblem(
  t: Translate,
  outcome: MutationOutcome,
): SaveProblem | null {
  switch (outcome.status) {
    case 'saved':
      return null;
    case 'rejected': {
      const { failure } = outcome;
      if (failure.reason === 'invalidName') {
        return { field: true, text: gridNameProblem(t, failure.problem) };
      }
      if (failure.reason === 'invalidLabel') {
        return { field: true, text: cardLabelProblem(t, failure.problem) };
      }
      if (failure.reason === 'invalidDocument') {
        return { field: false, text: t('saveInvalid') };
      }
      // The grid or the cell changed since the draft was opened.
      return { field: false, text: t('saveConflict') };
    }
    case 'notSaved':
      switch (outcome.reason) {
        case 'writeFailed':
          return { field: false, text: t('saveFailed') };
        case 'unchanged':
          return { field: false, text: t('saveNotApplied') };
        case 'blocked':
          return { field: false, text: t('saveBlocked') };
        case 'recoveryRequired':
          return { field: false, text: t('saveRecoveryRequired') };
      }
  }
}
