# OTA updates (expo-updates)

Added in Android build 82 / the next iOS build. Older store builds have no OTA.

- EAS project: `@appsketchai/appsketch-ai` (`af3e8c7a-633b-49cb-bae9-101adf3d12b5`, env.js
  `EAS_PROJECT_ID`). The old project `c3e1075b…` belonged to an Expo account we can't reach.
  Push notifications use Firebase, not this project.
- Channel `production` (request header set in app.config.ts, `Expo.plist`, `AndroidManifest.xml`;
  native dirs are hand-edited, keep all three in step).
- Runtime version = app version (`8.0.0`). JS-only changes can ship OTA; any native change
  (new native module, package.json `reanimated` flags, gradle/Podfile changes) needs a store
  build with a new `version`.
- Check on launch, no wait: an update downloads in the background and applies on the next
  cold start.

Publish (only when the owner asks; first one 2026-12-10, group 7cecaaf0…):

    APP_ENV=production npx eas-cli@27.11.0 update --channel production \
      --environment production --message "…"

The installed eas-cli 21 can't read app.config.ts; use 27.x.

## Guest apps keep their own `ExpoUpdates`

Guest apps run in their own runtime and read `Constants.expoConfig` through a module named
`ExpoUpdates`. expo-updates registers a module with the same name. Expo autolinking registers
modules in package-name order and the last one wins, so `modules/appsketch-host` is named
`native-appsketch-host` (sorts after `expo-updates`). Its `GuestUpdatesModule`:

- in a guest runtime returns the guest's manifest (as before);
- in AppSketch's own runtime forwards expo-updates' real constants
  (`AppController`/`UpdatesController.getConstantsForModule()`), so an OTA update's
  assets and config resolve.

The JS import stays `appsketch-host` (babel alias). Don't rename the package back.
