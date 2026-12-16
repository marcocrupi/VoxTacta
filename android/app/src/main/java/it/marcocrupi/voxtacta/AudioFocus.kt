package it.marcocrupi.voxtacta

import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler

// A listener belongs to one grant. Loss and delayed abandonment of an old
// grant must never touch a newer one. A gain event never resumes speech.
@Suppress("DEPRECATION")
internal class AudioFocus(
  private val manager: AudioManager,
  private val handler: Handler,
  private val interrupted: () -> Unit,
) {
  val attributes: AudioAttributes = AudioAttributes.Builder()
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
    .setUsage(AudioAttributes.USAGE_MEDIA)
    .build()
  private var owner: AudioManager.OnAudioFocusChangeListener? = null
  private var abandon: (() -> Int)? = null
  private var release: Runnable? = null

  fun acquire(): Boolean {
    cancelRelease()
    if (owner != null) return true
    val listener = object : AudioManager.OnAudioFocusChangeListener {
      override fun onAudioFocusChange(change: Int) {
        if (change >= 0) return
        handler.post {
          if (owner === this) {
            interrupted()
            releaseNow()
          }
        }
      }
    }
    val gain = AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
    val granted = try {
      if (Build.VERSION.SDK_INT >= 26) {
        val request = AudioFocusRequest.Builder(gain)
          .setAudioAttributes(attributes)
          .setWillPauseWhenDucked(true)
          .setOnAudioFocusChangeListener(listener, handler)
          .build()
        abandon = { manager.abandonAudioFocusRequest(request) }
        manager.requestAudioFocus(request)
      } else {
        abandon = { manager.abandonAudioFocus(listener) }
        manager.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, gain)
      }
    } catch (_: RuntimeException) {
      AudioManager.AUDIOFOCUS_REQUEST_FAILED
    }
    if (granted != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
      abandon = null
      return false
    }
    owner = listener
    return true
  }

  fun releaseLater() {
    cancelRelease()
    if (owner == null) return
    val task = object : Runnable {
      var attempts = 0
      override fun run() {
        if (release !== this) return
        attempts++
        if (!abandonGrant() && attempts < 3) handler.postDelayed(this, 1000)
      }
    }
    release = task
    handler.postDelayed(task, 300)
  }

  private fun cancelRelease() {
    release?.let { handler.removeCallbacks(it) }
    release = null
  }

  private fun abandonGrant(): Boolean {
    val result = try { abandon?.invoke() } catch (_: RuntimeException) { null }
    if (result != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return false
    owner = null
    abandon = null
    return true
  }

  fun releaseNow() {
    cancelRelease()
    if (owner != null) abandonGrant()
    owner = null
    abandon = null
  }
}
