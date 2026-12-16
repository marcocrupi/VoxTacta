# ADR-0004: First-party native modules VoxSpeech and VoxStorage

- **Status:** Accepted, 2026-12-11. Implementation is authorized by future
  milestone tasks, not by this record.
- **Authority:** PO 00D.1, D17 ([PRODUCT.md](../PRODUCT.md#d17-native-code-and-integration-configuration))

**Android extension, 2026-12-16.** The PO authorized an Android tablet port.
Use Kotlin with the same two Codegen specifications. The original iPad
decision below remains in effect. See [Android tablet integration](../ARCHITECTURE.md#android-tablet-integration).

## Context

React Native has no API for speech synthesis, audio sessions, atomic file
writes or image picking. The iOS APIs that cover these needs are small and
stable: `AVSpeechSynthesizer`, `AVAudioSession`, Foundation file operations,
the system pickers and ImageIO. AGENTS.md prefers simple native APIs and
requires explicit approval for every new dependency.

## Decision

- Two app-level Turbo Native Modules, generated with Codegen:
  - `VoxSpeech`: speech and audio session;
  - `VoxStorage`: documents and image files.
- Write them in Swift, with the minimal Objective-C++ that Codegen and
  interoperability require.
- No product rules in native code: the speech policy and all data rules stay in
  TypeScript.

Responsibilities and the recommended audio configuration are in
[ARCHITECTURE.md](../ARCHITECTURE.md#native-modules-approved-d17).

## Alternatives considered

- `react-native-tts`: historically poorly maintained, with no known New
  Architecture implementation (Unverified).
- `react-native-image-picker`, `@dr.pogodin/react-native-fs`,
  `react-native-blob-util`: they expose far more than VoxTacta needs; their
  maintenance was not checked.
- `expo-speech`: Expo is excluded by AGENTS.md.

## Consequences

- VoxTacta maintains Swift and Objective-C++ code, and the native build, the
  simulator and physical iPads become part of its gates
  ([ROADMAP.md](../ROADMAP.md)).
- Supporting iPadOS 15.1 with the current SDK needs availability checks and,
  for audio interruptions, two code paths
  ([ARCHITECTURE.md](../ARCHITECTURE.md#speech-audio)).
- The official examples register a module through an Objective-C++ provider
  class. Whether a provider written only in Swift works is Unverified, so the
  Objective-C++ provider is the baseline.
- `PrivacyInfo.xcprivacy` must declare every required-reason API the modules
  use.
