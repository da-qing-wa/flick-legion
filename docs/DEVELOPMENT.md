# Development guide

## Run it

You need Node.js 24 or newer.

```bash
npm install     # once
npm run dev     # play on this computer, at the address it prints
npm run phone   # play on a phone in the same Wi-Fi, at the Network address it prints
npm run build   # make the dist folder, which any static web host can serve
npm run ios     # copy the latest build into the iPhone project
npm run android # copy the latest build into the Android project
npm run apk     # the same, then make the Android app
```

Saves live in the browser. Another browser, or clearing the site's data, starts from zero.

## Install on an iPhone

The iPhone version is packaged with [Capacitor](https://capacitorjs.com). All files are inside the app, so it plays offline. You need a Mac with Xcode, and iOS 16.4 or newer on the phone.

1. Run `npm install`, then `npm run ios`. Run `npm run ios` again after every change to the game.
2. Run `npm run ios:open` to open Xcode. Select the App project, and under Signing & Capabilities choose your Apple ID as the team. If Xcode says the bundle identifier is taken, change it to one of your own.
3. Connect the iPhone with a cable, select it at the top of Xcode and press Run. The first time, follow the phone's prompts to turn on Developer Mode and to trust the developer.

An app signed with a free Apple ID runs for 7 days. After that, press Run again. Do not delete the app first, and the save stays. TestFlight and the App Store need a paid developer account.

The icon and launch screen are made from `public/icon.svg`, and so is the home screen icon of the web version: after changing it, run `swift scripts/icons.swift`.

## Build the Android app

Players only need the APK file from the [latest release](https://github.com/da-qing-wa/flick-legion/releases/latest). To build one yourself you need JDK 21 and the Android SDK, for example from [Android Studio](https://developer.android.com/studio). It is packaged with Capacitor too and runs on Android 8 or newer.

1. Run `npm install`, then `npm run apk`.
2. The app is at `android/app/build/outputs/apk/release/app-release.apk`. With a phone connected and USB debugging on, `adb install -r` followed by that path installs it.

An app you build is signed with a key that exists only on your computer. Android does not install it over the one from the release page, or the other way round: uninstall the old one first, which deletes its save.

The version number comes from `package.json`. The icon is a drawing in `android/app/src/main/res/drawable/ic_launcher_foreground.xml` that copies `public/icon.svg`, so change both. The Back button is handled by `goBack` in `src/main.ts`. On a phone whose web view is older than version 111, the app shows `public/old.html` instead of the game.

## Saves in the apps

Both apps keep a second copy of the save in the system's own storage. Only deleting the app, or clearing its data, removes both.

## Where to change things

| What | File |
|---|---|
| Unit stats, wait, command cost and skills | `src/sim/units.ts` |
| Map shapes and hazards | `src/sim/maps.ts` |
| Enemies, bosses, difficulty and gold in each region | `src/sim/campaign.ts` |
| Dungeon difficulty, blessings and bosses | `src/sim/dungeon.ts` |
| Dungeon terrain and rooms | `src/sim/rooms.ts` |
| Collisions and skill rules | `src/sim/world.ts` |
| How the AI chooses a shot | `src/sim/ai.ts` |
| How characters and scenery are drawn | `src/art/` |
| The battle screen and its effects | `src/game/scene.ts` |
| Saving, and the backup on phones | `src/game/store.ts` |
| The iPhone and Android projects: name, icon, full screen | `capacitor.config.ts`, `ios/`, `android/` |
| Sounds and music | `src/game/audio.ts`, `src/game/music.ts` |
| Menus, barracks and results | `src/ui/app.ts`, `src/style.css` |
| Dungeon pages | `src/ui/dungeon.ts` |
| Translations | `src/lang/zh.ts`, `ko.ts`, `ja.ts` |

Slide distance, knockback and the like can be tried live: in a battle, open **Menu → Game feel**.

## Text and translations

English text is written in the code and shown with `t('…')`. The other languages are looked up by that English text in `src/lang/`. When you change or add a phrase, change it in all three books. TypeScript reports a phrase that is missing, and `npm test` reports one that is no longer used.

If one English text needs two translations, add a note after a bar, as in `'Red|medal'`. The note is never shown.

Code, comments, documents and commit messages are in English. Other languages belong only in `src/lang/`, the language names in `src/i18n.ts`, and the translated READMEs. `npm test` checks this too.

## Tests and balance

```bash
npm test                        # rules, saves, translations
npm run campaign -- 4 1 100 4   # the AI plays every 4th stage from 1 to 100, 4 battles each
npm run balance -- 12 5         # every unit against a mixed team of equal cost, 12 battles each, all at level 5
npm run dungeon -- 8            # the AI goes down the dungeon 8 times with teams of different strength
```

`scripts/bot.ts`, `scripts/gallery.ts` and `scripts/layout.ts` are used from the browser console while `npm run dev` is running. They play a battle to the end, put the effects of all units into one picture, and look for text that does not fit in any of the four languages.

## Release a new version

1. Add a section `## 1.1.0 (date)` at the top of [CHANGELOG.md](../CHANGELOG.md) and say what changed.
2. Run `npm version 1.1.0`. It updates `package.json` and the iPhone project but does not commit. The Android project reads its version from `package.json`.
3. Commit and push to `main`.

GitHub then runs the tests, builds the web version and the Android app and publishes the release, tag included. If anything fails, nothing is published. Raise the last number for fixes (1.0.1) and the middle one for new content (1.1.0).

### The online version

<https://da-qing-wa.github.io/flick-legion/> always runs the latest game on `main`: every push that changes the game is tested and put online by `.github/workflows/pages.yml`, without waiting for a release. It needs **Settings → Pages → Source** set to **GitHub Actions**, once. Adding `?lang=zh`, `?lang=ko` or `?lang=ja` to the address opens it in that language for players who have not chosen one yet.

### The Android signing key

Android installs an update only if it is signed with the same key as the version on the phone. So there is one key for all releases. It is not in this repository, and if it is lost, players have to uninstall the game, and lose their saves, to get the next version. Keep a copy somewhere safe.

It was made once, with:

```bash
keytool -genkeypair -keystore release.keystore -alias flick-legion -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=Flick Legion"
```

GitHub signs the app with it. Under **Settings → Secrets and variables → Actions** the repository needs two secrets:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE` | the key file as text, from `base64 -i release.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | its password |

Without them the release stops with an error, so an app signed with the wrong key is never published. After adding them, open the failed run under **Actions** and choose **Re-run jobs**.
