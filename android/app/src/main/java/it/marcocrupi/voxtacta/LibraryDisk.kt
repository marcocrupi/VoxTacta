package it.marcocrupi.voxtacta

import java.io.File
import java.io.IOException
import java.security.MessageDigest

internal typealias Payload = Map<String, Any>
internal fun status(value: String): Payload = mapOf("status" to value)
internal enum class Kind { FILE, DIRECTORY, OTHER }
internal class Uncertain : IOException()

internal interface FileOps {
  fun kind(file: File): Kind?
  fun sync(folder: File)
  fun replace(source: File, target: File)
}

// Accessed only by the process-wide storage executor. File contents and
// schema decisions belong to LibraryStore, including the recovery-first order.
internal class LibraryDisk(private val root: File, private val ops: FileOps) {
  val images = File(root, "images")
  private val collection = CollectionGuard()
  private var pendingSync = false

  private fun document(kind: String) = File(root, when (kind) {
    "current" -> "library.json"
    "recovery" -> "library.recovery.json"
    else -> throw IllegalArgumentException()
  })

  private fun directory(dir: File, create: Boolean = false): Boolean {
    when (ops.kind(dir)) {
      Kind.DIRECTORY -> return true
      null -> if (!create) return false
      else -> throw IOException()
    }
    check(dir.mkdir())
    return true
  }

  private fun ensureRoot() {
    directory(root, create = true)
    // Also cover a previous mkdir whose parent sync failed.
    ops.sync(checkNotNull(root.parentFile))
  }

  private fun readOne(file: File, limit: Long = 64L * 1024 * 1024): Payload = try {
    when (ops.kind(file)) {
      null -> status("missing")
      Kind.FILE -> {
        val length = file.length()
        check(length in 0..limit)
        val bytes = ByteArray(length.toInt())
        java.io.DataInputStream(file.inputStream()).use {
          it.readFully(bytes)
          check(it.read() == -1)
        }
        try {
          if (0.toByte() in bytes) {
            // Same wire format as iPad. Only the original bytes identify the file.
            val hash = MessageDigest.getInstance("SHA-256").digest(bytes)
              .joinToString("") { (it.toInt() and 255).toString(16).padStart(2, '0') }
            for (i in bytes.indices) if (bytes[i] == 0.toByte()) bytes[i] = 1
            status("nulText") + mapOf(
              "text" to bytes.decodeToString(throwOnInvalidSequence = true), "sha256" to hash
            )
          } else {
            status("text") + ("text" to bytes.decodeToString(throwOnInvalidSequence = true))
          }
        } catch (_: java.nio.charset.CharacterCodingException) {
          status("notText") + ("byteCount" to bytes.size)
        }
      }
      else -> status("unreadable")
    }
  } catch (_: Exception) {
    status("unreadable")
  }

  fun read(): Payload {
    collection.read()
    return try {
      val exists = directory(root)
      if (pendingSync) {
        check(exists)
        ops.sync(root)
        pendingSync = false
      }
      listOf("current", "recovery").associateWith {
        if (exists) readOne(document(it)) else status("missing")
      }
    } catch (_: Exception) {
      mapOf("current" to status("unreadable"), "recovery" to status("unreadable"))
    }
  }

  private fun list(dir: File): List<String> =
    if (!directory(dir)) emptyList() else checkNotNull(dir.list()).toList()

  fun inspect(): Payload = try {
    mapOf("status" to "listed", "documents" to list(root), "images" to list(images))
  } catch (_: Exception) {
    status("failed")
  }

  private fun temporary(dir: File, data: ByteArray, publish: (File) -> Unit) {
    val temp = File(dir, ".tmp-${java.util.UUID.randomUUID()}")
    check(temp.createNewFile())
    try {
      temp.outputStream().use {
        it.write(data)
        it.fd.sync()
      }
      publish(temp)
    } finally {
      temp.delete()
    }
  }

  private fun mutation(action: () -> String): Payload {
    collection.changed()
    if (pendingSync) return status("unknown")
    return try {
      status(action())
    } catch (_: Uncertain) {
      pendingSync = true
      status("unknown")
    } catch (_: Exception) {
      status(if (pendingSync) "unknown" else "failed")
    }
  }

  private fun confirm() {
    pendingSync = true
    ops.sync(root)
    pendingSync = false
  }

  fun write(kind: String, text: String) = mutation {
    val target = document(kind)
    val bytes = text.encodeToByteArray(throwOnInvalidSequence = true)
    check(bytes.size <= 16 * 1024 * 1024)
    ensureRoot()
    check(ops.kind(target) in listOf(null, Kind.FILE))
    temporary(root, bytes) { temp ->
      ops.replace(temp, target)
      confirm()
    }
    "written"
  }

  // Called on a separate disk rooted under noBackupFilesDir. Never read a
  // temporary, even after interruption. Remove it before any replacement.
  private fun localFile(filename: String): File {
    ensureRoot()
    for (name in list(root)) if (name.startsWith(".tmp-")) check(File(root, name).delete())
    return File(root, filename)
  }

  fun readLayout() = readOne(localFile("layout.txt"), 32)
  fun writeLayout(text: String) = writeLocal("layout.txt", text, 32)
  fun readWelcome() = readOne(localFile("welcome.txt"), 32)
  fun writeWelcome(text: String) = writeLocal("welcome.txt", text, 32)
  fun readAdaptive() = readOne(localFile("statistics.json"), 512L * 1024)
  fun writeAdaptive(text: String) = writeLocal("statistics.json", text, 512 * 1024)

  private fun writeLocal(filename: String, text: String, limit: Int): Payload {
    val bytes = text.encodeToByteArray(throwOnInvalidSequence = true)
    check(bytes.size <= limit)
    val file = localFile(filename)
    temporary(root, bytes) { temp ->
      ops.replace(temp, file)
      ops.sync(root)
    }
    return status("written")
  }

  fun preserve(kind: String, id: String) = mutation {
    require(identifier.matches(id))
    val source = document(kind)
    if (!directory(root) || ops.kind(source) == null) return@mutation "missing"
    check(ops.kind(source) == Kind.FILE)
    val target = File(root, "${source.nameWithoutExtension}.damaged-$id.json")
    publishExclusive(source, target)
    confirm()
    "preserved"
  }

  // Android app storage can deny hard links. Reserve the destination with
  // exclusive creation, then atomically replace only our own empty file.
  // This private directory has one writer. A crash before rename leaves the
  // original intact. Never unlink the destination after an ambiguous rename.
  private fun publishExclusive(source: File, target: File) {
    check(target.createNewFile())
    try {
      ops.replace(source, target)
    } catch (unknown: Uncertain) {
      throw unknown
    } catch (failure: Exception) {
      target.delete()
      throw failure
    }
  }

  fun beginImport() = collection.changed()

  fun publish(id: String, extension: String, data: ByteArray) {
    beginImport()
    require(identifier.matches(id) && extension in listOf("jpg", "png"))
    check(!pendingSync && data.size in 1..12 * 1024 * 1024)
    ensureRoot()
    directory(images, create = true)
    check(ops.kind(File(images, "$id.jpg")) == null && ops.kind(File(images, "$id.png")) == null)
    temporary(images, data) { publishExclusive(it, File(images, "$id.$extension")) }
    ops.sync(images)
    ops.sync(root)
  }

  fun collect(keep: Set<String>) {
    if (!collection.claim() || pendingSync || !keep.all(identifier::matches)) return
    // Finish both listings and all type checks before deleting anything.
    val candidates = listOf(root, images).flatMap { dir ->
      list(dir).filter { disposable(it, dir == images, keep) }.map { File(dir, it) }
    }.filter { ops.kind(it) == Kind.FILE }
    candidates.forEach { it.delete() }
  }
}
