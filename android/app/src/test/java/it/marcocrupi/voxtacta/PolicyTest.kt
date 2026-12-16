package it.marcocrupi.voxtacta

import org.junit.Assert.*
import org.junit.Test

class PolicyTest {
  private val local = Candidate("en-US", "engine:a", false, false)
  private val voices = listOf(
    local.copy(locale = "en-GB", id = "engine:b"),
    local.copy(network = true, id = "engine:c"),
    local.copy(notInstalled = true, id = "engine:d"),
    local,
  )

  @Test fun onlyInstalledOfflineVoicesInExactLocale() {
    assertEquals(listOf(local), eligible(voices, "en-US"))
    assertTrue(eligible(voices, "fr-FR").isEmpty())
    assertEquals("missing", select(emptyList(), "automatic").status)
  }

  @Test fun automaticPrefersEligibleSystemDefaultThenQualityAndId() {
    val better = local.copy(id = "engine:b", quality = 500)
    val system = local.copy(id = "engine:z", preferred = true)
    val network = system.copy(network = true)
    assertEquals(system, eligible(listOf(local, better, system), "en-US").first())
    assertEquals(better, eligible(listOf(local, better, network), "en-US").first())
  }

  @Test fun engineIdentityRequiresTheSameKnownDefaultAndNoBindingFallback() {
    val binding = EngineBinding("one")
    assertTrue(binding.matches("one"))
    assertFalse(binding.matches("two"))
    assertFalse(binding.matches(null))
    assertFalse(EngineBinding("").matches(""))
    binding.rejectFallback()
    assertFalse(binding.matches("one"))
    assertTrue(EngineBinding("one").matches("one"))
  }

  @Test fun previewNeverSubstitutesOrCrossesEngines() {
    val available = eligible(voices, "en-US")
    assertNull(select(available, "id:other:a", preview = true).voice)
    val fallback = select(available, "id:engine:d")
    assertEquals("fallback", fallback.status)
    assertEquals(local, fallback.voice)
    assertEquals("available", select(available, "id:engine:a").status)
    assertEquals(local, select(available, "automatic").voice)
  }

  @Test fun lateStartAndTerminalCannotStealNewRequest() {
    val current = Playback("s2")
    assertFalse(current.start("s1", 1))
    assertFalse(current.end("s1"))
    assertTrue(current.start("s2", 10))
    assertFalse(current.start("s2", 20))
    assertTrue(current.end("s2"))
    assertFalse(current.end("s2"))
    assertFalse(current.start("s2", 30))
  }

  @Test fun watchdogNeedsContinuousSilenceAndHasAHardCeiling() {
    val current = Playback("id")
    current.start("id", 100)
    assertNull(current.failure(1100, false))
    assertNull(current.failure(2100, true))
    assertNull(current.failure(3100, false))
    assertNull(current.failure(5099, false))
    assertEquals("completionUnconfirmed", current.failure(5100, false))
    assertEquals("speechTimeout", current.failure(120100, true))
  }

  @Test fun collectionIsSingleShotEvenAcrossReloadAndSkipsMutations() {
    val guard = CollectionGuard()
    guard.read()
    assertTrue(guard.claim())
    assertFalse(guard.claim())
    guard.read()
    assertFalse(guard.claim())
    val reload = CollectionGuard()
    reload.read()
    reload.read()
    assertFalse(reload.claim())
    val afterImport = CollectionGuard()
    afterImport.read()
    afterImport.changed()
    assertFalse(afterImport.claim())
  }

  @Test fun onlyOwnedUnprotectedAssetsAndTemporariesAreCandidates() {
    val id = "12345678-abcd-4123-a012-123456789abc"
    assertTrue(disposable("$id.jpg", true, emptySet()))
    assertTrue(disposable(".tmp-$id", false, setOf(id)))
    assertFalse(disposable("$id.jpg", false, emptySet()))
    assertFalse(disposable("$id.png", true, setOf(id)))
    assertFalse(disposable("${id.uppercase()}.jpg", true, emptySet()))
    assertFalse(disposable("library.damaged-$id.json", false, emptySet()))
    assertFalse(disposable("../$id.png", true, emptySet()))
    assertFalse(disposable(".tmp-unrelated", true, emptySet()))
  }

  @Test fun normalizationBoundsDecodeAndDoesNotEnlarge() {
    assertEquals(1, sampleSize(300, 240))
    assertEquals(4, sampleSize(8000, 6000))
    assertEquals(0, sampleSize(20001, 1))
    assertEquals(0, sampleSize(8001, 8000))
    assertEquals(0, sampleSize(Int.MAX_VALUE, Int.MAX_VALUE))
  }
}
