package expo.modules.kharchasms

import android.Manifest
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Optional evening reminder (Task 2): off by default, at user-chosen time, at most once per day,
 * respecting quiet hours, and opening Add payment.
 */
class EveningReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != ACTION_REMIND) return
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (!prefs.getBoolean(KEY_ENABLED, false)) return

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted =
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
          PackageManager.PERMISSION_GRANTED
      if (!granted) return
    }

    val quietStart = prefs.getInt(KEY_QUIET_START, 22)
    val quietEnd = prefs.getInt(KEY_QUIET_END, 8)
    val istCal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"))
    val currentHour = istCal.get(Calendar.HOUR_OF_DAY)
    if (isQuietHour(currentHour, quietStart, quietEnd)) return

    val todayKey =
      SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("Asia/Kolkata")
      }.format(Date())
    if (prefs.getString(KEY_LAST_DAY, "") == todayKey) return

    prefs.edit().putString(KEY_LAST_DAY, todayKey).apply()
    TagPromptNotifier.showAlert(
      context,
      EVENING_NOTIFICATION_ID,
      "daily",
      "Kharcha",
      "Anything you paid today that we missed?",
      "kharcha:///?action=add",
    )
  }

  companion object {
    const val ACTION_REMIND = "expo.modules.kharchasms.ACTION_EVENING_REMINDER"
    private const val PREFS = "kharcha.reminders"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_HOUR = "hour"
    private const val KEY_MINUTE = "minute"
    private const val KEY_QUIET_START = "quietStart"
    private const val KEY_QUIET_END = "quietEnd"
    private const val KEY_LAST_DAY = "lastFiredDay"
    private const val EVENING_NOTIFICATION_ID = 9201
    private const val REQ_CODE = 9201

    internal fun isQuietHour(hour: Int, startHour: Int, endHour: Int): Boolean {
      if (startHour == endHour) return false
      if (startHour < endHour) return hour >= startHour && hour < endHour
      return hour >= startHour || hour < endHour
    }

    fun configure(
      context: Context,
      enabled: Boolean,
      hour: Int,
      minute: Int,
      quietStart: Int,
      quietEnd: Int,
    ) {
      val clampedHour = hour.coerceIn(0, 23)
      val clampedMin = minute.coerceIn(0, 59)
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      prefs.edit()
        .putBoolean(KEY_ENABLED, enabled)
        .putInt(KEY_HOUR, clampedHour)
        .putInt(KEY_MINUTE, clampedMin)
        .putInt(KEY_QUIET_START, quietStart)
        .putInt(KEY_QUIET_END, quietEnd)
        .apply()

      val alarm = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      val pending =
        PendingIntent.getBroadcast(
          context,
          REQ_CODE,
          Intent(context, EveningReminderReceiver::class.java).apply { action = ACTION_REMIND },
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
      alarm.cancel(pending)
      if (!enabled) return

      val next =
        Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata")).apply {
          set(Calendar.HOUR_OF_DAY, clampedHour)
          set(Calendar.MINUTE, clampedMin)
          set(Calendar.SECOND, 0)
          set(Calendar.MILLISECOND, 0)
          if (timeInMillis <= System.currentTimeMillis() + 60_000L) {
            add(Calendar.DAY_OF_YEAR, 1)
          }
        }
      alarm.setInexactRepeating(
        AlarmManager.RTC_WAKEUP,
        next.timeInMillis,
        AlarmManager.INTERVAL_DAY,
        pending,
      )
    }
  }
}
