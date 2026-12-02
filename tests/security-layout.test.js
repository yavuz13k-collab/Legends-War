import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("online room actions remain scrollable on short and narrow screens", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  assert.match(html, /id="online-screen"/);
  assert.match(html, /id="create-room-btn"/);
  assert.match(html, /id="join-room-btn"/);
  assert.match(css, /#app-root #online-screen\.active\{[\s\S]*?overflow-y:auto!important/);
  assert.match(css, /#app-root #online-screen>\.online-card\{[\s\S]*?max-height:none/);
  assert.match(css, /@media\(max-height:560px\)/);
  assert.match(css, /@media\(max-width:420px\)/);
});

test("Cloudflare WebSocket endpoint validates origins and message shape", async () => {
  const worker = await read("../worker.js");
  assert.match(worker, /WebSocket origin not allowed/);
  assert.match(worker, /ALLOWED_ORIGINS/);
  assert.match(worker, /packet\.event !== "string"/);
  assert.match(worker, /Geçersiz mesaj biçimi/);
  assert.match(worker, /raw\.length > 12000/);
  assert.match(worker, /session\.messageWindow\.count > 35/);
});

test("WebSocket gameplay inputs and social actions have server-side throttles", async () => {
  const worker = await read("../worker.js");
  assert.match(worker, /now - player\.lastInputAt < 50/);
  assert.match(worker, /now-\(session\.lastSocialActionAt\|\|0\)<250/);
  assert.match(worker, /session\.invalidInputs>=8/);
});
