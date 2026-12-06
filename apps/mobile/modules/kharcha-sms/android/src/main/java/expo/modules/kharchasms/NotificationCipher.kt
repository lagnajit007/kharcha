package expo.modules.kharchasms

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hardware-backed Android Keystore AES-256-GCM cipher for the short-lived UPI notification
 * handoff buffer. Keeps transient alerts encrypted at rest before they are drained into
 * Kharcha's SQLCipher database.
 */
internal object NotificationCipher {
  private const val ANDROID_KEYSTORE = "AndroidKeyStore"
  private const val KEY_ALIAS = "kharcha_notif_handoff_v1"
  private const val TRANSFORMATION = "AES/GCM/NoPadding"
  private const val IV_LEN = 12
  private const val TAG_BITS = 128

  private fun getOrCreateKey(): SecretKey {
    val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
    if (existing != null) return existing
    val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
    val spec =
      KeyGenParameterSpec.Builder(
        KEY_ALIAS,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build()
    gen.init(spec)
    return gen.generateKey()
  }

  fun encrypt(plaintext: String): String {
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
    val iv = cipher.iv
    val encrypted = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
    val combined = ByteArray(IV_LEN + encrypted.size)
    System.arraycopy(iv, 0, combined, 0, IV_LEN)
    System.arraycopy(encrypted, 0, combined, IV_LEN, encrypted.size)
    return Base64.encodeToString(combined, Base64.NO_WRAP)
  }

  fun decrypt(encoded: String): String {
    val combined = Base64.decode(encoded, Base64.NO_WRAP)
    require(combined.size > IV_LEN) { "Corrupt encrypted payload" }
    val iv = combined.copyOfRange(0, IV_LEN)
    val ciphertext = combined.copyOfRange(IV_LEN, combined.size)
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(TAG_BITS, iv))
    return String(cipher.doFinal(ciphertext), Charsets.UTF_8)
  }
}
