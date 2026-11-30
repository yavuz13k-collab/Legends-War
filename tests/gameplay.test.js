import test from "node:test";
import assert from "node:assert/strict";
import { CHARACTERS, HEAL_CHARGES } from "../shared.js";
import { GAME_CONFIG, normalizeSettings } from "../src/config.js";
import { createFighter, readMovementInput, moveFighter } from "../src/player.js";
import { selectBotCharacter, updateEnemyAI } from "../src/enemy.js";

test("fighters start with shared healing charges and fresh cooldowns",()=>{
  const fighter=createFighter("test",CHARACTERS[0],-2,0,"Tester",()=>0.25);
  assert.equal(fighter.hp,CHARACTERS[0].hp);
  assert.equal(fighter.healCharges,HEAL_CHARGES);
  assert.equal(fighter.healCharges,GAME_CONFIG.healCharges);
  assert.deepEqual(fighter.cooldowns,[0,0,0,0]);
  assert.equal(fighter.flightPhase,Math.PI/2);
});

test("keyboard and touch movement normalize input and respect arena bounds",()=>{
  const move=readMovementInput({keys:new Set(["d","s"]),stick:{x:0,z:0}});
  assert.ok(Math.abs(move.x-Math.SQRT1_2)<0.00001);
  assert.ok(Math.abs(move.z-Math.SQRT1_2)<0.00001);
  const mixed=readMovementInput({keys:new Set(["a"]),stick:{x:0.5,z:-0.5}});
  assert.ok(Number.isFinite(mixed.x)&&Number.isFinite(mixed.z));
  const fighter={characterId:"mizu",x:4.35,z:0.82,y:0,vy:0,knockback:0,flightTilt:0,attackCd:0,healCd:0,cooldowns:[0,0,0,0],attackAnim:0,hitFlash:0,slowUntil:0};
  moveFighter(fighter,1,{x:1,z:1},()=>({speed:4,flight:false}),0);
  assert.ok(fighter.x<=4.4);
  assert.ok(fighter.z<=0.85);
});

test("bot selection avoids the selected fighter when another starter is available",()=>{
  const bot=selectBotCharacter(CHARACTERS,"mizu",0,1,()=>0);
  assert.ok(bot);
  assert.notEqual(bot.id,"mizu");
});

test("bot can attack, use a ready skill and emote",()=>{
  const player={x:0,z:0,y:0,facing:1,attackCd:0,superCharge:null};
  const bot={id:"bot",characterId:"brik",x:1.2,z:0,y:0,hp:1000,maxHp:1000,aiRank:0.5,aiTimer:0,cooldowns:[0,10,10,10],healCharges:0,healCd:10,stunnedUntil:0,facing:-1};
  const state={emoteBubbles:[]};
  let attacks=0,skills=0;
  updateEnemyAI({
    player,bot,dt:0.001,state,
    getCharacter:()=>({skills:[{damage:10,range:4}]}),
    moveFighter:()=>{},
    doBasic:()=>{attacks++;},
    doSkill:()=>{skills++;},
    doHeal:()=>{},
    advanceSuperCharge:()=>{},
    now:()=>1000,
    random:()=>0
  });
  assert.equal(attacks,1);
  assert.equal(skills,1);
  assert.equal(state.emoteBubbles.length,1);
});

test("each fighter has a unique Turkish voice pack and anime shout",()=>{
  assert.equal(new Set(CHARACTERS.map(character=>character.superShout)).size,CHARACTERS.length);
  assert.ok(CHARACTERS.every(character=>character.voiceLines.length>=5));
  assert.ok(CHARACTERS.every(character=>character.voiceLines.every(line=>line.length>4)));
  assert.ok(CHARACTERS.every(character=>/[ğüşöçıİ]/i.test(character.voiceLines.join(" "))));
});

test("settings reject invalid graphics, reserved keys and duplicates",()=>{
  const settings=normalizeSettings({graphics:"ultra",language:"xx",sound:"false",bindings:{attack:"w",skill0:"j",skill1:"j",jump:"bad key"}});
  assert.equal(settings.graphics,"medium");
  assert.equal(settings.language,"tr");
  assert.equal(settings.sound,true);
  assert.ok(!["w","a","s","d"].includes(settings.bindings.attack));
  assert.equal(new Set(Object.values(settings.bindings)).size,8);
});
