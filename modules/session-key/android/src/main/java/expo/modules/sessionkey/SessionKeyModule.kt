package expo.modules.sessionkey

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import org.json.JSONObject

class SessionKeyModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SessionKey")

    AsyncFunction("createKeyAsync") {
      deleteKey()
      val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, ANDROID_KEY_STORE)
      generator.initialize(
        KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_SIGN)
          .setAlgorithmParameterSpec(ECGenParameterSpec(CURVE))
          .setDigests(KeyProperties.DIGEST_SHA256)
          .build()
      )
      generator.generateKeyPair()
      Unit
    }

    AsyncFunction("keyStateAsync") {
      if (loadKeyStore().containsAlias(KEY_ALIAS)) "present" else "absent"
    }

    AsyncFunction("createProofAsync") { htm: String, htu: String, iat: Double, accessToken: String? ->
      val entry = loadKeyStore().getEntry(KEY_ALIAS, null) as? KeyStore.PrivateKeyEntry
      if (entry == null) null else buildProof(entry, htm, htu, iat.toLong(), accessToken)
    }

    AsyncFunction("deleteKeyAsync") {
      deleteKey()
      Unit
    }
  }

  private fun loadKeyStore(): KeyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }

  private fun deleteKey() {
    val keyStore = loadKeyStore()
    if (keyStore.containsAlias(KEY_ALIAS)) {
      keyStore.deleteEntry(KEY_ALIAS)
    }
  }

  private fun buildProof(
    entry: KeyStore.PrivateKeyEntry,
    htm: String,
    htu: String,
    iat: Long,
    accessToken: String?
  ): String {
    val publicKey = entry.certificate.publicKey as ECPublicKey
    val jwk = JSONObject()
      .put("kty", "EC")
      .put("crv", "P-256")
      .put("x", base64Url(fixedSize(publicKey.w.affineX)))
      .put("y", base64Url(fixedSize(publicKey.w.affineY)))
    val header = JSONObject()
      .put("typ", "dpop+jwt")
      .put("alg", "ES256")
      .put("jwk", jwk)
    val claims = JSONObject()
      .put("jti", base64Url(randomBytes(JTI_SIZE)))
      .put("htm", htm)
      .put("htu", htu)
      .put("iat", iat)
    if (accessToken != null) {
      claims.put("ath", base64Url(sha256(accessToken.toByteArray(Charsets.US_ASCII))))
    }
    val signingInput = base64Url(header.toString().toByteArray(Charsets.UTF_8)) +
      "." +
      base64Url(claims.toString().toByteArray(Charsets.UTF_8))
    val signer = Signature.getInstance(SIGNATURE_ALGORITHM)
    signer.initSign(entry.privateKey)
    signer.update(signingInput.toByteArray(Charsets.US_ASCII))
    return signingInput + "." + base64Url(derToRaw(signer.sign()))
  }

  private fun derToRaw(der: ByteArray): ByteArray {
    require(der.size > 2 && der[0] == DER_SEQUENCE) { "Unexpected signature encoding" }
    val lengthByte = der[1].toInt() and 0xff
    val start = if ((lengthByte and 0x80) != 0) 2 + (lengthByte and 0x7f) else 2
    val (r, afterR) = readInteger(der, start)
    val (s, _) = readInteger(der, afterR)
    return fixedSize(r) + fixedSize(s)
  }

  private fun readInteger(der: ByteArray, start: Int): Pair<BigInteger, Int> {
    require(der[start] == DER_INTEGER) { "Unexpected signature encoding" }
    val length = der[start + 1].toInt() and 0xff
    val valueStart = start + 2
    val value = BigInteger(1, der.copyOfRange(valueStart, valueStart + length))
    return value to valueStart + length
  }

  private fun fixedSize(value: BigInteger): ByteArray {
    val bytes = value.toByteArray()
    return when {
      bytes.size == COORDINATE_SIZE -> bytes
      bytes.size > COORDINATE_SIZE -> bytes.copyOfRange(bytes.size - COORDINATE_SIZE, bytes.size)
      else -> ByteArray(COORDINATE_SIZE - bytes.size) + bytes
    }
  }

  private fun sha256(input: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(input)

  private fun randomBytes(size: Int): ByteArray = ByteArray(size).also { SecureRandom().nextBytes(it) }

  private fun base64Url(input: ByteArray): String =
    Base64.encodeToString(input, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)

  companion object {
    private const val ANDROID_KEY_STORE = "AndroidKeyStore"
    private const val KEY_ALIAS = "be.protestbase.app.sessionkey"
    private const val CURVE = "secp256r1"
    private const val SIGNATURE_ALGORITHM = "SHA256withECDSA"
    private const val COORDINATE_SIZE = 32
    private const val JTI_SIZE = 16
    private const val DER_SEQUENCE: Byte = 0x30
    private const val DER_INTEGER: Byte = 0x02
  }
}
