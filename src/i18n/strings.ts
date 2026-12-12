/**
 * The interface strings, one entry per message (D13, ADR-0002). Every
 * language implements this type, so a missing or extra message is a type
 * error. Card labels are user content: they never pass through here.
 *
 * @format
 */

export type Strings = {
  /** No installed voice for the speech language (it-IT). */
  speechErrorNoVoice: string;
  /** The audio session could not be activated. */
  speechErrorAudio: string;
  /** Any other speech failure. */
  speechErrorGeneric: string;
  /** Visible text of a temporary demonstration format button, e.g. "4 × 6". */
  demoGridFormat: (rows: number, columns: number) => string;
  /** Accessible name of the same button. */
  demoGridName: (rows: number, columns: number) => string;
};
