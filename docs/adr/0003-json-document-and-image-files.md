# ADR-0003: Versioned JSON document and immutable image files instead of SQLite

- **Status:** Accepted, 2026-12-11
- **Authority:** PO 00D.1 ([PRODUCT.md](../PRODUCT.md#status-labels))

## Context

The library holds grids of at most 6 × 6 cards (D2), with labels, references to
local images, and later settings. The data is small but must never be lost
silently. Changes must be atomic, migrations must be testable, and the portable
backup uses the same content (D16, brought forward by PO B1–B2). React Native has no built-in file system
or database API.

## Decision

- Store the whole library as one JSON document with a schema version, changed
  only through explicit, pure migrations.
- Write it atomically and keep the previous valid document for recovery.
- Store images as immutable files named by stable identifiers, separate from
  the document.

The schema, the commit protocol, the load states and image collection are in
[DATA_MODEL.md](../DATA_MODEL.md); the required properties are in
[INVARIANTS.md](../INVARIANTS.md).

## Alternatives considered

- **SQLite**, through a library such as op-sqlite or our own binding to the
  system `libsqlite3`: a heavy native dependency or a custom binding, SQL
  migrations, still no answer for images, and a portable backup would still
  need an export. Too much for the expected size.
- **AsyncStorage or MMKV:** a dependency, no atomic update across keys, and
  still no image files.
- **A third-party file system library:** a broad dependency for a handful of
  operations; replaced by the first-party VoxStorage module
  ([ADR-0004](0004-first-party-native-modules.md)).

## Consequences

- Every commit rewrites the whole document, and the library is held in memory.
  This is expected to be cheap within the D18 limits; Unverified until it is
  measured.
- Migrations and validation are pure functions tested in Jest.
- Atomic writes, flushing and image handling need native code in VoxStorage.
- A later move to a database stays inside the library store and
  `LibraryFiles`. It needs a new ADR, justified by measurements.
