# Data model and persistence

What VoxTacta stores, where, and how it is read, written, migrated and cleaned
up. The properties these mechanisms must guarantee are numbered in
[INVARIANTS.md](INVARIANTS.md) and are not repeated here. Status labels are
defined in [PRODUCT.md](PRODUCT.md#status-labels).

**Status:** the storage choice (a versioned JSON document plus immutable image
files, [ADR-0003](adr/0003-json-document-and-image-files.md)) and the
persistence invariants are Approved (PO 00D.1). PO DSF approved the Phase
00D.1 interpretations marked _Approved_ below and corrected two of them: an
unknown state is never treated as absence, and an unknown write outcome is
never treated as a confirmed failure. Everything else in this document is
Recommended design for M2 and M4. Nothing is implemented. No runtime guarantee
exists until the verification listed in
[INVARIANTS.md](INVARIANTS.md#required-verification) has passed.

## Library document v1

Recommended. Schema v1 is fixed by M2.

```ts
type GridId = string; // see Identifiers
type CardId = string;
type ImageId = string;

type LibraryDocumentV1 = {
  schemaVersion: 1;
  grids: GridV1[]; // array order is the grid list order (D3)
  images: ImageAssetV1[]; // each asset that the document references, once
};

type GridV1 = {
  id: GridId;
  name: string; // limits: D18; use depends on D3
  rows: number; // integer, 1 to 6 (D2)
  columns: number; // integer, 1 to 6 (D2)
  cards: CardV1[]; // array order carries no meaning
};

type CardV1 = {
  id: CardId;
  label: string; // shown and spoken (AGENTS.md, D5); limits: D18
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
- There is no settings field in v1 (Approved, PO DSF). Settings are added when
  a decision approves one; D14 follows the system appearance and text size and
  needs none.
- Fields that wait on open decisions: card kind (D4), spoken text (D5), image
  rules (D15), limits (D18), grid name and list order (D3).
- Before an optional field is added, its definition states what absence and
  `null` mean (DI-8).

### Identifiers

Random version 4 UUID strings, created with the object. Generated either in
JavaScript, if Hermes provides `crypto.randomUUID` in React Native 0.88
(Unverified), or by VoxStorage with `NSUUID`.

### Schema versions

`schemaVersion` is an integer, starting at 1. A version is frozen once a build
that writes it is installed outside development devices; when that happens is
the PO's decision. After that, any change to the schema needs a new version
and a migration.

## Storage location

Recommended layout:

```text
<Application Support>/VoxTacta/
  library.json             current document
  library.recovery.json    recovery document: the previous valid document
  images/<image id>.jpg    immutable image assets (.png for transparent images)
```

- Temporary files are written in the directory of their final file, under
  names that no document can reference.
- Application Support is part of OS device backups, and VoxTacta does not set
  the exclude-from-backup flag (D19). Whether a restored backup behaves as
  expected is Unverified.
- Files use the default data protection class. VoxTacta has no background work
  (D7) that would need to read them while the device is locked; how a locked
  device affects reading is Unverified.

## Reading

### File states

Each document file is classified when it is read:

| File state            | Meaning                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `MISSING`             | The file does not exist.                                                                                         |
| `UNREADABLE`          | The file exists but cannot be read: input/output error, permission, data protection.                             |
| `CORRUPT`             | The file was read but is not JSON, has no known integer version, or fails validation (after migration if older). |
| `UNSUPPORTED_VERSION` | `schemaVersion` is newer than this build knows.                                                                  |
| `VALID`               | Read, migrated if needed, and validated.                                                                         |

### Image store states

When both documents are `MISSING`, the image directory is listed too:

| Image store | Meaning                                                                          |
| ----------- | -------------------------------------------------------------------------------- |
| `EMPTY`     | The listing succeeded and found no image asset (leftover temporary files aside). |
| `ASSETS`    | The listing succeeded and found at least one image asset.                        |
| `UNKNOWN`   | The listing failed: whether assets exist is not known.                           |

`UNKNOWN` is never treated as `EMPTY` (P-8): a result that cannot establish
whether data exists is not evidence of absence.

### Library states

The library state follows from the two files and, when both are missing, the
image store. The first matching row applies.

| Current file          | Recovery file             | Image store           | Library state       | Commits           | Image collection |
| --------------------- | ------------------------- | --------------------- | ------------------- | ----------------- | ---------------- |
| `UNSUPPORTED_VERSION` | any                       | —                     | `UNSUPPORTED`       | no                | no               |
| any                   | `UNSUPPORTED_VERSION`     | —                     | `UNSUPPORTED`       | no                | no               |
| `MISSING`             | `MISSING`                 | `EMPTY`               | `MISSING`           | starter grid only | no               |
| `MISSING`             | `MISSING`                 | `ASSETS` or `UNKNOWN` | `RECOVERY_REQUIRED` | no                | no               |
| `VALID`               | `VALID` or `MISSING`      | —                     | `READY`             | yes               | yes              |
| `VALID`               | `UNREADABLE` or `CORRUPT` | —                     | `READY`             | yes               | no               |
| any other combination | —                         | —                     | `RECOVERY_REQUIRED` | no                | no               |

- `MISSING` is the first launch, which needs positive evidence that no data
  exists (Approved, PO DSF): the app commits the starter grid (D10). If that
  commit fails, the state stays `MISSING` and the failure is reported. If its
  outcome is unknown, see Commit protocol.
- Missing documents next to image assets, or next to an image store that
  cannot be listed, are an anomalous state, not a first launch (Approved, PO
  DSF). The assets are preserved; neither the starter grid nor image
  collection runs automatically.
- Open for M2: whether leftover temporary files alone, with no asset and no
  document, need handling beyond being ignored.
- `READY` with an unusable recovery file: the next successful commit replaces
  that file with a valid document. Collection waits for a later launch, when
  both files can be read.
- `RECOVERY_REQUIRED` covers an unreadable or corrupt current file, a missing
  current file next to a recovery file, and missing documents next to assets
  or an unknown image store. Nothing is written or deleted.
  The user is told, and any restore of the recovery document or new read
  attempt is an explicit user action.
- `UNSUPPORTED` data is never modified or downgraded.
- What the user sees in `RECOVERY_REQUIRED` and `UNSUPPORTED`, and whether a
  readable document can still be used for communication without changes, is
  open (D11).

## Commit protocol

Recommended. Changes run one at a time from a single queue (P-4).

1. Apply the pure operation to the latest durable document `D`, giving `D′`.
   If the operation's preconditions fail, for example because the card no
   longer exists, reject the change; nothing is written.
2. Validate `D′` in full. If it is invalid, reject the change; nothing is
   written.
3. Write `D` as the recovery document: a temporary file, flushed to storage,
   then atomically renamed over `library.recovery.json`. Skip this step if the
   recovery file already holds `D`.
4. Write `D′` the same way and atomically rename it over `library.json`.
5. After step 4 succeeds, publish `D′` as the durable state and report success.

Outcomes:

- **Confirmed failure** before the rename of step 4, when the native call
  reports that nothing was replaced: `D` stays durable and published, and the
  failure is reported (D11). The recovery file may already hold `D`, which is
  valid.
- **Unknown outcome** at any step, when a native call fails or times out in a
  way that leaves the result uncertain: an unknown outcome is not a confirmed
  failure (Approved, PO DSF). Nothing is published, the change is reported
  neither as saved nor as failed, and the store accepts no further change
  until it has reconciled the durable state: it reads both documents again and
  publishes what it finds. After step 4, that is `D` or `D′`; after step 3,
  `D` with a recovery file holding either of two valid documents. Then it
  reports what happened. Any other content, or a failed read, leads to
  `RECOVERY_REQUIRED`.

The first-launch commit writes the validated starter document as in step 4.
There is no previous document, so step 3 does not apply. An unknown outcome of
the first-launch commit is reconciled the same way: the starter document found
gives `READY`, both documents missing with an empty image store give `MISSING`
again, anything else `RECOVERY_REQUIRED`. The recovery document is written as a
copy before the atomic replacement, rather than through the backup option of a
replace call (Approved, PO DSF). The native APIs for flushing and atomic
replacement (for
example `F_FULLFSYNC`, `rename(2)`, `FileManager.replaceItemAt`) are chosen in
M2; their exact behavior is Unverified.

### Crash consistency

Required outcomes for process termination (crash, force quit, termination by
the OS) during a commit. M2 must show them; none is qualified yet.

| Termination point                          | `library.json` | `library.recovery.json` | Next launch                                              |
| ------------------------------------------ | -------------- | ----------------------- | -------------------------------------------------------- |
| Before the rename of step 3                | `D`            | older document          | `READY` with `D`; the change was never reported as saved |
| Between the renames of steps 3 and 4       | `D`            | `D`                     | `READY` with `D`; the change was never reported as saved |
| After the rename of step 4, before publish | `D′`           | `D`                     | `READY` with `D′`; saved, but never acknowledged         |
| After publish                              | `D′`           | `D`                     | `READY` with `D′`                                        |

After the first commit, `library.json` always exists. Leftover temporary files,
of documents and of images, are ignored when reading and removed by image
collection.

## Images

Recommended, implemented in M4.

- **Import:** a system picker, for the sources that D15 approves, returns a
  picture. VoxStorage applies its
  orientation, resizes and re-encodes it within the limits of D15 and D18,
  writes it to a temporary file, flushes it and renames it to
  `<new id>.<extension>`. The file is complete before any document references
  it (P-11).
- An imported asset stays unreferenced until the commit that uses it succeeds.
  If the user cancels or the commit fails, it remains as an orphan until it is
  collected.
- Replacing a card's image creates a new asset. Image files are never modified
  (P-10).
- A referenced file that is missing or unreadable when displayed is shown as a
  placeholder; the card stays usable and the document is not changed (P-14).

## Image collection

The rules are P-12 and P-13 in [INVARIANTS.md](INVARIANTS.md#persistence-p).
Recommended procedure:

- Run once per launch, after loading and before the first image import of the
  session, and only when the library state allows it (see Library states).
- Run in the store's change queue, so that no commit runs at the same time.
- The referenced set is every image identifier referenced by the current
  document or by the recovery document.
- Delete image files with VoxTacta names outside the referenced set, and
  leftover temporary files. Files with other names are left alone.
- A failed deletion is retried at the next launch. Collection never changes a
  document.

## Migrations

Versioned schemas and explicit migrations are Approved (P-2). Recommended
mechanics, which apply from the first schema change after v1:

- One pure function per step, from version N to N+1, applied in order to the
  parsed document. The result is validated against the current schema. A
  failure makes the file `CORRUPT`.
- Migration happens in memory at load time; the next commit writes the
  migrated document.
- The first commit after a migration writes the unmodified pre-migration file
  as the recovery document, instead of `D` in step 3, so that a faulty
  migration can be investigated and reversed (Approved, PO DSF). A recovery
  document can therefore have an older version; reading it uses the same
  migrations.

## Failure boundaries

Covered by the design, to be qualified in M2 and M4:

- process termination at any point;
- failed writes, including a full disk;
- unreadable, corrupt and newer-version files;
- missing or unreadable image files, including after a device backup restores
  documents and images that do not match.

Not guaranteed by the design:

- **Power loss or an OS crash:** safety depends on flushing data to storage
  before each rename. This is Unverified until M2 and hard to qualify, so
  claims are limited to what is tested.
- Both documents damaged at once, or faulty storage hardware.
- **Deleting the app:** iPadOS deletes its data. Only device backups remain
  (D19).
- **Concurrent writers:** one store runs per app process, and the app declares
  a single scene (`UIApplicationSupportsMultipleScenes` is false). Supporting
  multiple windows would require revisiting this.
