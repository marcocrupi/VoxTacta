# VoxTacta — guidelines for contributors and agents

## Product

- Free, open-source AAC (augmentative and alternative communication) app for tablets.
- Local-only: no backend, accounts, analytics, ads or remote runtime dependencies.
- Planned, not yet implemented: custom grids, image cards, offline TTS, optional
  user-initiated backup via Files / Google Drive. Do not implement features
  without an approved task.

## Stack constraints

- React Native exactly `0.88.2` (no ranges), React Native Community CLI 20.x and
  the matching official community template. No Expo.
- TypeScript `strict`; New Architecture and Hermes enabled (template defaults).
- npm only; keep `package-lock.json` committed. iOS native dependencies use
  CocoaPods via Bundler; keep `Gemfile.lock` and `ios/Podfile.lock` committed.
- No new app dependencies without explicit approval.
- iOS: app/display name `VoxTacta`, bundle ID `it.marcocrupi.voxtacta`, iPad-only
  (`TARGETED_DEVICE_FAMILY = 2`) in every build configuration; deployment target
  15.1 (template default).
- The generated Android project is kept; Android development is out of scope.
- License: Apache-2.0 for first-party code. Preserve upstream notices (`NOTICE`).

## Before committing

Run `npm run lint`, `npm run typecheck`, `npm test` and an iOS Debug simulator
build (see `README.md`). Never weaken or delete tests to make them pass.
