# Architecture

How VoxTacta's code is organized: modules, dependency direction, state
ownership, boundaries and native modules. Status labels are defined in
[PRODUCT.md](PRODUCT.md#status-labels). Stored data and persistence are in
[DATA_MODEL.md](DATA_MODEL.md); the properties the code must keep are in
[INVARIANTS.md](INVARIANTS.md).

**Status:** the principles, the modules, the dependency rules, the two native
modules and the shared grid in `ui` are Approved (PO 00D.1, D17, PO DSF).
Sections marked Recommended are proposals for the milestone that implements
them. Implemented so far: `ui` (DSF, [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)), and
from M1 `speech`, `communicate`, `i18n`, the composition root in `app` with the
temporary demonstration grid, and the VoxSpeech native module (PO M1).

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

| Module        | Responsibility                                                                                                                                                                                                 | Owns                                    |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `app`         | Composition root: creates the native adapters, the library store and the speech controller, and provides them through React context. Chooses the screen from the load state and the navigation state.          | Which screen is shown                   |
| `library`     | Document types, validation, pure operations, migrations and starter content (D10). The store that loads, commits and publishes the document and collects unused images. `LibraryFiles` and its native adapter. | The durable document and its load state |
| `speech`      | The D6 policy, the playback state, `Speaker` and its native adapter.                                                                                                                                           | Which card is speaking                  |
| `communicate` | Communication screen: shows grids and turns card activations into speech requests.                                                                                                                             | Ephemeral UI state                      |
| `editor`      | Editing screens: creates, changes, moves and deletes grids and cards, and imports images through `library`.                                                                                                    | Unsaved drafts                          |
| `settings`    | Settings screen. Its content depends on D12 and D14.                                                                                                                                                           | Unsaved drafts                          |
| `ui`          | Design tokens and shared presentational components, driven by plain props, including the grid geometry and the card grid, which both communication and editing show (PO DSF).                                  | Nothing                                 |
| `i18n`        | Typed catalog of interface strings and its lookup function. Card labels are user content and never pass through it.                                                                                            | Nothing                                 |

Persisted settings are part of the library document, so one atomic commit
covers them (Recommended, [DATA_MODEL.md](DATA_MODEL.md#library-document-v1)).

## Dependency direction (Approved)

```text
app ──────────► communicate, editor, settings, library, speech, ui, i18n
communicate ──┐
editor ───────┼► library, speech, ui, i18n
settings ─────┘
library ──────► VoxStorage (only through the LibraryFiles native adapter)
speech ───────► VoxSpeech  (only through the Speaker native adapter)
ui, i18n ─────► no VoxTacta module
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

Recommended: enforce these rules with the ESLint rule `no-restricted-imports`.
`src/` now exists; the rule needs no new dependency, but the configuration
change must be authorized by a task.

## State ownership

- **Library document and load state:** the library store, an object with
  `subscribe` and `getSnapshot` that components read with React's
  `useSyncExternalStore` (Recommended mechanism). Only the store changes it,
  and only after successful persistence
  ([INVARIANTS.md](INVARIANTS.md#persistence-p), P-5).
- **Playback state:** the speech controller in `speech`, read the same way.
- **Current screen:** state in the `app` root.
- **Drafts and other ephemeral UI state:** local state of the feature
  component.

No component keeps its own copy of durable data and writes it back later.
Changes are submitted to the store as commands, which apply to the latest
durable document (P-4).

## Boundaries

`Speaker` and `LibraryFiles` each have exactly two implementations: the native
adapter and an in-memory fake for Jest. The fake keeps the real contract,
including asynchronous settlement and failures, as
[TESTING.md](TESTING.md#native-boundaries-and-mocks) requires. Tests give the
fakes to the composition root's providers instead of mocking VoxTacta modules.

Shapes, fixed by the milestone that implements them:

- **`Speaker`** (implemented in M1, `src/speech/Speaker.ts`):
  `speak({ id, text, language })`, `cancel(id)` and `subscribe(listener)`.
  Every request settles with exactly one terminal event, asynchronously:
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
- **`LibraryFiles`:** reads the current and the recovery document with results
  that tell missing from unreadable files; commits a document atomically
  together with its recovery document; imports an image as an immutable asset;
  lists and deletes image files; gives an image's display location. JavaScript
  refers to files by asset identifier and never sends file paths to native
  code.

## Native modules (Approved, D17)

| Module       | Responsibility                                                                                                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VoxSpeech`  | Speech synthesis with `AVSpeechSynthesizer`: speak, stop, and completion, cancellation and failure events. Audio session and system interruptions.                                                                    |
| `VoxStorage` | Reading documents; atomic commit of a document with its recovery document; image import (system picker for the sources D15 approves, orientation, resizing, re-encoding); listing, deleting and locating image files. |

Both are app-level Turbo Native Modules generated with Codegen, written in
Swift with the minimal Objective-C++ that Codegen and interoperability require
([ADR-0004](adr/0004-first-party-native-modules.md)).

### VoxSpeech (implemented in M1)

- **Codegen:** `codegenConfig` in `package.json` (library `VoxTactaSpec`,
  sources in `src/speech`, module `VoxSpeech` with class `VoxSpeech`). The
  specification is `src/speech/NativeVoxSpeech.ts`:
  `speak(requestId, text, language)`, `stop(requestId)` and the event emitter
  `onSpeechEvent` (`{ requestId, type, reason?, error? }`). Its header comment
  is the native
  contract. `pod install` regenerates the Codegen output, which is not
  versioned.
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
- **Voice** (D12 M1 rule, PO M1.1): `VoxSpeechVoiceSelection` in the engine
  file takes the voice that `AVSpeechSynthesisVoice(language:)` proposes for
  `it-IT` if it is eligible, otherwise the eligible listed voice of exactly
  `it-IT` with the highest quality, ties broken by identifier. Eligible: the
  language is exactly the requested one (case and `_` or `-` aside) and, from
  iPadOS 17, the voice traits mark neither a Personal Voice nor a novelty
  voice. No other language or region and no remote voice. Which voice the
  system proposes, and whether a listed voice is fully on the device, are
  Unverified (D12). The utterance does not take VoiceOver's voice or rate
  (`prefersAssistiveTechnologySettings` is false).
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
  do not duck and restore other audio each time; a failed release is retried
  after 1 second, at most 3 times per idle period, never while a newer request
  is in progress and never after invalidation; a request still speaking 120
  seconds after its start is stopped (to be revisited with D18 in M2).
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

## Runtime flows (Recommended)

- **Startup:** `app` shows a loading state while the library store reads the
  stored documents. Then, by load state
  ([DATA_MODEL.md](DATA_MODEL.md#reading)): communication screen; starter grid
  committed first; or a recovery screen whose content is open (D11).
- **Card activation:** `communicate` asks the speech controller to speak the
  card. The controller applies D6 and calls `Speaker`; settlement updates the
  playback state.
- **Change:** `editor` sends a command to the library store. The store queues
  it, applies the pure operation, validates and commits through `LibraryFiles`,
  then publishes on success or reports the failure
  ([DATA_MODEL.md](DATA_MODEL.md#commit-protocol)).

## Interface strings

The Italian interface strings are a typed catalog in `src/i18n`
(`strings.ts` defines the keys, `it.ts` the Italian values, `index.ts` exports
`t(key)` and `interfaceLanguage`). A string that depends on values is a
function in the catalog. Adding a language adds a catalog with the same type;
no library is needed (ADR-0002, D13). Card labels never pass through it.

## Source layout (Recommended)

Each directory is created by the milestone that first needs it.

```text
App.tsx                re-exports the app root; index.js is unchanged
src/app/               composition root and screen selection
src/app/demo/          demonstration screen and synthetic fixtures; kept by PO M1
                       until a later milestone replaces them
src/library/           types, validation, operations, migrations, starter content,
                       store, LibraryFiles and the VoxStorage Codegen specification
src/speech/            speech controller, Speaker, its native adapter, the
                       VoxSpeech Codegen specification and the Jest fake
src/communicate/       communication screen
src/editor/
src/settings/
src/ui/                tokens, grid geometry, label sizing, shared components
src/i18n/              string catalog and lookup
ios/VoxTacta/Native/   VoxSpeech and VoxStorage (Swift, Objective-C++ glue)
ios/VoxTactaTests/     native unit tests (XCTest)
```

Tests sit in a `__tests__/` directory next to the code they test
([TESTING.md](TESTING.md#layout-and-configuration)).

## Decision records

| ADR                                                    | Decision                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| [0001](adr/0001-feature-oriented-modules.md)           | Feature-oriented modules with a single composition root             |
| [0002](adr/0002-no-navigation-state-i18n-libraries.md) | No navigation, state-management or i18n libraries in the MVP        |
| [0003](adr/0003-json-document-and-image-files.md)      | Versioned JSON document and immutable image files instead of SQLite |
| [0004](adr/0004-first-party-native-modules.md)         | First-party native modules VoxSpeech and VoxStorage                 |

A new significant architectural decision gets a new ADR once the PO approves
it. An accepted ADR changes only through a new ADR that supersedes it.
