import CryptoKit
import Darwin
import Foundation
import ImageIO
import UniformTypeIdentifiers
import zlib

enum BackupError: Error { case invalid }

private func requireBackup(_ test: Bool) throws {
  if !test { throw BackupError.invalid }
}

extension Data {
  fileprivate mutating func field(_ value: Int, bytes: Int = 2) {
    for index in 0..<bytes { append(UInt8(truncatingIfNeeded: value >> (8 * index))) }
  }

  fileprivate func number(_ start: Int, bytes: Int = 2) -> Int {
    (0..<bytes).reduce(0) { $0 | Int(self[start + $1]) << (8 * $1) }
  }
}

private func assetName(_ name: String) -> Bool {
  let id = String(name.dropLast(4))
  return (name.hasSuffix(".png") || name.hasSuffix(".jpg")) && VoxStorageEngine.imageID(id)
}

// Format 1 accepts only the STORE profile we emit. Compare reconstructed
// headers and the entire directory. Never follow offsets or external paths.
final class StoredZip {
  private var names = Set<String>()
  private var directory = Data()
  private var offset = 0

  private func limit(_ name: String) throws -> Int {
    try requireBackup(!names.contains("manifest.json"))
    if names.isEmpty {
      try requireBackup(name == "library.json")
      return 16 << 20
    }
    if names.count == 1 {
      try requireBackup(name == "images/")
      return 0
    }
    if name == "manifest.json" { return 1 << 20 }
    try requireBackup(
      names.count < 8194 && name.hasPrefix("images/") && assetName(String(name.dropFirst(7))))
    return 12 << 20
  }

  private func header(_ name: String, _ data: Data) throws -> Data {
    let maximum = try limit(name)
    try requireBackup(data.count <= maximum && data.isEmpty == (name == "images/"))
    try requireBackup(names.insert(name).inserted)
    let filename = Data(name.utf8)
    let crc = data.withUnsafeBytes { bytes in
      crc32(0, bytes.bindMemory(to: UInt8.self).baseAddress, UInt32(bytes.count))
    }
    var local = Data()
    local.field(0x0403_4b50, bytes: 4)
    for value in [20, 0, 0, 0, 33] { local.field(value) }
    for value in [Int(crc), data.count, data.count] { local.field(value, bytes: 4) }
    local.field(filename.count)
    local.field(0)
    directory.field(0x0201_4b50, bytes: 4)
    directory.field(20)
    directory.append(local.dropFirst(4))
    directory.append(Data(count: 10))
    directory.field(offset, bytes: 4)
    directory.append(filename)
    local.append(filename)
    offset += local.count + data.count
    try requireBackup(offset + directory.count + 22 <= 1 << 30)
    return local
  }

  func end() throws -> Data {
    try requireBackup(names.contains("manifest.json"))
    var result = directory
    result.field(0x0605_4b50, bytes: 4)
    for value in [0, 0, names.count, names.count] { result.field(value) }
    result.field(directory.count, bytes: 4)
    result.field(offset, bytes: 4)
    result.field(0)
    return result
  }

  func write(_ out: FileHandle, _ name: String, _ data: Data) throws {
    try out.write(contentsOf: header(name, data))
    try out.write(contentsOf: data)
  }

  func read(_ url: URL, accept: (String, Data) throws -> Void) throws {
    let file = try FileHandle(forReadingFrom: url)
    defer { try? file.close() }
    func take(_ size: Int) throws -> Data {
      var result = Data()
      while result.count < size {
        guard let chunk = try file.read(upToCount: min(65536, size - result.count)),
          !chunk.isEmpty
        else { throw BackupError.invalid }
        result.append(chunk)
      }
      return result
    }
    while !names.contains("manifest.json") {
      try autoreleasepool {
        let fixed = try take(30)
        let length = fixed.number(26)
        try requireBackup((1...47).contains(length))
        let filename = try take(length)
        guard let name = String(data: filename, encoding: .ascii) else { throw BackupError.invalid }
        let size = fixed.number(18, bytes: 4)
        try requireBackup(size <= limit(name))
        let data = try take(size)
        try requireBackup(fixed + filename == header(name, data))
        try accept(name, data)
      }
    }
    let expected = try end()
    try requireBackup(take(expected.count) == expected)
    try requireBackup(file.read(upToCount: 1)?.isEmpty != false)
  }
}

// The only external URL is the coordinated input. Images are staged by
// ordinal in a private workspace and never opened by archive-supplied path.
struct Backup {
  private static let workspaces: URL = {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(
      "VoxBackups", isDirectory: true)
    // Only on first use in this process, before any provider can be active.
    try? FileManager.default.removeItem(at: dir)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  private let folder: URL
  init(_ token: String) throws {
    try requireBackup(VoxStorageEngine.imageID(token))
    folder = Self.workspaces.appendingPathComponent(token, isDirectory: true)
  }

  func discard() { try? FileManager.default.removeItem(at: folder) }

  private func space(_ bytes: Int) throws {
    let values = try folder.resourceValues(forKeys: [.volumeAvailableCapacityKey])
    try requireBackup((values.volumeAvailableCapacity ?? 0) >= bytes + (40 << 20))
  }

  private func digest(_ data: Data) -> String {
    SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
  }

  private func read(_ url: URL) throws -> Data {
    var info = stat()
    try requireBackup(
      lstat(url.path, &info) == 0 && info.st_mode & S_IFMT == S_IFREG
        && (1...(12 << 20)).contains(Int(info.st_size)))
    let bytes = try Data(contentsOf: url)
    try requireBackup(bytes.count == info.st_size)
    return bytes
  }

  private func describe(_ name: String, _ data: Data) throws -> String {
    let png = name.hasSuffix(".png")
    let trailer: [UInt8] = png ? [73, 69, 78, 68, 174, 66, 96, 130] : [255, 217]
    guard data.suffix(trailer.count).elementsEqual(trailer),
      let source = CGImageSourceCreateWithData(data as CFData, nil),
      CGImageSourceGetType(source) as String? == (png ? UTType.png : UTType.jpeg).identifier,
      CGImageSourceGetCount(source) == 1,
      let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = props[kCGImagePropertyPixelWidth] as? Int,
      let height = props[kCGImagePropertyPixelHeight] as? Int,
      (1...1600).contains(width), (1...1600).contains(height),
      let image = CGImageSourceCreateImageAtIndex(
        source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary),
      image.width == width, image.height == height,
      CGImageSourceGetStatusAtIndex(source, 0) == .statusComplete
    else { throw BackupError.invalid }
    return "\(name) \(width) \(height)"
  }

  func checkCurrent(
    _ engine: VoxStorageEngine, _ assets: String, visit: (String, Data) throws -> Void = { _, _ in }
  ) throws {
    if assets.isEmpty { return }
    var info = stat()
    try requireBackup(
      lstat(engine.imagesDirectory.path, &info) == 0 && info.st_mode & S_IFMT == S_IFDIR)
    for row in assets.components(separatedBy: "\n") {
      try autoreleasepool {
        let name = String(row.prefix { $0 != " " })
        try requireBackup(assetName(name))
        let data = try read(engine.imagesDirectory.appendingPathComponent(name))
        try requireBackup(describe(name, data) == row)
        try visit(name, data)
      }
    }
  }

  func create(_ engine: VoxStorageEngine, text: String, metadata: String, assets: String) throws
    -> URL
  {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
    let stamp = DateFormatter()
    stamp.locale = Locale(identifier: "en_US_POSIX")
    stamp.dateFormat = "yyyy-MM-dd_HH-mm"
    let url = folder.appendingPathComponent("VoxTacta_\(stamp.string(from: Date())).voxtacta")
    try requireBackup(FileManager.default.createFile(atPath: url.path, contents: nil))
    let out = try FileHandle(forWritingTo: url)
    defer { try? out.close() }
    let zip = StoredZip()
    var hashes: [String] = []
    func append(_ name: String, _ bytes: Data) throws {
      try space(bytes.count)
      try zip.write(out, name, bytes)
      hashes.append(digest(bytes))
    }
    try append("library.json", Data(text.utf8))
    try zip.write(out, "images/", Data())
    try checkCurrent(engine, assets) { name, bytes in try append("images/" + name, bytes) }
    guard
      let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString")
        as? String
    else {
      throw BackupError.invalid
    }
    let sha = String(decoding: try JSONEncoder().encode(hashes), as: UTF8.self)
    let manifest =
      metadata.dropLast() + ",\"platform\":\"ios\",\"appVersion\":\"\(version)\",\"sha256\":\(sha)}"
    try zip.write(out, "manifest.json", Data(manifest.utf8))
    try out.write(contentsOf: zip.end())
    try out.close()
    return url
  }

  func stage(_ url: URL) throws -> NSDictionary {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
    var inventory: [String] = []
    var total = 0
    var text = ""
    var manifest = ""
    try StoredZip().read(url) { path, bytes in
      switch path {
      case "library.json", "manifest.json":
        guard let value = String(data: bytes, encoding: .utf8) else { throw BackupError.invalid }
        if path == "library.json" {
          text = value
          inventory.append(digest(bytes))
        } else {
          manifest = value
        }
      case "images/": break
      default:
        try space(bytes.count)
        try bytes.write(
          to: folder.appendingPathComponent(String(inventory.count)), options: .withoutOverwriting)
        inventory.append(try digest(bytes) + " " + describe(String(path.dropFirst(7)), bytes))
        total += bytes.count
      }
    }
    try space(total)
    return [
      "status": "staged", "text": text, "manifest": manifest,
      "inventory": inventory.joined(separator: "\n"),
    ]
  }

  func install(_ engine: VoxStorageEngine, assets: String, targets: String) throws {
    let rows = targets.isEmpty ? [] : targets.components(separatedBy: "\n")
    let files = try FileManager.default.contentsOfDirectory(
      at: folder, includingPropertiesForKeys: nil)
    try requireBackup(files.count == rows.count)
    let required = try files.reduce(0) { total, url in
      total + (try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0)
    }
    try space(required)
    try checkCurrent(engine, assets)
    for (index, row) in rows.enumerated() {
      try autoreleasepool {
        let name = String(row.prefix { $0 != " " })
        try requireBackup(assetName(name))
        let bytes = try read(folder.appendingPathComponent(String(index + 1)))
        try requireBackup(row == name + " " + digest(bytes))
        try requireBackup(
          engine.publishImage(bytes, id: String(name.dropLast(4)), suffix: String(name.suffix(4))))
      }
    }
  }
}
