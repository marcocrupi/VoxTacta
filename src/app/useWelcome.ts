/**
 * @format
 */

import { useEffect, useState } from 'react';

export type WelcomeFile = {
  readWelcome(): Promise<{ status: string; text?: string }>;
  writeWelcome(text: string): Promise<{ status: string }>;
};

/** The text saved once the message is dismissed on this device. */
export const WELCOME_SEEN = '1';

/**
 * Whether the welcome message is due. It is due only when the device
 * confirms that no dismissal was saved: an unreadable or failed read never
 * shows it, so a storage problem cannot bring it back at every launch.
 * Dismissal hides it at once; a save that is not confirmed only means it
 * comes back at the next launch.
 */
export function useWelcome(file: WelcomeFile | null) {
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!file) return;
    let live = true;
    file.readWelcome().then(
      result => {
        if (live && result.status === 'missing') setDue(true);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [file]);

  function dismiss() {
    setDue(false);
    file?.writeWelcome(WELCOME_SEEN).catch(() => {});
  }
  return { due, dismiss };
}
