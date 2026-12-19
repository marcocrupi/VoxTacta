import { Platform } from 'react-native';
import type { Strings } from './strings';

const device = Platform.OS === 'android' ? 'appareil' : 'iPad';

const rowsValue = (n: number) => n + ' ' + (n === 1 ? 'ligne' : 'lignes');
const columnsValue = (n: number) =>
  n + ' ' + (n === 1 ? 'colonne' : 'colonnes');
const cardCount = (n: number) =>
  n === 0 ? 'Aucune carte' : n + ' ' + (n === 1 ? 'carte' : 'cartes');
export const fr: Strings = {
  rowsValue,
  columnsValue,
  cardCount,
  gridSize: (rows, columns) => rowsValue(rows) + ', ' + columnsValue(columns),
  start: 'Accueil',
  keyboard: 'Clavier',
  keyboardDescription:
    'De grandes touches bien espacées, faciles à atteindre même avec des gestes peu précis.',
  gridsDescription:
    'Un proche ou un soignant prépare des grilles de mots et d’images : il suffit de toucher une carte pour exprimer un besoin tout de suite, sans écrire.',
  aboutTitle: 'À propos',
  welcomeTitle: 'L’histoire de VoxTacta',
  welcomeLead: 'Une pression de la main pour dire oui, deux pour dire non.',
  welcomeStroke:
    'C’est ainsi que mon père et moi avons commencé à communiquer, après qu’un grave AVC lui a enlevé la possibilité de parler.',
  welcomeWish:
    'Mais mon père avait encore tant de choses à me dire, et j’avais encore tellement envie de l’écouter.',
  welcomeOrigin: 'C’est de ce désir qu’est née VoxTacta.',
  welcomeShare:
    'J’ai décidé de partager cette application avec tout le monde, dans l’espoir qu’elle puisse aider d’autres personnes et d’autres familles qui, comme la mienne, font face aux difficultés d’une communication qu’elles tenaient autrefois pour acquise.',
  welcomeFree:
    'Je crois profondément que pouvoir communiquer avec les personnes que nous aimons est un droit pour tous. C’est pourquoi VoxTacta est gratuite, sans publicité, sans abonnement, et le restera toujours.',
  welcomeReview:
    'Si cette application vous a aidé, même un peu, et que vous souhaitez laisser un avis sur la boutique, vous contribuerez à la faire connaître à d’autres familles qui pourraient en avoir besoin.',
  welcomeDedication:
    'À mon père, et à toutes les personnes qui ont encore tant à dire.',
  welcomeClosing: 'Avec affection,',
  welcomeSignature: 'Marco Crupi',
  welcomeRole: 'Créateur et développeur de VoxTacta',
  welcomeContinue: 'Continuer',
  welcomeClose: 'Fermer',
  keyboardPrompt: 'Touchez les lettres',
  space: 'Espace',
  clearMessage: 'Effacer tout le texte',
  backspace: 'Effacer',
  suggestion: word => `Suggestion ${word}`,
  suggestionHint: 'Complète le mot et ajoute une espace.',
  undoSuggestionHint: 'Annule la suggestion et rétablit le texte saisi.',
  backspaceHint: 'Efface uniquement le dernier caractère.',
  keyboardLayout: 'Disposition du clavier',
  alphabetical: 'Alphabétique',
  layoutError: 'Impossible de vérifier la disposition enregistrée. Touchez à nouveau votre choix pour l’enregistrer.',
  personalized: 'Suggestions personnalisées',
  learningPurpose:
    'VoxTacta apprend à partir des mots et des expressions que vous utilisez, afin de vous aider à écrire plus rapidement. L’apprentissage n’a lieu que lorsque vous appuyez sur «\u00a0Lire\u00a0».',
  learningPrivacy:
    'Les données restent exclusivement sur votre appareil. Elles ne sont ni envoyées à des serveurs externes ni incluses dans les sauvegardes de VoxTacta. Les statistiques enregistrées pourraient même permettre de reconstituer des phrases entières.',
  learningKeep:
    'Vous pouvez désactiver l’apprentissage à tout moment. Les données déjà apprises resteront sur l’appareil jusqu’à ce que vous décidiez de les effacer.',
  learningOn: 'Activées',
  learningOff: 'Désactivées',
  resetWords: 'Effacer les mots appris',
  resetExplain:
    'Les mots, paires de mots et suites de trois mots appris dans toutes les langues seront effacés. Vos grilles resteront intactes.',
  resetAll: 'Effacer dans toutes les langues',
  wordsCleared: 'Mots appris effacés.',
  retrySuggestions: 'Réessayer les suggestions',
  learningError:
    'Impossible de vérifier les données des suggestions. Réessayez ou effacez les mots appris.',
  backupTitle: 'Sauvegarde et restauration',
  lastExport: 'Dernière exportation',
  libraryContents: 'Contenu',
  noExport: 'indisponible',
  backupPrivacy:
    'La sauvegarde n’est pas chiffrée et peut contenir des textes et des photos privés. Choisissez un emplacement sûr.',
  createBackup: 'Créer une sauvegarde',
  restoreBackup: 'Restaurer une sauvegarde',
  backupBusy: 'Opération en cours…',
  backupExported:
    'Sauvegarde exportée. Vérifiez la synchronisation auprès du service choisi.',
  backupRestored: 'Sauvegarde restaurée.',
  backupFailed:
    'L’opération a échoué. Vérifiez le fichier .voxtacta, les images et l’espace disponible.',
  replaceAll: 'Tout remplacer',
  currentLibrary: 'Bibliothèque actuelle',
  backupFrom: 'Sauvegarde',
  replaceWarning:
    'Les grilles, les cartes, les images et les réglages actuels seront remplacés. Continuer ?',
  backupCounts: (g, c, i) => `Grilles ${g} · Cartes ${c} · Images ${i}`,
  settings: 'Réglages',
  languageAndVoice: 'Langue et voix',
  language: 'Langue',
  voice: 'Voix',
  listen: 'Écouter',
  stopPreview: 'Arrêter',
  voiceSample: 'Bonjour, voici ma voix.',
  voiceListError: 'Impossible de charger la liste des voix.',
  previewUnavailable: 'Aperçu indisponible pour cette voix.',
  savedVoice: 'Voix enregistrée',
  enhanced: 'Améliorée',
  premium: 'Premium',
  automatic: 'Automatique',
  read: 'Lire',
  moreLetters: 'Autres lettres',
  numbers: 'Chiffres',
  numberPrompt: 'Touchez les chiffres',
  keyboardAudio: 'Lecture des lettres',
  audioHint:
    'Active ou désactive la lecture des lettres, des chiffres et des mots choisis. Le bouton Lire reste disponible.',
  voiceFallbackTitle: 'Autre voix',
  saveFailedTitle: 'Non enregistré',
  settingsUnavailableTitle: 'Données à vérifier',
  speechErrorNoVoiceTitle: 'Aucune voix',
  speechErrorAudioTitle: 'Pas de son',
  speechErrorGenericTitle: 'Échec de lecture',
  voiceFallback:
    'La voix choisie est indisponible. Une autre voix française sera utilisée pour le moment.',
  settingsUnavailable:
    'Ouvrez Mes grilles pour vérifier les données avant de modifier les réglages.',
  speechErrorNoVoice:
    Platform.OS === 'android'
      ? 'Aucune voix française (France) hors connexion. Vérifiez la synthèse vocale dans les paramètres.'
      : 'Aucune voix française (France) sur cet iPad. Ajoutez-en une dans les réglages d’accessibilité.',
  speechErrorAudio: 'Le son est indisponible. Réessayez dans un instant.',
  speechErrorGeneric: 'Impossible de lire le message. Réessayez.',
  libraryLoading: 'Ouverture des grilles…',
  starterFailedTitle: 'Impossible de préparer les grilles',
  starterFailedBody:
    `Impossible d’enregistrer la première grille. Vérifiez l’espace disponible sur cet ${device} et réessayez.`,
  recoveryTitle: 'Impossible d’ouvrir les grilles',
  draftConflict:
    'Les grilles enregistrées ont changé. Vérifiez à nouveau ou ouvrez les grilles sans appliquer la modification.',
  inconsistentFiles:
    'Les fichiers des grilles ne correspondent pas aux données attendues.',
  heldDraft: 'Brouillon conservé tant que l’app reste ouverte',
  discardDraft: 'Abandonner le brouillon et rouvrir les grilles',
  openStored: 'Ouvrir les grilles enregistrées',
  versionUnknown:
    'Réessayez pour vérifier la version des fichiers sans les remplacer.',
  recoveryBodyDamaged:
    'Les données des grilles sont endommagées ou illisibles.',
  recoveryBodyMissingCurrent:
    'Le fichier principal des grilles est introuvable.',
  recoveryBodyPolicy:
    'VoxTacta ne supprime ni ne remplace de données sans votre confirmation.',
  recoveryBodyMissingWithData:
    `La liste des grilles est introuvable, mais cet ${device} contient d’autres données VoxTacta. Aucune grille n’a été créée pour les protéger.`,
  recoveryBodyMissingUnknown:
    `Impossible de vérifier la présence de données sur cet ${device}. Par précaution, aucune grille n’a été créée.`,
  recoveryBodyUnconfirmedChange:
    'Impossible de vérifier la dernière modification. Elle n’a peut-être pas été enregistrée.',
  recoveryBodyCanRestore: 'Une copie de sauvegarde valide est disponible.',
  unsupportedTitle: 'Données d’une version plus récente',
  unsupportedBody:
    'Ces grilles ont été enregistrées avec une version plus récente de VoxTacta. Mettez l’app à jour pour les ouvrir. Les données sont intactes.',
  retry: 'Réessayer',
  restoreAction: 'Restaurer la sauvegarde',
  restoreConfirmTitle: 'Restaurer la sauvegarde ?',
  restoreConfirmBody:
    `Les grilles et réglages reviendront à la dernière sauvegarde valide. Les modifications ultérieures pourraient manquer. Les données actuelles seront conservées sur cet ${device}.`,
  restoreConfirmAction: 'Restaurer',
  restoreInProgress: 'Restauration…',
  restoreUnconfirmed:
    'La restauration n’est pas encore confirmée. Touchez Réessayer pour vérifier les fichiers sans les modifier.',
  restoreFailed: 'Échec de la restauration. Aucune donnée n’a été supprimée.',
  restoreUnavailable:
    'La sauvegarde n’est plus disponible. Aucune donnée n’a été modifiée.',
  homeTitle: 'Mes grilles',
  newGrid: 'Nouvelle grille',
  homeEmptyTitle: 'Aucune grille',
  homeEmptyBody: 'Créez une grille pour commencer.',
  openGridHint: 'Ouvre la grille pour communiquer',
  editAction: 'Modifier',
  renameAction: 'Renommer',
  deleteAction: 'Supprimer',
  editGridName: name => `Modifier ${name}`,
  renameGridName: name => `Renommer ${name}`,
  deleteGridName: name => `Supprimer ${name}`,
  deleteGridTitle: name => `Supprimer « ${name} » ?`,
  deleteGridBody:
    `La grille et toutes ses cartes seront supprimées de cet ${device}. Cette action est irréversible.`,
  cancel: 'Annuler',
  newGridTitle: 'Nouvelle grille',
  renameGridTitle: 'Renommer la grille',
  gridNameField: 'Nom de la grille',
  rowsField: 'Lignes',
  columnsField: 'Colonnes',
  fewerRows: 'Retirer une ligne',
  moreRows: 'Ajouter une ligne',
  fewerColumns: 'Retirer une colonne',
  moreColumns: 'Ajouter une colonne',
  createAction: 'Créer',
  saveAction: 'Enregistrer',
  gridNameBlank: 'Saisissez un nom pour la grille.',
  gridNameTooLong: max => `Le nom peut contenir jusqu’à ${max} caractères.`,
  gridNameMalformed: 'Le nom contient des caractères non valides.',
  backToHome: 'Mes grilles',
  backToHomeHint: 'Revient à la liste des grilles',
  editGridHint: 'Ouvre le mode édition et arrête la lecture',
  editMode: 'Mode édition',
  finishEditing: 'Terminé',
  editorInstructions:
    'Touchez une carte pour la modifier ou maintenez-la et faites-la glisser pour la déplacer. Touchez une case vide pour ajouter une carte.',
  editorEmpty: 'Touchez une case pour ajouter une carte.',
  editorSingle: 'Touchez la carte pour la modifier.',
  editorFull:
    'Touchez une carte pour la modifier ou maintenez-la et faites-la glisser pour la déplacer.',
  moveMode: 'Déplacer la carte',
  emptyCellName: (row, column) => `Case vide, ligne ${row}, colonne ${column}`,
  emptyCellHint: 'Ajoute une carte dans cette case',
  emptyCellText: '+ Ajouter',
  editCardHint: 'Modifie la carte',
  moveAction: 'Déplacer',
  moveHint:
    'Sélectionnez la carte pour la faire glisser ou touchez sa destination',
  moveDirty:
    'Enregistrez ou annulez les modifications avant de déplacer la carte.',
  moveInstructions:
    'Faites glisser la carte sélectionnée ou touchez sa destination. Si elle est occupée, les cartes et les cases vides intermédiaires se décaleront.',
  moveRelease: 'Relâchez la carte pour la placer.',
  moveHere: 'Déplacer ici',
  moveEmpty: (row, column) => `Déplacer ici, ligne ${row}, colonne ${column}`,
  moveSource: (label, row, column) =>
    `${label}, sélectionnée, ligne ${row}, colonne ${column}. Annuler le déplacement`,
  moveInsert: (label, row, column) =>
    `Insérer à la place de ${label}, ligne ${row}, colonne ${column}`,
  moveSummary: (source, row, column, action) =>
    `${source}, ligne ${row}, colonne ${column}. ${action}`,
  newCardTitle: 'Nouvelle carte',
  editCardTitle: 'Modifier la carte',
  cellPosition: (row, column) => `Ligne ${row}, colonne ${column}`,
  cardLabelField: 'Texte de la carte',
  cardLabelHelp: 'La carte affichera et lira ce texte à voix haute.',
  cardActions: 'Autres actions',
  imageAdd: 'Ajouter une image',
  imageReplace: 'Remplacer l’image',
  imagePickerHint:
    Platform.OS === 'android' ? 'Ouvre le sélecteur d’images.' : 'Ouvre Photos.',
  imageRemove: 'Retirer l’image',
  imagePreview: 'Aperçu de la carte',
  imageMissing: 'Image indisponible',
  imageLoading: 'Importation…',
  imageError:
    'Impossible d’importer cette image. Réessayez ou choisissez-en une autre.',
  addAction: 'Ajouter',
  deleteCardAction: 'Supprimer la carte',
  deleteCardTitle: 'Supprimer cette carte ?',
  deleteCardBody: label =>
    `La carte « ${label} » sera supprimée de cette grille. Cette action est irréversible.`,
  cardLabelBlank: 'Saisissez le texte de la carte.',
  cardLabelTooLong: max => `Le texte peut contenir jusqu’à ${max} caractères.`,
  cardLabelMalformed: 'Le texte contient des caractères non valides.',
  saving: 'Enregistrement…',
  checkingSave: 'Vérification du dernier enregistrement…',
  saveFailed: 'Impossible d’enregistrer la modification. Réessayez.',
  saveNotApplied:
    'La vérification confirme que la modification n’a pas été enregistrée. Réessayez.',
  saveBlocked: 'Vérification en cours. Patientez et réessayez.',
  saveConflict:
    'Impossible d’appliquer la modification car la grille a changé.',
  saveInvalid: 'Cette modification ne peut pas être enregistrée.',
  saveRecoveryRequired:
    'La modification n’a pas été enregistrée. Vérifiez les données.',
};
