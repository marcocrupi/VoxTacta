# Roadmap

[Product decisions](PRODUCT.md) define the MVP. This roadmap separates
what is in the app from the [verification](INVARIANTS.md#required-verification)
needed to accept each milestone. The scope descriptions below record each
milestone at delivery. Later milestones can supersede earlier behavior.

## Current status

| Area | Implemented | Remaining work |
| --- | --- | --- |
| [Foundation](#dsf-design-system-foundation) | Shared controls and adaptive grids. PO visual approval recorded. | Keep these behaviors under regression tests. |
| [Communication](#m1-communication-slice) | Offline card speech and interruption handling. | Verify audio, input and assistive behavior on iPad. |
| [Library and editor](#m2a-persistent-grid-library-and-basic-editor) | Local grids, editing and recovery through M2A.2. | Verify storage, recovery and editing on iPad. |
| [Images](#m4a-card-images) | Optional Photos images, offline copies and cleanup. | Check real imports, assistive use and file retention on iPad. |
| [Card positions](#m3a-move-and-reorder-cards) | Tap or drag to move a card or insert it at an occupied cell. | Review the revised interaction and verify on iPad. |
| [Keyboard and settings](#m5-settings) | Start screen, spoken letters and messages, five languages, named voices and previews. | Verify the current voice controls, offline audio and assistive input on iPad. |
| [Backup and restore](#b1b2-manual-backup-and-restore) | Manual portable file and full replacement. | Independent review and device qualification. |

The Android tablet port shares these workflows and adds Kotlin speech and
storage modules. [Android checks](TESTING.md#android-tablets) cover standalone
Release on tablet emulators. Physical Android checks and distribution remain
separate. Historical platform exclusions below describe earlier milestones.

[Further editing](#m3-editing) needs separate decisions. [Final
qualification](#m6-qualification) is open. PO B1–B2 brought D16 forward
before M6. All prior physical gates remain open.

**Authority.** PO 00D.1 approved the foundation before M1, physical iPad
evidence for native speech and assistive behavior, and rigorous persistence
recovery checks. PO DSF approved the decision order (D14 for DSF, D9, D13
and the D6, D7 and D17 follow-ups for M1, D4 and D5 for M2) and Switch
Control in the M1 physical gate. PO M2A allowed implementation to continue
while M1 device checks remain open. The physical gates for M1, M2A, M4A
and M3A remain mandatory and NOT_RUN. Other milestone contents and gates
are Recommended unless approved in a PO task contract. Each milestone
requires its own PO task contract before work starts.

## Rules for every milestone

- The commit gates in [AGENTS.md](../AGENTS.md) apply to every milestone and
  are not repeated below.
- Physical iPad evidence records the device model and the iPadOS version.
- The open decisions listed for a milestone are resolved by the PO before the
  milestone is accepted. Its task contract may require them before work
  starts.
- A milestone leaves the app usable and keeps every earlier verification
  passing.
- Independent review is recommended for M1, M2A and M4A because of native
  code and data safety. It requires PO authorization and covers only
  the candidate examined.
- M1 and M2A still require physical evidence for acceptance.

## Sequence

| Milestone                     | Depends on                     | Decisions and follow-ups                                |
| ----------------------------- | ------------------------------ | ------------------------------------------------------- |
| DSF: Design System Foundation | PO approval of these documents | D14 (approved; revised by PO DSF.1)                     |
| M1: Communication slice       | DSF                            | D9, D13; follow-ups of D6, D7, D17 (all decided, PO M1) |
| M2A: Library and editor       | M1 implemented (PO M2A)        | D3, D4, D5, D8, D10, D11, D18 (decided, PO M2A)         |
| M4A: Card images              | M2A.2 (PO M4A)                 | D15 and D18 image limits decided for this scope          |
| M3A: Card positions           | M4A                            | D1 and D11 for moves and insertion (PO reorder update)  |
| M5: Keyboard and settings     | M2A, after images              | D12 and D13 decided, including named voices             |
| M3: Further editing           | M3A                            | Follow-ups of D2, D3, D8 and D11                        |
| B1–B2: Backup and restore     | M5 and Android tablet support  | D16 approved before M6                                 |
| M6: Qualification             | M1 to M5 and B1–B2             | Assistive technology and device matrix                  |

After M6 the MVP is complete. Open questions not listed in this table are not
needed for the MVP and stay open.

## DSF: Design System Foundation

Goal: shared visual and interaction foundations, so that features do not invent
their own styles.

**Status:** implemented on 2026-12-11 and refined the same day by DSF.1
(fit-to-screen grids, adaptive card typography, removal of the starter
dependency); visually approved by the PO. See
[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

Scope, as delivered under the PO DSF and PO DSF.1 contracts:

- `ui` tokens: color roles for both appearances with pressed and selected
  states, typography, spacing, radii and layout floors (D14). M1 added the
  speaking state (D9); focus relies on the system focus indicator, to be
  checked in M6.
- Pure grid geometry: cell frames for any grid from 1 × 1 to 6 × 6 that fill
  the given area, with fixed positions (D1), reporting when cells are below
  the recommended size. The grid never scrolls and every cell stays inside
  the area, however small (D14).
- Pure label sizing: labels sized from their cells, with a common size per
  group of equivalent cards and outliers that shrink on their own (D14,
  PO DSF.1).
- The primitives the PO listed: screen, text, button, communication card and
  the grid with fixed coordinates and adaptive labels.
- `@react-native/new-app-screen` removed from the dependencies (PO DSF.1).
- The starter screen replaced by a temporary demonstration grid with synthetic
  Italian content (`src/app/demo/`).
- The tokens' rationale and measured contrast recorded in DESIGN_SYSTEM.md.

Acceptance:

- V-UI1 to V-UI3 in Jest, with causal RED for geometry and components.
- V-UI4 on the simulator: portrait, landscape, light and dark, larger and the
  largest accessibility text sizes, and a narrow app window resized through
  the iPadOS window handle; screenshots under `.agent-artifacts/`.
- The AGENTS.md commit gates; native configuration unchanged; no dependency
  change other than the removal of `@react-native/new-app-screen`.
- PO visual approval. No physical iPad evidence is required.

## M1: Communication slice

Goal: a person taps a card and hears its label.

**Status:** implemented on 2026-12-11 under the PO M1 contract and reviewed
independently (approved with notes); hardened on 2026-12-12 under the PO M1.1
contract (the end of speech whose end the device does not report, the
cleanup after system deactivations and across module instances, diagnostics,
the voice rule and the Italian language of card labels for VoiceOver). The
focused re-review of M1.1 approved it with notes; it is committed (`4697761`).
Physical qualification remains mandatory on the integrated application.
Image-specific physical checks remain pending under M4A.

Scope, as approved by the PO M1 contract:

- M1 used the shared `ui` grid with synthetic fixtures and layout controls
  in `src/app/demo/`. It had real speech but no persistence. M2A removed
  this demo and introduced the editable D10 starter.
- i18n catalog for the strings that M1 shows (D13).
- VoxSpeech, `Speaker` and the speech controller with the D6 policy; audio
  behavior per D7; activation and feedback per D9.
- Italian native localization; removal of the unused empty
  `NSLocationWhenInUseUsageDescription` (D17).

Acceptance:

- V-S1, V-S2 in Jest and V-S3 in XCTest, with causal RED, including the
  M1.1 cases; V-S4 on the simulator. Component tests: one activation makes one speech request; each
  card has the button role and its label as accessible name; the DSF anchors
  (geometry, typography, appearance, contrast, accessibility) still pass.
- An independent review of the candidate (done for M1, and a focused
  re-review of the M1.1 corrections, approved with notes).
- Physical iPad (a later M1 gate): V-P1; a card activated with VoiceOver and
  with Switch Control speaks its label; the offline Italian voice used on the
  test device is recorded; the DSF late-measurement behavior. Procedure:
  [TESTING.md](TESTING.md#physical-ipad-qualification-m1).
- `PrivacyInfo.xcprivacy` declares every required-reason API that the new
  native code uses. VoxSpeech uses none: no change was needed.

## M2A: Persistent grid library and basic editor

Goal: the library survives relaunches, failures and crashes; the user
creates, opens, renames and deletes grids and adds, edits and deletes text
cards; the first launch gives the starter grid.

**Status:** implemented on 2026-12-12 under the PO M2A contract,
committed through M2A.2 after focused re-review. Physical iPad qualification
remains pending. PO M2A replaced the earlier M2 (persistence) and took the
basic editing of M3 with it.

Scope, as approved by the PO M2A contract:

- `library`: types, limits (D18), validation, pure operations, starter grid
  (D10), load states, the store with its commit, reconciliation and recovery
  rules, `LibraryFiles` and its native adapter; schema v1
  ([DATA_MODEL.md](DATA_MODEL.md)).
- VoxStorage document functions (D17), with a Debug-only fault injection for
  V-N2.
- Home, "Le mie griglie" (D3); the editor of a grid's text cards at fixed
  cells; sheets to create and rename grids and to add and edit cards;
  confirmed deletions; save outcomes shown truthfully (D11); communication
  of any grid with a control back to Home that cancels speech (D8).
- Recovery screens: retry, confirmed restore from the recovery document, the
  newer-version screen.
- Removal of the demonstration grid and its format controls.
- Out of scope: images, image collection, backup, advanced settings, Android,
  resizing grids, moving or duplicating cards, links from cards to grids.

Acceptance:

- V-D1, V-D2 (as far as M2A's operations go) and V-R1 to V-R5 and V-R7, in
  Jest with causal RED; behavioral component tests of Home, the editor,
  navigation, save outcomes and speech cancellation; the M1 speech and DSF
  anchors still pass.
- VoxStorage XCTest; V-N1 and V-N2 on the simulator, with relaunches and
  controlled terminations around every commit boundary
  ([TESTING.md](TESTING.md#storage-evidence-m2a)); the fault injection absent
  from Release builds.
- Simulator screenshots of Home, the editor and communication in both
  orientations and both appearances.
- Independent review through M2A.2 completed with notes.
- Physical iPad (a later gate): V-N1, V-N3, V-N4 and the editing
  accessibility, by the procedure in
  [TESTING.md](TESTING.md#physical-ipad-qualification-m2a).

## M4A: Card images

Goal: cards show local images.

M4A was implemented ahead of M3 and independently approved with notes.
The editor opens Photos directly to add or replace an image. VoxStorage
normalizes the image and keeps an offline copy. Grids and previews use that
copy. Missing images leave labels usable. The store protects images referenced
by either document during cleanup. See [image storage](DATA_MODEL.md#images).

Acceptance:

- V-R6, V-R9 and V-R10. Host checks, native XCTest, Debug build and
  synthetic iPad simulator workflows in portrait and landscape.
- [Physical and assistive qualification](TESTING.md#physical-ipad-qualification-m4a)
  remains separate from simulator evidence.
- Physical iPad: HEIC and large photos; cancelled picker; an image is
  collected only after neither document references it. Check removal of
  source metadata and absence of a photo library permission prompt.
- `PrivacyInfo.xcprivacy` declares every required-reason API that the new
  native code uses.

## M3A: Move and reorder cards

The original M3A move and swap interaction was reviewed. The subsequent
PO reorder update replaced swaps with insertion. The editor now offers a
live drag preview and a tap alternative. Choosing Move also enables immediate
dragging of the selected card. The review of the original swap behavior
does not cover this revision.

The revised interaction must preserve dimensions and card attributes within
one grid. Acceptance includes V-D2, commit and recovery checks, host checks,
the Debug build, iPad simulator examples with images, independent review and
[physical and assistive qualification](TESTING.md#physical-ipad-qualification-m3a).

## M3: Editing

Further editing needs separate PO decisions and authorization.

Possible scope: resizing grids (D2) without silent removals;
the further editing decisions that the PO approves (for example reordering
grids, protection against accidental editing, D3 and D8 follow-ups).
Deletions stay confirmed and save failures reported (D11).

Acceptance:

- V-D2 in full. Component tests: deletions happen only after confirmation,
  and save failures are shown as failures. V-R tests still pass.
- Physical iPad: VoiceOver and Switch Control reach and operate the new
  editing controls; communication behaves as in M1.

## M5: Settings

M5 implemented the three-way Start screen, language and voice preferences,
alphabetical keyboards, spoken letters and explicit message reading
(D3, D5–D7, D10, D12–D14). M5.1 reserved space for feedback above the
keyboard and grid. The later voice controls let people preview and select
individual voices or choose Automatic. They supersede the gender and pitch
controls. Settings first appeared in v2. Named voices use [v3](DATA_MODEL.md#library-document-v3).

Acceptance requires Jest, V-R8 and physical iPad speech with each approved
voice option. See [keyboard, settings and voice checks](TESTING.md#start-and-keyboard-checks).
Device qualification remains open.

## B1–B2: Manual backup and restore

After a dedicated exploration, B1 adds Settings export through system file
providers. B2 adds validated, confirmed replacement including images and
preferences. [Cross-platform checks](TESTING.md#manual-backup-and-restore)
cover offline transfers. Local file checks do not qualify a cloud provider.
Review the exact candidate independently before relying on these changes.

## M6: Qualification

Goal: evidence that the MVP works on real devices with assistive technology.
No new features; defects go to corrective tasks.

Scope: the PO confirms the assistive technology and device matrix. Recommended
matrix: VoiceOver, Switch Control, Voice Control, Full Keyboard Access, larger
text, increased contrast and reduce motion; every orientation that D14
supports; the smallest and the largest supported iPad screens.

Acceptance:

- Physical iPad with a Release build: the confirmed matrix, then V-P1, V-N3
  and V-N4 again.
- PO acceptance of the MVP.
