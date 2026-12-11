# Product

What VoxTacta does, what the MVP includes and the status of every product
decision. Stack, privacy, platform and process rules are in
[AGENTS.md](../AGENTS.md) and are not repeated here. Code organization, stored
data, invariants and delivery order are in [ARCHITECTURE.md](ARCHITECTURE.md),
[DATA_MODEL.md](DATA_MODEL.md), [INVARIANTS.md](INVARIANTS.md) and
[ROADMAP.md](ROADMAP.md).

Only the Design System Foundation is implemented: the app shows a temporary
demonstration grid ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)). Speech, persistence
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
| Offline speech of the selected card's label, in Italian             | D5, D6, D7        | AGENTS.md, PO 00D.1     |
| An editable Italian starter grid at first launch                    | D10               | PO 00D.1                |
| Local persistence with recovery                                     | D11, D18, D19     | PO 00D.1                |
| Confirmed destructive deletions; truthful reporting of failed saves | D11               | PO 00D.1                |
| Separate communication, editing and settings features               | D8, D12           | PO 00D.1 (architecture) |
| Presentation: appearance, typography, grid layout                   | D14               | PO DSF, PO DSF.1        |

### Outside the MVP (Approved)

- Manual backup and restore come after the MVP (D16).
- Speech while the app is in the background is not required (D7).
- There is no speech queue (D6).
- There is no VoxTacta cloud synchronization, account or authentication
  (AGENTS.md, D19).
- Android and smartphones are out of scope (AGENTS.md).

### Not decided

Everything marked Open below, for example moving between grids, links from
cards to other grids, grid pages, in-app activation delays, spoken text that
differs from the label and Personal Voice. None of it is implemented unless the
PO approves it.

## Decision register

| ID  | Topic                                     | Status                                   |
| --- | ----------------------------------------- | ---------------------------------------- |
| D1  | Cell layout                               | Approved                                 |
| D2  | Grid dimensions                           | Approved                                 |
| D3  | Moving between grids                      | Partly approved                          |
| D4  | Card kinds                                | Open                                     |
| D5  | Spoken text                               | Open                                     |
| D6  | Speech concurrency                        | Approved                                 |
| D7  | Audio                                     | Approved                                 |
| D8  | Entering editing                          | Open                                     |
| D9  | Activation and feedback                   | Open                                     |
| D10 | First-launch content                      | Approved                                 |
| D11 | Deletions and save failures               | Approved                                 |
| D12 | Voice                                     | Open                                     |
| D13 | Interface language                        | Open                                     |
| D14 | Presentation                              | Approved (revised by PO DSF.1)           |
| D15 | Images                                    | Open                                     |
| D16 | Backup and restore                        | Partly approved                          |
| D17 | Native code and integration configuration | Approved for future implementation tasks |
| D18 | Data limits                               | Partly approved                          |
| D19 | Device backups and cloud                  | Approved                                 |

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

- **Status:** Open, within AGENTS.md: the app speaks the selected card's label.
- **Open:** whether a card may have spoken text that differs from its visible
  label.
- **Recommendation:** speak exactly the label; no separate field.

### D6: Speech concurrency

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:**
  - The latest distinct selection wins. There is no speech queue.
  - Activating the card that is speaking again is ignored.
  - Activating a different card interrupts the current speech and speaks the
    new card.
  - Once speech has completed, the same card can be spoken again.
  - A system interruption cancels speech, which is not replayed automatically.
  - An error never produces feedback that suggests success.
  - "The same card" means the same card identity: two cards with the same
    label are different cards (PO DSF).
- **Open:** a visible stop control; whether entering editing stops speech; how
  the speaking card is indicated (D9).
- Technical definitions: [INVARIANTS.md](INVARIANTS.md#speech-s).

### D7: Audio

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** speech uses an offline Italian voice. It is audible when the
  device is in silent mode and follows the system volume. Other audio is
  ducked temporarily where appropriate. System interruptions are respected.
  Speech in the background is not required. Coexistence with VoiceOver and the
  actual audio behavior must be verified on a physical iPad.
- **Open:** what "where appropriate" covers (when to duck, mix or neither); what
  happens when the device has no offline Italian voice (an error, never false
  success, per D6); how VoiceOver and VoxTacta speech coexist, to be
  established on a device.
- Recommended audio configuration (Unverified):
  [ARCHITECTURE.md](ARCHITECTURE.md#speech-audio).

### D8: Entering editing

- **Status:** Open.
- **Open:** how the user enters and leaves editing, and how accidental entry is
  prevented: a plain visible control, a control with confirmation, or reliance
  on iPadOS Guided Access. Whether anything is spoken while editing.

### D9: Activation and feedback

- **Status:** Open.
- **Open:** when a card activates; whether VoxTacta adds its own hold or dwell
  delay; how the speaking card is shown.
- **Recommendation:** activate on release. Users who need it use iPadOS Touch
  Accommodations (hold duration, ignore repeat); no in-app delay.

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

- **Status:** Open.
- **Open:** the system's default Italian voice or a choice; one voice or one
  per grid; speech rate. Personal Voice (iPadOS 17 and later) is not approved.

### D13: Interface language

- **Status:** Open.
- **Open:** Italian only, or the device language with Italian as the only
  catalog. Card labels are user content and are never translated. Declaring
  the Italian localization in the iOS project depends on this decision and
  needs authorization (D17).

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

- **Status:** Approved for future implementation tasks, not for documentation
  tasks. **Authority:** PO 00D.1.
- **Contract:** the first-party native modules VoxSpeech and VoxStorage
  ([ADR-0004](adr/0004-first-party-native-modules.md)) and the integration
  configuration they require, such as the Codegen configuration and their
  membership in the native project.
- **Open:** not covered by this approval, and to be authorized by the task that
  needs them: declaring the Italian localization in the iOS project (D13);
  removing the template's empty `NSLocationWhenInUseUsageDescription`. The
  starter dependency `@react-native/new-app-screen` was removed under PO
  DSF.1.

### D18: Data limits

- **Status:** Partly approved: the principle is approved, the values are open.
  **Authority:** PO 00D.1.
- **Contract:** reasonable technical limits only; no commercial restrictions.
- **Open:** the exact limits: label and grid name length, number of grids,
  image pixel size and file size, total storage.

### D19: Device backups and cloud

- **Status:** Approved. **Authority:** PO 00D.1.
- **Contract:** normal OS-managed device backups, including iCloud, are
  allowed; VoxTacta does not exclude its data from them. There is no VoxTacta
  cloud synchronization and no authentication.
- **Open:** none.
