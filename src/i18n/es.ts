import { Platform } from 'react-native';
import type { Strings } from './strings';

const device = Platform.OS === 'android' ? 'dispositivo' : 'iPad';

const rowsValue = (n: number) => n + ' ' + (n === 1 ? 'fila' : 'filas');
const columnsValue = (n: number) =>
  n + ' ' + (n === 1 ? 'columna' : 'columnas');
const cardCount = (n: number) =>
  n === 0 ? 'Ninguna tarjeta' : n + ' ' + (n === 1 ? 'tarjeta' : 'tarjetas');
export const es: Strings = {
  rowsValue,
  columnsValue,
  cardCount,
  gridSize: (rows, columns) => rowsValue(rows) + ', ' + columnsValue(columns),
  start: 'Inicio',
  keyboard: 'Teclado',
  keyboardDescription:
    'Teclas grandes y bien separadas, fáciles de tocar incluso con movimientos poco precisos.',
  gridsDescription:
    'Un familiar o un cuidador prepara tableros con palabras e imágenes: basta tocar una tarjeta para expresar una necesidad al instante, sin escribir.',
  aboutTitle: 'Información',
  welcomeTitle: 'La historia de VoxTacta',
  welcomeLead: 'Un apretón de manos para decir sí, dos para decir no.',
  welcomeStroke:
    'Así empezamos a comunicarnos mi padre y yo después de que un ictus grave le quitara la posibilidad de hablar.',
  welcomeWish:
    'Pero mi padre todavía tenía muchas cosas que decirme, y yo todavía tenía muchas ganas de escucharlo.',
  welcomeOrigin: 'De ese deseo nació VoxTacta.',
  welcomeShare:
    'Decidí compartir esta app con todos, con la esperanza de que pueda ayudar a otras personas y a otras familias que, como la mía, se enfrentan a las dificultades de una comunicación que antes daban por sentada.',
  welcomeFree:
    'Creo profundamente que poder comunicarse con las personas que amamos es un derecho de todos. Por eso VoxTacta es gratuita, sin publicidad, sin suscripciones, y lo será siempre.',
  welcomeReview:
    'Si esta app te ha ayudado, aunque sea un poco, y te apetece dejar una reseña en la tienda, contribuirás a darla a conocer a otras familias que podrían necesitarla.',
  welcomeDedication:
    'A mi padre y a todas las personas que todavía tienen mucho que decir.',
  welcomeClosing: 'Con cariño,',
  welcomeSignature: 'Marco Crupi',
  welcomeRole: 'Creador y desarrollador de VoxTacta',
  welcomeContinue: 'Continuar',
  welcomeClose: 'Cerrar',
  keyboardPrompt: 'Toca las letras',
  space: 'Espacio',
  clearMessage: 'Borrar todo el texto',
  backspace: 'Borrar',
  suggestion: word => `Sugerencia ${word}`,
  suggestionHint: 'Completa la palabra y añade un espacio.',
  undoSuggestionHint: 'Deshace la sugerencia y recupera lo que escribiste.',
  backspaceHint: 'Borra solo el último carácter.',
  keyboardLayout: 'Distribución del teclado',
  alphabetical: 'Alfabética',
  layoutError: 'No se pudo verificar la distribución guardada. Toca de nuevo la opción para guardarla.',
  personalized: 'Sugerencias personalizadas',
  learningPurpose:
    'VoxTacta aprende de las palabras y expresiones que usas para ayudarte a escribir más rápido. El aprendizaje solo tiene lugar cuando pulsas «Leer».',
  learningPrivacy:
    'Los datos permanecen exclusivamente en tu dispositivo. No se envían a servidores externos ni se incluyen en las copias de seguridad de VoxTacta. Las estadísticas guardadas podrían permitir reconstruir incluso frases completas.',
  learningKeep:
    'Puedes desactivar el aprendizaje en cualquier momento. Los datos ya aprendidos permanecerán en el dispositivo hasta que decidas borrarlos.',
  learningOn: 'Activadas',
  learningOff: 'Desactivadas',
  resetWords: 'Borrar palabras aprendidas',
  resetExplain:
    'Se eliminarán las palabras, los pares y las secuencias de tres palabras aprendidos en todos los idiomas. Los tableros no cambiarán.',
  resetAll: 'Borrar en todos los idiomas',
  wordsCleared: 'Palabras aprendidas borradas.',
  retrySuggestions: 'Reintentar sugerencias',
  learningError:
    'No se han podido verificar los datos de las sugerencias. Inténtalo de nuevo o borra las palabras aprendidas.',
  backupTitle: 'Copia de seguridad y restauración',
  lastExport: 'Última exportación',
  libraryContents: 'Contenido',
  noExport: 'no disponible',
  backupPrivacy:
    'La copia no está cifrada y puede contener textos y fotos privadas. Elige un lugar seguro.',
  createBackup: 'Crear copia',
  restoreBackup: 'Restaurar copia',
  backupBusy: 'Operación en curso…',
  backupExported:
    'Copia exportada. Consulta la sincronización en el servicio elegido.',
  backupRestored: 'Copia restaurada.',
  backupFailed:
    'No se pudo completar la operación. Comprueba el archivo .voxtacta, las imágenes y el espacio disponible.',
  replaceAll: 'Reemplazar todo',
  currentLibrary: 'Biblioteca actual',
  backupFrom: 'Copia',
  replaceWarning:
    'Se reemplazarán los tableros, las tarjetas, las imágenes y los ajustes actuales. ¿Quieres continuar?',
  backupCounts: (g, c, i) => `Tableros ${g} · Tarjetas ${c} · Imágenes ${i}`,
  settings: 'Ajustes',
  languageAndVoice: 'Idioma y voz',
  language: 'Idioma',
  voice: 'Voz',
  listen: 'Escuchar',
  stopPreview: 'Detener',
  voiceSample: 'Hola, esta es mi voz.',
  voiceListError: 'No se puede cargar la lista de voces.',
  previewUnavailable: 'No se puede escuchar una muestra de esta voz.',
  savedVoice: 'Voz guardada',
  enhanced: 'Mejorada',
  premium: 'Prémium',
  automatic: 'Automática',
  read: 'Leer',
  moreLetters: 'Más letras',
  numbers: 'Números',
  numberPrompt: 'Toca los números',
  keyboardAudio: 'Voz de las letras',
  audioHint:
    'Activa o desactiva la lectura de letras, números y palabras elegidas. Puedes seguir leyendo el mensaje en voz alta.',
  voiceFallbackTitle: 'Otra voz',
  saveFailedTitle: 'Sin guardar',
  settingsUnavailableTitle: 'Revisa los datos',
  speechErrorNoVoiceTitle: 'Sin voz',
  speechErrorAudioTitle: 'Sin audio',
  speechErrorGenericTitle: 'Falló la lectura',
  voiceFallback:
    'Tu voz preferida no está disponible. Por ahora se usará otra voz en español.',
  settingsUnavailable:
    'Abre Mis tableros para verificar los datos guardados antes de cambiar los ajustes.',
  speechErrorNoVoice:
    Platform.OS === 'android'
      ? 'No hay ninguna voz de español de España sin conexión. Revisa la síntesis de voz en los ajustes del dispositivo.'
      : 'No hay ninguna voz de español de España disponible en este iPad. Añade una en los ajustes de Accesibilidad.',
  speechErrorAudio:
    'El audio no está disponible. Inténtalo de nuevo en unos instantes.',
  speechErrorGeneric: 'No se ha podido leer el mensaje. Inténtalo de nuevo.',
  libraryLoading: 'Abriendo los tableros…',
  starterFailedTitle: 'No se han podido preparar los tableros',
  starterFailedBody:
    `No se ha podido guardar el primer tablero. Comprueba el espacio disponible en el ${device} e inténtalo de nuevo.`,
  recoveryTitle: 'No se pueden abrir los tableros',
  draftConflict:
    'Los tableros guardados han cambiado. Vuelve a comprobarlos o ábrelos sin aplicar el cambio.',
  inconsistentFiles:
    'Los archivos de los tableros no coinciden con los datos esperados.',
  heldDraft: 'Borrador disponible mientras la app siga abierta',
  discardDraft: 'Descartar borrador y reabrir los tableros',
  openStored: 'Abrir tableros guardados',
  versionUnknown:
    'Vuelve a intentarlo para comprobar la versión de los archivos sin reemplazarlos.',
  recoveryBodyDamaged:
    'Los datos de los tableros están dañados o no se pueden leer.',
  recoveryBodyMissingCurrent:
    'No se ha encontrado el archivo principal de los tableros.',
  recoveryBodyPolicy:
    'VoxTacta no elimina ni reemplaza datos sin tu confirmación.',
  recoveryBodyMissingWithData:
    `Falta la lista de tableros, pero hay otros datos de VoxTacta en el ${device}. Para protegerlos no se ha creado ningún tablero.`,
  recoveryBodyMissingUnknown:
    `No se ha podido comprobar si hay datos guardados en el ${device}. Para protegerlos no se ha creado ningún tablero.`,
  recoveryBodyUnconfirmedChange:
    'No se ha podido verificar el último cambio. Es posible que no se haya guardado.',
  recoveryBodyCanRestore: 'Hay una copia de seguridad válida.',
  unsupportedTitle: 'Datos de una versión más reciente',
  unsupportedBody:
    'Una versión más reciente de VoxTacta guardó estos tableros. Actualiza la app para abrirlos. Los datos no se han modificado.',
  retry: 'Reintentar',
  restoreAction: 'Restaurar copia de seguridad',
  restoreConfirmTitle: '¿Restaurar la copia de seguridad?',
  restoreConfirmBody:
    `Los tableros y ajustes volverán a la última copia válida. Podrían faltar los cambios posteriores. Los datos actuales se conservarán en este ${device}.`,
  restoreConfirmAction: 'Restaurar',
  restoreInProgress: 'Restaurando…',
  restoreUnconfirmed:
    'Aún no se puede confirmar la restauración. Toca Reintentar para comprobar los archivos sin modificarlos.',
  restoreFailed: 'La restauración ha fallado. No se ha eliminado ningún dato.',
  restoreUnavailable:
    'La copia ya no está disponible. No se ha modificado ningún dato.',
  homeTitle: 'Mis tableros',
  newGrid: 'Nuevo tablero',
  homeEmptyTitle: 'No hay tableros',
  homeEmptyBody: 'Crea un tablero para empezar.',
  openGridHint: 'Abre el tablero para comunicarte',
  editAction: 'Editar',
  renameAction: 'Renombrar',
  deleteAction: 'Eliminar',
  editGridName: name => `Editar ${name}`,
  renameGridName: name => `Renombrar ${name}`,
  deleteGridName: name => `Eliminar ${name}`,
  deleteGridTitle: name => `¿Eliminar «${name}»?`,
  deleteGridBody:
    `Se eliminarán el tablero y todas sus tarjetas de este ${device}. No se puede deshacer.`,
  cancel: 'Cancelar',
  newGridTitle: 'Nuevo tablero',
  renameGridTitle: 'Renombrar tablero',
  gridNameField: 'Nombre del tablero',
  rowsField: 'Filas',
  columnsField: 'Columnas',
  fewerRows: 'Reducir filas',
  moreRows: 'Añadir filas',
  fewerColumns: 'Reducir columnas',
  moreColumns: 'Añadir columnas',
  createAction: 'Crear',
  saveAction: 'Guardar',
  gridNameBlank: 'Escribe un nombre para el tablero.',
  gridNameTooLong: max => `El nombre puede tener hasta ${max} caracteres.`,
  gridNameMalformed: 'El nombre contiene caracteres no válidos.',
  backToHome: 'Mis tableros',
  backToHomeHint: 'Vuelve a la lista de tableros',
  editGridHint: 'Abre el editor y detiene la voz',
  editMode: 'Modo de edición',
  finishEditing: 'Listo',
  editorInstructions:
    'Toca una tarjeta para editarla o mantenla pulsada y arrástrala para moverla. Toca una casilla vacía para añadir una tarjeta.',
  editorEmpty: 'Toca una casilla para añadir una tarjeta.',
  editorSingle: 'Toca la tarjeta para editarla.',
  editorFull:
    'Toca una tarjeta para editarla o mantenla pulsada y arrástrala para moverla.',
  moveMode: 'Mover tarjeta',
  emptyCellName: (row, column) =>
    `Casilla vacía, fila ${row}, columna ${column}`,
  emptyCellHint: 'Añade una tarjeta en esta casilla',
  emptyCellText: '+ Añadir',
  editCardHint: 'Edita la tarjeta',
  moveAction: 'Mover',
  moveHint: 'Selecciona la tarjeta para arrastrarla o tocar el destino',
  moveDirty: 'Guarda o cancela los cambios antes de mover la tarjeta.',
  moveInstructions:
    'Arrastra la tarjeta resaltada o toca el destino. Si está ocupado, se desplazarán las tarjetas y los huecos intermedios.',
  moveRelease: 'Suelta la tarjeta para colocarla.',
  moveHere: 'Mover aquí',
  moveEmpty: (row, column) => `Mover aquí, fila ${row}, columna ${column}`,
  moveSource: (label, row, column) =>
    `${label}, seleccionada, fila ${row}, columna ${column}. Cancelar movimiento`,
  moveInsert: (label, row, column) =>
    `Insertar en lugar de ${label}, fila ${row}, columna ${column}`,
  moveSummary: (source, row, column, action) =>
    `${source}, fila ${row}, columna ${column}. ${action}`,
  newCardTitle: 'Nueva tarjeta',
  editCardTitle: 'Editar tarjeta',
  cellPosition: (row, column) => `Fila ${row}, columna ${column}`,
  cardLabelField: 'Texto de la tarjeta',
  cardLabelHelp: 'La tarjeta mostrará y leerá este texto.',
  cardActions: 'Más acciones',
  imageAdd: 'Añadir imagen',
  imageReplace: 'Reemplazar imagen',
  imagePickerHint:
    Platform.OS === 'android' ? 'Abre el selector de imágenes.' : 'Abre Fotos.',
  imageRemove: 'Quitar imagen',
  imagePreview: 'Vista previa de la tarjeta',
  imageMissing: 'Imagen no disponible',
  imageLoading: 'Importando…',
  imageError:
    'No se ha podido importar la imagen. Inténtalo de nuevo o elige otra.',
  addAction: 'Añadir',
  deleteCardAction: 'Eliminar tarjeta',
  deleteCardTitle: '¿Eliminar esta tarjeta?',
  deleteCardBody: label =>
    `Se eliminará la tarjeta «${label}» de este tablero. No se puede deshacer.`,
  cardLabelBlank: 'Escribe el texto de la tarjeta.',
  cardLabelTooLong: max => `El texto puede tener hasta ${max} caracteres.`,
  cardLabelMalformed: 'El texto contiene caracteres no válidos.',
  saving: 'Guardando…',
  checkingSave: 'Verificando el último guardado…',
  saveFailed: 'No se ha podido guardar el cambio. Inténtalo de nuevo.',
  saveNotApplied:
    'Se ha comprobado el último guardado. El cambio no se guardó. Inténtalo de nuevo.',
  saveBlocked: 'Se está comprobando un guardado. Espera e inténtalo de nuevo.',
  saveConflict:
    'No se ha podido aplicar el cambio porque el tablero ha cambiado.',
  saveInvalid: 'No se puede guardar este cambio.',
  saveRecoveryRequired:
    'El cambio no se ha guardado. Comprueba los datos guardados.',
};
