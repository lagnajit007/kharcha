package expo.modules.kharchasms

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Listens for payment alerts from supported Indian UPI apps only (PRD B4).
 * Queues events locally in private SharedPreferences so alerts received while Kharcha is closed
 * are merged on next app open. Never logs notification text or sends data off-device.
 */
class UpiNotificationListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val pkg = sbn.packageName ?: return
    if (pkg !in ALLOWED_PACKAGES) return

    val notif = sbn.notification ?: return
    if ((notif.flags and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_GROUP_SUMMARY)) != 0) return

    val extras = notif.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val shortText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val text = bigText.ifEmpty { shortText }
    if (title.isEmpty() && text.isEmpty()) return

    enqueue(applicationContext, pkg, title, text, sbn.postTime)
    runCatching { KharchaSmsModule.current?.get()?.emitNotification() }
  }

  companion object {
    private const val PREFS = "kharcha_upi_notifs"
    private const val KEY_QUEUE = "queue"
    private const val MAX_QUEUED = 200
    private val lock = Any()

    val ALLOWED_PACKAGES = setOf(
      "com.google.android.apps.nbu.paisa.user", // GPay
      "com.phonepe.app", // PhonePe
      "net.one97.paytm", // Paytm
      "com.naviapp", // Navi
      "in.org.npci.upiapp", // BHIM
      "in.amazon.mShop.android.shopping", // Amazon Pay
      "com.dreamplug.androidapp", // CRED
    )

    internal fun enqueue(context: Context, pkg: String, title: String, text: String, receivedAt: Long) {
      synchronized(lock) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val arr = runCatching { JSONArray(prefs.getString(KEY_QUEUE, "[]") ?: "[]") }.getOrElse { JSONArray() }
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
        prefs.edit().putString(KEY_QUEUE, trimmed.toString()).apply()
      }
    }

    internal fun drain(context: Context): List<Map<String, Any>> {
      synchronized(lock) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_QUEUE, null) ?: return emptyList()
        prefs.edit().remove(KEY_QUEUE).apply()
        val arr = runCatching { JSONArray(raw) }.getOrElse { return emptyList() }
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
