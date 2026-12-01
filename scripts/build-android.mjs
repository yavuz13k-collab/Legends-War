import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const webDir = path.join(root, "www");
const defaultServer = "https://legends-war.yavuz-1-3k.workers.dev";
const serverUrl = (process.env.LEGEND_WARS_SERVER_URL || defaultServer).trim();

function validateServerUrl(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== "https:" || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("LEGEND_WARS_SERVER_URL must be an HTTPS origin without a path or query.");
  }
  return parsed.origin;
}

const endpoint = validateServerUrl(serverUrl);
await rm(webDir, { recursive: true, force: true });
await mkdir(webDir, { recursive: true });

for (const file of ["index.html", "style.css", "shared.js", "icon.svg"]) {
  await cp(path.join(root, file), path.join(webDir, file));
}
await cp(path.join(root, "src"), path.join(webDir, "src"), { recursive: true });
await writeFile(
  path.join(webDir, "runtime-config.js"),
  "window.LEGEND_WARS_SERVER_URL = " + JSON.stringify(endpoint) + ";\\n",
  "utf8"
);

console.log("Android web assets prepared. Online server:", endpoint);
