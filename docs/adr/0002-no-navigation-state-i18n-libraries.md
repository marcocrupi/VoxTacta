# ADR-0002: No navigation, state-management or i18n libraries in the MVP

- **Status:** Accepted, 2026-12-11
- **Authority:** PO 00D.1 ([PRODUCT.md](../PRODUCT.md#status-labels))

## Context

The MVP has three screens (communication, editing, settings) and a few dialogs,
one stored document and one playback state, and an interface in at most one
language at first (D13). AGENTS.md requires explicit approval and
justification for every new dependency.

## Decision

The MVP adds no navigation, state-management or internationalization library:

- **Navigation:** a screen state in the `app` root, and the React Native core
  `Modal` for dialogs and editors.
- **State:** the library store and the speech controller expose `subscribe` and
  `getSnapshot`, read with React's `useSyncExternalStore`.
- **Strings:** a typed catalog per language and a lookup function in `i18n`.

## Alternatives considered

- React Navigation, which also brings `react-native-screens` and other native
  dependencies.
- Redux, Zustand or similar stores.
- i18next or FormatJS.

## Consequences

- No new dependencies, and nothing extra to vet, update or license.
- No deep links, back stack or navigation history; plurals and formatting are
  written by hand in the catalog.
- Reconsider, through a new ADR, if the app needs deep or stacked navigation,
  several languages with complex plurals or formats, or shared state that
  neither the library store nor the speech controller owns.
