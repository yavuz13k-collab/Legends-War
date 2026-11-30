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
await writeFile(manifestPath, manifest, "utf8");
const xmlDir = path.resolve("android/app/src/main/res/xml");
await mkdir(xmlDir, { recursive: true });
await writeFile(path.join(xmlDir, "network_security_config.xml"), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors><certificates src="system" /></trust-anchors>
  </base-config>
</network-security-config>
`, "utf8");
console.log("Android backup disabled; cleartext HTTP blocked; system TLS certificates required.");
