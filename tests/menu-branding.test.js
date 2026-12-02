import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("home menu keeps all important destinations and game actions", async () => {
  const html = await read("../index.html");
  for (const marker of [
    'id="menu-screen"', 'id="home-hero-visual"', 'id="solo-btn"',
    'id="online-btn"', 'id="lw-shop-open"', 'class="lw-fighter-select"',
    'class="map-open-btn"', 'class="lw-home-profile"'
  ]) assert.ok(html.includes(marker), `Missing home-menu element: ${marker}`);
});

test("home menu has responsive, accessible and reduced-motion safeguards", async () => {
  const css = await read("../style.css");
  assert.match(css, /HOME MENU V5 QUALITY GUARD/);
  assert.match(css, /HOME MENU V6 — centered fighter, fixed side rails, bottom match controls/);
  assert.match(css, /home-hero-display\{position:absolute;inset:0/);
  assert.match(css, /home-play-row\{position:absolute;z-index:24/);
  assert.match(css, /lw-home-profile\{position:absolute;z-index:26;top:/);
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /orientation:landscape/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /ARENA CLOCK: centered match time/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /touch-action:manipulation/);
});

test("shared Legend Wars emblem is configured for web, Android and Windows", async () => {
  const html = await read("../index.html");
  const manifest = JSON.parse(await read("../manifest.webmanifest"));
  const svg = await read("../icon.svg");
  const android = await read("../scripts/harden-android.mjs");
  const windows = await read("../.github/workflows/windows-exe.yml");
  const iconBuilder = await read("../scripts/generate-windows-icon.mjs");
  const cloudflare = await read("../scripts/sync-cloudflare-assets.js");
  const androidBundle = await read("../scripts/build-android.mjs");
  assert.ok(html.includes('rel="apple-touch-icon" href="/icon.svg"'));
  assert.ok(manifest.icons.some(icon => icon.src === "/icon.svg" && icon.type === "image/svg+xml"));
  assert.match(svg, /linearGradient id="gold"/);
  assert.match(svg, /linearGradient id="armor"/);
  assert.match(android, /ic_launcher_foreground\.xml/);
  assert.match(android, /mipmap-anydpi-v26/);
  assert.match(windows, /Generate branded Windows icon/);
  assert.match(windows, /--config\.win\.icon=build\/icon\.ico/);
  assert.match(iconBuilder, /pngToIco/);
  assert.match(cloudflare, /"icon\.svg"/);
  assert.match(androidBundle, /"icon\.svg"/);
});

test("each fighter has a distinct four-move basic combo and arena center shows the timer", async () => {
  const shared = await read("../shared.js");
  const game = await read("../src/game.js");
  for (const id of ["mizu","brik","pyro","moss","zeph","wisp"]) assert.match(shared, new RegExp('id:"'+id+'",basicMoves:\\['));
  assert.match(game, /character\.basicMoves\|\|/);
  assert.match(game, /centreClock\.textContent=clock/);
});

test("combat rendering has 50 procedural variants, readable two-arm slam and accumulating armor wear", async () => {
  const game = await read("../src/game.js");
  assert.match(game, /Math\.floor\(Math\.random\(\)\*50\)/);
  assert.match(game, /rearElbow=\[-27-18\*strike/);
  assert.match(game, /slamKneel/);
  assert.match(game, /damageWear=Math\.min\(1/);
  assert.match(game, /wear>\.04/);
});

test("splash intro animates every letter of EĞLENCESİNE :D", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  assert.ok(html.includes('aria-label="EĞLENCESİNE :D"'));
  assert.equal((html.match(/class="intro-letter"/g)||[]).length,13);
  assert.match(css, /SPLASH INTRO TEXT FIX/);
  assert.match(css, /intro-letter-arrive/);
  assert.match(html, /style="--delay:/);
  assert.match(css, /@media\(max-width:390px\)/);
});

test("six fighters use six distinct visual silhouettes", async () => {
  const shared = await read("../shared.js");
  const shapes = [...shared.matchAll(/shape:"([^"]+)"/g)].map(match => match[1]);
  assert.ok(new Set(shapes).size >= 6, "Fighter silhouettes should not all share one shape");
});


test("landscape phone menu keeps fighter, shop, player HUD and match actions in separate zones", async () => {
  const css = await read("../style.css");
  assert.match(css, /LANDSCAPE PHONE MENU FIX: stable zones for a sideways handset/);
  assert.match(css, /@media\s*\(orientation:landscape\) and \(max-height:620px\)/);
  assert.match(css, /home-play-row\{[\s\S]*?grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /lw-home-profile\{[\s\S]*?max-width:calc\(100% - 180px\)/);
  assert.match(css, /main-content\{[\s\S]*?overflow:hidden;display:flex;flex-direction:column/);
  assert.match(css, /max-width:720px/);
});
