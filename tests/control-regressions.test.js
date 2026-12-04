import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const game=readFileSync(new URL("../src/game.js",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/ui.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const css=readFileSync(new URL("../style.css",import.meta.url),"utf8");

test("jump slam wind-up holds the fighter airborne and resolves before landing",()=>{
  assert.match(game,/player\.slamWindupUntil\)\{player\.y=Math\.max\(player\.y,\.24\);player\.vy=0;\}/);
  assert.match(game,/player\.slamWindupUntil=now\+360/);
  assert.doesNotMatch(game,/slamWindupUntil=performance\.now\(\)\+900/);
});
test("slam camera zoom is restrained and hit stop uses a performance timestamp",()=>{
  assert.match(game,/ctx\.scale\(1\.18,1\.18\)/);
  assert.match(game,/state\.hitStopUntil=Math\.max\(state\.hitStopUntil,now\+110\)/);
});
test("solo match highlight records the strongest actual damage",()=>{
  assert.match(game,/if\(!state\.bestPlay\|\|actual>state\.bestPlay\.damage\)state\.bestPlay=/);
});
test("touch joystick uses its measured radius and compact jump control",()=>{
  assert.match(ui,/Math\.min\(rect\.width,rect\.height\)\*\.42/);
  assert.match(css,/\.jump-btn\{width:54px/);
});
test("friends screen shows where to create a room and invite a friend",()=>{
  assert.match(html,/id="friends-create-room-btn"/);
  assert.match(html,/DAVET ET tuşuna bas/);
  assert.match(game,/friends-create-room-btn/);
});
