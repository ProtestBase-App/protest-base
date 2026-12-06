import CryptoKit
import ExpoModulesCore
import Foundation
import Security

enum SessionKeyError: Error {
  case keychain(OSStatus)
  case accessControl
  case publicKey
  case randomBytes
}

public class SessionKeyModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SessionKey")

    AsyncFunction("createKeyAsync") {
      try SessionKeyModule.deleteKey()
      try SessionKeyModule.createKey()
    }

    AsyncFunction("keyStateAsync") { () throws -> String in
      try SessionKeyModule.findKey() == nil ? "absent" : "present"
    }

    AsyncFunction("createProofAsync") {
      (htm: String, htu: String, iat: Double, accessToken: String?) throws -> String? in
      guard let privateKey = try SessionKeyModule.findKey() else {
        return nil
      }
      return try SessionKeyModule.buildProof(
        privateKey: privateKey,
        htm: htm,
        htu: htu,
        iat: Int64(iat),
        accessToken: accessToken
      )
    }

    AsyncFunction("deleteKeyAsync") {
      try SessionKeyModule.deleteKey()
    }
  }

  private static let keyTag = Data("be.protestbase.app.sessionkey".utf8)

  private static func createKey() throws {
    #if targetEnvironment(simulator)
    let flags: SecAccessControlCreateFlags = []
    #else
    let flags: SecAccessControlCreateFlags = [.privateKeyUsage]
    #endif
    guard let access = SecAccessControlCreateWithFlags(
      kCFAllocatorDefault,
      kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
      flags,
      nil
    ) else {
      throw SessionKeyError.accessControl
    }
    var attributes: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeySizeInBits as String: 256,
      kSecPrivateKeyAttrs as String: [
        kSecAttrIsPermanent as String: true,
        kSecAttrApplicationTag as String: keyTag,
        kSecAttrAccessControl as String: access
      ]
    ]
    #if !targetEnvironment(simulator)
    attributes[kSecAttrTokenID as String] = kSecAttrTokenIDSecureEnclave
    #endif
    var error: Unmanaged<CFError>?
    guard SecKeyCreateRandomKey(attributes as CFDictionary, &error) != nil else {
      throw error?.takeRetainedValue() ?? SessionKeyError.keychain(errSecParam)
    }
  }

  private static func findKey() throws -> SecKey? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: keyTag,
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecReturnRef as String: true
    ]
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    switch status {
    case errSecSuccess:
      guard let item, CFGetTypeID(item) == SecKeyGetTypeID() else {
        throw SessionKeyError.keychain(status)
      }
      return (item as! SecKey)
    case errSecItemNotFound:
      return nil
    default:
      throw SessionKeyError.keychain(status)
    }
  }

  private static func deleteKey() throws {
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: keyTag
    ]
    let status = SecItemDelete(query as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else {
      throw SessionKeyError.keychain(status)
    }
  }

  private static func buildProof(
    privateKey: SecKey,
    htm: String,
    htu: String,
    iat: Int64,
    accessToken: String?
  ) throws -> String {
    guard let publicKey = SecKeyCopyPublicKey(privateKey) else {
      throw SessionKeyError.publicKey
    }
    var error: Unmanaged<CFError>?
    guard let point = SecKeyCopyExternalRepresentation(publicKey, &error) as Data?,
          point.count == 65 else {
      throw error?.takeRetainedValue() ?? SessionKeyError.publicKey
    }
    let jwk: [String: Any] = [
      "kty": "EC",
      "crv": "P-256",
      "x": base64Url(point.subdata(in: 1..<33)),
      "y": base64Url(point.subdata(in: 33..<65))
    ]
    let header: [String: Any] = ["typ": "dpop+jwt", "alg": "ES256", "jwk": jwk]
    var claims: [String: Any] = [
      "jti": base64Url(try randomBytes(16)),
      "htm": htm,
      "htu": htu,
      "iat": iat
    ]
    if let accessToken {
      claims["ath"] = base64Url(Data(SHA256.hash(data: Data(accessToken.utf8))))
    }
    let signingInput = "\(base64Url(try json(header))).\(base64Url(try json(claims)))"
    guard let der = SecKeyCreateSignature(
      privateKey,
      .ecdsaSignatureMessageX962SHA256,
      Data(signingInput.utf8) as CFData,
      &error
    ) as Data? else {
      throw error?.takeRetainedValue() ?? SessionKeyError.keychain(errSecParam)
    }
    let signature = try P256.Signing.ECDSASignature(derRepresentation: der).rawRepresentation
    return "\(signingInput).\(base64Url(signature))"
  }

  private static func json(_ object: [String: Any]) throws -> Data {
    try JSONSerialization.data(withJSONObject: object, options: [.sortedKeys, .withoutEscapingSlashes])
  }

  private static func randomBytes(_ count: Int) throws -> Data {
    var bytes = [UInt8](repeating: 0, count: count)
    guard SecRandomCopyBytes(kSecRandomDefault, count, &bytes) == errSecSuccess else {
      throw SessionKeyError.randomBytes
    }
    return Data(bytes)
  }

  private static func base64Url(_ data: Data) -> String {
    data.base64EncodedString()
      .replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }
}
