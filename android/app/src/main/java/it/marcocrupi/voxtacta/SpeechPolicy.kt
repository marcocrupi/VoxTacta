package it.marcocrupi.voxtacta

internal data class Candidate(
  val locale: String,
  val id: String,
  val network: Boolean,
  val notInstalled: Boolean,
  val quality: Int = 0,
  val preferred: Boolean = false,
)

internal data class Choice(val voice: Candidate?, val status: String)

internal fun eligible(voices: List<Candidate>, locale: String) = voices.filter {
  !it.network && !it.notInstalled && it.locale.equals(locale, ignoreCase = true)
}.distinctBy { it.id }.sortedWith(
  compareByDescending<Candidate> { it.preferred }.thenByDescending { it.quality }.thenBy { it.id },
)

internal fun select(voices: List<Candidate>, preference: String, preview: Boolean = false): Choice {
  val automatic = voices.firstOrNull() ?: return Choice(null, "missing")
  if (!preference.startsWith("id:")) return Choice(automatic, "available")
  val exact = voices.find { it.id == preference.removePrefix("id:") }
  if (exact != null) return Choice(exact, "available")
  return if (preview) Choice(null, "missing") else Choice(automatic, "fallback")
}

// All transitions run on the module's serial handler. Each utterance has its
// own engine token even if JavaScript reuses a request ID after a reload.
internal class Playback(val id: String) {
  private var ended = false
  private var startedAt: Long? = null
  private var silentSince: Long? = null
  val started get() = startedAt != null

  fun start(token: String, now: Long): Boolean {
    if (ended || id != token || started) return false
    startedAt = now
    return true
  }

  fun end(token: String): Boolean {
    if (ended || id != token) return false
    ended = true
    return true
  }

  fun failure(now: Long, speaking: Boolean): String? {
    val start = startedAt ?: return null
    if (now - start >= 120_000) return "speechTimeout"
    if (speaking) silentSince = null
    else if (silentSince == null) silentSince = now
    return if (now - (silentSince ?: now) >= 2_000) "completionUnconfirmed" else null
  }
}

internal class EngineBinding(val id: String) {
  @Volatile private var fallbackAttempted = false

  fun rejectFallback() {
    fallbackAttempted = true
  }

  fun matches(preferred: String?) =
    !fallbackAttempted && id.isNotBlank() && id == preferred
}
