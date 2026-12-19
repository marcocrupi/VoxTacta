import XCTest
import ImageIO
import UniformTypeIdentifiers

// Unit tests of the VoxStorage engine (ios/VoxTacta/Native/VoxStorage/
// VoxStorageEngine.swift, compiled into this bundle). Each test uses its own
// directory under the test's temporary directory and the real file system
// calls; faults are injected before a step through the engine's Debug hook,
// which then skips the step. They do not prove what a crash, a full device
// or power loss does on an iPad: that needs the simulator termination
// procedure and a physical iPad (docs/TESTING.md).

final class VoxStorageEngineTests: XCTestCase {
  private var base: URL!
  private var root: URL!
  private var engine: VoxStorageEngine!
  private let fileManager = FileManager.default

  override func setUpWithError() throws {
    base = fileManager.temporaryDirectory
      .appendingPathComponent("VoxStorageEngineTests-\(UUID().uuidString)", isDirectory: true)
    root = base.appendingPathComponent("VoxTacta", isDirectory: true)
    try fileManager.createDirectory(at: base, withIntermediateDirectories: true)
    engine = VoxStorageEngine(root: root)
  }

  override func tearDownWithError() throws {
    // Permissions changed by a test would stop the clean-up.
    if let paths = fileManager.enumerator(atPath: base.path) {
      for case let path as String in paths {
        chmod(base.appendingPathComponent(path).path, 0o700)
      }
    }
    chmod(root.path, 0o700)
    try? fileManager.removeItem(at: base)
  }

  func testVisibleRenameNeedsSuccessfulDirectoryConfirmationBeforeReadback() {
    var attempts = 0
    engine.faultHook = { operation, step in
      guard step == .syncDirectory else { return nil }
      if operation == "write-current" { return EIO }
      guard operation == "confirm" else { return nil }
      attempts += 1
      return attempts <= 2 ? EIO : nil
    }
    XCTAssertEqual(engine.write(.current, text: "new"), .unknown("syncDirectory EIO"))
    XCTAssertEqual(text("library.json"), "new")
    for _ in 1...2 {
      XCTAssertEqual(engine.read(.current), .unreadable("syncDirectory EIO"))
    }
    XCTAssertEqual(engine.read(.current), .text("new"))
    XCTAssertEqual(engine.read(.current), .text("new"))
    XCTAssertEqual(attempts, 3)
    XCTAssertEqual(names(), ["library.json"])
  }

  func testConfirmationNeedsTheRealDirectoryEvenWhenOnlyRecoveryChanged() throws {
    failOnce("write-recovery", at: .syncDirectory, with: EIO)
    XCTAssertEqual(engine.write(.recovery, text: "D"), .unknown("syncDirectory EIO"))
    // No injected error during confirmation. A read without the barrier
    // would misclassify the inaccessible directory as an absent document.
    let moved = base.appendingPathComponent("moved")
    try fileManager.moveItem(at: root, to: moved)
    XCTAssertEqual(engine.read(.current), .unreadable("syncDirectory ENOENT"))
    try fileManager.moveItem(at: moved, to: root)
    XCTAssertEqual(engine.read(.current), .missing)
    XCTAssertEqual(engine.read(.recovery), .text("D"))
  }


  func testLayoutReopensOutsideLibraryAndLearningAfterInterruptedWrite() throws {
    let folder = base.appendingPathComponent("VoxKeyboard", isDirectory: true)
    let local = VoxStorageEngine(root: folder)
    XCTAssertEqual(local.readLayout(), .missing)
    XCTAssertEqual(local.writeLayout("qwerty"), .written)
    XCTAssertEqual(try folder.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup, true)
    local.faultHook = { _, step in step == .rename ? ENOSPC : nil }
    guard case .failed = local.writeLayout("alphabetical") else { return XCTFail() }
    let fresh = VoxStorageEngine(root: folder)
    XCTAssertEqual(fresh.readLayout(), .text("qwerty"))
    XCTAssertEqual(try fileManager.contentsOfDirectory(atPath: folder.path), ["layout.txt"])
    XCTAssertFalse(fileManager.fileExists(atPath: root.path))
    XCTAssertEqual(fresh.writeLayout("alphabetical"), .written)
    XCTAssertEqual(local.readLayout(), .text("alphabetical"))
  }

  func testWelcomeSitsBesideLayoutAndSurvivesInterruptedWrite() throws {
    let folder = base.appendingPathComponent("VoxKeyboard", isDirectory: true)
    let local = VoxStorageEngine(root: folder)
    XCTAssertEqual(local.writeLayout("qwerty"), .written)
    XCTAssertEqual(local.readWelcome(), .missing)
    XCTAssertEqual(local.writeWelcome("1"), .written)
    XCTAssertEqual(local.readLayout(), .text("qwerty"))
    guard case .failed = local.writeWelcome(String(repeating: "x", count: 33)) else { return XCTFail() }
    local.faultHook = { _, step in step == .rename ? ENOSPC : nil }
    guard case .failed = local.writeWelcome("2") else { return XCTFail() }
    let fresh = VoxStorageEngine(root: folder)
    XCTAssertEqual(fresh.readWelcome(), .text("1"))
    XCTAssertEqual(try fileManager.contentsOfDirectory(atPath: folder.path).sorted(), ["layout.txt", "welcome.txt"])
    XCTAssertFalse(fileManager.fileExists(atPath: root.path))
  }

  func testAdaptiveFileIsSeparateExcludedAndSurvivesFailedReplacement() throws {
    XCTAssertEqual(engine.write(.current, text: "original"), .written)
    let folder = base.appendingPathComponent("VoxPrediction", isDirectory: true)
    let separate = VoxStorageEngine(root: folder)
    XCTAssertEqual(separate.readAdaptive(), .missing)
    XCTAssertEqual(separate.writeAdaptive("one"), .written)
    XCTAssertEqual(try folder.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup, true)
    separate.faultHook = { _, step in step == .rename ? ENOSPC : nil }
    guard case .failed = separate.writeAdaptive("two") else { return XCTFail() }
    let reopened = VoxStorageEngine(root: folder)
    XCTAssertEqual(reopened.readAdaptive(), .text("one"))
    let orphan = folder.appendingPathComponent(".tmp-interrupted")
    try Data("private".utf8).write(to: orphan)
    XCTAssertEqual(reopened.writeAdaptive("empty"), .written)
    XCTAssertEqual(try fileManager.contentsOfDirectory(atPath: folder.path), ["statistics.json"])
    XCTAssertEqual(separate.readAdaptive(), .text("empty"))
    XCTAssertEqual(engine.read(.current), .text("original"))
    XCTAssertEqual(names(), ["library.json"])
    guard case .failed = reopened.writeAdaptive(String(repeating: "à", count: 300000))
      else { return XCTFail() }
    XCTAssertEqual(reopened.readAdaptive(), .text("empty"))
  }

  // MARK: Helpers

  private func url(_ name: String) -> URL {
    root.appendingPathComponent(name)
  }

  private func put(_ name: String, _ bytes: [UInt8]) throws {
    try fileManager.createDirectory(at: root, withIntermediateDirectories: true)
    try Data(bytes).write(to: url(name))
  }

  private func put(_ name: String, _ text: String) throws {
    try put(name, Array(text.utf8))
  }

  private func bytes(_ name: String) -> [UInt8]? {
    (try? Data(contentsOf: url(name))).map(Array.init)
  }

  private func text(_ name: String) -> String? {
    bytes(name).map { String(decoding: $0, as: UTF8.self) }
  }

  private func names(_ directory: URL? = nil) -> [String] {
    ((try? fileManager.contentsOfDirectory(atPath: (directory ?? root).path)) ?? []).sorted()
  }

  /// Fails the given operation's step with `code`, once.
  private func failOnce(_ operation: String, at step: VoxStorageStep, with code: Int32) {
    var fired = false
    engine.faultHook = { op, current in
      guard !fired, op == operation, current == step else { return nil }
      fired = true
      return code
    }
  }

  private let evidenceId = "0b5b7e3e-4f7a-4c55-9a1e-2f3b4c5d6e7f"

  // MARK: Reading

  func testReadingWithNoDirectoryFindsBothDocumentsMissingAndCreatesNothing() {
    XCTAssertEqual(engine.read(.current), .missing)
    XCTAssertEqual(engine.read(.recovery), .missing)
    XCTAssertFalse(fileManager.fileExists(atPath: root.path))
  }

  func testReadingGivesTheExactUTF8Text() throws {
    let content = "{\"label\":\"Sì, è già ☕️ 👋🏽\"}"
    try put("library.json", content)
    try put("library.recovery.json", "ricupero")

    XCTAssertEqual(engine.read(.current), .text(content))
    XCTAssertEqual(engine.read(.recovery), .text("ricupero"))
  }

  func testNulRecoveryDoesNotCrossTheBridgeAsPlainText() throws {
    let name = "library.recovery.json"
    let expected: [(UInt8, String)] = [
      (0x41, "6813ebcf4fbae8ab757cc6fa3f8be9e4cf36cba86f65d8bfeaec88cf61e96494"),
      (0x42, "351f10dc123286e9490f75c0f8951e0e5d314ce62a12d3203c229396bb50c619"),
    ]
    for (suffix, digest) in expected {
      let raw: [UInt8] = [0x7b, 0x22, 0x61, 0x22, 0x3a, 0, suffix]
      try put(name, raw)
      let read = engine.read(.recovery)
      let scan = "{\"a\":\u{1}" + String(UnicodeScalar(suffix))
      XCTAssertEqual(read, .nulText(scanText: scan, sha256: digest))
      XCTAssertEqual(bytes(name), raw)
    }
    try put(name, [0, 0xC3, 0x28])
    XCTAssertEqual(engine.read(.recovery), .notText(byteCount: 3))
  }

  func testReadingKeepsAByteOrderMarkAndAnEmptyFileIsText() throws {
    try put("library.json", [0xEF, 0xBB, 0xBF] + Array("{}".utf8))
    try put("library.recovery.json", [])

    XCTAssertEqual(engine.read(.current), .text("\u{FEFF}{}"))
    XCTAssertEqual(engine.read(.recovery), .text(""))
  }

  func testReadingBytesThatAreNotUTF8IsNotTextNeverMissing() throws {
    try put("library.json", [0x7B, 0xFF, 0xFE, 0x7D])
    try put("library.recovery.json", [0xC3])  // A truncated sequence.

    XCTAssertEqual(engine.read(.current), .notText(byteCount: 4))
    XCTAssertEqual(engine.read(.recovery), .notText(byteCount: 1))
  }

  func testInvalidUTF8ReportsFullSizeEvenWhenTheFirstByteFails() throws {
    let limit = 16 * 1024 * 1024
    try put("library.json", [UInt8](repeating: 0xFF, count: limit))
    try put("library.recovery.json", [UInt8](repeating: 0xFF, count: limit + 1))

    XCTAssertEqual(engine.read(.current), .notText(byteCount: limit))
    XCTAssertEqual(engine.read(.recovery), .notText(byteCount: limit + 1))
  }

  func testReadingAFileThatCannotBeOpenedIsUnreadableWithItsError() throws {
    try put("library.json", "{}")
    XCTAssertEqual(chmod(url("library.json").path, 0o000), 0)

    XCTAssertEqual(engine.read(.current), .unreadable("EACCES"))
  }

  func testReadingADirectoryIsUnreadable() throws {
    try fileManager.createDirectory(at: url("library.json"), withIntermediateDirectories: true)

    XCTAssertEqual(engine.read(.current), .unreadable("EISDIR"))
  }

  func testReadingThroughAFileInPlaceOfTheDirectoryIsUnreadableNotMissing() throws {
    try Data("x".utf8).write(to: root)

    XCTAssertEqual(engine.read(.current), .unreadable("ENOTDIR"))
  }

  // MARK: Writing

  func testWritingCreatesTheDirectoryAndTheExactBytesAndLeavesNoTemporaryFile() {
    let content = "{\"name\":\"Comunicazione quotidiana\",\"è\":\"👋🏽\"}"

    XCTAssertEqual(engine.write(.current, text: content), .written)

    XCTAssertEqual(bytes("library.json"), Array(content.utf8))
    XCTAssertEqual(names(), ["library.json"])
  }

  func testWritingReplacesOnlyItsOwnDocument() throws {
    try put("library.json", "old current")
    try put("library.recovery.json", "old recovery")

    XCTAssertEqual(engine.write(.recovery, text: "new recovery"), .written)

    XCTAssertEqual(text("library.recovery.json"), "new recovery")
    XCTAssertEqual(text("library.json"), "old current")
    XCTAssertEqual(names(), ["library.json", "library.recovery.json"])
  }

  func testAWriteRunsEveryStepInOrder() {
    var steps: [String] = []
    engine.faultHook = { op, step in
      steps.append("\(op) \(step.rawValue)")
      return nil
    }

    XCTAssertEqual(engine.write(.current, text: "x"), .written)

    XCTAssertEqual(
      steps,
      [
        "write-current createDirectory", "write-current openTemporary",
        "write-current writeTemporary", "write-current syncTemporary",
        "write-current closeTemporary", "write-current rename",
        "write-current syncDirectory", "write-current done",
      ])
  }

  func testAFailureBeforeTheRenameIsConfirmedAndChangesNothing() throws {
    let steps: [VoxStorageStep] = [
      .createDirectory, .openTemporary, .writeTemporary, .syncTemporary, .closeTemporary,
    ]
    for step in steps {
      try put("library.json", "old")
      failOnce("write-current", at: step, with: ENOSPC)

      XCTAssertEqual(
        engine.write(.current, text: "new"), .failed("\(step.rawValue) ENOSPC"),
        "\(step.rawValue)")

      XCTAssertEqual(text("library.json"), "old", "\(step.rawValue)")
      XCTAssertEqual(names(), ["library.json"], "temporary file left after \(step.rawValue)")
    }
  }

  func testARenameRefusedByTheSystemIsAConfirmedFailure() throws {
    try put("library.json", "old")
    failOnce("write-current", at: .rename, with: EACCES)

    XCTAssertEqual(engine.write(.current, text: "new"), .failed("rename EACCES"))
    XCTAssertEqual(text("library.json"), "old")
    XCTAssertEqual(names(), ["library.json"])
  }

  func testAnInputOutputErrorOfTheRenameIsAnUnknownOutcome() throws {
    try put("library.json", "old")
    failOnce("write-current", at: .rename, with: EIO)

    XCTAssertEqual(engine.write(.current, text: "new"), .unknown("rename EIO"))
    XCTAssertEqual(names(), ["library.json"])
  }

  func testADirectoryFlushFailureAfterTheRenameIsAnUnknownOutcome() throws {
    try put("library.json", "old")
    failOnce("write-current", at: .syncDirectory, with: EIO)

    XCTAssertEqual(engine.write(.current, text: "new"), .unknown("syncDirectory EIO"))
    // The rename happened; whether it is durable is not known.
    XCTAssertEqual(text("library.json"), "new")
  }

  func testARealSystemErrorBeforeTheRenameIsAConfirmedFailure() throws {
    try put("library.json", "old")
    // No temporary file can be created in a read-only directory.
    XCTAssertEqual(chmod(root.path, 0o500), 0)

    XCTAssertEqual(engine.write(.current, text: "new"), .failed("openTemporary EACCES"))

    chmod(root.path, 0o700)
    XCTAssertEqual(text("library.json"), "old")
    XCTAssertEqual(names(), ["library.json"])
  }

  func testTheDirectoryCannotBeCreatedThroughAFile() throws {
    try Data("x".utf8).write(to: root)

    guard case .failed(let detail) = engine.write(.current, text: "new") else {
      return XCTFail("expected a confirmed failure")
    }
    XCTAssertTrue(detail.hasPrefix("createDirectory "), detail)
  }

  // MARK: Preserving

  func testPreservingMovesTheDocumentToItsEvidenceName() throws {
    try put("library.json", "damaged current")
    try put("library.recovery.json", "damaged recovery")

    XCTAssertEqual(engine.preserve(.current, evidenceId: evidenceId), .preserved)
    XCTAssertEqual(engine.preserve(.recovery, evidenceId: evidenceId), .preserved)

    XCTAssertEqual(
      names(),
      ["library.damaged-\(evidenceId).json", "library.recovery.damaged-\(evidenceId).json"])
    XCTAssertEqual(text("library.damaged-\(evidenceId).json"), "damaged current")
    XCTAssertEqual(text("library.recovery.damaged-\(evidenceId).json"), "damaged recovery")
  }

  func testPreservingNeverReplacesAnotherFile() throws {
    try put("library.json", "damaged")
    try put("library.damaged-\(evidenceId).json", "earlier evidence")

    XCTAssertEqual(engine.preserve(.current, evidenceId: evidenceId), .failed("rename EEXIST"))

    XCTAssertEqual(text("library.json"), "damaged")
    XCTAssertEqual(text("library.damaged-\(evidenceId).json"), "earlier evidence")
  }

  func testPreservingAMissingDocumentReportsItMissing() {
    XCTAssertEqual(engine.preserve(.current, evidenceId: evidenceId), .missing)
  }

  func testPreservingRefusesAnythingButALowerCaseUUID() throws {
    try put("library.json", "damaged")
    for id in ["../escape", evidenceId.uppercased(), "", "\(evidenceId).json"] {
      XCTAssertEqual(engine.preserve(.current, evidenceId: id), .failed("EINVAL"), id)
    }
    XCTAssertEqual(names(), ["library.json"])
  }

  func testPreservingWithAnInputOutputErrorOrAFailedFlushIsUnknown() throws {
    try put("library.json", "damaged")
    failOnce("preserve-current", at: .rename, with: EIO)
    XCTAssertEqual(engine.preserve(.current, evidenceId: evidenceId), .unknown("rename EIO"))

    failOnce("preserve-current", at: .syncDirectory, with: EIO)
    XCTAssertEqual(
      engine.preserve(.current, evidenceId: evidenceId), .unknown("syncDirectory EIO"))
    XCTAssertEqual(names(), ["library.damaged-\(evidenceId).json"])
  }

  // MARK: Listing

  func testListingAMissingDirectoryFindsNothing() {
    XCTAssertEqual(engine.inspect(), .listed(documents: [], images: []))
  }

  func testListingNamesEveryEntryOfTheDirectoryAndOfImages() throws {
    try put("library.json", "{}")
    try put(".tmp-0b5b7e3e", "partial")
    try put("library.damaged-\(evidenceId).json", "evidence")
    try put("notes.txt", "foreign")
    try fileManager.createDirectory(at: url("images"), withIntermediateDirectories: true)
    try Data([1]).write(to: url("images/\(evidenceId).jpg"))
    try Data([2]).write(to: url("images/.tmp-1"))

    XCTAssertEqual(
      engine.inspect(),
      .listed(
        documents: [
          ".tmp-0b5b7e3e", "images", "library.damaged-\(evidenceId).json", "library.json",
          "notes.txt",
        ],
        images: [".tmp-1", "\(evidenceId).jpg"]))
  }

  func testAListingThatFailsIsAFailureNeverAnEmptyStore() throws {
    try Data("x".utf8).write(to: root)
    XCTAssertEqual(engine.inspect(), .failed("ENOTDIR"))

    try fileManager.removeItem(at: root)
    try put("library.json", "{}")
    try Data("x".utf8).write(to: url("images"))
    XCTAssertEqual(engine.inspect(), .failed("ENOTDIR"))

    try fileManager.removeItem(at: url("images"))
    XCTAssertEqual(chmod(root.path, 0o000), 0)
    XCTAssertEqual(engine.inspect(), .failed("EACCES"))
  }

  // MARK: Identifiers

  func testIdentifiersAreDistinctLowerCaseRandomUUIDs() {
    let ids = (0..<100).map { _ in VoxStorageEngine.generateIdentifier() }

    XCTAssertEqual(Set(ids).count, ids.count)
    for id in ids {
      XCTAssertNotNil(
        id.range(
          of: "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
          options: .regularExpression), id)
    }
  }
}

private extension VoxStorageEngine {
  func importImage(from url: URL, id: String) -> ImageAsset? {
    guard let data = try? Self.boundedImageData(url) else { return nil }
    return importImage(data, id: id)
  }
}

extension VoxStorageEngineTests {
  private func source(_ alpha: Bool, width: Int = 2000, height: Int = 1000) throws -> URL {
    let source = base.appendingPathComponent(alpha ? "source.png" : "source.jpg")
    let context = try XCTUnwrap(CGContext(
      data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: (alpha ? CGImageAlphaInfo.premultipliedLast : .noneSkipLast).rawValue))
    context.setFillColor(red: 1, green: 0, blue: 0, alpha: alpha ? 0.5 : 1)
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    let out = try XCTUnwrap(CGImageDestinationCreateWithURL(
      source as CFURL, (alpha ? UTType.png : .jpeg).identifier as CFString, 1, nil))
    let metadata: [CFString: Any] = [
      kCGImagePropertyOrientation: 6,
      kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 30, kCGImagePropertyGPSLatitudeRef: "N"],
    ]
    CGImageDestinationAddImage(out, try XCTUnwrap(context.makeImage()), alpha ? nil : metadata as CFDictionary)
    XCTAssertTrue(CGImageDestinationFinalize(out))
    return source
  }

  func testOrientedPhotoIsResizedStrippedAndImmutable() throws {
    let input = try source(false)
    let original = try XCTUnwrap(CGImageSourceCreateWithURL(input as CFURL, nil))
    let props = CGImageSourceCopyPropertiesAtIndex(original, 0, nil) as? [CFString: Any]
    XCTAssertNotNil(props?[kCGImagePropertyGPSDictionary])
    let asset = try XCTUnwrap(engine.importImage(from: input, id: evidenceId))
    XCTAssertEqual(asset.width, 800)
    XCTAssertEqual(asset.height, 1600)
    XCTAssertEqual(asset.mediaType, "image/jpeg")
    let name = "images/\(evidenceId).jpg"
    let data = try XCTUnwrap(bytes(name))
    let saved = try XCTUnwrap(CGImageSourceCreateWithURL(url(name) as CFURL, nil))
    let result = try XCTUnwrap(CGImageSourceCopyPropertiesAtIndex(saved, 0, nil) as? [CFString: Any])
    XCTAssertNil(result[kCGImagePropertyGPSDictionary])
    XCTAssertEqual(result[kCGImagePropertyPixelWidth] as? Int, 800)
    XCTAssertNil(engine.importImage(from: input, id: evidenceId))
    XCTAssertNil(try engine.importImage(from: source(true), id: evidenceId))
    XCTAssertEqual(bytes(name), data)
  }

  func testTransparencyAndSmallDimensionsSurviveWithoutOriginal() throws {
    let input = try source(true, width: 40, height: 20)
    let asset = try XCTUnwrap(engine.importImage(from: input, id: evidenceId))
    try fileManager.removeItem(at: input)
    XCTAssertEqual(asset.mediaType, "image/png")
    let saved = try XCTUnwrap(CGImageSourceCreateWithURL(url("images/\(evidenceId).png") as CFURL, nil))
    let image = try XCTUnwrap(CGImageSourceCreateImageAtIndex(saved, 0, nil))
    XCTAssertEqual(image.width, 40)
    XCTAssertEqual(image.height, 20)
    let pixel = try XCTUnwrap(CGContext(data: nil, width: 1, height: 1, bitsPerComponent: 8,
      bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
    pixel.draw(image, in: CGRect(x: 0, y: 0, width: 1, height: 1))
    XCTAssertEqual(Int(try XCTUnwrap(pixel.data).load(fromByteOffset: 3, as: UInt8.self)), 128, accuracy: 2)
  }

  func testRefusesBadInputAndUnconfirmedImageWrites() throws {
    let input = try source(true, width: 40, height: 20)
    XCTAssertNil(engine.importImage(from: input, id: "../bad"))
    failOnce("import", at: .syncTemporary, with: ENOSPC)
    XCTAssertNil(engine.importImage(from: input, id: evidenceId))
    XCTAssertEqual(names(url("images")), [])
    failOnce("import", at: .syncDirectory, with: EIO)
    XCTAssertNil(engine.importImage(from: input, id: evidenceId))
    XCTAssertEqual(names(url("images")), ["\(evidenceId).png"])
    try Data([1, 2, 3]).write(to: input)
    XCTAssertNil(engine.importImage(from: input, id: VoxStorageEngine.generateIdentifier()))
    let file = try FileHandle(forWritingTo: input)
    try file.truncate(atOffset: 32 * 1024 * 1024 + 1)
    try file.close()
    XCTAssertNil(try VoxStorageEngine.boundedImageData(input))
    XCTAssertNil(try engine.importImage(from: source(true, width: 20001, height: 1), id: VoxStorageEngine.generateIdentifier()))
  }

  func testCollectionOnlyRemovesOwnedRegularOrphansAndTemporaries() throws {
    let other = VoxStorageEngine.generateIdentifier()
    try fileManager.createDirectory(at: url("images"), withIntermediateDirectories: true)
    try put(".tmp-\(other)", "temp")
    try put("library.damaged-\(other).json", "keep")
    for name in ["\(evidenceId).jpg", "\(other).png", ".tmp-\(other)", "unknown.png", ".tmp-other"] {
      try put("images/" + name, "synthetic")
    }
    engine.collectImages(keeping: ["invalid"])
    XCTAssertTrue(fileManager.fileExists(atPath: url("images/\(other).png").path))
    engine.collectImages(keeping: [evidenceId])
    XCTAssertEqual(names(url("images")), [".tmp-other", "unknown.png", "\(evidenceId).jpg"].sorted())
    XCTAssertEqual(names(), ["images", "library.damaged-\(other).json"])
  }
}

extension VoxStorageEngineTests {
  func testBackupZIP() throws {
    let url = base.appendingPathComponent("test.voxtacta")
    XCTAssertTrue(fileManager.createFile(atPath: url.path, contents: nil))
    let out = try FileHandle(forWritingTo: url)
    let zip = StoredZip()
    XCTAssertThrowsError(try zip.write(out, "../library.json", Data([1])))
    try zip.write(out, "library.json", Data("è🙂".utf8))
    XCTAssertThrowsError(try zip.write(out, "library.json", Data([1])))
    try zip.write(out, "images/", Data())
    try zip.write(out, "manifest.json", Data("{}".utf8))
    try out.write(contentsOf: zip.end())
    try out.close()
    let bytes = try Data(contentsOf: url)
    var entries: [String] = []
    try StoredZip().read(url) { name, data in entries.append(name + String(decoding: data, as: UTF8.self)) }
    XCTAssertEqual(entries, ["library.jsonè🙂", "images/", "manifest.json{}"])
    for i in bytes.indices {
      var bad = bytes
      bad[i] ^= 1
      try bad.write(to: url)
      XCTAssertThrowsError(try StoredZip().read(url) { _, _ in })
    }
    try (bytes + Data([1])).write(to: url)
    XCTAssertThrowsError(try StoredZip().read(url) { _, _ in })
  }
}

extension VoxStorageEngineTests {
  func testBackupStageAndPublishRejectsCollisionAndWrongDigest() throws {
    let sourceID = VoxStorageEngine.generateIdentifier()
    let freshID = VoxStorageEngine.generateIdentifier()
    let export = try Backup(VoxStorageEngine.generateIdentifier())
    let selection = try Backup(VoxStorageEngine.generateIdentifier())
    defer { export.discard(); selection.discard() }
    let asset = try XCTUnwrap(engine.importImage(from: source(false, width: 90, height: 40), id: sourceID))
    let label = "\(sourceID).jpg \(asset.width) \(asset.height)"
    let original = try XCTUnwrap(bytes("images/\(sourceID).jpg"))
    let file = try export.create(engine, text: "é🙂", metadata: "{\"formatVersion\":1}", assets: label)
    let staged = try selection.stage(file)
    XCTAssertEqual(staged["text"] as? String, "é🙂")
    let inventory = try XCTUnwrap(staged["inventory"] as? String).components(separatedBy: "\n")
    XCTAssertEqual(inventory.count, 2)
    let hash = inventory[1].prefix(64)
    XCTAssertEqual(inventory[1], "\(hash) \(label)")
    XCTAssertThrowsError(try selection.install(engine, assets: label, targets: "\(freshID).jpg BAD"))
    XCTAssertThrowsError(try selection.install(engine, assets: label, targets: "\(sourceID).jpg \(hash)"))
    XCTAssertEqual(names(url("images")), ["\(sourceID).jpg"])
    try selection.install(engine, assets: label, targets: "\(freshID).jpg \(hash)")
    XCTAssertEqual(bytes("images/\(freshID).jpg"), original)
    XCTAssertEqual(bytes("images/\(sourceID).jpg"), original)
    try fileManager.removeItem(at: url("images/\(sourceID).jpg"))
    XCTAssertThrowsError(try selection.checkCurrent(engine, label))
  }
}
