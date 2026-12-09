# VoxTacta

VoxTacta is a free, open-source AAC (augmentative and alternative communication)
app for tablets. It runs entirely on the device: no backend, no accounts, no
analytics, no ads and no remote runtime dependencies.

**Status:** project bootstrap. The app currently shows the React Native starter
screen; no AAC features exist yet. Planned: custom communication grids, image
cards, offline text-to-speech and optional backup via Files / Google Drive.

## Stack

- React Native 0.88.2 (New Architecture, Hermes) with TypeScript (strict)
- React Native Community CLI 20.2.0, official community template (no Expo)
- npm (`package-lock.json`); iOS native dependencies via CocoaPods managed by Bundler
- Target: iPad only, iPadOS 15.1 or later. The generated Android project is kept
  but not currently developed or supported.

## Prerequisites

- macOS with Xcode and an iOS Simulator runtime
- Node.js `^22.13.0`, `^24.3.0` or `>= 26` (required by React Native 0.88.2) and npm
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

## License

VoxTacta is licensed under the [Apache License 2.0](LICENSE). Third-party
notices for the files generated from the React Native template are in
[NOTICE](NOTICE).
