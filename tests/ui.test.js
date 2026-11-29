import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("the opening intro element exists and is animated", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  const game = await read("../game.js");
  assert.match(html, /id="splash-intro"[^>]*>EĞLENCESİNE :D<\/div>/);
  assert.match(css, /\.splash-intro\.is-visible/);
  assert.match(css, /@keyframes intro-rise/);
  assert.match(game, /function initSplash\(\)/);
  assert.match(game, /if\(!intro\)[\s\S]*?startLoading\(\)/);
});

test("all direct game DOM lookups point to real HTML IDs", async () => {
  const html = await read("../index.html");
  const game = await read("../game.js");
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const references = new Set([...game.matchAll(/\$\("([^"]+)"\)/g)].map((match) => match[1]));
  const missing = [...references].filter((id) => !ids.has(id));
  assert.deepEqual(missing, []);
  const allIds = [...ids];
  assert.equal(allIds.length, new Set(allIds).size, "HTML IDs must be unique");
});

test("the menu and arena both use faceless stickman artwork", async () => {
  const game = await read("../game.js");
  assert.match(game, /function fighterSvg\([\s\S]*?faceless stick fighter/);
  assert.match(game, /function drawStickman\([\s\S]*?Featureless circular head/);
  assert.match(game, /drawStickman\(player,performance\.now\(\)\)/);
  assert.doesNotMatch(game, /function drawBeast\(/);
});

test("Cloudflare static assets stay synchronized with the main game", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  const game = await read("../game.js");
  const publicHtml = await read("../public/index.html");
  const publicCss = await read("../public/style.css");
  const publicGame = await read("../public/game.js");
  assert.equal(publicCss, css);
  assert.equal(publicGame, game);
  assert.equal(publicHtml, html.replace(/\s*<script src="\/socket\.io\/socket\.io\.js"><\/script>\r?\n/, "\n"));
});
