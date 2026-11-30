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
const activityStart = manifest.indexOf("<activity");
if (activityStart < 0) throw new Error("Capacitor MainActivity tag not found.");
const activityEnd = manifest.indexOf(">", activityStart);
if (activityEnd < 0) throw new Error("Capacitor MainActivity tag is malformed.");
let activityTag = manifest.slice(activityStart, activityEnd + 1);
if (!activityTag.includes("android:screenOrientation=")) {
  activityTag = activityTag.replace("<activity", '<activity android:screenOrientation="landscape"');
}
manifest = manifest.slice(0, activityStart) + activityTag + manifest.slice(activityEnd + 1);
await writeFile(manifestPath, manifest, "utf8");

const valuesDir = path.resolve("android/app/src/main/res/values");
await mkdir(valuesDir, { recursive: true });
const stylesPath = path.join(valuesDir, "styles.xml");
let styles = await readFile(stylesPath, "utf8");
let searchFrom = 0;
while (true) {
  const styleStart = styles.indexOf('<style name="AppTheme', searchFrom);
  if (styleStart < 0) break;
  const openEnd = styles.indexOf(">", styleStart);
  const closeStart = styles.indexOf("</style>", openEnd);
  if (openEnd < 0 || closeStart < 0) break;
  const styleBlock = styles.slice(styleStart, closeStart + 8);
  if (!styleBlock.includes("android:windowFullscreen")) {
    const updatedBlock = styleBlock.replace(">", '>\n        <item name="android:windowFullscreen">true</item>');
    styles = styles.slice(0, styleStart) + updatedBlock + styles.slice(closeStart + 8);
    searchFrom = styleStart + updatedBlock.length;
  } else {
    searchFrom = closeStart + 8;
  }
}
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
