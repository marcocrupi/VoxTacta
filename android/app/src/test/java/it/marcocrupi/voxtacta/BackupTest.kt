package it.marcocrupi.voxtacta

import java.io.ByteArrayOutputStream
import java.util.zip.ZipInputStream
import org.junit.Assert.*
import org.junit.Test

class BackupTest {
  private fun archive(): ByteArray {
    val output = ByteArrayOutputStream()
    val zip = StoredZip()
    zip.write(output, "library.json", "è🙂".toByteArray())
    zip.write(output, "images/", byteArrayOf())
    zip.write(output, "manifest.json", "{}".toByteArray())
    output.write(zip.end())
    return output.toByteArray()
  }

  @Test fun verifyProviderReadbackIsExactAndBounded() {
    val data = ByteArray(66000) { it.toByte() }
    verifyCopy(data.inputStream(), data.inputStream())
    val change = data.clone().apply { this[65536] = 4 }
    for (bad in listOf(data + 1.toByte(), data.copyOf(65000), change)) {
      assertThrows(Exception::class.java) { verifyCopy(data.inputStream(), bad.inputStream()) }
    }
  }

  @Test fun roundTripAndCorruption() {
    val data = archive()
    val entries = mutableListOf<String>()
    StoredZip().read(data.inputStream()) { name, bytes -> entries.add(name + bytes.decodeToString()) }
    assertEquals(listOf("library.jsonè🙂", "images/", "manifest.json{}"), entries)
    ZipInputStream(data.inputStream()).use {
      assertEquals("library.json", it.nextEntry.name)
      assertEquals("è🙂", it.readBytes().decodeToString())
    }
    for (index in data.indices) {
      val changed = data.clone()
      changed[index] = (changed[index].toInt() xor 1).toByte()
      assertThrows(Exception::class.java) { StoredZip().read(changed.inputStream()) { _, _ -> } }
    }
    for (bad in listOf(data + 1.toByte(), data.copyOf(data.size - 1))) {
      assertThrows(Exception::class.java) { StoredZip().read(bad.inputStream()) { _, _ -> } }
    }
  }

  @Test fun strictNamesAndLimits() {
    val zip = StoredZip()
    val stream = ByteArrayOutputStream()
    for (bad in listOf("../library.json", "/images/x", "images/../x", "library.json\u0000")) {
      assertThrows(Exception::class.java) { zip.write(stream, bad, byteArrayOf(1)) }
    }
    zip.write(stream, "library.json", byteArrayOf(1))
    assertThrows(Exception::class.java) { zip.write(stream, "library.json", byteArrayOf(1)) }
  }
}
