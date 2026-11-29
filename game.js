import { CHARACTERS, getCharacter } from "./shared.js";

const $ = (id) => document.getElementById(id);
const screens = [...document.querySelectorAll(".screen")];
const canvas = $("game-canvas");
const ctx = canvas.getContext("2d");
const PROFILE_KEY = "legend-wars-profile-v1";

function loadProfile() {
  const fallback = { level: 1, xp: 0, coins: 0, crates: 1, wins: 0, unlocked: ["mizu"], selected: "mizu" };
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!saved || !Array.isArray(saved.unlocked)) return fallback;
    return { ...fallback, ...saved, unlocked: [...new Set(["mizu", ...saved.unlocked])] };
  } catch {
    return fallback;
  }
}

const state = {
  profile: loadProfile(),
  keys: new Set(),
  attackPulse: false,
  specialPulse: false,
  socket: null,
  roomCode: "",
  onlineRoom: null,
  mode: "solo",
  localGame: null,
  lastFrame: performance.now(),
  resultShown: false
};

function saveProfile() {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(state.profile));
  updateProfileUI();
}

function xpNeeded() { return 90 + (state.profile.level - 1) * 25; }

function updateProfileUI() {
  $("level-badge").textContent = `Lv. ${state.profile.level}`;
  $("coin-count").textContent = state.profile.coins;
  $("crate-count").textContent = state.profile.crates;
  const needed = xpNeeded();
  $("xp-fill").style.width = `${Math.min(100, state.profile.xp / needed * 100)}%`;
  $("xp-label").textContent = `${state.profile.xp} / ${needed} XP`;
}

function addProgress(xp, coins = 0) {
  state.profile.xp += xp;
  state.profile.coins += coins;
  while (state.profile.xp >= xpNeeded()) {
    state.profile.xp -= xpNeeded();
    state.profile.level += 1;
    state.profile.coins += 35;
    if (state.profile.level % 2 === 0) state.profile.crates += 1;
  }
  for (const character of CHARACTERS) {
    if (state.profile.level >= character.unlockLevel && !state.profile.unlocked.includes(character.id)) {
      state.profile.unlocked.push(character.id);
    }
  }
  saveProfile();
  renderCharacters();
}

function showScreen(id) {
  screens.forEach((screen) => screen.classList.toggle("active", screen.id === id));
  if (id === "characters-screen") renderCharacters();
  if (id === "crates-screen") $("crate-count").textContent = state.profile.crates;
}

function selectedCharacter() {
  const id = state.profile.selected;
  return state.profile.unlocked.includes(id) ? getCharacter(id) : getCharacter("mizu");
}

function renderCharacters() {
  const grid = $("character-grid");
  if (!grid) return;
  $("character-total").textContent = `${state.profile.unlocked.length} / ${CHARACTERS.length} AÇIK`;
  grid.innerHTML = "";
  for (const character of CHARACTERS) {
    const unlocked = state.profile.unlocked.includes(character.id);
    const selected = state.profile.selected === character.id;
    const card = document.createElement("article");
    card.className = `character-card ${unlocked ? "" : "locked"} ${selected ? "selected" : ""}`;
    const rarityClass = character.rarity === "Legendary" ? "legendary" : character.rarity === "Super Ender" ? "super" : "common";
    card.innerHTML = `
      <div class="character-top"><span class="rarity ${rarityClass}">${character.rarity}</span><span>${unlocked ? "AÇIK" : "KİLİTLİ"}</span></div>
      <div class="character-art"><div class="mini-creature" style="--creature:${character.color}"></div></div>
      <h3>${character.name}</h3>
      <p>${character.power} · ${character.description}</p>
      <button type="button">${unlocked ? (selected ? "SEÇİLDİ" : "SEÇ") : `SEVİYE ${character.unlockLevel} VEYA KASA`}</button>`;
    card.querySelector("button").addEventListener("click", () => {
      if (!unlocked) return;
      state.profile.selected = character.id;
      saveProfile();
      renderCharacters();
    });
    grid.append(card);
  }
}

function openCrate() {
  if (state.profile.crates <= 0) {
    $("crate-result").textContent = "Kasaların bitti. Seviye atlayarak yeni kasa kazanabilirsin.";
    return;
  }
  state.profile.crates -= 1;
  const locked = CHARACTERS.filter((character) => !state.profile.unlocked.includes(character.id));
  let message;
  if (locked.length && Math.random() < 0.72) {
    const reward = locked[Math.floor(Math.random() * locked.length)];
    state.profile.unlocked.push(reward.id);
    message = `Yeni karakter açıldı: ${reward.name} — ${reward.rarity}!`;
  } else {
    const coins = 80 + Math.floor(Math.random() * 71);
    message = `${coins} kristal ve 35 XP kazandın!`;
    addProgress(35, coins);
  }
  saveProfile();
  renderCharacters();
  $("crate-result").textContent = message;
  $("crate-count").textContent = state.profile.crates;
}

function startArena(mode) {
  state.mode = mode;
  state.resultShown = false;
  $("match-overlay").classList.add("hidden");
  $("arena-mode").textContent = mode === "solo" ? "TEK OYUNCULU" : "ÇEVRİMİÇİ";
  $("arena-room").textContent = mode === "online" ? `ODA ${state.roomCode}` : "";
  $("arena-hint").textContent = "WASD: Hareket · F: Saldırı · E: Özel güç";
  $("power-label").textContent = `Özel güç: ${selectedCharacter().power}`;
  showScreen("arena-screen");
  state.lastFrame = performance.now();
  if (mode === "solo") {
    const playerChar = selectedCharacter();
    state.localGame = {
      players: [
        makeLocalFighter("you", playerChar, -2.2, 0),
        makeLocalFighter("bot", getCharacter("pyro"), 2.2, 0.1)
      ],
      elapsed: 0,
      end: false
    };
  }
}

function makeLocalFighter(id, character, x, z) {
  return { id, name: id === "you" ? "Sen" : "Rakip", characterId: character.id, x, z, hp: character.hp, maxHp: character.hp, attackCd: 0, specialCd: 0, shieldUntil: 0, slowUntil: 0, facing: id === "you" ? 1 : -1 };
}

function setHealthBars(player, enemy) {
  if (!player || !enemy) return;
  $("player-label").textContent = `SEN · ${getCharacter(player.characterId).name}`;
  $("enemy-label").textContent = `${enemy.name || "RAKİP"} · ${getCharacter(enemy.characterId).name}`;
  $("player-health").style.width = `${Math.max(0, player.hp / player.maxHp * 100)}%`;
  $("enemy-health").style.width = `${Math.max(0, enemy.hp / enemy.maxHp * 100)}%`;
  $("player-hp-label").textContent = `${Math.ceil(player.hp)} / ${player.maxHp} CAN`;
  $("enemy-hp-label").textContent = `${Math.ceil(enemy.hp)} / ${enemy.maxHp} CAN`;
}

function finishLocal(won) {
  if (state.resultShown) return;
  state.resultShown = true;
  if (won) {
    state.profile.wins += 1;
    addProgress(65, 25);
  } else {
    addProgress(20, 8);
  }
  $("match-result").textContent = won ? "KAZANDIN!" : "BU KEZ OLMADI";
  $("match-detail").textContent = won ? "65 XP ve 25 kristal kazandın." : "20 XP kazandın. Yeniden deneyebilirsin.";
  $("match-overlay").classList.remove("hidden");
}

function finishOnline(data) {
  if (state.resultShown) return;
  state.resultShown = true;
  const won = data.winnerId === state.socket?.id;
  if (won) {
    state.profile.wins += 1;
    addProgress(65, 25);
  } else {
    addProgress(20, 8);
  }
  $("match-result").textContent = won ? "KAZANDIN!" : "MAÇ BİTTİ";
  $("match-detail").textContent = won ? "65 XP ve 25 kristal kazandın." : `${data.winnerName} kazandı. 20 XP aldın.`;
  $("match-overlay").classList.remove("hidden");
}

function connectSocket() {
  if (!window.io) {
    $("online-status").textContent = "Sunucu bulunamadı. Çevrimiçi mod için projeyi npm start ile çalıştır.";
    return null;
  }
  if (!state.socket) {
    state.socket = window.io({ reconnection: true, timeout: 8000 });
    state.socket.on("connect", () => $("online-status").textContent = "Sunucuya bağlandı. Oda oluşturabilir veya koda katılabilirsin.");
    state.socket.on("connect_error", () => $("online-status").textContent = "Sunucuya bağlanılamadı. Sunucunun çalıştığını kontrol et.");
    state.socket.on("room:created", ({ code }) => {
      state.roomCode = code;
      $("created-code").textContent = code;
      $("room-code-box").classList.remove("hidden");
      $("online-status").textContent = "Oda hazır. Arkadaşın kodu girince maç başlayacak.";
    });
    state.socket.on("room:joined", ({ code }) => {
      state.roomCode = code;
      $("online-status").textContent = "Odaya katıldın. Maç yükleniyor...";
    });
    state.socket.on("room:state", (room) => {
      state.onlineRoom = room;
      if (room.status === "playing" && (!$("arena-screen").classList.contains("active") || state.mode !== "online")) startArena("online");
      const mine = room.players.find((player) => player.id === state.socket.id);
      const rival = room.players.find((player) => player.id !== state.socket.id);
      if (mine && rival) setHealthBars(mine, rival);
      if (room.status === "waiting" && !$("arena-screen").classList.contains("active")) {
        $("online-status").textContent = "Arkadaşın bekleniyor. Oda kodunu paylaş.";
      }
    });
    state.socket.on("room:error", ({ message }) => {
      $("online-status").textContent = message || "Oda bağlantısında sorun oluştu.";
      if (state.mode === "online") showScreen("online-screen");
    });
    state.socket.on("match:end", finishOnline);
    state.socket.on("disconnect", () => $("online-status").textContent = "Bağlantı kesildi. Yeniden bağlanmayı deniyoruz...");
  }
  return state.socket;
}

function createRoom() {
  const socket = connectSocket();
  if (!socket) return;
  $("room-code-box").classList.add("hidden");
  $("online-status").textContent = "Oda oluşturuluyor...";
  socket.emit("room:create", { name: $("player-name").value, characterId: selectedCharacter().id });
}

function joinRoom() {
  const socket = connectSocket();
  if (!socket) return;
  const code = $("room-code").value.replace(/\D/g, "");
  if (!/^\d{6}$/.test(code)) {
    $("online-status").textContent = "Lütfen 6 haneli oda kodu gir.";
    return;
  }
  $("online-status").textContent = "Odaya bağlanılıyor...";
  socket.emit("room:join", { code, name: $("player-name").value, characterId: selectedCharacter().id });
}

function applyDamage(attacker, target, special = false) {
  const now = performance.now();
  const character = getCharacter(attacker.characterId);
  const distance = Math.hypot(attacker.x - target.x, attacker.z - target.z);
  if (special) {
    if (attacker.specialCd > 0) return;
    attacker.specialCd = 5.5;
    if (character.id === "brik") {
      attacker.shieldUntil = now + 2300;
      return;
    }
    if (distance < 3.1) {
      const damage = character.specialDamage;
      target.hp = Math.max(0, target.hp - (target.shieldUntil > now ? damage * .35 : damage));
      if (character.id === "moss") target.slowUntil = now + 1800;
      if (character.id === "mizu" || character.id === "zeph") {
        const dx = target.x - attacker.x;
        const dz = target.z - attacker.z;
        const length = Math.hypot(dx, dz) || 1;
        target.x += dx / length * .65;
        target.z += dz / length * .4;
      }
    }
    return;
  }
  if (attacker.attackCd > 0) return;
  attacker.attackCd = .55;
  if (distance < 1.48) {
    const damage = character.damage;
    target.hp = Math.max(0, target.hp - (target.shieldUntil > now ? damage * .35 : damage));
  }
}

function updateSolo(dt) {
  const game = state.localGame;
  if (!game || game.end) return;
  const [player, bot] = game.players;
  const selected = getCharacter(player.characterId);
  const now = performance.now();
  game.elapsed += dt;

  const dx = (state.keys.has("d") || state.keys.has("arrowright") ? 1 : 0) - (state.keys.has("a") || state.keys.has("arrowleft") ? 1 : 0);
  const dz = (state.keys.has("s") || state.keys.has("arrowdown") ? 1 : 0) - (state.keys.has("w") || state.keys.has("arrowup") ? 1 : 0);
  const length = Math.hypot(dx, dz) || 1;
  player.x = Math.max(-4.2, Math.min(4.2, player.x + dx / length * selected.speed * dt));
  player.z = Math.max(-2.1, Math.min(2.1, player.z + dz / length * selected.speed * dt));
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.specialCd = Math.max(0, player.specialCd - dt);

  if (state.attackPulse) applyDamage(player, bot, false);
  if (state.specialPulse) applyDamage(player, bot, true);
  state.attackPulse = false;
  state.specialPulse = false;

  const botChar = getCharacter(bot.characterId);
  const botDx = player.x - bot.x;
  const botDz = player.z - bot.z;
  const botDistance = Math.hypot(botDx, botDz) || 1;
  const slow = bot.slowUntil > now ? .5 : 1;
  if (botDistance > 1.28) {
    bot.x += botDx / botDistance * botChar.speed * .67 * slow * dt;
    bot.z += botDz / botDistance * botChar.speed * .67 * slow * dt;
  }
  bot.attackCd = Math.max(0, bot.attackCd - dt);
  bot.specialCd = Math.max(0, bot.specialCd - dt);
  if (botDistance < 1.55 && bot.attackCd <= 0) applyDamage(bot, player, false);
  if (botDistance < 2.6 && bot.specialCd <= 0 && Math.random() < .008) applyDamage(bot, player, true);

  setHealthBars(player, bot);
  if (bot.hp <= 0) { game.end = true; finishLocal(true); }
  else if (player.hp <= 0) { game.end = true; finishLocal(false); }
}

function worldToScreen(x, z) {
  return { x: canvas.width / 2 + x * 78, y: 293 + z * 43, scale: 1 - z * .035 };
}

function polygon(points, fill, stroke = null) {
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function drawArena() {
  const w = canvas.width, h = canvas.height;
  const now = performance.now();
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#020208");
  sky.addColorStop(.48, "#090712");
  sky.addColorStop(1, "#17101c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Distant cursed hall, broken pillars and watching shadows.
  const moon = ctx.createRadialGradient(480, 112, 8, 480, 112, 150);
  moon.addColorStop(0, "#5d315a55");
  moon.addColorStop(.48, "#28152f33");
  moon.addColorStop(1, "#08061100");
  ctx.fillStyle = moon;
  ctx.fillRect(300, 0, 360, 285);

  for (let i = 0; i < 9; i++) {
    const px = 35 + i * 112;
    const pillar = ctx.createLinearGradient(px, 0, px + 42, 0);
    pillar.addColorStop(0, "#080810");
    pillar.addColorStop(.5, "#29202e");
    pillar.addColorStop(1, "#07070e");
    ctx.fillStyle = pillar;
    ctx.fillRect(px, 78 + (i % 2) * 18, 34, 210);
    polygon([[px - 8, 80 + (i % 2) * 18], [px + 17, 54 + (i % 2) * 18], [px + 42, 80 + (i % 2) * 18]], "#302334", "#61445e88");
    ctx.fillStyle = "#06060c";
    ctx.fillRect(px - 5, 280, 44, 13);
  }

  // Broken chains hanging from the ceiling.
  ctx.strokeStyle = "#4a3d4a";
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const x = 65 + i * 118;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + Math.sin(now / 1200 + i) * 7, 55 + (i % 3) * 24);
    ctx.stroke();
    ctx.fillStyle = "#111019";
    ctx.beginPath();
    ctx.arc(x + Math.sin(now / 1200 + i) * 7, 57 + (i % 3) * 24, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // A few distant, dim watcher-eyes in the cursed darkness.
  for (let i = 0; i < 28; i++) {
    const ex = (i * 137 + 23) % w;
    const ey = 145 + (i * 31) % 95;
    ctx.fillStyle = i % 2 ? "#a42e5844" : "#7e59b044";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 4, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slow drifting fog behind the ring.
  for (let i = 0; i < 5; i++) {
    const x = ((now / (34 + i * 7) + i * 211) % (w + 240)) - 120;
    const y = 270 + i * 24;
    const fog = ctx.createRadialGradient(x, y, 4, x, y, 115);
    fog.addColorStop(0, i % 2 ? "#7b31551e" : "#51417b20");
    fog.addColorStop(1, "#1a102000");
    ctx.fillStyle = fog;
    ctx.fillRect(x - 120, y - 55, 240, 110);
  }

  // Torch flames and their dim red-purple light.
  for (const x of [112, 848]) {
    const flameY = 206 + Math.sin(now / 115 + x) * 3;
    const glow = ctx.createRadialGradient(x, flameY, 2, x, flameY, 65);
    glow.addColorStop(0, "#ff8b4a66");
    glow.addColorStop(1, "#c3314500");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 70, flameY - 70, 140, 140);
    polygon([[x - 7, flameY + 13], [x - 4, flameY - 11], [x + 1, flameY - 28], [x + 8, flameY - 5], [x + 6, flameY + 13]], "#e26b43", "#ffbd7866");
    ctx.fillStyle = "#ffe0a0";
    ctx.beginPath();
    ctx.ellipse(x + 1, flameY - 2, 3, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The cursed fighting ring: iron frame, dark mat and occult floor mark.
  polygon([[205, 198], [755, 198], [900, 480], [60, 480]], "#090a10", "#514052");
  polygon([[232, 220], [728, 220], [858, 455], [102, 455]], "#211a27", "#8b526a");
  polygon([[252, 235], [708, 235], [830, 438], [130, 438]], "#171923", "#5e4b65");
  polygon([[274, 251], [686, 251], [797, 420], [163, 420]], "#201c29", "#3d3548");

  // Scuffed mat panels.
  ctx.save();
  ctx.globalAlpha = .32;
  for (let i = 0; i < 8; i++) {
    const y = 270 + i * 20;
    ctx.strokeStyle = i % 2 ? "#80657b" : "#50445d";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(225 - i * 8, y);
    ctx.lineTo(735 + i * 8, y);
    ctx.stroke();
  }
  ctx.restore();

  // Large, non-graphic cursed rune in the center of the mat.
  ctx.save();
  ctx.translate(480, 337);
  ctx.rotate(-now / 9000);
  ctx.strokeStyle = "#8b456b55";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 69, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 51, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(0, -59);
    ctx.lineTo(8, -49);
    ctx.stroke();
  }
  polygon([[0, -37], [12, -8], [35, 0], [8, 12], [0, 37], [-12, 8], [-35, 0], [-8, -12]], "#6d315522", "#a7558055");
  ctx.restore();

  // Ring ropes, running behind the fighters.
  const rope = (points, color, width) => {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = "#05050a";
    ctx.lineWidth = width + 5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.shadowColor = color;
    ctx.shadowBlur = 9;
    ctx.stroke();
    ctx.shadowBlur = 0;
  };
  for (let i = 0; i < 3; i++) {
    const backY = 230 + i * 25;
    const frontY = 448 - i * 24;
    const tint = i === 1 ? "#8b5068" : "#a84a5c";
    rope([[222, backY], [738, backY]], tint, 5);
    rope([[222, backY], [92 + i * 9, frontY]], tint, 4);
    rope([[738, backY], [868 - i * 9, frontY]], tint, 4);
    rope([[92 + i * 9, frontY], [868 - i * 9, frontY]], tint, 5);
  }

  // Four heavy corner posts and metal caps.
  const posts = [[215, 203], [745, 203], [82, 465], [878, 465]];
  for (let i = 0; i < posts.length; i++) {
    const [x, y] = posts[i];
    const gradient = ctx.createLinearGradient(x - 12, y, x + 12, y);
    gradient.addColorStop(0, "#09090f");
    gradient.addColorStop(.5, "#61505e");
    gradient.addColorStop(1, "#0a0910");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - 10, y - 76, 20, 92);
    ctx.fillStyle = i % 2 ? "#712d48" : "#3b354f";
    ctx.fillRect(x - 13, y - 77, 26, 13);
    ctx.strokeStyle = "#a46a7c";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 10, y - 76, 20, 92);
  }

  // Foreground darkness frames the ring like a spotlighted cursed stage.
  const vignette = ctx.createRadialGradient(480, 335, 105, 480, 335, 535);
  vignette.addColorStop(0, "#00000000");
  vignette.addColorStop(.72, "#03020933");
  vignette.addColorStop(1, "#000006dc");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

function drawCreature(player, now) {
  const character = getCharacter(player.characterId);
  const pos = worldToScreen(player.x, player.z);
  const scale = pos.scale;
  const x = pos.x, y = pos.y;
  const bob = Math.sin(now / 210 + (player.x + 3) * 1.7) * 2.3;
  const pulse = .82 + (Math.sin(now / 180 + player.x) + 1) * .09;
  const armor = "#252a35";
  const armorLight = "#59606c";
  const armorDark = "#10131c";
  const glowColor = character.color;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(scale, scale);
  ctx.globalAlpha = player.shieldUntil > now ? .76 : 1;

  // Dark contact shadow and a faint cursed aura.
  const aura = ctx.createRadialGradient(0, 2, 5, 0, 2, 66);
  aura.addColorStop(0, glowColor + "33");
  aura.addColorStop(1, "#00000000");
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.ellipse(0, 6, 66, 39, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#000000b8";
  ctx.beginPath(); ctx.ellipse(0, 33, 38, 12, 0, 0, Math.PI * 2); ctx.fill();

  // Mechanical legs, visible joints and wide clawed feet.
  for (const side of [-1, 1]) {
    const swing = Math.sin(now / 145 + side * Math.PI) * 2;
    polygon([[side * 10, 11], [side * 27, 12], [side * 25 + swing, 37], [side * 8 + swing, 38]], armorDark, "#79808b");
    ctx.fillStyle = "#68707e";
    ctx.beginPath(); ctx.arc(side * 18, 16, 6, 0, Math.PI * 2); ctx.fill();
    polygon([[side * 25 + swing, 31], [side * 38 + swing, 35], [side * 43 + swing, 43], [side * 19 + swing, 44]], armor, "#8a8290");
    ctx.fillStyle = glowColor;
    ctx.fillRect(side * 26 + swing, 39, 9, 3);
  }

  // Shoulder plates and segmented arms.
  for (const side of [-1, 1]) {
    const armAngle = Math.sin(now / 260 + side) * .045;
    ctx.save();
    ctx.translate(side * 28, -13);
    ctx.rotate(armAngle * side);
    polygon([[-8, -7], [side * 18, -12], [side * 25, 6], [side * 14, 16], [-7, 12]], armorDark, "#85818c");
    polygon([[side * 11, -9], [side * 30, -12], [side * 35, 2], [side * 23, 11], [side * 10, 5]], armor, glowColor + "aa");
    ctx.fillStyle = "#777e89";
    ctx.beginPath(); ctx.arc(side * 27, 4, 6, 0, Math.PI * 2); ctx.fill();
    polygon([[side * 26, 7], [side * 38, 8], [side * 41, 24], [side * 31, 29], [side * 23, 19]], "#171b25", "#82818b");
    for (let claw = 0; claw < 3; claw++) {
      const cx = side * (34 + claw * 3);
      polygon([[cx, 24], [cx + side * 3, 31], [cx - side * 1, 34]], "#a8a2a4", "#242632");
    }
    ctx.restore();
  }

  // Main armored torso with layered plates.
  const torso = ctx.createLinearGradient(-28, -30, 30, 25);
  torso.addColorStop(0, "#75717d");
  torso.addColorStop(.22, armorLight);
  torso.addColorStop(.6, armor);
  torso.addColorStop(1, armorDark);
  polygon([[-25, -27], [-15, -36], [15, -36], [28, -23], [24, 13], [0, 28], [-24, 13]], torso, "#a7a0a8");
  polygon([[-19, -24], [-8, -32], [0, -25], [0, 17], [-18, 10]], "#343946", "#737987");
  polygon([[19, -24], [8, -32], [0, -25], [0, 17], [18, 10]], "#1a1f2b", "#68707d");
  polygon([[-16, -20], [0, -27], [16, -20], [13, 4], [0, 14], [-13, 4]], character.color, "#c2c4cb");
  polygon([[-10, -17], [0, -22], [10, -17], [7, -1], [0, 5], [-7, -1]], "#111521", character.accent);
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 14 * pulse;
  ctx.fillStyle = character.accent;
  ctx.beginPath(); ctx.arc(0, -7, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;

  // Different monster helmet silhouettes; deliberately no human face.
  if (character.shape === "blob") {
    polygon([[-23, -34], [-21, -54], [-8, -63], [8, -63], [22, -51], [24, -32], [14, -22], [-15, -22]], "#303c4c", "#9deeff");
    polygon([[-14, -48], [-5, -57], [8, -56], [17, -46], [11, -35], [-11, -35]], "#0c1724", "#58d9f5");
    polygon([[-19, -45], [-31, -58], [-25, -31]], "#566c7b", "#8ef4ff");
    polygon([[19, -45], [31, -58], [25, -31]], "#566c7b", "#8ef4ff");
  } else if (character.shape === "crystal") {
    polygon([[-27, -29], [-25, -55], [-10, -68], [14, -61], [27, -39], [20, -24], [-19, -24]], "#33313f", "#d4c2ff");
    polygon([[-17, -45], [-6, -54], [15, -45], [12, -33], [-13, -33]], "#110f20", "#ad99ff");
    polygon([[-22, -30], [-37, -42], [-25, -17]], "#70618c", "#d8c9ff");
    polygon([[22, -30], [37, -42], [25, -17]], "#70618c", "#d8c9ff");
    polygon([[-7, -58], [0, -77], [8, -57]], "#a78bff", "#e9e0ff");
  } else if (character.shape === "ember") {
    polygon([[-24, -31], [-29, -48], [-16, -63], [0, -56], [16, -66], [29, -47], [23, -28], [0, -22]], "#3c2b32", "#ff9a69");
    polygon([[-17, -46], [-7, -53], [7, -53], [18, -43], [10, -33], [-12, -33]], "#180c14", "#ff825d");
    polygon([[-16, -58], [-27, -76], [-4, -64]], "#b74e42", "#ffbd7a");
    polygon([[16, -58], [28, -76], [4, -64]], "#b74e42", "#ffbd7a");
  } else if (character.shape === "shell") {
    polygon([[-29, -34], [-25, -55], [-12, -65], [12, -65], [27, -52], [30, -31], [16, -24], [-17, -24]], "#26382f", "#a2e0a6");
    polygon([[-17, -47], [-6, -56], [12, -51], [18, -39], [8, -32], [-15, -35]], "#101a19", "#8cd69b");
    polygon([[-27, -46], [-39, -58], [-32, -27]], "#536b4d", "#d4f6a6");
    polygon([[27, -46], [39, -58], [32, -27]], "#536b4d", "#d4f6a6");
    polygon([[-11, -61], [0, -79], [12, -60]], "#68744e", "#d9f6aa");
  } else if (character.shape === "wing") {
    polygon([[-24, -32], [-22, -54], [-7, -66], [12, -62], [25, -44], [19, -25], [-18, -25]], "#403b32", "#ffe49a");
    polygon([[-15, -47], [-5, -55], [11, -51], [16, -40], [7, -32], [-13, -34]], "#181820", "#f4d477");
    polygon([[-19, -39], [-48, -64], [-33, -30]], "#9a8353", "#fff0b8");
    polygon([[19, -39], [48, -64], [33, -30]], "#9a8353", "#fff0b8");
    polygon([[-5, -61], [0, -82], [8, -61]], "#e5c96c", "#fff1ba");
  } else {
    polygon([[-27, -31], [-25, -54], [-12, -65], [9, -68], [27, -48], [23, -28], [7, -21], [-19, -23]], "#393149", "#d6c2ff");
    polygon([[-18, -46], [-8, -56], [12, -55], [19, -42], [8, -30], [-13, -33]], "#14101f", "#b7a0ff");
    polygon([[-18, -55], [-31, -72], [-8, -62]], "#62527d", "#eadfff");
    polygon([[18, -55], [31, -72], [8, -62]], "#62527d", "#eadfff");
  }

  // Dark visor and glowing mechanical eye slits.
  polygon([[-17, -45], [17, -45], [13, -34], [-13, -34]], "#090c14", "#69707e");
  ctx.shadowColor = character.accent;
  ctx.shadowBlur = 12 * pulse;
  ctx.fillStyle = character.accent;
  ctx.fillRect(-12, -41, 8, 3);
  ctx.fillRect(4, -41, 8, 3);
  ctx.shadowBlur = 0;

  // Bolts, vents and plate seams make the silhouettes read as machines.
  ctx.fillStyle = "#c6c0c0";
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * 19, -17, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "#a2a7b0";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-8, 18); ctx.lineTo(0, 22); ctx.lineTo(8, 18); ctx.stroke();
  ctx.strokeStyle = glowColor;
  ctx.beginPath(); ctx.moveTo(-7, 9); ctx.lineTo(-7, 16); ctx.moveTo(7, 9); ctx.lineTo(7, 16); ctx.stroke();

  if (player.shieldUntil > now) {
    ctx.strokeStyle = "#a7dcffcc"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, -15, 53, 65, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (player.slowUntil > now) {
    ctx.strokeStyle = "#a5f1a9"; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.ellipse(0, 21, 48, 15, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  ctx.font = "700 12px Inter"; ctx.textAlign = "center"; ctx.fillStyle = "#e8e1ed";
  ctx.shadowColor = "#000"; ctx.shadowBlur = 5;
  ctx.fillText(player.name, x, y - 88 * scale);
  ctx.shadowBlur = 0;
}

function renderGame() {
  drawArena();
  const now = performance.now();
  const gamePlayers = state.mode === "solo"
    ? state.localGame?.players ?? []
    : state.onlineRoom?.players ?? [];
  [...gamePlayers].sort((a, b) => a.z - b.z).forEach((player) => drawCreature(player, now));
  if (state.mode === "online" && state.onlineRoom?.status === "waiting") {
    ctx.fillStyle = "#10182dcc"; ctx.fillRect(255, 210, 450, 100);
    ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.font = "800 22px Inter";
    ctx.fillText("ARKADAŞIN BEKLENİYOR", 480, 255);
    ctx.font = "13px Inter"; ctx.fillStyle = "#b9c8e8";
    ctx.fillText(`Oda kodu: ${state.roomCode}`, 480, 282);
  }
}

function frame(timestamp) {
  const dt = Math.min(.05, (timestamp - state.lastFrame) / 1000 || 0);
  state.lastFrame = timestamp;
  if ($("arena-screen").classList.contains("active")) {
    if (state.mode === "solo") updateSolo(dt);
    else if (state.socket?.connected && state.onlineRoom?.status === "playing") {
      const x = (state.keys.has("d") || state.keys.has("arrowright") ? 1 : 0) - (state.keys.has("a") || state.keys.has("arrowleft") ? 1 : 0);
      const z = (state.keys.has("s") || state.keys.has("arrowdown") ? 1 : 0) - (state.keys.has("w") || state.keys.has("arrowup") ? 1 : 0);
      state.socket.emit("game:input", { x, z, attack: state.attackPulse, special: state.specialPulse });
      state.attackPulse = false; state.specialPulse = false;
    }
    renderGame();
  }
  requestAnimationFrame(frame);
}

function handleKeyDown(event) {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  state.keys.add(key);
  if (key === "f" || key === " ") state.attackPulse = true;
  if (key === "e") state.specialPulse = true;
  if (key === "escape" && $("arena-screen").classList.contains("active")) leaveArena();
}
function handleKeyUp(event) { state.keys.delete(event.key.toLowerCase()); }

function leaveArena() {
  state.keys.clear();
  if (state.socket && state.mode === "online") state.socket.emit("room:leave");
  state.onlineRoom = null;
  state.roomCode = "";
  state.localGame = null;
  showScreen("menu-screen");
}

$("solo-btn").addEventListener("click", () => startArena("solo"));
$("online-btn").addEventListener("click", () => { connectSocket(); showScreen("online-screen"); });
$("create-room-btn").addEventListener("click", createRoom);
$("join-room-btn").addEventListener("click", joinRoom);
$("open-crate-btn").addEventListener("click", openCrate);
$("leave-arena-btn").addEventListener("click", leaveArena);
$("result-menu-btn").addEventListener("click", leaveArena);
$("copy-code-btn").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(state.roomCode); $("copy-code-btn").textContent = "Kopyalandı"; }
  catch { $("copy-code-btn").textContent = "Kodu seçip kopyala"; }
});
$("mobile-attack").addEventListener("pointerdown", () => { state.attackPulse = true; });
$("mobile-power").addEventListener("pointerdown", () => { state.specialPulse = true; });
document.querySelectorAll("[data-screen]").forEach((button) => button.addEventListener("click", () => showScreen(button.dataset.screen)));
window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("blur", () => state.keys.clear());

updateProfileUI();
renderCharacters();
requestAnimationFrame(frame);
