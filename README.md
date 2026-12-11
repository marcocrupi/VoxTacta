# VoxTacta

VoxTacta is a free, open-source AAC (augmentative and alternative communication)
app for tablets. It runs entirely on the device: no backend, no accounts, no
analytics, no ads and no remote runtime dependencies.

**Status:** design system foundation. The app shows a temporary demonstration
grid built on the design system; cards do not speak and nothing is stored or
edited yet. Planned: custom communication grids, image cards, offline
text-to-speech and, after the MVP, optional backup via Files / Google Drive.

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

GitHub Actions runs these checks on pull requests and pushes to `main`. Test
conventions, native mocks and what Jest cannot verify are described in
[docs/TESTING.md](docs/TESTING.md).

## License

VoxTacta is licensed under the [Apache License 2.0](LICENSE). Third-party
notices for the files generated from the React Native template are in
[NOTICE](NOTICE).
