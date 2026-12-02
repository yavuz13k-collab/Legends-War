import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const webDir = path.join(root, "www");
await mkdir(webDir, { recursive: true });

for (const file of ["index.html", "style.css", "shared.js", "icon.svg", "manifest.webmanifest", "service-worker.js", "pwa-register.js", "download.html", "download.js", "promo-preview.svg"]) {
  await cp(path.join(root, file), path.join(webDir, file));
}
await cp(path.join(root, "icons"), path.join(webDir, "icons"), { recursive: true });
await cp(path.join(root, "src"), path.join(webDir, "src"), { recursive: true });

const serverUrl = (process.env.LEGEND_WARS_SERVER_URL || "").trim();
if (serverUrl) {
  const parsed = new URL(serverUrl);
  if (parsed.protocol !== "https:") throw new Error("LEGEND_WARS_SERVER_URL must be an HTTPS Cloudflare Worker origin.");
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) throw new Error("LEGEND_WARS_SERVER_URL must be the Worker origin only, without a path or query.");
}
await writeFile(path.join(webDir, "runtime-config.js"), `window.LEGEND_WARS_NATIVE_BUILD = true;\nwindow.LEGEND_WARS_SERVER_URL = ${JSON.stringify(serverUrl)};\n`, "utf8");
console.log("Android web assets prepared. Online endpoint:", serverUrl || "not configured (solo mode remains available)");
