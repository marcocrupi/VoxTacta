import Darwin
import Foundation
import os
import PhotosUI
import UniformTypeIdentifiers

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

  // Only the first pair read in this process can authorize collection.
  // A reload, a second read or a write closes the window permanently.
  private enum Collection { case initial, eligible, closed }
  private static var collection = Collection.initial
  // Picker UI never blocks the storage queue. If another caller (e.g. a
  // reloaded bridge) reaches storage first, discard the stale selection.
  private static var picking: String?

  private static let predictionQueue = DispatchQueue(label: "it.marcocrupi.voxtacta.prediction")
  private static let prediction = FileManager.default.urls(
    for: .applicationSupportDirectory, in: .userDomainMask
  ).first.map { VoxStorageEngine(root: $0.appendingPathComponent("VoxPrediction", isDirectory: true)) }

  private static let keyboard = FileManager.default.urls(
    for: .applicationSupportDirectory, in: .userDomainMask
  ).first.map { VoxStorageEngine(root: $0.appendingPathComponent("VoxKeyboard", isDirectory: true)) }

  @objc(readLayout:)
  static func readLayout(_ completion: @escaping (NSDictionary) -> Void) {
    predictionQueue.async {
      completion(payload(keyboard?.readLayout() ?? .unreadable("directory")))
    }
  }

  @objc(writeLayout:completion:)
  static func writeLayout(_ text: String, completion: @escaping (NSDictionary) -> Void) {
    predictionQueue.async {
      completion(["status": keyboard?.writeLayout(text) == .written ? "written" : "failed"])
    }
  }

  @objc(readWelcome:)
  static func readWelcome(_ completion: @escaping (NSDictionary) -> Void) {
    predictionQueue.async {
      completion(payload(keyboard?.readWelcome() ?? .unreadable("directory")))
    }
  }

  @objc(writeWelcome:completion:)
  static func writeWelcome(_ text: String, completion: @escaping (NSDictionary) -> Void) {
    predictionQueue.async {
      completion(["status": keyboard?.writeWelcome(text) == .written ? "written" : "failed"])
    }
  }

  @objc(readAdaptive:)
  static func readAdaptive(_ completion: @escaping (NSDictionary) -> Void) {
    predictionQueue.async {
      completion(payload(prediction?.readAdaptive() ?? .unreadable("directory")))
    }
  }

  @objc(writeAdaptive:completion:)
  static func writeAdaptive(_ text: String, completion: @escaping (NSDictionary) -> Void) {
    predictionQueue.async {
      completion(["status": prediction?.writeAdaptive(text) == .written ? "written" : "failed"])
    }
  }

  @objc(lastExport:)
  static func lastExport(_ completion: @escaping (NSDictionary) -> Void) {
    queue.async {
      completion(["status": "exported", "detail": UserDefaults.standard.string(forKey: "lastExport") ?? ""])
    }
  }

  @objc(discardBackup:completion:)
  static func discardBackup(_ token: String, completion: @escaping (NSDictionary) -> Void) {
    queue.async {
      try? Backup(token).discard()
      completion(["status": "discarded"])
    }
  }

  @objc(installBackup:assets:targets:completion:)
  static func installBackup(_ token: String, assets: String, targets: String,
                            completion: @escaping (NSDictionary) -> Void) {
    queue.async {
      picking = nil
      collection = .closed
      guard let engine, !engine.needsConfirmation else { completion(["status": "failed"]); return }
      do {
        try Backup(token).install(engine, assets: assets, targets: targets)
        completion(["status": "installed"])
      } catch { completion(["status": "failed"]) }
    }
  }

  @objc(exportBackup:metadata:assets:completion:)
  static func exportBackup(_ text: String, metadata: String, assets: String,
                           completion: @escaping (NSDictionary) -> Void) {
    chooseBackup(generateIdentifier(), assets: assets, completion: completion) { backup, engine in
      try backup.create(engine, text: text, metadata: metadata, assets: assets)
    }
  }

  @objc(openBackup:assets:completion:)
  static func openBackup(_ token: String, assets: String, completion: @escaping (NSDictionary) -> Void) {
    chooseBackup(token, assets: assets, completion: completion, create: nil)
  }

  private static func chooseBackup(_ token: String, assets: String, completion: @escaping (NSDictionary) -> Void,
                                   create: ((Backup, VoxStorageEngine) throws -> URL)?) {
    queue.async {
      guard let engine, !engine.needsConfirmation, let backup = try? Backup(token) else {
        completion(["status": "failed"])
        return
      }
      do {
        if create == nil { try backup.checkCurrent(engine, assets) }
        let output = try create?(backup, engine)
        DispatchQueue.main.async {
          BackupPicker.present(output, backup: backup) { result in
            queue.async {
              if result["status"] as? String == "exported" {
                UserDefaults.standard.set(String(Int64(Date().timeIntervalSince1970 * 1000)), forKey: "lastExport")
              }
              if result["status"] as? String != "staged" { backup.discard() }
              completion(result)
            }
          }
        }
      } catch {
        backup.discard()
        completion(["status": "failed"])
      }
    }
  }

  @objc static func imagesDirectory() -> String {
    engine?.imagesDirectory.absoluteString ?? ""
  }

  @objc(collectImages:completion:)
  static func collectImages(_ keep: String, completion: @escaping (NSDictionary) -> Void) {
    queue.async {
      picking = nil
      defer { collection = .closed }
      guard collection == .eligible, let engine,
        let ids = try? JSONDecoder().decode([String].self, from: Data(keep.utf8))
      else { completion(["status": "skipped"]); return }
      engine.collectImages(keeping: Set(ids))
      completion(["status": "attempted"])
    }
  }

  @objc(importImage:id:completion:)
  static func importImage(_ source: String, id: String, completion: @escaping (NSDictionary) -> Void) {
    queue.async {
      picking = id
      collection = .closed
      DispatchQueue.main.async {
        CardImagePicker.present(source: source) { data, cancelled in
          queue.async {
            guard picking == id else {
              completion(["status": "failed"])
              return
            }
            picking = nil
            guard let data else {
              completion(["status": cancelled ? "cancelled" : "failed"])
              return
            }
            guard let image = engine?.importImage(data, id: id) else {
              completion(["status": "failed"])
              return
            }
            completion(["status": "imported", "id": id, "mediaType": image.mediaType,
                        "width": image.width, "height": image.height])
          }
        }
      }
    }
  }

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
      picking = nil
      guard let engine else {
        let unavailable: NSDictionary = ["status": "unreadable", "detail": "noDirectory"]
        completion(["current": unavailable, "recovery": unavailable])
        return
      }
      collection = collection == .initial ? .eligible : .closed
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
      picking = nil
      collection = .closed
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
      picking = nil
      collection = .closed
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
      picking = nil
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
    case .nulText(let scanText, let digest):
      return ["status": "nulText", "text": scanText, "sha256": digest]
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
    case .nulText(let scanText, _): return "nulText \(scanText.utf8.count) bytes"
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

/// Only the picker and its single completion live on the main queue. Read
/// provider bytes while their grants are valid, before entering VoxStorage.
private final class CardImagePicker: NSObject, PHPickerViewControllerDelegate,
  UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate
{
  private static var current: CardImagePicker?
  private var completion: ((Data?, Bool) -> Void)?
  private var selected = false

  static func present(source: String, completion: @escaping (Data?, Bool) -> Void) {
    guard current == nil, let scene = UIApplication.shared.connectedScenes
      .compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive }),
      var presenter = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController
    else { completion(nil, false); return }
    while let next = presenter.presentedViewController { presenter = next }
    guard presenter.viewIfLoaded?.window != nil, !presenter.isBeingDismissed else {
      completion(nil, false)
      return
    }
    let delegate = CardImagePicker()
    let picker: UIViewController
    switch source {
    case "photos":
      var config = PHPickerConfiguration()
      config.filter = .images
      config.selectionLimit = 1
      let photos = PHPickerViewController(configuration: config)
      photos.delegate = delegate
      picker = photos
    case "files":
      let files = UIDocumentPickerViewController(forOpeningContentTypes: [.image], asCopy: false)
      files.delegate = delegate
      picker = files
    default:
      completion(nil, false)
      return
    }
    delegate.completion = completion
    current = delegate
    picker.presentationController?.delegate = delegate
    presenter.present(picker, animated: true)
    // Presentation is asynchronous. A missing presenter immediately after
    // present() does not mean failure. Only abandon a released picker.
    DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak picker, weak delegate] in
      if picker == nil, let delegate, !delegate.selected { delegate.finish(nil) }
    }
  }

  private func finish(_ bytes: Data?, cancelled: Bool = false) {
    guard Self.current === self else { return }
    Self.current = nil
    completion?(bytes, cancelled)
    completion = nil
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    if !selected { finish(nil, cancelled: true) }
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    finish(nil, cancelled: true)
  }

  private func beginRead() {
    selected = true
    DispatchQueue.main.asyncAfter(deadline: .now() + 60) { [weak self] in self?.finish(nil) }
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    guard let provider = results.first?.itemProvider else {
      finish(nil, cancelled: true)
      return
    }
    beginRead()
    provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { [weak self] url, error in
      // The URL expires as soon as this callback returns.
      let data = error == nil ? url.flatMap { try? VoxStorageEngine.boundedImageData($0) } : nil
      DispatchQueue.main.async { self?.finish(data) }
    }
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard let url = urls.first, url.isFileURL else { finish(nil); return }
    beginRead()
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      let scoped = url.startAccessingSecurityScopedResource()
      defer { if scoped { url.stopAccessingSecurityScopedResource() } }
      var error: NSError?
      var bytes: Data?
      NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &error) { file in
        bytes = try? VoxStorageEngine.boundedImageData(file)
      }
      let data = error == nil ? bytes : nil
      DispatchQueue.main.async { self?.finish(data) }
    }
  }
}

private final class BackupPicker: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private static var current: BackupPicker?
  private var completion: ((NSDictionary) -> Void)?
  private var selection: Backup?
  private var reading = false

  static func present(_ output: URL?, backup: Backup, completion: @escaping (NSDictionary) -> Void) {
    guard current == nil, let scene = UIApplication.shared.connectedScenes
      .compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive }),
      let presenter = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController,
      presenter.viewIfLoaded?.window != nil, presenter.presentedViewController == nil
    else { completion(["status": "failed"]); return }
    let delegate = BackupPicker()
    let picker: UIDocumentPickerViewController
    if let output {
      picker = UIDocumentPickerViewController(forExporting: [output], asCopy: true)
    } else {
      delegate.selection = backup
      // Third-party providers can report a custom extension as generic data.
      picker = UIDocumentPickerViewController(forOpeningContentTypes: [.data], asCopy: false)
    }
    current = delegate
    delegate.completion = completion
    picker.delegate = delegate
    picker.presentationController?.delegate = delegate
    presenter.present(picker, animated: true)
    DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak picker, weak delegate] in
      if picker == nil, let delegate, !delegate.reading { delegate.finish(["status": "failed"]) }
    }
  }

  private func finish(_ result: NSDictionary) {
    guard Self.current === self else { return }
    Self.current = nil
    completion?(result)
    completion = nil
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    if !reading { finish(["status": "cancelled"]) }
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    finish(["status": "cancelled"])
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard !reading, let url = urls.first, url.isFileURL else { finish(["status": "failed"]); return }
    guard let selection else { finish(["status": "exported"]); return }
    reading = true
    DispatchQueue.main.asyncAfter(deadline: .now() + 180) { [weak self] in self?.finish(["status": "failed"]) }
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      let scoped = url.startAccessingSecurityScopedResource()
      defer { if scoped { url.stopAccessingSecurityScopedResource() } }
      var error: NSError?
      var staged: NSDictionary?
      NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &error) { file in
        staged = try? selection.stage(file)
      }
      let result = error == nil ? staged : nil
      DispatchQueue.main.async { [weak self] in
        guard let self, Self.current === self else { selection.discard(); return }
        self.finish(result ?? ["status": "failed"])
      }
    }
  }
}
