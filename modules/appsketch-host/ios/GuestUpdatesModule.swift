import ExpoModulesCore
import EXUpdates

/// Owns the `ExpoUpdates` name in every runtime. expo-updates ships its own
/// module under that name, so this package is named `native-appsketch-host`:
/// Expo autolinking registers modules in package-name order and the last one
/// wins, so this module replaces expo-updates' one.
///
/// - In a guest app's runtime it hands the guest its own manifest, so the
///   guest's `Constants.expoConfig` is its app.json, not AppSketch's.
/// - In AppSketch's own runtime it returns expo-updates' real constants, so an
///   OTA update's assets (`localAssets`) and config resolve as usual.
public final class GuestUpdatesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoUpdates")

    Constants { () -> [String: Any?] in
      if let manifest = GuestSession.shared.manifest(forBundleURL: self.appContext?.bundleURL) {
        return [
          "isEnabled": false,
          "isEmbeddedLaunch": false,
          "isUsingEmbeddedAssets": false,
          "manifestString": manifest,
          "localAssets": [String: String](),
          "isEmergencyLaunch": false,
          "runtimeVersion": nil,
          "channel": nil,
          "updateId": nil,
        ]
      }
      return AppController.sharedInstance.getConstantsForModule().toModuleConstantsMap()
    }
  }
}
