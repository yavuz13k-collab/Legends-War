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
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#20294b"); sky.addColorStop(.58, "#40577a"); sky.addColorStop(1, "#18233c");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 18; i++) {
    const x = (i * 83 + 21) % w;
    const y = 40 + (i * 37) % 160;
    ctx.fillStyle = i % 3 ? "#d9edff22" : "#ffe7a833";
    ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  polygon([[0, 250], [190, 190], [770, 190], [960, 250], [960, 540], [0, 540]], "#202e49");
  polygon([[105, 328], [250, 248], [710, 248], [855, 328], [770, 485], [190, 485]], "#566b88", "#a9c2d455");
  polygon([[145, 333], [270, 268], [690, 268], [815, 333], [748, 458], [212, 458]], "#344a68", "#b8d8ee44");
  ctx.save();
  ctx.globalAlpha = .3;
  for (let i = 0; i < 7; i++) {
    const y = 295 + i * 23;
    ctx.strokeStyle = "#c2e8f5"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(160 + i * 6, y); ctx.lineTo(800 - i * 6, y); ctx.stroke();
  }
  ctx.restore();
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? "#61d8e733" : "#ffb46b33";
    ctx.beginPath(); ctx.ellipse(w / 2 + side * 360, 318, 34, 78, side * -.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCreature(player, now) {
  const character = getCharacter(player.characterId);
  const pos = worldToScreen(player.x, player.z);
  const scale = pos.scale;
  const x = pos.x, y = pos.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = player.shieldUntil > now ? .72 : 1;
  ctx.fillStyle = "#050a18aa";
  ctx.beginPath(); ctx.ellipse(0, 27, 37, 12, 0, 0, Math.PI * 2); ctx.fill();

  const glow = ctx.createRadialGradient(-8, -5, 3, 0, 0, 49);
  glow.addColorStop(0, character.accent); glow.addColorStop(.38, character.color); glow.addColorStop(1, "#17233b");
  ctx.fillStyle = glow; ctx.strokeStyle = character.accent; ctx.lineWidth = 2.5;

  if (character.shape === "blob") {
    ctx.beginPath(); ctx.moveTo(-34, 16); ctx.quadraticCurveTo(-47, -22, -20, -31); ctx.quadraticCurveTo(0, -48, 22, -30); ctx.quadraticCurveTo(47, -13, 33, 16); ctx.quadraticCurveTo(0, 35, -34, 16); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = character.accent; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-20, -25); ctx.quadraticCurveTo(-34, -49, -24, -53); ctx.moveTo(19, -25); ctx.quadraticCurveTo(34, -49, 25, -53); ctx.stroke();
  } else if (character.shape === "crystal") {
    polygon([[-35, 18], [-31, -13], [-12, -37], [10, -42], [34, -10], [31, 18], [0, 31]], glow, character.accent);
    polygon([[-10, -25], [1, -48], [13, -23], [4, 17]], "#eee8ff88");
  } else if (character.shape === "ember") {
    ctx.beginPath(); ctx.arc(0, -2, 31, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5 + now / 900;
      const px = Math.cos(angle) * 38, py = Math.sin(angle) * 34;
      ctx.fillStyle = character.accent; ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (character.shape === "shell") {
    ctx.beginPath(); ctx.ellipse(0, -1, 36, 29, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#eaffc788"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-24, -8); ctx.lineTo(0, -23); ctx.lineTo(24, -8); ctx.lineTo(20, 13); ctx.lineTo(0, 22); ctx.lineTo(-20, 13); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = character.color; ctx.beginPath(); ctx.arc(-30, 18, 9, 0, Math.PI * 2); ctx.arc(30, 18, 9, 0, Math.PI * 2); ctx.fill();
  } else if (character.shape === "wing") {
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 25, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = character.accent;
    polygon([[-17, -10], [-43, -37], [-28, 1], [-18, 13]], "#fff0b888");
    polygon([[17, -10], [43, -37], [28, 1], [18, 13]], "#fff0b888");
  } else {
    ctx.beginPath(); ctx.moveTo(-30, -18); ctx.quadraticCurveTo(-35, -45, 0, -38); ctx.quadraticCurveTo(39, -34, 30, 5); ctx.quadraticCurveTo(24, 22, 4, 18); ctx.quadraticCurveTo(12, 45, -9, 36); ctx.quadraticCurveTo(-30, 28, -30, -18); ctx.fill(); ctx.stroke();
    ctx.globalAlpha *= .45; ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(-11, -15, 9, 0, Math.PI * 2); ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.fillStyle = "#14233c";
  ctx.beginPath(); ctx.ellipse(-10, -1, 4.2, 6, 0, 0, Math.PI * 2); ctx.ellipse(10, -1, 4.2, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-11, -3, 1.4, 0, Math.PI * 2); ctx.arc(9, -3, 1.4, 0, Math.PI * 2); ctx.fill();
  if (player.shieldUntil > now) {
    ctx.strokeStyle = "#a7dcffcc"; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(0, -4, 48, 50, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (player.slowUntil > now) {
    ctx.strokeStyle = "#a5f1a9"; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.ellipse(0, 14, 45, 15, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();

  ctx.font = "700 12px Inter"; ctx.textAlign = "center"; ctx.fillStyle = "#f5f7ff";
  ctx.fillText(player.name, x, y - 63 * scale);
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
