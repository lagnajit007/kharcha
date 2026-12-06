package expo.modules.kharchasms

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import androidx.annotation.RequiresApi

/**
 * Quick Settings tile (Spec 07 P2): tapping "Add payment" opens Kharcha directly into Add payment
 * without requesting any permissions or reading any data.
 */
@RequiresApi(Build.VERSION_CODES.N)
class AddPaymentTileService : TileService() {
  override fun onStartListening() {
    super.onStartListening()
    qsTile?.let { tile ->
      tile.label = "Add payment"
      tile.state = Tile.STATE_INACTIVE
      tile.updateTile()
    }
  }

  override fun onClick() {
    super.onClick()
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("kharcha:///?action=add")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      val pending = android.app.PendingIntent.getActivity(
        this,
        701,
        intent,
        android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE,
      )
      startActivityAndCollapse(pending)
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}
