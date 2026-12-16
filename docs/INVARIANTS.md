# Invariants

Properties that must always hold, their authority, and the evidence each needs.
Mechanisms are in [DATA_MODEL.md](DATA_MODEL.md) and
[ARCHITECTURE.md](ARCHITECTURE.md); product behavior is in
[PRODUCT.md](PRODUCT.md). The current implementation covers grids and
editing, image storage, recovery, persistent preferences, keyboard input,
voice previews and card and message speech. [Roadmap](ROADMAP.md) records
the milestones and outstanding checks. An invariant remains a requirement
until its verification passes.

The same invariants apply on Android tablets. TalkBack activation follows
the same speech rules as VoiceOver activation. Android audio focus replaces
the iPad audio session, and the private file operations follow the same
unknown-outcome barrier. [Android checks](TESTING.md#android-tablets)
are separate from physical iPad evidence.

Each invariant names its source. A PO contract, product decision (Dn) or
AGENTS.md source makes it Approved. “Derived from” identifies a Recommended
property needed to satisfy its source. It changes only if the source still
holds without it.

## Data integrity (DI)

- **DI-1:** grid, card and image identifiers are unique within their kind,
  never change and are never reused. _Source: PO 00D.1 (stable image
  identifiers); derived from D6 and P-4 for grids and cards._
- **DI-2:** a grid has a whole number of rows and of columns, each from 1 to 6.
  _Source: D2._
- **DI-3:** every card has a row and a column inside its grid, and no two cards
  of a grid share a cell. Empty cells have no entries. _Source: D1._
- **DI-4:** a card changes cell only through an explicit move by the user.
  Orientation, window size and other edits of the grid never move cards.
  A move to an empty cell changes only the source coordinates. Insertion
  shifts all slots through the occupied destination, including holes, one
  place toward the source in reading order. Reject stale expectations and
  commit the whole change atomically. A drag preview never writes.
  _Source: D1._
- **DI-5:** no operation removes cards silently, including making a grid
  smaller. _Source: D11; AGENTS.md (no silent data loss)._
- **DI-6:** every image reference in a document points to an image entry of the
  same document. _Derived from P-11 and P-12._
- **DI-7:** a document is validated in full before it is written or published.
  _Derived from P-3 and P-5._
- **DI-8:** each optional field defines what absence and `null` mean before it
  is introduced, and reading never confuses them. _Source: AGENTS.md._
- **DI-9:** validation enforces the technical data limits of D18; no limit
  exists for commercial reasons. _Source: D18._

## Persistence (P)

- **P-1:** the data on the device is the only authority. Device backups (D19)
  restore it; they are not a second source. _Source: PO 00D.1; D19._
- **P-2:** every document carries its schema version. The version changes only
  through explicit migrations; a newer version is never modified or
  downgraded. If either version cannot be established because of a read or
  size limit, block replacement and restore. _Source: PO 00D.1, PO M2A.1._
- **P-3:** writes are atomic: each document file holds either its previous or
  its new complete content, never a mix or a fragment. _Source: PO 00D.1._
- **P-4:** changes are serialized: one at a time, in request order, each
  applied to the latest durable document. _Source: PO 00D.1._
- **P-5:** the durable state is published only after its write has succeeded.
  After a failure it is unchanged and the failure is reported, never shown as
  a success. _Source: PO 00D.1; D11._
- **P-6:** an unknown write outcome is not a confirmed failure. Until the
  durable state has been read again and reconciled, nothing is published, the
  change is reported neither as saved nor as failed, and no further change
  runs. Visibility alone cannot confirm a write. The serialized native queue
  must successfully synchronize the containing directory before confirmation.
  An unresolved edit retains its input across retries without replay (PO M2A.1).
  This holds at every commit step, including the first-launch commit.
  _Source: PO DSF; derived from P-4 and P-5._
- **P-7:** a previous valid document is kept for recovery: once a commit has
  replaced a document, a valid recovery document exists, and VoxTacta only ever
  replaces it with a valid document. _Source: PO 00D.1._
- **P-8:** missing, unreadable, corrupt and unsupported-version data are
  distinct states with distinct handling; none is treated as another. An
  unknown state (a failed read or listing, an unknown outcome) is never
  treated as absence. _Source: PO 00D.1; PO DSF (UNKNOWN is not ABSENT)._
- **P-9:** existing data is never replaced by an empty library or by the
  starter grid. The starter grid is written only when neither the current nor
  the recovery document exists and the image store is known to hold no image
  asset. Missing documents next to existing assets, or an image store that
  cannot be listed, are an anomalous state: the assets are preserved and
  nothing is initialized automatically. M2A counts any stored entry other
  than a leftover temporary file, such as a preserved damaged document, as
  existing data ([DATA_MODEL.md](DATA_MODEL.md#stored-data)). _Source: PO
  00D.1; D10; PO DSF; PO M2A._
- **P-10:** image assets are immutable: once written under an identifier, the
  file never changes. _Source: PO 00D.1._
- **P-11:** an image file is complete before any document that references it is
  committed. _Derived from P-3 and P-10._
- **P-12:** image collection never deletes an asset referenced by the current
  or the recovery document. _Source: PO 00D.1._
- **P-13:** image collection never runs after a failed, uncertain or anomalous
  load (including missing documents next to existing assets), while a change
  is being committed or reconciled, or while an imported asset waits for its
  commit. _Source: PO 00D.1 (failed or uncertain load); PO DSF (anomalous
  load); derived from P-11 for the rest._
- **P-14:** a missing or unreadable image file never causes an automatic change
  to a document. The full label remains available for communication and
  speech. _Source: PO M4A, P-9, AGENTS.md (no silent data loss)._
- **P-15:** a native storage call that has not settled, or settled late, never
  changes what a later read finds: storage calls run one at a time, in request
  order, on one queue for the whole process, and a read starts only after
  every earlier call has finished on the device, including a call that
  JavaScript already treats as unknown after a timeout. _Source: PO M2A;
  derived from P-4 and P-6._
- **P-16:** a damaged document is never overwritten or
  deleted by VoxTacta: before a write would replace it, it is kept as evidence
  under a name that no document reads. An unreadable file blocks replacement. Restoring the recovery document is an
  explicit action that the user confirms. _Source: PO M2A; derived from P-7
  and P-9._

- **P-17 (D16).** A portable file can replace only an idle ready library
  after full validation, a matching preview and single-use confirmation.
  Reject stale or incomplete inputs. Protect current and recovery bytes,
  including colliding image IDs, under P-2 through P-16. Cancellation and
  invalid input leave both documents and existing assets intact.
- **P-18 (D16).** Export only committed content. A picker opening, a
  provider selection or a partial copy cannot advance local history.
  No export result certifies a remote upload.

## Presentation (UI)

The presentation decision is D14 in [PRODUCT.md](PRODUCT.md); the mechanisms
are in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

- **UI-1:** a card's place on screen follows only its row and column.
  Resizing, rotation, appearance and text size never move, hide or reorder a
  card; empty cells keep their place. Laying a grid out never changes its
  configuration. _Source: D1; D14._
- **UI-2:** every cell of a grid is visible inside the available content area:
  the cells and gaps fill the area exactly, no cell extends beyond it or
  overlaps another, and the grid never scrolls. The lifted card and sliding
  preview in the editor are temporary overlays on these fixed hit areas.
  _Source: D14 (PO DSF.1), D1 (PO reorder update)._
- **UI-3:** cell dimensions follow the area, for every grid from 1 × 1 to
  6 × 6. The 72 × 72 pt target is a recommendation. The [geometry
  tests](../src/ui/__tests__/gridGeometry.test.ts) cover all 36 dimension
  pairs in sample viewports. On a device, measure the space left by safe
  areas, controls and feedback, including at large text sizes. Gaps keep
  the requested spacing (at least 8 pt) while cells are at least as large
  as the gap. In smaller positive areas gaps and cells shrink equally
  and stay positive. _Source: D14 (PO DSF.1), derived from UI-2 for
  areas smaller than the gaps._
- **UI-4:** card labels keep their full text and accessible name and are
  never truncated. Down to the technical minimum size they are never broken
  inside a word and never overflow their card; only a cell too small for the
  label even at that size (a few points) can break or clip it. Their size
  comes from the cell (larger cells, larger labels) with Dynamic Type on top;
  equivalent cards share a common size at which most of their labels fit,
  and a label that does not fit shrinks on its own. _Source: D14 (PO
  DSF.1)._
- **UI-5:** each card is one accessibility element with the button role and
  its label as name, read in row-major order. Images, empty cells and
  measurement layers are hidden from assistive technology. In the editor only,
  each empty cell is a button named by its row and column, which adds a card
  there (PO M2A). During destination selection (PO M3A), buttons name the
  action and coordinates, preserving full card labels. The source is selected
  and cancels. An empty cell offers a direct move, an occupied cell
  offers insertion.
  Grid previews on Home are hidden from assistive technology;
  the tile that contains one names the grid, its dimensions and its number of
  cards. _Source: AGENTS.md (semantic accessibility); D14; PO M2A._
- **UI-6:** every text and background pair in both appearances reaches at
  least 4.5:1; card and control boundaries reach at least 3:1. _Source: D14
  (text); derived from D14 for boundaries._
- **UI-7:** the appearance follows the system by default, and nothing animates
  without checking Reduce Motion. _Source: D14._

## Speech (S)

Card speech follows D6 and D7. D12 and D13 specify voice selection,
previews and keyboard speech. See [Product](PRODUCT.md#decision-register).

- **S-1:** speech starts only in response to a user's activation: a completed
  press, a VoiceOver double tap or a Switch Control selection. Touch-down,
  focus, a long press held without release or an empty cell never starts it.
  Nothing is spoken on Home or in the editor, and leaving a communication
  grid cancels speech and clears the failure for that visit (PO M2A.1). _Source: AGENTS.md (no unintended
  speech); D6; D9 (PO M1); D8 (PO M2A)._
- **S-1a (PO M5):** each completed letter press inserts exactly once. With
  feedback enabled, even repeated letters immediately replace previous
  speech. With it disabled or unknown there is no automatic speech.
  **Read aloud** remains explicit and independent. Never replay a cancelled
  letter or a continuation. The switch has no effect on cards.
- **Voice selection (D12).** Only Listen plays a sample. Previewing
  never saves a preference or substitutes a different voice. For
  communication, report a temporary substitute in the same locale and
  preserve the saved choice. A missing locale must produce an error.
- **S-2:** a card's speech is in progress from the accepted activation until
  the utterance settles: finished, cancelled or failed. The D6 rule that
  ignores a repeated activation applies only during this time, while the
  request is pending or speaking. Every request settles, also when the device
  never reports its end (start timeout, watchdog, ceiling), and only the
  device's report of its end settles it as finished. _Derived from D6; PO M1,
  PO M1.1._
- **S-3:** at most one utterance is in progress at any time, and at most one
  is queued on the device: no backlog. _Source: D6._
- **S-4:** the settlement, start or failure of a replaced or cancelled
  utterance never changes the state of the current one. _Derived from D6._
- **S-5:** a card is shown as speaking only between the device's start event
  and the settlement of its request, never on the mere acceptance of the
  request; the feedback never changes the cell's geometry. _Source: D9 (PO
  M1)._
- **S-6:** cancelled speech is never resumed or replayed: neither after an
  interruption, a system pause or the background, nor when the app returns.
  _Source: D6 (PO M1)._
- **S-7:** after speech is pending or in progress, every terminal path
  releases the audio session after a short release delay, and no release ever
  cuts a newer request. A deactivation that the system reports does not count
  as a release. Across module instances (a JavaScript reload), an invalidated
  module never retries its release, and an engine deactivates the session
  only if no newer engine activated it since. A release makes a bounded number
  of attempts, and none is reported as done without the session call
  succeeding. When every attempt of a release fails, or the single attempt
  after invalidation fails, the session stays active until a later request
  ends: a known, logged limitation
  ([ARCHITECTURE.md](ARCHITECTURE.md#voxspeech-implemented-in-m1)), not a
  guarantee that the session is held only while speech is pending. _Source:
  D7 (PO M1); PO M1.1 for the timing values and the cleanup rules._

## Required verification

Evidence needed before the milestone in [ROADMAP.md](ROADMAP.md) that
introduces the behavior can be accepted. Jest proves JavaScript logic only
([TESTING.md](TESTING.md#what-jest-cannot-prove)); native and device evidence
are separate requirements.

### Domain and store, in Jest

- **V-D1:** validation accepts valid documents and rejects each violation:
  duplicate identifiers, dimensions outside 1 to 6, cards outside the grid or
  sharing a cell, references to missing images, data over the D18 limits,
  unknown or newer versions, and an absent field where only a value or `null`
  is allowed. _Covers DI-1 to DI-3, DI-6, DI-8, DI-9, P-2._
- **V-D2:** operations: only an explicit move changes a card's cell; making a
  grid smaller never drops cards silently; every result passes validation. In
  M2A, which offers neither moving nor resizing: creating, renaming and
  deleting grids and adding, editing and deleting cards keep every other
  card's identifier and cell. In M3A check moves, insertion in both directions
  across rows and holes, preview without writing, all preserved fields,
  cancellation, stale input, duplicate submission, failure, explicit
  retry, reconciliation without replay and reopening. _Covers DI-4, DI-5, DI-7._
- **V-R1:** load matrix: every combination of `MISSING`, `UNREADABLE`,
  `CORRUPT` (not JSON), `CORRUPT` (invalid content), `UNSUPPORTED_VERSION` and
  `VALID` for the current and the recovery file, and for two missing files
  each image store state (`EMPTY`, `ASSETS`, `UNKNOWN`), gives the library
  state and the permissions in
  [DATA_MODEL.md](DATA_MODEL.md#library-states); no asset is deleted in any
  anomalous state. _Covers P-2, P-8, P-9, P-13._
- **V-R2:** a write failure injected at each commit step leaves the published
  state unchanged, reports the failure, keeps a valid recovery document and
  lets the next commit succeed. _Covers P-3, P-5, P-7._
- **V-R3:** an unknown outcome at each commit step, and of the first-launch
  commit, publishes nothing, is reported neither as saved nor as failed, holds
  later changes, and publishes what the reconciling read finds, for both the
  old and the new document. A failed barrier or reconciling read leads to
  `RECOVERY_REQUIRED`. _Covers P-6._
- **V-R4:** concurrent change requests apply in order, each to the previous
  result; a delayed settlement cannot publish out of order; a late answer of
  a timed-out native call is ignored, and the reconciling read sees what that
  call left. _Covers P-4, P-15._
- **V-R5:** termination simulated at each commit step: a new store over the
  same fake storage loads the outcome given in the crash consistency table of
  [DATA_MODEL.md](DATA_MODEL.md#crash-consistency). _Covers P-3, P-7._
- **V-R6:** image collection keeps every asset referenced by either document,
  does not run in any state that forbids it or while an import waits for its
  commit, and deletes only files with VoxTacta names. _Covers P-12, P-13._
- **V-R7:** the starter grid is written only when both files are `MISSING`
  and the image store is `EMPTY`; with `ASSETS` or `UNKNOWN` nothing is
  written or collected; a failed first commit is reported and nothing is
  published. _Covers P-5, P-8, P-9._
- **V-R8:** each migration step must be pure and tested. Validate the
  full chain, currently v1 → v2 → v3, against the current schema.
  Check both file positions, no rewrite on read and an exact pre-migration
  recovery copy on the first commit. A valid older library at the size
  limit stays readable even when a v3 write would be too large.
  _Covers P-2, P-7._
- **V-R9:** a missing or unreadable image file shows a placeholder and leaves
  both documents unchanged. Activation still requests the whole label and
  the card keeps its cell and accessible name. _Covers P-14._
- **V-R10:** replacing a card's image creates an asset with a new identifier
  and never writes to an existing asset file; a commit references an imported
  asset only after its import has completed; termination during an import
  leaves at most an unreferenced file. Picker failure or cancellation keeps
  the previous draft. Failed or uncertain saves preserve the assets needed
  by both documents and any unresolved draft. _Covers P-10 to P-13._

### Presentation

- **V-UI1 (Jest):** the geometry for all 36 dimension pairs in full-screen
  portrait and landscape areas of the smallest, a mid-size and the largest
  current iPad, multitasking windows, an undersized area and an area smaller
  than its gaps: finite values, row-major frames at their coordinates, the
  area shared exactly, the requested gap or equal gaps and cells, positive
  cells inside the area, the recommended size at full screen and its report
  below it, identical order across areas, an unchanged input, and rejection
  of invalid input. _Covers UI-1 to UI-3._
- **V-UI2 (Jest):** label sizing: base sizes that grow with the cell, between
  their bounds; the common size of a group and its outliers; shrinking steps
  and the technical minimum. Components: card role, full name and pressed
  colors; decorative image and hidden empty cells and probes; row-major
  reading order; no card outside its area after resizing; larger labels in
  larger cells; label fitting by width and by height, in any order of the
  measurements, per card and per group of equivalent cards, restarting for a
  new area or text size; an unchanged grid configuration; selection state;
  appearance changes. _Covers UI-1, UI-2, UI-4, UI-5, UI-7._
- **V-UI3 (Jest):** the contrast of every text, boundary and state pair in both
  appearances. _Covers UI-6._
- **V-UI4 (simulator, then physical iPad in M6):** portrait, landscape, light
  and dark appearances, larger and the largest accessibility text sizes, and
  a narrow window, with screenshots kept under `.agent-artifacts/`;
  VoiceOver, Switch Control and Reduce Motion on a physical iPad. _Covers
  UI-1 to UI-7._

### Speech, in Jest

- **V-S1:** with a fake `Speaker` whose settlement the test controls: the same
  card while pending or speaking is ignored; a different card interrupts and
  is spoken; two cards with the same label are distinct; the same card after
  settlement is spoken again; an interruption, the background or the
  disposal of the screen cancels without replay; a failure shows no success
  and an accessible localized message; a late settlement, start or failure of a
  replaced utterance is ignored; fast sequences such as A, B, A and A, B, C
  behave as D6 says; a request settled synchronously still settles; the
  native adapter's event parsing, including the watchdog failures
  (`completionUnconfirmed`, `speechTimeout`), after which the card is free to
  speak again. _Covers D6, S-1 to S-6._
- **V-S2:** components: activation on release only, never on touch-down,
  focus or other accessibility events; empty cells never speak; speaking
  colors from the start event to the settlement with unchanged geometry,
  label size and name; card labels carry the chosen accessibility language;
  a watchdog failure ends the speaking colors, shows the generic message and
  lets the card speak again; the composition root speaks through the native
  adapter. Check the reserved feedback area on both screens, simultaneous
  storage and speech messages, repeated letters, explicit reading, preview
  isolation and unavailable voices in the [M5 checks](TESTING.md#start-and-keyboard-checks).
  _Covers S-1, S-1a, S-2, S-5, D9, D12 and D13._

### Speech, native

- **V-S3 (XCTest, `VoxTactaTests`):** the VoxSpeech engine against fakes of
  the synthesizer, the audio session and time: ordering of activation, speech
  and events; one utterance queued; stale callbacks ignored by utterance
  identity; exactly one terminal event per request; no voice, vanished voice,
  activation failure, failed replacement, invalid request; start timeout;
  interruption, system pause, background, media reset and invalidation;
  release delay, retries bounded and never under newer speech; the watchdog
  (a dropped or paused utterance after the grace, the ceiling, long speech
  below it, quiet readings within the grace, stale readings and timers, late
  callbacks, reactivation); late or repeated system deactivations; engines of
  successive module instances on one session (no retry after invalidation,
  no release of a session a newer engine activated); the cause of each event
  and every release outcome in the log; the voice rule; the event payloads of
  the JavaScript contract. Fakes are not audio evidence. _Covers S-2 to S-4,
  S-6, S-7._
- **V-S4 (simulator):** Codegen output and module registration; real
  JavaScript and native round trips: request, start and terminal events,
  repetition after completion, a repeated touch ignored, rapid A, B, C with
  no backlog, an accessibility activation, an empty cell, the speaking
  feedback, the background and a JavaScript reload, with the native log of
  each, where every event names its cause and the watchdog never ends normal
  speech. The simulator cannot show interruptions or ducking, nor provoke a
  missing callback. _Covers S-1 to S-7 as far as a simulator can._

### Native and physical iPad

- **V-N1:** VoxStorage reports "does not exist", "cannot be read" and other
  errors as distinct results. Simulator, plus a physical iPad for data
  protection. _Covers P-8._
- **V-N2:** termination injected between the native commit steps leaves the
  files as in the crash consistency table, and the next launch loads them as
  the table says. The injection method (PO M2A) is a Debug-only environment
  variable ([TESTING.md](TESTING.md#storage-fault-injection-debug-only)),
  absent from Release builds. _Covers P-3, P-7, P-16._
- **V-N3:** physical iPad: force quit during repeated saves, then relaunch, and
  device restart. The library loads `READY` with the last acknowledged
  document or the one being saved. Attempts are bounded and logged. _Covers
  P-3, P-5._
- **V-N4:** physical iPad: data survives relaunch and device restart. _Covers
  P-1._
- **V-P1:** physical iPad audio: audible in silent mode; follows the system
  volume; another app's music is ducked and comes back; an interruption (call,
  Siri, alarm) cancels speech without replay; works offline (airplane mode);
  rapid touches leave no backlog; VoiceOver focus never speaks and a double
  tap does, and VoiceOver reads labels in the selected language; Switch Control
  activates a card; the error without a voice for the selected locale; after every end of
  speech the card returns to rest and other audio returns; the mechanism
  that ended each interruption is recorded. Procedure:
  [TESTING.md](TESTING.md#physical-ipad-qualification-m1). _Covers D6, D7,
  D9, S-1 to S-7._
