package it.marcocrupi.voxtacta

import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.os.Build
import java.io.DataInputStream
import java.io.File
import java.io.InputStream
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// Workspaces live in app-private cache, outside the library and startup GC.
// A provider can only populate a fresh workspace, never the image store.
internal class Backup(cache: File, token: String) {
  val folder = File(cache, "backup-$token")
  init { require(identifier.matches(token)) }

  companion object {
    private var cleaned = false
    @Synchronized fun cleanOnce(cache: File) {
      if (cleaned) return
      cleaned = true
      cache.listFiles()?.filter { it.name.startsWith("backup-") && identifier.matches(it.name.drop(7)) }
        ?.forEach { runCatching { discard(it) } }
    }

    private fun discard(dir: File) {
      if (AndroidFiles.kind(dir) != Kind.DIRECTORY) return
      dir.listFiles()?.filter { AndroidFiles.kind(it) == Kind.FILE }?.forEach { it.delete() }
      dir.delete()
    }
  }

  fun discard() { runCatching { discard(folder) } }

  private fun space(bytes: Long) {
    // Recovery, replacement and file-system overhead, besides staged images.
    check(folder.usableSpace >= bytes + (40L shl 20))
  }

  private fun digest(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes)
    .joinToString("") { (it.toInt() and 255).toString(16).padStart(2, '0') }

  private fun read(file: File): ByteArray {
    check(AndroidFiles.kind(file) == Kind.FILE)
    val size = file.length()
    require(size in 1..(12L shl 20))
    return DataInputStream(file.inputStream()).use {
      val bytes = ByteArray(size.toInt())
      it.readFully(bytes)
      check(it.read() == -1)
      bytes
    }
  }

  private fun describe(name: String, data: ByteArray): String {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(data, 0, data.size, bounds)
    val png = name.endsWith(".png")
    require(bounds.outMimeType == if (png) "image/png" else "image/jpeg")
    require(bounds.outWidth in 1..1600 && bounds.outHeight in 1..1600)
    // Older BitmapFactory implementations may decode a truncated file.
    val trailer = if (png) listOf<Byte>(73, 69, 78, 68, -82, 66, 96, -126) else listOf<Byte>(-1, -39)
    require(data.takeLast(trailer.size) == trailer)
    val image = if (Build.VERSION.SDK_INT >= 28) {
      ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(data))) { decoder, info, _ ->
        require(info.size.width == bounds.outWidth && info.size.height == bounds.outHeight)
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
      }
    } else checkNotNull(BitmapFactory.decodeByteArray(data, 0, data.size))
    image.recycle()
    return "$name ${bounds.outWidth} ${bounds.outHeight}"
  }

  fun checkCurrent(disk: LibraryDisk, assets: String, visit: (String, ByteArray) -> Unit = { _, _ -> }) {
    if (assets.isEmpty()) return
    check(AndroidFiles.kind(disk.images) == Kind.DIRECTORY)
    for (row in assets.lines()) {
      val name = row.substringBefore(' ')
      require(assetName(name))
      val data = read(File(disk.images, name))
      require(describe(name, data) == row)
      visit(name, data)
    }
  }

  fun create(disk: LibraryDisk, text: String, metadata: String, assets: String): File {
    check(folder.mkdir())
    val stamp = SimpleDateFormat("yyyy-MM-dd_HH-mm", Locale.ROOT).format(Date())
    val file = File(folder, "VoxTacta_$stamp.voxtacta")
    val zip = StoredZip()
    val hashes = mutableListOf<String>()
    file.outputStream().buffered().use { out ->
      fun append(name: String, bytes: ByteArray) {
        space(bytes.size.toLong())
        zip.write(out, name, bytes)
        hashes.add(digest(bytes))
      }
      append("library.json", text.encodeToByteArray(throwOnInvalidSequence = true))
      zip.write(out, "images/", byteArrayOf())
      checkCurrent(disk, assets) { name, bytes -> append("images/$name", bytes) }
      val sha = hashes.joinToString(",", "[", "]") { "\"$it\"" }
      val manifest = metadata.dropLast(1) +
        ""","platform":"android","appVersion":"${BuildConfig.VERSION_NAME}","sha256":$sha}"""
      zip.write(out, "manifest.json", manifest.toByteArray())
      out.write(zip.end())
    }
    return file
  }

  fun stage(input: InputStream): Payload {
    check(folder.mkdir())
    val inventory = mutableListOf<String>()
    var total = 0L
    var text = ""
    var manifest = ""
    StoredZip().read(input) { path, bytes ->
      check(!Thread.currentThread().isInterrupted)
      when (path) {
        "library.json" -> {
          text = bytes.decodeToString(throwOnInvalidSequence = true)
          inventory.add(digest(bytes))
        }
        "images/" -> Unit
        "manifest.json" -> manifest = bytes.decodeToString(throwOnInvalidSequence = true)
        else -> {
          space(bytes.size.toLong())
          File(folder, inventory.size.toString()).writeBytes(bytes)
          inventory.add(digest(bytes) + " " + describe(path.drop(7), bytes))
          total += bytes.size
        }
      }
    }
    space(total)
    return status("staged") + mapOf("text" to text, "manifest" to manifest,
      "inventory" to inventory.joinToString("\n"))
  }

  fun install(disk: LibraryDisk, assets: String, targets: String): Payload {
    check(AndroidFiles.kind(folder) == Kind.DIRECTORY)
    val rows = if (targets.isEmpty()) emptyList() else targets.lines()
    check(rows.size == checkNotNull(folder.list()).size)
    space(rows.indices.sumOf { File(folder, (it + 1).toString()).length() })
    checkCurrent(disk, assets)
    rows.forEachIndexed { index, row ->
      val name = row.substringBefore(' ')
      require(assetName(name))
      val bytes = read(File(folder, (index + 1).toString()))
      require(digest(bytes) == row.substringAfter(' '))
      disk.publish(name.dropLast(4), name.takeLast(3), bytes)
    }
    return status("installed")
  }
}

// Read only as far as the privately generated ZIP plus one sentinel byte.
internal fun verifyCopy(original: InputStream, saved: InputStream) {
  val provider = DataInputStream(saved)
  val expected = ByteArray(65536)
  val actual = ByteArray(expected.size)
  while (true) {
    check(!Thread.currentThread().isInterrupted)
    val size = original.read(expected)
    if (size == -1) break
    check(size > 0)
    provider.readFully(actual, 0, size)
    check(actual.contentEquals(expected))
  }
  check(saved.read() == -1)
}
