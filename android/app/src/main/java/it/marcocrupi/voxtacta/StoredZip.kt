package it.marcocrupi.voxtacta

import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.InputStream
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.CRC32

// Format 1 is a closed ZIP32 STORE profile. Reconstruct both headers from
// the payload. This checks every field, including the CRC, size and offset,
// without following archive paths, offsets, links or compressed streams.
internal class StoredZip {
  private val names = mutableSetOf<String>()
  private val directory = ByteArrayOutputStream()
  private var offset = 0

  private fun header(name: String, data: ByteArray): ByteArray {
    val size = data.size
    require(size in 0..limit(name) && (size == 0) == (name == "images/"))
    require(names.add(name))
    val filename = name.toByteArray()
    val crc = CRC32().apply { update(data) }.value.toInt()
    val local = ByteBuffer.allocate(30 + filename.size).order(ByteOrder.LITTLE_ENDIAN)
      .putInt(0x04034b50).putShort(20).putShort(0).putShort(0).putShort(0).putShort(33)
      .putInt(crc).putInt(size).putInt(size).putShort(filename.size.toShort()).putShort(0)
      .put(filename).array()
    directory.write(ByteBuffer.allocate(46 + filename.size).order(ByteOrder.LITTLE_ENDIAN)
      .putInt(0x02014b50).putShort(20).put(local, 4, 26).putLong(0).putShort(0)
      .putInt(offset).put(filename).array())
    offset += local.size + size
    require(offset + directory.size() + 22 <= 1 shl 30)
    return local
  }

  private fun limit(name: String): Int {
    require("manifest.json" !in names)
    return when {
      names.isEmpty() -> { require(name == "library.json"); 16 shl 20 }
      names.size == 1 -> { require(name == "images/"); 0 }
      name == "manifest.json" -> 1 shl 20
      else -> {
        require(names.size < 8194 && name.startsWith("images/") && assetName(name.drop(7)))
        12 shl 20
      }
    }
  }

  fun end(): ByteArray {
    require("manifest.json" in names)
    val n = names.size.toShort()
    return directory.toByteArray() + ByteBuffer.allocate(22).order(ByteOrder.LITTLE_ENDIAN)
      .putInt(0x06054b50).putInt(0).putShort(n).putShort(n).putInt(directory.size())
      .putInt(offset).putShort(0).array()
  }

  fun write(out: OutputStream, name: String, data: ByteArray) {
    out.write(header(name, data))
    out.write(data)
  }

  fun read(input: InputStream, accept: (String, ByteArray) -> Unit) {
    val stream = DataInputStream(input)
    fun take(count: Int) = ByteArray(count).also { stream.readFully(it) }
    while ("manifest.json" !in names) {
      val fixed = take(30)
      val fields = ByteBuffer.wrap(fixed).order(ByteOrder.LITTLE_ENDIAN)
      val length = fields.getShort(26).toInt()
      require(length in 1..47)
      val filename = take(length)
      val name = filename.decodeToString(throwOnInvalidSequence = true)
      val size = fields.getInt(18)
      require(size in 0..limit(name))
      val data = take(size)
      require((fixed + filename).contentEquals(header(name, data)))
      accept(name, data)
    }
    val expected = end()
    require(take(expected.size).contentEquals(expected) && stream.read() == -1)
  }
}

internal fun assetName(name: String) =
  (name.endsWith(".jpg") || name.endsWith(".png")) && identifier.matches(name.dropLast(4))
