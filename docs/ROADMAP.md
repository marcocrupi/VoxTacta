# Roadmap

The ordered milestones to the MVP, the open decisions each one needs, and the
evidence that accepts it. Product scope and decisions are in
[PRODUCT.md](PRODUCT.md); verification identifiers (V-…) are defined in
[INVARIANTS.md](INVARIANTS.md#required-verification).

**Status:** the following are Approved (PO 00D.1): a Design System Foundation
before M1, physical iPad evidence for native speech and assistive behavior, and
rigorous recovery qualification for persistence. PO DSF approved the order in
which open decisions are needed (DSF: D14; M1: D9, D13 and the follow-ups of
D6, D7 and D17; M2: D4 and D5) and Switch Control in the physical gate of M1.
Milestone contents and the other gates are Recommended. Each milestone starts
only with its own PO task contract, which can refine its scope and gates. The
DSF is implemented and visually approved by the PO. M1 is implemented,
reviewed and committed, and awaits its physical iPad qualification. PO M2A
authorized persistence and basic editing before that qualification, without
waiving it. M2A.2 was independently approved with notes and committed.
M4A was independently approved with notes and committed. The revised M3A
interaction awaits independent review. M1, M2A, M4A and M3A physical gates
remain mandatory and NOT_RUN.

## Rules for every milestone

- The commit gates in [AGENTS.md](../AGENTS.md) apply to every milestone and
  are not repeated below.
- Physical iPad evidence records the device model and the iPadOS version.
- The open decisions listed for a milestone are resolved by the PO before the
  milestone is accepted. Its task contract may require them before work
  starts.
- A milestone leaves the app usable and keeps every earlier verification
  passing.
- An independent review is recommended for M1, M2A and M4A (native code and
  data safety). It runs only when the PO authorizes it.
- PO M2A allowed M2A to start before the physical qualification of M1. That
  qualification remains a gate: M1 and M2A are accepted only with their
  physical evidence.

## Sequence

| Milestone                     | Depends on                     | Open decisions to resolve                               |
| ----------------------------- | ------------------------------ | ------------------------------------------------------- |
| DSF: Design System Foundation | PO approval of these documents | D14 (approved; revised by PO DSF.1)                     |
| M1: Communication slice       | DSF                            | D9, D13; follow-ups of D6, D7, D17 (all decided, PO M1) |
| M2A: Library and editor       | M1 implemented (PO M2A)        | D3, D4, D5, D8, D10, D11, D18 (decided, PO M2A)         |
| M4A: Card images              | M2A.2 (PO M4A)                 | D15 and D18 image limits decided for this scope          |
| M3A: Card positions           | M4A                            | D1 and D11 for moves and insertion (PO reorder update)  |
| M3: Editing                   | M3A                            | Follow-ups of D2, D3, D8 and D11                        |
| M5: Settings                  | M2A, after images              | D12                                                     |
| M6: Qualification             | M1 to M5                       | Assistive technology and device matrix                  |

After M6 the MVP is complete. Backup and restore (D16) follow the MVP, after a
dedicated exploration phase. Open questions not listed in this table are not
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

- Communication screen built on the `ui` grid. The demonstration grid, its
  synthetic fixtures and its temporary layout controls stay (PO M1 replaced
  the earlier plan to remove `src/app/demo/`); the composition root connects
  them to real speech. Nothing is stored, and it is not the D10 starter
  content.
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
- An independent review of the candidate (a later gate).
- Physical iPad (a later gate): V-N1, V-N3, V-N4 and the editing
  accessibility, by the procedure in
  [TESTING.md](TESTING.md#physical-ipad-qualification-m2a).

## M4A: Card images

Goal: cards show local images.

PO M4A on 2026-12-15 moves this scope ahead of M3. Add, replace or remove
optional images in the existing editor. Use Photos through
VoxStorage, normalize and store them offline, display them in cards and
previews, handle missing assets and collect orphans. No advanced editing,
camera, search, catalog, generation, backup or migration.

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

The PO reorder update authorizes explicit moves and atomic insertion in
one grid, by drag with a live preview or by tapping a destination. Sposta
preselects the card for immediate dragging or destination taps.
Keep the saved dimensions and all card attributes. Require V-D2,
the existing commit and recovery checks, host gates, Debug build and iPad
simulator examples with images. Independent review and [physical and
assistive qualification](TESTING.md#physical-ipad-qualification-m3a) remain
separate. No resizing or cross-grid moves.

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

Goal: the settings approved under D12 and D14.

Scope: the settings screen; settings stored in the library document. If schema
v1 is frozen by then, the change needs a new version and a migration.

Acceptance: Jest for the settings logic; V-R8 if the schema changes; physical
iPad speech with each voice option that D12 approves.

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
