package expo.modules.kharchasms

import android.content.Context
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.max

/**
 * On-device OCR via Google ML Kit (Latin + Devanagari, PRD D2).
 * Groups recognized lines into reading rows by vertical midpoint so two-column receipts
 * ("Amul Milk     ₹54") merge cleanly onto a single line for the pure-TS receipt parser.
 */
object OcrReader {
  private val latinClient by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
  private val devanagariClient by lazy {
    TextRecognition.getClient(DevanagariTextRecognizerOptions.Builder().build())
  }

  fun readUri(context: Context, uri: Uri): String {
    val image = InputImage.fromFilePath(context, uri)
    val latinRes = runCatching { recognizeSync { latinClient.process(image) } }
    val devRes = runCatching { recognizeSync { devanagariClient.process(image) } }
    if (latinRes.isFailure && devRes.isFailure) {
      throw (latinRes.exceptionOrNull() ?: IllegalStateException("OCR failed"))
    }
    val latinLines = latinRes.getOrElse { emptyList() }
    val devLines = devRes.getOrElse { emptyList() }
    // Combine distinct lines when Devanagari script adds non-Latin text (e.g. Hindi receipts)
    val combined = ArrayList(latinLines)
    val hasDevanagari = Regex("[\\u0900-\\u097F]")
    for (line in devLines) {
      if (hasDevanagari.containsMatchIn(line.text)) combined.add(line)
    }
    return groupIntoRows(combined)
  }

  private fun recognizeSync(taskProvider: () -> com.google.android.gms.tasks.Task<Text>): List<Text.Line> {
    val latch = CountDownLatch(1)
    var lines: List<Text.Line> = emptyList()
    var failure: Exception? = null
    taskProvider()
      .addOnSuccessListener { result ->
        lines = result.textBlocks.flatMap { it.lines }
        latch.countDown()
      }
      .addOnFailureListener { err ->
        failure = err
        latch.countDown()
      }
    if (!latch.await(10, TimeUnit.SECONDS)) {
      throw IllegalStateException("OCR timed out")
    }
    failure?.let { throw it }
    return lines
  }

  private fun groupIntoRows(lines: List<Text.Line>): String {
    if (lines.isEmpty()) return ""
    val sorted =
      lines
        .filter { it.boundingBox != null && it.text.isNotBlank() }
        .sortedBy { it.boundingBox!!.centerY() }
    if (sorted.isEmpty()) return lines.joinToString("\n") { it.text }

    val rows = ArrayList<MutableList<Text.Line>>()
    for (line in sorted) {
      val box = line.boundingBox!!
      val placed =
        rows.lastOrNull()?.let { row ->
          val ref = row.first().boundingBox!!
          val tol = max(ref.height(), box.height()) * 0.65
          abs(ref.centerY() - box.centerY()) <= tol
        } == true
      if (placed) rows.last().add(line)
      else rows.add(mutableListOf(line))
    }

    return rows.joinToString("\n") { row ->
      row.sortedBy { it.boundingBox!!.left }.joinToString("  ") { it.text.trim() }
    }
  }
}
