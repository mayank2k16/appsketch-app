package ai.appsketch.host

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.updates.UpdatesController

/**
 * Owns the `ExpoUpdates` name in every runtime. expo-updates ships its own
 * module under that name, so this package is named `native-appsketch-host`:
 * Expo autolinking registers modules in package-name order and the last one
 * wins, so this module replaces expo-updates' one.
 *
 * - In a guest app's runtime it hands the guest its own manifest, so the
 *   guest's `Constants.expoConfig` is its app.json, not AppSketch's.
 * - In AppSketch's own runtime it returns expo-updates' real constants, so an
 *   OTA update's assets (`localAssets`) and config resolve as usual.
 */
class GuestUpdatesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ExpoUpdates")

    Constants {
      val manifest = GuestSession.manifestFor(appContext.reactContext as? com.facebook.react.bridge.ReactContext)
      if (manifest != null) {
        mapOf(
          "isEnabled" to false,
          "isEmbeddedLaunch" to false,
          "isUsingEmbeddedAssets" to false,
          "manifestString" to manifest,
          "localAssets" to emptyMap<String, String>(),
          "isEmergencyLaunch" to false,
          "runtimeVersion" to null,
          "channel" to null,
          "updateId" to null
        )
      } else {
        UpdatesController.instance.getConstantsForModule().toModuleConstantsMap()
      }
    }
  }
}
