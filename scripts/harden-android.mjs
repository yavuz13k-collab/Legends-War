import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const manifestPath = path.resolve("android/app/src/main/AndroidManifest.xml");
let manifest = await readFile(manifestPath, "utf8");
if (!manifest.includes("android:allowBackup=")) {
  manifest = manifest.replace("<application", '<application android:allowBackup="false"');
}
if (!manifest.includes("android:usesCleartextTraffic=")) {
  manifest = manifest.replace("<application", '<application android:usesCleartextTraffic="false"');
}
if (!manifest.includes("android:networkSecurityConfig=")) {
  manifest = manifest.replace("<application", '<application android:networkSecurityConfig="@xml/network_security_config"');
}
const activityTag = manifest.match(/<activity[^>]*>/);
if (!activityTag) throw new Error("Capacitor MainActivity tag not found.");
let landscapeActivity = activityTag[0];
if (!landscapeActivity.includes("android:screenOrientation=")) {
  landscapeActivity = landscapeActivity.replace("<activity", '<activity android:screenOrientation="landscape"');
}
manifest = manifest.replace(activityTag[0], landscapeActivity);
await writeFile(manifestPath, manifest, "utf8");

const valuesDir = path.resolve("android/app/src/main/res/values");
await mkdir(valuesDir, { recursive: true });
const stylesPath = path.join(valuesDir, "styles.xml");
let styles = await readFile(stylesPath, "utf8");
styles = styles.replace(/(<style[^>]*name="AppTheme[^"]*"[^>]*>)([\\s\\S]*?<\\/style>)/g, (full, opening) => {
  if (full.includes("android:windowFullscreen")) return full;
  return full.replace(opening, opening + '\\n        <item name="android:windowFullscreen">true</item>');
});
await writeFile(stylesPath, styles, "utf8");
const xmlDir = path.resolve("android/app/src/main/res/xml");
await mkdir(xmlDir, { recursive: true });
await writeFile(path.join(xmlDir, "network_security_config.xml"), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors><certificates src="system" /></trust-anchors>
  </base-config>
</network-security-config>
`, "utf8");
console.log("Android security enabled; app forced to landscape and immersive fullscreen.");
