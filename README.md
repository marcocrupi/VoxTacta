# VoxTacta

VoxTacta is a free, open-source AAC (augmentative and alternative communication)
app for tablets. It runs entirely on the device: no backend, no accounts, no
analytics, no ads and no remote runtime dependencies.

**Status:** communication (M1), library and basic editor (M2A.2), and
optional images (M4A). The new card reordering interaction (M3A) awaits
independent review. Physical iPad and assistive
qualification remain pending.

Start offers three choices. **Impostazioni** selects Italian, English,
Spanish, French or German. Tap **Ascolta** beside a voice to hear a sample
and **Ferma** to stop. Tap its name to save it or choose **Automatica**.
The app uses the normal pitch of voices iPadOS makes available for the
selected locale.
On first launch the interface and sample grid use the primary iPad language
when supported, otherwise Italian. Changing language keeps existing text intact.
If a preferred voice is unavailable, the app reports the temporary
substitution in the same locale and keeps the preference.

**Tastiera** shows a large alphabetical keyboard. Use the extra letters key
for accents and additional characters. **Spazio** separates words and
**Cancella** removes one character. Each letter speaks its name by default.
The speaker switch remembers whether to read letters. **Leggi** reads the
message even with letter feedback off. **Inizio** ends speech and returns to
Start. The message stays in memory only until the app process ends.

The first save upgrades a v1 or v2 library to v3 and keeps its original
file as the recovery copy. Older builds cannot read v3.

**Le mie griglie** opens the grid library. The app keeps named grids on the device, opens
any of them for communication, where cards speak their labels offline with
the selected system voice, and lets the user create, rename and delete grids and
add, edit and delete cards. Tap Modifica at the top right of an open grid
to edit it. Tap Fine to use that grid for communication again.
In the editor, touch and hold a card, then drag to preview its new position.
Release over another card to insert it there. Cards and gaps in between
shift one cell in reading order. Release over an empty cell to move just the
selected card. Release on the starting cell or outside the grid to cancel.
You can also tap the card and choose Sposta. Drag the highlighted card
immediately or tap the destination. Tap the selected card or Annulla
to cancel. In a new or existing card,
choose Aggiungi immagine to open Photos. You can replace or remove the
image before saving.
The system provider may need connectivity during selection. The app keeps
its own normalized copy for offline use. Optional backup is planned after the MVP.

## Documentation

- [Product](docs/PRODUCT.md): MVP scope and the register of product decisions
- [Architecture](docs/ARCHITECTURE.md) and its [decision records](docs/adr/)
- [Data model and persistence](docs/DATA_MODEL.md)
- [Invariants](docs/INVARIANTS.md) and the verification they require
- [Roadmap](docs/ROADMAP.md): milestones and acceptance gates
- [Design system](docs/DESIGN_SYSTEM.md): tokens, grid geometry and shared
  components
- [Testing](docs/TESTING.md)

## Stack

- React Native 0.88.2 (New Architecture, Hermes) with TypeScript (strict)
- React Native Community CLI 20.2.0, official community template (no Expo)
- npm (`package-lock.json`); iOS native dependencies via CocoaPods managed by Bundler
- Target: iPad only, iPadOS 15.1 or later. The generated Android project is kept
  but not currently developed or supported.

## Prerequisites

- macOS with Xcode and an iOS Simulator runtime
- Node.js `^22.13.0 || ^24.3.0 || >= 26.0.0` and npm. This is the `engines`
  range in `package.json`, set by React Native 0.88.2. Development and CI use
  the exact version in [`.nvmrc`](.nvmrc) with its bundled npm (with nvm:
  `nvm install`, then `nvm use`).
- Ruby 3.2 or later with Bundler (`Gemfile.lock` is locked to Bundler 4.0.8).
  The macOS system Ruby 2.6 is not sufficient; use, for example, Homebrew Ruby
  or rbenv.

## Setup

```sh
npm ci
bundle install
cd ios && bundle exec pod install && cd ..
```

## Run on an iPad Simulator

```sh
npm start
# in a second terminal; use the name of an installed iPad simulator
npm run ios -- --simulator "iPad (A16)"
```

Alternatively open `ios/VoxTacta.xcworkspace` in Xcode, choose an iPad simulator
and press Run (keep `npm start` running for Debug builds).

## Build (Debug, simulator)

```sh
xcodebuild -workspace ios/VoxTacta.xcworkspace -scheme VoxTacta \
  -configuration Debug -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' build
```

## Test

```sh
npm run lint
npm run typecheck
npm test
```

GitHub Actions runs these checks on pull requests and pushes to `main`.

Native unit tests (XCTest) run locally on an iPad simulator, not in GitHub
Actions. Replace `iPad (A16)` with the name of an iPad simulator installed on
your machine (`xcrun simctl list devices`), or use `id=<UDID>`:

```sh
xcodebuild test -workspace ios/VoxTacta.xcworkspace -scheme VoxTacta \
  -configuration Debug -destination 'platform=iOS Simulator,name=iPad (A16)' \
  -only-testing:VoxTactaTests
```

Test conventions, native mocks and what Jest cannot verify are described in
[docs/TESTING.md](docs/TESTING.md).

## License

VoxTacta is licensed under the [Apache License 2.0](LICENSE). Third-party
notices for the files generated from the React Native template are in
[NOTICE](NOTICE).
