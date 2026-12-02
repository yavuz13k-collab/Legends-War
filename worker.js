import { DurableObject } from "cloudflare:workers";
import {
  MATCH_SECONDS,
  HEAL_CHARGES,
  clamp,
  createRoomCode,
  getCharacter,
  sanitizeName
} from "./shared.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        game: "Legend Wars",
        runtime: "Cloudflare Workers + Durable Objects",
        websocket: "/ws"
      });
    }

    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("Expected a WebSocket upgrade.", { status: 426 });
      }
      const id = env.GAME_ROOMS.idFromName("legend-wars-global-rooms");
      return env.GAME_ROOMS.get(id).fetch(request);
    }

    return env.ASSETS.fetch(request);
  }
};

export class GameRooms extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rooms = new Map();
    this.sessions = new Map();

    // Rebuild the in-memory room index after a hibernated object wakes up.
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment();
      if (!attachment) continue;
      this.sessions.set(ws, attachment);
      if (!attachment.roomCode || !attachment.player || !attachment.room) continue;

      let room = this.rooms.get(attachment.roomCode);
      if (!room) {
        room = this.restoreRoom(attachment.room);
        this.rooms.set(room.code, room);
      }
      room.players.set(attachment.player.id, attachment.player);
      room.sockets.set(attachment.player.id, ws);
    }
  }

  restoreRoom(meta) {
    return {
      code: meta.code,
      status: meta.status,
      hostId: meta.hostId || null,
      maxPlayers: meta.maxPlayers || 10,
      createdAt: meta.createdAt,
      startedAt: meta.startedAt,
      lastTick: meta.lastTick || Date.now(),
      lastStateAt: meta.lastStateAt || 0,
      players: new Map(),
      sockets: new Map()
    };
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);

    const session = {
      id: crypto.randomUUID(),
      roomCode: null
    };
    server.serializeAttachment(session);
    this.sessions.set(server, session);
    this.send(server, "connect", { id: session.id });

    return new Response(null, {
      status: 101,
      webSocket: client
    });
  }

  send(ws, event, data = {}) {
    if (!ws || ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify({ event, data }));
    } catch {
      // A disconnected player is removed by webSocketClose.
    }
  }

  broadcast(room, event, data = {}) {
    for (const ws of room.sockets.values()) this.send(ws, event, data);
  }

  persistRoom(room) {
    const meta = {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      maxPlayers: room.maxPlayers || 10,
      createdAt: room.createdAt,
      startedAt: room.startedAt,
      lastTick: room.lastTick,
      lastStateAt: room.lastStateAt
    };

    for (const [playerId, ws] of room.sockets) {
      const player = room.players.get(playerId);
      if (!player) continue;
      const attachment = {
        id: playerId,
        roomCode: room.code,
        player,
        room: meta
      };
      try {
        ws.serializeAttachment(attachment);
        this.sessions.set(ws, attachment);
      } catch {
        // Closed connections are removed by the WebSocket close handler.
      }
    }
  }

  publicRoom(room, now = Date.now()) {
    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      maxPlayers: room.maxPlayers || 10,
      remaining: null,
      players: [...room.players.values()].map((player) => ({
        id: player.id,
        name: player.name,
        characterId: player.characterId,
        x: player.x,
        z: player.z,
        y: player.y,
        hp: player.hp,
        maxHp: player.maxHp,
        alive: player.hp > 0,
        facing: player.facing,
        cooldowns: [...player.cooldowns],
        attackCooldown: Math.max(0, (player.nextAttackAt - now) / 1000),
        healCharges: player.healCharges,
        guarding: player.input.guard,
        shield: player.shieldUntil > now
      }))
    };
  }

  sendRoomState(room, now = Date.now()) {
    this.broadcast(room, "room:state", this.publicRoom(room, now));
  }

  makePlayer(id, data = {}, index = 0) {
    const character = getCharacter(data.characterId);
    const angle = (index / 10) * Math.PI * 2 - Math.PI / 2;
    return {
      id,
      name: sanitizeName(data.name),
      characterId: character.id,
      x: Math.cos(angle) * 3.55,
      z: Math.sin(angle) * 0.68,
      y: 0,
      vy: 0,
      hp: character.hp,
      maxHp: character.hp,
      input: {
        x: 0, z: 0, jump: false, attack: false,
        skill: -1, guard: false, heal: false
      },
      cooldowns: [0, 0, 0, 0],
      nextAttackAt: 0,
      nextHealAt: 0,
      healCharges: HEAL_CHARGES,
      shieldUntil: 0,
      slowUntil: 0,
      facing: Math.cos(angle) >= 0 ? -1 : 1,
      lastInputAt: 0
    };
  }

  findSession(ws) {
    let session = this.sessions.get(ws) || ws.deserializeAttachment();
    if (!session) session = { id: crypto.randomUUID(), roomCode: null };
    this.sessions.set(ws, session);
    return session;
  }


  async readAccount(username) {
    return await this.ctx.storage.get("account:" + username);
  }

  async writeAccount(account) {
    await this.ctx.storage.put("account:" + account.username, account);
  }

  sendAccountError(ws, message) {
    this.send(ws, "account:error", { message });
  }

  async accountSummary(account) {
    const friends = [];
    for (const username of account.friends || []) {
      const friend = await this.readAccount(username);
      if (friend) friends.push({ username: friend.username, displayName: friend.displayName });
    }
    const incoming = [];
    for (const username of account.incoming || []) {
      const requester = await this.readAccount(username);
      if (requester) incoming.push({ username: requester.username, displayName: requester.displayName });
    }
    return {
      username: account.username,
      displayName: account.displayName,
      friends,
      incoming,
      outgoing: account.outgoing || [],
      groupCode: account.groupCode || null,
      avatar: account.avatar || "◈",
      invites: (account.invites || []).map((invite) => ({ code: invite.code, name: invite.name, from: invite.from }))
    };
  }

  async issueAccountSession(ws, session, account) {
    const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode(...tokenBytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
    const now = Date.now();
    await this.ctx.storage.put("auth:" + token, {
      username: account.username,
      expiresAt: now + 90 * 24 * 60 * 60 * 1000
    });
    session.username = account.username;
    session.authToken = token;
    ws.serializeAttachment(session);
    this.sessions.set(ws, session);
    this.send(ws, "account:ready", {
      ...(await this.accountSummary(account)),
      authToken: token
    });
  }

  async hashAccountPassword(password, salt) {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const result = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 160000, hash: "SHA-256" },
      key,
      256
    );
    return btoa(String.fromCharCode(...new Uint8Array(result)));
  }

  async leaveAccountGroup(account) {
    if (!account?.groupCode) return;
    const code = account.groupCode;
    const group = await this.ctx.storage.get("group:" + code);
    account.groupCode = null;
    if (!group) {
      await this.writeAccount(account);
      return;
    }
    group.members = (group.members || []).filter((name) => name !== account.username);
    if (!group.members.length) {
      await this.ctx.storage.delete("group:" + code);
      await this.writeAccount(account);
      return;
    }
    if (group.owner === account.username) group.owner = group.members[0];
    await this.ctx.storage.put("group:" + code, group);
    await this.writeAccount(account);
    await this.broadcastGroupState(group);
  }

  async publicGroup(group) {
    const members = [];
    for (const username of group.members || []) {
      const account = await this.readAccount(username);
      if (!account) continue;
      const online = [...this.sessions.entries()].some(([, session]) => session.username === username);
      members.push({
        username,
        displayName: account.displayName,
        online,
        isOwner: group.owner === username
      });
    }
    return {
      code: group.code,
      name: group.name,
      owner: group.owner,
      members,
      maxMembers: 10
    };
  }

  async broadcastGroupState(group) {
    const state = await this.publicGroup(group);
    for (const username of group.members || []) {
      for (const [ws, session] of this.sessions) {
        if (session.username === username) this.send(ws, "group:state", state);
      }
    }
  }

  async joinAccountGroup(account, code) {
    const group = await this.ctx.storage.get("group:" + code);
    if (!group) throw new Error("Takım kodu bulunamadı.");
    if (group.members.length >= 10 && !group.members.includes(account.username)) {
      throw new Error("Takım dolu (en fazla 10 kişi).");
    }
    if (account.groupCode && account.groupCode !== code) await this.leaveAccountGroup(account);
    if (!group.members.includes(account.username)) group.members.push(account.username);
    account.groupCode = code;
    account.invites = (account.invites || []).filter((invite) => invite.code !== code);
    await this.ctx.storage.put("group:" + code, group);
    await this.writeAccount(account);
    await this.broadcastGroupState(group);
  }

  async handleSocialEvent(ws, session, event, data) {
    if (!["account:register","account:login","account:resume","account:logout","account:update",
      "friends:list","friends:add","friends:accept","friends:remove",
      "group:create","group:join","group:accept","group:invite","group:leave","group:rename","group:state"].includes(event)) {
      return false;
    }

    if (event === "account:register" || event === "account:login") {
      const now = Date.now();
      if (now - (session.lastAuthAt || 0) < 700) {
        this.sendAccountError(ws, "Bir saniye bekleyip tekrar dene.");
        return true;
      }
      session.lastAuthAt = now;
      const username = String(data.username || "").trim().toLowerCase();
      const password = String(data.password || "");
      if (!/^[a-z0-9_]{3,16}$/.test(username)) {
        this.sendAccountError(ws, "Kullanıcı adı 3-16 karakter olmalı; harf, sayı ve _ kullan.");
        return true;
      }
      if (password.length < 8 || password.length > 128) {
        this.sendAccountError(ws, "Şifre 8-128 karakter arasında olmalı.");
        return true;
      }

      if (event === "account:register") {
        if (await this.readAccount(username)) {
          this.sendAccountError(ws, "Bu kullanıcı adı alınmış.");
          return true;
        }
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const passwordHash = await this.hashAccountPassword(password, salt);
        const account = {
          username,
          displayName: sanitizeName(data.displayName || username),
          passwordSalt: btoa(String.fromCharCode(...salt)),
          passwordHash,
          friends: [],
          incoming: [],
          outgoing: [],
          invites: [],
          groupCode: null,
          avatar: "◈",
          createdAt: now
        };
        await this.writeAccount(account);
        await this.issueAccountSession(ws, session, account);
        return true;
      }

      const account = await this.readAccount(username);
      if (!account) {
        this.sendAccountError(ws, "Kullanıcı adı veya şifre hatalı.");
        return true;
      }
      const saltBytes = Uint8Array.from(atob(account.passwordSalt), (char) => char.charCodeAt(0));
      const candidate = await this.hashAccountPassword(password, saltBytes);
      let mismatch = candidate.length ^ account.passwordHash.length;
      for (let i = 0; i < Math.max(candidate.length, account.passwordHash.length); i += 1) {
        mismatch |= (candidate.charCodeAt(i) || 0) ^ (account.passwordHash.charCodeAt(i) || 0);
      }
      if (mismatch !== 0) {
        this.sendAccountError(ws, "Kullanıcı adı veya şifre hatalı.");
        return true;
      }
      await this.issueAccountSession(ws, session, account);
      return true;
    }

    if (event === "account:resume") {
      const token = String(data.token || "");
      if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) {
        this.sendAccountError(ws, "Oturum bulunamadı. Yeniden giriş yap.");
        return true;
      }
      const auth = await this.ctx.storage.get("auth:" + token);
      if (!auth || auth.expiresAt < Date.now()) {
        await this.ctx.storage.delete("auth:" + token);
        this.sendAccountError(ws, "Oturumun süresi dolmuş. Yeniden giriş yap.");
        return true;
      }
      const account = await this.readAccount(auth.username);
      if (!account) {
        this.sendAccountError(ws, "Hesap bulunamadı. Yeniden giriş yap.");
        return true;
      }
      await this.issueAccountSession(ws, session, account);
      return true;
    }

    if (event === "account:logout") {
      if (session.authToken) await this.ctx.storage.delete("auth:" + session.authToken);
      session.username = null;
      session.authToken = null;
      ws.serializeAttachment(session);
      this.sessions.set(ws, session);
      this.send(ws, "account:logged-out", {});
      return true;
    }

    if (!session.username) {
      this.send(ws, "account:error", { message: "Önce oyuncu hesabına giriş yap." });
      return true;
    }
    const account = await this.readAccount(session.username);
    if (!account) {
      this.sendAccountError(ws, "Hesap bulunamadı. Yeniden giriş yap.");
      return true;
    }

    if (event === "account:update") {
      account.displayName = sanitizeName(data.displayName || account.displayName);
      account.avatar = String(data.avatar || account.avatar).slice(0, 4);
      await this.writeAccount(account);
      this.send(ws, "account:ready", {
        ...(await this.accountSummary(account)),
        authToken: session.authToken
      });
      return true;
    }

    if (event === "friends:list") {
      this.send(ws, "friends:state", await this.accountSummary(account));
      return true;
    }

    if (event === "group:state") {
      const group = account.groupCode ? await this.ctx.storage.get("group:" + account.groupCode) : null;
      this.send(ws, "group:state", group ? await this.publicGroup(group) : null);
      return true;
    }

    if (event === "friends:add") {
      const targetName = String(data.username || "").trim().toLowerCase();
      if (!/^[a-z0-9_]{3,16}$/.test(targetName) || targetName === account.username) {
        this.send(ws, "friends:error", { message: "Geçerli bir oyuncu adı gir." });
        return true;
      }
      const target = await this.readAccount(targetName);
      if (!target) {
        this.send(ws, "friends:error", { message: "Bu oyuncu hesabı bulunamadı." });
        return true;
      }
      if ((account.friends || []).includes(targetName)) {
        this.send(ws, "friends:error", { message: "Bu oyuncu zaten arkadaşın." });
        return true;
      }
      if (!(account.outgoing || []).includes(targetName)) account.outgoing.push(targetName);
      if (!(target.incoming || []).includes(account.username)) target.incoming.push(account.username);
      await this.writeAccount(account);
      await this.writeAccount(target);
      this.send(ws, "friends:state", await this.accountSummary(account));
      for (const [targetSocket, targetSession] of this.sessions) {
        if (targetSession.username === targetName) this.send(targetSocket, "friends:request", {
          username: account.username, displayName: account.displayName
        });
      }
      return true;
    }

    if (event === "friends:accept") {
      const from = String(data.username || "").trim().toLowerCase();
      const requester = await this.readAccount(from);
      if (!requester || !(account.incoming || []).includes(from)) {
        this.send(ws, "friends:error", { message: "Bekleyen arkadaşlık isteği bulunamadı." });
        return true;
      }
      account.incoming = account.incoming.filter((name) => name !== from);
      requester.outgoing = (requester.outgoing || []).filter((name) => name !== account.username);
      account.friends = [...new Set([...(account.friends || []), from])];
      requester.friends = [...new Set([...(requester.friends || []), account.username])];
      await this.writeAccount(account);
      await this.writeAccount(requester);
      this.send(ws, "friends:state", await this.accountSummary(account));
      for (const [friendSocket, friendSession] of this.sessions) {
        if (friendSession.username === from) this.send(friendSocket, "friends:state", await this.accountSummary(requester));
      }
      return true;
    }

    if (event === "friends:remove") {
      const targetName = String(data.username || "").trim().toLowerCase();
      const target = await this.readAccount(targetName);
      account.friends = (account.friends || []).filter((name) => name !== targetName);
      if (target) {
        target.friends = (target.friends || []).filter((name) => name !== account.username);
        await this.writeAccount(target);
      }
      await this.writeAccount(account);
      this.send(ws, "friends:state", await this.accountSummary(account));
      return true;
    }

    if (event === "group:create") {
      if (account.groupCode) {
        this.send(ws, "group:error", { message: "Zaten bir takımdasın. Önce mevcut takımdan ayrıl." });
        return true;
      }
      const allGroups = await this.ctx.storage.list({ prefix: "group:" });
      const used = new Set([...allGroups.keys()].map((key) => String(key).slice(6)));
      const code = createRoomCode(used, () => {
        const random = new Uint32Array(1); crypto.getRandomValues(random);
        return random[0] / 4294967296;
      });
      const group = {
        code,
        name: sanitizeName(data.name || (account.displayName + " Takımı")).slice(0, 20),
        owner: account.username,
        members: [account.username],
        createdAt: Date.now()
      };
      account.groupCode = code;
      await this.ctx.storage.put("group:" + code, group);
      await this.writeAccount(account);
      this.send(ws, "group:state", await this.publicGroup(group));
      return true;
    }

    if (event === "group:join" || event === "group:accept") {
      const code = String(data.code || "").replace(/[^0-9]/g, "").slice(0, 6);
      if (code.length !== 6) {
        this.send(ws, "group:error", { message: "Altı haneli takım kodu gir." });
        return true;
      }
      if (event === "group:accept" && !(account.invites || []).some((invite) => invite.code === code)) {
        this.send(ws, "group:error", { message: "Bu takım için davetin yok." });
        return true;
      }
      try {
        await this.joinAccountGroup(account, code);
      } catch (error) {
        this.send(ws, "group:error", { message: error.message || "Takıma katılınamadı." });
      }
      return true;
    }

    if (event === "group:invite") {
      const targetName = String(data.username || "").trim().toLowerCase();
      const target = await this.readAccount(targetName);
      if (!target || !(account.friends || []).includes(targetName)) {
        this.send(ws, "group:error", { message: "Yalnızca arkadaşlarını takıma davet edebilirsin." });
        return true;
      }
      if (!account.groupCode) {
        this.send(ws, "group:error", { message: "Önce bir takım kur veya takıma katıl." });
        return true;
      }
      const group = await this.ctx.storage.get("group:" + account.groupCode);
      if (!group) {
        this.send(ws, "group:error", { message: "Takım bulunamadı." });
        return true;
      }
      target.invites = (target.invites || []).filter((invite) => invite.code !== group.code);
      target.invites.push({ code: group.code, name: group.name, from: account.username });
      await this.writeAccount(target);
      this.send(ws, "group:invite-sent", { username: targetName });
      for (const [targetSocket, targetSession] of this.sessions) {
        if (targetSession.username === targetName) this.send(targetSocket, "group:invite", {
          code: group.code, name: group.name, from: account.username
        });
      }
      return true;
    }

    if (event === "group:leave") {
      if (!account.groupCode) {
        this.send(ws, "group:error", { message: "Bir takımda değilsin." });
        return true;
      }
      await this.leaveAccountGroup(account);
      this.send(ws, "group:state", null);
      return true;
    }

    if (event === "group:rename") {
      const group = account.groupCode ? await this.ctx.storage.get("group:" + account.groupCode) : null;
      if (!group || group.owner !== account.username) {
        this.send(ws, "group:error", { message: "Takım adını yalnızca kurucu değiştirebilir." });
        return true;
      }
      group.name = sanitizeName(data.name || group.name).slice(0, 20);
      await this.ctx.storage.put("group:" + group.code, group);
      await this.broadcastGroupState(group);
      return true;
    }
    return true;
  }

  async webSocketMessage(ws, message) {
    let packet;
    try {
      const raw = typeof message === "string"
        ? message
        : new TextDecoder().decode(message);
      packet = JSON.parse(raw);
    } catch {
      this.send(ws, "room:error", { message: "Invalid message." });
      return;
    }

    const session = this.findSession(ws);
    const data = packet?.data && typeof packet.data === "object" ? packet.data : {};
    if (await this.handleSocialEvent(ws, session, packet?.event, data)) return;

    if (packet.event === "room:create") {
      this.leaveRoom(ws);
      const code = createRoomCode(this.rooms, () => {
        const random = new Uint32Array(1);
        crypto.getRandomValues(random);
        return random[0] / 4294967296;
      });
      const now = Date.now();
      const room = {
        code,
        status: "waiting",
        hostId: session.id,
        maxPlayers: 10,
        createdAt: now,
        startedAt: 0,
        lastTick: now,
        lastStateAt: 0,
        players: new Map(),
        sockets: new Map()
      };
      const player = this.makePlayer(session.id, data, 0);
      room.players.set(player.id, player);
      room.sockets.set(player.id, ws);
      this.rooms.set(code, room);
      session.roomCode = code;
      this.send(ws, "room:created", { code, maxPlayers: room.maxPlayers });
      this.persistRoom(room);
      this.sendRoomState(room);
      return;
    }

    if (packet.event === "room:join") {
      const code = String(data.code ?? "").replace(/\D/g, "").slice(0, 6);
      if (!/^\d{6}$/.test(code)) {
        this.send(ws, "room:error", { message: "Room code not found." });
        return;
      }
      if (session.roomCode) this.leaveRoom(ws);
      const room = this.rooms.get(code);
      if (!room) {
        this.send(ws, "room:error", { message: "Room code not found." });
        return;
      }
      if (room.status !== "waiting" || room.players.size >= (room.maxPlayers || 10)) {
        this.send(ws, "room:error", { message: "This room is full or the match has started." });
        return;
      }

      const player = this.makePlayer(session.id, data, room.players.size);
      room.players.set(player.id, player);
      room.sockets.set(player.id, ws);
      session.roomCode = code;
      this.send(ws, "room:joined", { code, maxPlayers: room.maxPlayers || 10 });
      this.persistRoom(room);
      this.sendRoomState(room);
      return;
    }

    if (packet.event === "room:start") {
      const room = this.rooms.get(session.roomCode);
      if (!room || room.status !== "waiting" || session.id !== room.hostId) {
        this.send(ws, "room:error", { message: "Only the room creator can start this match." });
        return;
      }
      if (room.players.size < 2) {
        this.send(ws, "room:error", { message: "At least 2 players are needed to start." });
        return;
      }
      room.status = "playing";
      room.startedAt = Date.now();
      room.lastTick = room.startedAt;
      room.lastStateAt = 0;
      this.broadcast(room, "match:start", {
        code: room.code,
        players: room.players.size,
        maxPlayers: room.maxPlayers || 10
      });
      this.persistRoom(room);
      this.sendRoomState(room);
      return;
    }

    if (packet.event === "game:emote") {
      const room = this.rooms.get(session.roomCode);
      const emoji = String(data.emoji || "");
      const allowed = ["😎","😂","👏","⚡","🔥","😈","💪"];
      const now = Date.now();
      if (!room || room.status !== "playing" || !allowed.includes(emoji) || now - (session.lastEmoteAt || 0) < 850) return;
      session.lastEmoteAt = now;
      ws.serializeAttachment(session);
      for (const [playerId, socket] of room.sockets) {
        if (playerId !== session.id) this.send(socket, "game:emote", { playerId: session.id, emoji });
      }
      return;
    }

    if (packet.event === "room:leave") {
      this.leaveRoom(ws);
      return;
    }

    if (packet.event === "game:input") {
      const room = this.rooms.get(session.roomCode);
      const player = room?.players.get(session.id);
      const now = Date.now();
      if (!room || room.status !== "playing" || !player) return;
      if (now - player.lastInputAt < 45) return;

      player.lastInputAt = now;
      player.input = {
        x: clamp(Number(data.x) || 0, -1, 1),
        z: clamp(Number(data.z) || 0, -1, 1),
        jump: data.jump === true,
        attack: data.attack === true,
        skill: Number.isInteger(data.skill) && data.skill >= 0 && data.skill < 4 ? data.skill : -1,
        guard: data.guard === true,
        heal: data.heal === true
      };
      this.tickRoom(room, now);
      this.persistRoom(room);
    }
  }

  leaveRoom(ws) {
    const session = this.findSession(ws);
    const code = session.roomCode;
    if (!code) return;

    session.roomCode = null;
    const room = this.rooms.get(code);
    if (!room) {
      ws.serializeAttachment(session);
      this.sessions.set(ws, session);
      return;
    }

    room.players.delete(session.id);
    room.sockets.delete(session.id);
    ws.serializeAttachment(session);
    this.sessions.set(ws, session);

    if (room.players.size === 0) {
      this.rooms.delete(code);
      return;
    }

    if (room.status === "waiting" && room.hostId === session.id) {
      room.hostId = room.players.keys().next().value || null;
    }
    if (room.status === "playing") {
      const alive = [...room.players.values()].filter((player) => player.hp > 0);
      if (alive.length <= 1) {
        this.finishMatch(room, alive[0] || null, "last-player");
        return;
      }
    }
    this.persistRoom(room);
    this.sendRoomState(room);
  }

  applyDamage(room, attacker, target, amount, action, now) {
    if (amount <= 0 || target.hp <= 0) return;
    let damage = amount;
    if (target.shieldUntil > now) damage = Math.ceil(damage * 0.35);
    if (target.input.guard) damage = Math.ceil(damage * 0.42);
    target.hp = Math.max(0, target.hp - damage);
    this.broadcast(room, "combat:fx", {
      attackerId: attacker.id,
      targetId: target.id,
      action,
      damage,
      targetHp: target.hp,
      at: now
    });
  }

  performSkill(room, attacker, target, slot, now) {
    const character = getCharacter(attacker.characterId);
    const skill = character.skills[slot];
    if (!skill || attacker.cooldowns[slot] > 0) return;
    attacker.cooldowns[slot] = skill.cooldown;

    if (skill.effect === "shield") {
      attacker.shieldUntil = now + 2600;
      this.broadcast(room, "combat:fx", {
        attackerId: attacker.id,
        targetId: attacker.id,
        action: "shield",
        damage: 0,
        at: now
      });
      return;
    }

    if (skill.flight) {
      attacker.vy = Math.max(attacker.vy, 7);
      attacker.y = Math.max(attacker.y, 0.05);
    }
    if (skill.effect === "dash") {
      attacker.x = clamp(attacker.x + attacker.facing * 0.7, -4.4, 4.4);
    }
    if (!target) {
      this.broadcast(room, "combat:fx", {
        attackerId: attacker.id,
        targetId: attacker.id,
        action: "skill" + (slot + 1),
        damage: 0,
        at: now
      });
      return;
    }

    const dx = Math.abs(attacker.x - target.x);
    const dz = Math.abs(attacker.z - target.z);
    if (dx <= skill.range && dz <= 1.15) {
      this.applyDamage(room, attacker, target, skill.damage, "skill" + (slot + 1), now);
      if (skill.effect === "snare") target.slowUntil = now + 2200;
      if (["wave", "quake", "dash"].includes(skill.effect)) {
        target.x = clamp(
          target.x + Math.sign(target.x - attacker.x || attacker.facing) * 0.48,
          -4.4,
          4.4
        );
        target.vy = Math.max(target.vy, 1.25);
      }
    } else {
      this.broadcast(room, "combat:fx", {
        attackerId: attacker.id,
        targetId: target.id,
        action: "miss-skill" + (slot + 1),
        damage: 0,
        at: now
      });
    }
  }

  finishMatch(room, winner, reason = "knockout") {
    if (room.status !== "playing") return;
    room.status = "finished";
    this.broadcast(room, "match:end", {
      winnerId: winner?.id ?? null,
      winnerName: winner?.name ?? "Draw",
      reason,
      code: room.code
    });
    this.sendRoomState(room);
    this.persistRoom(room);
  }

  tickRoom(room, now = Date.now()) {
    if (room.status !== "playing") return;
    const players = [...room.players.values()];
    const dt = clamp((now - room.lastTick) / 1000, 0, 0.1);
    room.lastTick = now;

    for (const player of players) {
      if (player.hp <= 0) continue;
      const character = getCharacter(player.characterId);
      const slowFactor = player.slowUntil > now ? 0.55 : 1;
      const movement = character.speed * dt * slowFactor;
      const ix = clamp(player.input.x, -1, 1);
      const iz = clamp(player.input.z, -1, 1);
      const magnitude = Math.hypot(ix, iz) || 1;
      player.x = clamp(player.x + (ix / magnitude) * movement, -4.4, 4.4);
      player.z = clamp(player.z + (iz / magnitude) * movement * 0.48, -0.85, 0.85);
      if (Math.abs(ix) > 0.05) player.facing = Math.sign(ix);
      if (player.input.jump && player.y <= 0.001) player.vy = 6.4;
      player.y = Math.max(0, player.y + player.vy * dt);
      player.vy = player.y <= 0 ? 0 : player.vy - 15.5 * dt;
      for (let slot = 0; slot < 4; slot += 1) {
        player.cooldowns[slot] = Math.max(0, player.cooldowns[slot] - dt);
      }
      player.input.jump = false;
    }

    for (const attacker of players) {
      if (attacker.hp <= 0) continue;
      const targets = players.filter((player) => player.id !== attacker.id && player.hp > 0)
        .sort((a, b) => Math.hypot(attacker.x - a.x, (attacker.z - a.z) * 1.65) -
          Math.hypot(attacker.x - b.x, (attacker.z - b.z) * 1.65));
      const target = targets[0] || null;
      const basicRange = getCharacter(attacker.characterId).basicRange || 1.55;
      if (attacker.input.attack && now - attacker.nextAttackAt >= 430) {
        attacker.nextAttackAt = now;
        if (target &&
          Math.abs(attacker.x - target.x) < basicRange &&
          Math.abs(attacker.z - target.z) < 1.05 &&
          Math.abs(attacker.y - target.y) < 1.4) {
          this.applyDamage(room, attacker, target, getCharacter(attacker.characterId).damage, "basic", now);
        } else if (target) {
          this.broadcast(room, "combat:fx", {
            attackerId: attacker.id, targetId: target.id,
            action: "swing", damage: 0, at: now
          });
        }
      }

      if (attacker.input.skill >= 0 && attacker.input.skill < 4) {
        this.performSkill(room, attacker, target, attacker.input.skill, now);
        attacker.input.skill = -1;
      }

      if (attacker.input.heal) {
        if (attacker.healCharges > 0 && now >= attacker.nextHealAt) {
          attacker.healCharges -= 1;
          attacker.nextHealAt = now + 35000;
          const healed = Math.min(220, attacker.maxHp - attacker.hp);
          attacker.hp += healed;
          this.broadcast(room, "combat:fx", {
            attackerId: attacker.id, targetId: attacker.id,
            action: "heal", damage: -healed, at: now
          });
        }
        attacker.input.heal = false;
      }
    }

    const alive = players.filter((player) => player.hp > 0);
    if (alive.length <= 1) {
      this.finishMatch(room, alive[0] || null, "last-player");
      return;
    }
    if (now - room.lastStateAt >= 66) {
      this.sendRoomState(room, now);
      room.lastStateAt = now;
      this.persistRoom(room);
    }
  }

  webSocketClose(ws) {
    this.leaveRoom(ws);
    this.sessions.delete(ws);
  }

  webSocketError(ws) {
    this.leaveRoom(ws);
    this.sessions.delete(ws);
  }
}
