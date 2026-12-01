import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Cloudflare deployment uses a SQLite-backed Durable Object", async () => {
  const config = JSON.parse(await read("../wrangler.jsonc"));
  assert.equal(config.name, "legend-wars");
  assert.equal(config.main, "worker.js");
  assert.equal(config.assets.binding, "ASSETS");
  assert.ok(config.assets.run_worker_first.includes("/ws"));
  assert.deepEqual(config.durable_objects.bindings, [
    { name: "GAME_ROOMS", class_name: "GameRooms" }
  ]);
  assert.deepEqual(config.migrations[0].new_sqlite_classes, ["GameRooms"]);
});

test("Cloudflare Worker supports hibernatable multiplayer WebSockets", async () => {
  const worker = await read("../worker.js");
  assert.match(worker, /this\.ctx\.acceptWebSocket\(server\)/);
  assert.match(worker, /this\.ctx\.getWebSockets\(\)/);
  assert.match(worker, /webSocketMessage\(ws, message\)/);
  assert.match(worker, /room:create/);
  assert.match(worker, /room:join/);
  assert.doesNotMatch(worker, /setInterval\(/);
});

test("Cloudflare Worker supports 10-player rooms with host-controlled start and last-survivor finish", async () => {
  const worker = await read("../worker.js");
  assert.match(worker, /maxPlayers: 10/);
  assert.match(worker, /room:start/);
  assert.match(worker, /room\.players\.size >= \(room\.maxPlayers \|\| 10\)/);
  assert.match(worker, /alive\.length <= 1/);
  assert.match(worker, /last-player/);
  assert.doesNotMatch(worker, /room\.players\.size !== 2/);
});

test("Cloudflare client fallback uses same-origin secure WebSockets", async () => {
  const game = await read("../src/game.js");
  assert.match(game, /class BrowserRoomSocket/);
  assert.match(game, /endpoint\.protocol === "https:" \? "wss:" : "ws:"/);
  assert.match(game, /: new BrowserRoomSocket\(\)/);
  assert.match(game,/lastNetworkSend<GAME_CONFIG\.onlineInputIntervalMs/);
});

test("published Cloudflare assets match root sources and omit Socket.IO script", async () => {
  assert.equal(await read("../public/runtime-config.js"), await read("../runtime-config.js"));
  for (const file of ["game.js", "style.css", "shared.js"]) {
    assert.equal(await read("../public/" + file), await read("../" + file));
  }
  const rootHtml = await read("../index.html");
  const expectedHtml = rootHtml.replace(/\s*<script src="\/socket\.io\/socket\.io\.js"><\/script>\r?\n/, "\n");
  const publicHtml = await read("../public/index.html");
  assert.equal(publicHtml, expectedHtml);
  assert.doesNotMatch(publicHtml, /socket\.io\/socket\.io\.js/);
  for (const moduleName of ["game.js","config.js","player.js","enemy.js","ui.js"]) {
    assert.equal(await read("../public/src/"+moduleName),await read("../src/"+moduleName));
  }
});
