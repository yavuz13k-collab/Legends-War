import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const webDir = path.join(root, "desktop-dist");
const defaultServer = "https://legends-war.yavuz-1-3k.workers.dev";
const serverUrl = (process.env.LEGEND_WARS_SERVER_URL || defaultServer).trim();
const parsed = new URL(serverUrl);
if (parsed.protocol !== "https:" || parsed.pathname !== "/" || parsed.search || parsed.hash) {
  throw new Error("LEGEND_WARS_SERVER_URL must be an HTTPS origin without a path or query.");
}
await rm(webDir, { recursive: true, force: true });
await mkdir(webDir, { recursive: true });

for (const file of ["index.html", "style.css", "shared.js", "icon.svg"]) {
  await cp(path.join(root, file), path.join(webDir, file));
}
await cp(path.join(root, "src"), path.join(webDir, "src"), { recursive: true });
await writeFile(
  path.join(webDir, "runtime-config.js"),
  `window.LEGEND_WARS_SERVER_URL = ${JSON.stringify(parsed.origin)};\\n`,
  "utf8"
);
const indexPath = path.join(webDir, "index.html");
let html = await readFile(indexPath, "utf8");
html = html.replace(/\\s*<script src="\\/socket\\.io\\/socket\\.io\\.js"><\\/script>\\r?\\n/, "\\n");
await writeFile(indexPath, html, "utf8");

console.log("Windows desktop assets prepared. Online server:", parsed.origin);
