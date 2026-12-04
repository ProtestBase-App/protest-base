import Darwin
import ExpoModulesCore
import Foundation
import MachO

public class DeviceIntegrityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DeviceIntegrity")

    AsyncFunction("checkAsync") { () -> [String: Bool] in
      #if targetEnvironment(simulator)
      return [
        "debuggerAttached": false,
        "hooked": false,
        "tampered": false,
        "rooted": false
      ]
      #else
      return [
        "debuggerAttached": DeviceIntegrityModule.isDebuggerAttached(),
        "hooked": DeviceIntegrityModule.isHooked(),
        "tampered": false,
        "rooted": DeviceIntegrityModule.isJailbroken()
      ]
      #endif
    }
  }

  private static let hookImageMarkers = [
    "frida",
    "substrate",
    "substitute",
    "libhooker",
    "ellekit",
    "cycript",
    "tweakinject",
    "systemhook",
    "sslkillswitch"
  ]

  private static let jailbreakPaths = [
    "/var/jb",
    "/private/var/jb",
    "/var/jb/Applications/Sileo.app",
    "/var/jb/Applications/Zebra.app",
    "/var/jb/usr/sbin/sshd",
    "/var/jb/bin/bash",
    "/var/jb/etc/apt",
    "/var/jb/var/lib/apt",
    "/Applications/Cydia.app",
    "/Applications/Sileo.app",
    "/Applications/Zebra.app",
    "/Library/MobileSubstrate/MobileSubstrate.dylib",
    "/usr/sbin/sshd",
    "/usr/libexec/cydia",
    "/bin/bash",
    "/etc/apt",
    "/private/var/lib/apt"
  ]

  private static let sandboxProbePath = "/private/protestbase_integrity_probe"
  private static let fridaServerPort: UInt16 = 27042
  private static let portTimeoutMs: Int32 = 100

  private static func isDebuggerAttached() -> Bool {
    var info = kinfo_proc()
    var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
    var size = MemoryLayout<kinfo_proc>.stride
    let result = sysctl(&mib, UInt32(mib.count), &info, &size, nil, 0)
    return result == 0 && (info.kp_proc.p_flag & P_TRACED) != 0
  }

  private static func isHooked() -> Bool {
    if getenv("DYLD_INSERT_LIBRARIES") != nil {
      return true
    }
    for index in 0..<_dyld_image_count() {
      guard let rawName = _dyld_get_image_name(index) else {
        continue
      }
      let name = String(cString: rawName).lowercased()
      if hookImageMarkers.contains(where: { name.contains($0) }) {
        return true
      }
    }
    return false
  }

  private static func isJailbroken() -> Bool {
    return hasJailbreakPath() || hasJailbreakSymlink() || canWriteOutsideSandbox()
      || isFridaServerListening()
  }

  private static func hasJailbreakPath() -> Bool {
    let fileManager = FileManager.default
    return jailbreakPaths.contains { fileManager.fileExists(atPath: $0) }
  }

  private static func hasJailbreakSymlink() -> Bool {
    return (try? FileManager.default.destinationOfSymbolicLink(atPath: "/var/jb")) != nil
  }

  private static func canWriteOutsideSandbox() -> Bool {
    do {
      try "probe".write(toFile: sandboxProbePath, atomically: false, encoding: .utf8)
      try? FileManager.default.removeItem(atPath: sandboxProbePath)
      return true
    } catch {
      return false
    }
  }

  private static func isFridaServerListening() -> Bool {
    let descriptor = Darwin.socket(AF_INET, SOCK_STREAM, 0)
    guard descriptor >= 0 else {
      return false
    }
    defer { Darwin.close(descriptor) }

    let flags = fcntl(descriptor, F_GETFL, 0)
    _ = fcntl(descriptor, F_SETFL, flags | O_NONBLOCK)

    var address = sockaddr_in()
    address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    address.sin_family = sa_family_t(AF_INET)
    address.sin_port = fridaServerPort.bigEndian
    address.sin_addr.s_addr = inet_addr("127.0.0.1")

    let connectResult = withUnsafePointer(to: &address) { pointer in
      pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        Darwin.connect(descriptor, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
      }
    }
    if connectResult == 0 {
      return true
    }
    guard errno == EINPROGRESS else {
      return false
    }

    var pollDescriptor = pollfd(fd: descriptor, events: Int16(POLLOUT), revents: 0)
    guard Darwin.poll(&pollDescriptor, 1, portTimeoutMs) > 0 else {
      return false
    }

    var socketError: Int32 = 0
    var length = socklen_t(MemoryLayout<Int32>.size)
    guard getsockopt(descriptor, SOL_SOCKET, SO_ERROR, &socketError, &length) == 0 else {
      return false
    }
    return socketError == 0
  }
}
