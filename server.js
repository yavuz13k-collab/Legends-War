import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { MATCH_SECONDS, HEAL_CHARGES, clamp, createRoomCode, getCharacter, sanitizeName } from "./shared.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: process.env.CORS_ORIGIN?.split(",") ?? true },
  pingInterval: 25000,
  pingTimeout: 20000
});

// Publish the game shell and explicitly approved browser modules only.
 // Never expose server source, package files, tests or deployment configuration.
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));
for (const asset of ["style.css", "game.js", "shared.js", "icon.svg", "runtime-config.js"]) {
  app.get("/" + asset, (_req, res) => res.sendFile(path.join(__dirname, asset)));
}
const browserModules = new Set(["game.js","config.js","player.js","enemy.js","ui.js"]);
app.get("/src/:asset",(req,res)=>{
  if(!browserModules.has(req.params.asset)) return res.status(404).send("Not found");
  res.type("text/javascript").sendFile(path.join(__dirname,"src",req.params.asset));
});
app.get("/health", (_req, res) => res.json({ ok: true, game: "Legend Wars", version: "0.2.0" }));
app.use((_req, res) => res.status(404).send("Not found"));

const rooms = new Map();
const TICK_MS = 33;
const STATE_MS = 66;
let lastStateAt = 0;

function makePlayer(socket, data = {}, index = 0) {
  const character = getCharacter(data.characterId);
  return {
    id: socket.id,
    name: sanitizeName(data.name),
    characterId: character.id,
    x: index === 0 ? -2.45 : 2.45,
    z: 0,
    y: 0,
    vy: 0,
    hp: character.hp,
    maxHp: character.hp,
    input: { x: 0, z: 0, jump: false, attack: false, skill: -1, guard: false, heal: false },
    cooldowns: [0, 0, 0, 0],
    nextAttackAt: 0,
    nextHealAt: 0,
    healCharges: HEAL_CHARGES,
    slamCharges: 2,
    slamWindupUntil: 0,
    downUntil: 0,
    headWobbleUntil: 0,
    shieldUntil: 0,
    slowUntil: 0,
    facing: index === 0 ? 1 : -1,
    lastInputAt: 0
  };
}

function publicRoom(room, now = Date.now()) {
  const elapsed = room.startedAt ? Math.max(0, (now - room.startedAt) / 1000) : 0;
  return {
    code: room.code,
    status: room.status,
    remaining: Math.max(0, MATCH_SECONDS - elapsed),
    players: [...room.players.values()].map((player) => ({
      id: player.id,
      name: player.name,
      characterId: player.characterId,
      x: player.x,
      z: player.z,
      y: player.y,
      hp: player.hp,
      maxHp: player.maxHp,
      cooldowns: [...player.cooldowns],
      attackCooldown: Math.max(0, (player.nextAttackAt - now) / 1000),
      facing: player.facing,
      healCharges: player.healCharges,
      guarding: player.input.guard,
      shield: player.shieldUntil > now,
      slamCharges: player.slamCharges,
      downRemaining: Math.max(0, player.downUntil - now),
      headWobbleRemaining: Math.max(0, player.headWobbleUntil - now)
    }))
  };
}

function sendRoomState(room, now = Date.now()) {
  io.to(room.code).emit("room:state", publicRoom(room, now));
}

function finishMatch(room, winner, reason = "knockout") {
  if (room.status !== "playing") return;
  room.status = "finished";
  io.to(room.code).emit("match:end", {
    winnerId: winner?.id ?? null,
    winnerName: winner?.name ?? "Draw",
    reason,
    code: room.code
  });
  sendRoomState(room);
  const timer = setTimeout(() => {
    if (rooms.get(room.code) === room) rooms.delete(room.code);
  }, 15000);
  timer.unref?.();
}

function applyDamage(room, attacker, target, amount, action, now) {
  if (amount <= 0 || target.hp <= 0) return;
  let damage = amount;
  if (target.shieldUntil > now) damage = Math.ceil(damage * 0.35);
  if (target.input.guard) damage = Math.ceil(damage * 0.42);
  target.hp = Math.max(0, target.hp - damage);
  io.to(room.code).emit("combat:fx", {
    attackerId: attacker.id, targetId: target.id,
    action, damage, targetHp: target.hp,
    attackerSlamCharges:Number.isFinite(attacker.slamCharges)?attacker.slamCharges:undefined, at: now
  });
}

function performSkill(room, attacker, target, slot, now) {
  const character = getCharacter(attacker.characterId);
  const skill = character.skills[slot];
  if (!skill || attacker.cooldowns[slot] > 0) return;
  if(slot===3&&room.superActiveUntil>now)return;
  if(slot===3){room.superActiveUntil=now+2800;room.superOwnerId=attacker.id;}
  attacker.cooldowns[slot] = skill.cooldown;
  if (skill.effect === "shield") {
    attacker.shieldUntil = now + 2600;
    io.to(room.code).emit("combat:fx", { attackerId: attacker.id, targetId: attacker.id, action: "shield", damage: 0, at: now });
    return;
  }
  if (skill.flight) {
    attacker.vy = Math.max(attacker.vy, 7);
    attacker.y = Math.max(attacker.y, 0.05);
  }
  if (skill.effect === "dash") {
    attacker.x = clamp(attacker.x + attacker.facing * 0.7, -4.4, 4.4);
  }
  const dx = Math.abs(attacker.x - target.x);
  const dz = Math.abs(attacker.z - target.z);
  const inRange = dx <= skill.range && dz <= 1.15;
  if (inRange) {
    applyDamage(room, attacker, target, skill.damage, "skill" + (slot + 1), now);
    if (skill.effect === "snare") target.slowUntil = now + 2200;
    if (skill.effect === "wave" || skill.effect === "quake" || skill.effect === "dash") {
      target.x = clamp(target.x + Math.sign(target.x - attacker.x || attacker.facing) * 0.48, -4.4, 4.4);
      target.vy = Math.max(target.vy, 1.25);
    }
  } else {
    io.to(room.code).emit("combat:fx", {
      attackerId: attacker.id, targetId: target.id,
      action: "miss-skill" + (slot + 1), damage: 0, at: now
    });
  }
}

function tickRoom(room, dt, now = Date.now()) {
  if (room.status !== "playing" || room.players.size !== 2) return;
  const players = [...room.players.values()];
  const [first, second] = players;
  const elapsed = Math.max(0, (now - room.startedAt) / 1000);

  for (const player of players) {
    const character = getCharacter(player.characterId);
    const down = player.downUntil > now;
    const winding = player.slamWindupUntil > 0;
    const slowFactor = player.slowUntil > now ? 0.55 : 1;
    const movement = down || winding ? 0 : character.speed * dt * slowFactor;
    const ix = down || winding ? 0 : clamp(player.input.x, -1, 1);
    const iz = down || winding ? 0 : clamp(player.input.z, -1, 1);
    const magnitude = Math.hypot(ix, iz) || 1;
    player.x = clamp(player.x + (ix / magnitude) * movement, -4.4, 4.4);
    player.z = clamp(player.z + (iz / magnitude) * movement * 0.48, -0.85, 0.85);
    if (Math.abs(ix) > 0.05) player.facing = Math.sign(ix);

    if (down) { player.y = 0; player.vy = 0; }
    else {
      if (player.input.jump && !winding) {
        if (player.y <= 0.001) player.vy = 7.2;
        else if (player.y > 0.06 && player.slamCharges > 0) {
          player.slamCharges -= 1;
          player.slamWindupUntil = now + 360;
          player.y = Math.max(player.y, 0.24);
          player.vy = 0;
        }
      }
      if (player.slamWindupUntil && now >= player.slamWindupUntil) {
        player.slamWindupUntil = 0;player.y = 0;player.vy = 0;
        const target = player === first ? second : first;
        if (target.hp > 0 && target.downUntil <= now) {
          applyDamage(room, player, target, 95, "slam", now);
          target.downUntil = now + 2100;
          target.headWobbleUntil = now + 1500;
          target.y = 0;target.vy = 0;
        } else {
          io.to(room.code).emit("combat:fx", {
            attackerId:player.id,targetId:target.id,action:"slam",damage:0,
            targetHp:target.hp,attackerSlamCharges:player.slamCharges,at:now
          });
        }
      }
      player.y = Math.max(0, player.y + player.vy * dt);
      player.vy = player.y <= 0 ? 0 : player.vy - 15.5 * dt;
    }

    for (let slot = 0; slot < 4; slot += 1) {
      player.cooldowns[slot] = Math.max(0, player.cooldowns[slot] - dt);
    }
    player.input.jump = false;
    player.input.heal = player.input.heal === true;
  }

  for (const attacker of players) {
    const target = attacker === first ? second : first;
    const dx = Math.abs(attacker.x - target.x);
    const dz = Math.abs(attacker.z - target.z);
    if (attacker.downUntil <= now && target.downUntil <= now && attacker.input.attack && now - attacker.nextAttackAt >= 430) {
      attacker.nextAttackAt = now;
      if (dx < (getCharacter(attacker.characterId).basicRange || 1.55) && dz < 1.05 && Math.abs(attacker.y - target.y) < 1.4) {
        applyDamage(room, attacker, target, getCharacter(attacker.characterId).damage, "basic", now);
      } else {
        io.to(room.code).emit("combat:fx", { attackerId: attacker.id, targetId: target.id, action: "swing", damage: 0, at: now });
      }
    }
    if (attacker.downUntil <= now && attacker.input.skill >= 0 && attacker.input.skill < 4) {
      performSkill(room, attacker, target, attacker.input.skill, now);
      attacker.input.skill = -1;
    }
    if (attacker.downUntil <= now && attacker.input.heal) {
      if (attacker.healCharges > 0 && now >= attacker.nextHealAt) {
        attacker.healCharges -= 1;
        attacker.nextHealAt = now + 35000;
        const healed = Math.min(220, attacker.maxHp - attacker.hp);
        attacker.hp += healed;
        io.to(room.code).emit("combat:fx", { attackerId: attacker.id, targetId: attacker.id, action: "heal", damage: -healed, at: now });
      }
      attacker.input.heal = false;
    }
  }

  const defeated = players.find((player) => player.hp <= 0);
  if (defeated) {
    finishMatch(room, players.find((player) => player.id !== defeated.id), "knockout");
    return;
  }
  if (elapsed >= MATCH_SECONDS) {
    const winner = first.hp === second.hp ? null : first.hp > second.hp ? first : second;
    finishMatch(room, winner, "time");
    return;
  }
  if (now - lastStateAt >= STATE_MS) {
    sendRoomState(room, now);
    lastStateAt = now;
  }
}

io.on("connection", (socket) => {
  socket.on("room:create", (data = {}) => {
    if (socket.data.roomCode) leaveRoom(socket);
    const code = createRoomCode(rooms);
    const room = { code, status: "waiting", players: new Map(), createdAt: Date.now(), startedAt: 0, superActiveUntil:0, superOwnerId:null };
    room.players.set(socket.id, makePlayer(socket, data, 0));
    rooms.set(code, room);
    socket.data.roomCode = code;
    socket.join(code);
    socket.emit("room:created", { code });
    sendRoomState(room);
  });

  socket.on("room:join", (data = {}) => {
    const code = String(data.code ?? "").replace(/\D/g, "").slice(0, 6);
    const room = rooms.get(code);
    if (!/^\d{6}$/.test(code) || !room) {
      socket.emit("room:error", { message: "Room code not found." });
      return;
    }
    if (room.status !== "waiting" || room.players.size >= 2) {
      socket.emit("room:error", { message: "This room is full or the match has started." });
      return;
    }
    if (socket.data.roomCode) leaveRoom(socket);
    room.players.set(socket.id, makePlayer(socket, data, 1));
    room.status = "playing";
    room.startedAt = Date.now();
    socket.data.roomCode = code;
    socket.join(code);
    socket.emit("room:joined", { code });
    io.to(code).emit("match:start", { code, seconds: MATCH_SECONDS });
    sendRoomState(room);
  });

  socket.on("game:input", (data = {}) => {
    const now = Date.now();
    if (now - (socket.data.lastInputAt ?? 0) < 16) return;
    socket.data.lastInputAt = now;
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    const player = room?.players.get(socket.id);
    if (!room || room.status !== "playing" || !player) return;
    player.input = {
      x: clamp(Number(data.x) || 0, -1, 1),
      z: clamp(Number(data.z) || 0, -1, 1),
      jump: data.jump === true,
      attack: data.attack === true,
      skill: Number.isInteger(data.skill) && data.skill >= 0 && data.skill < 4 ? data.skill : -1,
      guard: data.guard === true,
      heal: data.heal === true
    };
  });

  socket.on("game:emote",(data={})=>{
    const code=socket.data.roomCode;
    const room=rooms.get(code);
    const player=room?.players.get(socket.id);
    const allowed=["😎","😂","👏","⚡","🔥","😈","💪"];
    const emoji=String(data.emoji||"");
    const now=Date.now();
    if(!room||room.status!=="playing"||!player||!allowed.includes(emoji))return;
    if(now-(socket.data.lastEmoteAt||0)<850)return;
    socket.data.lastEmoteAt=now;
    socket.to(code).emit("game:emote",{playerId:socket.id,emoji});
  });
  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

function leaveRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  socket.data.roomCode = null;
  const room = rooms.get(code);
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(code);
  if (room.players.size === 0) {
    rooms.delete(code);
    return;
  }
  if (room.status === "playing") {
    room.status = "waiting";
    room.startedAt = 0;
    io.to(code).emit("room:error", { message: "The other player disconnected." });
  }
  sendRoomState(room);
}

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) tickRoom(room, TICK_MS / 1000, now);
}, TICK_MS);

const port = Number(process.env.PORT) || 3000;
httpServer.listen(port, "0.0.0.0", () => {
  console.log("Legend Wars server listening on port " + port);
});

export { app, rooms, tickRoom, publicRoom, applyDamage };
