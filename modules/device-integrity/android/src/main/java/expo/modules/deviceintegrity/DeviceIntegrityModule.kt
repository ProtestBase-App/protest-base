package expo.modules.deviceintegrity

import android.content.pm.ApplicationInfo
import android.os.Debug
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.net.InetSocketAddress
import java.net.Socket

class DeviceIntegrityModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DeviceIntegrity")

    AsyncFunction("checkAsync") {
      mapOf(
        "debuggerAttached" to isDebuggerAttached(),
        "hooked" to isHooked(),
        "tampered" to isTampered(),
        "rooted" to isRooted()
      )
    }
  }

  private fun isDebuggerAttached(): Boolean =
    Debug.isDebuggerConnected() || Debug.waitingForDebugger() || tracerPid() != 0

  private fun tracerPid(): Int =
    readLines("/proc/self/status")
      .firstOrNull { it.startsWith("TracerPid:") }
      ?.substringAfter(':')
      ?.trim()
      ?.toIntOrNull()
      ?: 0

  private fun isHooked(): Boolean =
    hasHookLibraryMapped() || hasHookThread() || isXposedLoaded()

  private fun hasHookLibraryMapped(): Boolean =
    readLines("/proc/self/maps").any { line ->
      val fileName = line.substringAfterLast('/').lowercase()
      HOOK_LIBRARY_MARKERS.any { fileName.contains(it) }
    }

  private fun hasHookThread(): Boolean {
    val tasks = File("/proc/self/task").listFiles() ?: return false
    return tasks.any { task ->
      val name = readLines("${task.path}/comm").firstOrNull()?.trim() ?: return@any false
      HOOK_THREAD_NAMES.contains(name)
    }
  }

  private fun isXposedLoaded(): Boolean =
    try {
      Class.forName(XPOSED_BRIDGE_CLASS, false, ClassLoader.getSystemClassLoader())
      true
    } catch (error: ClassNotFoundException) {
      false
    }

  private fun isTampered(): Boolean {
    val flags = appContext.reactContext?.applicationInfo?.flags ?: return false
    return (flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
  }

  private fun isRooted(): Boolean =
    hasSuBinary() || hasRootMount() || isFridaServerListening()

  private fun hasSuBinary(): Boolean {
    val pathDirs = System.getenv("PATH")?.split(':').orEmpty()
    return (SU_DIRECTORIES + pathDirs).distinct().any { dir -> File(dir, "su").exists() }
  }

  private fun hasRootMount(): Boolean =
    readLines("/proc/self/mounts").any { line ->
      val source = line.substringBefore(' ').lowercase()
      source.contains("magisk") || ROOT_MOUNT_SOURCES.contains(source)
    }

  private fun isFridaServerListening(): Boolean =
    try {
      Socket().use { socket ->
        socket.connect(InetSocketAddress(LOOPBACK, FRIDA_SERVER_PORT), PORT_TIMEOUT_MS)
        true
      }
    } catch (error: Exception) {
      false
    }

  private fun readLines(path: String): List<String> =
    try {
      File(path).readLines()
    } catch (error: Exception) {
      emptyList()
    }

  companion object {
    private const val XPOSED_BRIDGE_CLASS = "de.robv.android.xposed.XposedBridge"
    private const val LOOPBACK = "127.0.0.1"
    private const val FRIDA_SERVER_PORT = 27042
    private const val PORT_TIMEOUT_MS = 100

    private val HOOK_LIBRARY_MARKERS = listOf(
      "frida",
      "gum-js",
      "xposed",
      "lsposed",
      "edxposed",
      "substrate"
    )

    private val HOOK_THREAD_NAMES = setOf("gum-js-loop", "pool-frida", "linjector")

    private val SU_DIRECTORIES = listOf(
      "/system/bin",
      "/system/xbin",
      "/sbin",
      "/su/bin",
      "/system/sd/xbin",
      "/system/bin/.ext",
      "/data/local",
      "/data/local/bin",
      "/data/local/xbin",
      "/vendor/bin",
      "/product/bin",
      "/system_ext/bin",
      "/odm/bin",
      "/debug_ramdisk"
    )

    private val ROOT_MOUNT_SOURCES = setOf("ksu", "kernelsu", "apatch")
  }
}
