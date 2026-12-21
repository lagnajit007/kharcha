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
    return groupIntoRows(mergeScriptLines(latinLines, devLines))
  }

  /**
   * Merges Latin and Devanagari OCR results without duplicating the same line box.
   * When a Devanagari recognizer line contains real Devanagari letters/digits (`U+0900..0963`,
   * `U+0966..097F`), it supersedes any overlapping Latin line on that box so Latin misreads
   * of Hindi glyphs (`"to,00"`, `"R4i QC"`) don't pollute item/discount text.
   */
  private fun mergeScriptLines(latinLines: List<Text.Line>, devLines: List<Text.Line>): List<Text.Line> {
    val devLettersOrDigits = Regex("[\\u0900-\\u0963\\u0966-\\u097F]")
    val relevantDev = devLines.filter { devLettersOrDigits.containsMatchIn(it.text) }
    if (relevantDev.isEmpty()) return latinLines

    val keptLatin =
      latinLines.filter { lat ->
        val lBox = lat.boundingBox ?: return@filter true
        relevantDev.none { dev ->
          val dBox = dev.boundingBox ?: return@none false
          boxesOverlapSameRow(lBox, dBox)
        }
      }
    return keptLatin + relevantDev
  }

  private fun boxesOverlapSameRow(a: android.graphics.Rect, b: android.graphics.Rect): Boolean {
    val interLeft = max(a.left, b.left)
    val interRight = kotlin.math.min(a.right, b.right)
    val interTop = max(a.top, b.top)
    val interBottom = kotlin.math.min(a.bottom, b.bottom)
    if (interRight <= interLeft || interBottom <= interTop) return false
    val minHeight = kotlin.math.min(a.height(), b.height()).coerceAtLeast(1)
    return (interBottom - interTop).toDouble() / minHeight >= 0.45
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
