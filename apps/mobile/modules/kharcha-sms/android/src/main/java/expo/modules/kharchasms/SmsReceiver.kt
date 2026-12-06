package expo.modules.kharchasms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Telephony

/**
 * Hears new SMS. While the app is running it tells JS straight away, and JS reads the new messages
 * from the inbox (PRD B2: under 5 s). The broadcast's network timestamp differs from the inbox's
 * receive time, so the inbox is the single record. When the app isn't running nothing happens
 * here; the next app open or background run back-fills from the inbox (edge 11).
 */
class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    val flavor =
      runCatching {
        context.packageManager
          .getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
          .metaData
          ?.getString("kharcha.distribution")
      }.getOrNull()
    if (flavor == "play") return
    val module = KharchaSmsModule.current?.get() ?: return
    val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
    runCatching { module.emitSms(parts.size) }
  }
}
