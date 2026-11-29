import test from "node:test";
import assert from "node:assert/strict";
import { CHARACTERS, clamp, createRoomCode, getCharacter, sanitizeName } from "../shared.js";

test("the roster contains six non-human creature entries", () => {
  assert.equal(CHARACTERS.length, 6);
  assert.equal(new Set(CHARACTERS.map((entry) => entry.id)).size, 6);
  assert.ok(CHARACTERS.every((entry) => entry.hp > 0 && entry.damage > 0 && entry.speed > 0));
});

test("every character has a unique special power", () => {
  assert.equal(new Set(CHARACTERS.map((entry) => entry.power)).size, 6);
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
