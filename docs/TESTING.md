# Testing

Start with [setup and the simulator build](DEVELOPMENT.md).
[Commands](#commands) cover JavaScript checks and native unit tests.
For an integrated build, use the [keyboard and settings checks](#start-and-keyboard-checks)
and the physical iPad procedures for [communication](#physical-ipad-qualification-m1),
[storage and editing](#physical-ipad-qualification-m2a),
[card positions](#physical-ipad-qualification-m3a) and
[images](#physical-ipad-qualification-m4a). [AGENTS.md](../AGENTS.md)
covers project-wide test and reporting rules.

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

See [package.json](../package.json) for the declared dependencies and
[package-lock.json](../package-lock.json) for the resolved versions.

RNTL ships documentation for the installed version in
`node_modules/@testing-library/react-native/docs/`. Prefer it over memory or
older examples: v14 changed several APIs.

## Commands

```sh
npm run lint                         # ESLint, incl. missing awaits in tests
npm run typecheck                    # TypeScript, strict
npm test                             # whole Jest suite
npm test -- --ci                     # as in CI: a missing snapshot fails
npm test -- __tests__/App.test.tsx        # start, grids, editing and recovery
npm test -- __tests__/Settings.test.tsx   # languages, voices and keyboard speech
npm test -- -t 'row-major order'     # tests whose name matches
```

Native unit tests (XCTest, iPad simulator; use the name or id of an installed
iPad simulator):

```sh
xcodebuild test -workspace ios/VoxTacta.xcworkspace -scheme VoxTacta \
  -configuration Debug -destination 'platform=iOS Simulator,name=iPad (A16)' \
  -only-testing:VoxTactaTests
```

## Android tablets

Build with the [Android instructions](DEVELOPMENT.md#android-tablet).
Run `./gradlew :app:testDebugUnitTest` from `android/`. The JVM tests cover
voice filtering, preview selection, stale callbacks, timeouts, file outcomes,
exclusive preservation, collection and decoder bounds. Injected filesystem
operations cannot establish Android filesystem or provider behavior.

1. Use dedicated small and large tablet emulators with a host-native ABI.
   Record Android version, profile, density, APK hash, embedded JS and
   permissions. Check the installed APK hash. For Release remove test port
   forwarding, disable network access and verify there is no default network.
2. Check all three destinations, five languages, system Back, keyboard
   repetitions and mute, explicit reading, preview and Stop. Verify actual
   audio separately from UI state and callbacks. Record installed offline
   locales. Try a second official system image if voices are missing.
3. Exercise grid and card creation, editing, confirmed deletion, tap and
   drag insertion, gaps, cancellation and restart. Rotate, resize, use dark
   mode and larger text. Compare accessible names, roles, state and target
   rectangles with and without feedback. An accessibility tree does not
   establish TalkBack focus order or real assistive activation.
4. Select a synthetic image, save, move the original and relaunch offline.
   Verify the private copy and recovery references. Test v1/v2 to v3,
   malformed current with good recovery, explicit restore, preserved bytes
   and protected assets. Prepare or inspect fixtures only on a stopped,
   dedicated emulator app via a matching debuggable build. Never use a
   personal library. Verify Release behavior independently.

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
- Touch-down, release and cancellation of a card cannot be tested with
  `fireEvent(card, 'pressIn')`: the host element of a `Pressable` has only
  responder handlers, so that call reaches nothing and an assertion that
  nothing happened passes without testing anything. Fire the responder events
  (`responderGrant`, `responderRelease`, `responderTerminate`) with a touch
  event, and wait for the pressed colors with `waitFor`, since `Pressable`
  keeps them at least 130 ms (see
  `src/ui/__tests__/CommunicationCard.test.tsx`).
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

- VoxSpeech is not in the Jest native module registry, so
  `NativeVoxSpeech` is `null` in Jest. Tests do not mock it: they give the
  composition root a `FakeSpeaker` (`src/speech/testing/FakeSpeaker.ts`)
  through `<App speaker={...} />`, or test the native adapter with a fake
  module object (`src/speech/__tests__/nativeSpeaker.test.ts`). `FakeSpeaker`
  keeps the `Speaker` contract: a new request settles the previous one as
  `replaced`, events arrive only when the test calls `deliver()`, in order,
  and each request settles once. The registered app (`App.tsx` without a
  speaker) runs against the real adapter, which reports the missing module as
  an asynchronous `moduleUnavailable` failure.
- VoxStorage is not in the registry either. Tests give the composition root
  a `FakeLibraryFiles` (`src/library/testing/FakeLibraryFiles.ts`) through
  `<App files={...} />`, or test the native adapter with a fake module
  object (`src/library/__tests__/nativeLibraryFiles.test.ts`). The fake keeps
  the `LibraryFiles` contract: in-memory files, calls answered asynchronously
  and in order, and a journal of every call. A test can make any write or
  preservation fail, give an unknown outcome (applied or not), report it as
  unknown at once and let the device finish later (a timeout followed by a
  late write), hold calls until it releases them, or simulate a termination
  before or after the atomic replacement, then restart over the same files; the
  fixtures in `src/library/testing/fixtures.ts` build valid documents. The
  registered app (`App.tsx` without `files`) runs against the real adapter,
  whose reads are unreadable without the module. Start and Keyboard are
  still reachable. Opening My grids shows the recovery screen and writes
  nothing. A readable result in the fake assumes that any
  required directory confirmation succeeded. Failed reads model withheld
  results. Verify the actual barrier with XCTest and simulator logs.
- React Native's `Alert` is not mocked globally. Tests of confirmations spy
  on `Alert.alert` and press the button they need through its `onPress`.
- Text fields are uncontrolled (`defaultValue`): a test types with
  `userEvent.type` or sets a whole value with `fireEvent.changeText`, and
  reads the draft through what the save sends, not through a `value` prop.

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

Example: in M1, the App test was checked by rendering the React Native
starter screen instead of the app (failure: `Unable to find an element with
testID: demo-screen`) and by rendering the app twice (failure: `Found multiple
elements`). Keep RED evidence under `.agent-artifacts/`, as described in
AGENTS.md, not in the repository.

## Native unit tests (XCTest)

The `VoxTactaTests` target (`ios/VoxTactaTests/`) is a unit-test bundle
without a host app and without Pods. It compiles
`ios/VoxTacta/Native/VoxSpeech/VoxSpeechEngine.swift` and
`ios/VoxTacta/Native/VoxStorage/VoxStorageEngine.swift` together with the
tests. The speech engine uses Foundation. The storage engine also uses
Darwin, ImageIO and UniformTypeIdentifiers.

The VoxStorage tests (`VoxStorageEngineTests.swift`) run the engine on real
files in a temporary directory: exact bytes, the order of the write steps,
every step failing through the Debug fault hook (confirmed failures leave no
temporary file; a rename `EIO` and a failed directory flush are unknown),
real permission and path errors, preservation that never replaces a file,
invalid evidence identifiers and listings. They prove the engine's rules on
the simulator's file system, not durability across power loss.

The VoxSpeech tests drive the engine through fakes of the
synthesizer, the audio session and time, which record every call in one
ordered journal; several engines can share one fake session, as the
engines of successive module instances share the process's audio session.
The engine's diagnostic log is captured too. The shared scheme runs it as its
test action. These tests prove ordering, request identity, settlement, the
watchdog, the cause of each event and audio session ownership; they do not
prove what AVFoundation or the device does. The fake synthesizer reports
the state that the iOS 27 simulator showed (speaking after a request, idle
after a stop) unless a test sets it.

Use the [XCTest command](#commands) with `-destination` naming an iPad simulator
installed on the machine (for example `id=<simulator UDID>` from
`xcrun simctl list devices`).

## Storage evidence (M2A)

Simulator evidence for V-N1 and V-N2 ([INVARIANTS.md](INVARIANTS.md#native-and-physical-ipad)).
Use a dedicated simulator, synthetic grid names and labels only, and a Debug
build installed on that simulator. The app's files are in the data container:
`xcrun simctl get_app_container <udid> it.marcocrupi.voxtacta data`, then
`Library/Application Support/VoxTacta/`. Copy them before and after every
step; compare the documents by content and hash.

### Storage fault injection (Debug only)

`VOXTACTA_STORAGE_FAULT=<operation>:<step>:<action>` arms one fault, which
acts once, just before the step. For M2A.1, a comma-separated sequence
consumes one matching fault at a time in the specified order.

- operation: `write-current`, `write-recovery`, `preserve-current`,
  `preserve-recovery` or `confirm` (directory synchronization only).
- step: `createDirectory`, `openTemporary`, `writeTemporary`,
  `syncTemporary`, `closeTemporary`, `rename`, `syncDirectory` or `done`
  (after the last step, before the result reaches JavaScript); preservation
  uses `rename`, `syncDirectory` and `done`;
- action: `terminate` (the process kills itself with `SIGKILL`), or an error
  name, `EIO`, `ENOSPC` or `EACCES`, which the step reports instead of running.

Pass it at launch with `SIMCTL_CHILD_VOXTACTA_STORAGE_FAULT=… xcrun simctl
launch <udid> it.marcocrupi.voxtacta`, or through an XCUITest
`launchEnvironment`. The log (category `VoxStorage`) shows `debug fault armed`
and the step where it acted. Judge a termination by the process list
(`pgrep`) and the files, not by `XCUIApplication.state`, which can stay
stale for an app killed during its launch. A Release build must contain
neither the hook nor the variable's name; check it with `strings` and `nm`,
with the Debug build as positive control.

For M2A.1, use identical valid documents with a synthetic empty cell.
Submit a card with
`write-current:syncDirectory:EIO,confirm:syncDirectory:EIO,confirm:syncDirectory:EIO`.
Expect an unknown write, two failed directory confirmations (initial check
and first Retry) and a successful confirmation on the next Retry. Capture
the recovery screen with the draft and no conflicting action at both
failures. Verify the card exactly once, recovery unchanged and both files
unchanged after relaunch. Repeat with `rename` for the first fault. The
original cell must remain empty until explicit resubmission of the returned
draft. Verify both documents separately with a future version above 16 MiB
and with a file beyond 64 MiB. Check the message, absence of Restore and
unchanged bytes. Repeat ordinary corrupt-file restore as a positive control.
For M2A.2 repeat the two failed confirmations during restore. Expect an
unconfirmed notice at both checks, a single write, exact copies after
confirmation and the original damaged bytes preserved. Test both file
positions with an overflowing integer version, a number rounded to 1 and
invalid UTF-8 over 16 MiB. Verify unchanged bytes and no restore or edit.
A small invalid UTF-8 file still permits confirmed recovery.
Keep fault injection confined to Debug.

### Procedure and M2A results

The table records the M2A Debug candidate on the iPad (A16) simulator
with iOS 27.0 on 2026-12-12. The results apply to the **v1** implementation.
Local evidence was stored under `.agent-artifacts/`. For a repeat with
the current app, expect a localized starter and preferences in v3. Use
`schemaVersion: 4` in either file to exercise the newer-version screen.
See [supported schemas](DATA_MODEL.md#library-document-v3).

| Case | Historical M2A result |
| --- | --- |
| First launch, then relaunch                                              | `library.json` holds the starter grid only; the relaunch writes nothing                                                       |
| Create a grid and a card, relaunch                                       | Both are shown; the recovery file holds the document before the last change                                                   |
| First launch, `write-current:rename:terminate`                           | Only a temporary file; the next launch writes the starter grid                                                                |
| First launch, `write-current:done:terminate`                             | The starter grid; the next launch rewrites nothing                                                                            |
| Rename, `write-recovery:rename:terminate`                                | Current `D`, recovery older; next launch `READY` with `D`                                                                     |
| Rename, `write-current:openTemporary:terminate`                          | Current `D`, recovery `D`, no new temporary file; next launch `D`                                                             |
| Rename, `write-current:rename:terminate`                                 | Current `D`, recovery `D`, a temporary file with `D′`; next launch `D`                                                        |
| Rename, `write-current:syncDirectory:terminate`                          | Current `D′`, recovery `D`; next launch `D′`                                                                                  |
| Rename, `write-current:done:terminate`                                   | Current `D′`, recovery `D`; next launch `D′`                                                                                  |
| Rename, `write-current:openTemporary:ENOSPC`                             | "not saved" in the sheet, the draft kept, files unchanged                                                                     |
| Rename, `write-current:rename:EIO`                                       | Checked, then "not saved" (unchanged), the draft kept, files unchanged                                                        |
| Rename, `write-current:syncDirectory:EIO`                                | Historical visibility only. M2A.1 also requires successful directory confirmation                                             |
| Truncated `library.json`, valid recovery                                 | The recovery screen; after the confirmed restore the evidence file holds the exact damaged bytes                              |
| Damaged `library.recovery.json`, then a rename                           | Saved; the damaged file kept as `library.recovery.damaged-<uuid>.json`                                                        |
| Damaged recovery, a rename, `preserve-recovery:rename:terminate`         | The damaged file untouched; next launch `READY` with `D`                                                                      |
| Damaged recovery, a rename, `preserve-recovery:done:terminate`           | The damaged file kept as evidence, no recovery file; next launch `D`; the next save writes a valid recovery                   |
| Truncated `library.json`, restore with `preserve-current:done:terminate` | The damaged file kept as evidence; next launch: the recovery screen (main file missing) with the restore, which then succeeds |
| No document, a file in `images/`                                         | The recovery screen with Retry only; nothing written                                                                          |
| `library.json` with `schemaVersion` 3                                    | The newer-version screen; nothing written                                                                                     |
| Release build                                                            | No fault hook or variable name in the binary                                                                                  |

A termination on the simulator does not lose cached writes: these runs show
the order of the steps, not their durability across power loss (V-N3 on a
physical iPad).

## Start and keyboard checks

### Languages and migration

From Start, check Keyboard, My grids and Settings. For each of Italian,
English, Spanish, French and German, check first-launch content, localized
controls, keyboard order, letter names and extra characters. In both layouts,
tap **123** beside the extra key (first in English), type **007** and tap
**ABC**. Check that the selected layout and both zeros are intact. Try
switching directly between numbers and extra letters where available. Unsupported
device languages default to Italian. Confirm that switching languages
preserves the original starter, edited labels and grid names.

Open v1 and v2 libraries with images. Verify in-memory migration, unchanged
files on entering Settings and the exact recovery bytes after the first v3
save. For v3, check that legacy gender preferences behave as Automatic
and a saved lower pitch has no effect. Choosing a voice explicitly clears
the legacy pitch flag. Reopen to check persistence.

### Personalized suggestions

On clean standalone iPad and Android tablet builds with synthetic data,
check that the switch starts on. Compose an unfamiliar name
after a word and use Read twice. Clear the message. Check the name is
absent after that word. Repeat in a fresh composition, restart and verify
the suggestion, explicit selection and immediate undo. Check isolation
between languages, disabled behavior and re-enabling. Inspect both the
adaptive file and an actual export before deletion. Verify the iPad folder
exclusion and Android no-backup location separately from the ZIP contents.
Cancel a reset, then confirm one. Check all languages after restart and
verify the original library bytes. Test offline without Metro. Record
network conditions, measured behavior and any limits on runtime evidence.
Read the privacy explanation under the switch in every language, in both
orientations, light and dark appearance and larger text, and check that
it never overlaps the switch or the reset action.

For P4, Read VOGLIO CAMBIARE POSIZIONE and POSSIAMO CAMBIARE CANALE in
two fresh compositions each. Check that each context offers its own word
first, also after typing its first letter, in both layouts, and that
DOBBIAMO CAMBIARE keeps the P3 result. Restart and check again. Start one
installation from a version 1 file and check that its words survive and
the next Read writes version 2 with three-word entries. Check that a
disabled switch hides them and a reset removes them.

Jest exercises promotion, competition, decay, eviction, stale settlements,
invalid data, version 1 migration, the largest possible file and mounted
communication in both layouts. A frozen synthetic
[benchmark](../scripts/prediction/README.md#benchmark) compares P3 and P4
keystroke savings and hits for one to three suggestions. Run the native
suites for failed replacement, orphan cleanup and size bounds. A file
exclusion setting cannot establish the outcome of an actual provider or
device restore.

### Keyboard layout (K1)

Run `npm test -- __tests__/KeyboardLayout.test.tsx`. On each standalone
tablet build, start with no layout file, type in Alphabetical, then choose
QWERTY in Settings. Check the selected state, unchanged message, three
centered rows and additional panel in all five languages. Try Spanish Ñ
and Italian J twice. Check suggestion undo, mute and explicit Read. Restart
after changing language. Expect the same layout and an empty message.
Switch back and check the Italian 21 letters and extras against baseline.
Compare key bounds before and after typing, in both orientations, a narrow
window and with larger text. Check that learning reset and library restore
leave the layout alone. An unconfirmed save must allow retry in Settings.

For K1.1, run both KeyboardLayout and KeyboardPrediction. On the tablet
emulator at 400 × 360 dp, English and 200% text, inspect the rendered
letters in both layouts before touching them. Button rectangles alone
cannot establish visibility. Tap across rows, accept and undo a prediction,
type past the message viewport and compare key frames during a speech
notice. Check nearby sizes, including a height that hides suggestions,
then restore an ordinary tablet window. Exercise Start and system Back
between a grant and release in the component tests. Check that the next
visit retains the exact message and audio preference. A refused exit
must still allow a completed press.

### Keyboard and notices

Type PALLA with both L presses, correct the last letter and test spaces,
holding, dragging off a key, extra keys, rotation, both appearances and
larger text. Verify the newest letter interrupts immediately, muting stops
only letter speech, **Read aloud** below Start still works and editing cancels it.
Check long messages, background and interruption without replay.
Reopen the keyboard during the same session and after a process restart.
The message must be empty after restart. Check optional learned counts separately. Test unavailable storage,
failed preference writes and unknown saves.

Compare card and key frames with and without a voice substitution or error
at the same window and text size. Verify that repeating a tap at a fixed
point still activates the same target. On the keyboard, show a storage
warning alongside a speech message. Check both accessible names and the
scrollable details at large text sizes. See the [app tests](../__tests__/Settings.test.tsx)
for the simulated cases. Actual layout needs a simulator or device.

### Voice and assistive checks on iPad

On a physical iPad in airplane mode, verify the actual audible result of
automatic and named voices in each locale on cards, letters and messages.
Check normal pitch for both previews and communication. Verify that Settings
has no gender shortcuts or pitch control. Check that Language and Voice
start collapsed, announce their value and expanded state, and that voice
warnings remain readable while Voice is collapsed.
Test a single voice, unspecified gender, missing locale and restoration of
a removed voice. Check Listen and Stop, switching previews, failed previews,
foreground refresh and exit without replay. Preview alone must never save.
Reopen to check the selected identifier. Test VoiceOver focus,
activation and the audio switch, Switch Control, Voice Control and Full
Keyboard Access. Record unavailable voices and untested combinations
separately. Check that the voice list can be retried after an error and
that a stale list cannot replace the active language’s choices.

For the grid procedures below, Home means the grid list. Choose **My grids**
after each launch. The examples use the Italian interface. Use an Italian
first launch to check the original Italian starter. Changing language after
creation leaves the starter in its original language.

## Physical iPad qualification (M1)

The M1 physical gate (V-P1, [INVARIANTS.md](INVARIANTS.md#native-and-physical-ipad))
remains mandatory and NOT_RUN. Use the reviewed integrated application on a
physical iPad. Create separate synthetic 2 × 3, 4 × 6 and 6 × 6 grids from
Home. Include short labels, "Ho bisogno di una pausa", a longer phrase,
adjacent cards and an empty cell. Open each tile for communication. Use
"Le mie griglie" to switch grids. Run M2A first-launch checks before adding
these fixtures if sharing an installation. Record the candidate manifest,
the iPad model, the iPadOS version,
the build (configuration and commit), the Italian voice used (the
`speaking … with <voice identifier>` line of the log) and, for every step,
PASS, FAIL, NOT_RUN or INCONCLUSIVE with the evidence. Capture the log with
Console on a Mac (device selected, filter subsystem
`it.marcocrupi.voxtacta`, category `VoxSpeech`: request ids, events and their
causes, never the spoken text; each event line reads
`event <type> <request id> <reason or error> via <cause>`, with the causes
listed in [ARCHITECTURE.md](ARCHITECTURE.md#voxspeech-implemented-in-m1)) and
a screen recording with sound where useful. Use only the synthetic
editor-created cards. Run the procedures on iPadOS 27 and, if such an iPad is
available, on iPadOS 26 or earlier: only there does the app observe
`interruptionNotification` (procedure 4).

The simulator cannot provoke a speech whose end the device never reports, so
the watchdog's end of speech is proven by the native unit tests only; on the
device, record any `via watchdog.…` line seen during these procedures.

1. **Offline:** airplane mode on, Wi-Fi and Bluetooth off; launch the app and
   tap three cards. Each is spoken in Italian. Repeat after downloading an
   Italian voice after the first launch. After restarting the iPad, with an
   enhanced or premium Italian voice selected if one is available, record
   the time between the `speak` line and the `event started` line of the
   first card (the start timeout is 5 seconds). For first-use latency, also
   compare the first and second identical activations after a fresh launch,
   once with a card first and once with a keyboard letter first. Wait for
   audio release between the two activations. Record touch release to
   audible onset separately from the native start event, which can precede
   audio output. Check that preparation at Start is silent, leaves other
   audio unchanged and emits no playback event. Repeat with immediate input
   during preparation and verify only the requested item plays.
2. **Silent mode and volume:** with silent mode on (Control Center), a card is
   audible. At three volume levels set with the hardware buttons, the speech
   follows the system volume; at zero it is silent and the card still shows
   speaking and returns to rest.
3. **Ducking and release:** play music in another app, then tap a card: the
   music is lowered during the speech and returns to its volume about 0.3 s
   after it ends. Tap several cards in a row: the music stays lowered and
   returns once, after the last one. Repeat with headphones. During
   procedures 4 to 6 and 10, keep the music playing: after every end of
   speech (finish, replacement, interruption, background, error) it returns
   to its volume within about 0.3 s, or once the interruption is over.
4. **Interruptions:** during a long card ("Ho bisogno di una pausa"), start
   Siri; receive a FaceTime call (from a second device); let a timer end. In
   each case the speech stops, the card returns to rest, and nothing is
   spoken again when the interruption ends or the app returns. FAIL if the
   card stays speaking, if the music stays lowered after the interruption is
   over, or if anything is spoken again. For each case, record from the log
   which mechanism ended the request; they are different evidence:
   - the system notification: `audio session inactive, source 2` then
     `event cancelled <id> interrupted via session.inactive.system` (or
     `session.inactive.unknown`) on iPadOS 27;
     `audio session interruption began` then
     `… via session.interruption.began` before iPadOS 27;
   - the synthesizer alone:
     `event cancelled <id> interrupted via synthesizer.didPause` or
     `event cancelled <id> system via synthesizer.didCancel`, with no
     notification before it;
   - the watchdog alone:
     `event cancelled <id> interrupted via watchdog.paused` or
     `event failed <id> completionUnconfirmed via watchdog.idle`, about 2 to 3
     seconds after the interruption began;
   - the app leaving the screen:
     `event cancelled <id> background via app.background`;
   - a notification that arrives after the request ended:
     `audio session deactivated by the system (…)` without an event; record
     it too.
5. **Background and lock:** during a long card, go to the Home Screen; repeat
   with the lock button. The speech stops (`cancelled … background`) and is
   not replayed on return.
6. **Rapid touches:** tap three different cards as fast as possible, then
   tap one card twice quickly. Only the last different card is spoken to
   its end; no earlier card is heard afterwards (no backlog); the double tap
   speaks the card once. After a card finishes, tapping it again speaks it
   again.
7. **Activation:** touch a card and hold without releasing: nothing is spoken
   until the release. Drag the finger off the card and release: nothing is
   spoken. Touch an empty cell: nothing is spoken.
8. **VoiceOver:** move the focus over cards (swipe and touch exploration):
   VoiceOver reads the names and VoxTacta speaks nothing. Double tap: the card
   is spoken with the Italian voice and shows speaking. Record how VoiceOver's
   speech and VoxTacta's coexist (overlap, ducking). Set the iPad's language
   to one other than Italian (for example English) and repeat the focus
   moves: VoiceOver reads the card names with an Italian voice
   (`accessibilityLanguage`). Repeat for each grid size. Record how it reads
   Home tiles, the back control, “Modifica” and the error notice (no
   explicit language).
9. **Switch Control:** with item scanning, select a card: it is spoken once.
   Scanning over cards speaks nothing. With the error notice of procedure 10
   shown, record whether the scanning stops on it and how many steps it adds
   before the grid. Include “Modifica” in the count from the back control,
   with and without the notice. Record the scan order and count for each
   grid size.
10. **No Italian voice:** if the device allows removing every Italian voice
    (Settings › Accessibility › Spoken Content › Voices), remove them and tap a
    card: the Italian message about the missing voice appears above the grid
    and is announced, no other language is used, and nothing suggests
    success. Compare screenshots before and after the notice. The card
    frames must remain stable at the same window and text size. Verify
    long messages can be read in the [reserved feedback area](DESIGN_SYSTEM.md#speech-error-notice).
    Before restoring the voices, leave the failed visit and open another
    grid, then reopen the first. Neither visit may display or announce the
    previous error. A new failure on activation must still be announced.
    Restore the voices afterwards. If the condition cannot be created,
    record NOT_RUN.
11. **Speaking feedback:** the speaking colors appear only while the card is
    heard and the grid does not move. Test text cards in both light and
    dark appearances. Repeat with image cards and record separately under
    M4A. Physical image qualification remains NOT_RUN.
    After every end of speech in procedures 3 to 6 the card returns to rest; a card that stays speaking after its speech
    is over is a FAIL.
12. **DSF late measurement:** for all three grid sizes after opening from Home, after rotating and after
    changing the text size in Control Center, every label ends whole inside
    its card, with no visible jump of the grid (the label sizing measures
    labels after layout, which Jest cannot show).
13. **Voice:** record the voice in the log (`speaking … with <identifier>`)
    and the Italian voice selected in Settings › Accessibility › Spoken
    Content › Voices. Record the selection in VoxTacta Settings separately.
    With Automatic, compare the actual voice against the selection rule in
    [D12](PRODUCT.md#d12-voice). For a named voice, compare identifiers and
    record any temporary substitution and its notice.

## Physical iPad qualification (M2A)

The M2A physical gate (V-N1, V-N3, V-N4 and the editing accessibility of
[ROADMAP.md](ROADMAP.md#m2a-persistent-grid-library-and-basic-editor)), to run
on a physical iPad with a build of the reviewed M2A candidate, after or
together with the M1 gate. It remains mandatory and NOT_RUN. Record
the iPad model, the iPadOS version, the build (configuration and commit) and,
for every step, PASS, FAIL, NOT_RUN or INCONCLUSIVE with the evidence.
Capture the log with Console (subsystem `it.marcocrupi.voxtacta`, categories
`VoxStorage` and `VoxSpeech`; no content is logged). Use synthetic names and
labels only; start from a fresh install (deleting the app deletes its data).

1. **First launch and relaunch (V-N4):** the starter grid "Comunicazione
   quotidiana" appears. Create a grid "Prova" of 3 x 4, add three cards,
   rename the starter grid. Force quit from the app switcher and relaunch:
   everything is as left. Restart the iPad, unlock it and relaunch: the same.
2. **Force quit during saves (V-N3):** in the editor, add a card and, within
   a second of tapping "Aggiungi", force quit. Relaunch: the grid shows the
   cards as before that save, or with the new card; never anything else, and
   never the recovery screen. Repeat 10 times, alternating adding, editing,
   renaming and deleting (each deletion confirmed), and once by restarting the
   iPad right after a save. Record each result and the last `VoxStorage` lines
   before the quit, the visible outcome and the first read after relaunch.
   Distinguish a confirmed current write, recovery-only progress, an uncertain
   write and insufficient logs. Missing logs prove no boundary. A completed
   save must survive. If timing cannot establish an in-flight interruption,
   record that part as INCONCLUSIVE. An orderly reboot or force quit cannot
   qualify power-loss behavior. Use the Debug simulator for precise faults.
3. **Reading after restart and lock (V-N1):** with a passcode set, restart the
   iPad, unlock it, and launch: the library loads with no recovery screen.
   Lock the iPad with the app open, wait one minute, unlock: the library is
   unchanged and a save still works. Record any `read … unreadable` line; a
   data protection error must appear as unreadable, never as missing. If no
   unreadable state can be provoked, record INCONCLUSIVE for that part.
4. **Text entry:** type a grid name and a card label quickly with the
   on-screen keyboard, with a hardware keyboard and with dictation; accept
   and reject an Italian autocorrection. The stored text is exactly what the
   field showed when saving after the documented trim (relaunch to check).
   Type the final character or paste, then immediately activate Crea, Salva or
   Aggiungi. Repeat with an emoji and a multiline label. Record the final
   input, visible field, action and exact reopened text. Test marked text
   separately and distinguish pending composition or undelivered events
   from confirmed delivery. Change the rows and columns, immediately
   activate Crea and verify the chosen dimensions after reopening. Repeat
   with VoiceOver and Switch Control.
5. **Speech while navigating:** nothing is spoken on Home or in the editor,
   including when a card is tapped there. In communication, tap a long card
   and tap "Le mie griglie" while it is spoken: the speech stops at once and
   is not replayed; ducked music returns to its volume. Repeat while pending.
   Repeat both cases with “Modifica” at the top right. Verify that the
   editor identifies the mode, opens the same grid and stays silent. Use
   “Fine” to return to communication. Check that no error or speech carries
   over and only a fresh card activation speaks.
   Follow M1 step 10 for error isolation on another grid and on reopening
   the same grid, recording visible notices and announcements independently.
6. **VoiceOver:** on Home, each tile reads the grid's name, dimensions and
   number of cards, the preview is not read, and the three actions are read
   with the grid's name. Check “Modifica”, the “Modalità modifica” heading
   and “Fine” separately. In the editor, empty cells read as "Cella vuota, riga
   …, colonna …" and add a card on a double tap; cards read their label and
   the editing hint. In each sheet the focus stays inside the sheet; a
   refused name or label and a failed save are announced. Deleting a grid
   and a card asks for confirmation. Record the reading order of a sheet.
7. **Switch Control:** with item scanning, create a grid, add a card, edit
   it, delete it (with its confirmation) and return to Home. Record the
   number of scanning steps on Home with three grids.
8. **Layout:** on Home with several grids and in the editor of a 6 x 6 grid,
   in portrait and landscape, light and dark, and at the largest
   accessibility text size: every control is reachable, Home scrolls, and a
   communication grid never scrolls.
9. **Duplicate activation and assistive input.** Activate Crea and Aggiungi
   twice rapidly with touch, then repeat through VoiceOver, Switch Control,
   Voice Control and Full Keyboard Access. Record focus, scanning, named
   commands and activation counts. Verify exactly one entity after relaunch
   and no stale draft after cancelling and opening a different sheet. If a
   save fails, verify retained input and explicit retry. If recovery occurs,
   verify the draft stays readable, only safe actions are available, and
   Retry never replays the change. Record unprovoked conditions separately.

## Physical iPad qualification (M3A)

Mandatory and NOT_RUN. Retain all M1, M2A and M4A gates. Use a reviewed
integrated build and authorized synthetic data. Record device, iPadOS,
native and JS identity, input method, settings and per-step results.
The Jest app and library tests and iPad simulator examples do not prove
physical access, audio or durability during interruptions.

1. Prepare a sparse grid with two distinct local images and repeated labels,
   and a full 6 × 6 grid. Preserve a permitted test snapshot. In the editor
   choose a saved card and Sposta. Cancel by Annulla, the selected source and
   Home separately. Check no change after reopening. Verify unsaved edits
   cannot be silently discarded by Sposta.
2. Hold and drag an image card. Cross a row and reverse direction. Verify
   the live preview, including with Reduce Motion. Cancel by returning to
   the source, releasing outside the grid and interrupting the gesture.
   Move to an empty corner, then insert at an occupied cell across a gap.
   Only insertion shifts the intervening slots, including gaps. Repeat in
   both directions on the full grid. Via Sposta, check the selection grip
   and instructions, then drag immediately without holding. Only the
   selected card can be dragged. Check the release cue, preview and save.
   Interrupt a drag and verify that tapping a destination still works.
   Repeat via Sposta without dragging.
   Relaunch offline after each save.
   Compare current and recovery documents, identities, dimensions, coordinates,
   attributes and image hashes. Only the intended coordinates may change.
   Check Home previews and communication. Only a deliberate communication
   activation should request the complete spoken label.
3. Repeat with VoiceOver and Switch Control item scanning. Check sheet focus
   and return, selected state and outline, location and action names, row-major
   access including empty destinations, cancellation, errors and retry.
   Repeat with Voice Control and Full Keyboard Access. Record focus,
   activation counts and successful single-action access without dragging.
   In portrait, landscape, narrow windows, both appearances and largest
   accessibility text, check labels, spacing, visible controls and no grid
   scrolling, overlap or overflow.
4. Activate a destination twice rapidly. Interrupt an authorized test save,
   then reopen. Check whole arrangements only. Where authorized, inject
   confirmed and uncertain failures using the M2A procedure. Verify blocked
   interaction during checks, no replay on recovery Retry, and a single
   explicit resubmission only after confirmed non-application. Record
   unprovoked failures as untested.

## Physical iPad qualification (M4A)

Mandatory and NOT_RUN, including accessibility. M1 and M2A physical gates
also remain mandatory and NOT_RUN. Use an authorized synthetic-only library
on a named iPad. Record iPadOS, exact native and JS build, orientation,
appearance, input method, settings and per-step outcomes with sanitized
evidence. Retain sources for comparison. No real photos, account changes,
destructive provider tests or broad library permission grants.

1. In both new and existing cards, verify that adding or replacing opens
   Photos directly. Choose a large rotated JPEG with known synthetic GPS
   metadata, an HEIC, a transparent PNG and a local JPEG through Photos.
   Check cancellation, unavailable provider and invalid input where available.
   Keep invalid file coverage at the storage boundary.
   No broad Photos prompt should appear. Verify the draft, previous preview
   and label after failure. Confirm no speech while editing.
2. Add and replace, cancel a replacement, clear and cancel, then clear and
   save. Inspect the two documents and private files via an authorized
   test container snapshot. Check image IDs and references in both files,
   proportional pixel dimensions (long edge at most 1600), orientation,
   transparency, absence of source metadata and preservation of original
   bytes on the provider. Include
   over-limit inputs. No partial selection may appear saved.
3. Relaunch offline with the source unavailable. Verify the local image on
   Home, editor and communication. Check portrait and landscape, light and
   dark, a six-row grid and a long phrase. Check fixed cells, complete text,
   no grid scroll and one full spoken label per completed tap under D6.
   Repeat with a prepared missing file and an unreadable file. Verify
   placeholder, name, speech and unchanged document hashes.
4. Force quit during import and before and after Save. Use authorized Debug
   fault injection for import flush, failed current save and uncertain
   recovery. Verify no premature publication, duplicate writes or image
   collection on Retry. Compare IDs and file hashes across launches. Keep
   shared and recovery-only images until the last reference in both copies
   is gone. Confirm collection only on the next safe initial load.
5. Check VoiceOver names, traversal, activation and focus return after each
   picker, Switch Control scanning, Voice Control, Full Keyboard Access,
   largest accessibility text, Smart Invert and contrast. Preview and errors
   must be understandable, all form actions reachable, decorative images
   skipped, and mere focus must never speak through VoxSpeech or mutate data.

### M4A automated evidence

Run the commands above. The app tests use the in-memory file boundary for
selection, draft recovery, local URI errors and exact speech requests.
The store matrix exercises startup eligibility. XCTest uses synthetic
ImageIO inputs, real files and injected errors. For simulator verification,
import synthetic assets from Photos, reopen the installed app,
inspect current, recovery and image hashes, and capture both orientations.
Repeat with a missing asset. Record speech requests and native callbacks
separately from audible output and assistive use.

## Manual backup and restore

1. Run the backup Jest suites with the full store and Settings regressions,
   the Android JVM tests and VoxTactaTests. Check version, counts, SHA-256,
   dimensions, missing and duplicate entries, unsafe names, size limits,
   invalid bytes, failures before publication and uncertain writes.
2. On isolated tablet simulators, start with different synthetic libraries.
   Give distinct images the same UUID. Include Unicode, gaps, non-default
   preferences and a voice absent on the other platform. Verify no export
   date initially. Cancel, then export to local storage offline. Inspect
   entries and recompute digests independently. Relaunch to check history.
3. Exchange both files. Cancel a preview and compare original bytes.
   Confirm on each platform, reopen, compare every field except remapped
   image UUIDs and check both sets of image bytes plus exact recovery.
   Test corrupted files and interruptions around current rename using
   [Debug faults](#storage-fault-injection-debug-only). Retry may read
   but must never repeat an uncertain replacement.
4. Record local picker evidence separately from removable media, Drive,
   assistive technology and physical storage qualification. No personal
   accounts or real communication content in automated checks.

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
- speech output, audio sessions or interruptions (the native unit tests prove
  the engine's logic with fakes, not audio);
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
