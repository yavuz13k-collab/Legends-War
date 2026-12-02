import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("the opening intro element exists and is animated", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  const game = await read("../src/game.js");
  assert.match(html, /id="splash-intro"[^>]*><span class="intro-word intro-word-main"[^>]*><i>E<\/i><i>Ğ<\/i>/);
  assert.match(css, /\.splash-intro\.is-visible/);
  assert.match(css, /@keyframes intro-word-left/);
  assert.match(css, /@keyframes intro-word-right/);
  assert.match(css, /@keyframes letter-gather/);
  assert.match(game, /function initSplash\(\)/);
  assert.match(game, /const checkpoints=\[8,17,26,35,44,53,62,71,80,89\]/);
  assert.match(game, /progressBar\.style\.width="100%"/);
  assert.match(game, /if\(!intro\)[\s\S]*?startLoading\(\)/);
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

test("every fighter has a distinct face and the arena has a match reveal and emote picker", async () => {
  const game = await read("../src/game.js");
  const html = await read("../index.html");
  assert.match(game, /function fighterSvg\([\s\S]*?original cartoon cockroach fighter/);
  assert.match(game, /function drawCharacterFace\(/);
  assert.match(game, /drawCharacterFace\(character,color,accent,now\)/);
  assert.match(html, /id="match-intro"/);
  assert.match(html, /id="emote-toggle-btn"/);
  assert.match(game, /function showMatchIntro\(/);
  assert.match(game, /playAnimeShout\(/);
  assert.doesNotMatch(game, /function drawBeast\(/);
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
});
