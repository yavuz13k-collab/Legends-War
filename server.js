import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { CHARACTERS, clamp, createRoomCode, getCharacter, sanitizeName } from "./shared.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: process.env.CORS_ORIGIN?.split(",") ?? true },
  pingInterval: 25000,
  pingTimeout: 20000
});

app.use(express.static(__dirname, { extensions: ["html"] }));
app.get("/health", (_req, res) => res.json({ ok: true, game: "Legend Wars" }));

const rooms = new Map();
const TICK_MS = 33;

function makePlayer(socket, data = {}, index = 0) {
  const character = getCharacter(data.characterId);
  return {
    id: socket.id,
    name: sanitizeName(data.name),
    characterId: character.id,
    x: index === 0 ? -2.1 : 2.1,
    z: index === 0 ? 0 : 0.2,
    hp: character.hp,
    maxHp: character.hp,
    input: { x: 0, z: 0, attack: false, special: false },
    attackCooldown: 0,
    specialCooldown: 0,
    shieldUntil: 0,
    slowUntil: 0,
    facing: index === 0 ? 1 : -1
  };
}

function publicRoom(room) {
  return {
    code: room.code,
    status: room.status,
    players: [...room.players.values()].map((player) => ({
      id: player.id,
      name: player.name,
      characterId: player.characterId,
      x: player.x,
      z: player.z,
      hp: player.hp,
      maxHp: player.maxHp,
      shield: player.shieldUntil > Date.now()
    }))
  };
}

function sendRoomState(room) {
  io.to(room.code).emit("room:state", publicRoom(room));
}

function finishMatch(room, winner) {
  if (room.status !== "playing") return;
  room.status = "finished";
  io.to(room.code).emit("match:end", {
    winnerId: winner?.id ?? null,
    winnerName: winner?.name ?? "Berabere",
    code: room.code
  });
  sendRoomState(room);
  setTimeout(() => {
    if (rooms.get(room.code) === room) rooms.delete(room.code);
  }, 12000).unref?.();
}

function hitTarget(attacker, target, damage, now) {
  const actualDamage = target.shieldUntil > now ? Math.ceil(damage * 0.35) : damage;
  target.hp = Math.max(0, target.hp - actualDamage);
}

function tickRoom(room, dt) {
  if (room.status !== "playing" || room.players.size !== 2) return;
  const players = [...room.players.values()];
  const now = Date.now();

  for (const player of players) {
    const character = getCharacter(player.characterId);
    const slowFactor = player.slowUntil > now ? 0.48 : 1;
    const movement = character.speed * dt * slowFactor;
    const ix = clamp(player.input.x, -1, 1);
    const iz = clamp(player.input.z, -1, 1);
    const magnitude = Math.hypot(ix, iz) || 1;
    player.x = clamp(player.x + (ix / magnitude) * movement, -4.25, 4.25);
    player.z = clamp(player.z + (iz / magnitude) * movement, -2.2, 2.2);
    if (Math.abs(ix) > 0.05) player.facing = Math.sign(ix);
    player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    player.specialCooldown = Math.max(0, player.specialCooldown - dt);
  }

  for (const attacker of players) {
    const target = players.find((candidate) => candidate.id !== attacker.id);
    const character = getCharacter(attacker.characterId);
    const distance = Math.hypot(attacker.x - target.x, attacker.z - target.z);

    if (attacker.input.attack && attacker.attackCooldown <= 0) {
      attacker.attackCooldown = 0.55;
      if (distance < 1.48) hitTarget(attacker, target, character.damage, now);
    }

    if (attacker.input.special && attacker.specialCooldown <= 0) {
      attacker.specialCooldown = 5.5;
      if (character.id === "brik") {
        attacker.shieldUntil = now + 2300;
      } else if (character.id === "moss") {
        if (distance < 2.7) {
          hitTarget(attacker, target, character.specialDamage, now);
          target.slowUntil = now + 1800;
        }
      } else if (distance < 3.1) {
        hitTarget(attacker, target, character.specialDamage, now);
        if (character.id === "mizu" || character.id === "zeph") {
          const dx = target.x - attacker.x;
          const dz = target.z - attacker.z;
          const length = Math.hypot(dx, dz) || 1;
          target.x = clamp(target.x + (dx / length) * 0.65, -4.25, 4.25);
          target.z = clamp(target.z + (dz / length) * 0.4, -2.2, 2.2);
        }
      }
    }
    attacker.input.attack = false;
    attacker.input.special = false;
  }

  const defeated = players.find((player) => player.hp <= 0);
  if (defeated) {
    finishMatch(room, players.find((player) => player.id !== defeated.id));
    return;
  }
  sendRoomState(room);
}

io.on("connection", (socket) => {
  socket.on("room:create", (data = {}) => {
    const code = createRoomCode(rooms);
    const room = {
      code,
      status: "waiting",
      players: new Map(),
      createdAt: Date.now()
    };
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
      socket.emit("room:error", { message: "Bu oda kodu bulunamadı." });
      return;
    }
    if (room.status !== "waiting" || room.players.size >= 2) {
      socket.emit("room:error", { message: "Bu oda dolu veya maç başlamış." });
      return;
    }
    room.players.set(socket.id, makePlayer(socket, data, 1));
    room.status = "playing";
    socket.data.roomCode = code;
    socket.join(code);
    socket.emit("room:joined", { code });
    sendRoomState(room);
  });

  socket.on("game:input", (data = {}) => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    const player = room?.players.get(socket.id);
    if (!room || room.status !== "playing" || !player) return;
    player.input = {
      x: clamp(Number(data.x) || 0, -1, 1),
      z: clamp(Number(data.z) || 0, -1, 1),
      attack: player.input.attack || data.attack === true,
      special: player.input.special || data.special === true
    };
  });

  socket.on("room:leave", () => {
    leaveRoom(socket);
  });

  socket.on("disconnect", () => {
    leaveRoom(socket);
  });
});

function leaveRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  socket.data.roomCode = null;
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(code);
  if (room.players.size === 0) {
    rooms.delete(code);
    return;
  }
  room.status = "waiting";
  io.to(code).emit("room:error", { message: "Diğer oyuncunun bağlantısı kesildi." });
  sendRoomState(room);
}

setInterval(() => {
  for (const room of rooms.values()) tickRoom(room, TICK_MS / 1000);
}, TICK_MS);

const port = Number(process.env.PORT) || 3000;
httpServer.listen(port, "0.0.0.0", () => {
  console.log(`Legend Wars server listening on port ${port}`);
});

export { app, rooms, tickRoom };
