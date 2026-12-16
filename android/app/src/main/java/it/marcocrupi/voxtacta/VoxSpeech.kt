package it.marcocrupi.voxtacta

import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import com.facebook.fbreact.specs.NativeVoxSpeechSpec
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.common.LifecycleState

internal class VoxSpeech(private val context: ReactApplicationContext) :
  NativeVoxSpeechSpec(context), LifecycleEventListener {
  private val thread = HandlerThread("VoxSpeech").apply { start() }
  private val handler = Handler(thread.looper)
  private val focus = AudioFocus(checkNotNull(context.getSystemService(AudioManager::class.java)), handler) {
    cancel("interrupted")
  }
  private var engine: TextToSpeech? = null
  private var ready = false
  private var generation = 0
  private val waiting = mutableListOf<(TextToSpeech?) -> Unit>()
  private var sequence = 0L
  private class Request(val id: String, val playback: Playback, val deadline: Long) {
    var fallback = false
  }
  private var current: Request? = null
  @Volatile private var closed = false
  @Volatile private var foreground = context.lifecycleState == LifecycleState.RESUMED

  private fun post(action: () -> Unit) {
    handler.post { if (!closed) action() }
  }

  // The default is a live preference, not the identity of a connected service.
  // Use the initial client only for discovery (also works with no explicit
  // system setting). Only a package-specific connection may supply voices.
  private var binding: EngineBinding? = null

  private interface Pinned {
    fun systemPreference(): String?
  }

  private fun preferred(tts: TextToSpeech) = runCatching {
    val name = if (tts is Pinned) tts.systemPreference() else tts.defaultEngine
    name?.takeIf { it.isNotBlank() }
  }.getOrNull()

  private fun withEngine(request: Request? = null, action: (TextToSpeech?) -> Unit) {
    val existing = engine
    val target = existing?.let(::preferred)
    if (existing != null && binding?.matches(target) != true) {
      if (current !== request) cancel("interrupted")
      reset()
      settleWaiting()
    }
    if (ready) return action(engine)
    if (target == null && existing != null) return action(null)
    waiting.add(action)
    if (engine == null) connect(target, SystemClock.uptimeMillis() + 5000)
  }

  private fun settleWaiting() {
    val actions = waiting.toList()
    waiting.clear()
    actions.forEach { it(engine) }
  }

  private fun connect(target: String?, deadline: Long) {
    val version = ++generation
    fun initialized(success: Boolean) {
      if (version != generation || ready || closed) return
      val tts = engine
      val identity = binding
      if (success && tts != null && identity != null && identity.matches(preferred(tts))) {
        if (target == null) {
          reset()
          return connect(identity.id, deadline)
        }
        ready = runCatching {
          tts.setOnUtteranceProgressListener(progress) == TextToSpeech.SUCCESS &&
            tts.setAudioAttributes(focus.attributes) == TextToSpeech.SUCCESS &&
            tts.setPitch(1f) == TextToSpeech.SUCCESS
        }.getOrDefault(false)
      }
      if (!ready) reset()
      settleWaiting()
    }
    try {
      val listener = TextToSpeech.OnInitListener { result ->
        post { initialized(result == TextToSpeech.SUCCESS) }
      }
      val app = context.applicationContext
      if (target == null) {
        val probe = TextToSpeech(app, listener)
        engine = probe
        binding = preferred(probe)?.let(::EngineBinding)
        if (binding == null) return initialized(false)
      } else {
        val identity = EngineBinding(target)
        binding = identity
        engine = object : TextToSpeech(app, listener, target), Pinned {
          // Android can retry the default and then the highest-ranked
          // engine if explicit binding fails. Reject that path even on
          // SUCCESS. Our own preference checks bypass this override.
          override fun getDefaultEngine(): String? {
            identity.rejectFallback()
            return super.getDefaultEngine()
          }
          override fun systemPreference() = super.getDefaultEngine()
        }
      }
      handler.postAtTime({ initialized(false) }, this, deadline)
    } catch (_: RuntimeException) {
      initialized(false)
    }
  }

  private fun reset() {
    generation++
    ready = false
    runCatching { engine?.shutdown() }
    engine = null
    binding = null
  }

  private fun inventory(tts: TextToSpeech, language: String): Map<Candidate, Voice> {
    val identity = checkNotNull(binding)
    check(identity.matches(preferred(tts)))
    val defaultName = tts.defaultVoice?.name
    val voices = checkNotNull(tts.voices).filter {
      it.name.isNotBlank() && it.name == it.name.trim() && it.name.none(Char::isISOControl)
    }.associateBy {
      Candidate(
        it.locale.toLanguageTag(), "${identity.id}:${it.name}", it.isNetworkConnectionRequired,
        it.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED),
        it.quality, it.name == defaultName,
      )
    }
    check(identity.matches(preferred(tts)))
    return eligible(voices.keys.toList(), language).associateWith { voices.getValue(it) }
  }

  override fun prepare(language: String, preference: String) = post {
    // Bind and inspect only. No audio focus, utterance or event.
    withEngine { tts -> if (tts != null) runCatching { inventory(tts, language) } }
  }

  override fun listVoices(language: String, promise: Promise) = post {
    withEngine { tts ->
      val result = runCatching {
        val items = inventory(checkNotNull(tts), language).map { (candidate, voice) ->
          mapOf("identifier" to candidate.id, "name" to voice.name,
            "quality" to "default", "gender" to "unspecified")
        }
        Arguments.makeNativeArray(items)
      }
      promise.resolve(result.getOrNull())
    }
  }

  override fun voiceStatus(language: String, preference: String, promise: Promise) = post {
    withEngine { tts ->
      promise.resolve(runCatching {
        select(inventory(checkNotNull(tts), language).keys.toList(), preference).status
      }.getOrDefault("unknown"))
    }
  }

  override fun speak(
    requestId: String, text: String, language: String, preference: String,
    lowerPitch: Boolean, preview: Boolean,
  ) {
    val deadline = SystemClock.uptimeMillis() + 5000
    post {
      cancel("replaced")
      val request = Request(requestId, Playback((++sequence).toString()), deadline)
      current = request
      if (!foreground) return@post cancel("background")
      if (text.isBlank() || text.length > TextToSpeech.getMaxSpeechInputLength()) {
        return@post fail("invalidRequest")
      }
      handler.postAtTime({
        if (current === request && !request.playback.started) fail("startTimeout")
      }, request, deadline)
      withEngine(request) { tts ->
        if (request !== current) return@withEngine
        if (tts == null) return@withEngine fail("synthesizerFailed")
        try {
          val installed = inventory(tts, language)
          val choice = select(installed.keys.toList(), preference, preview)
          val voice = installed[choice.voice] ?: return@withEngine fail("voiceUnavailable")
          if (tts.setVoice(voice) != TextToSpeech.SUCCESS || tts.voice != voice) {
            return@withEngine fail("voiceUnavailable")
          }
          request.fallback = choice.status == "fallback"
          if (!focus.acquire()) return@withEngine fail("audioSessionFailed")
          if (!foreground || closed) return@withEngine cancel("background")
          if (SystemClock.uptimeMillis() >= deadline) return@withEngine fail("startTimeout")
          if (binding?.matches(preferred(tts)) != true) return@withEngine fail("voiceUnavailable")
          val result = tts.speak(text, TextToSpeech.QUEUE_FLUSH, Bundle(), request.playback.id)
          if (result != TextToSpeech.SUCCESS) fail("synthesizerFailed")
        } catch (_: RuntimeException) {
          fail("synthesizerFailed")
        }
      }
    }
  }

  override fun stop(requestId: String) = post {
    if (current?.id == requestId) cancel("stopped")
  }

  private val progress = object : UtteranceProgressListener() {
    override fun onStart(id: String) = post {
      val request = current ?: return@post
      val now = SystemClock.uptimeMillis()
      if (!request.playback.start(id, now)) return@post
      if (now >= request.deadline) return@post fail("startTimeout")
      if (!foreground) return@post cancel("background")
      emit(request, "started", if (request.fallback) mapOf("voiceFallback" to "true") else emptyMap())
      watch(request)
    }
    override fun onDone(id: String) = post { finish(id, "finished") }
    @Deprecated("Legacy TTS callback")
    override fun onError(id: String) = onError(id, TextToSpeech.ERROR)
    override fun onError(id: String, errorCode: Int) = post {
      finish(id, "failed", mapOf("error" to "synthesizerFailed"))
    }
    override fun onStop(id: String, interrupted: Boolean) = post {
      finish(id, "cancelled", mapOf("reason" to "interrupted"))
    }
  }

  private fun watch(request: Request) {
    handler.postAtTime({
      if (current === request && !closed) {
        val speaking = runCatching { engine?.isSpeaking == true }.getOrDefault(false)
        val error = request.playback.failure(SystemClock.uptimeMillis(), speaking)
        if (error == null) watch(request) else fail(error)
      }
    }, request, SystemClock.uptimeMillis() + 1000)
  }

  private fun cancel(reason: String) {
    current?.let { finish(it.playback.id, "cancelled", mapOf("reason" to reason)) }
  }

  private fun fail(error: String) {
    current?.let { finish(it.playback.id, "failed", mapOf("error" to error)) }
  }

  private fun finish(token: String, type: String, fields: Map<String, String> = emptyMap()) {
    val request = current ?: return
    if (!request.playback.end(token)) return
    current = null
    handler.removeCallbacksAndMessages(request)
    if (type != "finished" && ready) runCatching { engine?.stop() }
    focus.releaseLater()
    emit(request, type, fields)
  }

  private fun emit(request: Request, type: String, fields: Map<String, String>) {
    if (closed) return
    emitOnSpeechEvent(Arguments.makeNativeMap(fields + mapOf("requestId" to request.id, "type" to type)))
  }

  override fun initialize() {
    super.initialize()
    context.addLifecycleEventListener(this)
  }

  override fun onHostResume() { foreground = true }
  override fun onHostPause() {
    foreground = false
    post { cancel("background") }
  }
  override fun onHostDestroy() = onHostPause()

  override fun invalidate() {
    closed = true
    context.removeLifecycleEventListener(this)
    handler.post {
      handler.removeCallbacksAndMessages(null)
      waiting.clear()
      current = null
      runCatching { engine?.stop() }
      reset()
      focus.releaseNow()
      thread.quitSafely()
    }
    super.invalidate()
  }
}
