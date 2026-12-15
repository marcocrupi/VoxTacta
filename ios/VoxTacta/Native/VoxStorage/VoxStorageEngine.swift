import Darwin
import Foundation

// The VoxStorage engine: the library files in one directory, with POSIX
// calls only (Foundation for paths and the directory creation), so that the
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
    if needsConfirmation {
      if let code = fault("confirm", .syncDirectory) ?? flushDirectory() {
        return .unreadable("syncDirectory \(errorName(code))")
      }
      needsConfirmation = false
    }
    let fd = Darwin.open(path(document.fileName), O_RDONLY | O_CLOEXEC)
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
    if info.st_size > Self.readLimit {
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
      if bytes.count > Self.readLimit {
        return .unreadable("EFBIG")
      }
    }
    // Strict: any invalid sequence makes the file not text. Nothing is
    // repaired or removed, a byte order mark included.
    var iterator = bytes.makeIterator()
    var decoder = UTF8()
    decoding: while true {
      switch decoder.decode(&iterator) {
      case .scalarValue: continue
      case .emptyInput: break decoding
      case .error: return .notText(byteCount: bytes.count)
      }
    }
    return .text(String(decoding: bytes, as: UTF8.self))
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
    let operation = "write-\(document.rawValue)"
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

    let target = path(document.fileName)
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

  private func flushDirectory() -> Int32? {
    let fd = Darwin.open(root.path, O_RDONLY | O_DIRECTORY | O_CLOEXEC)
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
