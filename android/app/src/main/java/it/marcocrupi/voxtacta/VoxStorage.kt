package it.marcocrupi.voxtacta

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.JsonReader
import android.util.JsonToken
import com.facebook.fbreact.specs.NativeVoxStorageSpec
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.io.File
import java.io.StringReader
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.Future

internal class VoxStorage(private val context: ReactApplicationContext) : NativeVoxStorageSpec(context) {
  companion object {
    private val queue = Executors.newSingleThreadExecutor()
    private val provider = Executors.newSingleThreadExecutor()
    private var shared: LibraryDisk? = null
    private var nextCode = 4100

    @Synchronized private fun library(context: ReactApplicationContext): LibraryDisk =
      shared ?: LibraryDisk(File(context.filesDir, "VoxTacta"), AndroidFiles).also { shared = it }
  }

  private val disk = library(context)
  private val main = Handler(Looper.getMainLooper())
  private class Selection(val code: Int, val id: String, val promise: Promise) {
    var loading: Future<*>? = null
  }
  private var selection: Selection? = null
  @Volatile private var closed = false

  private fun run(promise: Promise, fallback: String = "failed", work: () -> Payload) {
    queue.execute {
      val result = try { work() } catch (_: Exception) { status(fallback) }
      if (!closed) promise.resolve(Arguments.makeNativeMap(result))
    }
  }

  override fun generateIdentifier(): String = UUID.randomUUID().toString()
  override fun imagesDirectory(): String = Uri.fromFile(disk.images).toString() + "/"
  override fun readDocuments(promise: Promise) = run(promise) { disk.read() }
  override fun inspectStore(promise: Promise) = run(promise) { disk.inspect() }
  override fun writeDocument(kind: String, text: String, promise: Promise) =
    run(promise, "unknown") { disk.write(kind, text) }
  override fun preserveDocument(kind: String, evidenceId: String, promise: Promise) =
    run(promise, "unknown") { disk.preserve(kind, evidenceId) }

  override fun collectImages(keep: String, promise: Promise) = run(promise) {
    val ids = mutableSetOf<String>()
    JsonReader(StringReader(keep)).use { reader ->
      reader.beginArray()
      while (reader.hasNext()) {
        require(reader.peek() == JsonToken.STRING)
        ids.add(reader.nextString())
      }
      reader.endArray()
      require(reader.peek() == JsonToken.END_DOCUMENT)
    }
    disk.collect(ids)
    status("collected")
  }

  override fun importImage(source: String, id: String, promise: Promise) {
    queue.execute { disk.beginImport() }
    main.post {
      if (closed) return@post
      val activity = context.currentActivity
      if (selection != null || activity == null || !identifier.matches(id) ||
          source !in listOf("photos", "files")) {
        promise.resolve(Arguments.makeNativeMap(status("failed")))
        return@post
      }
      val pending = Selection(nextCode++, id, promise)
      selection = pending
      try {
        val picker = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
          type = "image/*"
          addCategory(Intent.CATEGORY_OPENABLE)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        activity.startActivityForResult(picker, pending.code)
      } catch (_: Exception) {
        finish(pending, status("failed"))
      }
    }
  }

  private fun finish(pending: Selection, result: Payload) {
    if (selection !== pending || closed) return
    selection = null
    main.removeCallbacksAndMessages(pending)
    pending.promise.resolve(Arguments.makeNativeMap(result))
  }

  private val listener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      val pending = selection ?: return
      if (pending.code != requestCode || pending.loading != null || closed) return
      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri == null) {
        finish(pending, status(if (resultCode == Activity.RESULT_CANCELED) "cancelled" else "failed"))
        return
      }
      // A slow provider must never monopolize the document executor. Only a
      // still-current result enters the serial normalization/publication step.
      main.postAtTime({
        pending.loading?.cancel(true)
        finish(pending, status("failed"))
      }, pending, android.os.SystemClock.uptimeMillis() + 60_000)
      pending.loading = provider.submit {
        val bytes = try {
          ImageImport.read(context.contentResolver, uri)
        } catch (_: Exception) {
          null
        } catch (_: OutOfMemoryError) {
          null
        }
        main.post {
          if (selection !== pending || closed) return@post
          main.removeCallbacksAndMessages(pending)
          if (bytes == null) {
            finish(pending, status("failed"))
            return@post
          }
          queue.execute {
            val result = try {
              ImageImport.normalize(bytes, pending.id, disk)
            } catch (_: Exception) {
              status("failed")
            } catch (_: OutOfMemoryError) {
              status("failed")
            }
            main.post { finish(pending, result) }
          }
        }
      }
    }
  }

  override fun initialize() {
    super.initialize()
    context.addActivityEventListener(listener)
  }

  override fun invalidate() {
    closed = true
    context.removeActivityEventListener(listener)
    main.post {
      selection?.let {
        main.removeCallbacksAndMessages(it)
        it.loading?.cancel(true)
      }
      selection = null
    }
    super.invalidate()
  }
}
