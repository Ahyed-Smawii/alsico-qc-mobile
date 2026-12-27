# ALSICO QC — Android Deployment Report (Capacitor)

Date: 2026-12-26
Scope: Deployment milestone — package the existing ALSICO QC web application (V1.3) as a native Android app with Capacitor, without redesigning or rewriting the frontend.

> **V2 update — current pilot debug APK (2026-12-27).** See §0.1 for the V2 daily-scheduling
> artifact. The V1.6 APK facts in §0 below are kept for audit history; §1–15 are the historical
> V1.4/V1.5 deployment baseline.

## 0.1 V2 daily-scheduling debug build (current, 2026-12-27)

| Item | Value |
| --- | --- |
| Application | ALSICO QC `1.6.0`, channel `internship-pilot`, V2 daily scheduling pilot (`docs/v2-daily-scheduling-pilot.md`) |
| APK | `android/app/build/outputs/apk/debug/app-debug.apk` |
| APK size / timestamp | 9,328,424 bytes / 2026-12-27 15:08 |
| APK SHA-256 | `bc19fa6975769fd598b519f91b5d49716574b6bdb75925d53080324d6f11ff00` |
| Package identifier | `com.alsico.qc.dev` — **still the `.dev` identifier; must be explicitly approved/replaced by Alsico before any company distribution** |
| Version | `versionCode 3` (bumped from 2 to distinguish the V2 artifact), `versionName "1.6.0"` |
| SDK levels | `minSdkVersion 24`, `compileSdkVersion 36`, `targetSdkVersion 36` (unchanged; target factory tablet still unknown) |
| Label / activity | `ALSICO QC` / `com.alsico.qc.dev.MainActivity` |
| Permissions | `android.permission.INTERNET`, `com.alsico.qc.dev.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (AndroidX internal) |
| Native ABIs | `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64` |
| Signing | Debug certificate only (Android debug keystore); **not production-signed**, no release keystore or production signing credentials exist or were created |
| Production web bundle | `dist/index.html`, `assets/index-DI6sIiGS.js` (397.05 kB), `assets/index-D3BZui9n.css` (107.09 kB), 6 WAV sounds, 5 local garment illustrations, 3 web helper chunks; release suite scans the production build clean of demo fixture strings and tracker hosts |
| Synced assets | `android/app/src/main/assets/public/` — refreshed with `npx cap sync android` before the APK build |
| Build commands | `npm run build` (6.92 s) → `npx cap sync android` → `JAVA_HOME=E:/Java/jdk-21.0.13.1+2`, `ANDROID_HOME/ANDROID_SDK_ROOT=E:/Android/Sdk`, `cd android && ./gradlew.bat assembleDebug` → `BUILD SUCCESSFUL` (incremental 35 s; full rebuild 6m33s, 219 tasks) |
| APK metadata check | `aapt2 dump badging` (build-tools 36.0.0): package `com.alsico.qc.dev`, `versionCode='3'`, `versionName='1.6.0'`, minSdk 24, targetSdk 36, launchable activity `com.alsico.qc.dev.MainActivity` |
| Automated tests | See the final suite totals recorded in `docs/v2-scheduling-pilot-report.md` (headless Chrome harness, not an Android runtime) |
| Android emulator tests | **None performed** (no emulator/system image installed) |
| Physical device tests | **None performed** (no device connected; factory tablet not available) |

V2 adds the daily scheduling feature set (local Study 4 JSON import with preview/versioning,
« Planning du Jour » screen, automatic first-order selection, provisional daily target workflow,
over-target authorisation, separated reinspection, period closure, carry-over, revision notices,
IndexedDB schema v2 migration and extended backup/restore) while preserving all V1.6 pilot
guarantees (empty first launch, no automatic demo seed in production, truthful local-only status,
disabled integration adapters, no network calls) and the existing visual identity. See
`docs/v2-daily-scheduling-pilot.md` for the provisional rules and `docs/v2-scheduling-pilot-report.md`
for the milestone summary. Recurring prerequisites before company distribution remain: Alsico
approval of the final applicationId, a company-approved release keystore (never committed), target
tablet verification and a physical-device test pass.

## 0. V1.6 internship-pilot build (historical, 2026-12-26)

| Item | Value |
| --- | --- |
| Application | ALSICO QC `1.6.0`, channel `internship-pilot` |
| APK | `android/app/build/outputs/apk/debug/app-debug.apk` |
| APK size / timestamp | 9,306,323 bytes / 2026-12-26 21:13 |
| APK SHA-256 | `cf13c3d863e06598ac94e335ad4d928e1c55a60084a47f1fd0140df3917d1e6c` |
| Package identifier | `com.alsico.qc.dev` — **still the `.dev` identifier; must be explicitly approved/replaced by Alsico before any company distribution** |
| Version | `versionCode 2`, `versionName "1.6.0"` |
| SDK levels | `minSdkVersion 24`, `compileSdkVersion 36`, `targetSdkVersion 36` (unchanged; target factory tablet still unknown) |
| Label / activity | `ALSICO QC` / `com.alsico.qc.dev.MainActivity` |
| Permissions | `android.permission.INTERNET`, `com.alsico.qc.dev.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (AndroidX internal) |
| Native ABIs | `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64` |
| Signing | Debug certificate only (`C=US, O=Android, CN=Android Debug`), SHA-256 `0b6cf6136889bbf0e9f20868a7823f74d9719b3bbb3a30ee21a0c9f77fd7ed11`; **not production-signed**, no release keystore exists or was created |
| Production web bundle | `dist/index.html` (`502` B), `assets/index-C5ayjTy_.js` (279,974 B), `assets/index-D9l27mFh.css` (81,941 B), 6 WAV sounds, 5 garment images, 3 web helper chunks; `dist` and APK `assets/public` scanned clean of demo fixture strings and tracker hosts |
| Synced assets | `android/app/src/main/assets/public/` |
| Build commands | `npm run build` → `npx cap sync android` → `JAVA_HOME=E:/Java/jdk-21.0.13.1+2`, `ANDROID_HOME/ANDROID_SDK_ROOT=E:/Android/Sdk`, `cd android && ./gradlew.bat assembleDebug` → `BUILD SUCCESSFUL` (219 tasks, incremental after web/CSS sync) |
| Automated tests | 88/88 passing (storage 17, garments 7, interaction 10, persistence 12, layout 18, sound 15, release 9) — headless Chrome harness, not an Android runtime |
| Android emulator tests | None performed (no emulator/system image installed) |
| Physical device tests | None performed (no device connected; factory tablet not available) |

Pilot-build guarantees verified by the automated release suite and build scan:

- no demonstration seed in production (`@qc-demo-seed` resolves to the no-op stub); database starts
  empty with `orders: 0`, `sessions: 0`, `events: 0`, `photos: 0`, `journal: 0`;
- first launch shows a genuine empty state, local workstation configuration and manual order
  creation — no fictional inspector, order number, quantity, defect history or clock;
- truthful local status only ("Données locales", "Données enregistrées sur cet appareil —
  synchronisation externe non configurée", "Version 1.6.0 · hors ligne");
- integration adapters are disabled and make zero `fetch` calls.

Remaining Android prerequisites before a company release (not done in V1.6):

1. Alsico decision on the final applicationId (replace `com.alsico.qc.dev` if required) and version metadata.
2. Company-approved release keystore and signing configuration (see §15); never commit keystore or passwords.
3. Verification of the target factory tablet (model, Android version, WebView, resolution) to confirm
   `minSdkVersion 24` and offline assets/camera/gallery/share behaviour.
4. Physical-device test of install, first launch, camera/gallery, backup export via Share, restore
   via file picker, splash/launcher icon, rotation and hardware back button.
5. Company approval for any future Divatex, Kaizen Board or Study 4 network integration
   (see `docs/integrations/integration-roadmap.md`).

## 1. Historical V1.4/V1.5 baseline — Status at a glance

> The figures in this table describe the earlier V1.3/V1.4 deployment baseline, kept for audit history.

| Item | Status |
| --- | --- |
| Capacitor Android project | Created at `android/` (`com.alsico.qc.dev`, app name `ALSICO QC`) |
| Debug APK | **Built successfully** — `android/app/build/outputs/apk/debug/app-debug.apk` |
| APK size / SHA-256 | 9,210,051 bytes (8.78 MiB) / `dde57d6b2838cf0c6108fb2c57ce990312569a8b1e0cbd292c520262bd073515` |
| APK signing | Android debug certificate (`CN=Android Debug`), APK Signature Scheme v2 verified; **not a production key** |
| Web build | Operational (`npm run build` → `dist/`); web functionality preserved |
| Capacitor sync | Done (`npx cap sync android` → `android/app/src/main/assets/public/`) |
| Automated web/storage/interaction/persistence/layout tests | 58/58 passing (headless Chrome harness, not an Android runtime) |
| Android emulator tests | **None performed** — no emulator or system image installed in this environment |
| Physical Android tablet tests | **None performed** — `adb devices` shows no connected device; the ALSICO tablet was not available |
| Android Studio | **Not installed** — partial installer only at `E:\Android\android-studio-installer.exe` (212,807,680 bytes); not required for the CLI Gradle build |
| Divatex / auth / server sync / AI / production deployment | Not implemented (out of scope) |

> Important: no claim is made that the APK has been installed or exercised on a physical tablet or emulator. All Android runtime checks listed as "pending on device" in this report still need to be executed on real hardware.

---

## 2. Deliverables and locations

| Deliverable | Path |
| --- | --- |
| Debug APK | `android/app/build/outputs/apk/debug/app-debug.apk` |
| APK metadata | `android/app/build/outputs/apk/debug/output-metadata.json` |
| Capacitor config | `capacitor.config.json` |
| Android native project | `android/` |
| Synced web assets | `android/app/src/main/assets/public/` |
| Web production build | `dist/` |
| Branding generator | `scripts/generate-android-branding.py` |
| Branding resource preview | `screenshots/branding-preview.png` |
| Launcher icons / splash | `android/app/src/main/res/mipmap-*/ic_launcher*.png`, `mipmap-anydpi-v26/ic_launcher*.xml`, `drawable*/splash.png` |
| Android manifest / theme / FileProvider | `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/res/values/*.xml`, `android/app/src/main/res/xml/file_paths.xml` |
| Signed release APK instructions | Section 12 of this document |

---

## 3. Compatibility report

### 3.1 Environment found during the audit

| Component | Value |
| --- | --- |
| OS | Windows 10.0.26300 (x64), shell bash (Git Bash) |
| Node.js | v24.12.0 (Capacitor 8 requires Node ≥ 22) |
| npm | 11.6.2 |
| Vite / React | Vite 5.4.11, React 18.3.1, `@vitejs/plugin-react` 4.3.4 |
| Java | Eclipse Temurin OpenJDK 21.0.13.1+2 LTS (installed at `E:\Java\jdk-21.0.13.1+2`; **JAVA_HOME** required) |
| Android SDK | `E:\Android\Sdk` (`ANDROID_HOME` / `ANDROID_SDK_ROOT` must point to it) |
| SDK packages installed | `platforms/android-36`, `build-tools/36.0.0`, `build-tools/35.0.0` (added because AGP auto-requests it), `platform-tools` 37.0.3 (`adb` 1.0.41), `cmdline-tools/latest` |
| Gradle | 8.14.3 (wrapper `android/gradle/wrapper/gradle-wrapper.properties`; cached under `C:\Users\Agust\.gradle\wrapper\dists`) |
| Android Gradle Plugin | 8.13.0 (`android/build.gradle`) |
| Android Studio | Not installed; partial installer 212,807,680 bytes at `E:\Android\android-studio-installer.exe` (expected complete download ≈ 1.52 GB). Not needed by Gradle CLI, but required for `npx cap open android`, Device Manager and the SDK Manager GUI. |
| Connected devices | None (`adb devices -l` returned no rows) |
| Emulator / system image | Not installed |
| Playwright/Puppeteer | None — automated tests use a custom Node + Vite + headless Chrome CDP harness |

### 3.2 Capacitor version choice

Capacitor was pinned to **8.7.2** (not "latest at install time" via `@latest`), based on the official Capacitor 8 requirements and the installed Android toolchain:

| Package | Version |
| --- | --- |
| `@capacitor/core` | 8.7.2 |
| `@capacitor/cli` (dev) | 8.7.2 |
| `@capacitor/android` | 8.7.2 |
| `@capacitor/app` | 8.1.3 |
| `@capacitor/camera` | 8.2.10 |
| `@capacitor/filesystem` | 8.1.7 |
| `@capacitor/share` | 8.0.4 |

Resulting Android targets:

| Setting | Value |
| --- | --- |
| `minSdkVersion` | **24** (Android 7.0 Nougat) |
| `compileSdkVersion` / `targetSdkVersion` | **36** (Android 16) |
| Required Java | 21 (present) |
| AGP / Gradle | 8.13.0 / 8.14.3 (present) |
| Capacitor 8 documented requirement | Android Studio ≥ 2025.2.1 (not installed; only needed for GUI/IDE work) |

**Tablet baseline:** the ALSICO tablet model and Android version are currently **unknown**. Choosing `minSdkVersion 24` provides the widest device coverage supported by Capacitor 8 (Android 7.0+), and `targetSdkVersion 36` satisfies current Play/AGP defaults. If the factory tablet runs Android 6 or older, it cannot install this APK; that case would require re-targeting to an older Capacitor major version, which has not been done and must be evaluated first with the tablet data below. If the tablet is recent (Android 11–16), Capacitor 8.7.2 is an appropriate baseline and no re-targeting is expected.

**Information to collect manually** from the tablet (before controlled installation):

- Settings → About tablet: model, Android version, build number, security patch.
- Settings → Apps → Android System WebView: version (and whether Chrome or another WebView provider is enabled). An old WebView (< 100) is the main risk factor for IndexedDB behaviour; updating Android System WebView is strongly recommended.
- Settings → Display: resolution and screen density (or `adb shell wm size` / `adb shell wm density`).
- Free internal storage and app storage permission availability.
- Developer options → USB debugging enabled, cable connected, RSA fingerprint authorisation accepted; confirm with `adb devices` showing `device` (not `unauthorized`).
- Optional ADB commands once connected: `adb shell getprop ro.product.model`, `adb shell getprop ro.build.version.release`, `adb shell getprop ro.build.version.sdk`, `adb shell wm size`, `adb shell wm density`, `adb shell dumpsys webviewupdate`, `adb shell dumpsys package com.google.android.webview | grep versionName`.

**Missing components and installation:**

- For the Gradle CLI build: none missing. The initial build required `build-tools/35.0.0` (in addition to `36.0.0`), which was installed via Android SDK Manager (`sdkmanager --install "build-tools/35.0.0"`); JDK 21, platform 36, platform-tools and Gradle 8.14.3 are all present. The build then completed with `BUILD SUCCESSFUL`.
- Android Studio (for GUI opening / emulator management) is not installed. Installation procedure: download the complete Android Studio Windows installer from the official Android developer site (or run `winget install --id Google.AndroidStudio -e` from an elevated prompt), run the installer, choose "Custom", point Android SDK Location to `E:\Android\Sdk`, and let Setup finish. Set `ANDROID_HOME` and `JAVA_HOME` (`E:\Java\jdk-21.0.13.1+2`) in the environment so terminals inherit them. The partial file `E:\Android\android-studio-installer.exe` is incomplete and should not be executed as-is.

---

## 4. Capacitor integration summary

- Frontend untouched architecturally: same React 18 + Vite app (`src/qc/`), same `dist/` output, same approved UI/design.
- `capacitor.config.json`:
  - `appId`: `com.alsico.qc.dev`
  - `appName`: `ALSICO QC`
  - `webDir`: `dist`
  - `backgroundColor`: `#162235`
  - `android.allowMixedContent`: `false`
  - `plugins.SystemBars`: `{ "insetsHandling": "css", "style": "DARK", "hidden": false }`
- Android project generated with `npx cap add android` using Capacitor 8.7.2, then customized:
  - `MainActivity` remains the standard empty Capacitor `BridgeActivity` (no Kotlin rewrite).
  - `android:launchMode="singleTask"`, `android:configChanges` includes orientation/screenSize/keyboard/etc. so rotation does not recreate the WebView, `android:screenOrientation="unspecified"` (landscape and portrait allowed), `android:windowSoftInputMode="adjustResize"`.
  - `android:allowBackup="false"` (no Android cloud backup of factory data; explicit app backup/restore is used instead).
  - Theme: `AppTheme` / `AppTheme.NoActionBar` with navy `#162235` system bars and light icons (`windowLightStatusBar=false`), app background `#F4F2EE`; launch theme `Theme.SplashScreen` referencing `@drawable/splash`.
  - FileProvider `${applicationId}.fileprovider` with `res/xml/file_paths.xml` allowing the internal cache and external paths, used by the Share plugin when exporting a backup.
- `src/qc/utils/fileTransfer.js`, `src/qc/utils/photoCapture.js`, `src/qc/utils/backButton.js` detect `Capacitor.isNativePlatform()` and use native plugins only on Android/iOS; web behaviour is unchanged (browser download, file input, web back handling no-op).
- `package.json` scripts added for convenience:
  - `npm run android:sync` → `npm run build && cap sync android`
  - `npm run android:build` → `cd android && gradlew.bat assembleDebug`
  - `npm run android:install` → `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`
  - `npm run android:open` → `cap open android`

### 4.1 Android permissions list

APK badging and manifest show exactly:

| Permission | Origin | Purpose |
| --- | --- | --- |
| `android.permission.INTERNET` | Declared in `AndroidManifest.xml` | Required by Capacitor's local WebView asset server (`https://localhost`) and plugin bridge; no remote server is contacted by the app |
| `com.alsico.qc.dev.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Added by AndroidX Core library | Internal AndroidX broadcast-receiver protection (signature-level, self-only); not a user-facing runtime permission |

No `CAMERA`, no `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` / `READ_MEDIA_IMAGES`, no location, contacts, microphone, or network-state permission is declared.

Why no camera/storage permission: `@capacitor/camera` v8 launches the device's system camera app via `ACTION_IMAGE_CAPTURE` and the Android Photo Picker / `ACTION_GET_CONTENT` via `<queries>` entries only. The plugin's manifest contributes no `<uses-permission>` entries; verified in `node_modules/@capacitor/camera/android/src/main/AndroidManifest.xml`. No runtime permission prompt is expected for capture or gallery selection. Caveat: on a tablet without a system camera app or without a Photo Picker capable of returning an image (typical on very old Android 7–10 images), the plugin may fall back to a document picker or fail — this must be verified on the actual tablet; if capture fails there, declaring `CAMERA` and requesting it at runtime is the fallback (not done now, to keep permissions minimal).

---

## 5. Storage verification report (IndexedDB)

### 5.1 What the app uses

- Database `alsico-qc` version 1, object stores: `meta`, `orders`, `sessions`, `events`, `photos`, `journal` (`src/qc/storage/schema.js`).
- All writes go through atomic IndexedDB transactions with `StorageError` codes, idempotency keys (`actionId`, `requestId`), append-only events and journal, seed-once demo data, snapshot-based undo in `sessions.past`, and photos stored as `Blob` values in the `photos` store (object URLs are created only for display and revoked on unmount).
- `src/qc/storage/backupRepository.js` implements full export, pure validation and atomic replace-restore. `validatePhotos` accepts either base64 data URLs (from a parsed JSON file) or already-normalised non-empty `Blob`s (idempotent validation for the UI flow).

### 5.2 Verified in the automated harness (headless Chrome desktop, Vite dev server)

Verified by the 17 storage cases + 12 persistence UI cases:

1. Database initialisation and versioned schema (`alsico-qc` v1, expected stores and key paths).
2. Seed-once demo data (second boot does not overwrite).
3. Garment assignment persistence, validation, clearing and no default mapping.
4. Inspection event recording for conforme, retouche (multi-defects, comment, location, photo Blob), rejeté (explicit confirm) and reinspection isolation.
5. Counter persistence and invariant `Contrôlée = Conforme + Retouche + Rejeté` after real page reloads.
6. Defect occurrence persistence and history rows.
7. Undo after real reload / database close→reopen, including undo after backup restore and restart.
8. Photo Blob persistence across reloads (stored as Blob, not `blob:` URL; object URL revoked).
9. Failed-transaction atomicity: injected put failures leave counters, events, photos and drafts intact and allow retry.
10. Double-submission idempotency (one event per action).
11. Backup export: full summary, embedded base64 photo, mapping, journal and undone actions; parse round-trip returns Blobs with identical bytes.
12. Invalid backups refused before any write (malformed, wrong format/version, missing/duplicate records, inconsistent counters, invalid photo, external URL, size mismatch, broken references, etc.).
13. Restore: requires explicit `confirm: true`, single transaction over all six stores, failure rolls back and preserves prior data, page reloads after success, restored photo and undo work after reload, `meta.lastRestore` recorded; restore of an older snapshot replaces current data.

### 5.3 Android WebView status

**Not yet verified on an actual Android WebView.** No device or emulator was available in this environment, and browser IndexedDB data does not transfer automatically to the APK (separate origin/storage container: `https://localhost` inside the app). The first controlled installation on the tablet must run the device checklist below before any real factory data is entered, and the backup export should be taken first if data already exists.

Why IndexedDB is expected to work: Capacitor serves the bundled assets from a local `https://localhost` origin in the modern Android System WebView (Chromium), which implements the same IndexedDB engine as desktop Chrome. Risks are an outdated Android System WebView (update it), low storage (quota), or OEM WebView variants; these are exactly what the on-device checklist tests.

On-device verification procedure (maps to requested items 1–11):

1. Launch app: DB initialises and demo data loads without a storage error screen; verify counters 76 / 7 / 1, total 84, planned 120.
2. Confirm schema/migration state: `adb logcat` shows no IndexedDB/Quota errors; optional Chrome DevTools via `chrome://inspect` on a debug build to inspect `alsico-qc` v1 stores.
3. Record one Conforme; close and reopen app → counter and history persist.
4. Record one Retouche with multiple defects, comment, location and photo; reopen → event, defects and photo thumbnail persist.
5. Record one Rejeté using explicit confirmation; reopen → counts and rejection event persist.
6. Undo the last action; force-close (swipe away / `adb shell am force-stop com.alsico.qc.dev`); relaunch → undo state persists and photo stays attached to its event.
7. Record a reinspection (if exposed) and verify separate counters persist.
8. Set a garment illustration assignment, reopen → assignment persists.
9. Attach a photo, reopen, open History detail → photo retrievable after restart.
10. Export a backup from the app, confirm the JSON is readable and contains the latest events/photo; optionally restore on a clean install.
11. Repeat after a device reboot and after force-stop to confirm recovery.

If any IndexedDB defect appears on the tablet WebView, the planned fallback is SQLite (e.g. `@capacitor-community/sqlite`) with a migration path from the existing stores and export format. It has **not** been adopted: current evidence shows no need to move off IndexedDB, and SQLite would add a native dependency, schema duplication and migration risk. Benefits of SQLite would be predictable file-based durability and easier direct file backup; risks are a second data model, larger APK, complex blob/photo migration and loss of the already-tested IndexedDB transaction guarantees. Re-evaluate only if on-device testing shows IndexedDB failures.

---

## 6. Backup and restore documentation

Implemented in `src/qc/storage/backupRepository.js` and exposed through the "Sauvegarde" button in the Ordres screen (`src/qc/screens/BackupModal.jsx`).

### 6.1 Backup file format

JSON object:

```json
{
  "format": "alsico-qc-backup",
  "version": 1,
  "exportedAt": "ISO-8601 timestamp",
  "database": { "name": "alsico-qc", "version": 1 },
  "summary": { "orders": 1, "sessions": 1, "events": 5, "photos": 1, "journal": 2, "garmentAssignments": 0 },
  "data": {
    "meta": [],
    "orders": [],
    "sessions": [],
    "events": [],
    "photos": [],
    "journal": []
  }
}
```

Preserves: sessions (including snapshots in `past` for undo), inspection events (all fields: defect IDs, mode, outcome, comment, location, photoId, actionId, timestamps), event correction/undo journal entries, defects, comments, photographs (embedded as base64 `data:` URLs inside `photos[].blob`), and product-to-illustration mappings (`meta` key `garmentAssignments`). Restoring a backup replaces the complete local dataset, so undo snapshots and journal history are preserved as well.

### 6.2 Export

1. Open the **Ordres** screen, click **Sauvegarde**.
2. Review the local summary counts and click **Exporter la sauvegarde**.
3. File name: `alsico-qc-sauvegarde-YYYYMMDD-HHMMSS.json`.
4. On the web version the file downloads normally.
5. On Android (`exportBackupFile` in `src/qc/utils/fileTransfer.js`): the JSON is written to the app's internal cache directory via `@capacitor/filesystem` (`Directory.Cache`, UTF-8) and the system share sheet is opened via `@capacitor/share` (save to Files/Drive/etc.). Filesystem v8 builds local URIs with `Uri.fromFile` → `file:///data/user/0/com.alsico.qc.dev/cache/...`, which the Share plugin's FileProvider accepts because `res/xml/file_paths.xml` includes `<cache-path ... path="."/>`. If sharing is unavailable or cancelled, the modal reports that the file remains only in the app cache (not user-visible permanent storage) — retry sharing to save it to Files. The cache copy can be cleared by Android; the shared/saved copy is the reliable backup. **This native share path has not yet been exercised on a physical device.**

### 6.3 Import and restore safeguards

1. In **Sauvegarde**, choose a `.json` file. It is read and parsed before any write.
2. A complete validation runs (`validateBackup`):
   - format must be `alsico-qc-backup`, version must be `1`;
   - all six sections present and arrays; orders/sessions/events/photos/journal unique IDs;
   - counters and current state valid (`validateCurrentState`), active session present, events referenced by sessions and journal present, photos reference valid sessions/events with consistent `photoId`, valid garment IDs only;
   - photos must be non-empty valid base64 `data:` URLs (or already-normalised non-empty Blobs), with matching size when provided; missing photos or URL-only references are refused.
3. Invalid file: red error notice ("Sauvegarde refusée : … Les données locales n'ont pas été modifiées."), no confirmation panel, no local data touched.
4. Valid file: a confirmation panel shows file name, imported summary, the local count that will be replaced, an explicit warning that replacement is irreversible, and **Annuler / Remplacer les données locales**. Nothing is overwritten until the user confirms.
5. `restoreBackup(input, { confirm: true })` refuses without explicit confirmation (`RESTORE_NOT_CONFIRMED`). It clears and repopulates all six stores in one read-write IndexedDB transaction, writes `meta.lastRestore` (`restoredAt`, `backupExportedAt`, `summary`), then reloads the app. On any error the transaction aborts, the previous data stays intact and the UI reports failure.
6. There is no silent overwrite, no merge, no automatic backup and no cloud/network upload. Base64 photos make the JSON grow roughly 33% over binary sizes; export regularly before maintenance or factory data entry.

---

## 7. Offline and bundling verification

- `dist/index.html` references only local bundled assets; built JS/CSS (`index-*.js`, `index-*.css`), plugin web chunks (`web-*.js`) and all five technical drawings are under `assets/`.
- Synced copy in `android/app/src/main/assets/public/` contains `index.html`, CSS, JS, `cordova.js`, `cordova_plugins.js`, plugin chunks, and the five drawings:
  - `salopette-bretelles-*.jpg`
  - `veste-empiecement-contraste-*.jpg`
  - `veste-face-dos-annotee-*.png`
  - `veste-longue-travail-*.jpg`
  - `veste-poches-devant-*.jpg`
  (hashed output names; font/images are local).
- No external fonts (`@font-face` remote), no remote images, no CSS `@import`, no CDN scripts in the built app. The only `https://` strings found in bundled JS are documentation/error URLs inside library code (`capacitorjs.com`, `reactjs.org`), not fetched resources or assets.
- Inspection, history, undo, garment assignment, photos and backup/restore operate entirely on local IndexedDB and local assets; no network calls are made by the app.
- The existing `Synchro` indicator remains a clearly labelled **demonstration** status only. There is no fake synchronisation, no background upload, and **no Divatex integration**.

---

## 8. Camera and photo attachments

- `src/qc/utils/photoCapture.js` adds a native source sheet on Android (`src/qc/screens/DefectSelectionModal.jsx`) offering **Appareil photo** and **Galerie** (`Camera.takePhoto` / `Camera.chooseFromGallery`, both quality 82, `includeMetadata: true`; `correctOrientation: true`, `saveToGallery: false`, `editable: 'no'`).
- The returned media is read into a `File`/`Blob` via `fetch(webPath)` with a `Filesystem.readFile({ path: uri })` base64 fallback, then fed into the existing attachment pipeline. The photo is stored as a Blob in IndexedDB (`photos` store, referenced by the event). No temporary WebView object URL is stored; object URLs are created only for rendering and revoked.
- Preview and remove work on the selected photo before saving; after saving, the photo is retrieved from IndexedDB after app restart (already verified in the automated browser persistence suite and in the backup/restore test; **native camera/gallery capture and restart recovery on the tablet are pending device testing**).
- Permissions: none beyond the app's existing manifest (system camera + Photo Picker, see §4.1). No gallery write permission is requested and photos are not added to the public gallery (`saveToGallery: false`).

---

## 9. Tablet experience, navigation and branding

- **Orientation:** manifest uses `screenOrientation="unspecified"`; the layout is responsive and was tested in the browser harness at 1280×800, 1024×768 and 800×1280. Landscape is the primary workstation orientation; portrait remains usable. All screens scroll internally without page overflow at those sizes, and primary controls keep ≥ 44 px touch targets.
- **System bars:** Capacitor 8 built-in `SystemBars` plugin configured with `insetsHandling: 'css'`, `style: 'DARK'`, `hidden: false` — dark navy bars with light icons, no edge-to-edge content overlap (index.html viewport does not use `viewport-fit=cover`). The webview handles system-bar and IME insets; `adjustResize` is set for keyboard appearance.
- **Android back button:** `@capacitor/app` `backButton` listener registered in `src/qc/AlsicoQCApp.jsx`, with pure priority resolver in `src/qc/utils/backButton.js`: saving → ignore; open photo sheet → close it; open backup modal → close it; defect modal → cancel draft; reject confirmation → back to defects; Orders/History views → go to Inspection workspace; workspace root → exit (default Android minimise/back). Unit-tested in interaction test 10.
- **Modals/keyboard:** modals use the approved overlay/dialog design; internal scrolling enabled for small heights; inputs remain reachable with `adjustResize`.
- **Branding:** generated solely from the existing ALSICO QC identity (orange `#D9611C` badge with "A", white/orange wordmark "ALSICO QC", subtitle "CONTRÔLE FINAL", navy `#162235` background). `scripts/generate-android-branding.py` (Pillow) produces:
  - legacy `ic_launcher.png` and `ic_launcher_round.png` at mdpi→xxxhdpi (48→192 px);
  - adaptive icon foreground (transparent "A", 108 dp grid safe zone) with background `#D9611C` (also round variant, `mipmap-anydpi-v26`);
  - splash images in `drawable/splash.png`, `drawable-land-*`, `drawable-port-*` (mdpi→xxxhdpi) with centered badge and wordmark, plus Android 12+ `Theme.SplashScreen` configuration using the launcher icon.
  - A clean preview of all generated assets is saved at `screenshots/branding-preview.png`. No alternative ALSICO logo was invented and the visual identity is unchanged.
- Splash/launch screen and icons are compiled into the APK (verified resources present); visual appearance on a real launcher/splash **still needs on-device confirmation**.

---

## 10. Build and installation commands

All commands run from the project root `C:\Users\Agust\Desktop\ALSICO\app\AlsicoQCDesign` (PowerShell or Git Bash). Required environment (PowerShell example):

```powershell
$env:JAVA_HOME = "E:\Java\jdk-21.0.13.1+2"
$env:ANDROID_HOME = "E:\Android\Sdk"
$env:ANDROID_SDK_ROOT = "E:\Android\Sdk"
$env:Path = "E:\Android\Sdk\platform-tools;$env:JAVA_HOME\bin;$env:Path"
```

Git Bash equivalent: `export JAVA_HOME='E:\Java\jdk-21.0.13.1+2' ANDROID_HOME='E:\Android\Sdk' ANDROID_SDK_ROOT='E:\Android\Sdk'`.

| Step | Command |
| --- | --- |
| Install dependencies (fresh machine) | `npm install` |
| Build web app | `npm run build` |
| Sync Capacitor assets (after any web change) | `npx cap sync android` — or combined `npm run android:sync` |
| Build Android debug APK | `cd android && gradlew.bat assembleDebug` (Git Bash: `./gradlew.bat assembleDebug`), or `npm run android:build` from root |
| APK output | `android\app\build\outputs\apk\debug\app-debug.apk` |
| Install through ADB | `adb install -r android\app\build\outputs\apk\debug\app-debug.apk` — or `npm run android:install` |
| Open in Android Studio | `npx cap open android` — or `npm run android:open` (requires Android Studio installed) |
| Run automated tests | `npm test` (optionally `npm test -- storage` / `garments` / `interaction` / `persistence` / `layout`) |

Notes:

- The first Gradle build may download Gradle 8.14.3 and Android dependencies into `C:\Users\Agust\.gradle`; on a clean machine it also needs `platforms/android-36`, `build-tools/36.0.0` and `build-tools/35.0.0` via SDK Manager (`sdkmanager --install "platforms/android-36" "build-tools/36.0.0" "build-tools/35.0.0"`).
- The build in this environment took 20 min 43 s (cold cache) and completed with `BUILD SUCCESSFUL` (219 tasks).
- Debug builds are signed with the local Android debug keystore and are for controlled testing only; they are not production releases.

### 10.1 Installing on the ALSICO tablet (controlled test)

1. On the tablet: Settings → About → tap Build number 7 times to enable Developer options; enable **USB debugging**; connect via USB; accept the RSA authorisation prompt.
2. On the workstation: `adb devices` must list the tablet (status `device`). Optionally collect the model/Android/WebView/resolution data listed in §3.2 and record it in the compatibility report.
3. Install: `adb install -r android\app\build\outputs\apk\debug\app-debug.apk`.
4. Launch from the home screen or `adb shell monkey -p com.alsico.qc.dev -c android.intent.category.LAUNCHER 1` (or `adb shell am start -n com.alsico.qc.dev/.MainActivity`).
5. Run the Phase 9 manual test checklist (§11.3) before entering any real factory data; export a backup and verify it can be restored.

---

## 11. Test results

### 11.1 Automated tests (web/storage harness)

Run with `npm test` on desktop headless Chrome via CDP against the Vite dev server. These validate the same JavaScript code that is bundled into the APK, including IndexedDB transactions, backup/restore, UI flows, back-button logic and responsive layouts. They do **not** exercise Android WebView, native Camera, Share, Filesystem, SystemBars or the hardware back button.

| Suite | Result | Coverage summary |
| --- | --- | --- |
| storage | 17/17 | DB init/schema, seed-once, garment mapping, conforme/retouche/rejet/reinspection events, idempotency, undo, close/reopen, migration/versioning, failed transactions, sync-prep fields, backup export, invalid-backup rejection, restore atomicity/photo/undo-after-restart |
| garments | 7/7 | Five local drawing files and byte-identical integration, local loading and proportions, manual selection, persisted assignment and clearing, save-failure recovery, optional zones, full flow with illustration |
| interaction | 10/10 | Demo startup context, conforme, retouche (multi-defects/location/comment/photo), reject confirm/back, reinspection, navigation, preview options/modals, Synchro demo indicator, RETOUCHE/REJETÉ visual semantics, Android back-button resolver (12 cases) |
| persistence | 12/12 | Real reload persistence for conforme, retouche/photo Blob URL revocation, reject, reinspection; failure handling/retry for save/undo/reject; storage error screen; loading screen; double-submission idempotency; backup UI export/invalid file/cancel/confirm/restore-after-reload/photo/history |
| layout | 12/12 | At 1280×800, 1024×768, 800×1280: workspace/history/orders/backup modal, modals, boot/error, garment illustrations — no overflow, ≥44 px touch targets, font checks, backup modal fits viewport |

Total: **58/58 passing** (full `npm test` run after final code changes: storage 17/17, garments 7/7, interaction 10/10, persistence 12/12, layout 12/12, exit code 0).

### 11.2 APK static verification (this environment)

- `gradlew.bat assembleDebug`: `BUILD SUCCESSFUL in 20m 43s`, `219 actionable tasks: 219 executed`, `EXIT:0`.
- APK exists: `android/app/build/outputs/apk/debug/app-debug.apk` (9,210,051 bytes).
- `aapt2 dump badging`: package `com.alsico.qc.dev`, versionCode `1`, versionName `1.0`, label `ALSICO QC`, launchable activity `com.alsico.qc.dev.MainActivity`, `minSdkVersion:'24'`, `targetSdkVersion:'36'`, `compileSdkVersion='36'`, `supports-screens: small/normal/large/xlarge`, native code `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`.
- `aapt2 dump permissions`: `INTERNET` plus AndroidX's `com.alsico.qc.dev.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`; no CAMERA/storage/location permissions.
- `apksigner verify --verbose --print-certs`: **Verifies**, APK Signature Scheme v2 true; signer `CN=Android Debug`, certificate SHA-256 `0b6cf6136889bbf0e9f20868a7823f74d9719b3bbb3a30ee21a0c9f77fd7ed11`.
- APK contents: `assets/public/index.html`, hashed JS/CSS, three plugin web chunks, all five garment drawings (`veste-poches-devant`, `veste-empiecement-contraste`, `salopette-bretelles`, `veste-longue-travail`, `veste-face-dos-annotee`), `assets/capacitor.config.json`, `assets/capacitor.plugins.json`.

### 11.3 Emulator and physical-device testing

- **Emulator tests: none performed.** No AVD, emulator package or system image is installed; nested hardware acceleration is unavailable/unverified in this environment, and installing a multi-GB system image was not feasible here.
- **Physical-device tests: none performed.** `adb devices` returned an empty list throughout the session; the ALSICO tablet was not connected and has not been tested. Nothing in this report should be read as a claim of tablet testing.

Pending on-device manual checklist (all statuses: **Pending — requires tablet/emulator**):

| # | Scenario | Status |
| --- | --- | --- |
| 1 | Install APK via ADB | Pending |
| 2 | Launch application (splash → app, demo data) | Pending |
| 3 | Open production order | Pending |
| 4 | Select garment illustration | Pending |
| 5 | Record conforme garment | Pending |
| 6 | Record retouche garment | Pending |
| 7 | Select multiple defects | Pending |
| 8 | Attach photograph (camera and gallery) | Pending |
| 9 | Confirm rejection | Pending |
| 10 | Undo last action | Pending |
| 11 | Review history | Pending |
| 12 | Close and reopen application | Pending |
| 13 | Verify persistent inspection records | Pending |
| 14 | Verify photograph recovery after restart | Pending |
| 15 | Verify garment illustration loading (all five) | Pending |
| 16 | Test without Wi-Fi / airplane mode | Pending |
| 17 | Test Android back button | Pending (resolver logic unit-tested only) |
| 18 | Test landscape and portrait layouts | Pending (browser layout harness passes at target sizes) |
| 19 | Force-close (`adb shell am force-stop`) and relaunch recovery | Pending |
| 20 | Backup export via share sheet and restore after reinstall/restart | Pending |

---

## 12. Screenshots

- `screenshots/branding-preview.png` — preview composed from the **actual generated Android resources** (legacy icon, round icon, adaptive foreground composite, landscape/portrait splash, small 48 px launcher icon). This is a resource preview, not a device screenshot.
- Existing UI screenshots under `screenshots/alsico-qc-v1.3/` (and earlier milestone folders) are **web browser captures**, not captures of the packaged Android app.
- **No screenshots of the actual Android application were captured**, because no emulator or physical device was available. Once a tablet is connected, capture with `adb exec-out screencap -p > screenshots/android-01-launch.png` (and similarly for workspace, defects, history, backup modal).

---

## 13. Files created / modified for the Android deployment

Created (Android deployment):

- `capacitor.config.json`
- `android/` — generated Capacitor Android project, then customised:
  - `android/app/src/main/AndroidManifest.xml` (permissions, configChanges, launchMode, orientation, soft input, FileProvider, allowBackup=false)
  - `android/app/src/main/java/com/alsico/qc/dev/MainActivity.java`
  - `android/app/src/main/res/values/styles.xml`, `colors.xml`, `strings.xml`, `ic_launcher_background.xml`
  - `android/app/src/main/res/xml/file_paths.xml`
  - `android/app/src/main/res/mipmap-*` launcher icons, `mipmap-anydpi-v26/*.xml`, `drawable*/splash.png`
  - `android/app/build.gradle`, `android/variables.gradle`, `android/build.gradle` (defaults plus applicationId `com.alsico.qc.dev`, label `ALSICO QC`)
  - `android/app/src/main/assets/public/*` (synced web assets)
- `scripts/generate-android-branding.py`
- `screenshots/branding-preview.png`
- `src/qc/screens/BackupModal.jsx`
- `src/qc/utils/backButton.js`
- `src/qc/utils/fileTransfer.js`
- `src/qc/utils/photoCapture.js`
- `src/qc/storage/backupRepository.js`
- `docs/android-deployment-report.md` (this document)

Modified (existing app code):

- `src/qc/AlsicoQCApp.jsx` (back-button listener, backup modal state, native/offline integration)
- `src/qc/screens/OrdersView.jsx` (backup button and modal wiring)
- `src/qc/screens/DefectSelectionModal.jsx` (native photo source sheet)
- `src/qc/qc.css` (backup modal / photo source sheet styling; approved design preserved)
- `src/assets/Icons.jsx` (icons needed by the new controls)
- `src/qc/utils/storageFeedback.js` (backup import/restore error messages, local-data guarantee wording)
- `package.json` / `package-lock.json` (Capacitor dependencies and `android:*` scripts)
- `tests/browser/storage-cases.js` (backup export/validation/restore/undo tests)
- `tests/suites/persistence.test.mjs` (backup UI flow test)
- `tests/suites/interaction.test.mjs` (back-button priority test)
- `tests/suites/layout.test.mjs` (backup modal layout/touch tests)
- `docs/database-schema.md` / `docs/storage-architecture.md` etc. were kept from V1.2/V1.3; no V1.3 functionality or visual identity was removed.

No changes were made to the five garment drawing files or the garment catalogue/empty default mapping semantics.

---

## 14. Remaining limitations

1. **No Android runtime verification yet** — neither emulator nor physical tablet tests were executed; Camera/Gallery, Share export, SystemBars appearance, hardware back button, splash screen, WebView IndexedDB and force-close recovery must be verified on the actual ALSICO tablet (checklist §5.3 and §11.3).
2. **Target tablet information unknown** — Android version, WebView version, model and resolution still need to be collected. If it runs Android 6 or older, this Capacitor 8 APK will not install; re-targeting would need a compatibility decision. Update Android System WebView before field use.
3. **Android Studio not installed** — the CLI Gradle build works, but `npx cap open android` and the Device Manager require installing Android Studio (installer download was incomplete). See §3.2.
4. **Debug signing only** — debug APK uses the machine's debug keystore; not for production, distribution or long-term data preservation (uninstalling a debug build clears its data; installing with `adb install -r` preserves it).
5. **Camera fallback** — no CAMERA permission is declared by design (system camera + Photo Picker); on old/unusual tablets without a usable camera app or picker, capture may fail. If observed, add runtime CAMERA permission as a documented change.
6. **Backup export on Android** — depends on the system share sheet and FileProvider cache path; cancelled/unavailable share leaves the backup only in app cache (transient). Must be tested on the tablet. Backups are unencrypted JSON with base64 photos (privacy/size consideration); there is no scheduled/automatic backup, merge or versioning beyond format v1.
7. **IndexedDB remains the storage engine** — reliable in the Chromium harness; if the tablet WebView proves unreliable, SQLite evaluation would be required before migration (benefits/risks in §5.3).
8. **Offline-only by design** — the Synchro indicator is demonstration only; no Divatex or server synchronisation, authentication, AI analytics or production deployment exists.
9. **No actual Android screenshots** — only the branding resource preview and earlier web screenshots exist. Capture device screenshots after install.
10. **First-time build duration** — cold Gradle build took ~21 minutes and needs network access to Maven/Gradle repositories; subsequent builds are incremental. The machine's partial Android Studio installer must be re-downloaded completely before installing Studio.

---

## 15. Producing a future signed release APK

No production signing credentials were created in this milestone. When ALSICO is ready to distribute a release build, a designated release manager should:

1. **Generate a private keystore once** (never commit it; store it securely with backup):
   ```powershell
   keytool -genkeypair -v -keystore C:\secure\alsico-qc-release.jks -alias alsico-qc `
     -keyalg RSA -keysize 4096 -validity 10000
   ```
2. **Provide signing config without hard-coding secrets.** Create `android/keystore.properties` (keep it out of version control, e.g. add to `.gitignore`):
   ```properties
   storeFile=C:/secure/alsico-qc-release.jks
   storePassword=<keystore password>
   keyAlias=alsico-qc
   keyPassword=<key password>
   ```
   In `android/app/build.gradle`, load it and add a `signingConfigs.release` block, then attach it to `buildTypes.release`:
   ```groovy
   def keystorePropertiesFile = rootProject.file("keystore.properties")
   def keystoreProperties = new Properties()
   if (keystorePropertiesFile.exists()) {
       keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
   }
   android {
       signingConfigs {
           release {
               if (keystorePropertiesFile.exists()) {
                   storeFile file(keystoreProperties['storeFile'])
                   storePassword keystoreProperties['storePassword']
                   keyAlias keystoreProperties['keyAlias']
                   keyPassword keystoreProperties['keyPassword']
               }
           }
       }
       buildTypes {
           release {
               signingConfig keystorePropertiesFile.exists() ? signingConfigs.release : null
           }
       }
   }
   ```
3. **Build the release APK** (also consider `versionCode`/`versionName` bump and a unique, non-dev `applicationId` decision before distribution):
   ```powershell
   $env:JAVA_HOME = "E:\Java\jdk-21.0.13.1+2"
   $env:ANDROID_HOME = "E:\Android\Sdk"
   cd android
   .\gradlew.bat clean assembleRelease
   ```
   Output: `android\app\build\outputs\apk\release\app-release.apk` (or use `bundleRelease` for an AAB if publishing via Play).
4. **Verify the signature** with `apksigner verify --verbose --print-certs android\app\build\outputs\apk\release\app-release.apk` and confirm the certificate is the ALSICO release key, not the debug key.
5. **Distribute and install** the signed APK through the approved ALSICO channel (`adb install -r` or MDM). Keep the keystore safe: losing it prevents updates to an installed release build.
