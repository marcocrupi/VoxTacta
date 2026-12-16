package it.marcocrupi.voxtacta

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.graphics.Paint
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import kotlin.math.roundToInt

internal object ImageImport {
  private const val INPUT_LIMIT = 32 * 1024 * 1024

  fun read(resolver: ContentResolver, uri: Uri): ByteArray {
    require(uri.scheme == ContentResolver.SCHEME_CONTENT)
    val result = ByteArrayOutputStream()
    checkNotNull(resolver.openInputStream(uri)).use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        check(!Thread.currentThread().isInterrupted)
        val count = input.read(buffer, 0, minOf(buffer.size, INPUT_LIMIT + 1 - result.size()))
        if (count < 0) break
        check(count > 0 && result.size() + count <= INPUT_LIMIT)
        result.write(buffer, 0, count)
      }
    }
    return result.toByteArray()
  }

  fun normalize(bytes: ByteArray, id: String, disk: LibraryDisk): Payload {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    require(bounds.outMimeType in setOf("image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"))
    val sample = sampleSize(bounds.outWidth, bounds.outHeight)
    require(sample != 0)
    val transform = Matrix()
    val decoded = if (Build.VERSION.SDK_INT >= 28) {
      // ImageDecoder applies the source orientation and rejects partial images.
      ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(bytes))) { decoder, info, _ ->
        val size = sampleSize(info.size.width, info.size.height)
        require(size > 0)
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        decoder.setTargetSampleSize(size)
      }
    } else {
      if (bounds.outMimeType == "image/jpeg") {
        val exif = ExifInterface(bytes.inputStream())
        when (exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) {
          2 -> transform.setScale(-1f, 1f)
          3 -> transform.setRotate(180f)
          4 -> transform.setScale(1f, -1f)
          5 -> { transform.setRotate(90f); transform.postScale(-1f, 1f) }
          6 -> transform.setRotate(90f)
          7 -> { transform.setRotate(-90f); transform.postScale(-1f, 1f) }
          8 -> transform.setRotate(-90f)
        }
      }
      val options = BitmapFactory.Options().apply { inSampleSize = sample }
      checkNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options))
    }
    val alpha = decoded.hasAlpha()
    val scale = minOf(1f, LONG_EDGE.toFloat() / maxOf(decoded.width, decoded.height))
    transform.postScale(scale, scale)
    val rect = android.graphics.RectF(0f, 0f, decoded.width.toFloat(), decoded.height.toFloat())
    transform.mapRect(rect)
    transform.postTranslate(-rect.left, -rect.top)
    val width = rect.width().roundToInt().coerceIn(1, LONG_EDGE)
    val height = rect.height().roundToInt().coerceIn(1, LONG_EDGE)
    // Render a fresh sRGB bitmap, with no EXIF, location or original payload.
    val output = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    Canvas(output).drawBitmap(decoded, transform, Paint(Paint.FILTER_BITMAP_FLAG))
    decoded.recycle()
    val encoded = ByteArrayOutputStream()
    val format = if (alpha) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG
    check(output.compress(format, 88, encoded))
    output.recycle()
    disk.publish(id, if (alpha) "png" else "jpg", encoded.toByteArray())
    return mapOf(
      "status" to "imported", "id" to id, "width" to width, "height" to height,
      "mediaType" to if (alpha) "image/png" else "image/jpeg",
    )
  }
}
