package expo.modules.kharchasms

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/**
 * Posts local "What was it?" notifications with up to 3 one-tap item action buttons (PRD C1).
 */
object TagPromptNotifier {
  const val CHANNEL_ID = "kharcha_tag_prompts"

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (mgr.getNotificationChannel(CHANNEL_ID) != null) return
    val ch =
      NotificationChannel(CHANNEL_ID, "Tag prompts", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "Quick 'What was it?' prompts for new UPI payments"
      }
    mgr.createNotificationChannel(ch)
  }

  fun show(
    context: Context,
    paymentId: Int,
    title: String,
    body: String,
    actions: List<Pair<Int, String>>,
  ) {
    ensureChannel(context)
    val openIntent =
      Intent(Intent.ACTION_VIEW, Uri.parse("kharcha://tag/$paymentId")).apply {
        setPackage(context.packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
    val openPending =
      PendingIntent.getActivity(
        context,
        paymentId * 10,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

    val builder =
      NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_menu_edit)
        .setContentTitle(title)
        .setContentText(body)
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .setAutoCancel(true)
        .setContentIntent(openPending)

    actions.take(3).forEachIndexed { idx, (itemId, label) ->
      val actionIntent =
        Intent(context, TagPromptReceiver::class.java).apply {
          action = TagPromptReceiver.ACTION_TAG
          putExtra(TagPromptReceiver.EXTRA_PAYMENT_ID, paymentId)
          putExtra(TagPromptReceiver.EXTRA_ITEM_ID, itemId)
        }
      val actionPending =
        PendingIntent.getBroadcast(
          context,
          paymentId * 10 + idx + 1,
          actionIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
      builder.addAction(0, label, actionPending)
    }

    runCatching { NotificationManagerCompat.from(context).notify(paymentId, builder.build()) }
  }

  fun cancel(context: Context, paymentId: Int) {
    runCatching { NotificationManagerCompat.from(context).cancel(paymentId) }
  }
}
