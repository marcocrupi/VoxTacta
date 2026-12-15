import AVFoundation
import Foundation
import UIKit
import os

// The system side of VoxSpeech: AVSpeechSynthesizer, AVAudioSession, the
// speech queue and the system notifications, wired to VoxSpeechEngine. The
// TurboModule (VoxSpeech.mm) owns one VoxSpeechNative and forwards its calls
// and events. This file logs the calls from JavaScript and the system
// notifications as received; the engine logs every event with the mechanism
// that caused it. Logs name request ids, events, sources and voice
// identifiers, never what is spoken.

private let logger = Logger(subsystem: "it.marcocrupi.voxtacta", category: "VoxSpeech")

/// AVSpeechSynthesizer behind VoxSpeechSynthesizing. Used only on `queue`;
/// delegate callbacks are moved to `queue` before they reach the engine.
private final class SystemSpeechSynthesizer: NSObject, VoxSpeechSynthesizing,
  AVSpeechSynthesizerDelegate
{
  enum Callback {
    case start, finish, cancel, pause
  }

  private let queue: DispatchQueue
  /// Receives the delegate callbacks on `queue`.
  var onCallback: ((Callback, AnyObject) -> Void)?
  private var synthesizer: AVSpeechSynthesizer?

  init(queue: DispatchQueue) {
    self.queue = queue
  }

  private func current() -> AVSpeechSynthesizer {
    if let synthesizer {
      return synthesizer
    }
    let created = AVSpeechSynthesizer()
    created.usesApplicationAudioSession = true
    synthesizer = created
    return created
  }

  /// Construction alone leaves the voice renderer cold. Render a fixed
  /// sample to discarded buffers, never to the speaker or to a file.
  func prepare(_ language: String, preference: String) {
    guard synthesizer == nil,
      let choice = selectVoice(language, preference: preference),
      let voice = AVSpeechSynthesisVoice(identifier: choice.identifier)
    else { return }
    logger.log("preparing synthesizer")
    let sample = AVSpeechUtterance(string: "a")
    sample.voice = voice
    sample.prefersAssistiveTechnologySettings = false
    current().write(sample) { buffer in
      if let pcm = buffer as? AVAudioPCMBuffer, pcm.frameLength == 0 {
        logger.log("prepared synthesizer")
      }
    }
  }

  /// The voice for exactly `language` (VoxSpeechVoiceSelection): the one the
  /// system proposes, if it is eligible, else an eligible listed voice chosen
  /// deterministically. Which voice the system proposes, and whether a voice
  /// is fully on the device, are not documented guarantees: the physical
  /// qualification records the voice used (docs/TESTING.md).
  func selectVoice(_ language: String, preference: String) -> VoxSpeechChoice? {
    VoxSpeechVoiceSelection.select(
      for: language, preference: preference,
      proposed: AVSpeechSynthesisVoice(language: language).map(candidate),
      installed: AVSpeechSynthesisVoice.speechVoices().map(candidate))
  }

  func listVoices(_ language: String) -> [[String: String]] {
    let catalog = VoxSpeechVoiceSelection.catalog(
      for: language, proposed: AVSpeechSynthesisVoice(language: language).map(candidate),
      installed: AVSpeechSynthesisVoice.speechVoices().map(candidate))
    return catalog.compactMap { item in
      guard AVSpeechSynthesisVoice(identifier: item.identifier) != nil else { return nil }
      let quality: String
      if #available(iOS 16.0, *), item.quality == AVSpeechSynthesisVoiceQuality.premium.rawValue {
        quality = "premium"
      } else {
        quality = item.quality == AVSpeechSynthesisVoiceQuality.enhanced.rawValue ? "enhanced" : "default"
      }
      return [
        "identifier": item.identifier, "name": item.name, "gender": item.gender, "quality": quality,
      ]
    }
  }

  var activity: VoxSpeechSynthesizerActivity {
    guard let synthesizer else { return .idle }
    // A paused synthesizer also reports isSpeaking (observed on the iOS 27
    // simulator), so the pause is read first.
    if synthesizer.isPaused {
      return .paused
    }
    return synthesizer.isSpeaking ? .speaking : .idle
  }

  private func candidate(_ voice: AVSpeechSynthesisVoice) -> VoxSpeechVoice {
    var eligible = true
    if #available(iOS 17.0, *) {
      // A Personal Voice is not approved (D12); a novelty voice is not a
      // voice to communicate with.
      eligible = voice.voiceTraits.isDisjoint(with: [.isPersonalVoice, .isNoveltyVoice])
    }
    return VoxSpeechVoice(
      identifier: voice.identifier, language: voice.language,
      quality: voice.quality.rawValue, eligible: eligible,
      gender: voice.gender == .male ? "male" : voice.gender == .female ? "female" : "unspecified",
      name: voice.name)
  }

  func speak(_ text: String, voiceIdentifier: String, pitch: Float) -> AnyObject? {
    guard let voice = AVSpeechSynthesisVoice(identifier: voiceIdentifier) else { return nil }
    let utterance = AVSpeechUtterance(string: text)
    utterance.voice = voice
    utterance.pitchMultiplier = pitch
    // VoiceOver's own voice and language must not replace the card's voice.
    utterance.prefersAssistiveTechnologySettings = false
    let synth = current()
    if synth.delegate == nil {
      // A fast first press takes priority over any unfinished buffer render.
      synth.stopSpeaking(at: .immediate)
      synth.delegate = self
    }
    synth.speak(utterance)
    return utterance
  }

  func stopImmediately() {
    synthesizer?.stopSpeaking(at: .immediate)
  }

  func reset() {
    synthesizer?.delegate = nil
    synthesizer = nil
  }

  private func forward(_ callback: Callback, _ utterance: AVSpeechUtterance) {
    queue.async { [weak self] in
      self?.onCallback?(callback, utterance)
    }
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
    forward(.start, utterance)
  }

  func speechSynthesizer(
    _ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance
  ) {
    forward(.finish, utterance)
  }

  func speechSynthesizer(
    _ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance
  ) {
    forward(.cancel, utterance)
  }

  func speechSynthesizer(
    _ synthesizer: AVSpeechSynthesizer, didPause utterance: AVSpeechUtterance
  ) {
    forward(.pause, utterance)
  }
}

/// The app's AVAudioSession: playback, so speech is audible with the Ring/Silent
/// switch on silent and follows the system volume; spoken audio; other audio is
/// ducked while the session is active and restored when it is released.
private final class SystemAudioSession: VoxSpeechAudioSession {
  private let session = AVAudioSession.sharedInstance()

  func activate() throws {
    try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
    try session.setActive(true)
  }

  func deactivate() throws {
    do {
      try session.setActive(false, options: .notifyOthersOnDeactivation)
    } catch let error as NSError where error.code == AVAudioSession.ErrorCode.isBusy.rawValue {
      // From iOS 8 to iOS 25 the session is deactivated anyway when audio I/O
      // is still running, and this error only reports it (AVAudioSession.h).
      logger.log("audio session deactivated while busy (isBusy)")
    }
  }
}

private final class QueueScheduler: VoxSpeechScheduling {
  private let queue: DispatchQueue

  init(queue: DispatchQueue) {
    self.queue = queue
  }

  func schedule(after delay: TimeInterval, _ action: @escaping () -> Void) {
    queue.asyncAfter(deadline: .now() + delay, execute: action)
  }
}

/// The native speech service of one TurboModule instance. Every call returns
/// at once; the work runs in order on one serial queue. Events reach
/// `eventHandler` on that queue, in the order the engine emits them.
@objc(VoxSpeechNative)
final class VoxSpeechNative: NSObject {
  private let queue = DispatchQueue(label: "it.marcocrupi.voxtacta.speech", qos: .userInitiated)
  private let engine: VoxSpeechEngine
  private let voices: SystemSpeechSynthesizer
  /// Read and cleared on `queue` only.
  private var eventHandler: (([String: String]) -> Void)?
  private var observers: [NSObjectProtocol] = []

  @objc init(eventHandler: @escaping ([String: String]) -> Void) {
    let synthesizer = SystemSpeechSynthesizer(queue: queue)
    voices = synthesizer
    var emit: (VoxSpeechEvent) -> Void = { _ in }
    engine = VoxSpeechEngine(
      synthesizer: synthesizer,
      audioSession: SystemAudioSession(),
      scheduler: QueueScheduler(queue: queue),
      // One audio session per process: an engine of a module invalidated by
      // a JavaScript reload and the engine of its replacement share it.
      ownership: .process,
      emit: { emit($0) },
      log: { message in logger.log("\(message, privacy: .public)") }
    )
    self.eventHandler = eventHandler
    super.init()

    // The engine logs every event with what caused it.
    emit = { [weak self] event in
      self?.eventHandler?(event.payload)
    }
    synthesizer.onCallback = { [weak engine] callback, utterance in
      switch callback {
      case .start: engine?.synthesizerDidStart(utterance)
      case .finish: engine?.synthesizerDidFinish(utterance)
      case .cancel: engine?.synthesizerDidCancel(utterance)
      case .pause: engine?.synthesizerDidPause(utterance)
      }
    }
    observeSystem()
  }

  deinit {
    observers.forEach(NotificationCenter.default.removeObserver)
  }

  @objc(prepare:preference:)
  func prepare(_ language: String, preference: String) {
    queue.async { [voices] in
      voices.prepare(language, preference: preference)
    }
  }

  @objc(listVoices:completion:)
  func listVoices(_ language: String, completion: @escaping ([[String: String]]) -> Void) {
    queue.async { [voices] in
      completion(voices.listVoices(language))
    }
  }

  @objc(voiceStatus:preference:completion:)
  func voiceStatus(_ language: String, preference: String, completion: @escaping (String) -> Void) {
    queue.async { [voices] in
      let choice = voices.selectVoice(language, preference: preference)
      completion(choice.map { $0.fallback ? "fallback" : "available" } ?? "missing")
    }
  }

  @objc(speak:text:language:preference:lowerPitch:preview:)
  func speak(
    _ requestId: String, text: String, language: String, preference: String,
    lowerPitch: Bool, preview: Bool
  ) {
    logger.log("speak \(requestId, privacy: .public) \(language, privacy: .public)")
    queue.async { [engine] in
      engine.speak(
        id: requestId, text: text, language: language, preference: preference,
        lowerPitch: lowerPitch, preview: preview)
    }
  }

  @objc(stop:)
  func stop(_ requestId: String) {
    logger.log("stop \(requestId, privacy: .public)")
    queue.async { [engine] in
      engine.stop(id: requestId)
    }
  }

  /// Stops speech and releases the audio session. Nothing more reaches
  /// JavaScript, which is being torn down.
  @objc func invalidate() {
    logger.log("invalidate")
    observers.forEach(NotificationCenter.default.removeObserver)
    observers = []
    queue.async { [self] in
      eventHandler = nil
      engine.invalidate()
    }
  }

  // MARK: - System notifications

  private func observeSystem() {
    let center = NotificationCenter.default
    // The app has one audio session, the shared instance, which the
    // synthesizer also uses. Its notifications are observed with any object
    // (object: nil), so that none is missed whatever object they carry.

    if #available(iOS 27.0, *) {
      observers.append(
        center.addObserver(
          forName: AVAudioSession.didBecomeInactiveNotification, object: nil, queue: nil
        ) { [weak self] notification in
          let context =
            notification.userInfo?[AVAudioSession.deactivationContextKey]
            as? AVAudioSession.DeactivationContext
          logger.log(
            "audio session inactive, source \(context.map { String($0.source.rawValue) } ?? "unknown", privacy: .public)"
          )
          // The app's own releases are not interruptions. A context that is
          // missing, or a source this SDK does not know, is taken for the
          // system's: the conservative reading.
          let signal: VoxSpeechSessionSignal
          switch context?.source {
          case .app?: return
          case .system?: signal = .inactiveBySystem
          default: signal = .inactiveWithoutContext
          }
          self?.onQueue { $0.audioSessionWasDeactivatedBySystem(signal) }
        })
    } else {
      observers.append(
        center.addObserver(
          forName: AVAudioSession.interruptionNotification, object: nil, queue: nil
        ) { [weak self] notification in
          guard
            let raw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
            AVAudioSession.InterruptionType(rawValue: raw) == .began
          else { return }
          logger.log("audio session interruption began")
          // The end of an interruption resumes nothing (no replay).
          self?.onQueue { $0.audioSessionWasDeactivatedBySystem(.interruptionBegan) }
        })
    }
    observers.append(
      center.addObserver(
        forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: nil
      ) { [weak self] _ in
        logger.log("media services were reset")
        self?.onQueue { $0.mediaServicesWereReset() }
      })
    observers.append(
      center.addObserver(
        forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: nil
      ) { [weak self] _ in
        logger.log("app entered the background")
        self?.onQueue { $0.appDidEnterBackground() }
      })
  }

  private func onQueue(_ action: @escaping (VoxSpeechEngine) -> Void) {
    queue.async { [engine] in
      action(engine)
    }
  }
}
