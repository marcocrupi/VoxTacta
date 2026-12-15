import Foundation

// The VoxSpeech state machine: request identity, lifecycle events,
// cancellation, failures, the watchdog of started requests and the audio
// session's ownership. Foundation only: the synthesizer, the audio session and
// time are protocols, so that the engine runs unchanged in unit tests
// (VoxTactaTests). The AVFoundation adapters are in VoxSpeechSystem.swift.
// Product rules (which card speaks, D6) stay in TypeScript; this engine only
// guarantees the native contract in src/speech/NativeVoxSpeech.ts.
//
// Threading: every method of an engine must be called on one serial queue,
// the one its scheduler runs actions on. VoxSpeechSessionOwnership is the only
// object shared between engines, and it is thread-safe.
//
// Diagnostics: the engine logs every event with the mechanism that caused it
// ("event cancelled s1-r3 interrupted via session.inactive.system") and every
// outcome of the audio session's activation and release. Logs carry request
// ids, voice identifiers and error domains and codes, never what is spoken.

/// Why a request ended before it was spoken to its end. Raw values are part
/// of the JavaScript contract (SpeechCancelReason in src/speech/Speaker.ts).
enum VoxSpeechCancelReason: String {
  case replaced
  case stopped
  case interrupted
  case background
  case system
}

/// Why a request could not be spoken. Raw values are part of the JavaScript
/// contract (SpeechError in src/speech/Speaker.ts).
enum VoxSpeechError: String {
  case voiceUnavailable
  case audioSessionFailed
  case startTimeout
  /// The synthesizer stopped speaking a started utterance without reporting
  /// how it ended (watchdog). Whether it was heard to its end is unknown.
  case completionUnconfirmed
  /// A started utterance still spoke at the speaking ceiling and was stopped
  /// (watchdog).
  case speechTimeout
  case invalidRequest
}

enum VoxSpeechEvent: Equatable {
  case started(String, fallback: Bool = false)
  case finished(String)
  case cancelled(String, VoxSpeechCancelReason)
  case failed(String, VoxSpeechError)

  /// The event as JavaScript receives it (SpeechEventPayload).
  var payload: [String: String] {
    switch self {
    case .started(let id, let fallback):
      var event = ["requestId": id, "type": "started"]
      if fallback { event["voiceFallback"] = "true" }
      return event
    case .finished(let id):
      return ["requestId": id, "type": "finished"]
    case .cancelled(let id, let reason):
      return ["requestId": id, "type": "cancelled", "reason": reason.rawValue]
    case .failed(let id, let error):
      return ["requestId": id, "type": "failed", "error": error.rawValue]
    }
  }

  /// The event as the diagnostic log names it.
  var diagnostic: String {
    switch self {
    case .started(let id, _):
      return "started \(id)"
    case .finished(let id):
      return "finished \(id)"
    case .cancelled(let id, let reason):
      return "cancelled \(id) \(reason.rawValue)"
    case .failed(let id, let error):
      return "failed \(id) \(error.rawValue)"
    }
  }
}

/// What the synthesizer is doing, from its state properties: paused (it then
/// also reports that it is speaking), speaking, or idle.
enum VoxSpeechSynthesizerActivity: String {
  case speaking
  case paused
  case idle
}

/// The speech synthesizer as the engine uses it. Each speak call returns a
/// new utterance object; delegate callbacks name it, and the engine compares
/// it by identity, so a callback of a replaced utterance is never taken for
/// the current one.
protocol VoxSpeechSynthesizing: AnyObject {
  /// An installed voice whose language is exactly `language`, never another.
  func selectVoice(_ language: String, preference: String) -> VoxSpeechChoice?
  /// Enqueues `text`; nil when that voice is no longer available.
  func speak(_ text: String, voiceIdentifier: String, pitch: Float) -> AnyObject?
  /// Stops at once and removes every queued utterance.
  func stopImmediately()
  /// Replaces the synthesizer, after the media services were reset.
  func reset()
  /// What the synthesizer is doing now. At most one utterance is queued, the
  /// current request's, so this is about that utterance.
  var activity: VoxSpeechSynthesizerActivity { get }
}

protocol VoxSpeechAudioSession: AnyObject {
  /// Sets the playback category (audible in silent mode, ducking others)
  /// and activates the session.
  func activate() throws
  /// Deactivates the session and lets ducked audio of other apps return.
  func deactivate() throws
}

protocol VoxSpeechScheduling: AnyObject {
  /// Runs `action` on the engine's queue after `delay` seconds.
  func schedule(after delay: TimeInterval, _ action: @escaping () -> Void)
}

/// How the system reported that it deactivated the audio session. The raw
/// value names the mechanism in the diagnostic log.
enum VoxSpeechSessionSignal: String {
  /// iOS 27 and later: didBecomeInactiveNotification from the system.
  case inactiveBySystem = "session.inactive.system"
  /// iOS 27 and later: the same notification without a known source, taken
  /// for the system's.
  case inactiveWithoutContext = "session.inactive.unknown"
  /// Before iOS 27: interruptionNotification of type began.
  case interruptionBegan = "session.interruption.began"
}

/// Durations of the speech lifecycle. Approved by PO M1.1 for M1: the start
/// timeout, the release delay and retries, and the speaking ceiling (to be
/// revisited with D18 in M2). The watchdog interval and grace are
/// Recommended values.
struct VoxSpeechTiming {
  /// A request whose start the synthesizer has not reported by then fails,
  /// so that its card does not stay pending for ever.
  var startTimeout: TimeInterval = 5
  /// Pause between the end of the last request and the release of the audio
  /// session, so that quick successive cards do not duck and restore other
  /// audio each time.
  var releaseDelay: TimeInterval = 0.3
  /// Pause before a failed release is tried again.
  var releaseRetryDelay: TimeInterval = 1
  /// Release attempts per idle period. After them the session stays active
  /// until the next request ends. Never retried after invalidation.
  var releaseAttempts = 3
  /// Period at which the watchdog reads the synthesizer's state while a
  /// started request is in progress. Reading it never interrupts speech.
  var watchdogInterval: TimeInterval = 1
  /// How long the synthesizer must be read as not speaking the started
  /// utterance (paused or idle), with no callback, before the request is
  /// settled: a finish or cancel callback may still be on its way (the state
  /// can change a few milliseconds before or after the callback).
  var watchdogGrace: TimeInterval = 2
  /// Emergency ceiling of a request's speech, from its start: still speaking
  /// then, it is stopped and fails. Far above any M1 label.
  var speakingCeiling: TimeInterval = 120
}

/// The process has one audio session, which every engine shares: the engine
/// of a module invalidated by a JavaScript reload and the engine of the module
/// that replaced it. The ownership records which engine activated the session
/// last. An engine deactivates it only while it holds it, so an old engine
/// never deactivates a session that a newer engine activated since. The check
/// and the session call run under one lock, so they are one step for every
/// engine.
final class VoxSpeechSessionOwnership {
  typealias Token = UInt64

  /// The ownership of the app's audio session.
  static let process = VoxSpeechSessionOwnership()

  private let lock = NSLock()
  private var lastToken: Token = 0
  private var holder: Token?

  /// A token for a new engine.
  func register() -> Token {
    lock.lock()
    defer { lock.unlock() }
    lastToken += 1
    return lastToken
  }

  /// Runs `activate`; if it succeeds, `token` holds the session.
  func activate(by token: Token, _ activate: () throws -> Void) rethrows {
    lock.lock()
    defer { lock.unlock() }
    try activate()
    holder = token
  }

  /// Runs `deactivate` only if `token` holds the session, and returns
  /// whether it ran; when it succeeds, nobody holds the session. False: an
  /// engine activated the session since, and it releases it.
  func deactivate(by token: Token, _ deactivate: () throws -> Void) rethrows -> Bool {
    lock.lock()
    defer { lock.unlock() }
    guard holder == token else { return false }
    try deactivate()
    holder = nil
    return true
  }
}

/// A voice as the selection sees it.
struct VoxSpeechVoice: Equatable {
  let identifier: String
  let language: String
  /// AVSpeechSynthesisVoiceQuality's raw value: higher is better.
  let quality: Int
  /// False for a voice that must not speak cards: a Personal Voice (not
  /// approved, D12) or a novelty voice, where the system reports voice traits.
  let eligible: Bool
  var gender = "unspecified"
  var name = ""
}

struct VoxSpeechChoice: Equatable {
  let identifier: String
  let fallback: Bool
}

/// Apply the preference within the exact locale. Unspecified is never a gender match.
enum VoxSpeechVoiceSelection {
  static func catalog(
    for language: String, proposed: VoxSpeechVoice?, installed: [VoxSpeechVoice]
  ) -> [VoxSpeechVoice] {
    var seen = Set<String>()
    let candidates = installed + (proposed.map { [$0] } ?? [])
    return candidates.filter {
      usable($0, for: language) && seen.insert($0.identifier).inserted
    }.sorted {
      if $0.name != $1.name { return $0.name.localizedStandardCompare($1.name) == .orderedAscending }
      if $0.quality != $1.quality { return $0.quality > $1.quality }
      return $0.identifier < $1.identifier
    }
  }

  private static func usable(_ voice: VoxSpeechVoice, for language: String) -> Bool {
    voice.eligible && normalized(voice.language) == normalized(language)
  }

  static func select(
    for language: String, preference: String, proposed: VoxSpeechVoice?, installed: [VoxSpeechVoice]
  ) -> VoxSpeechChoice? {
    let automatic = preference == "automatic"
    func matches(_ voice: VoxSpeechVoice) -> Bool {
      if preference.hasPrefix("id:") {
        return voice.identifier == preference.dropFirst(3)
      }
      return voice.gender == preference
    }
    if !automatic, let id = identifier(
      for: language, proposed: proposed.flatMap { matches($0) ? $0 : nil },
      installed: installed.filter(matches)
    ) {
      return VoxSpeechChoice(identifier: id, fallback: false)
    }
    return identifier(for: language, proposed: proposed, installed: installed).map {
      VoxSpeechChoice(identifier: $0, fallback: !automatic)
    }
  }

  /// The voice that the system proposes for `language`, if it is eligible
  /// and of exactly that language; otherwise, among the listed eligible
  /// voices of exactly that language, the highest quality, ties broken by
  /// identifier, so that the choice depends only on the listed voices and not
  /// on their order. Nil when there is none: never another language or
  /// region.
  static func identifier(
    for language: String, proposed: VoxSpeechVoice?, installed: [VoxSpeechVoice]
  ) -> String? {
    if let proposed, usable(proposed, for: language) {
      return proposed.identifier
    }
    return installed.filter { usable($0, for: language) }.min { first, second in
      first.quality != second.quality
        ? first.quality > second.quality : first.identifier < second.identifier
    }?.identifier
  }

  static func normalized(_ language: String) -> String {
    language.replacingOccurrences(of: "_", with: "-").lowercased()
  }
}

final class VoxSpeechEngine {
  private struct Request {
    let id: String
    let utterance: AnyObject
    let fallback: Bool
    var started = false
    /// Watchdog readings since the start.
    var readings = 0
    /// The reading at which the synthesizer was first seen not speaking,
    /// with no reading of it speaking since; nil while it speaks.
    var quietSince: Int?
  }

  private let synthesizer: VoxSpeechSynthesizing
  private let audioSession: VoxSpeechAudioSession
  private let scheduler: VoxSpeechScheduling
  private let timing: VoxSpeechTiming
  private let ownership: VoxSpeechSessionOwnership
  private let ownershipToken: VoxSpeechSessionOwnership.Token
  private let emit: (VoxSpeechEvent) -> Void
  private let log: (String) -> Void

  /// The only request in progress. At most one utterance is ever queued.
  private var current: Request?
  /// The engine activated the audio session and has no evidence that it was
  /// released since: its own successful release, or another engine's
  /// activation, which takes the session over. A deactivation that the
  /// system reports is not such evidence: its notification may be late, and
  /// the engine may have activated the session again since.
  private var holdsSession = false
  /// Increased by everything that makes a scheduled release obsolete.
  private var releaseGeneration = 0
  /// After invalidation the engine does nothing more: no request, event,
  /// timer action or session call, except the single release attempt of
  /// invalidate() itself.
  private var invalidated = false

  init(
    synthesizer: VoxSpeechSynthesizing,
    audioSession: VoxSpeechAudioSession,
    scheduler: VoxSpeechScheduling,
    ownership: VoxSpeechSessionOwnership,
    timing: VoxSpeechTiming = VoxSpeechTiming(),
    emit: @escaping (VoxSpeechEvent) -> Void,
    log: @escaping (String) -> Void = { _ in }
  ) {
    self.synthesizer = synthesizer
    self.audioSession = audioSession
    self.scheduler = scheduler
    self.ownership = ownership
    self.ownershipToken = ownership.register()
    self.timing = timing
    self.emit = emit
    self.log = log
  }

  // MARK: - Requests

  /// Speaks `text` with the voice of exactly `language`. A request in
  /// progress first settles as cancelled ('replaced') and leaves the
  /// synthesizer. Every request settles with exactly one terminal event.
  func speak(
    id: String, text: String, language: String, preference: String = "automatic",
    lowerPitch: Bool = false, preview: Bool = false
  ) {
    guard !invalidated else { return }
    replaceCurrent()
    // A release scheduled before this request must not cut it.
    releaseGeneration += 1

    let named = preference.hasPrefix("id:") && preference.count > 3
    guard named || ["automatic", "male", "female"].contains(preference),
      !id.isEmpty, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    else {
      fail(id, .invalidRequest, via: "request.invalid")
      return
    }
    guard let voice = synthesizer.selectVoice(language, preference: preference),
      !preview || !voice.fallback
    else {
      fail(id, .voiceUnavailable, via: "voice.missing")
      return
    }
    do {
      try ownership.activate(by: ownershipToken) { try audioSession.activate() }
      holdsSession = true
    } catch {
      log("audio session activation failed for \(id): \(describe(error))")
      fail(id, .audioSessionFailed, via: "session.activation")
      return
    }
    guard let utterance = synthesizer.speak(
      text, voiceIdentifier: voice.identifier, pitch: lowerPitch ? 0.8 : 1
    ) else {
      fail(id, .voiceUnavailable, via: "voice.unavailable")
      return
    }
    current = Request(id: id, utterance: utterance, fallback: voice.fallback)
    log("speaking \(id) with \(voice.identifier)")
    scheduler.schedule(after: timing.startTimeout) { [weak self] in
      self?.startTimeoutElapsed(for: utterance)
    }
  }

  /// Cancels the request if it is still in progress; otherwise nothing.
  func stop(id: String) {
    guard !invalidated, let request = current, request.id == id else { return }
    end(request, with: .cancelled(id, .stopped), via: "request.stop", stoppingSynthesizer: true)
  }

  // MARK: - Synthesizer callbacks

  /// From the start, the watchdog follows the request until it settles.
  func synthesizerDidStart(_ utterance: AnyObject) {
    guard !invalidated else { return }
    guard var request = current, request.utterance === utterance else {
      log("ignored the start of a replaced utterance")
      return
    }
    guard !request.started else { return }
    request.started = true
    current = request
    log("event \(VoxSpeechEvent.started(request.id).diagnostic)")
    emit(.started(request.id, fallback: request.fallback))
    scheduleWatchdogReading(for: utterance)
    scheduler.schedule(after: timing.speakingCeiling) { [weak self] in
      self?.speakingCeilingReached(for: utterance)
    }
  }

  func synthesizerDidFinish(_ utterance: AnyObject) {
    guard !invalidated, let request = current, request.utterance === utterance else { return }
    end(
      request, with: .finished(request.id), via: "synthesizer.didFinish",
      stoppingSynthesizer: false)
  }

  func synthesizerDidCancel(_ utterance: AnyObject) {
    guard !invalidated, let request = current, request.utterance === utterance else { return }
    end(
      request, with: .cancelled(request.id, .system), via: "synthesizer.didCancel",
      stoppingSynthesizer: false)
  }

  /// The engine never pauses, so a pause comes from the system (for example
  /// an interruption). The utterance is cancelled: resuming it later would
  /// replay speech the user did not ask for again.
  func synthesizerDidPause(_ utterance: AnyObject) {
    guard !invalidated, let request = current, request.utterance === utterance else { return }
    end(
      request, with: .cancelled(request.id, .interrupted), via: "synthesizer.didPause",
      stoppingSynthesizer: true)
  }

  // MARK: - System

  /// The system deactivated the audio session: an interruption began (a
  /// call, Siri, an alarm). Speech is cancelled and never resumed. The
  /// notification may be late or repeated and may concern an earlier
  /// activation, so the engine does not take it as the release of the
  /// session it holds: it still releases the session after the release delay
  /// (deactivating an inactive session changes nothing), unless a newer
  /// request starts first.
  func audioSessionWasDeactivatedBySystem(_ signal: VoxSpeechSessionSignal) {
    guard !invalidated else { return }
    log("audio session deactivated by the system (\(signal.rawValue))")
    if let request = current {
      end(
        request, with: .cancelled(request.id, .interrupted), via: signal.rawValue,
        stoppingSynthesizer: true)
    } else {
      scheduleRelease()
    }
  }

  /// The app moved to the background: speech is cancelled, the session
  /// released at once.
  func appDidEnterBackground() {
    guard !invalidated else { return }
    if let request = current {
      settle(request, .cancelled(request.id, .background), via: "app.background", stopping: true)
    }
    releaseNow()
  }

  /// The media services were reset: the synthesizer is gone and the session
  /// was reset. Speech is cancelled; the next request starts afresh. As for
  /// an interruption, the notification is not taken as the release of the
  /// session the engine holds.
  func mediaServicesWereReset() {
    guard !invalidated else { return }
    synthesizer.reset()
    if let request = current {
      settle(
        request, .cancelled(request.id, .system), via: "session.mediaServicesReset",
        stopping: false)
    }
    scheduleRelease()
  }

  /// The module is being torn down (for example a JavaScript reload): speech
  /// stops, and every scheduled action (release, retry, timeout, watchdog)
  /// finds the engine invalidated and does nothing. The session is released
  /// with one attempt, never retried: a retry could run after a newer engine
  /// activated the session.
  func invalidate() {
    guard !invalidated else { return }
    invalidated = true
    if let request = current {
      settle(request, .cancelled(request.id, .system), via: "module.invalidate", stopping: true)
    }
    guard holdsSession, !attemptRelease(attempt: 1) else { return }
    log("audio session release not retried after invalidation")
  }

  // MARK: - Internals

  private func replaceCurrent() {
    guard let request = current else { return }
    settle(request, .cancelled(request.id, .replaced), via: "request.replaced", stopping: true)
  }

  /// Ends the request with its one terminal event.
  private func settle(
    _ request: Request, _ event: VoxSpeechEvent, via cause: String, stopping: Bool
  ) {
    current = nil
    if stopping {
      synthesizer.stopImmediately()
    }
    log("event \(event.diagnostic) via \(cause)")
    emit(event)
  }

  private func fail(_ id: String, _ error: VoxSpeechError, via cause: String) {
    let event = VoxSpeechEvent.failed(id, error)
    log("event \(event.diagnostic) via \(cause)")
    emit(event)
    scheduleRelease()
  }

  private func end(
    _ request: Request, with event: VoxSpeechEvent, via cause: String, stoppingSynthesizer: Bool
  ) {
    settle(request, event, via: cause, stopping: stoppingSynthesizer)
    scheduleRelease()
  }

  private func startTimeoutElapsed(for utterance: AnyObject) {
    guard !invalidated, let request = current, request.utterance === utterance, !request.started
    else { return }
    end(
      request, with: .failed(request.id, .startTimeout), via: "start.timeout",
      stoppingSynthesizer: true)
  }

  // MARK: - Watchdog

  private func scheduleWatchdogReading(for utterance: AnyObject) {
    scheduler.schedule(after: timing.watchdogInterval) { [weak self] in
      self?.readWatchdog(for: utterance)
    }
  }

  /// Reads the synthesizer's state for the started request. Speaking: the
  /// request goes on, whatever its length below the ceiling. Paused or idle
  /// for the whole grace, with no callback: the request is settled, as an
  /// interruption if paused (like a pause callback), as unconfirmed if idle.
  /// Never as finished: its end was not reported.
  private func readWatchdog(for utterance: AnyObject) {
    guard !invalidated, var request = current, request.utterance === utterance else { return }
    request.readings += 1
    let activity = synthesizer.activity
    if activity == .speaking {
      if request.quietSince != nil {
        log("watchdog \(request.id): speaking again")
      }
      request.quietSince = nil
    } else {
      if request.quietSince == nil {
        request.quietSince = request.readings
        log("watchdog \(request.id): synthesizer \(activity.rawValue) without a callback")
      }
      let quiet = Double(request.readings - (request.quietSince ?? request.readings))
      if quiet * timing.watchdogInterval >= timing.watchdogGrace {
        if activity == .paused {
          end(
            request, with: .cancelled(request.id, .interrupted), via: "watchdog.paused",
            stoppingSynthesizer: true)
        } else {
          end(
            request, with: .failed(request.id, .completionUnconfirmed), via: "watchdog.idle",
            stoppingSynthesizer: true)
        }
        return
      }
    }
    current = request
    scheduleWatchdogReading(for: utterance)
  }

  private func speakingCeilingReached(for utterance: AnyObject) {
    guard !invalidated, let request = current, request.utterance === utterance else { return }
    end(
      request, with: .failed(request.id, .speechTimeout), via: "watchdog.ceiling",
      stoppingSynthesizer: true)
  }

  // MARK: - Audio session release

  private func scheduleRelease() {
    guard !invalidated, current == nil, holdsSession else { return }
    releaseGeneration += 1
    let generation = releaseGeneration
    scheduler.schedule(after: timing.releaseDelay) { [weak self] in
      self?.release(generation: generation, attempt: 1)
    }
  }

  private func releaseNow() {
    guard !invalidated, current == nil, holdsSession else { return }
    releaseGeneration += 1
    release(generation: releaseGeneration, attempt: 1)
  }

  /// Releases the session only if no request started since it was planned;
  /// a failed attempt is retried a bounded number of times.
  private func release(generation: Int, attempt: Int) {
    guard !invalidated, generation == releaseGeneration, current == nil, holdsSession else {
      return
    }
    guard !attemptRelease(attempt: attempt) else { return }
    guard attempt < timing.releaseAttempts else {
      log(
        "audio session release abandoned after \(attempt) attempts; kept until the next request ends"
      )
      return
    }
    scheduler.schedule(after: timing.releaseRetryDelay) { [weak self] in
      self?.release(generation: generation, attempt: attempt + 1)
    }
  }

  /// One release attempt. True when the engine no longer holds the session:
  /// it released it, or a newer engine activated it since. False when the
  /// release failed: the engine still holds the session.
  private func attemptRelease(attempt: Int) -> Bool {
    do {
      let released = try ownership.deactivate(by: ownershipToken) {
        try audioSession.deactivate()
      }
      holdsSession = false
      log(
        released
          ? "audio session released" : "audio session release skipped: a newer engine activated it")
      return true
    } catch {
      log("audio session release attempt \(attempt) failed: \(describe(error))")
      return false
    }
  }

  private func describe(_ error: Error) -> String {
    let error = error as NSError
    return "\(error.domain) \(error.code)"
  }
}
