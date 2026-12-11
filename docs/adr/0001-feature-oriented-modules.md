# ADR-0001: Feature-oriented modules with a single composition root

- **Status:** Accepted, 2026-12-11
- **Authority:** PO 00D.1 ([PRODUCT.md](../PRODUCT.md#status-labels))

## Context

VoxTacta starts from the React Native template with no application code. It is
a local-only app with one stored data aggregate (the library), a small team,
and two needs that only native code can meet: speech and file storage. Most of
its logic must be testable in Jest without native code. AGENTS.md asks for
minimal, maintainable implementations without premature abstractions.

## Decision

- Organize the code by feature: `app`, `library`, `speech`, `communicate`,
  `editor`, `settings`, `ui` and `i18n`.
- Create every dependency in one composition root in `app` and provide it
  through React context.
- Keep domain logic in pure TypeScript.
- Fix the dependency direction and give every piece of state one owner.
- Make `Speaker` and `LibraryFiles` the only substitutable boundaries, each
  with a native adapter and a test fake.

Responsibilities, dependency rules and state ownership are specified in
[ARCHITECTURE.md](../ARCHITECTURE.md).

## Alternatives considered

- **Layers** (domain, application, infrastructure): with a single aggregate,
  most layers would only pass calls through.
- **Repositories, use-case classes or a dependency injection container:**
  indirection without a second implementation to justify it.
- **One flat folder of components:** no clear ownership of state or
  dependencies.

## Consequences

- Jest tests run the real domain logic, store and speech policy, with fakes
  only at the two native boundaries.
- Code needed by two features must move to `library`, `speech`, `ui` or
  `i18n`; features never import each other.
- Until an import rule is configured, the dependency direction is enforced by
  review.
- A third substitutable boundary is added only when a second implementation
  actually exists, through a new ADR.
