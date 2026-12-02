package expo.modules.kharchasms

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.provider.Telephony
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

/**
 * Bank SMS capture for Kharcha (PRD v2 B1, B2). Reads only sender, body and time, never logs
 * message text, and sends nothing anywhere: messages go straight to the app's encrypted database.
 */
class KharchaSmsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.AppContextLost()

  private var pendingSave: Pair<Promise, String>? = null
  private var pendingPick: Promise? = null
  private var pendingShareText: String? = null

  private fun captureShareIntent(intent: Intent?) {
    if (intent?.action != Intent.ACTION_SEND) return
    val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()
    if (!text.isNullOrEmpty()) {
      pendingShareText = text
      intent.removeExtra(Intent.EXTRA_TEXT)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("KharchaSms")

    Events(EVENT_SMS, EVENT_NOTIFICATION, EVENT_TAG_ACTION, EVENT_SHARE_TEXT)

    OnCreate {
      current = WeakReference(this@KharchaSmsModule)
      captureShareIntent(appContext.currentActivity?.intent)
    }
    OnNewIntent { intent ->
      captureShareIntent(intent)
      if (!pendingShareText.isNullOrEmpty()) {
        sendEvent(EVENT_SHARE_TEXT, mapOf("text" to pendingShareText!!))
      }
    }
    OnDestroy { if (current?.get() === this@KharchaSmsModule) current = null }

    Function("consumePendingShareText") {
      val text = pendingShareText
      pendingShareText = null
      text
    }

    Function("hasPermission") {
      granted(Manifest.permission.READ_SMS) && granted(Manifest.permission.RECEIVE_SMS)
    }

    /** Inbox messages received after [sinceMs], oldest first, at most [limit]. Covers every SIM (edge 10). */
    AsyncFunction("readSms") { sinceMs: Double, limit: Int ->
      if (!granted(Manifest.permission.READ_SMS)) return@AsyncFunction emptyList<Map<String, Any>>()
      val out = ArrayList<Map<String, Any>>()
      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE),
        "${Telephony.Sms.DATE} > ?",
        arrayOf(sinceMs.toLong().toString()),
        "${Telephony.Sms.DATE} ASC LIMIT ${limit.coerceIn(1, 2000)}",
      )?.use { c ->
        val iAddress = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val iBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY)
        val iDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
        while (c.moveToNext()) {
          out.add(
            mapOf(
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
            context.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
              ?: error("Cannot open input stream")
          }
            .onSuccess { text -> promise.resolve(text) }
            .onFailure { err -> promise.reject("E_FILE_READ", err.message, err) }
        }
      }
    }
  }

  private fun granted(permission: String) =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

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

    /** The live module while the app is running; null when it isn't (back-fill covers that). */
    @Volatile
    internal var current: WeakReference<KharchaSmsModule>? = null
  }
}
