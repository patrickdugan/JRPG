# Gagamba Kid: Kalye Skyline — iPhone & Android Packaging Guide

The app ships with **unified controls** (Keyboard+Mouse, Multi-Touch Virtual Joystick + Action Cluster, and Gamepads) and supports **two mobile deployment paths**:

## Option 1: Instant Installable Mobile App (iPhone Safari & Android Chrome PWA)
1. Serve on LAN (`python gagamba-kid/launch.py 8124 --lan --no-open`) or deploy `gagamba-kid/dist/gagamba-kid-mobile-app.zip` to HTTPS hosting (GitHub Pages / Netlify / Cloudflare Pages).
2. **iPhone / iPad (Safari)**: Open the URL -> tap **Share** -> **Add to Home Screen**. Launches fullscreen in landscape with offline Service Worker caching and notch safe-area insets.
3. **Android (Chrome)**: Open the URL -> tap **Install App** / **Add to Home screen**.

## Option 2: Native iOS (`.ipa`) & Android (`.apk` / `.aab`) via Capacitor
```powershell
cd gagamba-kid/mobile
npm install

# Android (requires Android Studio / SDK)
npx cap add android
npx cap sync android
npx cap open android   # Build signed APK / AAB

# iPhone / iPad (requires macOS + Xcode)
npx cap add ios
npx cap sync ios
npx cap open ios       # Build & deploy to iPhone
```

## Rebuild Standalone Packaged Bundle
```powershell
powershell -ExecutionPolicy Bypass -File gagamba-kid/mobile/package-app.ps1
# Output: gagamba-kid/dist/gagamba-kid-mobile-app.zip
```
