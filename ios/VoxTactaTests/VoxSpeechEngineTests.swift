import XCTest

// Unit tests of the VoxSpeech engine (ios/VoxTacta/Native/VoxSpeech/
// VoxSpeechEngine.swift, compiled into this bundle). The synthesizer, the
// audio session and time are fakes that record every call in one journal,
// so the tests check ordering, identity and audio ownership. They do not
// prove what AVFoundation or the device does: that needs the simulator and a
// physical iPad (docs/TESTING.md).

private final class Journal {
  var entries: [String] = []
  func add(_ entry: String) { entries.append(entry) }
}

private struct FakeError: Error {}

private final class FakeSynthesizer: VoxSpeechSynthesizing {
  final class Utterance {
    let text: String
    init(_ text: String) { self.text = text }
  }

  let journal: Journal
  var voices = ["it-IT": "voice.it-IT"]
  /// What the synthesizer reports when the engine reads its state: speaking
  /// after speak, idle after stop, as the iOS simulator showed; a test sets
  /// it to model a synthesizer that went quiet without a callback.
  var activity: VoxSpeechSynthesizerActivity = .idle
  /// Voices listed by voiceIdentifier but gone when speaking.
  var vanishedVoices: Set<String> = []
  private(set) var queue: [Utterance] = []
  /// Every utterance ever spoken, also those already removed.
  private(set) var all: [Utterance] = []
  private(set) var maxQueueLength = 0

  init(journal: Journal) { self.journal = journal }

  func selectVoice(_ language: String, preference: String) -> VoxSpeechChoice? {
    voices[language].map { VoxSpeechChoice(identifier: $0, fallback: preference != "automatic") }
  }

  private(set) var pitches: [Float] = []
  func speak(_ text: String, voiceIdentifier: String, pitch: Float) -> AnyObject? {
    pitches.append(pitch)
    guard !vanishedVoices.contains(voiceIdentifier) else { return nil }
    let utterance = Utterance(text)
    queue.append(utterance)
    all.append(utterance)
    maxQueueLength = max(maxQueueLength, queue.count)
    activity = .speaking
    journal.add("speak \(text) \(voiceIdentifier)")
    return utterance
  }

  func stopImmediately() {
    queue.removeAll()
    activity = .idle
    journal.add("stop")
  }

  func reset() {
    queue.removeAll()
    activity = .idle
    journal.add("reset")
  }

  /// The utterance with that text, as the delegate would name it.
  func utterance(_ text: String) -> Utterance {
    all.first { $0.text == text }!
  }

  /// The last utterance spoken, also when an earlier one had the same text.
  var last: Utterance { all.last! }
}

private final class FakeAudioSession: VoxSpeechAudioSession {
  let journal: Journal
  var activationError: Error?
  var deactivationErrors: [Error] = []
  private(set) var active = false

  init(journal: Journal) { self.journal = journal }

  func activate() throws {
    if let error = activationError {
      journal.add("activate failed")
      throw error
    }
    active = true
    journal.add("activate")
  }

  func deactivate() throws {
    if !deactivationErrors.isEmpty {
      journal.add("deactivate failed")
      throw deactivationErrors.removeFirst()
    }
    active = false
    journal.add("deactivate")
  }
}

private final class ManualScheduler: VoxSpeechScheduling {
  private struct Task {
    let time: TimeInterval
    let order: Int
    let action: () -> Void
  }

  private(set) var now: TimeInterval = 0
  private var tasks: [Task] = []
  private var count = 0

  func schedule(after delay: TimeInterval, _ action: @escaping () -> Void) {
    count += 1
    tasks.append(Task(time: now + delay, order: count, action: action))
  }

  /// Runs, in time order, every action due within `seconds`.
  func advance(by seconds: TimeInterval) {
    let target = now + seconds
    while let next = tasks.filter({ $0.time <= target })
      .min(by: { ($0.time, $0.order) < ($1.time, $1.order) })
    {
      tasks.removeAll { $0.order == next.order }
      now = next.time
      next.action()
    }
    now = target
  }
}

final class VoxSpeechEngineTests: XCTestCase {
  private var journal: Journal!
  private var synthesizer: FakeSynthesizer!
  private var session: FakeAudioSession!
  private var scheduler: ManualScheduler!
  private var events: [VoxSpeechEvent]!
  /// The engines' diagnostic log, in order.
  private var diagnostics: [String]!
  /// The process's audio session ownership, shared by every engine of a test.
  private var ownership: VoxSpeechSessionOwnership!
  private var engine: VoxSpeechEngine!

  override func setUp() {
    super.setUp()
    journal = Journal()
    synthesizer = FakeSynthesizer(journal: journal)
    session = FakeAudioSession(journal: journal)
    scheduler = ManualScheduler()
    events = []
    diagnostics = []
    ownership = VoxSpeechSessionOwnership()
    engine = makeEngine(synthesizer: synthesizer)
  }

  /// An engine on the test's audio session, scheduler and ownership, as the
  /// engines of successive module instances share the process's session.
  private func makeEngine(synthesizer: FakeSynthesizer) -> VoxSpeechEngine {
    VoxSpeechEngine(
      synthesizer: synthesizer,
      audioSession: session,
      scheduler: scheduler,
      ownership: ownership,
      emit: { [unowned self] event in
        self.events.append(event)
        self.journal.add("event \(event.payload["type"]!) \(event.payload["requestId"]!)")
      },
      log: { [unowned self] message in self.diagnostics.append(message) }
    )
  }

  private func speak(_ id: String, _ text: String, language: String = "it-IT") {
    engine.speak(id: id, text: text, language: language)
  }

  private func utterance(_ text: String) -> FakeSynthesizer.Utterance {
    synthesizer.utterance(text)
  }

  // MARK: - One request

  func testSpeaksTheTextWithTheExactLanguageVoiceAfterActivatingTheSession() {
    speak("r1", "Ho bisogno di una pausa")

    XCTAssertEqual(journal.entries, ["activate", "speak Ho bisogno di una pausa voice.it-IT"])
    XCTAssertEqual(events, [], "accepted is not started")
    XCTAssertTrue(session.active)
  }

  func testStartedOnlyWhenTheSynthesizerStartsThenFinished() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    XCTAssertEqual(events, [.started("r1")])

    engine.synthesizerDidFinish(utterance("Acqua"))
    XCTAssertEqual(events, [.started("r1"), .finished("r1")])
  }

  func testOnlyTheCurrentStartReportsTheActualVoiceFallback() {
    engine.speak(id: "r1", text: "bi", language: "it-IT", preference: "male")
    XCTAssertTrue(events.isEmpty)
    engine.synthesizerDidStart(utterance("bi"))
    XCTAssertEqual(events, [.started("r1", fallback: true)])
    XCTAssertEqual(events.last?.payload["voiceFallback"], "true")

    speak("r2", "ci")
    engine.synthesizerDidStart(utterance("bi"))
    engine.synthesizerDidStart(utterance("ci"))
    XCTAssertEqual(events.last, .started("r2"))
    XCTAssertNil(events.last?.payload["voiceFallback"])
  }

  func testTheSessionIsReleasedShortlyAfterTheLastRequestEnds() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    engine.synthesizerDidFinish(utterance("Acqua"))
    XCTAssertTrue(session.active, "kept briefly for a following card")

    scheduler.advance(by: 0.3)

    XCTAssertFalse(session.active)
    XCTAssertEqual(journal.entries.last, "deactivate")
  }

  func testAFinishWithoutAStartStillEndsTheRequest() {
    speak("r1", "Acqua")
    engine.synthesizerDidFinish(utterance("Acqua"))

    XCTAssertEqual(events, [.finished("r1")])
  }

  func testARepeatedStartIsReportedOnce() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    engine.synthesizerDidStart(utterance("Acqua"))

    XCTAssertEqual(events, [.started("r1")])
  }

  func testASystemCancelOfTheCurrentUtteranceEndsItAsCancelled() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    engine.synthesizerDidCancel(utterance("Acqua"))

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .system)])
    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active)
  }

  // MARK: - Replacement and stale callbacks

  func testANewRequestCancelsTheCurrentOneFirstAndKeepsOneUtteranceQueued() {
    speak("r1", "Sì")
    engine.synthesizerDidStart(utterance("Sì"))
    speak("r2", "No")

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .replaced)])
    XCTAssertEqual(
      journal.entries,
      [
        "activate", "speak Sì voice.it-IT", "event started r1",
        "stop", "event cancelled r1", "activate", "speak No voice.it-IT",
      ])
    XCTAssertEqual(synthesizer.maxQueueLength, 1, "no backlog")
    XCTAssertFalse(journal.entries.contains("deactivate"), "no release between cards")
  }

  func testRapidReplacementsIgnoreEveryLateCallbackOfReplacedUtterances() {
    speak("r1", "A")
    speak("r2", "B")
    speak("r3", "C")
    XCTAssertEqual(synthesizer.maxQueueLength, 1)

    // Late and out-of-order callbacks of A and B, also a delayed start.
    engine.synthesizerDidStart(utterance("A"))
    engine.synthesizerDidStart(utterance("B"))
    engine.synthesizerDidFinish(utterance("B"))
    engine.synthesizerDidCancel(utterance("A"))
    XCTAssertEqual(events, [.cancelled("r1", .replaced), .cancelled("r2", .replaced)])

    engine.synthesizerDidStart(utterance("C"))
    engine.synthesizerDidFinish(utterance("A"))
    engine.synthesizerDidFinish(utterance("C"))

    XCTAssertEqual(
      events,
      [
        .cancelled("r1", .replaced), .cancelled("r2", .replaced),
        .started("r3"), .finished("r3"),
      ])
  }

  func testEveryRequestSettlesExactlyOnce() {
    speak("r1", "A")
    speak("r2", "B")
    engine.stop(id: "r2")
    speak("r3", "C")
    engine.synthesizerDidCancel(utterance("B"))
    engine.synthesizerDidFinish(utterance("C"))
    engine.stop(id: "r3")
    scheduler.advance(by: 10)

    let terminal = events.filter {
      if case .started = $0 { return false }
      return true
    }
    XCTAssertEqual(
      terminal,
      [.cancelled("r1", .replaced), .cancelled("r2", .stopped), .finished("r3")])
  }

  func testASystemPauseOfTheCurrentUtteranceCancelsItWithoutResuming() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))

    engine.synthesizerDidPause(utterance("Acqua"))

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .interrupted)])
    XCTAssertEqual(journal.entries.suffix(2), ["stop", "event cancelled r1"], "no later resume")
    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active)
  }

  func testAPauseOfAReplacedUtteranceIsIgnored() {
    speak("r1", "A")
    speak("r2", "B")
    engine.synthesizerDidPause(utterance("A"))

    XCTAssertEqual(events, [.cancelled("r1", .replaced)])
    engine.synthesizerDidStart(utterance("B"))
    XCTAssertEqual(events.last, .started("r2"))
  }

  // MARK: - Stop

  func testStopCancelsTheCurrentRequestOnly() {
    speak("r1", "A")
    speak("r2", "B")
    engine.stop(id: "r1")
    XCTAssertEqual(events, [.cancelled("r1", .replaced)], "a stale stop does nothing")

    engine.stop(id: "r2")
    XCTAssertEqual(events.last, .cancelled("r2", .stopped))
    XCTAssertEqual(journal.entries.suffix(2), ["stop", "event cancelled r2"])
    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active)
  }

  // MARK: - Failures

  func testNoVoiceOfTheLanguageFailsWithoutSpeakingOrTouchingTheSession() {
    synthesizer.voices = ["en-US": "voice.en-US"]
    speak("r1", "Acqua")

    XCTAssertEqual(events, [.failed("r1", .voiceUnavailable)])
    XCTAssertEqual(journal.entries, ["event failed r1"], "no other language, no activation")
  }

  func testAVoiceThatVanishesBeforeSpeakingFailsAndReleasesTheSession() {
    synthesizer.vanishedVoices = ["voice.it-IT"]
    speak("r1", "Acqua")

    XCTAssertEqual(events, [.failed("r1", .voiceUnavailable)])
    scheduler.advance(by: 0.3)
    XCTAssertEqual(journal.entries, ["activate", "event failed r1", "deactivate"])
  }

  func testAnAudioSessionFailureFailsTheRequestAndSpeaksNothing() {
    session.activationError = FakeError()
    speak("r1", "Acqua")

    XCTAssertEqual(events, [.failed("r1", .audioSessionFailed)])
    XCTAssertFalse(journal.entries.contains { $0.hasPrefix("speak") })
    scheduler.advance(by: 1)
    XCTAssertFalse(journal.entries.contains("deactivate"), "nothing to release")
  }

  func testAFailedReplacementCancelsTheOldRequestAndReleasesItsSession() {
    speak("r1", "Sì")
    engine.synthesizerDidStart(utterance("Sì"))
    session.activationError = FakeError()
    speak("r2", "No")

    XCTAssertEqual(
      events, [.started("r1"), .cancelled("r1", .replaced), .failed("r2", .audioSessionFailed)])
    scheduler.advance(by: 0.3)
    XCTAssertEqual(journal.entries.last, "deactivate")
    // A late callback of the replaced request changes nothing.
    engine.synthesizerDidFinish(utterance("Sì"))
    XCTAssertEqual(events.count, 3)
  }

  func testAnEmptyRequestIsInvalid() {
    speak("r1", "  \n")

    XCTAssertEqual(events, [.failed("r1", .invalidRequest)])
    XCTAssertEqual(journal.entries, ["event failed r1"])
  }

  func testARequestThatNeverStartsFailsAfterTheStartTimeout() {
    speak("r1", "Acqua")
    scheduler.advance(by: 4.9)
    XCTAssertEqual(events, [])

    scheduler.advance(by: 0.1)

    XCTAssertEqual(events, [.failed("r1", .startTimeout)])
    XCTAssertTrue(journal.entries.contains("stop"))
    engine.synthesizerDidStart(utterance("Acqua"))
    XCTAssertEqual(events, [.failed("r1", .startTimeout)], "a later start is ignored")
    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active)
  }

  func testTheStartTimeoutOfAReplacedRequestNeverTouchesTheNewOne() {
    speak("r1", "A")
    scheduler.advance(by: 3)
    speak("r2", "B")
    scheduler.advance(by: 2.5)
    XCTAssertEqual(events, [.cancelled("r1", .replaced)])

    engine.synthesizerDidStart(utterance("B"))
    scheduler.advance(by: 10)
    XCTAssertEqual(events, [.cancelled("r1", .replaced), .started("r2")])
  }

  func testAStartedRequestHasNoTimeout() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    scheduler.advance(by: 60)

    XCTAssertEqual(events, [.started("r1")])
  }

  // MARK: - Interruptions, background, reset, invalidation

  func testAnInterruptionCancelsSpeechWhichIsNeverReplayed() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))

    engine.audioSessionWasDeactivatedBySystem(.inactiveBySystem)
    scheduler.advance(by: 60)

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .interrupted)])
    XCTAssertEqual(journal.entries.filter { $0.hasPrefix("speak") }.count, 1)
    // The notification is not evidence that the session the engine holds is
    // inactive now (it may be late), so the engine still releases it, once.
    XCTAssertEqual(journal.entries.filter { $0 == "deactivate" }.count, 1)
  }

  func testAnInterruptionWhileIdleStillReleasesTheSessionOnce() {
    speak("r1", "Acqua")
    engine.synthesizerDidFinish(utterance("Acqua"))
    engine.audioSessionWasDeactivatedBySystem(.inactiveBySystem)
    scheduler.advance(by: 5)

    XCTAssertEqual(events, [.finished("r1")])
    XCTAssertEqual(journal.entries.filter { $0 == "deactivate" }.count, 1)
    speak("r2", "No")
    XCTAssertEqual(journal.entries.suffix(2), ["activate", "speak No voice.it-IT"])
  }

  func testTheBackgroundCancelsSpeechAndReleasesTheSessionAtOnce() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))

    engine.appDidEnterBackground()

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .background)])
    XCTAssertEqual(journal.entries.suffix(3), ["stop", "event cancelled r1", "deactivate"])
    scheduler.advance(by: 60)
    XCTAssertEqual(journal.entries.filter { $0.hasPrefix("speak") }.count, 1, "no replay")
  }

  func testTheBackgroundReleasesASessionWaitingForItsRelease() {
    speak("r1", "Acqua")
    engine.synthesizerDidFinish(utterance("Acqua"))
    engine.appDidEnterBackground()

    XCTAssertFalse(session.active)
    scheduler.advance(by: 1)
    XCTAssertEqual(journal.entries.filter { $0 == "deactivate" }.count, 1)
  }

  func testAMediaServicesResetCancelsSpeechAndRecreatesTheSynthesizer() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))

    engine.mediaServicesWereReset()

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .system)])
    XCTAssertTrue(journal.entries.contains("reset"))
    speak("r2", "No")
    XCTAssertEqual(journal.entries.suffix(2), ["activate", "speak No voice.it-IT"])
  }

  func testInvalidationStopsSpeechReleasesTheSessionAndIgnoresLaterRequests() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))

    engine.invalidate()
    speak("r2", "No")

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .system)])
    XCTAssertEqual(journal.entries.suffix(3), ["stop", "event cancelled r1", "deactivate"])
    XCTAssertEqual(journal.entries.filter { $0.hasPrefix("speak") }.count, 1)
  }

  // MARK: - Audio session ownership

  func testANewRequestBeforeTheReleaseKeepsTheSession() {
    speak("r1", "Sì")
    engine.synthesizerDidFinish(utterance("Sì"))
    scheduler.advance(by: 0.2)
    speak("r2", "No")
    scheduler.advance(by: 1)

    XCTAssertFalse(journal.entries.contains("deactivate"), "never released under newer speech")
    engine.synthesizerDidFinish(utterance("No"))
    scheduler.advance(by: 0.3)
    XCTAssertEqual(journal.entries.last, "deactivate")
  }

  func testAFailedReleaseIsRetriedButNeverUnderNewerSpeech() {
    session.deactivationErrors = [FakeError()]
    speak("r1", "Sì")
    engine.synthesizerDidFinish(utterance("Sì"))
    scheduler.advance(by: 0.3)
    XCTAssertEqual(journal.entries.last, "deactivate failed")

    speak("r2", "No")
    scheduler.advance(by: 5)
    XCTAssertFalse(journal.entries.contains("deactivate"))

    engine.synthesizerDidFinish(utterance("No"))
    scheduler.advance(by: 0.3)
    XCTAssertEqual(journal.entries.last, "deactivate")
  }

  func testReleaseAttemptsAreBounded() {
    session.deactivationErrors = Array(repeating: FakeError(), count: 10)
    speak("r1", "Sì")
    engine.synthesizerDidFinish(utterance("Sì"))
    scheduler.advance(by: 60)

    XCTAssertEqual(journal.entries.filter { $0 == "deactivate failed" }.count, 3)
    XCTAssertTrue(session.active)
  }

  // MARK: - Watchdog of a started request (F-1)

  /// W-A: after its start the synthesizer stops speaking the utterance and
  /// reports nothing (no finish, cancel or pause).
  func testAnUtteranceDroppedWithoutACallbackFailsAfterTheGraceAndReleasesTheSession() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    synthesizer.activity = .idle

    scheduler.advance(by: 2)
    XCTAssertEqual(events, [.started("r1")], "within the grace a callback may still arrive")

    scheduler.advance(by: 1)
    XCTAssertEqual(events, [.started("r1"), .failed("r1", .completionUnconfirmed)])
    XCTAssertEqual(journal.entries.suffix(2), ["stop", "event failed r1"])
    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active)
    scheduler.advance(by: 3600)
    XCTAssertEqual(events.count, 2, "settled once, never as finished")
    XCTAssertEqual(journal.entries.filter { $0.hasPrefix("speak") }.count, 1, "no replay")
  }

  /// W-A as the reviewer ran it: no callback for an hour, while the
  /// synthesizer keeps reporting that it speaks.
  func testAnUtteranceStillSpeakingAtTheCeilingIsStoppedAndFails() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))

    scheduler.advance(by: 119)
    XCTAssertEqual(events, [.started("r1")])
    XCTAssertFalse(journal.entries.contains("stop"))

    scheduler.advance(by: 1)
    XCTAssertEqual(events, [.started("r1"), .failed("r1", .speechTimeout)])
    XCTAssertEqual(journal.entries.suffix(2), ["stop", "event failed r1"])
    scheduler.advance(by: 3600)
    XCTAssertFalse(session.active)
    XCTAssertEqual(events.count, 2)
  }

  func testLongSpeechBelowTheCeilingIsNeverInterruptedByThePolling() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    scheduler.advance(by: 110)

    engine.synthesizerDidFinish(utterance("Acqua"))
    scheduler.advance(by: 300)

    XCTAssertEqual(events, [.started("r1"), .finished("r1")])
    XCTAssertFalse(journal.entries.contains("stop"))
  }

  func testAPauseWithoutItsCallbackIsCancelledAsAnInterruptionAndNeverResumed() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    synthesizer.activity = .paused

    scheduler.advance(by: 2)
    XCTAssertEqual(events, [.started("r1")])

    scheduler.advance(by: 1)
    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .interrupted)])
    XCTAssertEqual(journal.entries.suffix(2), ["stop", "event cancelled r1"], "stopped, not resumed")
    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active)
  }

  func testQuietReadingsShorterThanTheGraceChangeNothing() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    synthesizer.activity = .idle
    scheduler.advance(by: 1)
    synthesizer.activity = .speaking
    scheduler.advance(by: 1)
    synthesizer.activity = .paused
    scheduler.advance(by: 2)
    synthesizer.activity = .speaking
    scheduler.advance(by: 10)
    XCTAssertEqual(events, [.started("r1")])

    engine.synthesizerDidFinish(utterance("Acqua"))
    XCTAssertEqual(events, [.started("r1"), .finished("r1")])
  }

  /// The usual end: the synthesizer is already idle when the finish callback,
  /// still on its way, arrives (both orders were seen on the simulator).
  func testAFinishArrivingWithinTheGraceIsTheOnlySettlement() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    synthesizer.activity = .idle
    scheduler.advance(by: 1)

    engine.synthesizerDidFinish(utterance("Acqua"))
    scheduler.advance(by: 300)

    XCTAssertEqual(events, [.started("r1"), .finished("r1")])
  }

  func testAStopWithinTheGraceSettlesOnceAsStopped() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    synthesizer.activity = .idle
    scheduler.advance(by: 1)

    engine.stop(id: "r1")
    scheduler.advance(by: 300)

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .stopped)])
  }

  func testAfterTheWatchdogSettlesLateCallbacksAndTimersChangeNothing() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    synthesizer.activity = .idle
    scheduler.advance(by: 3)
    XCTAssertEqual(events.last, .failed("r1", .completionUnconfirmed))

    engine.synthesizerDidStart(utterance("Acqua"))
    engine.synthesizerDidFinish(utterance("Acqua"))
    engine.synthesizerDidCancel(utterance("Acqua"))
    engine.synthesizerDidPause(utterance("Acqua"))
    scheduler.advance(by: 300)

    XCTAssertEqual(events, [.started("r1"), .failed("r1", .completionUnconfirmed)])
  }

  func testTheWatchdogAndCeilingOfAReplacedRequestNeverTouchTheNewOne() {
    speak("r1", "A")
    engine.synthesizerDidStart(utterance("A"))
    scheduler.advance(by: 100)
    speak("r2", "B")
    engine.synthesizerDidStart(utterance("B"))

    scheduler.advance(by: 119)
    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .replaced), .started("r2")])

    scheduler.advance(by: 1)
    XCTAssertEqual(events.last, .failed("r2", .speechTimeout), "r2's own ceiling, from its start")
  }

  func testTheReadingsOfAReplacedRequestNeverCountForTheNewOne() {
    speak("r1", "A")
    engine.synthesizerDidStart(utterance("A"))
    scheduler.advance(by: 0.5)
    speak("r2", "B")
    engine.synthesizerDidStart(utterance("B"))
    synthesizer.activity = .idle

    // r2 is read at 1.5, 2.5 and 3.5 s: only its own readings count.
    scheduler.advance(by: 2.5)
    XCTAssertEqual(events.last, .started("r2"))
    scheduler.advance(by: 0.5)
    XCTAssertEqual(events.last, .failed("r2", .completionUnconfirmed))
  }

  /// Before its start a request is watched by the start timeout only: right
  /// after speak the simulator's synthesizer still reports idle.
  func testBeforeItsStartARequestIsWatchedOnlyByTheStartTimeout() {
    speak("r1", "Acqua")
    synthesizer.activity = .idle

    scheduler.advance(by: 4)
    XCTAssertEqual(events, [])
    scheduler.advance(by: 1)
    XCTAssertEqual(events, [.failed("r1", .startTimeout)])
  }

  func testTheSameTextCanBeSpokenAgainAfterTheWatchdogEndedItsRequest() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(synthesizer.last)
    synthesizer.activity = .idle
    scheduler.advance(by: 3)

    speak("r2", "Acqua")
    XCTAssertEqual(journal.entries.suffix(2), ["activate", "speak Acqua voice.it-IT"])
    engine.synthesizerDidStart(synthesizer.last)
    engine.synthesizerDidFinish(synthesizer.last)

    XCTAssertEqual(
      events,
      [.started("r1"), .failed("r1", .completionUnconfirmed), .started("r2"), .finished("r2")])
  }

  // MARK: - System deactivations (F-2)

  /// W-B: a system deactivation processed after the engine activated the
  /// session again (a late or duplicate notification).
  func testALateSystemDeactivationAfterANewActivationCancelsAndStillReleases() {
    speak("r1", "Sì")
    engine.synthesizerDidStart(utterance("Sì"))
    engine.synthesizerDidFinish(utterance("Sì"))
    scheduler.advance(by: 0.3)
    speak("r2", "No")
    XCTAssertTrue(session.active)

    engine.audioSessionWasDeactivatedBySystem(.inactiveBySystem)
    XCTAssertEqual(events.last, .cancelled("r2", .interrupted))

    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active, "the session activated again is released")
    scheduler.advance(by: 60)
    XCTAssertEqual(journal.entries.filter { $0.hasPrefix("speak") }.count, 2, "no replay")
  }

  func testTheReleaseAfterAnInterruptionNeverCutsANewerRequest() {
    speak("r1", "Sì")
    engine.synthesizerDidStart(utterance("Sì"))
    engine.audioSessionWasDeactivatedBySystem(.interruptionBegan)
    scheduler.advance(by: 0.2)
    speak("r2", "No")
    engine.synthesizerDidStart(utterance("No"))

    scheduler.advance(by: 5)

    XCTAssertFalse(journal.entries.contains("deactivate"))
    XCTAssertTrue(session.active)
    XCTAssertEqual(events.last, .started("r2"))
  }

  func testAReleaseFailingAfterAnInterruptionIsRetriedABoundedNumberOfTimes() {
    session.deactivationErrors = Array(repeating: FakeError(), count: 10)
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    engine.audioSessionWasDeactivatedBySystem(.inactiveWithoutContext)

    scheduler.advance(by: 60)

    XCTAssertEqual(journal.entries.filter { $0 == "deactivate failed" }.count, 3)
  }

  func testASystemDeactivationWhileIdleRetriesAnAbandonedRelease() {
    session.deactivationErrors = Array(repeating: FakeError(), count: 3)
    speak("r1", "Acqua")
    engine.synthesizerDidFinish(utterance("Acqua"))
    scheduler.advance(by: 10)
    XCTAssertTrue(session.active, "released after three failures: abandoned")

    engine.audioSessionWasDeactivatedBySystem(.inactiveBySystem)
    scheduler.advance(by: 0.3)

    XCTAssertFalse(session.active)
    XCTAssertEqual(events, [.finished("r1")])
  }

  func testAPauseAndALateInterruptionSignalSettleTheRequestOnce() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    engine.synthesizerDidPause(utterance("Acqua"))
    engine.audioSessionWasDeactivatedBySystem(.inactiveBySystem)

    scheduler.advance(by: 10)

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .interrupted)])
    XCTAssertEqual(journal.entries.filter { $0 == "deactivate" }.count, 1)
  }

  func testAnInterruptionSignalBeforeLateSynthesizerCallbacksSettlesTheRequestOnce() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    engine.audioSessionWasDeactivatedBySystem(.interruptionBegan)
    engine.synthesizerDidPause(utterance("Acqua"))
    engine.synthesizerDidCancel(utterance("Acqua"))

    scheduler.advance(by: 10)

    XCTAssertEqual(events, [.started("r1"), .cancelled("r1", .interrupted)])
    XCTAssertEqual(journal.entries.filter { $0 == "deactivate" }.count, 1)
  }

  func testALateMediaServicesResetAfterANewActivationStillReleases() {
    speak("r1", "Sì")
    engine.synthesizerDidFinish(utterance("Sì"))
    scheduler.advance(by: 0.3)
    speak("r2", "No")

    engine.mediaServicesWereReset()
    XCTAssertEqual(events.last, .cancelled("r2", .system))

    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active)
  }

  // MARK: - Engines of successive module instances (F-3)

  /// W-C: the release of an invalidated engine fails; a newer engine then
  /// speaks on the same, process-wide audio session.
  func testAnInvalidatedEngineNeverRetriesItsReleaseUnderANewerEngine() {
    speak("a1", "Sì")
    engine.synthesizerDidStart(utterance("Sì"))
    session.deactivationErrors = [FakeError()]
    engine.invalidate()
    XCTAssertEqual(journal.entries.last, "deactivate failed")
    scheduler.advance(by: 0.5)

    let newerSynthesizer = FakeSynthesizer(journal: journal)
    let newer = makeEngine(synthesizer: newerSynthesizer)
    newer.speak(id: "b1", text: "No", language: "it-IT")
    newer.synthesizerDidStart(newerSynthesizer.last)
    scheduler.advance(by: 10)

    XCTAssertTrue(session.active, "the newer engine's speech keeps the session")
    XCTAssertEqual(
      journal.entries.filter { $0.hasPrefix("deactivate") }, ["deactivate failed"],
      "no retry after invalidation")

    newer.synthesizerDidFinish(newerSynthesizer.last)
    scheduler.advance(by: 0.3)
    XCTAssertFalse(session.active, "the newer engine releases it")
  }

  func testInvalidationCancelsAPendingRetryAndTriesOnceWithoutRetrying() {
    session.deactivationErrors = Array(repeating: FakeError(), count: 10)
    speak("r1", "Sì")
    engine.synthesizerDidFinish(utterance("Sì"))
    scheduler.advance(by: 0.3)
    XCTAssertEqual(journal.entries.last, "deactivate failed")

    engine.invalidate()
    scheduler.advance(by: 60)

    XCTAssertEqual(journal.entries.filter { $0 == "deactivate failed" }.count, 2)
  }

  /// The engines run on different queues with no order between them: the
  /// old engine's invalidation can run after the newer engine activated.
  func testAnOldEngineNeverReleasesASessionANewerEngineActivatedSince() {
    speak("a1", "Sì")
    engine.synthesizerDidStart(utterance("Sì"))
    let newerSynthesizer = FakeSynthesizer(journal: journal)
    let newer = makeEngine(synthesizer: newerSynthesizer)
    newer.speak(id: "b1", text: "No", language: "it-IT")
    newer.synthesizerDidStart(newerSynthesizer.last)

    engine.invalidate()
    scheduler.advance(by: 10)

    XCTAssertFalse(journal.entries.contains("deactivate"))
    XCTAssertTrue(session.active)
    newer.synthesizerDidFinish(newerSynthesizer.last)
    scheduler.advance(by: 0.3)
    XCTAssertEqual(journal.entries.filter { $0 == "deactivate" }.count, 1)
  }

  func testAPendingReleaseOfAnOldEngineSkipsASessionANewerEngineActivated() {
    speak("a1", "Sì")
    engine.synthesizerDidFinish(utterance("Sì"))
    let newerSynthesizer = FakeSynthesizer(journal: journal)
    let newer = makeEngine(synthesizer: newerSynthesizer)
    newer.speak(id: "b1", text: "No", language: "it-IT")

    scheduler.advance(by: 5)

    XCTAssertFalse(journal.entries.contains("deactivate"))
    XCTAssertTrue(diagnostics.contains("audio session release skipped: a newer engine activated it"))
  }

  func testAfterInvalidationNothingReachesTheSessionTheSynthesizerOrJavaScript() {
    speak("r1", "Acqua")
    engine.synthesizerDidStart(utterance("Acqua"))
    engine.invalidate()
    let journalAfterInvalidation = journal.entries
    let eventsAfterInvalidation = events

    engine.audioSessionWasDeactivatedBySystem(.inactiveBySystem)
    engine.appDidEnterBackground()
    engine.mediaServicesWereReset()
    engine.synthesizerDidStart(utterance("Acqua"))
    engine.synthesizerDidFinish(utterance("Acqua"))
    engine.stop(id: "r1")
    speak("r2", "No")
    scheduler.advance(by: 300)

    XCTAssertEqual(journal.entries, journalAfterInvalidation)
    XCTAssertEqual(events, eventsAfterInvalidation)
  }

  // MARK: - Diagnostics (F-4)

  func testEachWayARequestEndsIsLoggedWithItsOwnSource() {
    let ends: [(String, String, (AnyObject) -> Void)] = [
      ("finished r1", "synthesizer.didFinish", { self.engine.synthesizerDidFinish($0) }),
      ("cancelled r2 system", "synthesizer.didCancel", { self.engine.synthesizerDidCancel($0) }),
      ("cancelled r3 interrupted", "synthesizer.didPause", { self.engine.synthesizerDidPause($0) }),
      (
        "cancelled r4 interrupted", "session.inactive.system",
        { _ in self.engine.audioSessionWasDeactivatedBySystem(.inactiveBySystem) }
      ),
      (
        "cancelled r5 interrupted", "session.inactive.unknown",
        { _ in self.engine.audioSessionWasDeactivatedBySystem(.inactiveWithoutContext) }
      ),
      (
        "cancelled r6 interrupted", "session.interruption.began",
        { _ in self.engine.audioSessionWasDeactivatedBySystem(.interruptionBegan) }
      ),
      ("cancelled r7 system", "session.mediaServicesReset", { _ in self.engine.mediaServicesWereReset() }),
      ("cancelled r8 background", "app.background", { _ in self.engine.appDidEnterBackground() }),
      ("cancelled r9 stopped", "request.stop", { _ in self.engine.stop(id: "r9") }),
      (
        "failed r10 completionUnconfirmed", "watchdog.idle",
        { _ in
          self.synthesizer.activity = .idle
          self.scheduler.advance(by: 3)
        }
      ),
      (
        "cancelled r11 interrupted", "watchdog.paused",
        { _ in
          self.synthesizer.activity = .paused
          self.scheduler.advance(by: 3)
        }
      ),
      ("failed r12 speechTimeout", "watchdog.ceiling", { _ in self.scheduler.advance(by: 120) }),
    ]
    for (index, end) in ends.enumerated() {
      speak("r\(index + 1)", "Testo \(index + 1)")
      engine.synthesizerDidStart(synthesizer.last)
      end.2(synthesizer.last)
      scheduler.advance(by: 1)
    }
    speak("r13", "Testo 13")
    speak("r14", "Testo 14")
    scheduler.advance(by: 5)

    for (event, source, _) in ends {
      XCTAssertTrue(diagnostics.contains("event \(event) via \(source)"), "\(event) via \(source)")
    }
    XCTAssertTrue(diagnostics.contains("event cancelled r13 replaced via request.replaced"))
    XCTAssertTrue(diagnostics.contains("event failed r14 startTimeout via start.timeout"))
    XCTAssertFalse(diagnostics.contains { $0.contains("Testo") }, "never what is spoken")
  }

  func testAFailedReleaseIsLoggedWithItsErrorAndNeverAsReleased() {
    session.deactivationErrors = Array(repeating: FakeError(), count: 3)
    speak("r1", "Acqua")
    engine.synthesizerDidFinish(utterance("Acqua"))
    scheduler.advance(by: 10)

    let releases = diagnostics.filter { $0.hasPrefix("audio session release") }
    XCTAssertEqual(releases.count, 4)
    guard releases.count == 4 else { return }
    XCTAssertTrue(releases[0].hasPrefix("audio session release attempt 1 failed: "))
    XCTAssertTrue(releases[2].hasPrefix("audio session release attempt 3 failed: "))
    XCTAssertEqual(
      releases[3], "audio session release abandoned after 3 attempts; kept until the next request ends")
    XCTAssertFalse(diagnostics.contains("audio session released"))
  }

  func testAFailedReleaseAfterInvalidationIsLoggedAsNotRetried() {
    speak("r1", "Acqua")
    session.deactivationErrors = [FakeError()]
    engine.invalidate()

    XCTAssertTrue(
      diagnostics.contains { $0.hasPrefix("audio session release attempt 1 failed: ") })
    XCTAssertTrue(diagnostics.contains("audio session release not retried after invalidation"))
    XCTAssertFalse(diagnostics.contains("audio session released"))
  }

  // MARK: - Voice selection

  private func voice(
    _ identifier: String, _ language: String = "it-IT", quality: Int = 1, eligible: Bool = true
  ) -> VoxSpeechVoice {
    VoxSpeechVoice(identifier: identifier, language: language, quality: quality, eligible: eligible)
  }

  func testNamedVoiceWinsEvenWithoutGenderAndNeverEscapesTheLocale() {
    var system = voice("default", quality: 3)
    system.gender = "female"
    let local = voice("named", "IT_it")
    let excluded = voice("blocked", eligible: false)
    let other = voice("other", "it-CH")
    let installed = [excluded, local, other, system, local]
    let catalog = VoxSpeechVoiceSelection.catalog(
      for: "it-IT", proposed: system, installed: installed)
    XCTAssertEqual(catalog.map(\.identifier).sorted(), ["default", "named"])
    func select(_ id: String, _ candidates: [VoxSpeechVoice]) -> VoxSpeechChoice? {
      VoxSpeechVoiceSelection.select(
        for: "it-IT", preference: "id:" + id, proposed: system, installed: candidates)
    }
    for id in ["named", "blocked", "other", "removed", "default"] {
      let found = id == "named" || id == "default"
      XCTAssertEqual(select(id, installed),
        VoxSpeechChoice(identifier: found ? id : "default", fallback: !found))
    }
    XCTAssertEqual(select("named", []), VoxSpeechChoice(identifier: "default", fallback: true))
    XCTAssertEqual(select("named", [local]), VoxSpeechChoice(identifier: "named", fallback: false))
  }

  func testPreviewWillNotSubstituteAndPitchIsPerRequest() {
    engine.speak(id: "p", text: "test", language: "it-IT", preference: "id:gone", preview: true)
    XCTAssertEqual(events, [.failed("p", .voiceUnavailable)])
    XCTAssertTrue(synthesizer.all.isEmpty)
    engine.speak(id: "q", text: "test", language: "it-IT", lowerPitch: true, preview: true)
    engine.speak(id: "r", text: "test", language: "it-IT", preference: "id:gone")
    engine.speak(id: "s", text: "test", language: "it-IT", lowerPitch: true)
    XCTAssertEqual(synthesizer.pitches, [0.8, 1, 0.8])
  }

  func testVoicePreferenceAndTemporaryFallback() {
    var male = voice("male", "es-ES")
    male.gender = "male"
    var female = voice("female", "es-ES", quality: 3)
    female.gender = "female"
    let unknown = voice("unknown", "es-ES")
    func choice(_ voices: [VoxSpeechVoice]) -> VoxSpeechChoice? {
      VoxSpeechVoiceSelection.select(for: "es-ES", preference: "male", proposed: female, installed: voices)
    }
    XCTAssertEqual(choice([unknown, male]), VoxSpeechChoice(identifier: "male", fallback: false))
    XCTAssertEqual(choice([unknown]), VoxSpeechChoice(identifier: "female", fallback: true))
    XCTAssertEqual(choice([male, female])?.identifier, "male")
    XCTAssertEqual(VoxSpeechVoiceSelection.select(for: "es-ES", preference: "female",
      proposed: male, installed: [female])?.identifier, "female")
    XCTAssertNil(VoxSpeechVoiceSelection.select(for: "en-US", preference: "male",
      proposed: male, installed: [female, voice("blocked", "en-US", eligible: false)]))
    XCTAssertEqual(VoxSpeechEvent.started("r", fallback: true).payload["voiceFallback"], "true")
  }

  func testTheProposedVoiceIsUsedWhenItIsEligibleAndOfExactlyTheLanguage() {
    XCTAssertEqual(
      VoxSpeechVoiceSelection.identifier(
        for: "it-IT", proposed: voice("proposed", "it_it"),
        installed: [voice("premium", quality: 3), voice("proposed", "it_it")]),
      "proposed")
  }

  func testAnIneligibleProposedVoiceIsNeverUsed() {
    XCTAssertEqual(
      VoxSpeechVoiceSelection.identifier(
        for: "it-IT", proposed: voice("personal", quality: 3, eligible: false),
        installed: [voice("personal", quality: 3, eligible: false), voice("compact")]),
      "compact")
  }

  func testTheFallbackIsTheBestEligibleVoiceWhateverTheListingOrder() {
    let installed = [
      voice("b", quality: 2), voice("a", quality: 2), voice("c", quality: 1),
      voice("z", quality: 3, eligible: false), voice("en", "en-US", quality: 3),
    ]
    func permutations(_ items: [VoxSpeechVoice]) -> [[VoxSpeechVoice]] {
      guard let first = items.first else { return [[]] }
      return permutations(Array(items.dropFirst())).flatMap { rest in
        (0...rest.count).map { index in
          var permutation = rest
          permutation.insert(first, at: index)
          return permutation
        }
      }
    }
    for order in permutations(installed) {
      XCTAssertEqual(
        VoxSpeechVoiceSelection.identifier(for: "it-IT", proposed: nil, installed: order), "a")
    }
  }

  func testNoVoiceOfAnotherLanguageOrRegionIsEverChosen() {
    XCTAssertNil(
      VoxSpeechVoiceSelection.identifier(
        for: "it-IT", proposed: voice("en", "en-US", quality: 3),
        installed: [voice("ch", "it-CH", quality: 3), voice("it", "it"), voice("en", "en-US")]))
  }

  // MARK: - JavaScript contract

  func testEventPayloadsMatchTheJavaScriptContract() {
    XCTAssertEqual(VoxSpeechEvent.started("r").payload, ["requestId": "r", "type": "started"])
    XCTAssertEqual(VoxSpeechEvent.finished("r").payload, ["requestId": "r", "type": "finished"])
    XCTAssertEqual(
      VoxSpeechEvent.cancelled("r", .interrupted).payload,
      ["requestId": "r", "type": "cancelled", "reason": "interrupted"])
    XCTAssertEqual(
      VoxSpeechEvent.failed("r", .voiceUnavailable).payload,
      ["requestId": "r", "type": "failed", "error": "voiceUnavailable"])
    XCTAssertEqual(
      [VoxSpeechCancelReason.replaced, .stopped, .interrupted, .background, .system].map(\.rawValue),
      ["replaced", "stopped", "interrupted", "background", "system"])
    XCTAssertEqual(
      [VoxSpeechError.voiceUnavailable, .audioSessionFailed, .startTimeout, .invalidRequest].map(
        \.rawValue),
      ["voiceUnavailable", "audioSessionFailed", "startTimeout", "invalidRequest"])
  }
}
