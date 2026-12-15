import Darwin
import Foundation
import os

// The system side of VoxStorage: the library directory in Application
// Support, the process-wide serial queue and the logs, wired to
// VoxStorageEngine. The TurboModule (VoxStorage.mm) forwards each call here
// and resolves its promise with the dictionary given back; nothing rejects.
// Logs name the operation, the outcome and the system error, never the
// content of a document.

private let logger = Logger(subsystem: "it.marcocrupi.voxtacta", category: "VoxStorage")

@objc(VoxStorageNative)
final class VoxStorageNative: NSObject {
  /// One queue and one engine for the whole process. A JavaScript reload
  /// creates a new module instance, but its calls run on the same queue, in
  /// call order, after every call still running, so a read made after a
  /// late write sees what that write left.
  private static let queue = DispatchQueue(
    label: "it.marcocrupi.voxtacta.storage", qos: .userInitiated)
  private static let engine: VoxStorageEngine? = makeEngine()

  private static func makeEngine() -> VoxStorageEngine? {
    guard
      let support = FileManager.default.urls(
        for: .applicationSupportDirectory, in: .userDomainMask
      ).first
    else {
      logger.error("no Application Support directory")
      return nil
    }
    let engine = VoxStorageEngine(
      root: support.appendingPathComponent("VoxTacta", isDirectory: true))
    #if DEBUG
      VoxStorageDebugFault.install(on: engine)
    #endif
    return engine
  }

  private static func document(_ kind: String) -> VoxStorageDocument? {
    VoxStorageDocument(rawValue: kind)
  }

  @objc static func readDocuments(_ completion: @escaping (NSDictionary) -> Void) {
    queue.async {
      guard let engine else {
        let unavailable: NSDictionary = ["status": "unreadable", "detail": "noDirectory"]
        completion(["current": unavailable, "recovery": unavailable])
        return
      }
      let confirming = engine.needsConfirmation
      let current = engine.read(.current)
      if engine.needsConfirmation {
        logger.error("directory confirmation failed")
        completion(["current": payload(current), "recovery": payload(current)])
        return
      }
      if confirming { logger.info("directory confirmation succeeded") }
      let recovery = engine.read(.recovery)
      logger.info(
        "read current \(describe(current), privacy: .public), recovery \(describe(recovery), privacy: .public)"
      )
      completion(["current": payload(current), "recovery": payload(recovery)])
    }
  }

  @objc(writeDocument:text:completion:)
  static func writeDocument(
    _ kind: String, text: String, completion: @escaping (NSDictionary) -> Void
  ) {
    queue.async {
      guard let engine, let document = document(kind) else {
        logger.error("write \(kind, privacy: .public) refused")
        completion(["status": "failed", "detail": "EINVAL"])
        return
      }
      let outcome = engine.write(document, text: text)
      switch outcome {
      case .written:
        logger.info("write \(kind, privacy: .public) written")
        completion(["status": "written"])
      case .failed(let detail):
        logger.error("write \(kind, privacy: .public) failed \(detail, privacy: .public)")
        completion(["status": "failed", "detail": detail])
      case .unknown(let detail):
        logger.error("write \(kind, privacy: .public) unknown \(detail, privacy: .public)")
        completion(["status": "unknown", "detail": detail])
      }
    }
  }

  @objc(preserveDocument:evidenceId:completion:)
  static func preserveDocument(
    _ kind: String, evidenceId: String, completion: @escaping (NSDictionary) -> Void
  ) {
    queue.async {
      guard let engine, let document = document(kind) else {
        logger.error("preserve \(kind, privacy: .public) refused")
        completion(["status": "failed", "detail": "EINVAL"])
        return
      }
      let outcome = engine.preserve(document, evidenceId: evidenceId)
      switch outcome {
      case .preserved:
        logger.info(
          "preserve \(kind, privacy: .public) as evidence \(evidenceId, privacy: .public)")
        completion(["status": "preserved"])
      case .missing:
        logger.info("preserve \(kind, privacy: .public) missing")
        completion(["status": "missing"])
      case .failed(let detail):
        logger.error("preserve \(kind, privacy: .public) failed \(detail, privacy: .public)")
        completion(["status": "failed", "detail": detail])
      case .unknown(let detail):
        logger.error("preserve \(kind, privacy: .public) unknown \(detail, privacy: .public)")
        completion(["status": "unknown", "detail": detail])
      }
    }
  }

  @objc static func inspectStore(_ completion: @escaping (NSDictionary) -> Void) {
    queue.async {
      guard let engine else {
        completion(["status": "failed", "detail": "noDirectory"])
        return
      }
      switch engine.inspect() {
      case .listed(let documents, let images):
        logger.info(
          "inspect \(documents.count, privacy: .public) entries, \(images.count, privacy: .public) images"
        )
        completion(["status": "listed", "documents": documents, "images": images])
      case .failed(let detail):
        logger.error("inspect failed \(detail, privacy: .public)")
        completion(["status": "failed", "detail": detail])
      }
    }
  }

  @objc static func generateIdentifier() -> String {
    VoxStorageEngine.generateIdentifier()
  }

  private static func payload(_ read: VoxStorageRead) -> NSDictionary {
    switch read {
    case .missing:
      return ["status": "missing"]
    case .unreadable(let detail):
      return ["status": "unreadable", "detail": detail]
    case .notText(let count):
      return ["status": "notText", "byteCount": count]
    case .text(let text):
      return ["status": "text", "text": text]
    }
  }

  /// The outcome of a read for the logs, without the content.
  private static func describe(_ read: VoxStorageRead) -> String {
    switch read {
    case .missing: return "missing"
    case .unreadable(let detail): return "unreadable \(detail)"
    case .notText(let count): return "notText \(count) bytes"
    case .text(let text): return "text \(text.utf8.count) bytes"
    }
  }
}

#if DEBUG
  /// Debug builds only, for the simulator qualification (docs/TESTING.md):
  /// VOXTACTA_STORAGE_FAULT=<operation>:<step>:<action> acts once per comma-separated entry, just
  /// before that step of that operation. The operation is write-current,
  /// write-recovery, preserve-current, preserve-recovery or confirm; the step one of
  /// VoxStorageStep; the action `terminate` (the process kills itself with
  /// SIGKILL, as a crash would end it) or an error name (EIO, ENOSPC,
  /// EACCES) that the step then fails with. Release builds contain none of
  /// this.
  enum VoxStorageDebugFault {
    static let variable = "VOXTACTA_STORAGE_FAULT"

    static func install(on engine: VoxStorageEngine) {
      guard let value = ProcessInfo.processInfo.environment[variable] else { return }
      let codes: [String: Int32] = ["EIO": EIO, "ENOSPC": ENOSPC, "EACCES": EACCES]
      var faults: [(String, VoxStorageStep, String)] = []
      for entry in value.split(separator: ",") {
        let parts = entry.split(separator: ":").map(String.init)
        guard parts.count == 3, let step = VoxStorageStep(rawValue: parts[1]),
          parts[2] == "terminate" || codes[parts[2]] != nil
        else {
          logger.error("ignored invalid storage fault")
          return
        }
        faults.append((parts[0], step, parts[2]))
      }
      logger.notice("debug fault armed")
      engine.faultHook = { currentOperation, currentStep in
        guard let (operation, step, action) = faults.first,
          currentOperation == operation, currentStep == step else { return nil }
        faults.removeFirst()
        if action == "terminate" {
          logger.notice(
            "debug fault: terminating before \(operation, privacy: .public) \(step.rawValue, privacy: .public)"
          )
          // SIGKILL may reach another thread first; this one must not run
          // the step meanwhile, so it waits for the end of the process.
          kill(getpid(), SIGKILL)
          while true {
            pause()
          }
        }
        logger.notice(
          "debug fault: \(action, privacy: .public) at \(operation, privacy: .public) \(step.rawValue, privacy: .public)"
        )
        return codes[action]
      }
    }
  }
#endif
