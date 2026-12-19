/**
 * The interface strings, one entry per message (D13, ADR-0002). Every
 * language implements this type, so a missing or extra message is a type
 * error. Card labels and grid names are user content: they never pass
 * through here, except as values inserted into a message.
 *
 * @format
 */

export type Strings = {
  // Start screen and keyboard
  keyboardLayout: string;
  alphabetical: string;
  layoutError: string;
  personalized: string;
  // Privacy explanation of local learning, one paragraph each (PO P4.2.1).
  /** Names the Read button by its label. */
  learningPurpose: string;
  learningPrivacy: string;
  /** Turning learning off is not clearing what it learned. */
  learningKeep: string;
  learningOn: string;
  learningOff: string;
  resetWords: string;
  resetExplain: string;
  resetAll: string;
  wordsCleared: string;
  retrySuggestions: string;
  learningError: string;
  backupTitle: string;
  lastExport: string;
  libraryContents: string;
  noExport: string;
  backupPrivacy: string;
  createBackup: string;
  restoreBackup: string;
  backupBusy: string;
  backupExported: string;
  backupRestored: string;
  backupFailed: string;
  replaceAll: string;
  currentLibrary: string;
  backupFrom: string;
  replaceWarning: string;
  backupCounts: (grids: number, cards: number, images: number) => string;
  settings: string;
  languageAndVoice: string;
  language: string;
  voice: string;
  listen: string;
  stopPreview: string;
  voiceSample: string;
  voiceListError: string;
  previewUnavailable: string;
  savedVoice: string;
  enhanced: string;
  premium: string;
  automatic: string;
  read: string;
  moreLetters: string;
  numbers: string;
  numberPrompt: string;
  keyboardAudio: string;
  audioHint: string;
  voiceFallbackTitle: string;
  saveFailedTitle: string;
  settingsUnavailableTitle: string;
  speechErrorNoVoiceTitle: string;
  speechErrorAudioTitle: string;
  speechErrorGenericTitle: string;
  voiceFallback: string;
  settingsUnavailable: string;
  start: string;
  keyboard: string;
  /** Start: what the keyboard offers, shown on its card and as its hint. */
  keyboardDescription: string;
  /** Start: what My grids is for, shown on its card and as its hint. */
  gridsDescription: string;
  // Welcome message (Start at first launch, Settings > About)
  aboutTitle: string;
  welcomeTitle: string;
  welcomeLead: string;
  welcomeStroke: string;
  welcomeWish: string;
  welcomeOrigin: string;
  welcomeShare: string;
  welcomeFree: string;
  welcomeReview: string;
  welcomeDedication: string;
  welcomeClosing: string;
  welcomeSignature: string;
  welcomeRole: string;
  welcomeContinue: string;
  welcomeClose: string;
  keyboardPrompt: string;
  space: string;
  clearMessage: string;
  backspace: string;
  backspaceHint: string;
  suggestion: (word: string) => string;
  suggestionHint: string;
  undoSuggestionHint: string;

  /** No installed voice for the speech language. */
  speechErrorNoVoice: string;
  /** The audio session could not be activated. */
  speechErrorAudio: string;
  /** Any other speech failure. */
  speechErrorGeneric: string;

  // Startup and stored data that cannot be used (D10, D11)

  /** While the stored grids are read. */
  libraryLoading: string;
  /** Title: the starter grid could not be saved on first launch. */
  starterFailedTitle: string;
  starterFailedBody: string;
  /** Title: stored data exists but cannot be used as is. */
  recoveryTitle: string;
  draftConflict: string;
  inconsistentFiles: string;
  heldDraft: string;
  discardDraft: string;
  openStored: string;
  versionUnknown: string;
  /** The documents are damaged, unreadable or inconsistent. */
  recoveryBodyDamaged: string;
  /** The current document is missing; the recovery copy is not. */
  recoveryBodyMissingCurrent: string;
  /** What VoxTacta never does without confirmation. */
  recoveryBodyPolicy: string;
  /** No document, but other VoxTacta data (such as images) exists. */
  recoveryBodyMissingWithData: string;
  /** No document, and the storage could not be checked. */
  recoveryBodyMissingUnknown: string;
  /** Added when checking an uncertain save found the problem. */
  recoveryBodyUnconfirmedChange: string;
  /** Added when a valid recovery copy exists. */
  recoveryBodyCanRestore: string;
  /** Title: the data was saved by a newer version. */
  unsupportedTitle: string;
  unsupportedBody: string;
  /** Reads the stored data again. */
  retry: string;
  /** Replaces the current document with the recovery copy. */
  restoreAction: string;
  restoreConfirmTitle: string;
  restoreConfirmBody: string;
  restoreConfirmAction: string;
  restoreInProgress: string;
  restoreUnconfirmed: string;
  restoreFailed: string;
  restoreUnavailable: string;

  // Home: the grid list

  homeTitle: string;
  newGrid: string;
  homeEmptyTitle: string;
  homeEmptyBody: string;
  /** Size of a grid, e.g. "2 righe, 3 colonne". */
  gridSize: (rows: number, columns: number) => string;
  /** Number of cards of a grid. */
  cardCount: (count: number) => string;
  /** Hint of a grid tile, which opens the grid for communication. */
  openGridHint: string;
  /** Visible text of the grid actions. */
  editAction: string;
  renameAction: string;
  deleteAction: string;
  /** Accessible names of the grid actions, with the grid name. */
  editGridName: (name: string) => string;
  renameGridName: (name: string) => string;
  deleteGridName: (name: string) => string;
  deleteGridTitle: (name: string) => string;
  deleteGridBody: string;
  cancel: string;

  // Grid sheets

  newGridTitle: string;
  renameGridTitle: string;
  gridNameField: string;
  rowsField: string;
  columnsField: string;
  fewerRows: string;
  moreRows: string;
  fewerColumns: string;
  moreColumns: string;
  /** Accessible value of a dimension, e.g. "2 righe". */
  rowsValue: (rows: number) => string;
  columnsValue: (columns: number) => string;
  createAction: string;
  saveAction: string;
  gridNameBlank: string;
  gridNameTooLong: (max: number) => string;
  gridNameMalformed: string;

  // Editor

  /** Returns to the grid list, from the editor or from communication. */
  backToHome: string;
  backToHomeHint: string;
  editGridHint: string;
  editMode: string;
  finishEditing: string;
  editorInstructions: string;
  editorEmpty: string;
  editorSingle: string;
  editorFull: string;
  moveMode: string;
  /** Accessible name of an empty cell in the editor (1-based). */
  emptyCellName: (row: number, column: number) => string;
  emptyCellHint: string;
  /** Visible text of an empty cell in the editor. */
  emptyCellText: string;
  editCardHint: string;
  moveAction: string;
  moveHint: string;
  moveDirty: string;
  moveInstructions: string;
  moveRelease: string;
  moveHere: string;
  moveEmpty: (row: number, column: number) => string;
  moveSource: (label: string, row: number, column: number) => string;
  moveInsert: (label: string, row: number, column: number) => string;
  moveSummary: (
    source: string,
    row: number,
    column: number,
    action: string,
  ) => string;
  newCardTitle: string;
  editCardTitle: string;
  /** Where a card is, 1-based. */
  cellPosition: (row: number, column: number) => string;
  cardLabelField: string;
  cardLabelHelp: string;
  cardActions: string;
  imageAdd: string;
  imageReplace: string;
  imagePickerHint: string;
  imageRemove: string;
  imagePreview: string;
  imageMissing: string;
  imageLoading: string;
  imageError: string;
  addAction: string;
  deleteCardAction: string;
  deleteCardTitle: string;
  deleteCardBody: (label: string) => string;
  cardLabelBlank: string;
  cardLabelTooLong: (max: number) => string;
  cardLabelMalformed: string;

  // Saving

  saving: string;
  /** A save whose outcome was unknown is being checked. */
  checkingSave: string;
  saveFailed: string;
  saveNotApplied: string;
  saveBlocked: string;
  saveConflict: string;
  saveInvalid: string;
  saveRecoveryRequired: string;
};
