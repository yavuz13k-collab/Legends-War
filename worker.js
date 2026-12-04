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
      return secureResponse(Response.json({
        ok: true,
        game: "Legend Wars",
        runtime: "Cloudflare Workers + Durable Objects",
        websocket: "/ws"
      }));
    }

    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("Expected a WebSocket upgrade.", { status: 426 });
      }
      // Reject cross-site WebSocket hijacking while supporting the hosted game
      // and Capacitor's local Android WebView origin.
      const origin = request.headers.get("Origin");
      if (origin) {
        const configured = String(env.ALLOWED_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
        const allowed = new Set([url.origin, "https://legend-wars.yavuz-1-3k.workers.dev", "https://localhost", "capacitor://localhost", ...configured]);
        if (!allowed.has(origin)) return new Response("WebSocket origin not allowed.", { status: 403 });
      }
      const id = env.GAME_ROOMS.idFromName("legend-wars-global-rooms");
      return env.GAME_ROOMS.get(id).fetch(request);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    return secureResponse(assetResponse);
  }
};

function secureResponse(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https: wss:; font-src 'self' data:; media-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export class GameRooms extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rooms = new Map();
    this.sessions = new Map();
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS players (
        user_id TEXT PRIMARY KEY,
        auth_token_hash TEXT UNIQUE,
        username TEXT NOT NULL,
        avatar TEXT NOT NULL DEFAULT '⚔',
        country_code TEXT NOT NULL DEFAULT 'TR',
        trophies INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS players_username_ci ON players(lower(username));
      CREATE TABLE IF NOT EXISTS friend_requests (
        from_id TEXT NOT NULL,
        to_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY(from_id,to_id)
      );
      CREATE TABLE IF NOT EXISTS friendships (
        user_a TEXT NOT NULL,
        user_b TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY(user_a,user_b)
      );
      CREATE TABLE IF NOT EXISTS blocks (
        blocker_id TEXT NOT NULL,
        blocked_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY(blocker_id,blocked_id)
      );
      CREATE TABLE IF NOT EXISTS clans (
        clan_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        tag TEXT NOT NULL UNIQUE,
        leader_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS clans_name_ci ON clans(lower(name));
      CREATE TABLE IF NOT EXISTS clan_members (
        clan_id TEXT NOT NULL,
        user_id TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL DEFAULT 'member',
        joined_at INTEGER NOT NULL,
        PRIMARY KEY(clan_id,user_id)
      );
      CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
        scope TEXT NOT NULL,
        refresh_slot INTEGER NOT NULL,
        payload TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY(scope, refresh_slot)
      );
`);

    const playerColumns = this.ctx.storage.sql.exec("PRAGMA table_info(players)").toArray();
    if (!playerColumns.some(column => column.name === "country_code")) this.ctx.storage.sql.exec("ALTER TABLE players ADD COLUMN country_code TEXT NOT NULL DEFAULT 'TR'");
    if (!playerColumns.some(column => column.name === "trophies")) this.ctx.storage.sql.exec("ALTER TABLE players ADD COLUMN trophies INTEGER NOT NULL DEFAULT 0");
    if (!playerColumns.some(column => column.name === "auth_token_hash")) {
      this.ctx.storage.sql.exec("ALTER TABLE players ADD COLUMN auth_token_hash TEXT");
    }
    this.ctx.storage.sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS players_auth_token_hash ON players(auth_token_hash)");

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
    const elapsed = room.startedAt
      ? Math.max(0, (now - room.startedAt) / 1000)
      : 0;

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
        healCharges: player.healCharges,
        slamCharges: player.slamCharges,
        downRemaining: Math.max(0,player.downUntil-now),
        headWobbleRemaining: Math.max(0,player.headWobbleUntil-now),
        guarding: player.input.guard,
        shield: player.shieldUntil > now
      }))
    };
  }

  sendRoomState(room, now = Date.now()) {
    this.broadcast(room, "room:state", this.publicRoom(room, now));
  }

  makePlayer(id, data = {}, index = 0, userId = null) {
    const character = getCharacter(data.characterId);
    return {
      id,
      userId,
      name: sanitizeName(data.name),
      characterId: character.id,
      x: index === 0 ? -2.45 : 2.45,
      z: 0,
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

  findSession(ws) {
    let session = this.sessions.get(ws) || ws.deserializeAttachment();
    if (!session) session = { id: crypto.randomUUID(), roomCode: null };
    this.sessions.set(ws, session);
    return session;
  }

  async webSocketMessage(ws, message) {
    let packet;
    try {
      const raw = typeof message === "string"
        ? message
        : new TextDecoder().decode(message);
      if (raw.length > 12000) {
        this.send(ws, "room:error", { message: "Mesaj boyutu sınırı aşıldı." });
        ws.close(1009, "Message too large");
        return;
      }
      packet = JSON.parse(raw);
      if (!packet || typeof packet !== "object" || Array.isArray(packet) ||
          typeof packet.event !== "string" || packet.event.length > 48 ||
          !packet.data || typeof packet.data !== "object" || Array.isArray(packet.data)) {
        this.send(ws, "room:error", { message: "Geçersiz mesaj biçimi." });
        return;
      }
    } catch {
      this.send(ws, "room:error", { message: "Invalid message." });
      return;
    }

    const session = this.findSession(ws);
    const now = Date.now();
    session.messageWindow = session.messageWindow && now - session.messageWindow.startedAt < 1000
      ? session.messageWindow
      : { startedAt: now, count: 0 };
    session.messageWindow.count += 1;
    if (session.messageWindow.count > 35) {
      this.send(ws, "room:error", { message: "Çok hızlı işlem yapıyorsun. Biraz bekle." });
      ws.close(1008, "Rate limit");
      return;
    }
    ws.serializeAttachment(session);
    const data = packet?.data && typeof packet.data === "object" ? packet.data : {};

    const socialEvents = new Set(["profile:register","profile:heartbeat","friends:list","friends:search","friends:request","friends:respond","friends:remove","friends:block","friends:invite","leaderboard:get","clans:get","clans:search","clans:create","clans:join","clans:leave"]);
    if (socialEvents.has(packet.event)) {
      await this.handleSocialEvent(ws, session, packet.event, data);
      return;
    }

    if (packet.event === "match:quick") {
      this.leaveRoom(ws);
      let room=[...this.rooms.values()].filter(item=>item.status==="waiting"&&item.players.size===1&&Date.now()-item.createdAt<90000).sort((a,b)=>a.createdAt-b.createdAt)[0];
      if(room){
        const player=this.makePlayer(session.id,data,1,session.userId||null);
        room.players.set(player.id,player);room.sockets.set(player.id,ws);room.status="playing";room.startedAt=Date.now();room.lastTick=room.startedAt;
        session.roomCode=room.code;
        this.send(ws,"room:joined",{code:room.code,quick:true});
        this.broadcast(room,"match:start",{code:room.code,seconds:MATCH_SECONDS,quick:true});
        this.persistRoom(room);this.sendRoomState(room);
      }else{
        const code=createRoomCode(this.rooms,()=>{
          const random=new Uint32Array(1);crypto.getRandomValues(random);return random[0]/4294967296;
        });
        room={code,status:"waiting",createdAt:Date.now(),startedAt:0,lastTick:Date.now(),lastStateAt:0,players:new Map(),sockets:new Map()};
        const player=this.makePlayer(session.id,data,0,session.userId||null);
        room.players.set(player.id,player);room.sockets.set(player.id,ws);this.rooms.set(code,room);
        session.roomCode=code;this.send(ws,"room:created",{code,quick:true});this.persistRoom(room);this.sendRoomState(room);
      }
      return;
    }

    if (packet.event === "room:create") {
      this.leaveRoom(ws);
      const code = createRoomCode(this.rooms, () => {
        const random = new Uint32Array(1);
        crypto.getRandomValues(random);
        return random[0] / 4294967296;
      });
      const room = {
        code,
        status: "waiting",
        createdAt: Date.now(),
        startedAt: 0,
        lastTick: Date.now(),
        lastStateAt: 0,
        players: new Map(),
        sockets: new Map()
      };
      const player = this.makePlayer(session.id, data, 0, session.userId||null);
      room.players.set(player.id, player);
      room.sockets.set(player.id, ws);
      this.rooms.set(code, room);
      session.roomCode = code;
      this.send(ws, "room:created", { code });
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
      if (room.status !== "waiting" || room.players.size >= 2) {
        this.send(ws, "room:error", { message: "This room is full or the match has started." });
        return;
      }

      const player = this.makePlayer(session.id, data, 1, session.userId||null);
      room.players.set(player.id, player);
      room.sockets.set(player.id, ws);
      room.status = "playing";
      room.startedAt = Date.now();
      room.lastTick = room.startedAt;
      session.roomCode = code;
      this.send(ws, "room:joined", { code });
      this.broadcast(room, "match:start", { code, seconds: MATCH_SECONDS });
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
      if (now - player.lastInputAt < 50) return;

      const rawX=Number(data.x),rawZ=Number(data.z);
      const validAxes=Number.isFinite(rawX)&&Number.isFinite(rawZ)&&Math.abs(rawX)<=1.25&&Math.abs(rawZ)<=1.25;
      if(!validAxes){
        session.invalidInputs=(session.invalidInputs||0)+1;
        ws.serializeAttachment(session);
        if(session.invalidInputs>=8){this.send(ws,"room:error",{message:"Geçersiz hareket verisi nedeniyle bağlantı kapatıldı."});ws.close(1008,"Invalid game input");}
        return;
      }
      player.lastInputAt = now;
      player.input = {
        x: clamp(rawX, -1, 1),
        z: clamp(rawZ, -1, 1),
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

  socialUserId(value) {
    const id=String(value||"");
    return /^[a-f0-9-]{36}$/i.test(id)?id:null;
  }

  socialReply(ws,event,data={}) { this.send(ws,event,data); }

  async handleSocialEvent(ws,session,event,data) {
    const now=Date.now();
    if(now-(session.lastSocialActionAt||0)<250 && event!=="friends:list") {
      this.socialReply(ws,"social:error",{message:"Biraz bekleyip tekrar dene."});return;
    }
    session.lastSocialActionAt=now;
    const sql=this.ctx.storage.sql;
    if(event==="profile:heartbeat") {
      const heartbeatId=this.socialUserId(session.userId);
      if(heartbeatId)sql.exec("UPDATE players SET last_seen=? WHERE user_id=?",now,heartbeatId);
      return;
    }
    if(event==="profile:register") {
      const token=String(data.token||"").toLowerCase();
      const username=sanitizeName(data.name).slice(0,16);
      const avatar=["⚔","🔥","❄","👑","☄","🐉","◈","✦","⬟","♜"].includes(data.avatar)?data.avatar:"⚔";
      const countryCode="TR";
      if(!/^[a-f0-9]{64}$/.test(token)||username.length<3){this.socialReply(ws,"social:error",{message:"Oyuncu profili geçersiz."});return;}
      try{
        const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
        const tokenHash=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,"0")).join("");
        let existing=sql.exec("SELECT user_id FROM players WHERE auth_token_hash=?",tokenHash).toArray()[0];
        let userId=existing?.user_id;
        if(userId)sql.exec("UPDATE players SET username=?,avatar=?,country_code=?,last_seen=? WHERE user_id=?",username,avatar,countryCode,now,userId);
        else{
          userId=crypto.randomUUID();
          sql.exec("INSERT INTO players(user_id,auth_token_hash,username,avatar,country_code,trophies,created_at,last_seen) VALUES(?,?,?,?,?,?,?,?)",userId,tokenHash,username,avatar,countryCode,0,now,now);
        }
        session.userId=userId;session.username=username;session.avatar=avatar;ws.serializeAttachment(session);
        this.socialReply(ws,"profile:ready",{userId,username,avatar});
        this.sendFriendList(ws,userId);this.sendMyClan(ws,userId);
      }catch(error){this.socialReply(ws,"social:error",{message:"Bu oyuncu adı kullanımda. Başka bir ad dene."});}
      return;
    }
    const userId=this.socialUserId(session.userId);
    if(!userId){this.socialReply(ws,"social:error",{message:"Önce oyuncu profilini sunucuya kaydet."});return;}
    sql.exec("UPDATE players SET last_seen=? WHERE user_id=?",now,userId);
    if(event==="friends:list"){this.sendFriendList(ws,userId);return;}
    if(event==="leaderboard:get"){
      const scope=data.scope==="world"?"world":"country";
      const slotMs=8*60*60*1000;
      const refreshSlot=Math.floor(now/slotMs);
      const refreshAt=(refreshSlot+1)*slotMs;
      const cached=sql.exec("SELECT payload,updated_at FROM leaderboard_snapshots WHERE scope=? AND refresh_slot=?",scope,refreshSlot).toArray()[0];
      let rows,updatedAt;
      if(cached){
        try{rows=JSON.parse(cached.payload);updatedAt=cached.updated_at;}
        catch{rows=null;}
      }
      if(!rows){
        rows=scope==="world"
          ?sql.exec("SELECT user_id AS id,username AS name,avatar,country_code AS countryCode,trophies FROM players ORDER BY trophies DESC,last_seen DESC LIMIT 50").toArray()
          :sql.exec("SELECT user_id AS id,username AS name,avatar,country_code AS countryCode,trophies FROM players WHERE country_code=? ORDER BY trophies DESC,last_seen DESC LIMIT 50","TR").toArray();
        updatedAt=now;
        sql.exec("INSERT OR REPLACE INTO leaderboard_snapshots(scope,refresh_slot,payload,updated_at) VALUES(?,?,?,?)",scope,refreshSlot,JSON.stringify(rows),updatedAt);
      }
      this.socialReply(ws,"leaderboard:result",{scope,players:rows,updatedAt,refreshAt,disclaimer:"Kupalar yalnızca maç sonucu sunucuda doğrulanan çevrimiçi maçlardan kazanılır. Sıralama günde 3 kez yenilenir."});return;
    }
    if(event==="friends:search"){
      const query=sanitizeName(data.query).slice(0,16);
      if(query.length<3){this.socialReply(ws,"friends:search:results",{players:[]});return;}
      const players=sql.exec(`SELECT p.user_id AS id,p.username AS name,p.avatar
        FROM players p WHERE lower(p.username) LIKE lower(?) AND p.user_id<>?
        AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker_id=? AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=?))
        ORDER BY p.last_seen DESC LIMIT 8`,query+"%",userId,userId,userId).toArray();
      this.socialReply(ws,"friends:search:results",{players});return;
    }
    if(event==="clans:get"){this.sendMyClan(ws,userId);return;}
    if(event==="clans:search"){
      const query=sanitizeName(data.query).slice(0,16).replace(/[\\%_]/g,"");if(query.length<2){this.socialReply(ws,"clans:search:results",{clans:[]});return;}
      const pattern="%"+query+"%";
      const clans=sql.exec("SELECT c.clan_id AS id,c.name,c.tag,COUNT(m.user_id) AS memberCount,COALESCE(SUM(p.trophies),0) AS trophies FROM clans c LEFT JOIN clan_members m ON m.clan_id=c.clan_id LEFT JOIN players p ON p.user_id=m.user_id WHERE lower(c.name) LIKE lower(?) OR lower(c.tag) LIKE lower(?) GROUP BY c.clan_id ORDER BY memberCount DESC,trophies DESC LIMIT 12",pattern,pattern).toArray();
      this.socialReply(ws,"clans:search:results",{clans});return;
    }
    if(event==="clans:create"){
      const name=sanitizeName(data.name).slice(0,16),tag=String(data.tag||"").normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4);
      if(sql.exec("SELECT clan_id FROM clan_members WHERE user_id=?",userId).toArray()[0]){this.socialReply(ws,"clans:error",{message:"Zaten bir klanın var."});return;}
      if(name.length<3||tag.length<2){this.socialReply(ws,"clans:error",{message:"Klan adı en az 3, etiket 2-4 karakter olmalı."});return;}
      try{const id=crypto.randomUUID();sql.exec("INSERT INTO clans(clan_id,name,tag,leader_id,created_at) VALUES(?,?,?,?,?)",id,name,tag,userId,now);sql.exec("INSERT INTO clan_members(clan_id,user_id,role,joined_at) VALUES(?,?,?,?)",id,userId,"leader",now);this.socialReply(ws,"clans:updated",{message:"Klan kuruldu."});this.sendMyClan(ws,userId);}
      catch(error){this.socialReply(ws,"clans:error",{message:"Bu klan adı veya etiketi kullanımda."});}return;
    }
    if(event==="clans:join"){
      const id=String(data.clanId||"").slice(0,36);if(!/^[a-f0-9-]{36}$/i.test(id)){this.socialReply(ws,"clans:error",{message:"Klan bulunamadı."});return;}
      if(sql.exec("SELECT clan_id FROM clan_members WHERE user_id=?",userId).toArray()[0]){this.socialReply(ws,"clans:error",{message:"Zaten bir klanın var."});return;}
      const exists=sql.exec("SELECT clan_id FROM clans WHERE clan_id=?",id).toArray()[0],count=sql.exec("SELECT COUNT(*) AS total FROM clan_members WHERE clan_id=?",id).toArray()[0]?.total||0;
      if(!exists||count>=25){this.socialReply(ws,"clans:error",{message:!exists?"Klan bulunamadı.":"Klan dolu."});return;}
      sql.exec("INSERT INTO clan_members(clan_id,user_id,role,joined_at) VALUES(?,?,?,?)",id,userId,"member",now);this.socialReply(ws,"clans:updated",{message:"Klana katıldın."});this.sendMyClan(ws,userId);return;
    }
    if(event==="clans:leave"){
      const member=sql.exec("SELECT clan_id,role FROM clan_members WHERE user_id=?",userId).toArray()[0];if(!member){this.socialReply(ws,"clans:error",{message:"Bir klana üye değilsin."});return;}
      if(member.role==="leader"){const next=sql.exec("SELECT user_id FROM clan_members WHERE clan_id=? AND user_id<>? ORDER BY joined_at ASC LIMIT 1",member.clan_id,userId).toArray()[0];if(next){sql.exec("UPDATE clan_members SET role='member' WHERE clan_id=? AND user_id=?",member.clan_id,userId);sql.exec("UPDATE clan_members SET role='leader' WHERE clan_id=? AND user_id=?",member.clan_id,next.user_id);sql.exec("UPDATE clans SET leader_id=? WHERE clan_id=?",next.user_id,member.clan_id);}else sql.exec("DELETE FROM clans WHERE clan_id=?",member.clan_id);}
      sql.exec("DELETE FROM clan_members WHERE user_id=?",userId);this.socialReply(ws,"clans:updated",{message:"Klandan ayrıldın."});this.sendMyClan(ws,userId);return;
    }
    if(event==="friends:invite"){
      const target=this.socialUserId(data.userId),code=String(data.code||"").replace(/\\D/g,"").slice(0,6),room=this.rooms.get(code);
      const friend=target?sql.exec("SELECT 1 AS yes FROM friendships WHERE (user_a=? AND user_b=?) OR (user_a=? AND user_b=?)",userId,target,target,userId).toArray()[0]:null;
      if(!target||target===userId||!friend||!/^\\d{6}$/.test(code)||!room||room.status!=="waiting"||!room.players.has(session.id)){this.socialReply(ws,"social:error",{message:"Davet için arkadaş olmanız ve açık özel oda kurman gerekiyor."});return;}
      const sender=sql.exec("SELECT username FROM players WHERE user_id=?",userId).toArray()[0];let delivered=false;
      for(const [targetSocket,targetSession] of this.sessions)if(targetSession.userId===target&&targetSocket.readyState===1){this.socialReply(targetSocket,"friends:invite:received",{fromName:sender?.username||"Arkadaşın",code});delivered=true;}
      this.socialReply(ws,"friends:invite:sent",{message:delivered?"Davet gönderildi.":"Arkadaşın şu anda çevrimiçi değil."});return;
    }
    const target=this.socialUserId(data.userId);
    if(!target||target===userId){this.socialReply(ws,"social:error",{message:"Oyuncu bulunamadı."});return;}
    const targetExists=sql.exec("SELECT user_id FROM players WHERE user_id=?",target).toArray()[0];
    if(!targetExists){this.socialReply(ws,"social:error",{message:"Oyuncu bulunamadı."});return;}
    const blocked=sql.exec("SELECT 1 AS yes FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)",userId,target,target,userId).toArray()[0];
    if(event==="friends:block"){
      sql.exec("INSERT OR IGNORE INTO blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)",userId,target,now);
      sql.exec("DELETE FROM friend_requests WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)",userId,target,target,userId);
      sql.exec("DELETE FROM friendships WHERE (user_a=? AND user_b=?) OR (user_a=? AND user_b=?)",userId,target,target,userId);
      this.socialReply(ws,"friends:updated",{ok:true});this.sendFriendList(ws,userId);return;
    }
    if(blocked){this.socialReply(ws,"social:error",{message:"Bu oyuncuyla etkileşim kurulamıyor."});return;}
    if(event==="friends:request"){
      const already=sql.exec("SELECT 1 AS yes FROM friendships WHERE (user_a=? AND user_b=?) OR (user_a=? AND user_b=?)",userId,target,target,userId).toArray()[0];
      if(already){this.socialReply(ws,"social:error",{message:"Bu oyuncu zaten arkadaşın."});return;}
      const reverse=sql.exec("SELECT 1 AS yes FROM friend_requests WHERE from_id=? AND to_id=?",target,userId).toArray()[0];
      if(reverse){sql.exec("DELETE FROM friend_requests WHERE from_id=? AND to_id=?",target,userId);sql.exec("INSERT OR IGNORE INTO friendships(user_a,user_b,created_at) VALUES(?,?,?)",userId,target,now);}
      else sql.exec("INSERT OR IGNORE INTO friend_requests(from_id,to_id,created_at) VALUES(?,?,?)",userId,target,now);
      this.socialReply(ws,"friends:updated",{ok:true,message:reverse?"Arkadaşlık kabul edildi.":"İstek gönderildi."});this.sendFriendList(ws,userId);return;
    }
    if(event==="friends:respond"){
      const accept=data.accept===true;
      const request=sql.exec("SELECT 1 AS yes FROM friend_requests WHERE from_id=? AND to_id=?",target,userId).toArray()[0];
      if(!request){this.socialReply(ws,"social:error",{message:"Bekleyen istek bulunamadı."});return;}
      sql.exec("DELETE FROM friend_requests WHERE from_id=? AND to_id=?",target,userId);
      if(accept)sql.exec("INSERT OR IGNORE INTO friendships(user_a,user_b,created_at) VALUES(?,?,?)",userId,target,now);
      this.socialReply(ws,"friends:updated",{ok:true,message:accept?"Arkadaşlık kabul edildi.":"İstek reddedildi."});this.sendFriendList(ws,userId);return;
    }
    if(event==="friends:remove"){
      sql.exec("DELETE FROM friendships WHERE (user_a=? AND user_b=?) OR (user_a=? AND user_b=?)",userId,target,target,userId);
      this.socialReply(ws,"friends:updated",{ok:true,message:"Arkadaş kaldırıldı."});this.sendFriendList(ws,userId);
    }
  }

  sendMyClan(ws,userId){
    const sql=this.ctx.storage.sql;
    const clan=sql.exec("SELECT c.clan_id AS id,c.name,c.tag,c.leader_id AS leaderId,COUNT(m.user_id) AS memberCount,COALESCE(SUM(p.trophies),0) AS trophies FROM clan_members mine JOIN clans c ON c.clan_id=mine.clan_id LEFT JOIN clan_members m ON m.clan_id=c.clan_id LEFT JOIN players p ON p.user_id=m.user_id WHERE mine.user_id=? GROUP BY c.clan_id",userId).toArray()[0]||null;
    if(!clan){this.socialReply(ws,"clans:mine",{clan:null,members:[]});return;}
    const members=sql.exec("SELECT p.user_id AS id,p.username AS name,p.avatar,p.trophies,m.role FROM clan_members m JOIN players p ON p.user_id=m.user_id WHERE m.clan_id=? ORDER BY CASE WHEN m.role='leader' THEN 0 ELSE 1 END,m.joined_at ASC",clan.id).toArray();
    this.socialReply(ws,"clans:mine",{clan,members});
  }
  sendFriendList(ws,userId) {
    const sql=this.ctx.storage.sql;
    const friends=sql.exec(`SELECT p.user_id AS id,p.username AS name,p.avatar,p.last_seen
      FROM friendships f JOIN players p ON p.user_id=CASE WHEN f.user_a=? THEN f.user_b ELSE f.user_a END
      WHERE f.user_a=? OR f.user_b=? ORDER BY p.username COLLATE NOCASE`,userId,userId,userId).toArray()
      .map(player=>({...player,online:Date.now()-player.last_seen<120000}));
    const incoming=sql.exec(`SELECT p.user_id AS id,p.username AS name,p.avatar
      FROM friend_requests r JOIN players p ON p.user_id=r.from_id WHERE r.to_id=? ORDER BY r.created_at DESC`,userId).toArray();
    const outgoing=sql.exec(`SELECT p.user_id AS id,p.username AS name,p.avatar
      FROM friend_requests r JOIN players p ON p.user_id=r.to_id WHERE r.from_id=? ORDER BY r.created_at DESC`,userId).toArray();
    this.socialReply(ws,"friends:list:result",{friends,incoming,outgoing});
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

    if (room.status === "playing") {
      room.status = "waiting";
      room.startedAt = 0;
      room.lastTick = Date.now();
      this.broadcast(room, "room:error", { message: "The other player disconnected." });
    }
    this.persistRoom(room);
    this.sendRoomState(room);
  }

  applyDamage(room, attacker, target, amount, action, now) {
    if (amount <= 0 || target.hp <= 0 || (target.downUntil||0)>now) return;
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
      attackerSlamCharges: Number.isFinite(attacker.slamCharges)?attacker.slamCharges:undefined,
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
    const finishedAt=Date.now();
    // Ranked trophies are awarded only from the authoritative server match result.
    for(const player of room.players.values()){
      if(!player.userId)continue;
      const delta=winner===null?2:winner?.id===player.id?8:-2;
      this.ctx.storage.sql.exec("UPDATE players SET trophies=MAX(0,trophies+?),last_seen=? WHERE user_id=?",delta,finishedAt,player.userId);
    }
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
    if (room.status !== "playing" || room.players.size !== 2) return;
    const players = [...room.players.values()];
    const [first, second] = players;
    const dt = clamp((now - room.lastTick) / 1000, 0, 0.1);
    room.lastTick = now;
    const elapsed = Math.max(0, (now - room.startedAt) / 1000);

    for (const player of players) {
      const character = getCharacter(player.characterId);
      const down = (player.downUntil||0) > now;
      const winding = (player.slamWindupUntil||0) > 0;
      const slowFactor = player.slowUntil > now ? 0.55 : 1;
      const ix = down || winding ? 0 : clamp(player.input.x, -1, 1);
      const iz = down || winding ? 0 : clamp(player.input.z, -1, 1);
      const magnitude = Math.hypot(ix, iz) || 1;
      const movement = character.speed * dt * slowFactor;
      player.x = clamp(player.x + (ix / magnitude) * movement, -4.4, 4.4);
      player.z = clamp(player.z + (iz / magnitude) * movement * 0.48, -0.85, 0.85);
      if (Math.abs(ix) > 0.05) player.facing = Math.sign(ix);

      if (down) {
        player.y = 0;player.vy = 0;
      } else {
        if (player.input.jump && !winding) {
          if (player.y <= 0.001) player.vy = 7.2;
          else if (player.y > 0.06 && player.slamCharges > 0) {
            player.slamCharges -= 1;
            player.slamWindupUntil = now + 360;
            player.y = Math.max(player.y,0.24);player.vy = 0;
          }
        }
        if (player.slamWindupUntil && now >= player.slamWindupUntil) {
          player.slamWindupUntil = 0;player.y = 0;player.vy = 0;
          const target = player === first ? second : first;
          if (target.hp > 0 && (target.downUntil||0) <= now) {
            this.applyDamage(room,player,target,95,"slam",now);
            target.downUntil = now + 2100;
            target.headWobbleUntil = now + 1500;
            target.y = 0;target.vy = 0;
          } else {
            this.broadcast(room,"combat:fx",{
              attackerId:player.id,targetId:target.id,action:"slam",damage:0,
              attackerSlamCharges:player.slamCharges,at:now
            });
          }
        }
        player.y = Math.max(0,player.y + player.vy * dt);
        player.vy = player.y <= 0 ? 0 : player.vy - 15.5 * dt;
      }
      for (let slot = 0; slot < 4; slot += 1) {
        player.cooldowns[slot] = Math.max(0, player.cooldowns[slot] - dt);
      }
      player.input.jump = false;
    }

    for (const attacker of players) {
      const target = attacker === first ? second : first;
      const dx = Math.abs(attacker.x - target.x);
      const dz = Math.abs(attacker.z - target.z);

      if ((attacker.downUntil||0)<=now && attacker.input.attack && now - attacker.nextAttackAt >= 430) {
        attacker.nextAttackAt = now;
        if (dx < (getCharacter(attacker.characterId).basicRange || 1.55) && dz < 1.05 && Math.abs(attacker.y - target.y) < 1.4) {
          this.applyDamage(room, attacker, target, getCharacter(attacker.characterId).damage, "basic", now);
        } else {
          this.broadcast(room, "combat:fx", {
            attackerId: attacker.id, targetId: target.id,
            action: "swing", damage: 0, at: now
          });
        }
      }

      if ((attacker.downUntil||0)<=now && attacker.input.skill >= 0 && attacker.input.skill < 4) {
        this.performSkill(room, attacker, target, attacker.input.skill, now);
        attacker.input.skill = -1;
      }

      if (attacker.input.heal) {
        if ((attacker.downUntil||0)<=now && attacker.healCharges > 0 && now >= attacker.nextHealAt) {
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

    const defeated = players.find((player) => player.hp <= 0);
    if (defeated) {
      this.finishMatch(room, players.find((player) => player.id !== defeated.id), "knockout");
      return;
    }
    if (elapsed >= MATCH_SECONDS) {
      const winner = first.hp === second.hp ? null : first.hp > second.hp ? first : second;
      this.finishMatch(room, winner, "time");
      return;
    }
    if (now - room.lastStateAt >= 66) {
      this.sendRoomState(room, now);
      room.lastStateAt = now;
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
