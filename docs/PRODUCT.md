# Product

What VoxTacta does, what the MVP includes and the status of every product
decision. Stack, privacy, platform and process rules are in
[AGENTS.md](../AGENTS.md) and are not repeated here. Code organization, stored
data, invariants and delivery order are in [ARCHITECTURE.md](ARCHITECTURE.md),
[DATA_MODEL.md](DATA_MODEL.md), [INVARIANTS.md](INVARIANTS.md) and
[ROADMAP.md](ROADMAP.md).

Implemented: the Design System Foundation and the M1 communication core. The
app shows a temporary demonstration grid ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md))
whose cards speak their labels offline in Italian (D5 to D7, D9). Persistence
and editing do not exist yet.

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

Recommendations attached to open decisions come from the Phase 00D exploration.
They are not approved.

## What VoxTacta does

A person communicates by selecting cards arranged in grids. VoxTacta speaks the
selected card's label with a voice on the device, without a network
connection. Grids and cards are created and changed in the app.

## MVP scope

The MVP is complete when milestone M6 in [ROADMAP.md](ROADMAP.md) is accepted.
Its scope is the planned feature list of AGENTS.md without backup, which PO
00D.1 moved after the MVP, shaped by the approved decisions below.

### Included

| Capability                                                          | Decisions         | Authority               |
| ------------------------------------------------------------------- | ----------------- | ----------------------- |
| Multiple customizable grids with fixed cell positions               | D1, D2, D3        | AGENTS.md, PO 00D.1/DSF |
| Letter, word and phrase cards with local images                     | D4, D15 (details) | AGENTS.md               |
| Offline speech of the selected card's label, in Italian             | D5, D6, D7, D9    | AGENTS.md, PO 00D.1, M1 |
| An editable Italian starter grid at first launch                    | D10               | PO 00D.1                |
| Local persistence with recovery                                     | D11, D18, D19     | PO 00D.1                |
| Confirmed destructive deletions; truthful reporting of failed saves | D11               | PO 00D.1                |
| Separate communication, editing and settings features               | D8, D12           | PO 00D.1 (architecture) |
| Presentation: appearance, typography, grid layout                   | D14               | PO DSF, PO DSF.1        |

### Outside the MVP (Approved)

- Manual backup and restore come after the MVP (D16).
- Speech while the app is in the background is not required (D7).
- There is no speech queue (D6).
- There is no stop control in M1 (D6), and no in-app hold or dwell delay (D9).
- There is no VoxTacta cloud synchronization, account or authentication
  (AGENTS.md, D19).
- Android and smartphones are out of scope (AGENTS.md).

### Not decided

Everything marked Open below, for example moving between grids, links from
cards to other grids, grid pages, spoken text that differs from the label, a
choice of voice and Personal Voice. None of it is implemented unless the
PO approves it.

## Decision register

| ID  | Topic                                     | Status                         |
| --- | ----------------------------------------- | ------------------------------ |
| D1  | Cell layout                               | Approved                       |
| D2  | Grid dimensions                           | Approved                       |
| D3  | Moving between grids                      | Partly approved                |
| D4  | Card kinds                                | Open                           |
| D5  | Spoken text                               | Partly approved (PO M1)        |
| D6  | Speech concurrency                        | Approved (PO M1, PO M1.1)      |
| D7  | Audio                                     | Approved (completed by PO M1)  |
| D8  | Entering editing                          | Open                           |
| D9  | Activation and feedback                   | Approved (PO M1, PO M1.1)      |
| D10 | First-launch content                      | Approved                       |
| D11 | Deletions and save failures               | Approved                       |
| D12 | Voice                                     | Open; M1 rule by PO M1.1       |
| D13 | Interface language                        | Approved (PO M1, PO M1.1)      |
| D14 | Presentation                              | Approved (revised by PO DSF.1) |
| D15 | Images                                    | Open                           |
| D16 | Backup and restore                        | Partly approved                |
| D17 | Native code and integration configuration | Approved; VoxSpeech done in M1 |
| D18 | Data limits                               | Partly approved                |
| D19 | Device backups and cloud                  | Approved                       |

Approved decisions can still have open follow-up questions, listed with each
decision. A follow-up is open until the PO decides it. Open decisions and
follow-ups have no authority yet: only the PO can decide them.

### D1: Cell layout

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** each card occupies a fixed cell coordinate. Relative positions
  and empty cells are preserved when the orientation or the window size
  changes. Nothing is reordered automatically.
- **Open:** what happens when a grid is full (grid pages are not approved);
  moving a card onto an occupied cell (swap or refuse).

### D2: Grid dimensions

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** the number of rows and the number of columns are configured
  independently, each from 1 to 6.
- **Open:** the dimensions of a new grid; resizing a grid when cards lie
  outside the new bounds (refuse, explicit relocation or confirmed deletion;
  never a silent removal, see D11).

### D3: Moving between grids

- **Status:** Partly approved. **Authority:** AGENTS.md; PO DSF.
- **Contract:** multiple customizable grids are an MVP requirement.
- **Open:** navigation between grids: how the user moves between grids while
  communicating; whether a library may have no grid; the order of the grid
  list; cards that open other grids.
- **Recommendation:** no cards that open other grids in the MVP.

### D4: Card kinds

- **Status:** Open. AGENTS.md plans letter, word and phrase cards.
- **Open:** whether the kind is descriptive only or changes behavior or
  appearance. The data model gets a kind field only if the kind has a defined
  behavior.

### D5: Spoken text

- **Status:** Partly approved. **Authority:** AGENTS.md, PO M1.
- **Contract:** the app speaks the card's original label, exactly as shown,
  with an offline Italian voice.
- **Open:** whether a later version lets a card have spoken text that differs
  from its visible label, to be decided for M2 (PO M1.1). M1 speaks the
  original label.
- **Recommendation:** speak exactly the label; no separate field.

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
  - There is no stop control in M1 (PO M1).
  - Speech that started always ends, also when the device does not report its
    end (PO M1.1): the app ends it when the device is seen paused, or no
    longer speaking it, for a short grace, or when it still speaks it 120
    seconds after its start (an emergency ceiling for M1 labels, to be
    revisited with D18 in M2). Such an end is never reported as completed
    and never replayed; the audio is released and the card can be activated
    again. A pause ends as an interruption; any other such end shows the
    generic error message.
- **Open:** a stop control after M1; whether entering editing stops speech.
- Technical definitions: [INVARIANTS.md](INVARIANTS.md#speech-s).

### D7: Audio

- **Status:** Approved. **Authority:** PO 00D.1, completed by PO M1.
- **Contract:**
  - Speech uses an offline Italian voice. It is audible when the device is in
    silent mode and follows the system volume.
  - Other audio is ducked temporarily while VoxTacta speaks; afterwards the
    app releases its audio resources so the other audio returns (PO M1).
  - System interruptions are respected. Speech in the background is not
    required.
  - Without a suitable local Italian voice, the app shows a comprehensible
    Italian error. There is no automatic fallback to another language or to a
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

- **Status:** Open.
- **Open:** how the user enters and leaves editing, and how accidental entry is
  prevented: a plain visible control, a control with confirmation, or reliance
  on iPadOS Guided Access. Whether anything is spoken while editing.

### D9: Activation and feedback

- **Status:** Approved. **Authority:** PO M1, PO M1.1.
- **Contract:**
  - A card activates on a completed press (on release), never on touch-down.
    There is no long-press action and no dwell activation.
  - Pressed and speaking feedback never change the cell's geometry.
  - The speaking feedback follows the speech the device reports (its start
    and end), never the mere acceptance of a request.
  - M1 keeps its speaking colors, its three error messages and its error
    notice, which can make the grid smaller while it is shown (PO M1.1;
    [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#speech-error-notice)).
- **Open:** none for M1.
- **Recommendation:** users who need a hold duration or to ignore repeated
  touches use iPadOS Touch Accommodations; no in-app delay.

### D10: First-launch content

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** at first launch the app provides an editable Italian starter
  grid.
- **First launch** needs positive evidence that no data exists: both
  documents missing and no image asset stored. Missing documents next to
  existing image assets, or an unknown state, are an anomaly, not a first
  launch: the assets are kept and nothing is initialized or collected
  automatically (PO DSF; [DATA_MODEL.md](DATA_MODEL.md#reading)).
- **Open:** its vocabulary, dimensions and images, and who writes and approves
  them; whether the starter grid can be recreated later.

### D11: Deletions and save failures

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** destructive deletions are confirmed. A failed save never
  silently loses data and never appears successful.
- **Open:** undo; which actions besides deleting a grid or a card count as
  destructive (for example removing or replacing a card's image); the
  wording of errors; what the user sees and can do when stored data cannot be
  loaded ([DATA_MODEL.md](DATA_MODEL.md#reading)).

### D12: Voice

- **Status:** Open; the M1 rule is approved. **Authority:** PO M1.1 for the
  M1 rule.
- **Open:** the system's default Italian voice or a choice; one voice or one
  per grid; speech rate. Customization belongs to M5 (PO M1.1). Personal
  Voice (iPadOS 17 and later) is not approved.
- **M1 rule (PO M1.1):** the voice that the system proposes for `it-IT`, if it
  is eligible; otherwise an installed eligible voice of `it-IT`, chosen
  deterministically (the highest quality, then the identifier). Eligible: its
  language is exactly `it-IT`, and, where iPadOS reports voice traits, it is
  neither a Personal Voice nor a novelty voice. No voice of another language
  or region and no remote voice. Default rate.
- **Unverified:** the iOS 27.0 SDK documents that the proposed voice is an
  enhanced voice when one is available, otherwise a default one; it does not
  say that it is the voice chosen in Spoken Content, nor that a listed voice
  is fully on the device. The physical qualification records the voice used
  and tests it offline ([TESTING.md](TESTING.md#physical-ipad-qualification-m1)).

### D13: Interface language

- **Status:** Approved. **Authority:** PO M1; PO M1.1 for the native
  localization and the language of card labels.
- **Contract:** the interface is Italian. Its strings are in a
  translation-ready catalog without additional libraries
  ([ARCHITECTURE.md](ARCHITECTURE.md#interface-strings)). Card labels are user
  content and are never translated. The iOS project declares Italian as its
  development region and only localization (PO M1.1). Card labels are
  Italian: VoiceOver reads them in Italian whatever the device language
  (`accessibilityLanguage` `it-IT`, PO M1.1).
- **Open:** whether and when other interface languages are added.

### D14: Presentation

- **Status:** Approved. **Authority:** PO DSF; revised by PO DSF.1 on
  2026-12-11.
- **Contract:**
  - Portrait, landscape and supported iPad multitasking windows.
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

- **Status:** Open.
- **Open:** whether a card's image is optional; image-only cards (speech needs a
  label); maximum pixel size; removing metadata such as location; image sources
  (photo library, files, camera).
- **Recommendation:** remove metadata; keep the label required.

### D16: Backup and restore

- **Status:** Partly approved. **Authority:** AGENTS.md: optional,
  user-initiated backup through OS file providers, such as Google Drive through
  Files, with provider sign-in outside VoxTacta. PO 00D.1: manual backup and
  restore come after the MVP.
- **Open:** format, restore policy (replace or merge) and scope. A dedicated
  exploration phase precedes any work.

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
- **Open:** VoxStorage, to be done by the milestone that needs it (M2).

### D18: Data limits

- **Status:** Partly approved: the principle is approved, the values are open.
  **Authority:** PO 00D.1.
- **Contract:** reasonable technical limits only; no commercial restrictions.
- **Open:** the exact limits: label and grid name length, number of grids,
  image pixel size and file size, total storage. The 120-second ceiling of
  speech (D6, PO M1.1) is revisited with the label length in M2.

### D19: Device backups and cloud

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** normal OS-managed device backups, including iCloud, are
  allowed; VoxTacta does not exclude its data from them. There is no VoxTacta
  cloud synchronization and no authentication.
- **Open:** none.
