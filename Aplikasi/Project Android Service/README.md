# JOGLO Virtual — Android Service

Android Studio project scaffold for the JOGLO Virtual APK, integrated with the existing VPS web application.

## Open in Android Studio
1. Open this folder: `Aplikasi/Project Android Service`.
2. Use JDK 17.
3. Allow Gradle sync and install Android SDK Platform 35.
4. Build with **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

## Current scope
- Native Android application shell.
- WebView opens the existing JOGLO VPS website.
- Back, refresh and Home controls.
- Server URL can be configured and is saved locally.
- Internet permission only; no AI credentials are embedded in the APK.

## Important limitations of this starter
- This is an initial APK shell, not the finished multi-profile browser.
- VPN ON/OFF is not implemented natively yet. A button labelled VPN / HOME returns to the JOGLO home page; it does not start or stop a VPN tunnel.
- Separate Manus/Muse browser profiles, up to 3 per JOGLO user, require a dedicated isolated browser-process design and backend session APIs. Android WebView cookies are currently shared by this single WebView instance.
- Video downloads, background download handling and per-user VPN routing are not implemented in this APK shell.
- The current VPS address is HTTP. Production login and session cookies should use HTTPS before real user deployment.

Never store Manus/Muse passwords or VPN credentials in APK source or plaintext preferences.
