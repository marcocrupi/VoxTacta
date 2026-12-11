# Testing

How VoxTacta's JavaScript tests work today: toolchain, commands, conventions and
the limits of what Jest can prove. Project-wide rules for test-first changes,
gates and reports are in [AGENTS.md](../AGENTS.md); this document does not
repeat them.

## Toolchain

| Piece                                  | Version                    | Role                                                     |
| -------------------------------------- | -------------------------- | -------------------------------------------------------- |
| Jest                                   | 29.x (`package-lock.json`) | Test runner                                              |
| `@react-native/jest-preset`            | 0.88.2                     | React Native transforms, setup and native module mocks   |
| `@testing-library/react-native` (RNTL) | 14.1.0                     | Rendering, queries, matchers and user events             |
| `test-renderer`                        | 1.3.1                      | Renderer used by RNTL; the 1.3.x line matches React 19.3 |

RNTL and `test-renderer` are pinned to exact versions. When React moves to a
new 19.x minor, move `test-renderer` to the matching 1.x line (see the RNTL
v14 migration guide). The deprecated `react-test-renderer` is not installed.

`package.json` and `package-lock.json` are the authority on what is
installed. The advisory `react-native-testing` agent skill (ignored local
copies, see AGENTS.md) still says that tests use `react-test-renderer` and
that RNTL and `test-renderer` are absent. That is out of date: RNTL and
`test-renderer` are installed, as listed above.

RNTL ships documentation for the installed version in
`node_modules/@testing-library/react-native/docs/`. Prefer it over memory or
older examples: v14 changed several APIs.

## Commands

```sh
npm run lint                         # ESLint, incl. missing awaits in tests
npm run typecheck                    # TypeScript, strict
npm test                             # whole Jest suite
npm test -- --ci                     # as in CI: a missing snapshot fails
npm test -- __tests__/App.test.tsx   # one file
npm test -- -t 'row-major order'     # tests whose name matches
```

## Layout and configuration

- Tests live in `__tests__/` directories or in `*.test.ts(x)` files.
- [`jest.config.js`](../jest.config.js) extends the React Native preset. It
  adds [`jest.setup.ts`](../jest.setup.ts) after the preset's own setup file,
  and it keeps `.agent-artifacts/`, `.agents/` and `.claude/` out of test
  discovery and out of the module map.
- RNTL registers its matchers (`toBeOnTheScreen()` and the others) on import
  and unmounts rendered trees after each test. No extra setup is needed.

## Writing tests

- Test what a user can observe: visible text, accessibility role, name and
  state, and what happens after an interaction. Do not assert on component
  internals, state variables or composite component types.
- Query in this order: `getByRole` with `name`, `getByLabelText`,
  `getByPlaceholderText`, `getByText`, `getByDisplayValue`, and `getByTestId`
  only when nothing user-facing identifies the element. Use the `screen`
  object.
- `getBy*` fails when there are zero or several matches, so it also checks
  uniqueness. Use `queryBy*` only to assert absence
  (`expect(screen.queryByText('…')).not.toBeOnTheScreen()`) and `findBy*`
  for elements that appear later.
- Test Renderer exposes only host elements (`View`, `Text`, …). Queries by
  component type do not exist in RNTL v14.
- Do not use a snapshot as the only check of a behavior that can be asserted
  directly. Do not add shared test helpers, custom renderers or wrappers
  until several tests need the same thing.

## Async tests (RNTL v14)

- Make tests `async` and `await` every RNTL call that returns a promise:
  `render`, `rerender`, `unmount`, `renderHook`, `fireEvent` and
  `fireEvent.*`, `act`, every `userEvent` call, `findBy*`, `findAllBy*`,
  `waitFor` and `waitForElementToBeRemoved`. Await or return
  `expect(...).resolves` and `expect(...).rejects` too.
- A missing `await` produces no warning: in the cases reproduced for this
  project, neither Jest nor React printed one. What happens instead (RNTL
  14.1.0, Jest 29):
  - the assertion runs before the update, so a positive assertion fails and
    a negative one can pass without testing anything;
  - an unawaited `render` or `userEvent` call can fail with the misleading
    error "`render` function has not been called". With `userEvent` the
    timing varies: sometimes the test fails, sometimes Jest first reports
    every test as passed and the process then exits with that error;
  - an unawaited `findBy*`, `waitFor` or `expect(...).resolves` whose check
    does not pass rejects after the test has finished. The unhandled
    rejection terminates the Jest process: the run exits with a non-zero
    code, and the results and the summary of other test files can be
    missing.
- `npm run lint` rejects missing awaits in test code: `*.test.ts(x)`,
  `*.spec.ts(x)`, `.ts(x)` files under `__tests__/` or `__mocks__/`, and
  `jest.setup.ts`. In these files the type-aware rule
  `@typescript-eslint/no-floating-promises` reports, as an error, any
  promise that is not awaited, returned or given a rejection handler. `void`
  does not silence it, and an `eslint-disable` comment for it (or one
  without rule names) is itself an error. To start an action now and wait
  for it later, keep the promise in a variable and `await` it before the
  test ends.
- In the same files, a configuration comment (`/* eslint <rule>: ... */`)
  is an error, because it could turn the rule off, make it a warning or
  change its options. So are `eslint-env`, `global`, `globals` and
  `exported` comments. Only `eslint-disable`, `eslint-disable-line`,
  `eslint-disable-next-line` and `eslint-enable` comments are allowed, and
  they still work for other rules.
- The rule does not catch everything, so still check for `await` in review.
  It does not report a promise kept in a variable and never awaited, a
  promise with a `.catch()` handler (even an empty one), a value typed or
  cast as `any` or `unknown`, or an `async` callback passed to a function
  that ignores its result, such as `forEach`. Only the TypeScript test files
  listed above are checked, so write tests in TypeScript. A test helper
  stored elsewhere, such as `src/testUtils.tsx`, is not checked either.
- The checks on comments have gaps too. An `eslint-disable-next-line`
  block comment that spans more than one line is not checked, so it
  silences the rule without an error. A comment that disables one of the
  checks themselves (`eslint-comments/no-restricted-disable` or
  `eslint-comments/no-use`), turns it off or makes it a warning can also get
  past them.
- Test files must be part of the TypeScript project (`tsconfig.json`);
  otherwise lint fails with a parsing error.
- Prefer `userEvent` for interactions: `const user = userEvent.setup();` then
  `await user.press(element)` or `await user.type(input, 'text')`. It
  reproduces the full native event sequence. `fireEvent` calls only the named
  handler; use it for events `userEvent` does not cover.
- Do not wrap RNTL calls in `act`; they already do it. Use `await act(...)`
  only for updates started outside RNTL, such as resolving a mocked promise.
- Wait for an observable result with `findBy*` or `waitFor`. Never put an
  action inside a `waitFor` callback, and include a real assertion in it.
- For timing-dependent behavior, enable fake timers in the test that needs
  them and restore real timers afterwards (`jest.useRealTimers()`). When the
  behavior depends on an async dependency, control when it resolves or
  rejects in the test, and check that a late result cannot overwrite a newer
  state.

## Native boundaries and mocks

Jest runs JavaScript only. Native modules are replaced by mocks:

- The React Native preset mocks the core native modules (for example
  `NativeModules`, `Linking`, `AccessibilityInfo`) in its setup file.
- `jest.setup.ts` installs the official mock of
  `react-native-safe-area-context`. Without it, the real `SafeAreaProvider`
  waits for native inset metrics that never arrive in Jest and renders
  nothing. The mock uses a 320×640 frame with zero insets. Its
  `useSafeAreaInsets` returns zero insets even without a provider, so Jest
  cannot catch a missing `SafeAreaProvider`. To test non-zero insets, give the
  provider `initialMetrics` (see `src/ui/__tests__/Screen.test.tsx`).
- The preset replaces `useColorScheme` with a `jest.fn` that returns
  `'light'`. A test that needs another appearance sets
  `jest.mocked(useColorScheme).mockReturnValue('dark')` (or `null`, which the
  real hook returns when no appearance is available) and restores `'light'`
  after each test.
- Jest has no layout engine: `onLayout` never fires by itself. Components that
  lay out from measurements, such as the card grid, are tested by reporting a
  size with `await fireEvent.layout(element, { width, height })`. This tests
  the logic, not real text layout. RNTL v14 ignores events on an element that
  is no longer mounted, so a late event from a replaced element cannot be
  simulated this way.
- A new Dynamic Type size reaches `useWindowDimensions` as new window
  metrics. A test simulates it inside `await act(...)` with
  `DeviceEventEmitter.emit('didUpdateDimensions', { window, screen })`,
  where `window.fontScale` is changed, and restores the original metrics
  afterwards (see `src/ui/__tests__/CardGrid.test.tsx`).

Rules for new mocks:

- Mock only at a native boundary or an OS service, never VoxTacta code or the
  component under test.
- Keep the mock faithful to the real contract: the same call shape, async
  settlement and failure modes (for example a rejected promise), not just
  the success path. Prefer a library's official mock when it has one.
- Put a mock in `jest.setup.ts` only when most tests need it; otherwise mock
  it in the test file that uses it.
- A mock proves that the app made the right request: method, arguments, call
  count. It does not prove what the device does with it.

## Causal RED

A new test proves something only if it can fail for the reason it claims.
Before relying on it:

1. Make the asserted behavior wrong on purpose: run the test on the code
   before the fix, or apply a small, controlled regression to the production
   code.
2. Confirm the test fails at the intended assertion, with the expected
   message. A failure from imports, setup, mocks or types is not a RED.
3. Restore the exact production bytes (compare checksums or check
   `git diff --exit-code -- <file>`) and confirm the test passes.

Example: the App test was checked by rendering the React Native starter
screen instead of the app (failure: `Unable to find an element with testID:
demo-screen`) and by rendering the app twice (failure: `Found multiple
elements`). Keep RED evidence under `.agent-artifacts/`, as described in
AGENTS.md, not in the repository.

## Regression tests

For every bug fix, add a test that fails on the buggy code and passes on the
fix. Assert the user-visible symptom, not the line that changed. Run the
whole suite afterwards.

## What Jest cannot prove

Passing Jest tests do not verify:

- native code, real layout, measured sizes or rendering;
- VoiceOver, Switch Control, Voice Control, Full Keyboard Access, focus order
  or Dynamic Type on a device. RNTL checks the accessibility props that
  JavaScript sets, not how iPadOS uses them;
- speech output, audio sessions or interruptions;
- data persistence across app restarts, file system behavior or OS file
  providers;
- Release builds, Hermes bytecode or behavior on a physical iPad.

These need evidence from the iOS simulator or a physical iPad. A simulator
run is not a physical-device result.

## Continuous integration

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on pull
requests and on pushes to `main`, on Ubuntu 24.04 with the exact Node.js
version in [`.nvmrc`](../.nvmrc):

```sh
npm ci
npm run lint
npm run typecheck
npm test -- --ci
```

The workflow has read-only repository permissions and uses no secrets,
caches, uploaded artifacts or deployments. It does not build iOS or Android
and has no end-to-end tests. Actions are pinned to full commit SHAs, with
the release tag in a comment. To update one, resolve the new release tag to
its commit and check it in the action's official repository before changing
the SHA.
