export const CHARACTERS = [
  {
    id: "mizu", name: "Mizu", rarity: "Ender", unlockLevel: 1,
    hp: 120, damage: 10, specialDamage: 19, speed: 3.1,
    power: "Bubble Wave", description: "A wide bubble burst pushes the rival back.",
    color: "#58d9f5", accent: "#d6fbff", shape: "blob"
  },
  {
    id: "brik", name: "Brik", rarity: "Super Ender", unlockLevel: 4,
    hp: 175, damage: 8, specialDamage: 0, speed: 2.35,
    power: "Crystal Shield", description: "A crystal shell briefly reduces incoming damage.",
    color: "#a88bff", accent: "#e8e0ff", shape: "crystal"
  },
  {
    id: "pyro", name: "Pyro", rarity: "Ender", unlockLevel: 6,
    hp: 108, damage: 12, specialDamage: 23, speed: 3,
    power: "Ember Pulse", description: "A hot ring of cartoon sparks surrounds Pyro.",
    color: "#ff815b", accent: "#ffe0a4", shape: "ember"
  },
  {
    id: "moss", name: "Mossback", rarity: "Super Ender", unlockLevel: 9,
    hp: 160, damage: 9, specialDamage: 11, speed: 2.45,
    power: "Sticky Field", description: "A sticky patch slows the rival for a moment.",
    color: "#77ce86", accent: "#d8f6a7", shape: "shell"
  },
  {
    id: "zeph", name: "Zeph", rarity: "Legendary", unlockLevel: 13,
    hp: 105, damage: 11, specialDamage: 25, speed: 3.4,
    power: "Wind Ring", description: "A fast gust sends a bright ring across the arena.",
    color: "#f0cf68", accent: "#fff5c4", shape: "wing"
  },
  {
    id: "wisp", name: "Wisp", rarity: "Legendary", unlockLevel: 17,
    hp: 115, damage: 10, specialDamage: 28, speed: 3.05,
    power: "Ghost Clone", description: "A playful spirit echo strikes from the side.",
    color: "#b8a0ff", accent: "#f0eaff", shape: "wisp"
  }
];

export function getCharacter(id) {
  return CHARACTERS.find((character) => character.id === id) ?? CHARACTERS[0];
}

export function sanitizeName(value) {
  const cleaned = String(value ?? "Oyuncu")
    .replace(/[<>\u0000-\u001f]/g, "")
    .trim()
    .slice(0, 16);
  return cleaned || "Oyuncu";
}

export function createRoomCode(existingRooms, random = Math.random) {
  for (let attempt = 0; attempt < 10000; attempt += 1) {
    const code = String(100000 + Math.floor(random() * 900000));
    if (!existingRooms.has(code)) return code;
  }
  throw new Error("Oda kodu üretilemedi. Tekrar deneyin.");
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
