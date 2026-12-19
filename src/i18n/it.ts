/**
 * Italian interface strings (D13).
 *
 * @format
 */

import { Platform } from 'react-native';
import type { Strings } from './strings';

const device = Platform.OS === 'android' ? 'tablet' : 'iPad';


function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export const it: Strings = {
  keyboardLayout: 'Tipo di tastiera',
  alphabetical: 'Alfabetica',
  layoutError: 'Non riesco a verificare la scelta salvata. Tocca di nuovo il tipo di tastiera per salvarlo.',
  personalized: 'Suggerimenti personalizzati',
  learningPurpose:
    'VoxTacta impara dalle parole e dalle espressioni che utilizzi per aiutarti a scrivere più velocemente. L’apprendimento avviene solo quando premi «Leggi».',
  learningPrivacy:
    'I dati restano esclusivamente sul tuo dispositivo. Non vengono inviati a server esterni né inclusi nei backup di VoxTacta. Le statistiche memorizzate potrebbero consentire di ricostruire anche intere frasi.',
  learningKeep:
    'Puoi disattivare l’apprendimento in qualsiasi momento. I dati già appresi resteranno sul dispositivo finché non deciderai di cancellarli.',
  learningOn: 'Attivi',
  learningOff: 'Disattivati',
  resetWords: 'Cancella parole apprese',
  resetExplain:
    'Le parole, le coppie e le sequenze di tre parole apprese in tutte le lingue verranno eliminate. Le griglie resteranno intatte.',
  resetAll: 'Cancella in tutte le lingue',
  wordsCleared: 'Parole apprese cancellate.',
  retrySuggestions: 'Riprova suggerimenti',
  learningError:
    'Non è stato possibile verificare i dati dei suggerimenti. Riprova o cancella le parole apprese.',
  backupTitle: 'Backup e ripristino',
  lastExport: 'Ultima esportazione',
  libraryContents: 'Contenuto',
  noExport: 'non disponibile',
  backupPrivacy:
    'Il backup non è cifrato e può contenere testi e foto private. Scegli un luogo sicuro.',
  createBackup: 'Crea backup',
  restoreBackup: 'Ripristina backup',
  backupBusy: 'Operazione in corso…',
  backupExported:
    'Backup esportato. Per la sincronizzazione controlla il servizio scelto.',
  backupRestored: 'Backup ripristinato.',
  backupFailed:
    'Operazione non riuscita. Controlla il file .voxtacta, le immagini e lo spazio disponibile.',
  replaceAll: 'Sostituisci tutto',
  currentLibrary: 'Libreria attuale',
  backupFrom: 'Backup',
  replaceWarning:
    'Le griglie, le carte, le immagini e le impostazioni attuali saranno sostituite. Vuoi continuare?',
  backupCounts: (g, c, i) => `Griglie ${g} · Carte ${c} · Immagini ${i}`,
  settings: 'Impostazioni',
  languageAndVoice: 'Lingua e voce',
  language: 'Lingua',
  voice: 'Voce',
  listen: 'Ascolta',
  stopPreview: 'Ferma',
  voiceSample: 'Ciao, questa è la mia voce.',
  voiceListError: 'Non riesco a leggere l’elenco delle voci.',
  previewUnavailable: 'Anteprima non disponibile per questa voce.',
  savedVoice: 'Voce salvata',
  enhanced: 'Qualità avanzata',
  premium: 'Premium',
  automatic: 'Automatica',
  read: 'Leggi',
  moreLetters: 'Altre lettere',
  numbers: 'Numeri',
  numberPrompt: 'Tocca le cifre',
  keyboardAudio: 'Audio lettere',
  audioHint:
    'Attiva o disattiva la pronuncia di lettere, cifre e parole scelte. Leggi resta disponibile.',
  voiceFallbackTitle: 'Altra voce',
  saveFailedTitle: 'Non salvato',
  settingsUnavailableTitle: 'Verifica i dati',
  speechErrorNoVoiceTitle: 'Voce assente',
  speechErrorAudioTitle: 'Audio assente',
  speechErrorGenericTitle: 'Lettura fallita',
  voiceFallback:
    'La voce scelta non è disponibile. Per ora verrà usata un’altra voce italiana.',
  settingsUnavailable:
    'Apri Le mie griglie per verificare i dati salvati prima di cambiare le impostazioni.',
  start: 'Inizio',
  keyboard: 'Tastiera',
  keyboardDescription:
    'Tasti grandi e ben distanziati, facili da toccare anche con movimenti poco precisi.',
  gridsDescription:
    'Un familiare o un operatore prepara griglie di parole e immagini: basta toccare una carta per esprimere subito un bisogno, senza scrivere.',
  aboutTitle: 'Informazioni',
  welcomeTitle: 'La storia di VoxTacta',
  welcomeLead: 'Una stretta di mano per dire sì, due per dire no.',
  welcomeStroke:
    'È così che io e mio padre abbiamo iniziato a comunicare dopo che un grave ictus gli ha tolto la possibilità di parlare.',
  welcomeWish:
    'Ma mio padre aveva ancora tante cose da dirmi, e io avevo ancora tanta voglia di ascoltarlo.',
  welcomeOrigin: 'Da questo desiderio è nata VoxTacta.',
  welcomeShare:
    'Ho deciso di condividere quest’app con tutti, nella speranza che possa aiutare altre persone e altre famiglie che, come la mia, si trovano ad affrontare le difficoltà di una comunicazione che un tempo davano per scontata.',
  welcomeFree:
    'Credo profondamente che poter comunicare con le persone che amiamo sia un diritto di tutti. Per questo VoxTacta è gratuita, senza pubblicità, senza abbonamenti e lo sarà sempre.',
  welcomeReview:
    'Se quest’app è riuscita ad aiutarti, anche solo un po’, e ti fa piacere lasciare una recensione sullo store, contribuirai a farla conoscere ad altre famiglie che potrebbero averne bisogno.',
  welcomeDedication:
    'A mio padre e a tutte le persone che hanno ancora tanto da dire.',
  welcomeClosing: 'Con affetto,',
  welcomeSignature: 'Marco Crupi',
  welcomeRole: 'Ideatore e sviluppatore di VoxTacta',
  welcomeContinue: 'Continua',
  welcomeClose: 'Chiudi',
  keyboardPrompt: 'Tocca le lettere',
  space: 'Spazio',
  clearMessage: 'Cancella tutto',
  backspace: 'Cancella',
  suggestion: word => `Suggerimento ${word}`,
  suggestionHint: 'Completa la parola e aggiunge uno spazio.',
  undoSuggestionHint: 'Annulla il suggerimento e ripristina il testo digitato.',
  backspaceHint: 'Cancella solo l’ultimo carattere.',

  speechErrorNoVoice:
    Platform.OS === 'android'
      ? 'Nessuna voce italiana offline disponibile. Controlla la sintesi vocale nelle impostazioni del tablet.'
      : 'Nessuna voce italiana disponibile su questo iPad. Puoi aggiungerne una nelle impostazioni di Accessibilità.',
  speechErrorAudio:
    "L'audio non è disponibile in questo momento. Riprova tra poco.",
  speechErrorGeneric:
    'Non è stato possibile pronunciare il messaggio. Riprova.',

  libraryLoading: 'Apertura delle griglie…',
  starterFailedTitle: 'Impossibile preparare le griglie',
  starterFailedBody:
    `Non è stato possibile salvare la prima griglia su questo ${device}. Controlla lo spazio disponibile e riprova.`,
  recoveryTitle: 'Le griglie non possono essere aperte',
  draftConflict:
    'Le griglie salvate sono cambiate. Puoi riprovare la verifica o aprire le griglie senza applicare la modifica.',
  inconsistentFiles:
    'I file delle griglie non corrispondono al salvataggio previsto.',
  heldDraft: 'Bozza conservata finché l’app resta aperta',
  discardDraft: 'Scarta la bozza e riapri le griglie',
  openStored: 'Apri le griglie salvate',
  versionUnknown:
    'Riprova per verificare la versione dei file senza sostituirli.',
  recoveryBodyDamaged:
    'I dati salvati delle griglie sono danneggiati o non possono essere letti.',
  recoveryBodyMissingCurrent:
    'Il file principale delle griglie non è stato trovato.',
  recoveryBodyPolicy:
    'VoxTacta non cancella e non sostituisce dati senza la tua conferma.',
  recoveryBodyMissingWithData:
    `L'elenco delle griglie non è stato trovato, ma su questo ${device} ci sono altri dati di VoxTacta. Per proteggerli non è stata creata nessuna griglia.`,
  recoveryBodyMissingUnknown:
    `Non è stato possibile controllare i dati salvati su questo ${device}. Per proteggerli non è stata creata nessuna griglia.`,
  recoveryBodyUnconfirmedChange:
    "Non è stato possibile verificare l'ultima modifica: potrebbe non essere stata salvata.",
  recoveryBodyCanRestore: 'È disponibile una copia di sicurezza valida.',
  unsupportedTitle: 'Dati di una versione più recente',
  unsupportedBody:
    "Le griglie sono state salvate da una versione più recente di VoxTacta. Aggiorna l'app per aprirle. I dati non sono stati modificati.",
  retry: 'Riprova',
  restoreAction: 'Ripristina la copia di sicurezza',
  restoreConfirmTitle: 'Ripristinare la copia di sicurezza?',
  restoreConfirmBody:
    `Le griglie e le impostazioni torneranno all'ultima copia di sicurezza valida: le modifiche successive potrebbero non esserci. I dati attuali restano conservati su questo ${device}.`,
  restoreConfirmAction: 'Ripristina',
  restoreInProgress: 'Ripristino in corso…',
  restoreUnconfirmed:
    'Non è ancora possibile confermare il ripristino. Tocca Riprova per controllare i file senza modificarli.',
  restoreFailed:
    'Il ripristino non è riuscito. Nessun dato è stato cancellato.',
  restoreUnavailable:
    'La copia di sicurezza non è più disponibile. Nessun dato è stato modificato.',

  homeTitle: 'Le mie griglie',
  newGrid: 'Nuova griglia',
  homeEmptyTitle: 'Nessuna griglia',
  homeEmptyBody: 'Crea una nuova griglia per iniziare.',
  gridSize: (rows, columns) =>
    `${plural(rows, 'riga', 'righe')}, ${plural(
      columns,
      'colonna',
      'colonne',
    )}`,
  cardCount: count =>
    count === 0 ? 'Nessuna carta' : plural(count, 'carta', 'carte'),
  openGridHint: 'Apre la griglia per comunicare',
  editAction: 'Modifica',
  renameAction: 'Rinomina',
  deleteAction: 'Elimina',
  editGridName: name => `Modifica ${name}`,
  renameGridName: name => `Rinomina ${name}`,
  deleteGridName: name => `Elimina ${name}`,
  deleteGridTitle: name => `Eliminare «${name}»?`,
  deleteGridBody:
    `La griglia e tutte le sue carte verranno eliminate da questo ${device}. L'operazione non può essere annullata.`,
  cancel: 'Annulla',

  newGridTitle: 'Nuova griglia',
  renameGridTitle: 'Rinomina griglia',
  gridNameField: 'Nome della griglia',
  rowsField: 'Righe',
  columnsField: 'Colonne',
  fewerRows: 'Diminuisci le righe',
  moreRows: 'Aumenta le righe',
  fewerColumns: 'Diminuisci le colonne',
  moreColumns: 'Aumenta le colonne',
  rowsValue: rows => plural(rows, 'riga', 'righe'),
  columnsValue: columns => plural(columns, 'colonna', 'colonne'),
  createAction: 'Crea',
  saveAction: 'Salva',
  gridNameBlank: 'Scrivi un nome per la griglia.',
  gridNameTooLong: max => `Il nome può avere al massimo ${max} caratteri.`,
  gridNameMalformed: 'Il nome contiene caratteri non validi.',

  backToHome: 'Le mie griglie',
  backToHomeHint: "Torna all'elenco delle griglie",
  editGridHint: 'Apre la griglia in modalità modifica e interrompe la voce',
  editMode: 'Modalità modifica',
  finishEditing: 'Fine',
  editorInstructions:
    'Tocca una carta per modificarla o tieni premuto e trascina per spostarla. Tocca una cella vuota per aggiungere una carta.',
  editorEmpty: 'Tocca una cella per aggiungere una carta.',
  editorSingle: 'Tocca una carta per modificarla.',
  editorFull:
    'Tocca una carta per modificarla o tieni premuto e trascina per spostarla.',
  moveMode: 'Sposta carta',
  emptyCellName: (row, column) => `Cella vuota, riga ${row}, colonna ${column}`,
  emptyCellHint: 'Aggiunge una carta in questa cella',
  emptyCellText: '+ Aggiungi',
  editCardHint: 'Modifica la carta',
  moveAction: 'Sposta',
  moveHint: 'Seleziona la carta per trascinarla o toccare la destinazione',
  moveDirty: 'Per spostare la carta, prima salva o annulla le modifiche.',
  moveInstructions:
    'Trascina la carta evidenziata o tocca la destinazione. Se è occupata, le altre carte e gli spazi vuoti scorrono.',
  moveRelease: 'Rilascia la carta dove vuoi inserirla.',
  moveHere: 'Sposta qui',
  moveEmpty: (row, column) => `Sposta qui, riga ${row}, colonna ${column}`,
  moveSource: (label, row, column) =>
    `${label}, selezionata, riga ${row}, colonna ${column}. Annulla spostamento`,
  moveInsert: (label, row, column) =>
    `Inserisci al posto di ${label}, riga ${row}, colonna ${column}`,
  moveSummary: (source, row, column, action) =>
    `${source}, riga ${row}, colonna ${column}. ${action}`,
  newCardTitle: 'Nuova carta',
  editCardTitle: 'Modifica carta',
  cellPosition: (row, column) => `Riga ${row}, colonna ${column}`,
  cardLabelField: 'Testo della carta',
  cardLabelHelp: 'La carta mostrerà e pronuncerà questo testo.',
  cardActions: 'Altre azioni',
  imageAdd: 'Aggiungi immagine',
  imageReplace: 'Sostituisci immagine',
  imagePickerHint:
    Platform.OS === 'android' ? 'Apre il selettore di immagini.' : 'Apre Foto.',
  imageRemove: 'Rimuovi immagine',
  imagePreview: 'Anteprima della carta',
  imageMissing: 'Immagine non disponibile',
  imageLoading: 'Importazione in corso…',
  imageError:
    'Impossibile importare questa immagine. Riprova o scegline un’altra.',
  addAction: 'Aggiungi',
  deleteCardAction: 'Elimina la carta',
  deleteCardTitle: 'Eliminare la carta?',
  deleteCardBody: label =>
    `La carta «${label}» verrà eliminata da questa griglia. L'operazione non può essere annullata.`,
  cardLabelBlank: 'Scrivi il testo della carta.',
  cardLabelTooLong: max => `Il testo può avere al massimo ${max} caratteri.`,
  cardLabelMalformed: 'Il testo contiene caratteri non validi.',

  saving: 'Salvataggio in corso…',
  checkingSave: "Verifica dell'ultimo salvataggio in corso…",
  saveFailed: 'Non è stato possibile salvare la modifica. Riprova.',
  saveNotApplied:
    'Non è stato possibile verificare il salvataggio: la modifica non è stata salvata. Riprova.',
  saveBlocked:
    'È in corso la verifica di un salvataggio. Attendi qualche istante e riprova.',
  saveConflict:
    'Non è stato possibile applicare la modifica perché la griglia è cambiata.',
  saveInvalid: 'Questa modifica non può essere salvata.',
  saveRecoveryRequired:
    'La modifica non è stata salvata: i dati salvati devono essere controllati.',
};
