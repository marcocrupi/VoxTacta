import { Platform } from 'react-native';
import type { Strings } from './strings';

const device = Platform.OS === 'android' ? 'tablet' : 'iPad';

const rowsValue = (n: number) => n + ' ' + (n === 1 ? 'row' : 'rows');
const columnsValue = (n: number) => n + ' ' + (n === 1 ? 'column' : 'columns');
const cardCount = (n: number) =>
  n === 0 ? 'No cards' : n + ' ' + (n === 1 ? 'card' : 'cards');
export const en: Strings = {
  rowsValue,
  columnsValue,
  cardCount,
  gridSize: (rows, columns) => rowsValue(rows) + ', ' + columnsValue(columns),
  start: 'Start',
  keyboard: 'Keyboard',
  keyboardDescription:
    'Large, well-spaced keys that are easy to hit, even with imprecise movements.',
  gridsDescription:
    'A relative or caregiver sets up grids of words and pictures: just tap a card to express a need right away, without typing.',
  aboutTitle: 'About',
  welcomeTitle: 'The story of VoxTacta',
  welcomeLead: 'One squeeze of the hand for yes, two for no.',
  welcomeStroke:
    'That is how my father and I began to communicate after a severe stroke took away his ability to speak.',
  welcomeWish:
    'But my father still had so much to tell me, and I still wanted so much to listen to him.',
  welcomeOrigin: 'VoxTacta was born from that wish.',
  welcomeShare:
    'I decided to share this app with everyone, in the hope that it can help other people and other families who, like mine, are facing the difficulties of a kind of communication they once took for granted.',
  welcomeFree:
    'I deeply believe that being able to communicate with the people we love is everyone’s right. That is why VoxTacta is free, with no ads and no subscriptions, and it always will be.',
  welcomeReview:
    'If this app has helped you, even just a little, and you would like to leave a review in the store, you will help other families who may need it to discover it.',
  welcomeDedication:
    'To my father, and to everyone who still has so much to say.',
  welcomeClosing: 'With love,',
  welcomeSignature: 'Marco Crupi',
  welcomeRole: 'Creator and developer of VoxTacta',
  welcomeContinue: 'Continue',
  welcomeClose: 'Close',
  keyboardPrompt: 'Tap the letters',
  space: 'Space',
  clearMessage: 'Clear all text',
  backspace: 'Delete',
  suggestion: word => `Suggestion ${word}`,
  suggestionHint: 'Completes the word and adds a space.',
  undoSuggestionHint: 'Undoes the suggestion and restores what you typed.',
  backspaceHint: 'Deletes the last character only.',
  keyboardLayout: 'Keyboard layout',
  alphabetical: 'Alphabetical',
  layoutError: 'Couldn’t verify the saved layout. Tap the layout again to save it.',
  personalized: 'Personalized suggestions',
  learningPurpose:
    'VoxTacta learns from the words and phrases you use so it can help you write faster. Learning happens only when you press “Read aloud”.',
  learningPrivacy:
    'The data stays exclusively on your device. It is not sent to external servers or included in VoxTacta backups. The stored statistics could even make it possible to reconstruct whole sentences.',
  learningKeep:
    'You can turn learning off at any time. The data already learned will stay on the device until you decide to clear it.',
  learningOn: 'On',
  learningOff: 'Off',
  resetWords: 'Clear learned words',
  resetExplain:
    'This removes learned words, word pairs and three-word sequences in every language. Your grids stay the same.',
  resetAll: 'Clear in all languages',
  wordsCleared: 'Learned words cleared.',
  retrySuggestions: 'Retry suggestions',
  learningError:
    'Could not verify suggestion data. Try again or clear learned words.',
  backupTitle: 'Backup and restore',
  lastExport: 'Last export',
  libraryContents: 'Contents',
  noExport: 'unavailable',
  backupPrivacy:
    'The backup is unencrypted and may contain private text and photos. Choose a safe location.',
  createBackup: 'Create backup',
  restoreBackup: 'Restore backup',
  backupBusy: 'Working…',
  backupExported: 'Backup exported. Check your provider for sync status.',
  backupRestored: 'Backup restored.',
  backupFailed:
    'Couldn’t complete the operation. Check the .voxtacta file, images and available storage.',
  replaceAll: 'Replace everything',
  currentLibrary: 'Current library',
  backupFrom: 'Backup',
  replaceWarning:
    'This will replace your current grids, cards, images and settings. Continue?',
  backupCounts: (g, c, i) => `Grids ${g} · Cards ${c} · Images ${i}`,
  settings: 'Settings',
  languageAndVoice: 'Language and voice',
  language: 'Language',
  voice: 'Voice',
  listen: 'Listen',
  stopPreview: 'Stop',
  voiceSample: 'Hello, this is my voice.',
  voiceListError: 'Unable to load the list of voices.',
  previewUnavailable: 'Preview unavailable for this voice.',
  savedVoice: 'Saved voice',
  enhanced: 'Enhanced',
  premium: 'Premium',
  automatic: 'Automatic',
  read: 'Read aloud',
  moreLetters: 'More letters',
  numbers: 'Numbers',
  numberPrompt: 'Tap the numbers',
  keyboardAudio: 'Letter sounds',
  audioHint:
    'Turn spoken letters, digits and selected words on or off. You can still read the message aloud.',
  voiceFallbackTitle: 'Different voice',
  saveFailedTitle: 'Not saved',
  settingsUnavailableTitle: 'Check data',
  speechErrorNoVoiceTitle: 'No voice',
  speechErrorAudioTitle: 'No audio',
  speechErrorGenericTitle: 'Read failed',
  voiceFallback:
    'Your preferred voice is unavailable. Another English voice will be used for now.',
  settingsUnavailable:
    'Open My grids to check your saved data before changing settings.',
  speechErrorNoVoice:
    Platform.OS === 'android'
      ? 'No offline US English voice is available. Check text-to-speech in your tablet settings.'
      : 'No US English voice is available on this iPad. Add one in Accessibility settings.',
  speechErrorAudio: 'Audio is unavailable. Try again shortly.',
  speechErrorGeneric: 'Could not speak the message. Try again.',
  libraryLoading: 'Opening grids…',
  starterFailedTitle: 'Could not prepare your grids',
  starterFailedBody:
    `Could not save your first grid. Check the available space on this ${device} and try again.`,
  recoveryTitle: 'Unable to open grids',
  draftConflict:
    'The saved grids have changed. Check again or open the grids without applying your change.',
  inconsistentFiles: 'The grid files do not match the expected save.',
  heldDraft: 'Draft kept while the app stays open',
  discardDraft: 'Discard draft and reopen grids',
  openStored: 'Open saved grids',
  versionUnknown:
    'Try again to check the file versions without replacing them.',
  recoveryBodyDamaged: 'The saved grid data is damaged or unreadable.',
  recoveryBodyMissingCurrent: 'The main grid file is missing.',
  recoveryBodyPolicy:
    'VoxTacta will not delete or replace data without your confirmation.',
  recoveryBodyMissingWithData:
    `The grid list is missing, but other VoxTacta data is on this ${device}. To protect it, no grid was created.`,
  recoveryBodyMissingUnknown:
    `Could not check for saved data on this ${device}. To protect it, no grid was created.`,
  recoveryBodyUnconfirmedChange:
    'The last change could not be verified. It may not have been saved.',
  recoveryBodyCanRestore: 'A valid backup is available.',
  unsupportedTitle: 'Data from a newer version',
  unsupportedBody:
    'A newer version of VoxTacta saved these grids. Update the app to open them. The data is unchanged.',
  retry: 'Try again',
  restoreAction: 'Restore backup',
  restoreConfirmTitle: 'Restore the backup?',
  restoreConfirmBody:
    `Grids and settings will return to the last valid backup. Later changes may be missing. The current data will be kept on this ${device}.`,
  restoreConfirmAction: 'Restore',
  restoreInProgress: 'Restoring…',
  restoreUnconfirmed:
    'The restore is not yet confirmed. Tap Try again to check the files without changing them.',
  restoreFailed: 'Restore failed. No data was deleted.',
  restoreUnavailable: 'The backup is no longer available. No data was changed.',
  homeTitle: 'My grids',
  newGrid: 'New grid',
  homeEmptyTitle: 'No grids',
  homeEmptyBody: 'Create a grid to get started.',
  openGridHint: 'Opens the grid to communicate',
  editAction: 'Edit',
  renameAction: 'Rename',
  deleteAction: 'Delete',
  editGridName: name => `Edit ${name}`,
  renameGridName: name => `Rename ${name}`,
  deleteGridName: name => `Delete ${name}`,
  deleteGridTitle: name => `Delete “${name}”?`,
  deleteGridBody:
    `The grid and all its cards will be deleted from this ${device}. This cannot be undone.`,
  cancel: 'Cancel',
  newGridTitle: 'New grid',
  renameGridTitle: 'Rename grid',
  gridNameField: 'Grid name',
  rowsField: 'Rows',
  columnsField: 'Columns',
  fewerRows: 'Fewer rows',
  moreRows: 'More rows',
  fewerColumns: 'Fewer columns',
  moreColumns: 'More columns',
  createAction: 'Create',
  saveAction: 'Save',
  gridNameBlank: 'Enter a grid name.',
  gridNameTooLong: max => `Use up to ${max} characters for the name.`,
  gridNameMalformed: 'The name contains invalid characters.',
  backToHome: 'My grids',
  backToHomeHint: 'Returns to the list of grids',
  editGridHint: 'Opens the editor and stops speech',
  editMode: 'Editing',
  finishEditing: 'Done',
  editorInstructions:
    'Tap a card to edit it or hold and drag to move it. Tap an empty cell to add a card.',
  editorEmpty: 'Tap a cell to add a card.',
  editorSingle: 'Tap the card to edit it.',
  editorFull: 'Tap a card to edit it or hold and drag to move it.',
  moveMode: 'Move card',
  emptyCellName: (row, column) => `Empty cell, row ${row}, column ${column}`,
  emptyCellHint: 'Adds a card in this cell',
  emptyCellText: '+ Add',
  editCardHint: 'Edits this card',
  moveAction: 'Move',
  moveHint: 'Select the card to drag it or tap its destination',
  moveDirty: 'Save or cancel your changes before moving the card.',
  moveInstructions:
    'Drag the highlighted card or tap its destination. If occupied, the cards and empty spaces in between will shift.',
  moveRelease: 'Release the card to place it.',
  moveHere: 'Move here',
  moveEmpty: (row, column) => `Move here, row ${row}, column ${column}`,
  moveSource: (label, row, column) =>
    `${label}, selected, row ${row}, column ${column}. Cancel move`,
  moveInsert: (label, row, column) =>
    `Insert at ${label}, row ${row}, column ${column}`,
  moveSummary: (source, row, column, action) =>
    `${source}, row ${row}, column ${column}. ${action}`,
  newCardTitle: 'New card',
  editCardTitle: 'Edit card',
  cellPosition: (row, column) => `Row ${row}, column ${column}`,
  cardLabelField: 'Card text',
  cardLabelHelp: 'The card will show this text and read it aloud.',
  cardActions: 'More actions',
  imageAdd: 'Add image',
  imageReplace: 'Replace image',
  imagePickerHint:
    Platform.OS === 'android' ? 'Opens the image picker.' : 'Opens Photos.',
  imageRemove: 'Remove image',
  imagePreview: 'Card preview',
  imageMissing: 'Image unavailable',
  imageLoading: 'Importing…',
  imageError: 'Could not import the image. Try again or choose another.',
  addAction: 'Add',
  deleteCardAction: 'Delete card',
  deleteCardTitle: 'Delete this card?',
  deleteCardBody: label =>
    `The card “${label}” will be deleted from this grid. This cannot be undone.`,
  cardLabelBlank: 'Enter the card text.',
  cardLabelTooLong: max => `Use up to ${max} characters for the text.`,
  cardLabelMalformed: 'The text contains invalid characters.',
  saving: 'Saving…',
  checkingSave: 'Checking the last save…',
  saveFailed: 'Could not save your change. Try again.',
  saveNotApplied:
    'The last save was checked. Your change was not saved. Try again.',
  saveBlocked: 'Checking a save. Please wait and try again.',
  saveConflict: 'Could not apply your change because the grid changed.',
  saveInvalid: 'This change cannot be saved.',
  saveRecoveryRequired: 'Your change was not saved. Check your saved data.',
};
