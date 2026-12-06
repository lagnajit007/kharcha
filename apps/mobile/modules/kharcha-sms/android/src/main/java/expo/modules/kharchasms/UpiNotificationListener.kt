package expo.modules.kharchasms

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.pm.ApplicationInfo
import android.os.Build
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Listens for payment alerts from supported Indian UPI apps only (PRD B4).
 * Queues events locally in an Android Keystore AES-GCM encrypted short-lived handoff buffer
 * so alerts received while Kharcha is closed are merged cleanly into SQLCipher on next open.
 * Never logs notification text or sends data off-device.
 */
class UpiNotificationListener : NotificationListenerService() {
  override fun onListenerConnected() {
    connected = true
  }

  override fun onListenerDisconnected() {
    connected = false
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val pkg = sbn.packageName ?: return
    // Strictly filter supported payment apps before inspecting any notification content.
    if (pkg !in ALLOWED_PACKAGES) return
    if (!isCaptureOptedIn(applicationContext)) return

    val notif = sbn.notification ?: return
    val skipFlags = Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_FOREGROUND_SERVICE
    if ((notif.flags and skipFlags) != 0) return

    val extras = notif.extras
    val extracted = extractText(extras)
    val observedFields = collectFieldNames(extras)

    val isSensitiveRedacted =
      isLikelyRedacted(notif, extracted.title, extracted.text) ||
        (extracted.title.isEmpty() && extracted.text.isEmpty())

    if (isSensitiveRedacted) {
      recordDiagnostic(applicationContext, redacted = true, fields = observedFields)
      return
    }

    recordDiagnostic(applicationContext, redacted = false, fields = observedFields)
    enqueue(applicationContext, pkg, extracted.title, extracted.text, sbn.postTime)
    runCatching { KharchaSmsModule.current?.get()?.emitNotification() }
  }

  private data class Extracted(val title: String, val text: String)

  private fun extractText(extras: Bundle?): Extracted {
    if (extras == null) return Extracted("", "")
    val titleBig = extras.getCharSequence(Notification.EXTRA_TITLE_BIG)?.toString()?.trim().orEmpty()
    val titleShort = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val title = titleBig.ifEmpty { titleShort }

    val parts = LinkedHashSet<String>()
    fun addPart(raw: CharSequence?) {
      val s = raw?.toString()?.trim().orEmpty()
      if (s.isNotEmpty() && !s.equals(title, ignoreCase = true)) parts.add(s)
    }

    addPart(extras.getCharSequence(Notification.EXTRA_BIG_TEXT))
    addPart(extras.getCharSequence(Notification.EXTRA_TEXT))
    addPart(extras.getCharSequence(Notification.EXTRA_SUB_TEXT))
    addPart(extras.getCharSequence(Notification.EXTRA_SUMMARY_TEXT))

    extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.forEach { addPart(it) }

    // Support MessagingStyle bundles cleanly without assuming a single layout
    @Suppress("DEPRECATION")
    val messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
    messages?.forEach { item ->
      if (item is Bundle) {
        val sender = item.getCharSequence("sender")?.toString()?.trim().orEmpty()
        val msg = item.getCharSequence("text")?.toString()?.trim().orEmpty()
        val combined = listOfNotNull(sender.takeIf { it.isNotEmpty() }, msg.takeIf { it.isNotEmpty() }).joinToString(": ")
        addPart(combined)
      }
    }

    return Extracted(title = title, text = parts.joinToString("\n"))
  }

  private fun collectFieldNames(extras: Bundle?): String {
    if (extras == null) return ""
    val known =
      listOf(
        Notification.EXTRA_TITLE to "title",
        Notification.EXTRA_TITLE_BIG to "titleBig",
        Notification.EXTRA_TEXT to "text",
        Notification.EXTRA_BIG_TEXT to "bigText",
        Notification.EXTRA_SUB_TEXT to "subText",
        Notification.EXTRA_SUMMARY_TEXT to "summaryText",
        Notification.EXTRA_TEXT_LINES to "textLines",
        Notification.EXTRA_MESSAGES to "messages",
      )
    return known
      .filter { (key, _) ->
        val v = extras.get(key)
        when (v) {
          is CharSequence -> v.isNotBlank()
          is Array<*> -> v.isNotEmpty()
          else -> false
        }
      }
      .joinToString(",") { it.second }
  }

  private fun isLikelyRedacted(notif: Notification, title: String, text: String): Boolean {
    if (notif.visibility == Notification.VISIBILITY_SECRET && title.isEmpty() && text.isEmpty()) return true
    val combined = "$title $text".lowercase()
    return combined.contains("sensitive notification content hidden") ||
      combined.contains("contents hidden") ||
      combined.contains("notification content hidden")
  }

  companion object {
    private const val LEGACY_PREFS = "kharcha_upi_notifs"
    private const val HANDOFF_PREFS = "kharcha_upi_handoff_v1"
    private const val KEY_CIPHER_QUEUE = "cipher_queue"
    private const val KEY_OPTED_IN = "opted_in"
    private const val KEY_LAST_POSTED = "last_posted_at"
    private const val KEY_REDACTED_COUNT = "redacted_count"
    private const val KEY_LAST_REDACTED = "last_redacted_at"
    private const val KEY_OBSERVED_FIELDS = "observed_fields"
    private const val MAX_QUEUED = 200
    private const val MAX_AGE_MS = 24 * 3_600_000L
    private val lock = Any()

    @Volatile
    internal var connected: Boolean = false

    val ALLOWED_PACKAGES = setOf(
      "com.google.android.apps.nbu.paisa.user", // GPay
      "com.phonepe.app", // PhonePe
      "net.one97.paytm", // Paytm
      "com.naviapp", // Navi
      "in.org.npci.upiapp", // BHIM
      "in.amazon.mShop.android.shopping", // Amazon Pay
      "com.dreamplug.androidapp", // CRED
    )

    internal fun setCaptureOptedIn(context: Context, enabled: Boolean) {
      synchronized(lock) {
        val prefs = context.getSharedPreferences(HANDOFF_PREFS, Context.MODE_PRIVATE)
        prefs.edit().putBoolean(KEY_OPTED_IN, enabled).apply()
        if (!enabled) {
          prefs.edit().remove(KEY_CIPHER_QUEUE).apply()
          clearLegacyPrefs(context)
        }
      }
    }

    internal fun isCaptureOptedIn(context: Context): Boolean {
      // Automatic notification capture is disabled in release builds until device reliability is proven.
      if ((context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) == 0) return false
      val prefs = context.getSharedPreferences(HANDOFF_PREFS, Context.MODE_PRIVATE)
      // Default true when listener already enabled prior to meta flag so upgrades don't silently drop alerts
      return prefs.getBoolean(KEY_OPTED_IN, true)
    }

    internal fun requestRebind(context: Context) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        runCatching {
          NotificationListenerService.requestRebind(
            ComponentName(context, UpiNotificationListener::class.java),
          )
        }
      }
    }

    internal fun clearQueue(context: Context) {
      synchronized(lock) {
        context.getSharedPreferences(HANDOFF_PREFS, Context.MODE_PRIVATE)
          .edit()
          .remove(KEY_CIPHER_QUEUE)
          .remove(KEY_LAST_POSTED)
          .remove(KEY_REDACTED_COUNT)
          .remove(KEY_LAST_REDACTED)
          .remove(KEY_OBSERVED_FIELDS)
          .apply()
        clearLegacyPrefs(context)
      }
    }

    internal fun readDiagnostics(context: Context): Map<String, Any> {
      synchronized(lock) {
        val prefs = context.getSharedPreferences(HANDOFF_PREFS, Context.MODE_PRIVATE)
        val queueSize = readArrayLocked(context).length()
        return mapOf(
          "queuedCount" to queueSize,
          "lastPostedAt" to prefs.getLong(KEY_LAST_POSTED, 0L).toDouble(),
          "redactedCount" to prefs.getInt(KEY_REDACTED_COUNT, 0),
          "lastRedactedAt" to prefs.getLong(KEY_LAST_REDACTED, 0L).toDouble(),
          "observedFields" to (prefs.getString(KEY_OBSERVED_FIELDS, "") ?: ""),
        )
      }
    }

    private fun clearLegacyPrefs(context: Context) {
      runCatching { context.getSharedPreferences(LEGACY_PREFS, Context.MODE_PRIVATE).edit().clear().apply() }
    }

    private fun recordDiagnostic(context: Context, redacted: Boolean, fields: String) {
      synchronized(lock) {
        val prefs = context.getSharedPreferences(HANDOFF_PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val edit = prefs.edit().putLong(KEY_LAST_POSTED, now)
        if (fields.isNotEmpty()) edit.putString(KEY_OBSERVED_FIELDS, fields)
        if (redacted) {
          edit
            .putInt(KEY_REDACTED_COUNT, prefs.getInt(KEY_REDACTED_COUNT, 0) + 1)
            .putLong(KEY_LAST_REDACTED, now)
        }
        edit.apply()
      }
    }

    private fun readArrayLocked(context: Context): JSONArray {
      clearLegacyPrefs(context)
      val prefs = context.getSharedPreferences(HANDOFF_PREFS, Context.MODE_PRIVATE)
      val cipherText = prefs.getString(KEY_CIPHER_QUEUE, null) ?: return JSONArray()
      val plain = runCatching { NotificationCipher.decrypt(cipherText) }.getOrNull() ?: return JSONArray()
      val arr = runCatching { JSONArray(plain) }.getOrNull() ?: return JSONArray()
      val cutoff = System.currentTimeMillis() - MAX_AGE_MS
      val valid = JSONArray()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        if (obj.optLong("receivedAt", 0L) >= cutoff) valid.put(obj)
      }
      return valid
    }

    private fun writeArrayLocked(context: Context, arr: JSONArray) {
      val prefs = context.getSharedPreferences(HANDOFF_PREFS, Context.MODE_PRIVATE)
      if (arr.length() == 0) {
        prefs.edit().remove(KEY_CIPHER_QUEUE).apply()
        return
      }
      val enc = runCatching { NotificationCipher.encrypt(arr.toString()) }.getOrNull() ?: return
      prefs.edit().putString(KEY_CIPHER_QUEUE, enc).apply()
    }

    internal fun enqueue(context: Context, pkg: String, title: String, text: String, receivedAt: Long) {
      synchronized(lock) {
        val arr = readArrayLocked(context)
        val item =
          JSONObject()
            .put("packageName", pkg)
            .put("title", title)
            .put("text", text)
            .put("receivedAt", receivedAt)
        arr.put(item)

        val trimmed =
          if (arr.length() > MAX_QUEUED) {
            JSONArray().apply {
              for (i in (arr.length() - MAX_QUEUED) until arr.length()) put(arr.get(i))
            }
          } else {
            arr
          }
        writeArrayLocked(context, trimmed)
      }
    }

    internal fun drain(context: Context): List<Map<String, Any>> {
      synchronized(lock) {
        val arr = readArrayLocked(context)
        context.getSharedPreferences(HANDOFF_PREFS, Context.MODE_PRIVATE).edit().remove(KEY_CIPHER_QUEUE).apply()
        if (arr.length() == 0) return emptyList()
        val out = ArrayList<Map<String, Any>>(arr.length())
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          out.add(
            mapOf(
              "packageName" to obj.optString("packageName", ""),
              "title" to obj.optString("title", ""),
              "text" to obj.optString("text", ""),
              "receivedAt" to obj.optLong("receivedAt", 0L).toDouble(),
            ),
          )
        }
        return out
      }
    }
  }
}
