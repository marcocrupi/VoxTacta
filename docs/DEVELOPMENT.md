# Running VoxTacta from source

This guide covers Android tablet emulators and the iPad simulator on a Mac. For help using the app, see
the [English](USER_GUIDE.md) or [Italian](USER_GUIDE.it.md) user guide.

VoxTacta targets iPadOS 15.1+ and Android tablets (API 24+). It uses React Native 0.88.2 with
Hermes, the New Architecture, strict TypeScript and Community CLI 20.2.0.
Both platforms implement the same speech and storage contracts.

## Android tablet

Use the Node version from `.nvmrc` and run `npm ci` in the repository root.
Use JDK 17, the checked-in Gradle wrapper, Android SDK Platform 37,
Build Tools 37.0.0, NDK 27.1.12297006 and CMake 3.22.1. Point
`ANDROID_HOME` at that SDK. No CocoaPods setup is needed for Android.

Create an Android Virtual Device with a tablet profile, a host-native ABI
and a Google APIs system image. Start it and use its emulator serial below.
Gradle runs Codegen from the shared TypeScript specs.

```sh
cd android
./gradlew :app:testDebugUnitTest :app:assembleDebug :app:assembleRelease
adb -s emulator-5554 install -r app/build/outputs/apk/release/app-release.apk
adb -s emulator-5554 shell am start -n it.marcocrupi.voxtacta/.MainActivity
```

For an ARM64-only test build append `-PreactNativeArchitectures=arm64-v8a`
to the Gradle invocation. Release embeds the Hermes bundle, runs without
Metro and uses the repository's development key for local testing. Do not
distribute this build as a production release. Debug and Release share the
same package and replace each other. Use dedicated synthetic emulators.

For Debug, run `npm start` from the repository root and use
`adb -s emulator-5554 reverse tcp:8081 tcp:8081` before launching the Debug
APK. Only Debug declares INTERNET. See [tablet verification](TESTING.md#android-tablets)
for the standalone checks.

## Set up a Mac

- Install Xcode with an iOS Simulator runtime and an iPad simulator.
- Use the Node.js version in [`.nvmrc`](../.nvmrc) and its bundled npm,
  as CI does. With nvm, run `nvm install` and `nvm use` in the repository
  root. The full supported range is in [`package.json`](../package.json).
- Use Ruby 3.2 or later and Bundler 4.0.8. The [lockfile](../Gemfile.lock)
  records Ruby 4.0.2. Bundler manages CocoaPods.

From the repository root, install the locked dependencies.

```sh
npm ci
bundle install
(cd ios && bundle exec pod install)
```

## Run on an iPad simulator

Start Metro and leave it running for the Debug app.

```sh
npm start
```

In another terminal at the repository root, find an installed iPad and
substitute its name in the second command.

```sh
xcrun simctl list devices available
npm run ios -- --simulator "iPad (A16)"
```

You can also open `ios/VoxTacta.xcworkspace` in Xcode, select the
`VoxTacta` scheme and an iPad simulator, then press Run. The first launch
creates a sample grid in the initial language. Use synthetic content for
testing and screenshots.

## Build for the simulator

This Debug build compiles the app without starting it.

```sh
xcodebuild -workspace ios/VoxTacta.xcworkspace -scheme VoxTacta \
  -configuration Debug -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' build
```

## Run the checks

```sh
npm run lint
npm run typecheck
npm test
```

[GitHub Actions](../.github/workflows/ci.yml) runs these checks on pull
requests and pushes to `main`, with Jest in CI mode.
Run [native tests locally](TESTING.md#commands). The [testing guide](TESTING.md) separates
host tests, Android emulator checks, iOS simulator checks and physical iPad procedures.

## Find your way around the project

| Question | Where to look |
| --- | --- |
| What does the app do today? | [Product and decisions](PRODUCT.md) |
| How do the screens, speech and storage fit together? | [Architecture](ARCHITECTURE.md) and [decision records](ARCHITECTURE.md#decision-records) |
| What happens when I save, upgrade or recover a library? | [Data model](DATA_MODEL.md) |
| How are cards sized and controls presented? | [Design system](DESIGN_SYSTEM.md) |
| What must keep working? | [Invariants and verification](INVARIANTS.md) |
| Which milestones and checks are still open? | [Roadmap](ROADMAP.md) |
