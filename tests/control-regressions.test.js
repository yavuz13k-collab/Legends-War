import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readMovementInput } from "../src/player.js";

const game=readFileSync(new URL("../src/game.js",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/ui.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const css=readFileSync(new URL("../style.css",import.meta.url),"utf8");
const worker=readFileSync(new URL("../worker.js",import.meta.url),"utf8");
const server=readFileSync(new URL("../server.js",import.meta.url),"utf8");

test("joystick dead-zone filters touch drift and preserves full input",()=>{
  assert.deepEqual(readMovementInput({keys:new Set(),stick:{x:.03,z:.02}}),{x:0,z:0});
  const move=readMovementInput({keys:new Set(),stick:{x:.8,z:.8}});
  assert.ok(Math.abs(Math.hypot(move.x,move.z)-1)<1e-9);
});
test("touch joystick tracks its pointer and releases cleanly",()=>{
  assert.match(ui,/activePointer===event\.pointerId/);
  assert.match(ui,/window\.addEventListener\("pointermove"/);
  assert.match(ui,/window\.addEventListener\("pointerup"/);
  assert.match(ui,/state\.stick=\{x:0,z:0\}/);
});
test("jump is shorter and an airborne second press starts slam wind-up",()=>{
  assert.match(game,/player\.vy=7\.6;player\.y=\.01/);
  assert.match(game,/player\.y>\.06&&!player\.slamWindupUntil&&player\.slamCharges>0/);
  assert.match(game,/player\.slamWindupUntil=now\+360/);
  assert.match(worker,/player\.slamWindupUntil = now \+ 360/);
});
test("Cloudflare online matches have two slam charges and down-state sync",()=>{
  assert.match(worker,/slamCharges: 2/);
  assert.match(worker,/downRemaining: Math\.max\(0,player\.downUntil-now\)/);
  assert.match(worker,/this\.applyDamage\(room,player,target,95,"slam",now\)/);
  assert.match(server,/if \(target\.hp > 0 && target\.downUntil <= now\)/);
});
test("only ground slam activates camera zoom; super retains a slow-motion limit",()=>{
  assert.match(game,/state\.cinematicCount\+\+;state\.slowMotionUntil=performance\.now\(\)\+950;/);
  assert.doesNotMatch(game,/slot===3&&state\.cinematicCount<3\)\{[^}]*cinematicTargetId/);
  assert.match(game,/if\(event\.action==="slam"\)[\s\S]*?state\.cinematicTargetId=attacker\?\.id\|\|target\.id/);
  assert.match(game,/ctx\.scale\(1\.10,1\.10\)/);
});
test("match highlight clearly displays the strongest recorded hit",()=>{
  assert.match(game,/EN GÜÇLÜ HAMLE:/);
  assert.match(game,/highlight\.classList\.toggle\("has-record",hasRecord\)/);
  assert.match(css,/\.lw-match-highlight\.has-record/);
});
test("mobile jump button is compact and touch-safe",()=>{
  assert.match(css,/#arena-screen \.combat-controls \.jump-btn\{[\s\S]*?width:46px!important/);
  assert.match(ui,/button\.dataset\.lwControlBound="1"/);
});
test("friends screen explains exactly where to invite a friend",()=>{
  assert.match(html,/id="friends-create-room-btn"/);
  assert.match(html,/Çevrimiçi arkadaşının yanındaki DAVET ET'e bas/);
  assert.match(html,/ARKADAŞ EKLE \/ DAVET ET/);
  assert.match(game,/friends-create-room-btn/);
});
test("clan management remains linked from quick menu",()=>{
  assert.match(html,/data-screen="clans-screen"/);
});

test("legacy Socket.IO server uses the same delayed slam wind-up as the Worker",()=>{
  assert.match(server,/slamWindupUntil: 0/);
  assert.match(server,/player\.slamWindupUntil = now \+ 360/);
  assert.match(server,/if \(player\.slamWindupUntil && now >= player\.slamWindupUntil\)/);
  assert.match(server,/const movement = down \|\| winding \? 0/);
});
