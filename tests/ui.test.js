import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("the opening intro element exists and is animated", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  const game = await read("../src/game.js");
  assert.ok(html.includes('id="splash-intro" class="splash-intro hidden" aria-label="EĞLENCESİNE :D" aria-live="polite">'));
  assert.equal((html.match(/class="intro-letter"/g)||[]).length,13);
  assert.match(html,/style="--delay:/);
  assert.match(css, /\.splash-intro\.is-visible/);
  assert.match(css, /\.splash-intro\{[^}]*max-width:90vw/);
  assert.match(css, /@keyframes intro-letter-arrive/);
  assert.match(game, /function initSplash\(\)/);
  assert.match(game, /const checkpoints=\[12,25,39,54,70,86,89,100\]/);
  assert.match(game, /progressBar\.style\.width="100%"/);
  assert.match(game, /if\(intro\)[\s\S]*?safeTimer\(startLoading,420\)/);
});

test("all direct game DOM lookups point to real HTML IDs", async () => {
  const html = await read("../index.html");
  const game = await read("../src/game.js");
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const references = new Set([...game.matchAll(/\$\("([^"]+)"\)/g)].map((match) => match[1]));
  const missing = [...references].filter((id) => !ids.has(id));
  assert.deepEqual(missing, []);
  const allIds = [...ids];
  assert.equal(allIds.length, new Set(allIds).size, "HTML IDs must be unique");
});

test("fighters use a side-profile 2.5D stance with a four-move basic combo", async () => {
  const game = await read("../src/game.js");
  const html = await read("../index.html");
  assert.match(game, /fighter-svg-side/);
  assert.match(game, /side-profile helmet/);
  assert.match(game, /function drawStickman\(/);
  assert.match(game, /kind==="frontKick"/);
  assert.match(game, /kind==="spinKick"/);
  assert.match(game, /kind==="runPunch"/);
  assert.match(game, /function soloBasic\(/);
  assert.match(html, /id="match-intro"/);
  assert.match(html, /id="emote-toggle-btn"/);
  assert.match(game, /function showMatchIntro\(/);
  assert.doesNotMatch(game, /function drawBeast\(/);
});

test("download landing page includes the game preview and both platform download routes",async()=>{
  const html=await read("../download.html");
  const svg=await read("../promo-preview.svg");
  const js=await read("../download.js");
  assert.match(html,/id="indir"/);
  assert.match(html,/actions\/runs\/\d+/);
  assert.match(html,/legend-wars-android-debug/);
  assert.match(html,/legend-wars-windows-portable/);
  assert.match(html,/promo-preview\.svg/);
  assert.match(svg,/<svg/);
  assert.match(js,/trailer-play/);
  assert.match(js,/pauseAnimations/);
});

test("smooth mode and render resolution are exposed in settings",async()=>{
  const html=await read("../index.html");
  const config=await read("../src/config.js");
  const game=await read("../src/game.js");
  assert.match(html,/id="render-resolution-select"/);
  assert.match(html,/id="performance-toggle"/);
  assert.match(config,/renderResolution:/);
  assert.match(config,/performanceMode:/);
  assert.match(game,/body\.classList\.toggle\("smooth-mode"/);
  assert.match(game,/new SpeechSynthesisUtterance/);
});

test("gameplay code is split into focused ES modules and avoids innerHTML",async()=>{
  const html=await read("../index.html");
  const game=await read("../src/game.js");
  const config=await read("../src/config.js");
  const player=await read("../src/player.js");
  const enemy=await read("../src/enemy.js");
  const ui=await read("../src/ui.js");
  assert.match(html,/<script type="module" src="\/src\/game\.js"><\/script>/);
  assert.match(game,/from "\.\/config\.js"/);
  assert.match(game,/from "\.\/player\.js"/);
  assert.match(game,/from "\.\/enemy\.js"/);
  assert.match(game,/from "\.\/ui\.js"/);
  assert.match(config,/export function normalizeSettings/);
  assert.match(player,/export function moveFighter/);
  assert.match(enemy,/export function updateEnemyAI/);
  assert.match(ui,/export function bindTouchControls/);
  assert.doesNotMatch(game,/\.innerHTML\s*=/);
  assert.match(game,/setSafeSvg\(/);
});

test("Cloudflare static assets stay synchronized with the main game", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  const game = await read("../src/game.js");
  const publicHtml = await read("../public/index.html");
  const publicCss = await read("../public/style.css");
  const publicGame = await read("../public/src/game.js");
  assert.equal(publicCss, css);
  assert.equal(publicGame, game);
  assert.equal(await read("../public/src/config.js"),await read("../src/config.js"));
  assert.equal(await read("../public/shared.js"),await read("../shared.js"));
  for (const moduleName of ["config.js","player.js","enemy.js","ui.js"]) {
    assert.equal(await read("../public/src/"+moduleName),await read("../src/"+moduleName));
  }
  assert.equal(publicHtml, html.replace(/\s*<script src="\/socket\.io\/socket\.io\.js"><\/script>\r?\n/, "\n"));
  assert.equal(await read("../public/download.html"),await read("../download.html"));
  assert.equal(await read("../public/download.js"),await read("../download.js"));
  assert.equal(await read("../public/promo-preview.svg"),await read("../promo-preview.svg"));
});


test("main menu, profile and settings fit the viewport without page scrolling",async()=>{
  const css=await read("../style.css");
  const html=await read("../index.html");
  assert.match(css,/html,body\{[^}]*overflow:hidden/);
  assert.match(css,/#app-root \.screen\.active\{[^}]*overflow:hidden/);
  assert.match(css,/#app-root #pass-screen\.active,#app-root #trophies-screen\.active\{overflow-y:auto/);
  assert.match(css,/#settings-screen \.settings-card\{[^}]*grid-template-columns:repeat\(2/);
  assert.match(css,/#profile-screen \.panel-card\{display:flex/);
  for(const id of ["menu-screen","profile-screen","settings-screen"]) assert.match(html,new RegExp('id="'+id+'"'));
});

test("low-power devices use a lighter canvas and stable frame cap",async()=>{
  const game=await read("../src/game.js");
  assert.match(game,/const lowPower=cores<=4/);
  assert.match(game,/lowPower\?30/);
  assert.match(game,/lowPower\?\.86/);
});


test("startup splash automatically enters the game without a button",async()=>{
  const game=await read("../src/game.js");
  const splash=game.slice(game.indexOf("function initSplash()"),game.indexOf("async function enterGame()"));
  assert.match(splash,/progressLabel\.textContent="ARENA HAZIR"/);
  assert.match(splash,/void enterGame\(\)/);
  assert.match(splash,/Splash watchdog recovered the loading screen/);
  assert.match(splash,/safeTimer\(makeReady,1600\)/);
  assert.match(splash,/enterButton\.classList\.add\("hidden"\)/);
  assert.doesNotMatch(splash,/enterButton\.classList\.remove\("hidden"\)/);
});

test("solo startup does not wait for an online socket connection",async()=>{
  const game=await read("../src/game.js");
  const init=game.slice(game.indexOf("function initialize()"),game.indexOf("initialize();",game.indexOf("function initialize()")));
  assert.ok(init.indexOf("initSplash")<init.indexOf("bindInterface"));
  assert.doesNotMatch(init,/connectSocket\(\)/);
  const register=game.slice(game.indexOf("function registerSocialProfile"),game.indexOf("function renderSocialRows"));
  assert.match(register,/const socket=state\.socket/);
  assert.doesNotMatch(register,/connectSocket\(\)/);
});

test("Android without a configured online endpoint keeps solo mode available",async()=>{
  const game=await read("../src/game.js");
  const socket=game.slice(game.indexOf("function connectSocket()"),game.indexOf("function afterProfileReady"));
  assert.match(socket,/nativeApp&&!configuredServer/);
  assert.match(socket,/Tek oyunculu mod kullanılabilir/);
});


test("native Android builds bypass the browser service-worker cache",async()=>{
  const register=await read("../pwa-register.js");
  const worker=await read("../service-worker.js");
  const build=await read("../scripts/build-android.mjs");
  assert.match(register,/window\.LEGEND_WARS_NATIVE_BUILD === true/);
  assert.match(register,/if \(!nativeShell && "serviceWorker" in navigator/);
  assert.match(worker,/legend-wars-shell-v4/);
  assert.match(build,/window\.LEGEND_WARS_NATIVE_BUILD = true/);
});


test("redesigned home has fighter picker, shop tabs and a working hamburger menu",async()=>{
 const html=await read("../index.html");
 const game=await read("../src/game.js");
 const css=await read("../style.css");
 assert.match(html,/LEGEND SAVAŞÇI SEÇ/);
 assert.match(html,/id="lw-shop-open"/);
 assert.match(html,/data-shop-tab="daily"/);
 assert.match(html,/data-shop-tab="crates"/);
 assert.match(html,/data-shop-tab="skins"/);
 assert.match(html,/id="lw-shop-daily-claim"/);
 assert.match(html,/id="hamburger-btn"/);
 assert.match(game,/function setShopTab\(tab\)/);
 assert.match(css,/\.lw-home-profile/);
});


test("fighter rendering includes procedural idle, run and airborne limb motion",async()=>{
 const game=await read("../src/game.js");
 assert.match(game,/const idleCycle=Math\.sin/);
 assert.match(game,/const shoulderRoll=Math\.sin/);
 assert.match(game,/if\(running\)\{leadElbow/);
 assert.match(game,/if\(airborne>\.05\)/);
});
