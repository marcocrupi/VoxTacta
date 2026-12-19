import { Platform } from 'react-native';
import type { Strings } from './strings';

const device = Platform.OS === 'android' ? 'Tablet' : 'iPad';

const rowsValue = (n: number) => n + ' ' + (n === 1 ? 'Zeile' : 'Zeilen');
const columnsValue = (n: number) => n + ' ' + (n === 1 ? 'Spalte' : 'Spalten');
const cardCount = (n: number) =>
  n === 0 ? 'Keine Karten' : n + ' ' + (n === 1 ? 'Karte' : 'Karten');
export const de: Strings = {
  rowsValue,
  columnsValue,
  cardCount,
  gridSize: (rows, columns) => rowsValue(rows) + ', ' + columnsValue(columns),
  start: 'Start',
  keyboard: 'Tastatur',
  keyboardDescription:
    'Große, gut verteilte Tasten, die auch mit ungenauen Bewegungen leicht zu treffen sind.',
  gridsDescription:
    'Angehörige oder Pflegekräfte richten Tafeln mit Wörtern und Bildern ein: Tippe auf eine Karte, um ein Bedürfnis sofort auszudrücken, ohne zu schreiben.',
  aboutTitle: 'Über VoxTacta',
  welcomeTitle: 'Die Geschichte von VoxTacta',
  welcomeLead: 'Ein Händedruck für Ja, zwei für Nein.',
  welcomeStroke:
    'So haben mein Vater und ich begonnen, miteinander zu kommunizieren, nachdem ihm ein schwerer Schlaganfall die Fähigkeit zu sprechen genommen hatte.',
  welcomeWish:
    'Aber mein Vater hatte mir noch so viel zu sagen, und ich wollte ihm noch so gern zuhören.',
  welcomeOrigin: 'Aus diesem Wunsch ist VoxTacta entstanden.',
  welcomeShare:
    'Ich habe beschlossen, diese App mit allen zu teilen, in der Hoffnung, dass sie anderen Menschen und Familien helfen kann, die wie meine mit den Schwierigkeiten einer Verständigung zurechtkommen müssen, die früher selbstverständlich war.',
  welcomeFree:
    'Ich bin zutiefst überzeugt, dass es ein Recht aller ist, mit den Menschen kommunizieren zu können, die wir lieben. Deshalb ist VoxTacta kostenlos, ohne Werbung, ohne Abo – und wird es immer bleiben.',
  welcomeReview:
    'Wenn dir diese App geholfen hat, auch nur ein wenig, und du gern eine Bewertung im Store hinterlassen möchtest, hilfst du, sie anderen Familien bekannt zu machen, die sie brauchen könnten.',
  welcomeDedication:
    'Für meinen Vater und für alle Menschen, die noch so viel zu sagen haben.',
  welcomeClosing: 'Herzlich,',
  welcomeSignature: 'Marco Crupi',
  welcomeRole: 'Erfinder und Entwickler von VoxTacta',
  welcomeContinue: 'Weiter',
  welcomeClose: 'Schließen',
  keyboardPrompt: 'Tippe auf die Buchstaben',
  space: 'Leerzeichen',
  clearMessage: 'Gesamten Text löschen',
  backspace: 'Löschen',
  suggestion: word => `Vorschlag ${word}`,
  suggestionHint: 'Vervollständigt das Wort und fügt ein Leerzeichen ein.',
  undoSuggestionHint: 'Macht den Vorschlag rückgängig und stellt deine Eingabe wieder her.',
  backspaceHint: 'Löscht nur das letzte Zeichen.',
  keyboardLayout: 'Tastaturlayout',
  alphabetical: 'Alphabetisch',
  layoutError: 'Das gespeicherte Layout konnte nicht überprüft werden. Tippe erneut auf das Layout, um es zu speichern.',
  personalized: 'Persönliche Vorschläge',
  learningPurpose:
    'VoxTacta lernt aus den Wörtern und Ausdrücken, die du verwendest, und hilft dir so, schneller zu schreiben. Das Lernen findet nur statt, wenn du auf „Vorlesen“ drückst.',
  learningPrivacy:
    'Die Daten bleiben ausschließlich auf deinem Gerät. Sie werden weder an externe Server gesendet noch in Sicherungen von VoxTacta aufgenommen. Aus den gespeicherten Statistiken könnten sich sogar ganze Sätze rekonstruieren lassen.',
  learningKeep:
    'Du kannst das Lernen jederzeit ausschalten. Die bereits gelernten Daten bleiben auf dem Gerät, bis du dich entscheidest, sie zu löschen.',
  learningOn: 'Ein',
  learningOff: 'Aus',
  resetWords: 'Gelernte Wörter löschen',
  resetExplain:
    'Alle gelernten Wörter, Wortpaare und Folgen aus drei Wörtern werden in allen Sprachen gelöscht. Deine Tafeln bleiben erhalten.',
  resetAll: 'In allen Sprachen löschen',
  wordsCleared: 'Gelernte Wörter gelöscht.',
  retrySuggestions: 'Vorschläge erneut versuchen',
  learningError:
    'Die Daten für Vorschläge konnten nicht überprüft werden. Versuche es erneut oder lösche die gelernten Wörter.',
  backupTitle: 'Sichern und wiederherstellen',
  lastExport: 'Letzter Export',
  libraryContents: 'Inhalt',
  noExport: 'nicht verfügbar',
  backupPrivacy:
    'Die Sicherung ist unverschlüsselt und kann private Texte und Fotos enthalten. Wähle einen sicheren Speicherort.',
  createBackup: 'Sicherung erstellen',
  restoreBackup: 'Sicherung wiederherstellen',
  backupBusy: 'Vorgang läuft…',
  backupExported:
    'Sicherung exportiert. Prüfe die Synchronisierung beim gewählten Dienst.',
  backupRestored: 'Sicherung wiederhergestellt.',
  backupFailed:
    'Vorgang fehlgeschlagen. Prüfe die .voxtacta-Datei, die Bilder und den freien Speicherplatz.',
  replaceAll: 'Alles ersetzen',
  currentLibrary: 'Aktuelle Bibliothek',
  backupFrom: 'Sicherung',
  replaceWarning:
    'Die aktuellen Tafeln, Karten, Bilder und Einstellungen werden ersetzt. Fortfahren?',
  backupCounts: (g, c, i) => `Tafeln ${g} · Karten ${c} · Bilder ${i}`,
  settings: 'Einstellungen',
  languageAndVoice: 'Sprache und Stimme',
  language: 'Sprache',
  voice: 'Stimme',
  listen: 'Anhören',
  stopPreview: 'Stoppen',
  voiceSample: 'Hallo, das ist meine Stimme.',
  voiceListError: 'Die Stimmenliste konnte nicht geladen werden.',
  previewUnavailable: 'Für diese Stimme ist keine Hörprobe verfügbar.',
  savedVoice: 'Gespeicherte Stimme',
  enhanced: 'Verbessert',
  premium: 'Premium',
  automatic: 'Automatisch',
  read: 'Vorlesen',
  moreLetters: 'Weitere Buchstaben',
  numbers: 'Ziffern',
  numberPrompt: 'Tippe auf die Ziffern',
  keyboardAudio: 'Buchstaben vorlesen',
  audioHint:
    'Schaltet das Vorlesen von Buchstaben, Ziffern und gewählten Wörtern ein oder aus. Die Nachricht kann weiter vorgelesen werden.',
  voiceFallbackTitle: 'Andere Stimme',
  saveFailedTitle: 'Nicht gesichert',
  settingsUnavailableTitle: 'Daten prüfen',
  speechErrorNoVoiceTitle: 'Keine Stimme',
  speechErrorAudioTitle: 'Kein Ton',
  speechErrorGenericTitle: 'Lesefehler',
  voiceFallback:
    'Die gewünschte Stimme ist nicht verfügbar. Vorübergehend wird eine andere deutsche Stimme verwendet.',
  settingsUnavailable:
    'Öffne Meine Tafeln und prüfe die gespeicherten Daten, bevor du die Einstellungen änderst.',
  speechErrorNoVoice:
    Platform.OS === 'android'
      ? 'Keine deutsche Offline-Stimme für Deutschland verfügbar. Prüfe die Sprachausgabe in den Einstellungen.'
      : 'Auf diesem iPad ist keine deutsche Stimme (Deutschland) verfügbar. Füge in den Einstellungen unter Bedienungshilfen eine hinzu.',
  speechErrorAudio:
    'Audio ist gerade nicht verfügbar. Versuche es gleich noch einmal.',
  speechErrorGeneric:
    'Die Nachricht konnte nicht vorgelesen werden. Versuche es erneut.',
  libraryLoading: 'Tafeln werden geöffnet…',
  starterFailedTitle: 'Tafeln konnten nicht vorbereitet werden',
  starterFailedBody:
    `Die erste Tafel konnte nicht gespeichert werden. Prüfe den freien Speicherplatz auf dem ${device} und versuche es erneut.`,
  recoveryTitle: 'Tafeln lassen sich nicht öffnen',
  draftConflict:
    'Die gespeicherten Tafeln haben sich geändert. Prüfe sie erneut oder öffne sie ohne deine Änderung.',
  inconsistentFiles:
    'Die Dateien der Tafeln stimmen nicht mit den erwarteten Daten überein.',
  heldDraft: 'Entwurf bleibt verfügbar, solange die App geöffnet ist',
  discardDraft: 'Entwurf verwerfen und Tafeln erneut öffnen',
  openStored: 'Gespeicherte Tafeln öffnen',
  versionUnknown:
    'Versuche es erneut, um die Dateiversionen zu prüfen, ohne die Dateien zu ersetzen.',
  recoveryBodyDamaged:
    'Die gespeicherten Daten sind beschädigt oder nicht lesbar.',
  recoveryBodyMissingCurrent: 'Die Hauptdatei der Tafeln wurde nicht gefunden.',
  recoveryBodyPolicy:
    'VoxTacta löscht oder ersetzt keine Daten ohne deine Bestätigung.',
  recoveryBodyMissingWithData:
    `Die Tafelliste fehlt, aber auf diesem ${device} liegen weitere VoxTacta-Daten. Zu ihrem Schutz wurde keine Tafel erstellt.`,
  recoveryBodyMissingUnknown:
    `Es konnte nicht geprüft werden, ob Daten auf diesem ${device} vorliegen. Zu ihrem Schutz wurde keine Tafel erstellt.`,
  recoveryBodyUnconfirmedChange:
    'Die letzte Änderung konnte nicht überprüft werden. Sie wurde möglicherweise nicht gespeichert.',
  recoveryBodyCanRestore: 'Eine gültige Sicherung ist verfügbar.',
  unsupportedTitle: 'Daten einer neueren Version',
  unsupportedBody:
    'Diese Tafeln wurden mit einer neueren Version von VoxTacta gespeichert. Aktualisiere die App, um sie zu öffnen. Die Daten sind unverändert.',
  retry: 'Erneut versuchen',
  restoreAction: 'Sicherung wiederherstellen',
  restoreConfirmTitle: 'Sicherung wiederherstellen?',
  restoreConfirmBody:
    `Tafeln und Einstellungen werden auf die letzte gültige Sicherung zurückgesetzt. Spätere Änderungen können fehlen. Die aktuellen Daten bleiben auf diesem ${device} erhalten.`,
  restoreConfirmAction: 'Wiederherstellen',
  restoreInProgress: 'Wiederherstellung läuft…',
  restoreUnconfirmed:
    'Die Wiederherstellung ist noch nicht bestätigt. Tippe auf Erneut versuchen, um die Dateien ohne Änderungen zu prüfen.',
  restoreFailed:
    'Wiederherstellung fehlgeschlagen. Es wurden keine Daten gelöscht.',
  restoreUnavailable:
    'Die Sicherung ist nicht mehr verfügbar. Es wurden keine Daten geändert.',
  homeTitle: 'Meine Tafeln',
  newGrid: 'Neue Tafel',
  homeEmptyTitle: 'Keine Tafeln',
  homeEmptyBody: 'Erstelle deine erste Tafel.',
  openGridHint: 'Öffnet die Tafel zur Kommunikation',
  editAction: 'Bearbeiten',
  renameAction: 'Umbenennen',
  deleteAction: 'Löschen',
  editGridName: name => `${name} bearbeiten`,
  renameGridName: name => `${name} umbenennen`,
  deleteGridName: name => `${name} löschen`,
  deleteGridTitle: name => `„${name}“ löschen?`,
  deleteGridBody:
    `Die Tafel und alle ihre Karten werden von diesem ${device} gelöscht. Das kann nicht rückgängig gemacht werden.`,
  cancel: 'Abbrechen',
  newGridTitle: 'Neue Tafel',
  renameGridTitle: 'Tafel umbenennen',
  gridNameField: 'Name der Tafel',
  rowsField: 'Zeilen',
  columnsField: 'Spalten',
  fewerRows: 'Weniger Zeilen',
  moreRows: 'Mehr Zeilen',
  fewerColumns: 'Weniger Spalten',
  moreColumns: 'Mehr Spalten',
  createAction: 'Erstellen',
  saveAction: 'Speichern',
  gridNameBlank: 'Gib einen Namen für die Tafel ein.',
  gridNameTooLong: max => `Der Name darf höchstens ${max} Zeichen lang sein.`,
  gridNameMalformed: 'Der Name enthält ungültige Zeichen.',
  backToHome: 'Meine Tafeln',
  backToHomeHint: 'Zurück zur Liste der Tafeln',
  editGridHint: 'Öffnet den Bearbeitungsmodus und stoppt die Sprachausgabe',
  editMode: 'Bearbeitungsmodus',
  finishEditing: 'Fertig',
  editorInstructions:
    'Tippe zum Bearbeiten auf eine Karte oder halte sie gedrückt und ziehe sie zum Verschieben. Tippe auf ein leeres Feld, um eine Karte hinzuzufügen.',
  editorEmpty: 'Tippe auf ein Feld, um eine Karte hinzuzufügen.',
  editorSingle: 'Tippe zum Bearbeiten auf die Karte.',
  editorFull:
    'Tippe zum Bearbeiten auf eine Karte oder halte sie gedrückt und ziehe sie zum Verschieben.',
  moveMode: 'Karte verschieben',
  emptyCellName: (row, column) => `Leeres Feld, Zeile ${row}, Spalte ${column}`,
  emptyCellHint: 'Fügt hier eine Karte hinzu',
  emptyCellText: '+ Hinzufügen',
  editCardHint: 'Bearbeitet die Karte',
  moveAction: 'Verschieben',
  moveHint: 'Wähle die Karte aus und ziehe sie oder tippe auf das Ziel',
  moveDirty: 'Speichere oder verwirf deine Änderungen vor dem Verschieben.',
  moveInstructions:
    'Ziehe die markierte Karte oder tippe auf das Ziel. Ist es belegt, verschieben sich die Karten und Leerfelder dazwischen.',
  moveRelease: 'Lass die Karte los, um sie einzufügen.',
  moveHere: 'Hierher',
  moveEmpty: (row, column) =>
    `Hierher verschieben, Zeile ${row}, Spalte ${column}`,
  moveSource: (label, row, column) =>
    `${label}, ausgewählt, Zeile ${row}, Spalte ${column}. Verschieben abbrechen`,
  moveInsert: (label, row, column) =>
    `Anstelle von ${label} einfügen, Zeile ${row}, Spalte ${column}`,
  moveSummary: (source, row, column, action) =>
    `${source}, Zeile ${row}, Spalte ${column}. ${action}`,
  newCardTitle: 'Neue Karte',
  editCardTitle: 'Karte bearbeiten',
  cellPosition: (row, column) => `Zeile ${row}, Spalte ${column}`,
  cardLabelField: 'Kartentext',
  cardLabelHelp: 'Dieser Text wird auf der Karte angezeigt und vorgelesen.',
  cardActions: 'Weitere Aktionen',
  imageAdd: 'Bild hinzufügen',
  imageReplace: 'Bild ersetzen',
  imagePickerHint:
    Platform.OS === 'android' ? 'Öffnet die Bildauswahl.' : 'Öffnet Fotos.',
  imageRemove: 'Bild entfernen',
  imagePreview: 'Kartenvorschau',
  imageMissing: 'Bild nicht verfügbar',
  imageLoading: 'Import wird ausgeführt…',
  imageError:
    'Das Bild konnte nicht importiert werden. Versuche es erneut oder wähle ein anderes Bild.',
  addAction: 'Hinzufügen',
  deleteCardAction: 'Karte löschen',
  deleteCardTitle: 'Diese Karte löschen?',
  deleteCardBody: label =>
    `Die Karte „${label}“ wird aus dieser Tafel gelöscht. Das kann nicht rückgängig gemacht werden.`,
  cardLabelBlank: 'Gib den Kartentext ein.',
  cardLabelTooLong: max => `Der Text darf höchstens ${max} Zeichen lang sein.`,
  cardLabelMalformed: 'Der Text enthält ungültige Zeichen.',
  saving: 'Speichern…',
  checkingSave: 'Letzter Speichervorgang wird geprüft…',
  saveFailed:
    'Die Änderung konnte nicht gespeichert werden. Versuche es erneut.',
  saveNotApplied:
    'Die Prüfung hat ergeben, dass die Änderung nicht gespeichert wurde. Versuche es erneut.',
  saveBlocked:
    'Ein Speichervorgang wird geprüft. Warte kurz und versuche es erneut.',
  saveConflict:
    'Die Änderung konnte nicht übernommen werden, weil sich die Tafel geändert hat.',
  saveInvalid: 'Diese Änderung kann nicht gespeichert werden.',
  saveRecoveryRequired:
    'Die Änderung wurde nicht gespeichert. Prüfe die gespeicherten Daten.',
};
