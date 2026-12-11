# Architecture

How VoxTacta's code is organized: modules, dependency direction, state
ownership, boundaries and native modules. Status labels are defined in
[PRODUCT.md](PRODUCT.md#status-labels). Stored data and persistence are in
[DATA_MODEL.md](DATA_MODEL.md); the properties the code must keep are in
[INVARIANTS.md](INVARIANTS.md).

**Status:** the principles, the modules, the dependency rules, the two native
modules and the shared grid in `ui` are Approved (PO 00D.1, D17, PO DSF).
Sections marked Recommended are proposals for the milestone that implements
them. Only `ui` and a temporary demonstration in `app` exist so far (DSF,
[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)).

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

Recommended shapes, fixed by the milestone that implements them:

- **`Speaker`:** speaks a text with options and settles when the utterance
  finishes, is cancelled or fails; stops the current utterance; reports system
  interruptions. The D6 policy sits above `Speaker`, in the speech controller,
  so Jest tests run the real policy against the fake.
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

### Speech audio

The behavior is approved in D6 and D7. The configuration below is Recommended
and Unverified; M1 confirms it on a physical iPad:

- audio session category _playback_, so speech is audible in silent mode, with
  mode _spoken audio_ and the option to duck other audio;
- activate the session before speaking; after the utterance settles,
  deactivate it and notify other apps, so that ducked audio returns to its
  volume;
- handle interruptions on both API paths: `AVAudioSessionInterruptionNotification`
  for iPadOS 15.1 to 26, and the `DidBecomeInactive` and
  `ResumptionRecommendation` notifications on iPadOS 27 and later. The iOS 27.0
  SDK headers deprecate the first from iOS 27 and make the others available
  only from iOS 27 (checked 2026-12-11). An interruption settles the current
  utterance as cancelled (D6);
- no background audio mode (D7).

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

## Source layout (Recommended)

Each directory is created by the milestone that first needs it.

```text
App.tsx                re-exports the app root; index.js is unchanged
src/app/               composition root and screen selection
src/app/demo/          DSF demonstration screen and fixtures; temporary, removed by M1
src/library/           types, validation, operations, migrations, starter content,
                       store, LibraryFiles and the VoxStorage Codegen specification
src/speech/            speech controller, Speaker and the VoxSpeech Codegen specification
src/communicate/
src/editor/
src/settings/
src/ui/                tokens, grid geometry, label sizing, shared components
src/i18n/              string catalog and lookup
ios/VoxTacta/Native/   VoxSpeech and VoxStorage (Swift, Objective-C++ glue)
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
