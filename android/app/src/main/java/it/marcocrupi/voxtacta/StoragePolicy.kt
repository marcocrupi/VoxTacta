package it.marcocrupi.voxtacta

internal val identifier =
  Regex("[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")

// Shared by all bridges in this process, accessed only on the storage queue.
internal class CollectionGuard {
  private var first = true
  private var allowed = false

  fun read() {
    allowed = first
    first = false
  }

  fun changed() {
    first = false
    allowed = false
  }

  fun claim(): Boolean = allowed.also { changed() }
}

internal fun disposable(name: String, images: Boolean, keep: Set<String>): Boolean {
  if (name.startsWith(".tmp-")) return identifier.matches(name.drop(5))
  if (!images || !(name.endsWith(".jpg") || name.endsWith(".png"))) return false
  val id = name.dropLast(4)
  return identifier.matches(id) && id !in keep
}

internal const val LONG_EDGE = 1600

// Decode at the nearest power of two that still leaves enough pixels.
internal fun sampleSize(width: Int, height: Int): Int {
  if (width !in 1..20000 || height !in 1..20000 || width.toLong() * height > 64_000_000) return 0
  var sample = 1
  while (maxOf(width, height) >= LONG_EDGE * sample * 2) sample *= 2
  return sample
}
