# Data model and persistence

What VoxTacta stores, where, and how it is read, written, migrated and cleaned
up. The properties these mechanisms must guarantee are numbered in
[INVARIANTS.md](INVARIANTS.md) and are not repeated here. Status labels are
defined in [PRODUCT.md](PRODUCT.md#status-labels).

The library is one [versioned JSON document and separate immutable image
files](adr/0003-json-document-and-image-files.md). VoxTacta reads versions
1, 2 and 3. **New libraries and edits use v3.** Opening an older library
migrates it in memory. The next successful edit or settings change saves
v3 and keeps the original file as the local recovery copy. Older builds
cannot open v3. Restoring a recovery copy preserves its exact stored version.

The storage choice and persistence invariants are Approved (PO 00D.1).
PO DSF distinguished unknown state from absence and uncertain writes from
confirmed failures. M2A introduced the library, starter, limits and recovery.
M2A.1 and M2A.2 refined compatibility checks, draft retention and durability
confirmation. M4A added images within v1. M5 introduced global settings in
v2, followed by named voices in v3. See [storage evidence](TESTING.md#storage-evidence-m2a)
for the scope of the historical simulator results and [qualification
requirements](INVARIANTS.md#required-verification) for physical checks.

## Device keyboard layout (K1)

`VoxKeyboard/layout.txt` stores exactly `alphabetical` or `qwerty` in UTF-8.
VoxStorage bounds it to 32 bytes and replaces it atomically under Android
noBackupFilesDir or iOS Application Support in a backup-excluded directory.
Missing means Alphabetical. Invalid or unreadable data uses the same fallback
with a warning in Settings. Reading never rewrites the file. Only a
`written` result confirms a save. The file is independent of learned data,
library versions, recovery and .voxtacta backups.

## Welcome message dismissal

`VoxKeyboard/welcome.txt` sits beside the layout with the same bounds,
atomic replacement and backup exclusion. Dismissing the welcome message on
Start writes `1`. Only a confirmed missing file shows the message; any
stored text hides it, and an unreadable file or a failed read never shows
it. A save that is not confirmed brings the message back at the next launch.
It is device-only: not part of the library, learned data or backups.

## Library document v3

The current schema keeps grids and images unchanged. It requires
`schemaVersion: 3` and exactly four settings.

- `language` is one of `it`, `en`, `es`, `fr`, `de`.
- `voice` is `automatic`, `male`, `female` or `id:` followed by the opaque
  system identifier. An identifier is nonempty well-formed Unicode without
  leading or trailing whitespace or control characters. Its absence from
  this device's voice list does not invalidate a document. Legacy `male` and
  `female` values behave as `automatic` without rewriting either file on load.
- `lowerPitch` is a legacy boolean retained for v3 compatibility. Playback
  ignores it. New documents and explicit voice selections set it to false.
- `keyboardAudioEnabled` is a boolean, initially true.

The app saves one set of preferences for the entire library. Changing
language leaves the saved voice identifier and all grid text intact. A
temporary substitute never overwrites that identifier. Voice names, the list
of available voices, samples and keyboard messages stay out of the document.
Settings updates use the same queue as grid edits. Restoring a document also
restores its preferences, with the migration defaults below for older copies.

## Library document v2 (M5)

Version 2 stores `language`, `keyboardAudioEnabled` and a `voice` preset
(`automatic`, `male` or `female`). Each file is validated against its own
schema. The v1 → v2 step adds Italian, automatic voice selection and
spoken letters enabled. The v2 → v3 step retains those fields and adds
`lowerPitch: false`.

A full-size valid older file remains readable even when the new metadata
would exceed the 16 MiB write limit. Never trim data to make a write fit.
A version above 3 in either position blocks writes and restore.

## Library document v1

M2A introduced the grid, card and image fields below. Versions 2 and 3
keep these structures and add settings at the document root.

```ts
type GridId = string; // see Identifiers
type CardId = string;
type ImageId = string;

type LibraryDocumentV1 = {
  schemaVersion: 1;
  grids: GridV1[]; // array order is the grid list order: creation order (D3)
  images: ImageAssetV1[]; // each asset that the document references, once
};

type GridV1 = {
  id: GridId;
  name: string; // shown, not an identifier; duplicates allowed (D3); limits: D18
  rows: number; // integer, 1 to 6 (D2)
  columns: number; // integer, 1 to 6 (D2)
  cards: CardV1[]; // array order carries no meaning
};

type CardV1 = {
  id: CardId;
  label: string; // shown and spoken exactly (D4, D5); limits: D18
  row: number; // integer, 0 <= row < grid.rows (D1)
  column: number; // integer, 0 <= column < grid.columns (D1)
  imageId: ImageId | null; // null: the card has no image (D15)
};

type ImageAssetV1 = {
  id: ImageId;
  mediaType: 'image/jpeg' | 'image/png'; // D15
  width: number; // pixels, after normalization
  height: number;
};
```

- Cards store a row and a column, not a cell index (Approved, PO DSF). An
  index such as `row * columns + column` would move cards whenever the column
  count changed, which D1 forbids. An empty cell is a cell without a card;
  there are no placeholder entries.
- An image's file name is derived from its identifier and media type and is
  never stored, so paths cannot drift from identifiers (Approved, PO DSF).
- Version 1 has no settings field (Approved, PO DSF). Appearance and text
  size follow the system in all versions (D14).
- There is no card kind and no spoken-text field (D4, D5, PO M2A).
- Every field is required; there are no optional fields. `imageId` is `null`
  for a card without an image, never absent (DI-8). Unknown fields make a
  document `CORRUPT`, so that a document from a newer build is never
  rewritten without them.
- M4A keeps the existing v1 validation. A document includes exactly one
  entry per referenced image ID. Removing a card, image or grid drops an
  entry only on its last reference across all grids. This never removes the
  file. Adding an image needs no change to the card schema.
- Documents are serialized as compact JSON (`JSON.stringify`) in UTF-8,
  without a byte order mark.

### Identifiers

Random version 4 UUID strings in lower case, created with the object, never
changed and never reused (DI-1). M2A creates them with VoxStorage
(`NSUUID`), through a synchronous call; whether Hermes provides
`crypto.randomUUID` is not relied on. Validation accepts only lower-case
version 4 UUIDs.

### Schema versions

`schemaVersion` is an integer, starting at 1. A version is frozen once a build
that writes it is installed outside development devices; when that happens is
the PO's decision. After that, any change to the schema needs a new version
and a migration.

## Limits

D18 asks for reasonable technical limits and no commercial ones. PO M2A asked
M2A to establish and justify them. Validation enforces document limits
before publication (DI-9). M4A enforces new image limits on import.

| Limit           | Value                         | Rationale                                                                                                                                                                                     |
| --------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grid name       | 1 to 100 code points, trimmed | Far longer than any useful name; still fits the Home tile and the editor header without layout surprises. Blank names are refused.                                                            |
| Card label      | 1 to 500 code points, trimmed | Holds a long phrase or a short paragraph; spoken at the default rate it stays well within the 120-second speech ceiling (D6). Blank labels are refused.                                       |
| Rows, columns   | 1 to 6 each (D2)              | Approved by D2. A new grid starts with 2 rows and 3 columns (PO M2A).                                                                                                                         |
| Number of grids | none                          | D18: no commercial limit. Only the document size bounds it, at thousands of grids.                                                                                                            |
| Document        | 16 MiB of UTF-8               | Bounds the document and the time of one atomic write, far above any realistic library: a full 6 x 6 grid of 500-character labels takes under 100 KB even if every character needs 4 bytes. |
| Native read     | 64 MiB                        | VoxStorage refuses to read a larger file (`EFBIG`, unreadable). It only protects the app's memory; the document limit governs.                                                                |
| Images          | 1600 px long edge (D15, D18)  | See Images below for import limits.                                                                                                                                                                              |

- Text is trimmed of leading and trailing white space before it is checked
  and stored. A text that is empty after trimming, or made only of white
  space or invisible format characters (such as zero-width spaces), is blank.
- Lengths count Unicode code points, not UTF-16 units or bytes. A text with an
  unpaired surrogate is refused as malformed.
- Nothing is truncated: a text over its limit is refused with a message, and
  the draft stays in its sheet (D11).
- The editor shows text validation errors next to the field. Text limits are
  in `src/library/limits.ts`. Image limits are in `VoxStorageEngine.swift`.

## Storage location

On iPad the library uses Application Support. Android uses the same layout
under private `filesDir/VoxTacta/`.

```text
<Application Support>/VoxTacta/
  library.json                          current document
  library.recovery.json                 recovery document: the previous valid document
  library.damaged-<uuid>.json           a damaged current document, kept as evidence
  library.recovery.damaged-<uuid>.json  a damaged recovery document, kept as evidence
  .tmp-<uuid>                           a temporary file of an interrupted write
  images/<image id>.jpg                 immutable image assets, from M4A (.png for transparent images)
```

- JavaScript names a document by kind (`current` or `recovery`) and never
  sends paths: VoxStorage maps kinds to these names.
- Temporary files are written in the directory of their final file, under
  names that no document can reference.
- Evidence files are never read as documents, overwritten or deleted by
  VoxTacta (P-16). Removing them has no user interface in M2A.
- On iPad, Application Support is part of OS device backups, and VoxTacta does not set
  the exclude-from-backup flag on the library (D19). Whether a restored backup behaves as
  expected is Unverified.
- iPad files use the default data protection class and are created with owner-only
  permissions. VoxTacta has no background work (D7) that would need to read
  them while the device is locked; how a locked device affects reading is
  Unverified.

## Reading

### File states

Each document file is classified when it is read:

| File state            | Meaning                                                                                   |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `MISSING`             | The file does not exist.                                                                  |
| `UNREADABLE`          | A read, confirmation or safe version check could not complete. Compatibility is unknown.  |
| `CORRUPT`             | The file is malformed, lacks a version or fails validation after the compatibility check. |
| `UNSUPPORTED_VERSION` | `schemaVersion` is newer than this build knows.                                           |
| `VALID`               | Read, migrated if needed, and validated.                                                  |

How VoxStorage reports a read (M2A):

- Only "no such file" (`ENOENT`) is `MISSING`. Any other failure to open or
  read, a path that is not a regular file, a file over the read limit and a
  call that does not answer within 30 seconds are `UNREADABLE`, with the
  system error name as detail (P-8).
- For both files, check the top-level JSON version before enforcing the
  16 MiB document limit. Recognized newer integers are unsupported even
  with a byte order mark. The supported versions require the exact numeric
  tokens `1`, `2` and `3`.
  Unsafe integers, overflow, fractions and alternate spellings that parse
  as supported versions are `UNREADABLE`. A known file with a byte order mark or over
  16 MiB is corrupt.
- On invalid UTF-8, VoxStorage reports the actual byte count. The adapter
  treats sizes above 16 MiB or missing size information as `UNREADABLE`.
  Invalid UTF-8 within the limit and malformed small JSON remain corrupt.
- Version checks stop at 64 MiB, depth 128 or 2,000,000 container openings
  and commas outside strings. Exceeding a budget, duplicate top-level
  version keys or an oversized document without a reliable version yields
  `UNREADABLE`. No version comes from a nested key or text fragment.

### Stored data

When both documents are `MISSING`, the VoxTacta directory and its `images`
directory are listed too:

| Image store | Meaning                                                                          |
| ----------- | -------------------------------------------------------------------------------- |
| `EMPTY`     | The listing succeeded and found no image asset (leftover temporary files aside). |
| `ASSETS`    | The listing succeeded and found at least one image asset.                        |
| `UNKNOWN`   | The listing failed: whether assets exist is not known.                           |

`UNKNOWN` is never treated as `EMPTY` (P-8): a result that cannot establish
whether data exists is not evidence of absence.

- A missing VoxTacta directory, or a missing `images` directory, lists as
  empty. A directory that exists but cannot be listed, or a listing that does
  not answer within 30 seconds, is `UNKNOWN`.
- M2A counts as `ASSETS` any entry other than the `images` directory and
  leftover temporary files (`.tmp-` names), in either directory: an image, a
  preserved evidence file or a file VoxTacta does not know (P-9, PO M2A).
- Leftover temporary files alone count as no data: the starter grid is
  written next to them (resolves the open question of the Phase 00D.1
  design).

### Library states

The library state follows from the two files and, when both are missing, the
stored data. The first matching row applies.

| Current file          | Recovery file         | Stored data           | Library state       | Commits           | Image collection |
| --------------------- | --------------------- | --------------------- | ------------------- | ----------------- | ---------------- |
| `UNSUPPORTED_VERSION` | any                   | —                     | `UNSUPPORTED`       | no                | no               |
| any                   | `UNSUPPORTED_VERSION` | —                     | `UNSUPPORTED`       | no                | no               |
| `MISSING`             | `MISSING`             | `EMPTY`               | `MISSING`           | starter grid only | no               |
| `MISSING`             | `MISSING`             | `ASSETS` or `UNKNOWN` | `RECOVERY_REQUIRED` | no                | no               |
| `VALID`               | `VALID` or `MISSING`  | —                     | `READY`             | yes               | yes              |
| `VALID`               | `CORRUPT`             | —                     | `READY`             | yes               | no               |
| any other combination | —                     | —                     | `RECOVERY_REQUIRED` | no                | no               |

- `MISSING` is the first launch, which needs positive evidence that no data
  exists (Approved, PO DSF): the app commits the starter grid (D10). If that
  commit fails, the state stays `MISSING`, the failure is reported and the
  user can retry. If its outcome is unknown, see Commit protocol.
- Missing documents next to image assets or other stored data, or next to a
  store that cannot be listed, are an anomalous state, not a first launch
  (Approved, PO DSF). The data is preserved; neither the starter grid nor
  image collection runs automatically.
- `READY` with a corrupt recovery file: the next commit first keeps that
  file as evidence, then writes a valid recovery document. Collection waits
  for a later launch, when both files can be read.
- `RECOVERY_REQUIRED` covers either file unreadable, a corrupt current file, a missing
  current file next to a recovery file, and missing documents next to stored
  data or an unknown store. Nothing is written or deleted. The user is told,
  and any restore of the recovery document or new read attempt is an
  explicit user action (Recovery actions).
- `UNSUPPORTED` data is never modified or downgraded. The app says that a
  newer version of VoxTacta saved the grids and that nothing was changed.
- During `RECOVERY_REQUIRED` or `UNSUPPORTED`, saved grids and settings
  cannot be used. The keyboard remains available with the initial language,
  automatic voice selection and spoken letters off. Explicit reading is still
  available. This also applies while the library loads.

## Move and insertion preconditions (M3A)

A request identifies one grid and the original source card. The destination
is an integer row and column in that grid plus the expected card or explicit
`null` for an empty cell. For an occupied destination, also snapshot every
intermediate slot in row-major order, using explicit `null` for a hole.
Compare each expected card by ID, coordinates, label and image ID and
check all expected holes on the latest durable document. Reject mismatches
and same-cell requests without writing.

Only coordinates change. A move to an empty cell changes the source alone.
For insertion at an occupied cell, shift the destination and every slot
between it and the source one place toward the source. For example, moving
A to D in `[A, _, B, C, D]` yields `[_, B, C, D, A]`. The linear index is
temporary and uses this grid's column count. All other fields, array order,
dimensions, image references, manifest and files stay intact. The ordinary
commit and reconciliation rules below cover the entire operation. Neither
selection nor a pending command adds a stored field or file.

## Commit protocol

Implemented in M2A. Changes run one at a time from a single queue (P-4).

1. Apply the pure operation to the latest durable document `D`, giving `D′`.
   If the operation's preconditions fail, for example because the card no
   longer exists, reject the change; nothing is written.
2. Validate `D′` in full. If it is invalid, reject the change; nothing is
   written. If the serialized result
   matches the original stored text byte for byte, the change succeeds
   without writing. An older stored schema differs from a v3 serialization.
3. Write the original text of `D` as the recovery document, including its
   original schema version. Flush a temporary file and rename it atomically
   over `library.recovery.json`. Skip this step if the
   recovery file already holds `D`. If the recovery file is
   corrupt, it is first renamed to an evidence name (P-16); if that rename
   fails, the change is not saved.
4. Write `D′` the same way and atomically rename it over `library.json`.
5. After step 4 succeeds, publish `D′` as the durable state and report success.

Outcomes:

- **Confirmed failure** before the rename of step 4, when the native call
  reports that nothing was replaced: `D` stays durable and published, and the
  failure is reported (D11). The recovery file may already hold `D`, which is
  valid. The editor keeps the draft.
- **Unknown outcome** at any step, when a native call fails or times out in a
  way that leaves the result uncertain: an unknown outcome is not a confirmed
  failure (Approved, PO DSF). Nothing is published, the change is reported
  neither as saved nor as failed, and the store accepts no further change
  until it has reconciled the durable state (Reconciliation).

The first-launch commit writes the validated starter document as in step 4.
There is no previous document, so step 3 does not apply. An unknown outcome of
the first-launch commit is reconciled the same way: the starter document found
gives `READY`, both documents missing with no stored data give `MISSING`
again, anything else `RECOVERY_REQUIRED`. The recovery document is written as a
copy before the atomic replacement, rather than through the backup option of a
replace call (Approved, PO DSF).

### Android file operations

Kotlin uses a private directory and one process-wide writer. A missing path
requires ENOENT. A failed listing, unexpected file type, symbolic link or
failed read cannot establish absence. Strict UTF-8 decoding distinguishes
invalid data from read failure. The 64 MiB read cap and 16 MiB document
limit apply on both platforms.

Write an exclusive temporary in the same directory, sync its descriptor,
close, rename atomically and fsync the containing directory. Sync the parent
of the library directory when preparing it. EIO during rename or failure to
confirm the replacement sets a process-wide pending barrier. Both reads stay
unavailable until the directory sync succeeds. The shared store performs the
same [reconciliation](#reconciliation) as on iPad.

To preserve evidence or publish an immutable image, reserve the destination
with exclusive creation and atomically replace only that reservation.
A pre-rename crash can leave an empty reservation and the original source.
An uncertain rename never triggers deletion of the destination. An image is
referenced only after both directory syncs succeed.

### Native write

On iPad, VoxStorage replaces a document in these steps, each on the storage queue:

| Step              | What happens                                                                                           | A failure is                     |
| ----------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------- |
| `createDirectory` | the VoxTacta directory is created if missing                                                           | confirmed                        |
| `openTemporary`   | a new `.tmp-<uuid>` file, exclusive create, owner-only permissions                                     | confirmed                        |
| `writeTemporary`  | the UTF-8 bytes are written                                                                            | confirmed                        |
| `syncTemporary`   | `F_FULLFSYNC`; `fsync` where the file system does not support it                                       | confirmed                        |
| `closeTemporary`  | the file is closed                                                                                     | confirmed                        |
| `rename`          | `rename(2)` over the document                                                                          | confirmed, except `EIO`: unknown |
| `syncDirectory`   | the directory is flushed (`F_FULLFSYNC`, or `fsync`), to confirm the rename at the filesystem boundary | unknown                          |

- After a confirmed failure the temporary file is removed and the document is
  untouched. A failure of `syncDirectory` is unknown because the rename has
  already happened in the file system's view.
- Keeping a damaged document as evidence uses `renamex_np` with
  `RENAME_EXCL`, so it never replaces another file, then flushes the
  directory: "no such file" means there was nothing to keep, `EIO` or a failed
  flush is unknown, any other error is a confirmed failure.
- Every result reaches JavaScript as data: a call never rejects. A call that
  does not answer within 30 seconds is treated as unknown (a write or a
  preservation) or unreadable (a read); its late answer is ignored.
- All storage calls of the process run in request order on one serial queue
  (P-15). A read that follows an unknown or timed-out write therefore starts
  only after that write has finished on the device, and sees what it left.

### Reconciliation

A native rename returning EIO or a failed directory flush sets a pending
barrier in the process-wide engine. Before returning any document, the next
read synchronizes the VoxTacta directory on the same queue. Both files are
unreadable if it fails. Each explicit retry attempts the outstanding barrier
again. The temporary file already passed its own flush before rename. A
timed-out write still completes first on that queue. Readback alone proves
visibility. A successful barrier provides filesystem confirmation within
the limits under Failure boundaries.

After an unknown outcome the store marks the save as being checked, refuses
new changes (and changes already queued behind it) as not saved, reads both
documents again and decides:

| Interrupted step                             | Current file holds | Recovery file holds                         | Result                                  |
| -------------------------------------------- | ------------------ | ------------------------------------------- | --------------------------------------- |
| step 4 (`D′` over `library.json`)            | `D′`               | `D`                                         | `READY` with `D′`: saved                |
| any step                                     | `D`                | `D`, or what it held before the commit      | `READY` with `D`: not saved (unchanged) |
| any step, recovery corrupt before            | `D`                | missing (kept as evidence) or still corrupt | `READY` with `D`: not saved             |
| anything else, failed read or failed barrier | —                  | —                                           | `RECOVERY_REQUIRED`: unresolved         |

An interrupted edit retains the exact original and attempted documents and
the in-memory draft, including raw text, dimensions, identities and cell as
applicable. Retry repeats the comparison without writing or creating starter
data. Only an unchanged result reopens the sheet for explicit submission.
An applied change is never repeated. For a different valid current document
the user may copy the input and explicitly discard the draft to open that
library after a fresh check. This cannot accept the attempted document with
a missing or incorrect recovery copy. Closing the process loses drafts.

### Recovery actions

From `RECOVERY_REQUIRED`, and from a failed first launch, the user can:

- **Retry:** read both documents (and the stored data) again; the result is
  whatever the reading finds, subject to the interrupted edit rules above.
  Only a verified first launch without an interrupted edit permits a starter
  write.
- **Restore the recovery document,** offered only when the recovery file is
  `VALID`, the current file is missing or corrupt, no edit is unresolved,
  and only after the user confirms. The store reads both documents again; if the state no longer
  allows a restore, nothing is written. Otherwise a current file that exists
  is first kept as evidence (`library.damaged-<uuid>.json`; if that fails or
  is unknown, the restore stops), the exact text of the recovery document is
  written as the current document, and the documents are loaded again. The
  recovery document is not changed.
- **Restore confirmation (PO M2A.2).** After an uncertain preservation or
  write, the same native barrier applies. Success requires a write attempt
  and a confirmed read of both files matching the expected recovery text
  exactly. While unresolved, the app announces that verification is pending
  and blocks changes. Retry only checks again, even if both files disappear.
  Confirmed non-application requires a fresh restore confirmation.

There is no automatic or destructive reset (PO M2A).

### Crash consistency

Required outcomes for process termination (crash, force quit, termination by
the OS) during a commit. M2A shows them on the simulator with the Debug-only
fault injection ([TESTING.md](TESTING.md#storage-evidence-m2a)); the physical
iPad part (V-N3) is pending.

| Termination point                          | `library.json` | `library.recovery.json` | Next launch                                              |
| ------------------------------------------ | -------------- | ----------------------- | -------------------------------------------------------- |
| Before the rename of step 3                | `D`            | older document          | `READY` with `D`; the change was never reported as saved |
| Between the renames of steps 3 and 4       | `D`            | `D`                     | `READY` with `D`; the change was never reported as saved |
| After the rename of step 4, before publish | `D′`           | `D`                     | `READY` with visible `D′`, never acknowledged            |
| After publish                              | `D′`           | `D`                     | `READY` with `D′`                                        |

After the first commit, `library.json` always exists. Leftover temporary files,
of documents and of images, are ignored when reading and removed by image
collection (M4A).

## Images

Implemented in M4A under D15. The limits below apply to new imports only.

- Android opens one image through `ACTION_OPEN_DOCUMENT`. Read only the
  returned content URI, with no persistent grant or broad media permission.
  Provider work times out after 60 seconds. Decode locally with ImageDecoder
  from API 28, or sampled BitmapFactory with JPEG EXIF orientation on older
  versions. Format support, including HEIF, depends on the system decoder.
  Render new sRGB pixels and publish PNG for alpha or JPEG at quality 88.
  Apply the same input, pixel and output bounds below.
- On iPad, the card editor opens Photos, which supplies a temporary file representation.
  The unused native Files path still opens one file in place with a
  coordinated read and releases any security scope. The
  provider may retrieve a remote original. VoxTacta issues no network request,
  keeps no bookmark and copies no original into its library.
- MVP defaults bound input to 32 MiB (64 KiB reads and one sentinel byte),
  20,000 pixels per axis and 64 million pixels total. This allows ordinary
  large phone photos including 48 MP while limiting compressed input and
  decoder work. Picker time is user-controlled. After selection the provider
  gets 60 seconds. A late result cannot replace the draft.
- ImageIO accepts JPEG, PNG, HEIC/HEIF and WebP by detected type. Use the
  primary still, orientation transform and a thumbnail up to 1600 pixels
  without enlargement. Render fresh 8-bit sRGB pixels to preserve alpha and
  discard source metadata. Encode as PNG if the source or decoded thumbnail
  reports alpha (even if all pixels are opaque), otherwise JPEG at quality
  0.88. Reject output above 12 MiB (room for a 1600-square RGBA bitmap and
  encoding overhead). No claim of a fixed OS decoder working set.
- On iPad, write a private temporary file in `images/`, flush and close, rename with
  `RENAME_EXCL`, flush the image directory and library root. A collision with
  either extension or any unconfirmed step grants no reference. Only a
  completed import from this store may enter a new draft association (P-11).
- Draft only: omitted change keeps the reference, explicit null removes it,
  a successful selection supplies the new asset. Keep the submitted choice
  with the label across an uncertain commit. Retry never replays the import.
  Stored cards always include `imageId`.
- An imported asset stays unreferenced until the commit that uses it succeeds.
  If the user cancels or the commit fails, it remains as an orphan until it is
  collected.
- Replacing a card's image creates a new asset. Image files are never modified
  (P-10).
- A referenced file that is missing or unreadable when displayed is shown as a
  placeholder; the card stays usable and the document is not changed (P-14).

## Image collection

The rules are P-12 and P-13 in [INVARIANTS.md](INVARIANTS.md#persistence-p).
Implemented in M4A:

- Attempt only on the initial read, with VALID current and VALID or MISSING
  recovery. Never on Retry, after an anomaly, during reconciliation, or on
  restore. A process-wide native guard prevents a bridge reload from
  reclaiming pending assets. No further collection after import or mutation.
- Run in the store's change queue, so that no commit runs at the same time.
- The referenced set is every image identifier referenced by the current
  document or by the recovery document.
- Only remove regular files named with a lowercase v4 UUID and `.jpg` or
  `.png` under `images/` outside that set, and regular `.tmp-<v4 UUID>` files
  in the root or image directory. A failed listing stops collection. Files
  with other names, including evidence files, are left alone.
- A failed deletion is retried at the next launch. Collection never changes a
  document.

## Adaptive statistics (P3 and P4)

This independent, disposable file has no effect on v3, recovery, migration,
portable backups or library replacement. Its location is
`VoxPrediction/statistics.json` under Application Support on iPad and
under Android’s [no-backup directory](https://developer.android.com/identity/data/autobackup#Files).
On iPad the [backup exclusion](https://developer.apple.com/documentation/foundation/urlresourcevalues/isexcludedfrombackup)
is applied to the separate directory before writing, including before any
temporary. Neither platform makes a recovery copy. Clean up orphan write
temporaries before reads and writes. Flush a new temporary, rename over
the target, then flush the directory. The native limit is 512 KiB per
file, with at most one additional temporary in normal operation.

The canonical UTF-8 JSON object has `version: 2`, boolean `enabled` and
`models` keyed by supported language. Each model holds a decay step
(0–31) and three ranked arrays of [key, count] entries: `words`, `pairs`
and `triples`. A key is one word, or two or three adjacent words separated
by single spaces. Require valid distinct keys, ordered counts from 1
through 16, both members of each pair and both pairs of each triple with
at least its count. The [learning policy](../scripts/prediction/README.md#local-learning-p3)
and [two-word contexts](../scripts/prediction/README.md#two-word-contexts-p4)
define normalization, ordering, limits and decay. There are no timestamps,
message boundaries, account identifiers or logs of submitted text. With
every key at its longest, the largest canonical file is about 500,000 bytes.

A canonical P3 file (`version: 1`, without `triples`) loads with empty
triples and its switch, words and pairs intact. Loading never rewrites
it; the next save writes version 2. An app that only knows version 1
treats version 2 as unavailable and keeps learning off.

Missing means on and empty, the default since P4. Invalid, incompatible or
unreadable means unavailable with learning off. Offer retry or an explicit reset without
changing the library. A failed replacement leaves current session choices
in memory and warns in Settings. Until a write succeeds the previous file
may survive restart. Reset replaces all statistics with an empty map,
preserving the switch when known and writing it off otherwise. This is
logical deletion, without a forensic erasure guarantee. Turning learning
off stops collection but keeps the counts until a reset.

The counts are aggregates, not a chronological record of messages, but
they can be sensitive. Words, names and phrases can be inferred from them.
A message of up to three words can appear as one triple, and overlapping
triples, even from a single Read, can allow a longer message to be
reconstructed word for word. Treat them as private, including on shared
tablets.

## Portable backup format 1

A `.voxtacta` archive is a deliberately restricted
[ZIP32](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT).
In order, write `library.json`, an empty `images/` entry, one file per
asset in document order (`images/<id>.jpg` or `.png`), then `manifest.json`.
No recovery, evidence, temporary files, export history, keyboard message,
adaptive counts or personalization switch,
absolute paths or unrelated assets. Text is UTF-8 without BOM. Export the
canonical v3 serialization after in-memory migration. Fail if it cannot fit.

- Use STORE, version fields 20, zero flags, DOS date 1980-01-01 at midnight,
  exact CRC32, lengths, ASCII names and offsets. Disk and attribute fields
  are zero. No other records, extras, comments or trailing bytes. Compare
  regenerated local headers, central directory and end record exactly.
  Reject duplicates, alternate paths, links, compression, encryption and ZIP64.
  Repacking with a general archive utility can invalidate the file.
- Manifest fields in compact JSON order are `formatVersion` (1),
  `schemaVersion` (3), `createdAt` (UTC ISO string with milliseconds),
  `grids`, `cards`, `images` (unique assets), `platform` (ios or android),
  `appVersion` (native dotted numeric string) and `sha256` (lowercase
  hex digests of the document followed by each image in order). Regenerate
  both JSON texts to reject ambiguous or additional fields. Integrity
  checks cannot establish who made the file.
- Bound archive bytes to 1 GiB, manifest to 1 MiB and images to 8,192
  entries of at most 12 MiB each. These transfer limits bound staging,
  directory memory and decoder work independently of library size.
  Check type, decode and compare dimensions within 1600 px per axis.
  Read one entry at a time. Require free space for staged data, another
  copy of the imported images and 40 MiB for two documents and overhead.
  Space can change, so still handle every write failure.

### Replacement

Only an idle ready store can begin. Lock edits and other transfers until
completion or cancellation. Check both document identities and the current
assets. Stage by ordinal in private temporary storage. Reject a missing
current asset because the previous library would be incomplete. Preview
only a fully validated archive. Consume the matching preview once.
Cancellation discards the workspace. A subsequent process can remove
abandoned workspaces on the next transfer.

After confirmation, recheck both documents and current images. Assign
fresh image UUIDs and remap every shared reference consistently. Recheck
each staged digest before exclusive publication. A changed document
blocks the commit. Only after all images are durable, use the ordinary
[commit protocol](#commit-protocol), including its final identity check
before writing, damaged evidence, recovery-first order and uncertain-write
reconciliation. Retry never replays the transfer. An identical document
needs no write. A crash can leave unreferenced images for safe startup
collection. The previous document and its images remain protected until
another successful change rotates recovery. This is not a permanent archive
or an undo command.

## Migrations

Versioned schemas and explicit migrations are Approved (P-2). The implementation follows these rules.

- One pure function per step, from version N to N+1, applied in order to the
  parsed document. Validate each field against the current schema. All versions
  share the grid and image checks. Apply the byte limit to each stored
  file and to every proposed write, as described above. A malformed
  migration input makes the file `CORRUPT`.
- Migration happens in memory at load time; the next commit writes the
  migrated document.
- The first commit after a migration writes the unmodified pre-migration file
  as the recovery document, instead of `D` in step 3, so that a faulty
  migration can be investigated and reversed (Approved, PO DSF). A recovery
  document can therefore have an older version; reading it uses the same
  migrations.

## Failure boundaries

Covered by the design and by the M2A evidence on the simulator; the physical
iPad qualification is pending (V-N1, V-N3, V-N4):

- process termination at any point;
- failed writes, including a full disk;
- unreadable, corrupt and newer-version files;
- missing documents next to other stored data.

Pending physical qualification in M4A: missing or unreadable image files, including after a
device backup restores documents and images that do not match.

Not guaranteed by the design:

- **Power loss or an OS crash:** safety depends on flushing data to storage
  before each rename. A process termination on the simulator does not lose
  cached writes, so it shows the ordering of the steps, not their
  durability. Claims are limited to what is tested.
- Both documents damaged at once, or faulty storage hardware.
- **Deleting the app:** iPadOS deletes its data. Preserve an external export (D16)
  or use an available device backup (D19).
- **Concurrent writers:** one store runs per app process, and the app declares
  a single scene (`UIApplicationSupportsMultipleScenes` is false). Supporting
  multiple windows would require revisiting this.

## Limitations of M2A

- A transient access failure can block use even with a valid other file
  (H-2). Retry after access returns. Recovery may be older than current,
  and preserved evidence has no in-app viewer.
- First creation of the VoxTacta directory does not synchronize its parent
  (H-3). Power-loss behavior remains unverified.
- Leftover temporary files stay until image collection (M4A) removes them.
- Evidence files are kept indefinitely; there is no way to inspect or remove
  them in the app.
- When both documents are missing next to other stored data, or the stored
  data cannot be listed, the only action is Retry: there is no recovery
  document to restore, and no reset (D11 follow-up).
- A grid in an unusable library cannot be opened until the library
  is recovered (D11 follow-up).
