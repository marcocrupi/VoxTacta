import CryptoKit
import Darwin
import Foundation
import ImageIO
import UniformTypeIdentifiers

// The VoxStorage engine: the library files in one directory, with POSIX
// file operations and ImageIO for bounded card image normalization, so that the
// VoxTactaTests unit tests run it unchanged on real files. It is not thread
// safe: VoxStorageNative (VoxStorageSystem.swift) runs every call on one
// serial queue. Product rules (what a state means, what to write) are in
// TypeScript (src/library); this file reports what the file system did,
// telling a confirmed failure from an unknown outcome
// (docs/DATA_MODEL.md#commit-protocol).

/// A document file of the library.
enum VoxStorageDocument: String, CaseIterable {
  case current, recovery

  var fileName: String {
    switch self {
    case .current: return "library.json"
    case .recovery: return "library.recovery.json"
    }
  }

  /// The name a damaged document is kept under: never a document name.
  func evidenceName(_ id: String) -> String {
    switch self {
    case .current: return "library.damaged-\(id).json"
    case .recovery: return "library.recovery.damaged-\(id).json"
    }
  }
}

enum VoxStorageRead: Equatable {
  /// The file does not exist.
  case missing
  /// It exists but cannot be read; the system error.
  case unreadable(String)
  /// Read, but not UTF-8.
  case notText(byteCount: Int)
  /// Raw-byte identity and a NUL-free copy for the bounded JSON scan only.
  case nulText(scanText: String, sha256: String)
  /// Its complete content, exactly as stored.
  case text(String)
}

enum VoxStorageWrite: Equatable {
  /// Replaced and flushed.
  case written
  /// Certainly not replaced: the document is unchanged.
  case failed(String)
  /// Perhaps replaced: read it again to know.
  case unknown(String)
}

enum VoxStoragePreserve: Equatable {
  case preserved
  case missing
  case failed(String)
  case unknown(String)
}

enum VoxStorageListing: Equatable {
  /// Every name in the directory and in images/, sorted.
  case listed(documents: [String], images: [String])
  case failed(String)
}

/// The steps of a write, in order; a preserve has `rename`, `syncDirectory`
/// and `done`. The Debug fault hook runs before each one.
enum VoxStorageStep: String, CaseIterable {
  case createDirectory, openTemporary, writeTemporary, syncTemporary, closeTemporary
  case rename, syncDirectory, done
}

final class VoxStorageEngine {
  /// Larger files are unreadable rather than read whole. Far above the
  /// document limit that TypeScript enforces (16 MiB), which governs.
  static let readLimit = 64 * 1024 * 1024
  static let temporaryPrefix = ".tmp-"

  let root: URL

  #if DEBUG
    /// Debug builds only: called before each step of a write or preserve
    /// with the operation ("write-current", "write-recovery",
    /// "preserve-current", "preserve-recovery") and the step. An error code
    /// makes the step fail with it, without running it.
    var faultHook: ((String, VoxStorageStep) -> Int32?)?
  #endif

  init(root: URL) {
    self.root = root
  }

  /// A new random (version 4) UUID, in lower case.
  static func generateIdentifier() -> String {
    UUID().uuidString.lowercased()
  }

  private func path(_ name: String) -> String {
    root.appendingPathComponent(name).path
  }

  private func fault(_ operation: String, _ step: VoxStorageStep) -> Int32? {
    #if DEBUG
      return faultHook?(operation, step)
    #else
      return nil
    #endif
  }

  // Only the storage queue touches this flag. The file was already flushed
  // before rename. If the rename or directory flush was uncertain, withhold
  // readback until a directory barrier succeeds, including across JS reloads.
  private(set) var needsConfirmation = false

  // MARK: Reading

  func read(_ document: VoxStorageDocument) -> VoxStorageRead {
    readFile(document.fileName, limit: Self.readLimit)
  }

  private func readFile(_ name: String, limit: Int) -> VoxStorageRead {
    if needsConfirmation {
      if let code = fault("confirm", .syncDirectory) ?? flushDirectory() {
        return .unreadable("syncDirectory \(errorName(code))")
      }
      needsConfirmation = false
    }
    let fd = Darwin.open(path(name), O_RDONLY | O_CLOEXEC)
    if fd < 0 {
      let code = errno
      return code == ENOENT ? .missing : .unreadable(errorName(code))
    }
    defer { Darwin.close(fd) }

    var info = stat()
    if fstat(fd, &info) != 0 {
      return .unreadable(errorName(errno))
    }
    switch info.st_mode & S_IFMT {
    case S_IFREG:
      break
    case S_IFDIR:
      return .unreadable("EISDIR")
    default:
      return .unreadable("ENOTREG")
    }
    if info.st_size > limit {
      return .unreadable("EFBIG")
    }

    var bytes: [UInt8] = []
    bytes.reserveCapacity(Int(info.st_size))
    var buffer = [UInt8](repeating: 0, count: 64 * 1024)
    while true {
      let count = buffer.withUnsafeMutableBytes { Darwin.read(fd, $0.baseAddress, $0.count) }
      if count < 0 {
        let code = errno
        if code == EINTR { continue }
        return .unreadable(errorName(code))
      }
      if count == 0 { break }
      bytes.append(contentsOf: buffer[0..<count])
      if bytes.count > limit {
        return .unreadable("EFBIG")
      }
    }
    // Hash the original buffer before conversion. JSI truncates NSString at
    // NUL. U+0001 is also illegal in JSON and keeps all scan budgets intact.
    var digest: String?
    if bytes.contains(0) {
      digest = SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
      for i in bytes.indices where bytes[i] == 0 { bytes[i] = 1 }
    }
    // Both ASCII bytes are single scalars. Invalid UTF-8 still fails strictly.
    var iterator = bytes.makeIterator()
    var decoder = UTF8()
    decoding: while true {
      switch decoder.decode(&iterator) {
      case .scalarValue: continue
      case .emptyInput: break decoding
      case .error: return .notText(byteCount: bytes.count)
      }
    }
    let text = String(decoding: bytes, as: UTF8.self)
    if let digest { return .nulText(scanText: text, sha256: digest) }
    return .text(text)
  }

  // MARK: Writing

  /// Writes `text` to a new temporary file in the directory, flushes it to
  /// storage, renames it over the document and flushes the directory. Every
  /// failure before the rename leaves the document unchanged and removes
  /// the temporary file. The rename either happens or not, except after an
  /// input/output error, whose outcome is unknown; once it happened, a
  /// failed directory flush makes the outcome unknown too, since the new
  /// name may not survive a crash.
  func write(_ document: VoxStorageDocument, text: String) -> VoxStorageWrite {
    writeFile(document.fileName, text: text, operation: "write-\(document.rawValue)")
  }

  private func writeFile(_ name: String, text: String, operation: String) -> VoxStorageWrite {
    func failed(_ step: VoxStorageStep, _ code: Int32) -> VoxStorageWrite {
      .failed("\(step.rawValue) \(errorName(code))")
    }

    if let code = fault(operation, .createDirectory) {
      return failed(.createDirectory, code)
    }
    do {
      try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    } catch {
      return .failed("\(VoxStorageStep.createDirectory.rawValue) \(errorName(of: error))")
    }

    let temporary = path(Self.temporaryPrefix + Self.generateIdentifier())
    if let code = fault(operation, .openTemporary) {
      return failed(.openTemporary, code)
    }
    let fd = Darwin.open(temporary, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0o600)
    if fd < 0 {
      return failed(.openTemporary, errno)
    }
    var isOpen = true
    func discard() {
      if isOpen {
        Darwin.close(fd)
        isOpen = false
      }
      unlink(temporary)
    }

    if let code = fault(operation, .writeTemporary) ?? writeAll(fd, Array(text.utf8)) {
      discard()
      return failed(.writeTemporary, code)
    }
    if let code = fault(operation, .syncTemporary) ?? flush(fd) {
      discard()
      return failed(.syncTemporary, code)
    }
    if let code = fault(operation, .closeTemporary) {
      discard()
      return failed(.closeTemporary, code)
    }
    isOpen = false
    if Darwin.close(fd) != 0 {
      let code = errno
      unlink(temporary)
      return failed(.closeTemporary, code)
    }

    let target = path(name)
    let renameError = fault(operation, .rename) ?? (Darwin.rename(temporary, target) == 0 ? nil : errno)
    if let code = renameError {
      // The temporary file is left only if the rename did not happen.
      unlink(temporary)
      let detail = "\(VoxStorageStep.rename.rawValue) \(errorName(code))"
      if code == EIO {
        needsConfirmation = true
        return .unknown(detail)
      }
      return .failed(detail)
    }

    if let code = fault(operation, .syncDirectory) ?? flushDirectory() {
      needsConfirmation = true
      return .unknown("\(VoxStorageStep.syncDirectory.rawValue) \(errorName(code))")
    }
    _ = fault(operation, .done)
    return .written
  }

  // Only on a dedicated engine rooted outside the library. Exclude the
  // directory before opening even a temporary. Never recover from a temp.
  private static let adaptiveLimit = 512 * 1024

  private func prepareLocalDirectory() throws {
    let manager = FileManager.default
    var folder = root
    try manager.createDirectory(at: folder, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try folder.setResourceValues(values)
    for name in try manager.contentsOfDirectory(atPath: folder.path)
      where name.hasPrefix(Self.temporaryPrefix) {
      if unlink(path(name)) != 0 { throw CocoaError(.fileWriteUnknown) }
    }
  }

  func readLayout() -> VoxStorageRead {
    do { try prepareLocalDirectory() } catch { return .unreadable("prepare") }
    return readFile("layout.txt", limit: 32)
  }

  func writeLayout(_ text: String) -> VoxStorageWrite {
    guard text.utf8.count <= 32 else { return .failed("size") }
    do { try prepareLocalDirectory() } catch { return .failed("prepare") }
    return writeFile("layout.txt", text: text, operation: "write-layout")
  }

  func readWelcome() -> VoxStorageRead {
    do { try prepareLocalDirectory() } catch { return .unreadable("prepare") }
    return readFile("welcome.txt", limit: 32)
  }

  func writeWelcome(_ text: String) -> VoxStorageWrite {
    guard text.utf8.count <= 32 else { return .failed("size") }
    do { try prepareLocalDirectory() } catch { return .failed("prepare") }
    return writeFile("welcome.txt", text: text, operation: "write-welcome")
  }

  func readAdaptive() -> VoxStorageRead {
    do { try prepareLocalDirectory() } catch { return .unreadable("prepare") }
    return readFile("statistics.json", limit: Self.adaptiveLimit)
  }

  func writeAdaptive(_ text: String) -> VoxStorageWrite {
    guard text.utf8.count <= Self.adaptiveLimit else { return .failed("size") }
    do { try prepareLocalDirectory() } catch { return .failed("prepare") }
    return writeFile("statistics.json", text: text, operation: "write-adaptive")
  }

  // MARK: Preserving

  /// Renames the document to its evidence name, never replacing a file
  /// (RENAME_EXCL), then flushes the directory.
  func preserve(_ document: VoxStorageDocument, evidenceId: String) -> VoxStoragePreserve {
    guard Self.isIdentifier(evidenceId) else {
      return .failed("EINVAL")
    }
    let operation = "preserve-\(document.rawValue)"
    let renameError =
      fault(operation, .rename)
      ?? (renamex_np(
        path(document.fileName), path(document.evidenceName(evidenceId)),
        UInt32(RENAME_EXCL)) == 0 ? nil : errno)
    if let code = renameError {
      let detail = "\(VoxStorageStep.rename.rawValue) \(errorName(code))"
      switch code {
      case ENOENT: return .missing
      case EIO:
        needsConfirmation = true
        return .unknown(detail)
      default: return .failed(detail)
      }
    }
    if let code = fault(operation, .syncDirectory) ?? flushDirectory() {
      needsConfirmation = true
      return .unknown("\(VoxStorageStep.syncDirectory.rawValue) \(errorName(code))")
    }
    _ = fault(operation, .done)
    return .preserved
  }

  // MARK: Listing

  /// Every name in the directory and in images/. A directory that does not
  /// exist lists as empty; any other error fails the whole listing.
  func inspect() -> VoxStorageListing {
    let documents: [String]
    switch names(in: root.path) {
    case .success(let found): documents = found
    case .failure(let error) where error.code == ENOENT:
      return .listed(documents: [], images: [])
    case .failure(let error): return .failed(errorName(error.code))
    }
    switch names(in: path("images")) {
    case .success(let images): return .listed(documents: documents, images: images)
    case .failure(let error) where error.code == ENOENT:
      return .listed(documents: documents, images: [])
    case .failure(let error): return .failed(errorName(error.code))
    }
  }

  // MARK: Immutable card images

  struct ImageAsset {
    let mediaType: String
    let width: Int
    let height: Int
  }

  var imagesDirectory: URL { root.appendingPathComponent("images", isDirectory: true) }

  private static let imageByteLimit = 32 * 1024 * 1024

  static func imageID(_ id: String) -> Bool {
    isIdentifier(id) && id[id.index(id.startIndex, offsetBy: 14)] == "4"
      && "89ab".contains(id[id.index(id.startIndex, offsetBy: 19)])
  }

  /// Read through EOF, including one sentinel byte. No trust in provider size metadata.
  static func boundedImageData(_ url: URL) throws -> Data? {
    guard url.isFileURL else { return nil }
    let file = try FileHandle(forReadingFrom: url)
    defer { try? file.close() }
    let limit = imageByteLimit
    var data = Data()
    while let chunk = try file.read(upToCount: min(65536, limit + 1 - data.count)), !chunk.isEmpty {
      data.append(chunk)
      if data.count > limit { return nil }
    }
    return data
  }

  func importImage(_ data: Data, id: String) -> ImageAsset? {
    guard Self.imageID(id), !data.isEmpty, data.count <= Self.imageByteLimit,
      let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary),
      let type = CGImageSourceGetType(source) as String?,
      [UTType.jpeg, .png, .heic, .heif, .webP].contains(where: { $0.identifier == type }),
      CGImageSourceGetCount(source) > 0 else { return nil }
    let index = CGImageSourceGetPrimaryImageIndex(source)
    guard let props = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [CFString: Any],
      let width = props[kCGImagePropertyPixelWidth] as? Int,
      let height = props[kCGImagePropertyPixelHeight] as? Int,
      (1...20000).contains(width), (1...20000).contains(height),
      width * height <= 64000000 else { return nil }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: min(1600, max(width, height)),
      kCGImageSourceShouldCacheImmediately: true,
    ]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, index, options as CFDictionary),
      max(image.width, image.height) <= 1600,
      CGImageSourceGetStatusAtIndex(source, index) == .statusComplete else { return nil }

    // Render pixels into a fresh 8-bit sRGB bitmap. Never copy EXIF, GPS,
    // ancillary data, source color profiles or an embedded preview.
    let alpha = (props[kCGImagePropertyHasAlpha] as? Bool == true)
      || ![CGImageAlphaInfo.none, .noneSkipFirst, .noneSkipLast].contains(image.alphaInfo)
    let bitmap: CGImageAlphaInfo = alpha ? .premultipliedLast : .noneSkipLast
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
      let context = CGContext(data: nil, width: image.width, height: image.height,
        bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: bitmap.rawValue)
    else { return nil }
    context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
    let output = NSMutableData()
    let format: UTType = alpha ? .png : .jpeg
    guard let pixels = context.makeImage(),
      let destination = CGImageDestinationCreateWithData(output, format.identifier as CFString, 1, nil)
    else { return nil }
    CGImageDestinationAddImage(destination, pixels,
      alpha ? nil : [kCGImageDestinationLossyCompressionQuality: 0.88] as CFDictionary)
    guard CGImageDestinationFinalize(destination), output.length <= 12 * 1024 * 1024,
      publishImage(output as Data, id: id, suffix: alpha ? ".png" : ".jpg") else { return nil }
    return ImageAsset(mediaType: alpha ? "image/png" : "image/jpeg", width: image.width, height: image.height)
  }

  func publishImage(_ data: Data, id: String, suffix: String) -> Bool {
    do {
      try FileManager.default.createDirectory(at: imagesDirectory, withIntermediateDirectories: true)
    } catch { return false }
    guard isDirectory(imagesDirectory) else { return false }
    for ext in [".jpg", ".png"] {
      var info = stat()
      guard lstat(path("images/" + id + ext), &info) == -1, errno == ENOENT else { return false }
    }
    let temp = path("images/" + Self.temporaryPrefix + Self.generateIdentifier())
    let fd = Darwin.open(temp, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0o600)
    guard fd >= 0 else { return false }
    let success = writeAll(fd, Array(data)) == nil && fault("import", .syncTemporary) == nil && flush(fd) == nil
    guard Darwin.close(fd) == 0, success,
      fault("import", .rename) == nil,
      renamex_np(temp, path("images/" + id + suffix), UInt32(RENAME_EXCL)) == 0 else {
      unlink(temp)
      return false
    }
    // Even on an ambiguous flush the file is at worst an orphan. Never
    // grant a draft a reference or undo a rename on an uncertain outcome.
    return fault("import", .syncDirectory) == nil && flushDirectory(imagesDirectory) == nil
      && flushDirectory() == nil
  }

  private func isDirectory(_ url: URL) -> Bool {
    var info = stat()
    return lstat(url.path, &info) == 0 && info.st_mode & S_IFMT == S_IFDIR
  }

  func collectImages(keeping ids: Set<String>) {
    guard !needsConfirmation, ids.allSatisfy(Self.imageID), isDirectory(root),
      isDirectory(imagesDirectory) || (Darwin.access(imagesDirectory.path, F_OK) != 0 && errno == ENOENT),
      case .listed(let documents, let images) = inspect() else { return }
    func removeRegular(_ directory: URL, _ name: String) {
      let file = directory.appendingPathComponent(name).path
      var info = stat()
      if lstat(file, &info) == 0, info.st_mode & S_IFMT == S_IFREG {
        unlink(file)
      }
    }
    func temporary(_ name: String) -> Bool {
      name.hasPrefix(Self.temporaryPrefix) && Self.imageID(String(name.dropFirst(Self.temporaryPrefix.count)))
    }
    for name in documents where temporary(name) { removeRegular(root, name) }
    for name in images {
      let id = String(name.dropLast(4))
      if temporary(name) || ((name.hasSuffix(".jpg") || name.hasSuffix(".png"))
        && Self.imageID(id) && !ids.contains(id)) {
        removeRegular(imagesDirectory, name)
      }
    }
  }

  // MARK: System calls

  private struct SystemError: Error {
    let code: Int32
  }

  private func names(in directory: String) -> Result<[String], SystemError> {
    guard let stream = opendir(directory) else {
      return .failure(SystemError(code: errno))
    }
    defer { closedir(stream) }
    var found: [String] = []
    while true {
      errno = 0
      guard let entry = readdir(stream) else {
        if errno != 0 {
          return .failure(SystemError(code: errno))
        }
        break
      }
      let name = withUnsafePointer(to: entry.pointee.d_name) {
        $0.withMemoryRebound(to: CChar.self, capacity: Int(entry.pointee.d_namlen) + 1) {
          String(cString: $0)
        }
      }
      if name != "." && name != ".." {
        found.append(name)
      }
    }
    return .success(found.sorted())
  }

  /// Writes every byte, or gives the error.
  private func writeAll(_ fd: Int32, _ bytes: [UInt8]) -> Int32? {
    var offset = 0
    while offset < bytes.count {
      let count = bytes.withUnsafeBytes {
        Darwin.write(fd, $0.baseAddress! + offset, bytes.count - offset)
      }
      if count < 0 {
        let code = errno
        if code == EINTR { continue }
        return code
      }
      offset += count
    }
    return nil
  }

  /// Flushes a file to the storage device (F_FULLFSYNC), or, where the file
  /// system does not support that, with fsync.
  private func flush(_ fd: Int32) -> Int32? {
    if fcntl(fd, F_FULLFSYNC) == 0 {
      return nil
    }
    let code = errno
    guard code == ENOTSUP || code == EINVAL || code == ENOTTY else {
      return code
    }
    return fsync(fd) == 0 ? nil : errno
  }

  private func flushDirectory(_ directory: URL? = nil) -> Int32? {
    let fd = Darwin.open((directory ?? root).path, O_RDONLY | O_DIRECTORY | O_CLOEXEC)
    if fd < 0 {
      return errno
    }
    defer { Darwin.close(fd) }
    return flush(fd)
  }

  static func isIdentifier(_ value: String) -> Bool {
    let scalars = Array(value.unicodeScalars)
    guard scalars.count == 36 else { return false }
    for (index, scalar) in scalars.enumerated() {
      if [8, 13, 18, 23].contains(index) {
        if scalar != "-" { return false }
      } else if !("0"..."9" ~= scalar || "a"..."f" ~= scalar) {
        return false
      }
    }
    return true
  }
}

/// The name of a system error, as the logs and JavaScript see it.
private func errorName(_ code: Int32) -> String {
  switch code {
  case EIO: return "EIO"
  case ENOSPC: return "ENOSPC"
  case EDQUOT: return "EDQUOT"
  case EACCES: return "EACCES"
  case EPERM: return "EPERM"
  case ENOENT: return "ENOENT"
  case EEXIST: return "EEXIST"
  case ENOTDIR: return "ENOTDIR"
  case EISDIR: return "EISDIR"
  case EROFS: return "EROFS"
  case EINVAL: return "EINVAL"
  case EFBIG: return "EFBIG"
  case ENAMETOOLONG: return "ENAMETOOLONG"
  case EBUSY: return "EBUSY"
  case ENOTSUP: return "ENOTSUP"
  default: return "errno \(code)"
  }
}

/// The system error inside a Foundation error, if any.
private func errorName(of error: Error) -> String {
  let nsError = error as NSError
  if nsError.domain == NSPOSIXErrorDomain {
    return errorName(Int32(nsError.code))
  }
  if let underlying = nsError.userInfo[NSUnderlyingErrorKey] as? NSError,
    underlying.domain == NSPOSIXErrorDomain
  {
    return errorName(Int32(underlying.code))
  }
  return "\(nsError.domain) \(nsError.code)"
}
