// Generates the StallSpot Android project (a Trusted Web Activity for https://stallspot.in)
// from the website's own web manifest, so name, colours and icons always match the site.
// Usage: ICON_BASE=http://localhost:8080 VERSION_CODE=3 node generate.mjs
// Output: ./android (a Gradle project; build with ./gradlew assembleDebug).
import { readFile, rm, writeFile } from 'node:fs/promises'
import { TwaManifest, TwaGenerator, ConsoleLog } from '@bubblewrap/core'

const HOST = 'stallspot.in'
const iconBase = process.env.ICON_BASE ?? `https://${HOST}`
const versionCode = Number(process.env.VERSION_CODE ?? 1)

const web = JSON.parse(await readFile(new URL('../stallspot-web/public/manifest.webmanifest', import.meta.url), 'utf8'))
web.background_color = '#FFE7D6'   // launch-screen colour = the opening video's background
const m = TwaManifest.fromWebManifestJson(new URL(`https://${HOST}/manifest.webmanifest`), web)

m.packageId = 'in.stallspot.app'
m.host = HOST
m.name = 'StallSpot'
m.launcherName = 'StallSpot'
m.startUrl = '/'
m.appVersionCode = versionCode
m.appVersionName = `0.1.${versionCode}`
m.enableNotifications = true          // web push from stallspot.in shows as StallSpot app notifications
m.fallbackType = 'customtabs'
m.orientation = 'portrait'
m.iconUrl = `${iconBase}/brand/app-icon-512.png`
m.maskableIconUrl = `${iconBase}/brand/app-icon-maskable-512.png`
m.monochromeIconUrl = undefined
m.signingKey = { path: './android.keystore', alias: 'android' }  // test builds are debug-signed; see README
m.shortcuts = []                       // shortcut icons would need extra downloads; the app opens on Discover
m.webManifestUrl = new URL(`${iconBase}/manifest.webmanifest`)  // copied into the app; read from this checkout in CI

const err = m.validate()
if (err) { console.error(`Manifest problem: ${err}`); process.exit(1) }

await rm(new URL('./android', import.meta.url), { recursive: true, force: true })
await new TwaGenerator().createTwaProject(new URL('./android', import.meta.url).pathname, m, new ConsoleLog('generate'))
// The app itself must point at the live manifest, not the local copy used for building.
// Launch screen: no icon, just the opening video's background colour, so the app opens straight into the video.
const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4XmNgYGBgAAAABQABGWkDzwAAAABJRU5ErkJggg==', 'base64')
for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  await writeFile(new URL(`./android/app/src/main/res/drawable-${d}/splash.png`, import.meta.url), BLANK_PNG)
}
const gradle = new URL('./android/app/build.gradle', import.meta.url)
await writeFile(gradle, (await readFile(gradle, 'utf8')).replaceAll(`${iconBase}/manifest.webmanifest`, `https://${HOST}/manifest.webmanifest`))
console.log(`Generated StallSpot ${m.appVersionName} (${versionCode}) for ${HOST}`)
