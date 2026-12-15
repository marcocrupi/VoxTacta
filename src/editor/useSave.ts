/**
 * @format
 */

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useI18n } from '../i18n';
import type { GridId, CardId, ImageAssetV1 } from '../library/types';
import type { CardMove } from '../library/operations';
import type { MutationOutcome } from '../library/libraryStore';
import { saveProblem, type SaveProblem } from './saveMessages';

// The app keeps the submitted form across recovery, outside the screens
// that are replaced. No draft or command is persisted.
export type GridDraft =
  | { kind: 'create'; text: string; rows: number; columns: number }
  | { kind: 'rename'; text: string; gridId: GridId };
export type CardDraft = { image?: ImageAssetV1 | null } & (
  | { kind: 'add'; text: string; gridId: GridId; row: number; column: number }
  | { kind: 'edit'; text: string; gridId: GridId; cardId: CardId }
);
export type MoveDraft = CardMove & { kind: 'move'; text: string };
export type Draft = GridDraft | CardDraft | MoveDraft;

export const RememberDraft = createContext<(draft: Draft | null) => void>(
  () => {},
);

/**
 * Runs one change at a time for a sheet or a screen: `pending` while the
 * store works on it, then either `onSaved` or the problem to show. The draft
 * is the caller's and is never cleared here, so a change that was not saved
 * can be tried again as it is. A result that arrives after the component is
 * gone changes nothing.
 */
export function useSave(
  resumed: boolean | SaveProblem = false,
  afterSave: 'close' | 'stay' = 'close',
) {
  const { t } = useI18n();
  const remember = useContext(RememberDraft);
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<SaveProblem | null>(() =>
    resumed === true
      ? saveProblem(t, { status: 'notSaved', reason: 'unchanged' })
      : resumed || null,
  );
  const mounted = useRef(true);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const save = useCallback(
    async (
      command: () => Promise<MutationOutcome>,
      onSaved: (outcome: MutationOutcome) => void,
      draft: Draft | null = null,
    ) => {
      if (!mounted.current || locked.current) {
        return;
      }
      locked.current = true;
      remember(draft);
      setPending(true);
      setProblem(null);
      let outcome: MutationOutcome;
      try {
        outcome = await command();
      } catch {
        // The store does not reject; if it ever did, nothing was confirmed.
        outcome = { status: 'notSaved', reason: 'writeFailed' };
      }
      if (!mounted.current) {
        return;
      }
      // A successful sheet is closing. Keep it locked through unmount.
      locked.current =
        afterSave === 'close' && draft !== null && outcome.status === 'saved';
      if (
        outcome.status !== 'notSaved' ||
        outcome.reason !== 'recoveryRequired'
      ) {
        remember(null);
      }
      setPending(false);
      const found = saveProblem(t, outcome);
      if (found) {
        setProblem(found);
      } else {
        onSaved(outcome);
      }
    },
    [remember, afterSave, t],
  );

  function dismiss(close: () => void) {
    if (mounted.current && !locked.current) {
      locked.current = true;
      close();
    }
  }

  return {
    pending,
    problem,
    setProblem,
    save,
    dismiss,
    isLocked: () => locked.current || !mounted.current,
  };
}
