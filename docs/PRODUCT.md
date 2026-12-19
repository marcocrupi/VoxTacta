# Product

VoxTacta is a free, open-source AAC app for iPad and Android tablets. A person can tap a
saved card to speak its label or type a new message and choose **Read aloud**.
Both use installed offline voices. Communication works offline without an account.

## Current implementation

| From Start | What works today |
| --- | --- |
| Keyboard | Alphabetical or QWERTY keys, optional offline word suggestions, spoken key feedback and explicit message reading. Text survives navigation for the current session. |
| My grids | A localized starter grid, multiple fixed-size grids, text and photo cards, direct editing, drag or tap to move and insert cards. |
| Settings | Five interface and speech languages, voice selection and previews, keyboard layout, local keyboard learning (on by default, explained under its switch), manual backup and restore, and the welcome message under About. |

A welcome message from the author is shown over Start until it is dismissed
on the device (PO request, December 2026). It asks for a store review in text
only: there is no store link or review prompt.

The app stores grids, image copies and preferences on the device. It can
recover a previous local document in specific failure cases. User-initiated
backup and restore use system file providers (D16).
See the [user guide](USER_GUIDE.md) for examples and the [roadmap](ROADMAP.md)
for delivery and qualification status.

[AGENTS.md](../AGENTS.md) covers platform, privacy and process rules.
[Architecture](ARCHITECTURE.md), [persistence](DATA_MODEL.md) and
[invariants](INVARIANTS.md) describe how the decisions below are implemented
and checked.

## Status labels

The product and architecture documents in `docs/` use these labels.

| Label               | Meaning                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Approved**        | Decided by the Product Owner (PO), with the authority cited. Binding on every task.                                                                                                                      |
| **Partly approved** | The approved part is binding; the rest is open.                                                                                                                                                          |
| **Open**            | Not decided. Must not be implemented as if it were decided.                                                                                                                                              |
| **Recommended**     | A technical proposal consistent with the approved decisions, not a product decision. An authorized task may change it if every approved decision and invariant still holds, and updates these documents. |
| **Unverified**      | A technical claim not yet confirmed by implementation or runtime evidence.                                                                                                                               |

Authorities cited:

- **AGENTS.md**: the PO-approved repository rules, including the list of
  planned features.
- **PO 00D.1**: the PO's Phase 00D.1 task contract of 2026-12-11. It approved
  the decisions marked as such below and the architecture in
  [ARCHITECTURE.md](ARCHITECTURE.md). These documents are its versioned record.
- **PO DSF**: the PO's Design System Foundation task contract of 2026-12-11. It
  approved these documents and the Phase 00D.1 interpretations (recorded in
  [ARCHITECTURE.md](ARCHITECTURE.md), [DATA_MODEL.md](DATA_MODEL.md),
  [INVARIANTS.md](INVARIANTS.md) and [ROADMAP.md](ROADMAP.md)) with
  corrections, approved D14 and corrected D3. The same day, during the DSF, the
  PO amended D14: the grid is always entirely visible and never scrolls, and
  the demonstration screen has no title, description or label above the grid.
- **PO DSF.1**: the PO's DSF.1 task contract of 2026-12-11 (fit-to-screen grids
  and adaptive typography). It revised D14 as recorded below, superseding the
  earlier scrolling and cell-growth rules and the DSF amendment's points to
  confirm, and authorized the removal of the starter dependency
  `@react-native/new-app-screen`.
- **PO M1**: the PO's M1 Communication Core task contract of 2026-12-11. It
  approved the remaining M1 decisions on spoken text, speech concurrency,
  audio, activation and feedback and the interface language, recorded below
  (D5, D6, D7, D9, D13), and authorized the VoxSpeech module and its native
  configuration (D17). It keeps the demonstration grid and its synthetic
  fixtures in M1 ([ROADMAP.md](ROADMAP.md#m1-communication-slice)).
- **PO M1.1**: the PO's M1.1 speech lifecycle hardening task contract of
  2026-12-12, which followed the independent M1 review. It approved the end of
  started speech whose end the device does not report (D6), the M1 timing
  values ([ARCHITECTURE.md](ARCHITECTURE.md#voxspeech-implemented-in-m1)), the
  M1 voice rule (D12) and the Italian native localization and the Italian
  language of card labels for VoiceOver (D13). It kept the M1 error messages,
  speaking colors and error notice (D9), D12's customization for M5 and D5's
  open part for M2.
- **PO M2A**: the PO's M2A persistent grid library and basic editor task
  contract of 2026-12-12. It authorized persistence and basic editing before
  the physical qualification of M1, without waiving it, and decided the
  library, Home, editing, starter-grid, card-kind, spoken-text, deletion and
  recovery rules recorded below (D2 to D5, D8, D10, D11), the technical limits
  of D18 and the VoxStorage module (D17). It removed the demonstration grid
  from the app.
- **PO M2A.1** (2026-12-15) scopes speech errors to one visit and requires
  draft retention, duplicate submission protection, version checks on both
  documents and confirmation of uncertain writes (D8, D11).
- **PO M4A** (2026-12-15) authorizes optional images before advanced editing,
  with the existing editor, schema and native storage module.
- **PO M3A** (2026-12-15) approved moves and swaps within a grid. The
  **PO reorder update** (2026-12-15) replaces swaps with insertion and
  adds editor-only drag previews, retaining the single-tap alternative.
- **PO card editor update** (2026-12-15) chooses Photos as the only image
  picker for new and existing cards.
- **PO grid mode update** (2026-12-15) adds direct access to editing from
  the open grid and requires a prominent indication of editing (D8).
- **PO keyboard update** (2026-12-15) replaces the direct opening of the
  grid list with two choices and adds a minimal large-key keyboard (D3).
- **PO M5** (2026-12-15) approves multilingual settings, language-specific
  keyboards, voice preferences, the persistent letter switch and the v1 to v2
  migration. It supersedes the earlier single-language, two-choice and
  silent keyboard rules.
- **PO voice selection** (2026-12-15) revises the voice controls and preview
  behavior in D12. Named voice identifiers are stored in schema v3.

- **PO Android tablet port** (2026-12-16) extends the current communication,
  editing, preferences, speech and recovery workflows to Android tablets.
  The iPad native implementation and physical qualification gates remain in place.

Recommendations attached to open decisions come from the Phase 00D exploration.
They are not approved.

## MVP scope

The MVP is complete when milestone M6 in [ROADMAP.md](ROADMAP.md) is accepted.
The decisions below refine the scope in AGENTS.md. PO B1–B2 (2026-12-16) brings manual backup and restore forward before M6,
superseding the timing in PO 00D.1.

### Included

| Capability                                                          | Decisions         | Authority               |
| ------------------------------------------------------------------- | ----------------- | ----------------------- |
| Multiple customizable grids with fixed cell positions               | D1, D2, D3        | AGENTS.md, PO 00D.1/DSF |
| Start screen, keyboard layouts and message reading                  | D3, D13           | PO keyboard, M5, K1     |
| Language settings, named voices and previews                         | D12, D13          | PO M5, voice selection  |
| Explicit same-grid card moves and insertion                         | D1, D11           | PO M3A, reorder update  |
| Letter, word and phrase cards with local images                     | D4, D15 (details) | AGENTS.md               |
| Offline speech of the selected label in the chosen language        | D5, D6, D7, D9    | AGENTS.md, PO M1, PO M5 |
| An editable localized starter grid at first launch                  | D10               | PO 00D.1, M2A, M5       |
| Portable manual backup and full replacement                          | D16               | PO B1–B2                |
| Local persistence with recovery                                     | D11, D18, D19     | PO 00D.1                |
| Confirmed destructive deletions; truthful reporting of failed saves | D11               | PO 00D.1                |
| Separate communication, editing and settings features               | D8, D12           | PO 00D.1 (architecture) |
| Presentation: appearance, typography, grid layout                   | D14               | PO DSF, PO DSF.1        |

### Outside the MVP (Approved)

- Speech while the app is in the background is not required (D7).
- There is no speech queue (D6).
- Cards have no dedicated stop control (D6). The Stop action in Settings
  ends a voice preview (D12). There is no in-app hold or dwell delay (D9).
- There is no VoxTacta cloud synchronization, account or authentication
  (AGENTS.md, D19).
- Smartphones are out of scope (AGENTS.md).

### Not decided

Everything marked Open below, for example reordering grids, links from cards
to other grids, grid pages, resizing a grid, moving cards between grids, and
Personal Voice. None of it is implemented unless the PO approves it.

## Decision register

| ID  | Topic                                     | Status                         |
| --- | ----------------------------------------- | ------------------------------ |
| D1  | Cell layout                               | Approved                       |
| D2  | Grid dimensions                           | Approved                       |
| D3  | Grid library and moving between grids     | Partly approved (PO M2A)       |
| D4  | Card kinds                                | Approved (PO M2A)              |
| D5  | Spoken text                               | Approved (PO M1, PO M2A)       |
| D6  | Speech concurrency                        | Approved (PO M1, PO M1.1)      |
| D7  | Audio                                     | Approved (completed by PO M1)  |
| D8  | Entering editing                          | Partly approved (revised D8)   |
| D9  | Activation and feedback                   | Approved (PO M1, PO M1.1)      |
| D10 | First-launch content                      | Approved (completed by PO M2A) |
| D11 | Deletions and save failures               | Approved (completed by PO M2A) |
| D12 | Voice                                     | Approved (M5, voice selection) |
| D13 | Interface language                        | Approved (PO M5)               |
| D14 | Presentation                              | Approved (revised by PO DSF.1) |
| D15 | Images                                    | Approved (PO M4A)              |
| D16 | Backup and restore                        | Approved (PO B1–B2)            |
| D17 | Native code and integration configuration | Approved; VoxStorage in M2A    |
| D18 | Data limits                               | Partly approved (M2A, M4A)     |
| D19 | Device backups and cloud                  | Approved                       |

Approved decisions can still have open follow-up questions, listed with each
decision. A follow-up is open until the PO decides it. Open decisions and
follow-ups have no authority yet: only the PO can decide them.

### D1: Cell layout

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** each card occupies a fixed cell coordinate. Relative positions
  and empty cells are preserved when the orientation or the window size
  changes. Nothing is reordered automatically.
- **M2A (PO M2A):** cards are added, edited and deleted at fixed cell
  coordinates. Empty cells are kept.
- **M3A (PO reorder update):** in the editor, hold a saved card and drag
  to preview the result. Release on an occupied cell to insert the card
  there. Every intervening slot, including blanks and the displaced card,
  shifts one place toward the source in row-major order, even on a full
  grid. An empty destination moves only the source and leaves a hole.
  Release on the source or outside a cell to cancel. An interruption
  also cancels the gesture.
  Tapping a card and choosing Sposta selects that card for immediate
  dragging with the same preview. Keep tapping a destination as a
  single-action alternative. Highlight the source and explain both actions.
  Annulla, tapping the source or leaving before submission cancels without
  changes. No app speech, duplication, resizing or cross-grid moves.
- **Open:** adding more cards to a full grid. Grid pages are not approved.

### D2: Grid dimensions

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** the number of rows and the number of columns are configured
  independently, each from 1 to 6.
- **New grids (PO M2A):** a new grid starts empty with 2 rows and 3 columns;
  the user can choose other dimensions before creating it.
- **Open:** resizing an existing grid, which M2A does not offer, when cards lie
  outside the new bounds (refuse, explicit relocation or confirmed deletion;
  never a silent removal, see D11).

### D3: Grid library and moving between grids

- **Status:** Partly approved. **Authority:** AGENTS.md, PO DSF, PO M2A and
  PO keyboard update.
- **Contract:** multiple customizable grids are an MVP requirement.
- **Entry (PO M5).** Start offers Keyboard, My grids (Home below) and
  Settings, with no app title. Both keyboard layouts support explicit
  message reading and optional automatic letter pronunciation. The message
  survives navigation in memory only. See [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
- **Library (PO M2A):**
  - Home, "Le mie griglie", lists every grid with its
    name, its dimensions and a preview. Home may scroll; a communication grid
    never does (D14).
  - Grids have a name, which is not an identifier: duplicate names are
    allowed. The list is in creation order.
  - From Home the user creates a grid, opens one for communication, edits,
    renames or deletes it. Communication keeps the fit-to-screen grid with a
    compact control that returns to Home.
  - The library may have no grid: deleting the last grid is allowed and shows
    an empty Home. The starter grid is not recreated (D10).
  - No cards that open other grids in M2A.
- **Open:** reordering the grid list; cards that open other grids; moving
  between grids without passing through Home.

### D4: Card kinds

- **Status:** Approved. **Authority:** AGENTS.md; PO M2A.
- **Contract:** letters, words and phrases share one label model. A card has
  one label, whatever its length; there is no kind field and no behavior that
  depends on a kind.

### D5: Spoken text

- **Status:** Approved. **Authority:** AGENTS.md, PO M1; PO M2A for the
  question PO M1.1 left open.
- **Contract:** the app speaks the card's original label, exactly as shown,
  with an offline voice in the selected language. A card has no separate
  spoken text (PO M2A).

### D6: Speech concurrency

- **Status:** Approved. **Authority:** PO 00D.1, completed by PO M1 and PO
  M1.1.
- **Contract:**
  - The latest distinct selection wins. There is no speech queue and no
    accumulated backlog.
  - Activating again the card whose speech is pending or speaking is ignored
    (PO M1: pending included).
  - Activating a different card interrupts the current speech and speaks the
    new card.
  - Once speech has completed, the same card can be spoken again.
  - A system interruption, the app moving to the background or the disposal of
    the communication screen cancels speech, which is never replayed
    automatically (PO M1).
  - An error never produces feedback that suggests success.
  - "The same card" means the same card identity: two cards with the same
    label are different cards (PO DSF).
  - Card speech has no dedicated stop control (PO M1).
  - Speech that started always ends, also when the device does not report its
    end (PO M1.1): the app ends it when the device is seen paused, or no
    longer speaking it, for a short grace, or when it still speaks it 120
    seconds after its start (an emergency ceiling, kept by PO M2A: a label of
    the D18 maximum length is spoken well within it). Such an end is never
    reported as completed
    and never replayed; the audio is released and the card can be activated
    again. A pause ends as an interruption; any other such end shows the
    generic error message.
  - Leaving communication for Home or editing cancels speech (D8) and
    clears the error for that visit. Neither the notice nor its announcement
    carries over, even when reopening the same grid (PO M2A.1).
- **Open:** a stop control for card speech. The preview control is specific
  to Settings (D12).
- Technical definitions: [INVARIANTS.md](INVARIANTS.md#speech-s).

### D7: Audio

- **Status:** Approved. **Authority:** PO 00D.1, completed by PO M1.
- **Contract:**
  - Speech uses an offline voice in the selected language. It is audible when the device is in
    silent mode and follows the system volume.
  - Other audio is ducked temporarily while VoxTacta speaks; afterwards the
    app releases its audio resources so the other audio returns (PO M1).
  - System interruptions are respected. Speech in the background is not
    required.
  - Without a suitable local voice for the selected locale, the app shows a comprehensible
    localized error. There is no automatic fallback to another language or to a
    remote voice (PO M1).
  - VoiceOver focus alone never makes VoxTacta speak; an explicit accessible
    activation (VoiceOver double tap, Switch Control) activates the card like
    a touch (PO M1).
  - The actual audio behavior and the coexistence with VoiceOver are verified
    on a physical iPad (M1 qualification,
    [TESTING.md](TESTING.md#physical-ipad-qualification-m1)).
- **Open:** none for M1.
- Audio configuration: [ARCHITECTURE.md](ARCHITECTURE.md#speech-audio).

### D8: Entering editing

- **Status:** Partly approved. **Authority:** PO M2A, revised by the PO grid mode update.
- **Contract:** editing is available from Home and through “Modifica” at
  the top right of a communication grid. It opens the same grid in a clearly
  marked editing mode. “Le mie griglie” still returns to Home. Leaving
  communication cancels active or pending speech. Nothing is spoken while editing.
- **Open:** further protection against accidental entry (a confirmation, or
  guidance on iPadOS Guided Access).

### D9: Activation and feedback

- **Status:** Approved. **Authority:** PO M1, PO M1.1.
- **Contract:**
  - In communication a card activates on a completed press (on release),
    never on touch-down. There is no long-press action or dwell activation.
  - Pressed and speaking feedback never change the cell's geometry.
  - The speaking feedback follows the speech the device reports (its start
    and end), never the mere acceptance of a request.
  - M1.1 retained the M1 speaking colors and error messages. The current
    grid and keyboard [reserve space for feedback](DESIGN_SYSTEM.md#speech-error-notice)
    so the appearance or removal of a message leaves targets in place.
- **Open:** none for M1.
- **Recommendation:** users who need a hold duration or to ignore repeated
  touches use iPadOS Touch Accommodations; no in-app delay.

### D10: First-launch content

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** at first launch the app provides an editable starter grid in the initial language.
- **First launch** needs positive evidence that no data exists: both
  documents missing and no image asset stored. Missing documents next to
  existing image assets, or an unknown state, are an anomaly, not a first
  launch: the assets are kept and nothing is initialized or collected
  automatically (PO DSF; [DATA_MODEL.md](DATA_MODEL.md#reading)).
- **Starter grid (PO M2A, M5)** uses one editable 2 x 3 grid without images.
  In Italian, "Comunicazione quotidiana" contains Sì, No, Aiutami, Ho sete,
  Ho dolore and Sono stanco. Other supported languages use localized
  equivalents. It is written only when the absence of data is
  positively established, and it is not recreated when the user deletes the
  last grid (D3).
- **Open:** starter images. M4A leaves the starter unchanged.

### D11: Deletions and save failures

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** destructive deletions are confirmed. A failed save never
  silently loses data and never appears successful.
- **M2A (PO M2A):**
  - Deleting a grid and deleting a single card are each confirmed.
  - A confirmed failure keeps the draft for explicit resubmission. An
    uncertain save remains unconfirmed and blocks other changes. Retry checks
    stored data without replay. A confirmed change closes the draft. A
    confirmed unchanged document reopens it. If the stored library changed
    incompatibly, keep the input until the user resolves the conflict.
    Retention is in memory only (PO M2A.1).
  - Each sheet accepts one submission at a time using the latest delivered
    text. Pending native events and uncommitted composition are unverified.
  - Names and labels must not be blank and are never silently truncated (D18).
  - When stored data cannot be used, the app explains it, writes nothing and
    offers an explicit retry. Only a missing or corrupt current
    file and a valid recovery copy permit confirmed restore, with no pending
    edit or unknown version. The app keeps the damaged file as
    evidence ([DATA_MODEL.md](DATA_MODEL.md#recovery-actions)).
  - There is no automatic destructive reset. The wording is in the localized catalogs.
- **M4A implementation:** changing or clearing the image edits only the draft.
  Add or Save confirms it. Cancel leaves the stored card unchanged. No file
  is deleted by the action. The existing card and grid confirmations remain.
- **M3A (PO reorder update):** a move preserves every card, label and
  image. A preview never writes. Submit once on a valid drop or explicit
  destination activation. Reject stale requests and follow the same
  confirmation, draft and recovery rules. Only a confirmed unapplied,
  still valid move may be explicitly retried.
- **Open:** undo and any further confirmation policy, a way forward when only stored
  data that is not a document survives (see
  [DATA_MODEL.md](DATA_MODEL.md#limitations-of-m2a)).

### D12: Voice

- **Approved (PO M5).** One global preference for cards, letter names and
  explicit message reading. Automatic is the default.
- **PO voice selection (2026-12-15).** Offer Automatic and eligible local
  voices by name, using the system identifier regardless of gender metadata.
  Retire gender shortcuts and the pitch control. Use Automatic for legacy
  gender preferences and normal pitch for all samples and communication.
  Only explicit Listen activation speaks a localized sample. It does not save
  a preference or substitute another voice. Stop, a change of settings,
  leaving Settings or an interruption ends the sample without replay.
- Use only the exact locale, without Personal Voice or novelty voices where
  traits are available. Prefer the system proposal within the matching set,
  then highest quality with identifier as tie-breaker. If unavailable, warn
  and use automatic selection in the same locale for now. Recheck each request
  and keep the original preference. Never use another locale or remote voice.
  A missing voice produces localized guidance for Accessibility on iPad or text-to-speech settings on Android.
- Default rate. Physical offline availability and audible results require
  device qualification. A voice listing alone cannot establish them.

### D13: Interface language

- **Approved (PO M5).** Italian (it-IT), English (en-US), Spanish (es-ES),
  French (fr-FR) and German (de-DE). Use the primary device language at
  first launch, defaulting to Italian if unsupported. Existing v1 libraries
  retain Italian. A saved change updates the interface, keyboard, accessibility
  language and speech together. User content, including the existing starter,
  is never translated. The iOS project declares all five languages.
- **PO K1.** Settings offers Alphabetical (default for existing and new
  installations) and QWERTY. The choice applies immediately, preserves the
  session message and persists on the tablet across languages, restarts,
  library restores and learning resets. See [key placement](DESIGN_SYSTEM.md#screens).
- The letter switch defaults on and persists. Each inserted letter,
  including a repeat, replaces the previous utterance immediately. Space
  and deletion are silent. Editing cancels message reading. Muting stops
  automatic key feedback only. Read speaks the entire message on explicit activation.
  Leaving the keyboard or an interruption ends speech without replay.
- **PO P1–P2.1.** Up to three fixed slots offer completions and next words
  offline. Narrow windows can show fewer options. Every selectable word
  must be fully visible and positions stay fixed while typing.
  Choosing a word replaces only the current prefix, appends one space and
  uses the letter switch for spoken feedback. An immediate Delete undoes
  that choice. Suggestions may use existing card labels.
- **PO P3.** Personalized suggestions are optional. When enabled,
  explicit Read can teach the keyboard words and adjacent pairs, separately
  for each selected language. Replay does not teach the same composition
  twice. New words need independent observations. A suggestion still
  requires explicit selection. Disabling immediately stops collection and
  personal ranking while retaining counts. A confirmed reset clears counts
  in every language, including when disabled. Messages stay in the current session.
  The app keeps no chronological history. See [policy](../scripts/prediction/README.md#local-learning-p3).
- **PO P4.** The same switch and Read rules also teach three-word
  sequences, so the two previous words can separate continuations of the
  same last word. A sequence from two independent compositions leads the
  suggestions after those words, including partial completion, in every
  language and keyboard layout. Without that evidence P3 ranking applies.
  One personal promotion at most; general and grid choices keep their
  order. Statistics stay bounded, decay and are excluded from backups;
  learned P3 data and the switch carry over. The statistics are aggregate
  counts of words, pairs and three-word sequences, not a chronological
  record of messages, yet they can be sensitive: a message of up to three
  words can be one entry, and overlapping sequences, even from a single
  Read, can allow longer messages to be reconstructed. Turning the switch
  off keeps the counts until a reset. See [P4 policy](../scripts/prediction/README.md#two-word-contexts-p4).
- **PO P4 default.** Personalized suggestions are on by default, replacing
  the P3 default. A new installation, or one without saved learning data,
  learns until the switch in Settings is turned off. That choice persists.
  Unreadable or invalid learning data keeps learning off.
- **PO P4.2, 2026-12-19; final copy P4.2.1.** The PO accepts the privacy
  implications of P4 and keeps learning on by default, with no onboarding
  screen, consent dialog or startup interruption. Saved choices, including
  an explicit off, persist. Under the switch, Settings explains in three
  paragraphs that VoxTacta learns from the words and expressions used, to
  help the person write faster, and only when they press **Read aloud**;
  that the data stays only on the device, is neither sent to external
  servers nor included in VoxTacta backups, and that the stored statistics
  could allow even whole sentences to be reconstructed; and that learning
  can be turned off at any time while the data already learned stays on
  the device until the person decides to clear it. The Italian text is the
  PO-approved copy. The other languages translate it and name the button
  by its label in that language.

### D14: Presentation

- **Status:** Approved. **Authority:** PO DSF; revised by PO DSF.1 on
  2026-12-11.
- **Contract:**
  - Portrait, landscape and resizable tablet windows.
  - Light and dark appearances; the system appearance is followed by default.
  - Apple system typography with Dynamic Type.
  - Every cell of a grid stays visible within the available content area, in
    portrait, in landscape and in supported multitasking windows.
    Communication grids never scroll, horizontally or vertically. No cell is
    off-screen, overlapping, hidden or reordered automatically.
  - Fixed row and column coordinates; empty cells are preserved. Rows and
    columns are configured independently, each from 1 to 6 (D2), with no
    device-specific restriction on grid dimensions.
  - Cell dimensions adapt to the actual available space. A cell of 72 × 72 pt
    is an accessibility recommendation, not a constraint: smaller cells on
    smaller devices or in narrow windows are accepted. Grid creators are
    responsible for choosing dimensions suitable for their users and devices.
  - A spacing of 8 pt between cells is the target, kept wherever feasible.
  - Resizing never changes the saved grid configuration.
  - Card label typography adapts to the actual cell dimensions: larger cells
    get visibly larger text, and the size is derived from the cell, taking
    the image, padding and label area into account. Dynamic Type is respected
    wherever the space permits; when necessary, text is fitted without
    growing cells beyond the grid bounds.
  - Multiline labels and long words are supported. Equivalent cards prefer
    consistent typography, but one unusually long label does not shrink every
    label.
  - Labels keep their original content and their full accessible names. No
    text overflow, overlapping content or accidental clipping; no arbitrary
    label limit or destructive truncation.
  - The image sits above the label; a text-only card centers its text.
  - System typography and semantic design tokens; a text contrast target of at
    least 4.5:1 in both appearances.
  - Reduce Motion is respected.
- **Superseded by PO DSF.1:** "scroll along the required axes when the area is
  too small"; "allow cell growth for larger text rather than arbitrary font
  reduction"; the 72 × 72 pt cell as a minimum; the grid-wide label shrinking
  and the two consequences that the DSF amendment left to confirm.
- **Open:**
  - per-card colors; an in-app text size setting; behavior with Increase
    Contrast and Bold Text beyond the system defaults;
  - labels that cannot remain readable in their cell, for example a very long
    word in a small cell or narrow window: the grid shrinks them as far as
    needed to keep them whole and inside the cell, with no minimum readable
    size. Whether to set such a minimum, and what to do below it, is a PO
    decision ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#limits-and-evidence));
  - how the editor tells grid creators about cells smaller than recommended
    or labels that cannot stay readable (M3; not implemented).
- Rules, tokens and measured contrast:
  [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

### D15: Images

- **Status:** Approved for M4A by PO M4A.
- Every card has a required spoken label and may have one image. Add,
  replace or remove it in the card editor. The PO card editor update
  supersedes the M4A source choice. Adding and replacing open Photos
  on iPad or the system image selector on Android without broad library access. No camera, search, catalog or
  generation.
- Show the image above the label and preserve the complete spoken label,
  fixed coordinates and text-only behavior. Missing images must leave the
  card usable. Editor, Home and communication use the same local asset.
- Keep a private offline copy, oriented, proportional, with transparency
  preserved and long edge at most 1600 pixels. Discard original metadata.
  Only system providers may need connectivity to retrieve a selection.

### D16: Backup and restore

- **Approved by PO B1–B2, 2026-12-16.** From Settings, create one
  unencrypted [.voxtacta file](DATA_MODEL.md#portable-backup-format-1) containing
  the committed grids, cards, positions, library settings and referenced images.
  The P3 preference and learned counts stay on the tablet across restore.
  Show a privacy warning, counts and the last confirmed export on this device.
- Use the system picker for local and external storage and available providers
  such as Google Drive. The provider handles any account or network access.
  An export does not establish cloud synchronization.
- Support both directions between iPad and Android tablets. Validate privately,
  preview the creation date and both sets of counts, then require explicit
  consent to replace the entire library. Keep the previous document and
  its images under the ordinary recovery rules. Preserve D12 preferences.
- No merge, single-grid sharing, encryption, automatic export or reminders.
  The local damaged-file recovery action in D11 remains separate.

### D17: Native code and integration configuration

- **Status:** Approved for implementation tasks, not for documentation tasks.
  **Authority:** PO 00D.1; PO M1 for VoxSpeech and the iOS configuration.
- **Contract:** the first-party native modules VoxSpeech and VoxStorage
  ([ADR-0004](adr/0004-first-party-native-modules.md)) and the integration
  configuration they require, such as the Codegen configuration and their
  membership in the native project.
- **Done:** VoxSpeech, its Codegen configuration and its membership in the
  native project, the Italian localization of the iOS project (D13) and the
  removal of the template's empty `NSLocationWhenInUseUsageDescription` (no
  location API is used) under PO M1; the removal of the starter dependency
  `@react-native/new-app-screen` under PO DSF.1.
- **Done in M2A (PO M2A):** VoxStorage, its Codegen configuration and its
  membership in the native project and the unit test target
  ([ARCHITECTURE.md](ARCHITECTURE.md#voxstorage-implemented-in-m2a)).
- **Current integration:** Both platforms implement the same Codegen specifications. VoxStorage also imports and normalizes images.
  The app declares all five languages and supplies the primary device
  language at launch. VoxSpeech supports voice discovery, status, silent
  preparation, previews and communication (D12, D13, D15).

### D18: Data limits

- **Status:** Partly approved. **Authority:** PO 00D.1 for the principle; PO
  M2A for establishing and documenting the text and storage limits.
- **Contract:** reasonable technical limits only; no commercial restrictions
  and no limit on the number of grids.
- **M2A values:** grid names up to 100 and card labels up to 500 Unicode code
  points, after trimming; grids of 1 to 6 rows and columns (D2); a document of
  at most 16 MiB of UTF-8. Their rationale is in
  [DATA_MODEL.md](DATA_MODEL.md#limits). The 120-second speech ceiling (D6)
  stays: a 500-character label is spoken well within it.
- **M4A:** PO M4A sets the normalized edge at 1600 pixels maximum. Technical
  input and encoding limits are in [DATA_MODEL.md](DATA_MODEL.md#images).
- **Open:** total storage.

### D19: Device backups and cloud

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** normal OS-managed iPad backups, including iCloud, are
  allowed for the library. P3 excludes its separate directory on iPad and
  uses the no-backup directory on Android. The Android
  project retains its existing `allowBackup="false"` setting. Do not rely on
  device transfer or a cloud backup to recover an Android library. There is no VoxTacta
  cloud synchronization and no authentication.
- **Open:** none.
