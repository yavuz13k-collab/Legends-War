import { copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDirectory = path.join(root, "public");
await mkdir(publicDirectory, { recursive: true });

for (const file of ["style.css", "game.js", "shared.js", "icon.svg", "runtime-config.js", "manifest.webmanifest", "service-worker.js", "pwa-register.js", "download.html", "download.js", "promo-preview.svg"]) {
  await copyFile(path.join(root, file), path.join(publicDirectory, file));
}
await cp(path.join(root, "icons"), path.join(publicDirectory, "icons"), { recursive: true });
const browserModules = ["game.js", "config.js", "player.js", "enemy.js", "ui.js"];
const publicSourceDirectory = path.join(publicDirectory, "src");
await mkdir(publicSourceDirectory, { recursive: true });
for (const file of browserModules) {
  await copyFile(path.join(root, "src", file), path.join(publicSourceDirectory, file));
}

let html = await readFile(path.join(root, "index.html"), "utf8");
html = html.replace(/\s*<script src="\/socket\.io\/socket\.io\.js"><\/script>\r?\n/, "\n");
await writeFile(path.join(publicDirectory, "index.html"), html, "utf8");

console.log("Cloudflare static assets synchronized.");
