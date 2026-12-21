package expo.modules.kharchasms

import android.Manifest
import android.app.Activity
import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.provider.Telephony
import android.util.Base64
import org.json.JSONObject
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.content.IntentCompat
import androidx.documentfile.provider.DocumentFile
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.max
import kotlin.math.roundToInt

private class BoundedUtf8Buffer(private val maxBytes: Int) : ByteArrayOutputStream(8 * 1024) {
  fun append(bytes: ByteArray, length: Int) {
    if (count + length > maxBytes) throw IllegalArgumentException("Backup file is too large")
    write(bytes, 0, length)
  }

  fun decode(): String = String(buf, 0, count, Charsets.UTF_8)
}

/**
 * Bank SMS capture for Kharcha (PRD v2 B1, B2). Reads only sender, body and time, never logs
 * message text, and sends nothing anywhere: messages go straight to the app's encrypted database.
 */
class KharchaSmsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.AppContextLost()

  private var pendingSave: Pair<Promise, String>? = null
  private var pendingPick: Promise? = null
  private var pendingPickImage: Promise? = null
  private var pendingPickFolder: Promise? = null
  private var pendingShareText: String? = null
  private var pendingShareImageFile: File? = null

  private fun pruneOldShareCache(keep: File? = null) {
    val cutoff = System.currentTimeMillis() - 30 * 60_000L
    context.cacheDir
      .listFiles { _, name -> name.startsWith("kharcha-share-") }
      ?.forEach { f ->
        if (f.canonicalPath != keep?.canonicalPath && f.lastModified() < cutoff) f.delete()
      }
  }

  private fun copyToCacheImage(uri: Uri): File? =
    runCatching {
      pruneOldShareCache(pendingShareImageFile)
      val id = shareCounter.incrementAndGet()
      val mime = context.contentResolver.getType(uri)?.lowercase()
      val ext =
        when {
          mime == "image/png" || (mime == null && uri.path?.endsWith(".png", ignoreCase = true) == true) -> "png"
          mime == "image/webp" || (mime == null && uri.path?.endsWith(".webp", ignoreCase = true) == true) -> "webp"
          else -> "jpg"
        }
      val dst = File(context.cacheDir, "kharcha-share-${System.currentTimeMillis()}-$id.$ext")
      context.contentResolver.openInputStream(uri)?.use { input ->
        dst.outputStream().use { output -> input.copyTo(output) }
      } ?: return null
      dst
    }.getOrNull()

  private fun encodeCachedImageForAi(file: File): Map<String, String>? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, bounds)
    if (bounds.outWidth > 0 && bounds.outHeight > 0) {
      val maxOrig = max(bounds.outWidth, bounds.outHeight)
      var sample = 1
      while (maxOrig / (sample * 2) >= 1280) sample *= 2
      val opts = BitmapFactory.Options().apply { inSampleSize = sample }
      val decoded = BitmapFactory.decodeFile(file.absolutePath, opts)
      if (decoded != null) {
        val longest = max(decoded.width, decoded.height)
        val scaled =
          if (longest > 1280) {
            val scale = 1280f / longest.toFloat()
            Bitmap.createScaledBitmap(
              decoded,
              max(1, (decoded.width * scale).roundToInt()),
              max(1, (decoded.height * scale).roundToInt()),
              true,
            )
          } else {
            decoded
          }
        val baos = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 82, baos)
        if (scaled !== decoded) scaled.recycle()
        decoded.recycle()
        return mapOf(
          "base64" to Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP),
          "mimeType" to "image/jpeg",
        )
      }
    }
    val raw = file.readBytes()
    val mime =
      when {
        raw.size >= 4 && raw[0] == 0x89.toByte() && raw[1] == 0x50.toByte() -> "image/png"
        raw.size >= 12 &&
          raw[0] == 'R'.code.toByte() &&
          raw[1] == 'I'.code.toByte() &&
          raw[8] == 'W'.code.toByte() &&
          raw[9] == 'E'.code.toByte() -> "image/webp"
        else -> "image/jpeg"
      }
    return mapOf("base64" to Base64.encodeToString(raw, Base64.NO_WRAP), "mimeType" to mime)
  }

  private fun captureShareIntent(intent: Intent?) {
    if (!receiptOcrEnabled()) return
    if (intent?.action != Intent.ACTION_SEND) return
    val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()
    if (!text.isNullOrEmpty()) {
      pendingShareText = text
      intent.removeExtra(Intent.EXTRA_TEXT)
    }
    if (intent.type?.startsWith("image/") == true) {
      val uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
      if (uri != null) {
        pendingShareImageFile = copyToCacheImage(uri)
        intent.removeExtra(Intent.EXTRA_STREAM)
      }
    }
  }

  private fun receiptOcrEnabled(): Boolean =
    runCatching {
      context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
        .metaData?.getBoolean("kharcha.receiptOcr", false) == true
    }.getOrDefault(false)

  private fun isDebuggableApp(): Boolean =
    runCatching {
      (context.packageManager.getApplicationInfo(context.packageName, 0).flags and
        ApplicationInfo.FLAG_DEBUGGABLE) != 0
    }.getOrDefault(false)

  private fun qaFixturesDir(): File? {
    val internal = File(context.filesDir, "ocr-fixtures")
    if (internal.isDirectory) return internal
    val base = context.getExternalFilesDir(null) ?: return null
    return File(base, "ocr-fixtures")
  }

  private fun isCachedReceipt(file: File): Boolean =
    file.canonicalFile.parentFile == context.cacheDir.canonicalFile &&
      file.canonicalFile.name.startsWith("kharcha-share-")

  private fun distributionFlavor(): String {
    val value =
      runCatching {
        context.packageManager
          .getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
          .metaData
          ?.getString("kharcha.distribution")
      }.getOrNull()
    return if (value == "play") "play" else "sideload"
  }

  private fun isSideloadBuild(): Boolean = distributionFlavor() == "sideload"

  override fun definition() = ModuleDefinition {
    Name("KharchaSms")

    Events(EVENT_SMS, EVENT_NOTIFICATION, EVENT_TAG_ACTION, EVENT_SHARE_TEXT)

    Function("getDistributionFlavor") { distributionFlavor() }
    Function("getReceiptOcrEnabled") { receiptOcrEnabled() }

    OnCreate {
      current = WeakReference(this@KharchaSmsModule)
      captureShareIntent(appContext.currentActivity?.intent)
    }
    OnNewIntent { intent ->
      captureShareIntent(intent)
      if (!pendingShareText.isNullOrEmpty() || pendingShareImageFile != null) {
        sendEvent(EVENT_SHARE_TEXT, mapOf("text" to (pendingShareText ?: "")))
      }
    }
    OnDestroy { if (current?.get() === this@KharchaSmsModule) current = null }

    Function("consumePendingShareText") {
      if (!receiptOcrEnabled()) return@Function null
      val text = pendingShareText
      pendingShareText = null
      text
    }

    AsyncFunction("consumePendingShare") {
      if (!receiptOcrEnabled()) return@AsyncFunction null
      val text = pendingShareText
      val imgFile = pendingShareImageFile
      pendingShareText = null
      pendingShareImageFile = null
      if (imgFile != null && imgFile.exists()) {
        val ocr = runCatching { OcrReader.readUri(context, Uri.fromFile(imgFile)) }
        val ocrText = ocr.getOrNull() ?: ""
        val combined = listOfNotNull(text, ocrText.takeIf { it.isNotBlank() }).joinToString("\n")
        return@AsyncFunction mapOf(
          "text" to combined,
          "hadImage" to true,
          "imagePath" to imgFile.absolutePath,
          "ocrError" to ocr.isFailure,
        )
      }
      if (!text.isNullOrEmpty()) {
        return@AsyncFunction mapOf("text" to text, "hadImage" to false, "ocrError" to false)
      }
      null
    }

    AsyncFunction("readCachedImageBase64") { path: String ->
      if (!receiptOcrEnabled()) return@AsyncFunction null
      val f = File(path)
      if (!f.exists() || !isCachedReceipt(f)) return@AsyncFunction null
      encodeCachedImageForAi(f)?.get("base64")
    }

    AsyncFunction("readCachedImageForAi") { path: String ->
      if (!receiptOcrEnabled()) return@AsyncFunction null
      val f = File(path)
      if (!f.exists() || !isCachedReceipt(f)) return@AsyncFunction null
      encodeCachedImageForAi(f)
    }

    /** Lists pushed synthetic OCR fixtures for debug-only QA verification. */
    AsyncFunction("listQaOcrFixtures") {
      if (!isDebuggableApp() || !receiptOcrEnabled()) return@AsyncFunction emptyList<String>()
      val fixturesDir = qaFixturesDir() ?: return@AsyncFunction emptyList<String>()
      if (!fixturesDir.isDirectory) return@AsyncFunction emptyList<String>()
      fixturesDir.listFiles { f -> f.isFile }?.map { it.name }?.sorted() ?: emptyList<String>()
    }

    /** Runs on-device ML Kit OCR on a synthetic fixture pushed to QA app files (debug-only). */
    AsyncFunction("runOcrOnQaFixture") { filename: String ->
      if (!isDebuggableApp() || !receiptOcrEnabled()) return@AsyncFunction null
      val fixturesDir = qaFixturesDir()?.canonicalFile ?: return@AsyncFunction null
      val target = File(fixturesDir, File(filename).name).canonicalFile
      if (!target.startsWith(fixturesDir) || !target.isFile) return@AsyncFunction null
      val srcUri = Uri.fromFile(target)
      val cached = copyToCacheImage(srcUri)
      val readUri = Uri.fromFile(cached ?: target)
      val ocr = runCatching { OcrReader.readUri(context, readUri) }
      mapOf(
        "text" to (ocr.getOrNull() ?: ""),
        "hadImage" to true,
        "imagePath" to (cached?.absolutePath ?: ""),
        "ocrError" to ocr.isFailure,
      )
    }

    Function("clearCachedShareFile") { path: String ->
      runCatching {
        val f = File(path)
        if (f.exists() && isCachedReceipt(f)) f.delete()
      }
    }

    /** Clears all app-cached share images, temporary backup shares, pending prompts/actions, and posted notifications. */
    Function("clearAllTransientData") {
      var ok = true
      pendingShareText = null
      pendingShareImageFile = null
      runCatching {
        context.cacheDir
          .listFiles { _, name -> name.startsWith("kharcha-share-") }
          ?.forEach { f -> if (!f.delete()) ok = false }
      }.onFailure { ok = false }
      runCatching {
        val backupDir = File(context.cacheDir, "backups")
        if (backupDir.exists() && !backupDir.deleteRecursively()) ok = false
      }.onFailure { ok = false }
      runCatching { TagPromptReceiver.drain(context) }.onFailure { ok = false }
      runCatching { EveningReminderReceiver.configure(context, false, 21, 0, 22, 8) }.onFailure { ok = false }
      runCatching { NotificationManagerCompat.from(context).cancelAll() }.onFailure { ok = false }
      ok
    }

    Function("hasPermission") {
      isSideloadBuild() && granted(Manifest.permission.READ_SMS) && granted(Manifest.permission.RECEIVE_SMS)
    }

    /** Inbox messages received after [sinceMs] (tie-broken by [sinceId]), oldest first, at most [limit]. Covers every SIM (edge 10). */
    AsyncFunction("readSms") { sinceMs: Double, limit: Int, sinceId: Double? ->
      if (!isSideloadBuild() || !granted(Manifest.permission.READ_SMS)) return@AsyncFunction emptyList<Map<String, Any>>()
      val out = ArrayList<Map<String, Any>>()
      val ms = sinceMs.toLong()
      val lastId = sinceId?.toLong() ?: -1L
      val selection =
        if (lastId >= 0L) {
          "(${Telephony.Sms.DATE} > ? OR (${Telephony.Sms.DATE} = ? AND ${Telephony.Sms._ID} > ?))"
        } else {
          "${Telephony.Sms.DATE} > ?"
        }
      val args =
        if (lastId >= 0L) {
          arrayOf(ms.toString(), ms.toString(), lastId.toString())
        } else {
          arrayOf(ms.toString())
        }
      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        arrayOf(Telephony.Sms._ID, Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE),
        selection,
        args,
        "${Telephony.Sms.DATE} ASC, ${Telephony.Sms._ID} ASC LIMIT ${limit.coerceIn(1, 2000)}",
      )?.use { c ->
        val iId = c.getColumnIndexOrThrow(Telephony.Sms._ID)
        val iAddress = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val iBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY)
        val iDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
        while (c.moveToNext()) {
          out.add(
            mapOf(
              "id" to c.getLong(iId).toDouble(),
              "sender" to (c.getString(iAddress) ?: ""),
              "body" to (c.getString(iBody) ?: ""),
              "receivedAt" to c.getLong(iDate).toDouble(),
            ),
          )
        }
      }
      out
    }

    Function("isIgnoringBatteryOptimizations") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    /** Opens the system screen where the person can let Kharcha run in the background (edge 13). */
    Function("openBatterySettings") {
      val intent =
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      runCatching { context.startActivity(intent) }.onFailure {
        context.startActivity(
          Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
      }
    }

    Function("hasNotificationAccess") {
      NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    }

    Function("getNotificationHealth") {
      val listenerEnabled = NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
      val diag = UpiNotificationListener.readDiagnostics(context)
      mapOf(
        "sdkInt" to Build.VERSION.SDK_INT,
        "listenerEnabled" to listenerEnabled,
        "listenerConnected" to UpiNotificationListener.connected,
        "restrictedSettingsState" to
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            readAppOpState("android:access_restricted_settings")
          } else {
            "allowed"
          },
        "sensitiveNotificationsState" to
          if (Build.VERSION.SDK_INT >= 35) {
            readAppOpState("android:receive_sensitive_notifications")
          } else {
            "allowed"
          },
        "queuedCount" to (diag["queuedCount"] ?: 0),
        "lastPostedAt" to (diag["lastPostedAt"] ?: 0.0),
        "redactedCount" to (diag["redactedCount"] ?: 0),
        "lastRedactedAt" to (diag["lastRedactedAt"] ?: 0.0),
        "observedFields" to (diag["observedFields"] ?: ""),
      )
    }

    Function("requestNotificationRebind") {
      UpiNotificationListener.requestRebind(context)
    }

    Function("setNotificationCaptureEnabled") { enabled: Boolean ->
      UpiNotificationListener.setCaptureOptedIn(context, enabled && isSideloadBuild())
    }

    Function("clearNotificationQueue") {
      UpiNotificationListener.clearQueue(context)
    }

    Function("openAppInfoSettings") {
      context.startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }

    Function("openNotificationSettings") {
      val intent =
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      runCatching { context.startActivity(intent) }.onFailure {
        context.startActivity(
          Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
      }
    }

    AsyncFunction("drainNotifications") {
      UpiNotificationListener.drain(context)
    }

    Function("hasPostNotificationPermission") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return@Function true
      granted(Manifest.permission.POST_NOTIFICATIONS)
    }

    Function("showTagPrompt") { paymentId: Int, title: String, body: String, actions: List<Map<String, Any>> ->
      val parsed =
        actions.mapNotNull { m ->
          val id = (m["itemId"] as? Number)?.toInt() ?: return@mapNotNull null
          val label = m["label"] as? String ?: return@mapNotNull null
          id to label
        }
      TagPromptNotifier.show(context, paymentId, title, body, parsed)
    }

    Function("cancelTagPrompt") { paymentId: Int ->
      TagPromptNotifier.cancel(context, paymentId)
    }

    Function("showAlertNotification") { notificationId: Int, channelKey: String, title: String, body: String, deepLink: String ->
      TagPromptNotifier.showAlert(context, notificationId, channelKey, title, body, deepLink)
    }

    Function("scheduleEveningReminder") { enabled: Boolean, hour: Int, minute: Int, quietStart: Int, quietEnd: Int ->
      EveningReminderReceiver.configure(context, enabled, hour, minute, quietStart, quietEnd)
    }

    AsyncFunction("drainTagActions") {
      TagPromptReceiver.drain(context)
    }

    AsyncFunction("saveTextFile") { filename: String, mimeType: String, content: String, promise: Promise ->
      pendingSave?.first?.resolve(false)
      pendingSave = promise to content
      val intent =
        Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
          addCategory(Intent.CATEGORY_OPENABLE)
          type = mimeType
          putExtra(Intent.EXTRA_TITLE, filename)
        }
      runCatching { appContext.throwingActivity.startActivityForResult(intent, REQ_SAVE_FILE) }.onFailure { err ->
        pendingSave = null
        promise.reject("E_FILE_SAVE", err.message, err)
      }
    }

    AsyncFunction("shareTextFile") { filename: String, mimeType: String, content: String ->
      val safeName = File(filename).name.ifBlank { "kharcha-backup.kharcha" }
      val backupDir = File(context.cacheDir, "backups").apply { mkdirs() }
      val cutoff = System.currentTimeMillis() - 30 * 60_000L
      backupDir.listFiles()?.forEach { old -> if (old.lastModified() < cutoff) old.delete() }
      val file = File(backupDir, safeName)
      file.writeText(content, Charsets.UTF_8)
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.backupfileprovider", file)
      val shareIntent =
        Intent(Intent.ACTION_SEND).apply {
          type = mimeType
          putExtra(Intent.EXTRA_STREAM, uri)
          putExtra(Intent.EXTRA_SUBJECT, safeName)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
      val chooser = Intent.createChooser(shareIntent, "Send encrypted backup")
      appContext.throwingActivity.startActivity(chooser)
      true
    }

    AsyncFunction("shareRecapImage") { payloadJson: String ->
      val payload = JSONObject(payloadJson)
      val width = 1080
      val height = 1320
      val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bmp)
      canvas.drawColor(Color.parseColor("#F4F6EF"))

      val cardPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#12332A") }
      canvas.drawRoundRect(RectF(60f, 60f, width - 60f, height - 60f), 48f, 48f, cardPaint)

      val limePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#B6F36A") }
      val dividerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(48, 255, 255, 255)
        strokeWidth = 2f
      }
      val brandPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#B6F36A")
        textSize = 38f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      }
      val mutedPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(185, 255, 255, 255)
        textSize = 32f
      }
      val heroPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = 96f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      }
      val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(175, 255, 255, 255)
        textSize = 28f
      }
      val valPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = 38f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      }
      val pillTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#12332A")
        textSize = 28f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      }

      val padX = 112f
      canvas.drawText("kharcha", padX, 152f, brandPaint)
      canvas.drawText(payload.optString("monthLabel", "Monthly recap"), padX, 212f, mutedPaint)
      canvas.drawText("Spent before refunds", padX, 308f, labelPaint)
      canvas.drawText(payload.optString("totalLabel", "₹0"), padX, 412f, heroPaint)

      val statsLabel = payload.optString("statsLabel", "")
      if (statsLabel.isNotBlank()) {
        val pillWidth = minOf(width - padX * 2, pillTextPaint.measureText(statsLabel) + 56f)
        canvas.drawRoundRect(RectF(padX, 452f, padX + pillWidth, 514f), 31f, 31f, limePaint)
        canvas.drawText(statsLabel, padX + 28f, 493f, pillTextPaint)
      }

      canvas.drawLine(padX, 570f, width - padX, 570f, dividerPaint)

      var y = 640f
      val highlights = payload.optJSONArray("highlights")
      if (highlights != null) {
        val count = minOf(3, highlights.length())
        for (i in 0 until count) {
          val row = highlights.getJSONObject(i)
          canvas.drawText(row.optString("label", ""), padX, y, labelPaint)
          canvas.drawText(row.optString("value", ""), padX, y + 48f, valPaint)
          y += 120f
        }
      }

      val items = payload.optJSONArray("topItems")
      if (items != null && items.length() > 0) {
        canvas.drawLine(padX, y - 24f, width - padX, y - 24f, dividerPaint)
        y += 32f
        canvas.drawText("TOP ITEMS", padX, y, labelPaint)
        y += 54f
        val itemCount = minOf(3, items.length())
        for (i in 0 until itemCount) {
          val item = items.getJSONObject(i)
          val name = item.optString("name", "")
          val amt = item.optString("amount", "")
          canvas.drawText("${i + 1}. $name", padX, y, valPaint)
          val amtW = valPaint.measureText(amt)
          canvas.drawText(amt, width - padX - amtW, y, valPaint)
          y += 66f
        }
      }

      canvas.drawText("Local-first · On-device recap", padX, height - 110f, labelPaint)

      val cacheSubdir = File(context.cacheDir, "backups").apply { mkdirs() }
      cacheSubdir.listFiles()?.filter { it.name.startsWith("kharcha-recap-") }?.forEach { it.delete() }
      val file = File(cacheSubdir, "kharcha-recap-${System.currentTimeMillis()}.png")
      file.outputStream().use { out ->
        bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
      }
      bmp.recycle()

      val uri = FileProvider.getUriForFile(context, "${context.packageName}.backupfileprovider", file)
      val shareIntent =
        Intent(Intent.ACTION_SEND).apply {
          type = "image/png"
          putExtra(Intent.EXTRA_STREAM, uri)
          putExtra(Intent.EXTRA_SUBJECT, payload.optString("title", "Kharcha recap"))
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
      val chooser = Intent.createChooser(shareIntent, "Share monthly recap")
      appContext.throwingActivity.startActivity(chooser)
      true
    }

    AsyncFunction("pickTextFile") { mimeType: String, promise: Promise ->
      pendingPick?.resolve(null)
      pendingPick = promise
      val intent =
        Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
          addCategory(Intent.CATEGORY_OPENABLE)
          type = mimeType
        }
      runCatching { appContext.throwingActivity.startActivityForResult(intent, REQ_PICK_FILE) }.onFailure { err ->
        pendingPick = null
        promise.reject("E_FILE_PICK", err.message, err)
      }
    }

    AsyncFunction("pickImageAndOcr") { promise: Promise ->
      if (!receiptOcrEnabled()) {
        promise.resolve(null)
        return@AsyncFunction
      }
      pendingPickImage?.resolve(null)
      pendingPickImage = promise
      val intent =
        Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
          addCategory(Intent.CATEGORY_OPENABLE)
          type = "image/*"
        }
      runCatching { appContext.throwingActivity.startActivityForResult(intent, REQ_PICK_IMAGE) }.onFailure { err ->
        pendingPickImage = null
        promise.reject("E_IMG_PICK", err.message, err)
      }
    }

    AsyncFunction("pickBackupFolder") { promise: Promise ->
      pendingPickFolder?.resolve(null)
      pendingPickFolder = promise
      val intent =
        Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
          addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION or
              Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
              Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
          )
        }
      runCatching { appContext.throwingActivity.startActivityForResult(intent, REQ_PICK_FOLDER) }.onFailure { err ->
        pendingPickFolder = null
        promise.reject("E_DIR_PICK", err.message, err)
      }
    }

    AsyncFunction("writeBackupToFolder") { treeUriStr: String, filename: String, content: String ->
      val tree = DocumentFile.fromTreeUri(context, Uri.parse(treeUriStr)) ?: return@AsyncFunction false
      val existing = tree.findFile(filename)
      val doc = existing ?: tree.createFile("application/octet-stream", filename) ?: return@AsyncFunction false
      context.contentResolver.openOutputStream(doc.uri, "wt")?.use { stream ->
        stream.write(content.toByteArray(Charsets.UTF_8))
        stream.flush()
      } ?: return@AsyncFunction false
      true
    }

    OnActivityResult { _, payload ->
      when (payload.requestCode) {
        REQ_SAVE_FILE -> {
          val pending = pendingSave ?: return@OnActivityResult
          pendingSave = null
          val (promise, content) = pending
          val uri = if (payload.resultCode == Activity.RESULT_OK) payload.data?.data else null
          if (uri == null) {
            promise.resolve(false)
            return@OnActivityResult
          }
          runCatching {
            context.contentResolver.openOutputStream(uri, "wt")?.use { stream ->
              stream.write(content.toByteArray(Charsets.UTF_8))
              stream.flush()
            } ?: error("Cannot open output stream")
          }
            .onSuccess { promise.resolve(true) }
            .onFailure { err -> promise.reject("E_FILE_WRITE", err.message, err) }
        }
        REQ_PICK_FILE -> {
          val promise = pendingPick ?: return@OnActivityResult
          pendingPick = null
          val uri = if (payload.resultCode == Activity.RESULT_OK) payload.data?.data else null
          if (uri == null) {
            promise.resolve(null)
            return@OnActivityResult
          }
          runCatching {
            val documentSize = DocumentFile.fromSingleUri(context, uri)?.length() ?: 0L
            if (documentSize > MAX_BACKUP_FILE_BYTES) throw IllegalArgumentException("Backup file is too large")
            val output = BoundedUtf8Buffer(MAX_BACKUP_FILE_BYTES)
            val buffer = ByteArray(8 * 1024)
            context.contentResolver.openInputStream(uri)?.use { input ->
              while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                if (read > 0) output.append(buffer, read)
              }
            } ?: error("Cannot open input stream")
            output.decode()
          }
            .onSuccess { text -> promise.resolve(text) }
            .onFailure { err -> promise.reject("E_FILE_READ", err.message, err) }
        }
        REQ_PICK_IMAGE -> {
          val promise = pendingPickImage ?: return@OnActivityResult
          pendingPickImage = null
          val uri = if (payload.resultCode == Activity.RESULT_OK) payload.data?.data else null
          if (uri == null) {
            promise.resolve(null)
            return@OnActivityResult
          }
          Thread {
            runCatching {
              val cached = copyToCacheImage(uri)
              val targetUri = if (cached != null) Uri.fromFile(cached) else uri
              val ocr = runCatching { OcrReader.readUri(context, targetUri) }
              mapOf(
                "text" to (ocr.getOrNull() ?: ""),
                "hadImage" to true,
                "imagePath" to (cached?.absolutePath ?: ""),
                "ocrError" to ocr.isFailure,
              )
            }
              .onSuccess { res -> promise.resolve(res) }
              .onFailure { err -> promise.reject("E_OCR", err.message, err) }
          }.start()
        }
        REQ_PICK_FOLDER -> {
          val promise = pendingPickFolder ?: return@OnActivityResult
          pendingPickFolder = null
          val uri = if (payload.resultCode == Activity.RESULT_OK) payload.data?.data else null
          if (uri == null) {
            promise.resolve(null)
            return@OnActivityResult
          }
          runCatching {
            val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            context.contentResolver.takePersistableUriPermission(uri, flags)
            uri.toString()
          }
            .onSuccess { res -> promise.resolve(res) }
            .onFailure { err -> promise.reject("E_DIR_PERM", err.message, err) }
        }
      }
    }
  }

  private fun granted(permission: String) =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  private fun readAppOpState(op: String): String =
    runCatching {
      val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val uid = Process.myUid()
      val mode =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          appOps.unsafeCheckOpNoThrow(op, uid, context.packageName)
        } else {
          @Suppress("DEPRECATION")
          appOps.checkOpNoThrow(op, uid, context.packageName)
        }
      when (mode) {
        AppOpsManager.MODE_ALLOWED -> "allowed"
        AppOpsManager.MODE_IGNORED, AppOpsManager.MODE_ERRORED -> "denied"
        else -> "default"
      }
    }.getOrElse { "unknown" }

  /** Tells JS that new SMS arrived; JS reads them from the inbox so every path sees the same record. */
  internal fun emitSms(count: Int) {
    sendEvent(EVENT_SMS, mapOf("count" to count))
  }

  internal fun emitNotification() {
    sendEvent(EVENT_NOTIFICATION, emptyMap<String, Any>())
  }

  internal fun emitTagAction() {
    sendEvent(EVENT_TAG_ACTION, emptyMap<String, Any>())
  }

  companion object {
    const val EVENT_SMS = "onSms"
    const val EVENT_NOTIFICATION = "onNotification"
    const val EVENT_TAG_ACTION = "onTagAction"
    const val EVENT_SHARE_TEXT = "onShareText"
    private const val REQ_SAVE_FILE = 4041
    private const val REQ_PICK_FILE = 4042
    private const val REQ_PICK_IMAGE = 4043
    private const val REQ_PICK_FOLDER = 4044
    private const val MAX_BACKUP_FILE_BYTES = 64 * 1024 * 1024
    private val shareCounter = AtomicInteger(0)

    /** The live module while the app is running; null when it isn't (back-fill covers that). */
    @Volatile
    internal var current: WeakReference<KharchaSmsModule>? = null
  }
}
