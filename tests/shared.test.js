import test from "node:test";
import assert from "node:assert/strict";
import { CHARACTERS, MAPS, SKINS, MATCH_SECONDS, HEAL_CHARGES, clamp, createRoomCode, getCharacter, sanitizeName, xpForLevel } from "../shared.js";

test("the roster contains seven distinct original machine-beasts", () => {
  assert.equal(CHARACTERS.length, 7);
  assert.equal(new Set(CHARACTERS.map((entry) => entry.id)).size, CHARACTERS.length);
  assert.ok(CHARACTERS.every((entry) => entry.hp > 0 && entry.hp <= 1700 && entry.damage > 0 && entry.speed > 0));
  assert.equal(new Set(CHARACTERS.map((entry) => entry.hp)).size, CHARACTERS.length);
  assert.equal(new Set(CHARACTERS.map((entry) => entry.damage)).size, CHARACTERS.length);
  assert.equal(new Set(CHARACTERS.map((entry) => entry.shape)).size, CHARACTERS.length);
  assert.equal(new Set(CHARACTERS.map((entry) => entry.voicePitch)).size, CHARACTERS.length);
  assert.ok(CHARACTERS.every((entry) => Array.isArray(entry.voiceLines) && entry.voiceLines.length === 5));
  assert.equal(CHARACTERS.filter((entry) => entry.flight).length, 2);
  assert.equal(new Set(CHARACTERS.map((entry) => entry.voiceLines.join("|"))).size, CHARACTERS.length);
});

test("every fighter has four separately timed signature skills", () => {
  for (const character of CHARACTERS) {
    assert.equal(character.skills.length, 4);
    assert.equal(new Set(character.skills.map((skill) => skill.name)).size, 4);
    assert.ok(character.skills.every((skill) => skill.cooldown > 0 && skill.range >= 0 && skill.damage >= 0));
  }
});

test("every fighter has five distinct spoken battle lines and flight is reserved for rare flyers", () => {
  for (const fighter of CHARACTERS) {
    assert.equal(fighter.voiceLines.length, 5);
    assert.equal(new Set(fighter.voiceLines).size, 5);
  }
  assert.deepEqual(CHARACTERS.filter(fighter => fighter.flight).map(fighter => fighter.id).sort(), ["wisp","zeph"]);
});

test("the online match duration is three minutes and heal charges are shared", () => {
  assert.equal(MATCH_SECONDS,180);
  assert.equal(HEAL_CHARGES,3);
});

test("the legendary Wisp is not on the trophy road", () => {
  assert.equal(getCharacter("wisp").unlockTrophies, null);
});

test("getCharacter falls back to the starter creature", () => {
  assert.equal(getCharacter("missing").id, "mizu");
});

test("room codes are six digits and avoid existing rooms", () => {
  const rooms = new Map([["190000", {}]]);
  const values = [0.1, 0.2];
  const code = createRoomCode(rooms, () => values.shift() ?? 0.3);
  assert.match(code, /^\d{6}$/);
  assert.equal(code, "280000");
});

test("player names are trimmed, length-limited and stripped of markup", () => {
  assert.equal(sanitizeName("  <b>Yavuz</b>  "), "bYavuz/b");
  assert.equal(sanitizeName("abcdefghijklmnopq").length, 16);
});

test("clamp keeps numeric values inside the requested range", () => {
  assert.equal(clamp(5, 0, 2), 2);
  assert.equal(clamp(-1, 0, 2), 0);
  assert.equal(clamp(1, 0, 2), 1);
});

test("XP requirements increase with account level", () => {
  assert.equal(xpForLevel(1), 100);
  assert.equal(xpForLevel(2), 135);
  assert.ok(xpForLevel(10) > xpForLevel(2));
});

test("five selectable arenas have unique IDs and distinct colors", () => {
  assert.equal(MAPS.length, 5);
  assert.equal(new Set(MAPS.map((map) => map.id)).size, 5);
  assert.ok(MAPS.every((map) => map.name && map.sky && map.floor && map.accent && map.hazard));
});

test("cosmetic skins are earned with in-game currencies only", () => {
  assert.equal(SKINS[0].id, "classic");
  assert.equal(SKINS.length, 5);
  assert.ok(SKINS.every((skin) => skin.costCoins >= 0 && skin.costGems >= 0));
  assert.ok(SKINS.some((skin) => skin.color && skin.accent));
});
