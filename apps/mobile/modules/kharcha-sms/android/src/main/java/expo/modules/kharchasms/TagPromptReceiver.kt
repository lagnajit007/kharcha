package expo.modules.kharchasms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

/**
 * Handles one-tap item action buttons from "What was it?" notifications (PRD C1).
 * Queues `{ paymentId, itemId, taggedAt }` in SharedPreferences so JS applies it immediately
 * or on next open.
 */
class TagPromptReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != ACTION_TAG) return
    val paymentId = intent.getIntExtra(EXTRA_PAYMENT_ID, -1)
    val itemId = intent.getIntExtra(EXTRA_ITEM_ID, -1)
    if (paymentId <= 0 || itemId <= 0) return

    TagPromptNotifier.cancel(context, paymentId)
    enqueue(context.applicationContext, paymentId, itemId, System.currentTimeMillis())
    runCatching { KharchaSmsModule.current?.get()?.emitTagAction() }
  }

  companion object {
    const val ACTION_TAG = "expo.modules.kharchasms.ACTION_TAG_PAYMENT"
    const val EXTRA_PAYMENT_ID = "paymentId"
    const val EXTRA_ITEM_ID = "itemId"
    private const val PREFS = "kharcha_tag_actions"
    private const val KEY_QUEUE = "queue"
    private val lock = Any()

    internal fun enqueue(context: Context, paymentId: Int, itemId: Int, taggedAt: Long) {
      synchronized(lock) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val arr = runCatching { JSONArray(prefs.getString(KEY_QUEUE, "[]") ?: "[]") }.getOrElse { JSONArray() }
        arr.put(JSONObject().put("paymentId", paymentId).put("itemId", itemId).put("taggedAt", taggedAt))
        prefs.edit().putString(KEY_QUEUE, arr.toString()).apply()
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
              "paymentId" to obj.optInt("paymentId", -1),
              "itemId" to obj.optInt("itemId", -1),
              "taggedAt" to obj.optLong("taggedAt", 0L).toDouble(),
            ),
          )
        }
        return out
      }
    }
  }
}
