# Architecture

How VoxTacta's code is organized: modules, dependency direction, state
ownership, boundaries and native modules. Status labels are defined in
[PRODUCT.md](PRODUCT.md#status-labels). Stored data and persistence are in
[DATA_MODEL.md](DATA_MODEL.md); the properties the code must keep are in
[INVARIANTS.md](INVARIANTS.md).

The app starts in [`src/app/App.tsx`](../src/app/App.tsx). It creates the
library store and speech controller once. [`LibraryScreens.tsx`](../src/app/LibraryScreens.tsx)
connects them to Start, Keyboard, My grids and Settings. Grid editing,
including system image imports and reordering, uses the same store as preferences.
Local speech serves cards, typed messages, letter names and voice samples.

The principles, modules, dependency rules, two native modules and shared
grid are Approved (PO 00D.1, D17, PO DSF). The descriptions below reflect
the implementation. Recommendations are identified separately.

## Principles (Approved)

1. Feature-oriented modules: `app`, `library`, `speech`, `communicate`,
   `editor`, `settings`, `ui` and `i18n`
   ([ADR-0001](adr/0001-feature-oriented-modules.md)).
2. One composition root, in `app`.
3. Domain logic is pure TypeScript, without React or native imports.
4. Dependencies point one way (see below) and every piece of state has one
   owner.
5. `Speaker` and `LibraryFiles` are the only substitutable boundaries. No other
   interface or abstraction layer is added until a second implementation
   actually exists.
6. Native code does only what JavaScript cannot do. Product rules live in
   TypeScript ([ADR-0004](adr/0004-first-party-native-modules.md)).
7. No navigation, state-management or i18n libraries in the MVP
   ([ADR-0002](adr/0002-no-navigation-state-i18n-libraries.md)).
8. Persistence is a versioned JSON document plus immutable image files
   ([ADR-0003](adr/0003-json-document-and-image-files.md)).

## Modules

| Module | Responsibility | State it owns |
| --- | --- | --- |
| `app` | Compose services, provide context, select screens and coordinate saves. | Section, grid route, session message, mute override and draft handoff. |
| `library` | Validate and migrate documents, apply operations, commit changes, recover and collect unused images through `LibraryFiles`. | Durable document, load state, pending storage checks. |
| `speech` | Apply speech policy, handle events and coordinate requests through `Speaker`. | Active request, message continuation, failure and voice fallback. |
| `communicate` | Present a grid or a keyboard, request speech and show feedback. | Local layout and keyboard panel. |
| `editor` | Manage grids and cards, import images and position cards within one grid. | Open form, draft, move selection and drag preview. |
| `settings` | Show language and voice controls, request voice previews. | Voice inventory, availability, preview selection and backup confirmation. |
| `ui` | Provide tokens, controls, grid geometry and label sizing. | Presentation state such as measured sizes. |
| `i18n` | Look up typed interface strings in five catalogs. | No durable state. |
| `preferences.ts` | Define shared types, defaults, locale mappings and legacy voice handling. | None. |

Persisted grid and speech settings are part of the library document, so one atomic commit
covers them ([DATA_MODEL.md](DATA_MODEL.md#library-document-v3)).

## Dependency direction (Approved)

```text
app ──────────► communicate, editor, settings, library, speech, ui, i18n
communicate ──┐
editor ───────┼► library, speech, ui, i18n
settings ─────┘
library ──────► VoxStorage (only through the LibraryFiles native adapter)
speech ───────► VoxSpeech  (only through the Speaker native adapter)
app, communicate, settings, library, speech, i18n ──► preferences.ts
ui, preferences.ts ──► no other VoxTacta module
```

- A module imports only the modules shown to its right. There are no cycles.
- Features (`communicate`, `editor`, `settings`) never import each other. Code
  that more than one feature needs belongs in `library`, `speech`, `ui` or
  `i18n`.
- `library` and `speech` do not import each other. A feature passes data
  between them, for example a card's label and the voice settings for a speech
  request.
- Only the `LibraryFiles` native adapter imports the VoxStorage Codegen
  specification, and only the `Speaker` native adapter imports the VoxSpeech
  one.
- The pure parts of `library` (types, validation, operations, migrations) and
  the grid geometry and label sizing in `ui` import nothing from React, React
  Native or native modules.
- Because `ui` imports no VoxTacta module, shared components such as the card
  grid take plain values (text, image location, state flags). Features map
  library data to them.

`src/preferences.ts` is a pure shared file with no imports. It supplies
the language and voice types and values used across modules. The dependency
diagram shows feature and native boundaries. Import restrictions remain
a recommendation for ESLint.

## State ownership

- **Library document and load state:** the library store
  (`src/library/libraryStore.ts`), an object with `subscribe` and
  `getSnapshot` that components read with React's `useSyncExternalStore`
  through `LibraryContext.tsx`. Only the store changes it, and only after
  successful persistence ([INVARIANTS.md](INVARIANTS.md#persistence-p), P-5).
  Its snapshot is `loading`, `ready` (with the document and an activity:
  idle, backing up, saving or checking a save), `starterFailed`, `recoveryRequired` or
  `unsupported`. Every command returns an outcome (saved, rejected or not
  saved with its reason) that the screen that sent it reports.
- **Playback state:** the speech controller in `speech`, read the same way.
- **Current screen.** `LibraryScreens.tsx` selects Start, keyboard, grids
  or settings. The grids section selects loading, recovery or the ready flow
  from the library snapshot. Home means the grid list. Its routes identify
  grids by ID. A missing grid returns the route to Home.
- **Preferences.** The store owns saved preferences. The app supplies them
  to the screens and submits patches. Settings waits for loading to finish
  and directs the user to My grids if the library is unavailable or a draft
  is waiting to resume.
- **Keyboard layout (K1).** The app reads one tablet preference through
  the VoxStorage adapter. A keyboard keeps the layout it opened with so
  a late startup read cannot rearrange keys while typing. The next opening
  uses the latest choice. Selection takes effect in memory immediately.
  Device file operations share the serial queue used for prediction files
  with separate roots. Only the latest request can update selection or
  report a write outcome. An unconfirmed write leaves the session choice
  active and Settings offers retry by tapping the choice again.
- **Keyboard message.** The app root holds this string across section
  changes for the current process only. It never enters the library
  or the editor draft. **Read aloud** passes a transient copy to the
  speech controller.
- **Word suggestions (P1–P4).** The keyboard derives up to three options from
  the last two words, the current prefix, the active language's bundled
  [rankings](../scripts/prediction/README.md), ready grid labels and optional local counts.
  At most one learned option is promoted: a repeated two-word context first,
  then a repeated pair, then a frequent word. The
  predictor never writes to the store. Only the current keyboard retains
  the previous text for immediate undo. An accepted word uses the same
  interruptible feedback path as a letter. The available width sets the
  number of slots. A native text layout must confirm that a whole word
  fits before activation. Edits invalidate the previous row even when
  their combined effect leaves the text unchanged. An accepted exit
  revokes activation immediately, including before unmount.
- **AdaptiveStore.** The app owns one store separate from LibraryStore,
  with a narrow file interface from the same native adapter. A ready library
  supplies language authority. Only an explicit Read submits a composition
  for synchronous aggregation after requesting speech. No speech callback
  or key activation submits content. The store invalidates its transient
  deduplication set on clearing the field, mixed-language editing, switching
  learning or resetting. Settings observes the current switch and write
  outcome. Keyboard input and library startup never await this file.
- **Drafts and other ephemeral UI state:** the feature owns the form.
  During submission the app also holds the submitted draft in memory
  across recovery screen changes. Draft text is not stored separately.
  Imported image files exist before a save and may become eligible for
  [collection](DATA_MODEL.md#image-collection) after cancellation.

No component keeps its own copy of durable data and writes it back later.
Changes are submitted to the store as commands, which apply to the latest
durable document (P-4).

## Boundaries

`Speaker` and `LibraryFiles` each have exactly two implementations: the native
adapter and an in-memory fake for Jest. The fake keeps the real contract,
including asynchronous settlement and failures, as
[TESTING.md](TESTING.md#native-boundaries-and-mocks) requires. Tests give the
fakes to the composition root's providers instead of mocking VoxTacta modules.

The two interfaces expose the following operations.

- **[`Speaker`](../src/speech/Speaker.ts)** provides `listVoices(language)`,
  `voiceStatus(options)`, optional `prepare(options)`,
  `speak({ id, text, language, voice, preview })`, `cancel(id)`
  and `subscribe(listener)`.
  Each speech request settles with exactly one terminal event, asynchronously:
  `finished`, `cancelled` with a reason (`replaced`, `stopped`, `interrupted`,
  `background`, `system`) or `failed` with an error (`voiceUnavailable`,
  `audioSessionFailed`, `startTimeout`, `completionUnconfirmed`,
  `speechTimeout`, `invalidRequest`, `moduleUnavailable`, and
  `synthesizerFailed` for an unknown native error). `started` is reported
  only when the device starts speaking. A new request first settles the one in
  progress as `replaced`; at most one utterance is queued. The D6 policy sits
  above `Speaker`, in the speech controller (`speechController.ts`), so Jest
  tests run the real policy against the fake (`testing/FakeSpeaker.ts`). The
  controller names requests with ids unique in the JavaScript runtime and
  ignores every event that is not about its current request (S-4).
- **[`LibraryFiles`](../src/library/LibraryFiles.ts)** reads both documents
  with `readDocuments()`. Each result distinguishes missing, unreadable,
  invalid UTF-8 and text. `writeDocument(kind, text)` atomically replaces
  one document and reports written, failed or unknown. The store writes
  recovery before current in TypeScript. `preserveDocument(kind, evidenceId)`
  keeps a damaged document as evidence. `inspectStore()` lists stored
  files and `createIdentifier()` returns a new ID.
  `importImage(source, id)`, `imageUri(asset)` and `collectImages(keep)`
  handle immutable assets. The editor offers Photos as its only source.
  The adapter receives file kinds or identifiers from the store. Native
  storage operations run in order on one queue (P-15). Calls settle
  without rejecting. The fake in `testing/FakeLibraryFiles.ts` supports
  failures, unknown outcomes, holds and simulated terminations.

## Native modules (Approved, D17)

| Module | Responsibility |
| --- | --- |
| `VoxSpeech` | Discover and prepare voices, report availability, synthesize samples and messages with `AVSpeechSynthesizer` or Android `TextToSpeech`, emit playback events and handle audio interruptions. |
| `VoxStorage` | Read and atomically replace documents, preserve damaged files, inspect storage, import and normalize images, locate assets and collect unused files. |

Both are app-level Turbo Native Modules generated from the same TypeScript
specifications. The iPad implementations use Swift and Objective-C++ glue
([ADR-0004](adr/0004-first-party-native-modules.md)).

### Android tablet integration

[`VoxPackage`](../android/app/src/main/java/it/marcocrupi/voxtacta/VoxPackage.kt)
provides the two Kotlin implementations. MainActivity supplies the primary
device language to the shared composition root. The React tree owns routing.
System Back closes the IME or modal first, cancels destination selection,
leaves editing for communication, returns to the list or Start, and yields
to Android at Start. Pending saves retain their locks.

- **Speech.** A serial handler owns initialization, focus and utterance state.
  Preparation binds the engine without speaking. Voice discovery and each
  request filter by exact locale, [network requirement](https://developer.android.com/reference/android/speech/tts/Voice#isNetworkConnectionRequired())
  and [installation flag](https://developer.android.com/reference/android/speech/tts/TextToSpeech.Engine#KEY_FEATURE_NOT_INSTALLED).
  Store an opaque engine and voice identifier. Automatic prefers the eligible
  system default, then quality and identifier. The native voice name is shown
  as supplied by the engine. A missing named choice can fall back only during
  communication. A preview never substitutes.
- **Playback.** Use media speech attributes and [transient audio focus with
  ducking](https://developer.android.com/media/optimize/audio-focus), including
  the legacy API on Android 7. A new request cancels the last one. Per-request
  tokens reject stale callbacks. Focus loss and backgrounding stop playback
  without resuming. The start deadline is five seconds. A one-second watchdog
  checks for two seconds of silence without a terminal callback and a 120-second
  ceiling. Only the engine's completion callback reports a natural finish.
  Release focus after 300 ms with at most two retries. Invalidation stops the
  engine, releases focus once and suppresses further events.
- **Storage.** A process-wide executor serializes document operations, image
  publication and collection across React reloads. System selection and the
  bounded provider read precede normalization. The shared store remains the
  sole authority for schema validation, migrations and reconciliation.
  See [Android file operations](DATA_MODEL.md#android-file-operations).

The M1 and M2A implementation notes below describe iPadOS.

### VoxSpeech (implemented in M1)

- **Codegen:** `codegenConfig` in `package.json` (library `VoxTactaSpec`,
  sources in `src`, which Codegen searches for `Native*.ts` files, module
  `VoxSpeech` with class `VoxSpeech`). The
  specification is `src/speech/NativeVoxSpeech.ts`:
  `prepare(language, preference)`, `listVoices(language)`,
  `voiceStatus(language, preference)`,
  `speak(requestId, text, language, preference, lowerPitch, preview)`,
  `stop(requestId)` and the event emitter
  `onSpeechEvent` (`{ requestId, type, reason?, error?, voiceFallback? }`).
  Its header comment is the native contract. `pod install` regenerates
  the unversioned Codegen output.
- **Files** (`ios/VoxTacta/Native/VoxSpeech/`): `VoxSpeech.mm`, the
  Objective-C++ TurboModule that only forwards calls and events;
  `VoxSpeechSystem.swift`, the AVFoundation adapters, the serial speech queue,
  the system notifications and the `VoxSpeechNative` facade;
  `VoxSpeechEngine.swift`, the state machine in Foundation only, behind
  protocols for the synthesizer, the audio session and time, so that the
  `VoxTactaTests` unit tests run it unchanged.
- **Ordering:** every call returns at once and runs in order on one serial
  queue; synthesizer callbacks and system notifications are moved to that
  queue. Events reach JavaScript in the order the engine emits them. Callbacks
  are matched to the current request by utterance identity, so a late
  callback of a replaced utterance changes nothing.
- **Voice** (D12, M5). Both the read-only voiceStatus query and speak use
  the same native selection rule. Match the exact locale, ignoring case
  and normalizing separators. From iPadOS 17 exclude personal and novelty
  voices. The catalog deduplicates by system identifier and shows names and
  quality. A named preference matches only its exact identifier. The app
  treats legacy gender presets as automatic for selection, status, preparation
  and speech. Prefer the system proposal, then quality and identifier. If the
  preferred set is empty, try automatic for this locale and report
  voiceFallback on the actual start.
  A preview instead fails if its voice is unavailable. The same engine
  controls samples and communication. The adapter passes `false` for
  `lowerPitch` to keep the default pitch.
  The device must confirm offline availability. VoiceOver settings never
  override the selected voice or default speech rate.
- **Keyboard.** Letter activations bypass card deduplication. The controller
  issues only one request at a time. For a long message it continues only
  after the matching natural finish, splitting at spaces when possible.
  Replacement, cancellation, failure, background and disposal discard the
  unread part. A muted key can still interrupt message reading.
  If a mute cannot be saved, keep letters silent in this session until
  explicitly re-enabled. Only confirmed preferences survive a restart.
- **Preparation:** once the saved preferences are ready, the adapter asks
  the speech queue to prepare the selected voice once. Construction alone
  leaves the renderer cold. The synthesizer renders a fixed sample to
  discarded memory buffers with `write`. This calls neither `speak` nor
  audio session activation and publishes no playback event. It uses no
  library or keyboard text. The first real request preempts unfinished
  preparation. Voice selection runs again for each request, including
  after a media services reset. Preparation is never required to speak.
- **Lifecycle:** the facade is created by the module's first request, because
  React Native also instantiates the module class as its provider; that
  instance never speaks. When the module is invalidated (JavaScript reload),
  speech stops, no further event is sent, every scheduled action (release,
  retry, start timeout, watchdog) does nothing, and the audio session is
  released with a single attempt that is never retried (PO M1.1): a retry
  could run after a newer module activated the session.
- **Timing (Approved by PO M1.1 for M1):** a request whose start is not
  reported within 5 seconds fails with `startTimeout`; the audio session is
  released 0.3 seconds after the last request ends, so quick successive cards
  do not duck and restore other audio each time; each release makes up to 3
  attempts in total (the first and at most 2 retries, 1 second apart), never
  while a newer request is in progress and never after invalidation. The count
  starts again with every release, that is after each request ends or a
  system deactivation is reported. When all 3 attempts fail, the release is
  abandoned and the session stays active until the next request ends; a
  request still speaking 120 seconds after its start is stopped (kept by PO
  M2A with the label limit of D18).
- **Watchdog (PO M1.1):** from its start until it settles, a request is
  watched by reading the synthesizer's state (`isPaused`, then `isSpeaking`)
  every second (Recommended). Speaking: nothing happens, whatever the length
  below the ceiling. Paused or not speaking at every reading of a 2-second
  grace (Recommended) with no callback: the request settles as cancelled
  (`interrupted`) if paused, like a pause callback, otherwise as failed
  (`completionUnconfirmed`); still speaking at the ceiling: it is stopped and
  fails (`speechTimeout`). The grace covers a callback still on its way: on
  the iOS 27 simulator the end of the state and the finish callback came a
  few milliseconds apart, in either order, and a paused synthesizer also
  reported `isSpeaking`. The watchdog never reports `finished`, never resumes
  and never replays; the session is then released as after any end. Before
  its start a request is watched by the start timeout only.
- **Audio session ownership:** the process has one `AVAudioSession`, shared by
  the engine of an invalidated module and the engine of its replacement.
  `VoxSpeechSessionOwnership` records which engine activated it last; an
  engine deactivates it only if no other engine activated it since, and the
  check and the session call run under one lock. An engine considers that it
  holds the session until its own release succeeds or another engine takes
  the session over; a deactivation that the system reports does not count
  ([Speech audio](#speech-audio)).
- **Logs:** subsystem `it.marcocrupi.voxtacta`, category `VoxSpeech`: request
  ids, events, voice identifiers, error domains and codes, never the spoken
  text. Each event names its cause, as in
  `event cancelled s1-r3 interrupted via session.inactive.system`. Causes:
  `request.replaced`, `request.stop`, `request.invalid`, `voice.missing`, `voice.unavailable`,
  `session.activation`, `start.timeout`, `synthesizer.didFinish`,
  `synthesizer.didCancel`, `synthesizer.didPause`, `session.inactive.system`,
  `session.inactive.unknown`, `session.interruption.began`,
  `session.mediaServicesReset`, `app.background`, `watchdog.idle`,
  `watchdog.paused`, `watchdog.ceiling` and `module.invalidate`. The raw
  notifications (`audio session inactive, source …`,
  `audio session interruption began`) and every release outcome (`released`,
  `attempt n failed: <domain> <code>`, `abandoned`,
  `skipped: a newer engine activated it`, `not retried after invalidation`)
  are logged too; a release is never logged as done without the session call
  succeeding.

### VoxStorage (implemented in M2A)

M4A adds `importImage(source, id)`, `imagesDirectory()` and `collectImages(keep)`.
The adapter derives local display URLs only from the native directory,
validated IDs and media types. No path is persisted or supplied by the editor.
The store computes the protected IDs on first load and sends them as a JSON
array. Native code recognizes owned file names and enforces the one-shot
window. See [Images](DATA_MODEL.md#images).

The native picker runs on the main queue. Provider reads use their temporary
access. The store serializes the whole interaction. Only the storage queue
can publish an asset. An intervening storage operation invalidates a pending
selection before it can write, including across bridge reloads. A picker
has no user deadline. Provider timeout or failure leaves the draft unchanged.
The 30-second storage call timeout below excludes interactive import.

The image engine uses `lstat` for app-private paths under the existing
`C617.1` declaration in `PrivacyInfo.xcprivacy`
([Apple required reasons](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitype)).
Provider input uses bounded reads without querying file timestamps.

- **Codegen:** module `VoxStorage` with class `VoxStorage` in the same
  `codegenConfig`. The specification is `src/library/NativeVoxStorage.ts`:
  `readDocuments()`, `writeDocument(kind, text)`,
  `preserveDocument(kind, evidenceId)` and `inspectStore()` return promises
  that always resolve with a status, and `generateIdentifier()` is
  synchronous. Its header comment is the native contract. The method is not
  called `newIdentifier`: an Objective-C method whose name starts with `new`
  returns a retained object under ARC, which React Native's method
  invocation would leak.
- **Files** (`ios/VoxTacta/Native/VoxStorage/`): `VoxStorage.mm`, the
  Objective-C++ TurboModule that only forwards calls; `VoxStorageSystem.swift`,
  the `VoxStorageNative` facade with the storage queue, the logs and the
  Debug-only fault injection; `VoxStorageEngine.swift`, the file operations
  with POSIX calls, Foundation and ImageIO, which the `VoxTactaTests` unit tests run
  in a temporary directory.
- **P3 exceptions.** `readAdaptive()` and `writeAdaptive(text)` use a
  dedicated process-wide FIFO on both platforms. Only this queue accesses
  the [adaptive file](DATA_MODEL.md#adaptive-statistics-p3-and-p4). Each change
  submits its entire new snapshot directly in order. A revision guard
  discards stale completions, including a late first load. No completion
  schedules another write. Reset publishes an empty model immediately and
  confirms only a successful replacement after all earlier calls.
- **Library ordering:** one serial queue (`it.marcocrupi.voxtacta.storage`) and one
  engine for the whole process, shared by every module instance, so that a
  JavaScript reload cannot run storage calls in parallel and a read always
  follows the calls made before it (P-15). An uncertain rename or flush
  leaves a pending directory synchronization in this engine. Until that
  barrier succeeds, a read returns both documents as unreadable. A timeout
  does not cancel native work.
- **Results:** the native rules for missing and unreadable files, confirmed
  and unknown outcomes and the steps of a write are in
  [DATA_MODEL.md](DATA_MODEL.md#native-write). The JavaScript adapter
  (`nativeLibraryFiles.ts`) checks every payload, maps anything unexpected to
  the conservative result (unreadable, unknown, a failed listing), and treats
  an ordinary document call that does not answer within 30 seconds the
  same way. Without the native module (as in Jest), reads are unreadable
  and every write fails.
- **Logs:** subsystem `it.marcocrupi.voxtacta`, category `VoxStorage`: the
  operation, the document kind, the result, the failing step with its system
  error name (for example `write current unknown rename EIO`) and sizes,
  never the content of a document or a file name from the image directory.
- **Fault injection** (Debug builds only, PO M2A): the environment variable
  `VOXTACTA_STORAGE_FAULT` makes one write or preservation fail with an
  error, or terminate the process, before a chosen step
  ([TESTING.md](TESTING.md#storage-fault-injection-debug-only)). The code is
  compiled only under `DEBUG`, so a Release build contains neither the hook
  nor the variable's name.

### Portable files in VoxStorage

The [backup format](DATA_MODEL.md#portable-backup-format-1) stays inside
LibraryFiles. The store serializes the ready document and validates the
staged document, manifest and independently measured image inventory.
Only JSON, asset descriptors, digests and opaque workspace IDs cross the
bridge. Swift and Kotlin handle bounded ZIP I/O, image decoding, hashing,
storage checks, provider access and exclusive publication on the storage
queue. Picker waits, provider transfers and validation of incoming files
run outside that queue. JavaScript waits up to 120 seconds for image
installation. A timeout blocks the document commit even if installation
later completes. Unreferenced images follow the startup collection rules.

- On iPad use [UIDocumentPickerViewController](https://developer.apple.com/documentation/uikit/uidocumentpickerviewcontroller)
  to export a copy or coordinate an in-place read with temporary security
  scope. Register the extension as a ZIP subtype. The privacy manifest
  declares [E174.1](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitype)
  for checking write space. Use CryptoKit and system zlib for SHA-256 and CRC32.
- Android uses the [Storage Access Framework](https://developer.android.com/training/data-storage/shared/documents-files)
  with CREATE_DOCUMENT and OPEN_DOCUMENT, temporary content grants,
  MessageDigest and CRC32. Generic content types accommodate providers
  that do not recognize the extension. Validate the content on both platforms.
- Record the completion time in local preferences only after successful
  iPad export callback or Android close and exact provider readback.
  Picker time is user-controlled. Provider reads and Android transfers
  have a 180-second deadline. A late result cannot grant consent or update
  history. Failed or interrupted writes can leave a provider file.
- No ZIP dependency. The restricted STORE layout avoids decompressing
  already encoded images and permits checking both directory and stream
  without interpreting arbitrary paths. Maintain both implementations
  against the same cross-platform fixtures.

### Speech audio

The behavior is approved in D6 and D7. M1 implements the configuration below;
its audible behavior is Unverified until the physical iPad qualification
([TESTING.md](TESTING.md#physical-ipad-qualification-m1)):

- audio session category _playback_, so speech is audible in silent mode and
  follows the system volume, with mode _spoken audio_ and the option to duck
  other audio; the synthesizer uses the app's session;
- activate the session before speaking; after the last request settles,
  deactivate it with the option that notifies other apps, so that ducked audio
  returns to its volume. From iOS 8 to iOS 25 a deactivation while audio I/O
  is still running reports `isBusy` but deactivates the session; it is
  treated as released;
- interruptions, with an availability check: on iPadOS 27 and later the
  `didBecomeInactiveNotification` whose deactivation context comes from the
  system; before, `interruptionNotification` with type _began_. The iOS 27.0
  SDK headers deprecate the second from iOS 27 and make the first available
  only from iOS 27 (checked 2026-12-11). PO M1.1 keeps this selection: the
  deprecated notification is not observed on iPadOS 27 without physical
  evidence and a separate PO approval. An interruption, and a pause of the
  utterance by the system, settles the current request as cancelled
  (`interrupted`); its end resumes nothing (D6). If no notification arrives,
  the synthesizer's pause or cancel callback, or else the watchdog, ends the
  request; the log names which mechanism did
  ([TESTING.md](TESTING.md#physical-ipad-qualification-m1), procedure 4).
  A media services reset settles it as cancelled (`system`) and recreates the
  synthesizer. The app moving to the background
  (`UIApplication.didEnterBackgroundNotification`) settles it as cancelled
  (`background`) and releases the session at once;
- a deactivation that the system reports (an interruption or a media services
  reset) is an observation, not the release of the session that the app
  holds: its notification may be late or repeated, and the app may have
  activated the session again since (PO M1.1). The app therefore still
  releases the session after the release delay, with the same bounded
  retries; deactivating a session that is already inactive changes nothing.
  The release never runs while a newer request is in progress;
- no background audio mode (D7) and no microphone, so no usage description
  and no privacy manifest entry is needed for speech.

## Runtime flows

- **Startup.** Start offers Keyboard, My grids and Settings immediately.
  The store loads once. The keyboard can accept text and explicit reading
  requests while loading or during recovery. Until saved preferences are
  available, it uses the initial language, automatic voice selection and
  silent letters. Settings changes wait for a usable library.
- **Opening My grids.** The [library state](DATA_MODEL.md#library-states)
  selects the grid list, a loading screen or `LibraryProblemScreen.tsx`.
  [Recovery actions](DATA_MODEL.md#recovery-actions) include a read-only
  check of uncertain writes and, when safe, a confirmed restore.
  A draft that becomes resumable while the person types waits for the
  next visit to My grids.
- **Navigation** (ADR-0002, D8): Home opens a grid for communication or
  editing. A new grid opens in the editor. “Modifica” and “Fine” switch
  between these screens using the same grid ID. Either screen also offers
  a direct return to Home. Leaving communication unmounts the screen,
  which cancels speech and clears its transient error.
- **Card activation:** `communicate` asks the speech controller to speak the
  card. The controller applies D6 and calls `Speaker`; settlement updates the
  playback state.
- **Change** (implemented in M2A): `editor` checks a draft, then sends a
  command to the library store. The store queues it, applies the pure
  operation, validates and commits through `LibraryFiles`, then publishes on
  success or reports the failure
  ([DATA_MODEL.md](DATA_MODEL.md#commit-protocol)). The sheet reads delivered text
  synchronously and locks submission before scheduling a render. The editor
  hands the submitted draft to `LibraryScreens` while the store retains the
  exact before and attempted documents. This survives replacement of the
  sheet by recovery. Only confirmed non-application resumes the form.
- **Move (M3A)** uses this same path. The editor owns the source until
  cancellation or submission. Dragging previews the same pure coordinate
  projection as the store uses. Hit testing uses the original cells.
  The store snapshots all affected slots, refuses overlapping moves and
  checks the request inside the mutation queue.
  The editor hands off the submitted move and a readable summary in memory.
  A read-only recovery retry never executes the command. Confirmed application
  clears it. Confirmed non-application allows an explicit retry. No change
  to communication, native adapters or image ownership.
- **Changing settings.** Language, voice and letter feedback changes go
  through `LibraryStore.updateSettings`. A voice preview uses the speech
  controller without saving. The voice list and the status of the saved
  choice refresh when the app returns to the foreground. Late results from
  an earlier selection cannot replace the current one.

## Interface strings

`SceneDelegate` passes the primary device language to the app. The root
supplies the interface and accessibility locales from the saved preferences
once ready. Five catalogs in `src/i18n` implement `Strings`, including
formatters. Components call `useI18n` and pass the translator to pure
helpers. The starter grid is localized once on creation. Card text and
grid names never pass through the translator.

## Source layout

```text
App.tsx                re-export of the application root
src/app/               composition, Start, routing and recovery screens
src/preferences.ts     shared language and voice definitions
src/library/           store, operations, validation, migrations, starter,
                       LibraryFiles, native adapter, VoxStorage spec and fake
src/speech/            controller, Speaker, native adapter, VoxSpeech spec and fake
src/communicate/       card grid screen, keyboard layouts and shared feedback
src/editor/            grid list, editor, forms, drag and save handling
src/settings/          language selection and voice controls
src/ui/                tokens, grid geometry, label sizing and shared components
src/i18n/              typed catalogs and lookup
android/app/src/main/  Kotlin modules, application, manifest and launcher resources
ios/VoxTacta/Native/   VoxSpeech and VoxStorage (Swift and Objective-C++ glue)
ios/VoxTactaTests/     native unit tests (XCTest)
```

[App and settings tests](../__tests__/) cover integrated flows. Module tests
sit in adjacent `__tests__/` directories. See [test layout](TESTING.md#layout-and-configuration).

## Decision records

| ADR                                                    | Decision                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| [0001](adr/0001-feature-oriented-modules.md)           | Feature-oriented modules with a single composition root             |
| [0002](adr/0002-no-navigation-state-i18n-libraries.md) | No navigation, state-management or i18n libraries in the MVP        |
| [0003](adr/0003-json-document-and-image-files.md)      | Versioned JSON document and immutable image files instead of SQLite |
| [0004](adr/0004-first-party-native-modules.md)         | First-party native modules VoxSpeech and VoxStorage                 |

A new significant architectural decision gets a new ADR once the PO approves
it. An accepted ADR changes only through a new ADR that supersedes it.
