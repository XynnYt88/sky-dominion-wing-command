# Sky Dominion on Android

The offline Android app lives in `android/` (Capacitor 8, target SDK 36). It loads the game
from files packed inside the APK, so no internet connection is needed to play.
The online web version is built exactly as before (`bun run build`).

## Get the APK from your phone

1. Open the repository on GitHub in your phone's browser and sign in.
2. Tap **Actions** → **Android build**, then the newest run with a green check.
3. Scroll to **Artifacts** and tap:
   - **sky-dominion-debug-apk** to test on your phone, or
   - **sky-dominion-release-apk** for the signed release build.
4. You get a `.zip`. Open it in the Files app and tap the `.apk` inside.
5. If Android asks, allow your browser or Files app to **install unknown apps**, then tap **Install**.

**sky-dominion-release-aab** holds the signed `.aab` for the Google Play Console
(Release → Create new release → upload).

Every push builds again automatically. To start a build by hand: **Actions → Android build → Run workflow**.
Artifacts are kept for 30 days.

## Signing

Release APK and AAB are signed with the upload key stored in the repository's
**Settings → Secrets and variables → Actions**:

| Secret | Contents |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | upload keystore (PKCS12), base64 |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | key alias |
| `ANDROID_KEY_PASSWORD` | key password |

Nothing secret is in the source code. Without these secrets the debug APK still builds and the
release outputs are unsigned. With Play App Signing, a lost upload key can be reset
in the Play Console.

## Local build (optional)

```bash
bun install
bun run android:sync          # builds dist/android and copies it into the Android project
cd android && ./gradlew assembleDebug
```

Run `bun run build:android` after `bun run build`, because the web build clears `dist/`.
