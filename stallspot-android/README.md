# StallSpot Android app

The app is a Trusted Web Activity: it opens https://stallspot.in full screen, so every website release reaches the app at once. Notification delegation is on: notifications the website sends (web push) show as StallSpot app notifications.

- `generate.mjs` builds the Android project from `stallspot-web/public/manifest.webmanifest` and the app icons in `stallspot-web/public/brand/`. Package id: `in.stallspot.app`.
- `.github/workflows/android-test-apk.yml` builds a **test** APK on GitHub (the cloud workspace can't download Android tools) and publishes it as a pre-release named `android-test-<n>`. It runs when this folder, the web manifest or the app icons change on `develop`, or by hand from the Actions tab.

## Test builds vs the Play Store

Test builds are signed with one permanent TEST key kept only as the encrypted GitHub secret `ANDROID_TEST_KEYSTORE_B64` (base64 of a debug keystore: alias `androiddebugkey`, password `android`; test only, never for the Play Store, never committed: this repo is public), so each new test build installs over the previous one. Its SHA-256 is in `stallspot-web/public/.well-known/assetlinks.json`, which lets the app open stallspot.in full screen with no address bar. Builds made before 18 Dec 2026 used throwaway keys and need one uninstall; the secret was added on 18 Dec 2026.

Before the Play Store:
1. Create an upload key, keep it only as an encrypted GitHub secret, and enrol in Play App Signing (Google keeps the real signing key).
2. Add the Play app-signing certificate's SHA-256 to `/.well-known/assetlinks.json` (keep or remove the test key's entry).
3. Add a release build to the workflow (`bundleRelease`, an `.aab` file).
