package it.marcocrupi.voxtacta

import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class LibraryDiskTest {
  @get:Rule val folder = TemporaryFolder()
  private val id = "12345678-abcd-4123-a012-123456789abc"
  private val root get() = File(folder.root, "VoxTacta")
  private var failSync = false
  private var uncertainRename = false
  private val ops = object : FileOps {
    override fun kind(file: File) = when {
      Files.isSymbolicLink(file.toPath()) -> Kind.OTHER
      file.isDirectory -> Kind.DIRECTORY
      file.isFile -> Kind.FILE
      else -> null
    }
    override fun sync(folder: File) {
      if (failSync && folder == root) throw IOException()
    }
    override fun replace(source: File, target: File) {
      Files.move(source.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE)
      if (uncertainRename) throw Uncertain()
    }
  }
  private val disk by lazy { LibraryDisk(root, ops) }
  private fun current() = disk.read()["current"] as Map<*, *>


  @Test fun layoutReopensOutsideLibraryAndLearningAfterInterruptedWrite() {
    val dir = File(folder.root, "VoxKeyboard")
    val local = LibraryDisk(dir, ops)
    assertEquals("missing", local.readLayout()["status"])
    assertEquals("written", local.writeLayout("qwerty")["status"])
    val broken = LibraryDisk(dir, object : FileOps by ops {
      override fun replace(source: File, target: File) { throw IOException() }
    })
    assertThrows(IOException::class.java) { broken.writeLayout("alphabetical") }
    val fresh = LibraryDisk(dir, ops)
    assertEquals("qwerty", fresh.readLayout()["text"])
    assertEquals(listOf("layout.txt"), dir.list()!!.toList())
    assertFalse(root.exists())
    assertEquals("written", fresh.writeLayout("alphabetical")["status"])
    assertEquals("alphabetical", local.readLayout()["text"])
  }

  @Test fun welcomeBesideLayoutAndInterruptedReplacement() {
    val dir = File(folder.root, "VoxKeyboard")
    val local = LibraryDisk(dir, ops)
    assertEquals("written", local.writeLayout("qwerty")["status"])
    assertEquals("missing", local.readWelcome()["status"])
    assertEquals("written", local.writeWelcome("1")["status"])
    assertThrows(IllegalStateException::class.java) { local.writeWelcome("x".repeat(33)) }
    val broken = LibraryDisk(dir, object : FileOps by ops {
      override fun replace(source: File, target: File) { throw IOException() }
    })
    assertThrows(IOException::class.java) { broken.writeWelcome("2") }
    val fresh = LibraryDisk(dir, ops)
    assertEquals("1", fresh.readWelcome()["text"])
    assertEquals("qwerty", fresh.readLayout()["text"])
    assertEquals(listOf("layout.txt", "welcome.txt"), dir.list()!!.sorted())
    assertFalse(root.exists())
  }

  @Test fun isolatedAdaptiveFileAndInterruptedReplacement() {
    disk.write("current", "original")
    val dir = File(folder.root, "VoxPrediction")
    val data = LibraryDisk(dir, ops)
    assertEquals("missing", data.readAdaptive()["status"])
    assertEquals("written", data.writeAdaptive("one")["status"])
    val broken = LibraryDisk(dir, object : FileOps by ops {
      override fun replace(source: File, target: File) { throw IOException() }
    })
    assertThrows(IOException::class.java) { broken.writeAdaptive("two") }
    val reopened = LibraryDisk(dir, ops)
    assertEquals("one", reopened.readAdaptive()["text"])
    File(dir, ".tmp-interrupted").writeText("private")
    assertEquals("written", reopened.writeAdaptive("empty")["status"])
    assertEquals(listOf("statistics.json"), dir.list()!!.toList())
    assertEquals("empty", data.readAdaptive()["text"])
    assertThrows(IllegalStateException::class.java) { data.writeAdaptive("à".repeat(300000)) }
    assertEquals("empty", data.readAdaptive()["text"])
    assertEquals("original", current()["text"])
    assertEquals(listOf("library.json"), root.list()!!.toList())
  }

  @Test fun writeReadAndStrictUtf8() {
    assertEquals("missing", current()["status"])
    assertEquals("written", disk.write("current", "À\n")["status"])
    assertEquals("À\n", current()["text"])
    File(root, "library.json").writeBytes(byteArrayOf(-1))
    assertEquals("notText", current()["status"])
    assertEquals(1, current()["byteCount"])
    assertEquals("failed", disk.write("../current", "bad")["status"])
  }

  @Test fun nulRecoveryHasAnIdentityBeforeBridgeConversion() {
    root.mkdir()
    val file = File(root, "library.recovery.json")
    val expected = mapOf(
      'A' to "6813ebcf4fbae8ab757cc6fa3f8be9e4cf36cba86f65d8bfeaec88cf61e96494",
      'B' to "351f10dc123286e9490f75c0f8951e0e5d314ce62a12d3203c229396bb50c619"
    )
    for ((suffix, hash) in expected) {
      val raw = "{\"a\":\u0000$suffix".encodeToByteArray()
      file.writeBytes(raw)
      val read = disk.read()["recovery"] as Map<*, *>
      assertEquals(hash, read["sha256"])
      assertEquals("nulText", read["status"])
      assertEquals("{\"a\":\u0001$suffix", read["text"])
      assertArrayEquals(raw, file.readBytes())
    }
    file.writeBytes(byteArrayOf(0, -61, 40))
    assertEquals(mapOf("status" to "notText", "byteCount" to 3), disk.read()["recovery"])
  }

  @Test fun unconfirmedReplacementBlocksBothReadsUntilDirectorySync() {
    disk.write("current", "first")
    disk.write("recovery", "first")
    uncertainRename = true
    assertEquals("unknown", disk.write("current", "next")["status"])
    failSync = true
    repeat(2) { assertTrue(disk.read().values.all { (it as Map<*, *>)["status"] == "unreadable" }) }
    failSync = false
    assertEquals("next", current()["text"])
    uncertainRename = false
    failSync = true
    assertEquals("unknown", disk.write("current", "last")["status"])
    assertEquals("unreadable", current()["status"])
    failSync = false
    assertEquals("last", current()["text"])
  }

  @Test fun preserveCannotClobberEvidence() {
    disk.write("current", "bytes")
    assertEquals("failed", disk.preserve("current", "../bad")["status"])
    assertEquals("preserved", disk.preserve("current", id)["status"])
    assertEquals("missing", current()["status"])
    disk.write("current", "different")
    assertEquals("failed", disk.preserve("current", id)["status"])
    assertEquals("bytes", File(root, "library.damaged-$id.json").readText())
    assertEquals("different", current()["text"])
  }

  @Test fun imageCollisionAcrossExtensionsAndSafeCollection() {
    disk.publish(id, "png", byteArrayOf(1))
    assertTrue(runCatching { disk.publish(id, "jpg", byteArrayOf(2)) }.isFailure)
    val images = File(root, "images")
    val kept = File(images, "$id.png")
    assertArrayEquals(byteArrayOf(1), kept.readBytes())
    val orphan = File(images, "${id.replaceFirst("1", "2")}.jpg").apply { writeText("x") }
    val link = File(images, "${id.replaceFirst("1", "3")}.jpg")
    Files.createSymbolicLink(link.toPath(), kept.toPath())
    val fresh = LibraryDisk(root, ops)
    fresh.read()
    fresh.collect(setOf(id))
    assertTrue(kept.exists())
    assertTrue(Files.isSymbolicLink(link.toPath()))
    assertFalse(orphan.exists())
    fresh.collect(emptySet())
    assertTrue(kept.exists())
  }

  @Test fun uncertainEvidenceMoveNeverDeletesItsDestination() {
    disk.write("current", "preserve")
    uncertainRename = true
    assertEquals("unknown", disk.preserve("current", id)["status"])
    failSync = true
    assertEquals("unreadable", current()["status"])
    failSync = false
    assertEquals("missing", current()["status"])
    assertEquals("preserve", File(root, "library.damaged-$id.json").readText())
  }

  @Test fun damagedPathNeverFollowsALinkOrReplacesItsTarget() {
    check(root.mkdir())
    val outside = folder.newFile().apply { writeText("keep") }
    val path = File(root, "library.json")
    Files.createSymbolicLink(path.toPath(), outside.toPath())
    assertEquals("unreadable", current()["status"])
    assertEquals("failed", disk.write("current", "new")["status"])
    assertEquals("failed", disk.preserve("current", id)["status"])
    assertTrue(Files.isSymbolicLink(path.toPath()))
    assertEquals("keep", outside.readText())
  }

  @Test fun badImageDirectoryAbortsCollectionBeforeRemovingRootTemporaries() {
    disk.write("current", "bytes")
    val temp = File(root, ".tmp-$id").apply { writeText("pending") }
    File(root, "images").writeText("unexpected")
    val fresh = LibraryDisk(root, ops)
    fresh.read()
    assertEquals("failed", fresh.inspect()["status"])
    assertTrue(runCatching { fresh.collect(emptySet()) }.isFailure)
    assertTrue(temp.exists())
  }

  @Test fun oversizedUtf8WriteNeverReplacesValidData() {
    assertEquals("written", disk.write("current", "original")["status"])
    assertEquals("failed", disk.write("current", "È".repeat(8 * 1024 * 1024 + 1))["status"])
    assertEquals("original", current()["text"])
    assertEquals(listOf("library.json"), root.list()!!.toList())
  }

  @Test fun nonDirectoryNeverCountsAsEmpty() {
    root.writeText("unexpected")
    assertEquals("unreadable", current()["status"])
    assertEquals("failed", disk.inspect()["status"])
    assertEquals("failed", disk.write("current", "starter")["status"])
    assertEquals("unexpected", root.readText())
  }
}
