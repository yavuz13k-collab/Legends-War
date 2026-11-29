import { CHARACTERS, MAPS, SKINS, MATCH_SECONDS, getCharacter, xpForLevel } from "./shared.js";

const $ = (id) => document.getElementById(id);
const canvas = $("game-canvas");
const ctx = canvas.getContext("2d", { alpha: false });
const PROFILE_KEY = "legend-wars-profile-v2";
const SETTINGS_KEY = "legend-wars-settings-v2";

const TEXT = {
  en: {
    splash_subtitle:"THE CURSED ARENA OPENS",splash_tagline:"BUILT TO FIGHT. BORN FROM THE ABYSS.",enter_arena:"ENTER THE ARENA",
    menu_kicker:"ENTER THE FORGOTTEN PIT",menu_desc:"Choose your machine-beast. Master its powers. Fight for the crown.",solo_play:"SOLO BATTLE",online_play:"ONLINE DUEL",season_label:"CURRENT SEASON",
    characters:"BEAST ARMORY",characters_desc:"Select your fighter",pass:"FORGE PASS",pass_desc:"Earn free season rewards",trophy_road:"TROPHY ROAD",trophy_desc:"Claim five milestone prizes",crates:"RELIC VAULT",crates_desc:"Open earned free crates",friends:"FRIENDS",friends_desc:"Find and challenge players",settings:"SETTINGS",settings_desc:"Graphics, effects and language",
    back:"BACK",profile_title:"YOUR PROFILE",display_name:"DISPLAY NAME",avatar:"PROFILE EMBLEM",profile_local_note:"This preview saves your profile on this browser only. Online account sync is not enabled yet.",save_profile:"SAVE PROFILE",
    online_kicker:"TWO FIGHTERS · ONE RING",online_title:"ONLINE DUEL",online_desc:"Create a private room and share its six-digit code with a friend.",room_code:"ROOM CODE",create_room:"CREATE ROOM",join_room:"JOIN ROOM",share_code:"SHARE THIS CODE",copy_code:"COPY CODE",
    armory_title:"BEAST ARMORY",pass_note:"Play matches to earn XP and unlock every reward. No paid track.",pass_progress:"SEASON PROGRESS",trophy_title:"TROPHY ROAD",crate_title:"CRATE VAULT",crate_note:"Crates are earned through matches and progress. No paid random rewards.",
    friends_note:"Friend search, requests, block and report tools need persistent online player accounts. They are not active in this preview yet.",friend_name:"FRIEND USERNAME",friends_coming:"ONLINE FRIENDS — COMING NEXT",
    language:"LANGUAGE",language_desc:"Interface language",graphics:"GRAPHICS QUALITY",graphics_desc:"Lower settings help older devices",effects:"EFFECT INTENSITY",effects_desc:"Keep at least basic hit feedback",low:"Low",medium:"Medium",high:"High",
    sound:"SOUND EFFECTS",sound_desc:"Original synthesized game sounds",music:"AMBIENT MUSIC",music_desc:"Quiet generated arena ambience",camera_shake:"CAMERA SHAKE",shake_desc:"Disable if motion feels uncomfortable",fullscreen:"TOGGLE FULLSCREEN",
    controls_title:"CONTROLS",move:"Move",depth:"Move through depth",jump:"Jump / fly",basic_attack:"Basic attack",skills:"Four unique skills",guard_heal:"Guard / heal",leave:"LEAVE",return_menu:"RETURN TO MENU",attack:"ATTACK",guard:"GUARD",heal:"HEAL",
    waiting:"Waiting for your opponent…",connected:"Connected to arena server.",not_connected:"Arena server is offline. The game is still available in solo mode.",invalid_code:"Enter a valid six-digit room code.",room_created:"Room created. Share the code with your friend.",time_up:"Time is up. The fighter with more health wins.",victory:"VICTORY",defeat:"DEFEAT",draw:"DRAW",reward_win:"You earned 110 XP, 25 shards and 20 trophies.",reward_loss:"You earned 45 XP. 10 XP was deducted from your current level progress.",profile_saved:"Profile saved on this browser.",crate_empty:"You do not have this crate yet.",crate_duplicate:"You already own every creature in this crate. Shards were added instead."
  },
  tr: {
    splash_subtitle:"LANETLİ ARENA AÇILIYOR",splash_tagline:"SAVAŞMAK İÇİN YARATILDI. UÇURUMDAN DOĞDU.",enter_arena:"ARENAYA GİR",
    menu_kicker:"UNUTULMUŞ ÇUKURA GİR",menu_desc:"Robot-canavarını seç. Güçlerini öğren. Taç için savaş.",solo_play:"TEK OYUNCULU",online_play:"ÇEVRİMİÇİ DÜELLO",season_label:"MEVCUT SEZON",
    characters:"YARATIK CEPhANELİĞİ",characters_desc:"Savaşçını seç",pass:"DEMİR YOLU",pass_desc:"Ücretsiz sezon ödüllerini kazan",trophy_road:"KUPA YOLU",trophy_desc:"Beş kilometre taşı ödülünü al",crates:"KASA ODASI",crates_desc:"Kazandığın kasaları aç",friends:"ARKADAŞLAR",friends_desc:"Oyuncuları bul ve düello yap",settings:"AYARLAR",settings_desc:"Grafik, efekt ve dil",
    back:"GERİ",profile_title:"PROFİLİN",display_name:"OYUNCU ADI",avatar:"PROFİL SİMGESİ",profile_local_note:"Bu önizleme profilini yalnızca bu tarayıcıya kaydeder. Çevrimiçi hesap eşitlemesi henüz etkin değil.",save_profile:"PROFİLİ KAYDET",
    online_kicker:"İKİ SAVAŞÇI · TEK RİNG",online_title:"ÇEVRİMİÇİ DÜELLO",online_desc:"Özel oda kur ve altı haneli kodu arkadaşınla paylaş.",room_code:"ODA KODU",create_room:"ODA OLUŞTUR",join_room:"ODAYA KATIL",share_code:"BU KODU PAYLAŞ",copy_code:"KODU KOPYALA",
    armory_title:"YARATIK CEPHANELİĞİ",pass_note:"XP kazanmak ve ödülleri açmak için maç yap. Ücretli yol yok.",pass_progress:"SEZON İLERLEMESİ",trophy_title:"KUPA YOLU",crate_title:"KASA ODASI",crate_note:"Kasalar maç ve ilerlemeyle kazanılır. Ücretli rastgele ödül yok.",
    friends_note:"Arkadaş arama, istek, engelleme ve bildirme için kalıcı çevrimiçi oyuncu hesapları gerekir. Bu önizlemede henüz aktif değil.",friend_name:"ARKADAŞ KULLANICI ADI",friends_coming:"ÇEVRİMİÇİ ARKADAŞLAR — YAKINDA",
    language:"DİL",language_desc:"Arayüz dili",graphics:"GRAFİK KALİTESİ",graphics_desc:"Düşük ayarlar eski cihazlara yardımcı olur",effects:"EFEKT YOĞUNLUĞU",effects_desc:"Temel vuruş geri bildirimi açık kalır",low:"Düşük",medium:"Orta",high:"Yüksek",
    sound:"SES EFEKTLERİ",sound_desc:"Özgün sentezlenmiş oyun sesleri",music:"ORTAM MÜZİĞİ",music_desc:"Hafif üretilen arena ambiyansı",camera_shake:"KAMERA SARSINTISI",shake_desc:"Rahatsız ederse kapat",fullscreen:"TAM EKRANI AÇ/KAPAT",
    controls_title:"KONTROLLER",move:"Hareket",depth:"Derinlikte ilerle",jump:"Zıpla / uç",basic_attack:"Normal saldırı",skills:"Dört özel güç",guard_heal:"Koru / iyileş",leave:"AYRIL",return_menu:"ANA MENÜYE DÖN",attack:"SALDIRI",guard:"KORUN",heal:"İYİLEŞ",
    waiting:"Rakibin bekleniyor…",connected:"Arena sunucusuna bağlandı.",not_connected:"Arena sunucusu çevrimdışı. Tek oyunculu mod açık.",invalid_code:"Altı haneli geçerli bir oda kodu gir.",room_created:"Oda oluşturuldu. Kodu arkadaşınla paylaş.",time_up:"Süre doldu. Daha çok canı kalan savaşçı kazandı.",victory:"KAZANDIN",defeat:"KAYBETTİN",draw:"BERABERE",reward_win:"110 XP, 25 kristal ve 20 kupa kazandın.",reward_loss:"45 XP kazandın. Mevcut seviye ilerlemenden 10 XP düşüldü.",profile_saved:"Profil bu tarayıcıya kaydedildi.",crate_empty:"Bu kasadan henüz yok.",crate_duplicate:"Bu kasadaki tüm yaratıklara sahipsin. Yerine kristal eklendi."
  },
  es: {enter_arena:"ENTRAR A LA ARENA",solo_play:"BATALLA EN SOLITARIO",online_play:"DUELO EN LÍNEA",back:"VOLVER",settings:"AJUSTES",characters:"CRIATURAS",attack:"ATACAR",guard:"DEFENDER",heal:"CURAR",return_menu:"VOLVER AL MENÚ",leave:"SALIR"},
  de: {enter_arena:"ARENA BETRETEN",solo_play:"SOLO-KAMPF",online_play:"ONLINE-DUELL",back:"ZURÜCK",settings:"EINSTELLUNGEN",characters:"KREATUREN",attack:"ANGRIFF",guard:"BLOCKEN",heal:"HEILEN",return_menu:"ZUM MENÜ",leave:"VERLASSEN"},
  fr: {enter_arena:"ENTRER DANS L'ARÈNE",solo_play:"COMBAT SOLO",online_play:"DUEL EN LIGNE",back:"RETOUR",settings:"PARAMÈTRES",characters:"CRÉATURES",attack:"ATTAQUER",guard:"GARDER",heal:"SOIGNER",return_menu:"MENU",leave:"QUITTER"}
};

const defaultProfile = () => ({
  name:"RiftRunner",avatar:"◈",level:1,xp:0,passXp:0,coins:0,gems:0,trophies:0,wins:0,losses:0,
  unlocked:["mizu"],selected:"mizu",selectedSkin:"classic",ownedSkins:["classic"],selectedMap:"reef",funMode:false,
  crates:{scrap:1,relic:0,cursed:0,void:0},
  passClaimed:[],trophyClaims:[],matches:0
});

function loadJson(key,fallback) {
  try { const value=JSON.parse(localStorage.getItem(key)||"null"); return value&&typeof value==="object"?value:fallback; }
  catch { return fallback; }
}
function loadProfile() {
  const fallback=defaultProfile();
  const value=loadJson(PROFILE_KEY,fallback);
  return {...fallback,...value,crates:{...fallback.crates,...(value.crates||{})},unlocked:Array.from(new Set(["mizu",...(Array.isArray(value.unlocked)?value.unlocked:[])])),ownedSkins:Array.from(new Set(["classic",...(Array.isArray(value.ownedSkins)?value.ownedSkins:[])])),selectedSkin:SKINS.some(s=>s.id===value.selectedSkin&&Array.isArray(value.ownedSkins)&&value.ownedSkins.includes(s.id))?value.selectedSkin:"classic",selectedMap:MAPS.some(m=>m.id===value.selectedMap)?value.selectedMap:"reef",funMode:value.funMode===true,gems:Math.max(0,Number(value.gems)||0)};
}
const profile=loadProfile();
const settings={graphics:"medium",effects:"medium",sound:true,music:false,shake:true,language:"tr",...loadJson(SETTINGS_KEY,{})};

const state={
  profile,settings,screen:"menu-screen",keys:new Set(),held:new Set(),stick:{x:0,z:0},pendingSkill:-1,pendingHeal:false,pendingJump:false,
  socket:null,roomCode:"",onlineRoom:null,mode:"solo",localGame:null,resultShown:false,lastFrame:performance.now(),
  cameraShake:0,hitStopUntil:0,vfx:[],floatingTexts:[],animations:Object.create(null),audio:null,ambient:null,lastNetworkSend:0,
  joystickPointer:null,buttonPointers:new Map(),renderPositions:Object.create(null),currentMap:MAPS[0],lastRender:0,onlineAttackCd:0,onlineSuperCharge:null,voiceCooldowns:Object.create(null)
};


class BrowserRoomSocket {
  constructor() {
    this.id = null;
    this.connected = false;
    this.handlers = new Map();
    this.pending = [];
    const endpoint = new URL("/ws", window.location.href);
    endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
    this.ws = new WebSocket(endpoint.href);
    this.ws.addEventListener("open", () => {
      this.connected = true;
      for (const packet of this.pending.splice(0)) this.ws.send(packet);
    });
    this.ws.addEventListener("message", (message) => {
      try {
        const packet = JSON.parse(message.data);
        if (packet.event === "connect") this.id = packet.data?.id || null;
        this.dispatch(packet.event, packet.data);
      } catch {
        this.dispatch("connect_error", new Error("Invalid arena server message."));
      }
    });
    this.ws.addEventListener("error", () => {
      this.dispatch("connect_error", new Error("Could not connect to the arena server."));
    });
    this.ws.addEventListener("close", () => {
      this.connected = false;
      this.dispatch("disconnect", "Connection closed");
    });
  }

  on(event, callback) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event).add(callback);
    return this;
  }

  dispatch(event, data) {
    for (const callback of this.handlers.get(event) || []) {
      try { callback(data); } catch (error) { console.error(error); }
    }
  }

  emit(event, data = {}) {
    const packet = JSON.stringify({ event, data });
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(packet);
    } else if (this.ws.readyState === WebSocket.CONNECTING && this.pending.length < 30) {
      this.pending.push(packet);
    }
  }
}

function t(key) {
  const base=TEXT[settings.language]||TEXT.en;
  return base[key]||TEXT.en[key]||key;
}
function applyLanguage() {
  document.documentElement.lang=settings.language;
  document.querySelectorAll("[data-i18n]").forEach((node)=>{ const key=node.dataset.i18n; const value=t(key); if(value) node.textContent=value; });
  document.title="Legend Wars";
}
function configureCanvasQuality() {
  const touch=window.matchMedia?.("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
  const compact=touch&&((navigator.hardwareConcurrency||4)<=4||Math.min(innerWidth,innerHeight)<430);
  const scale=settings.graphics==="low"?.68:compact?.76:settings.graphics==="medium"?.9:1;
  const width=Math.round(960*scale),height=Math.round(540*scale);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  ctx.setTransform(scale,0,0,scale,0,0);
  state.renderPositions=Object.create(null);
}
function saveSettings() {
  localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));
  document.body.classList.toggle("quality-low",settings.graphics==="low");
  document.body.classList.toggle("quality-high",settings.graphics==="high");
  document.body.classList.toggle("effects-low",settings.effects==="low");
  document.body.classList.toggle("effects-high",settings.effects==="high");
  applyLanguage();
}
function saveProfile() {
  try { localStorage.setItem(PROFILE_KEY,JSON.stringify(profile)); } catch {}
  updateProfileUI();
}
function xpNeeded() { return xpForLevel(profile.level); }
function updateProfileUI() {
  $("profile-name").textContent=profile.name;
  $("profile-avatar").textContent=profile.avatar;
  $("level-badge").textContent="LV "+profile.level;
  $("coin-count").textContent=profile.coins;
  $("trophy-count").textContent=profile.trophies;
  $("gem-count").textContent=profile.gems||0;
  $("home-level").textContent="SEVİYE "+profile.level;
  $("home-match-count").textContent=(profile.matches||0)+" MAÇ";
  $("home-xp-label").textContent=profile.xp+" / "+xpNeeded()+" XP";
  $("home-xp-progress").style.width=Math.min(100,profile.xp/xpNeeded()*100)+"%";
  const nextStep=TROPHY_STEPS.find(step=>profile.trophies<step.at);
  const nextTrophy=nextStep?.at||2500;
  const previous=TROPHY_STEPS.filter(step=>step.at<=profile.trophies).slice(-1)[0]?.at||0;
  $("home-trophy-count").textContent=profile.trophies;
  $("home-trophy-progress").style.width=Math.max(0,Math.min(100,(profile.trophies-previous)/(nextTrophy-previous)*100))+"%";
  $("home-trophy-next").textContent=nextStep?(nextTrophy-profile.trophies)+" kupa · "+nextStep.reward:"Tüm ana ödüller açıldı";
  const needed=xpNeeded();
  $("xp-fill").style.width=Math.min(100,profile.xp/needed*100)+"%";
  $("xp-label").textContent=profile.xp+" / "+needed+" XP";
  $("pass-xp-label").textContent=profile.passXp+" XP";
  $("pass-xp-fill").style.width=Math.min(100,profile.passXp/1500*100)+"%";
}
function selectedCharacter() {
  return profile.unlocked.includes(profile.selected)?getCharacter(profile.selected):getCharacter("mizu");
}
function getSkin(id=profile.selectedSkin) {
  return SKINS.find(skin=>skin.id===id)||SKINS[0];
}
function paletteFor(character,skinId=profile.selectedSkin) {
  const skin=getSkin(skinId);
  return {color:skin.color||character.color,accent:skin.accent||character.accent};
}
function fighterSvg(character,skinId="classic") {
  const palette=paletteFor(character,skinId);
  const color=palette.color,accent=palette.accent;
  const id="fighter-"+character.id+"-"+skinId;
  let gear="";
  if(character.shape==="abyss") gear='<path d="M83 143 Q48 150 34 186 Q21 181 31 164 Q47 137 79 130" fill="none" stroke="'+accent+'" stroke-width="7" stroke-linecap="round"/><path d="M105 97 Q129 106 137 123" fill="none" stroke="'+color+'" stroke-width="5" stroke-linecap="round"/>';
  else if(character.shape==="bastion") gear='<path d="M102 130 L128 117 L145 131 L143 157 L119 167 L105 151Z" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/>';
  else if(character.shape==="cinder") gear='<path d="M111 105 Q146 92 151 62 Q171 96 144 124Z" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/><path d="M131 108 Q152 98 156 80" fill="none" stroke="#fff0a5" stroke-width="3"/>';
  else if(character.shape==="thorn") gear='<path d="M82 130 Q49 121 43 94 Q66 99 82 116 M81 142 Q49 146 34 166" fill="none" stroke="'+accent+'" stroke-width="7" stroke-linecap="round"/>';
  else if(character.shape==="mantis") gear='<path d="M100 114 L138 82 L151 91 L126 130 M99 129 L132 149 L143 143" fill="none" stroke="'+accent+'" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>';
  else gear='<circle cx="139" cy="111" r="11" fill="none" stroke="'+accent+'" stroke-width="4"/><circle cx="145" cy="86" r="5" fill="'+color+'"/><circle cx="36" cy="132" r="5" fill="'+accent+'"/>';
  return '<svg class="fighter-svg" viewBox="0 0 180 230" role="img" aria-label="'+character.name+' faceless stick fighter"><defs><linearGradient id="'+id+'-body" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+accent+'"/><stop offset=".45" stop-color="'+color+'"/><stop offset="1" stop-color="#111b2b"/></linearGradient><radialGradient id="'+id+'-glow"><stop stop-color="'+color+'" stop-opacity=".5"/><stop offset="1" stop-color="'+color+'" stop-opacity="0"/></radialGradient></defs><ellipse cx="90" cy="211" rx="42" ry="9" fill="#000" opacity=".42"/><circle cx="90" cy="112" r="74" fill="url(#'+id+'-glow)"/>'+gear+'<g fill="none" stroke="#101722" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"><path d="M85 130 L70 163 L58 201 M95 130 L112 163 L125 201 M78 77 L60 103 L43 133 M102 77 L119 102 L139 124"/></g><g fill="none" stroke="url(#'+id+'-body)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><path d="M85 130 L70 163 L58 201 M95 130 L112 163 L125 201 M78 77 L60 103 L43 133 M102 77 L119 102 L139 124"/></g><path d="M90 63 L90 133" stroke="#111722" stroke-width="22" stroke-linecap="round"/><path d="M90 65 L90 128" stroke="url(#'+id+'-body)" stroke-width="14" stroke-linecap="round"/><path d="M82 79 L98 79 L105 110 L90 122 L75 110Z" fill="'+color+'" stroke="'+accent+'" stroke-width="2"/><circle cx="43" cy="133" r="7" fill="'+accent+'"/><circle cx="139" cy="124" r="8" fill="'+accent+'"/><circle cx="90" cy="43" r="18" fill="url(#'+id+'-body)" stroke="'+accent+'" stroke-width="3"/><path d="M75 37 Q90 17 105 37" fill="none" stroke="'+accent+'" stroke-width="5" stroke-linecap="round"/><path d="M82 57 L98 57" stroke="'+accent+'" stroke-width="4" stroke-linecap="round"/><path d="M48 202 L65 202 M116 202 L134 202" stroke="'+accent+'" stroke-width="6" stroke-linecap="round"/><g fill="'+accent+'" opacity=".8"><circle cx="76" cy="97" r="2.5"/><circle cx="103" cy="97" r="2.5"/><circle cx="90" cy="107" r="3"/></g></svg>';
}
function renderHomeHero() {
  const character=selectedCharacter();
  const visual=$("home-hero-visual");
  if(!visual)return;
  visual.innerHTML=fighterSvg(character,profile.selectedSkin);
  $("home-hero-name").textContent=character.name;
  $("home-hero-role").textContent=character.role.toUpperCase();
  $("home-hero-hp").textContent=character.hp;
  $("home-hero-damage").textContent=character.damage;
  $("home-hero-speed").textContent=character.speed.toFixed(2);
  const map=MAPS.find(m=>m.id===profile.selectedMap)||MAPS[0];
  $("home-map-name").textContent=map.name;
}

function grantCharacter(id) {
  if(!profile.unlocked.includes(id)) { profile.unlocked.push(id); return true; }
  return false;
}
function addProgress(xp,coins=0,gems=0) {
  profile.xp=Math.max(0,profile.xp+xp);
  profile.passXp+=Math.max(0,xp);
  profile.coins+=coins;
  profile.gems=Math.max(0,(profile.gems||0)+gems);
  let levelled=false;
  while(profile.xp>=xpNeeded()) {
    profile.xp-=xpNeeded();
    profile.level+=1;
    profile.coins+=35;
    profile.crates.scrap=(profile.crates.scrap||0)+1;
    levelled=true;
  }
  updateProfileUI();
  saveProfile();
  renderPass();
  renderCharacters();
  if(levelled) playSound("level");
}
function showScreen(id) {
  state.screen=id;
  document.querySelectorAll(".screen").forEach((screen)=>screen.classList.toggle("active",screen.id===id));
  if(id==="characters-screen") renderCharacters();
  if(id==="pass-screen") renderPass();
  if(id==="trophies-screen") renderTrophies();
  if(id==="crates-screen") renderCrates();
  if(id==="maps-screen") renderMaps();
  if(id==="shop-screen") renderShop();
  if(id==="profile-screen") $("account-name").value=profile.name;
}
function initSplash() {
  const intro=$("splash-intro");
  const content=document.querySelector(".splash-content");
  intro.classList.remove("is-leaving");
  intro.classList.add("is-visible");
  content.classList.add("hidden");
  $("load-progress").style.width="0%";
  $("splash-enter").classList.add("hidden");
  window.setTimeout(()=>{
    intro.classList.add("is-leaving");
    window.setTimeout(()=>{
      intro.classList.add("hidden");
      content.classList.remove("hidden");
      let progress=0;
      const timer=setInterval(()=>{
        progress=Math.min(100,progress+5+Math.random()*8);
        $("load-progress").style.width=progress+"%";
        $("load-label").textContent="Oyun hazırlanıyor · "+Math.round(progress)+"%";
        if(progress>=100){
          clearInterval(timer);
          $("load-label").textContent="ARENA HAZIR";
          $("splash-enter").classList.remove("hidden");
        }
      },85);
    },520);
  },2750);
}
async function enterGame() {
  $("splash-screen").classList.add("hidden");
  $("app-root").classList.remove("hidden");
  try { if(document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); } catch {}
  applyLanguage();
  saveSettings();
  updateProfileUI();
  configureCanvasQuality();
  renderCharacters();
  renderPass();
  renderTrophies();
  renderCrates();
  renderMaps();
  renderShop();
  $("player-name").value=profile.name;
  $("account-name").value=profile.name;
  $("language-select").value=settings.language;
  $("graphics-select").value=settings.graphics;
  $("effects-select").value=settings.effects;
  $("sound-toggle").checked=settings.sound;
  $("music-toggle").checked=settings.music;
  $("shake-toggle").checked=settings.shake;
}

const TROPHY_STEPS=[
  {at:250,title:"First Forge",reward:"Unlock BRIK",character:"brik"},
  {at:600,title:"Ash Walker",reward:"Unlock PYRO",character:"pyro"},
  {at:1000,title:"Root Guardian",reward:"Unlock MOSSBACK",character:"moss"},
  {at:1600,title:"Sky Reaver",reward:"Unlock ZEPH",character:"zeph"},
  {at:2200,title:"Vault Key",reward:"1 Void Crate",crate:"void"}
];
const PASS_REWARDS=[
  {xp:100,name:"Shard Cache",icon:"✧",coins:40},
  {xp:200,name:"Scrap Crate",icon:"▣",crate:"scrap"},
  {xp:350,name:"Old Relic",icon:"◇",coins:80},
  {xp:500,name:"Relic Crate",icon:"⬡",crate:"relic"},
  {xp:700,name:"Forge Shards",icon:"✦",coins:120},
  {xp:900,name:"Cursed Crate",icon:"✹",crate:"cursed"},
  {xp:1200,name:"Void Shards",icon:"☄",coins:200},
  {xp:1500,name:"Void Crate",icon:"⬢",crate:"void"}
];
const CRATE_TYPES=[
  {id:"scrap",name:"SCRAP CRATE",icon:"▣",color:"#9b7156",description:"Common rewards · 75% common / 25% shards"},
  {id:"relic",name:"RELIC CRATE",icon:"◇",color:"#9a81c4",description:"Better odds for super-enders"},
  {id:"cursed",name:"CURSED CRATE",icon:"✹",color:"#b55d68",description:"Rare and legendary creature chance"},
  {id:"void",name:"VOID VAULT",icon:"⬢",color:"#65a7b1",description:"Best free crate · legendary chance"}
];

function renderMaps() {
  const grid=$("map-grid");if(!grid)return;
  grid.replaceChildren();
  const icons={reef:"🌊",ember:"🔥",neon:"⚡",grove:"🌿",crystal:"❄"};
  MAPS.forEach(map=>{
    const button=document.createElement("button");
    button.type="button";button.className="map-card"+(profile.selectedMap===map.id?" selected":"");
    button.style.setProperty("--map-sky",map.sky);button.style.setProperty("--map-accent",map.accent);
    const icon=document.createElement("span");icon.className="map-card-icon";icon.textContent=icons[map.id]||"✦";
    const name=document.createElement("b");name.textContent=map.name;
    const subtitle=document.createElement("small");subtitle.textContent=map.subtitle;
    const status=document.createElement("em");status.textContent=profile.selectedMap===map.id?"SEÇİLİ":"ARENAYI SEÇ";
    button.append(icon,name,subtitle,status);
    button.addEventListener("click",()=>{profile.selectedMap=map.id;saveProfile();renderMaps();renderHomeHero();playSound("select");});
    grid.append(button);
  });
  $("fun-mode-toggle").checked=profile.funMode;
  $("fun-mode-status").textContent=profile.funMode?"AÇIK":"KAPALI";
}
function buySkin(id) {
  const skin=getSkin(id);
  if(profile.ownedSkins.includes(id)){
    profile.selectedSkin=id;saveProfile();renderShop();renderHomeHero();renderCharacters();playSound("select");return;
  }
  if(skin.costCoins>0&&profile.coins<skin.costCoins){$("shop-status").textContent="Yeterli altının yok. Maç kazanarak altın biriktir.";return;}
  if(skin.costGems>0&&profile.gems<skin.costGems){$("shop-status").textContent="Yeterli elmasın yok. Maçlardan elmas kazanabilirsin.";return;}
  profile.coins-=skin.costCoins;profile.gems-=skin.costGems;
  profile.ownedSkins.push(id);profile.selectedSkin=id;saveProfile();
  renderShop();renderHomeHero();renderCharacters();playSound("reward");
}
function renderShop() {
  const grid=$("shop-grid");if(!grid)return;
  grid.replaceChildren();
  SKINS.forEach(skin=>{
    const owned=profile.ownedSkins.includes(skin.id);
    const active=profile.selectedSkin===skin.id;
    const card=document.createElement("article");card.className="skin-card"+(active?" active":"");
    const swatch=document.createElement("div");swatch.className="skin-swatch";
    swatch.style.setProperty("--skin-color",skin.color||"#6bc7dc");swatch.style.setProperty("--skin-accent",skin.accent||"#c9f7ff");
    const previewCharacter=selectedCharacter();
    swatch.innerHTML=fighterSvg(previewCharacter,skin.id);
    const title=document.createElement("h3");title.textContent=skin.name;
    const description=document.createElement("p");
    description.textContent=owned?(active?"ŞU AN KULLANILIYOR":"Açıldı · Seçebilirsin"):(skin.costCoins?skin.costCoins+" ALTIN":skin.costGems+" ELMAS");
    const button=document.createElement("button");button.textContent=active?"SEÇİLİ":owned?"KULLAN":"SATIN AL";
    button.addEventListener("click",()=>buySkin(skin.id));
    card.append(swatch,title,description,button);grid.append(card);
  });
  let note=$("shop-status");
  if(!note){note=document.createElement("p");note.id="shop-status";note.className="status-message";grid.after(note);}
  note.textContent="ALTIN: "+profile.coins+" · ELMAS: "+profile.gems;
}

function renderCharacters() {
  const grid=$("character-grid");
  if(!grid)return;
  $("character-total").textContent=profile.unlocked.length+" / "+CHARACTERS.length+" OWNED";
  grid.replaceChildren();
  CHARACTERS.forEach((character)=>{
    const owned=profile.unlocked.includes(character.id);
    const card=document.createElement("article");
    card.className="character-card"+(owned&&profile.selected===character.id?" selected":"")+(owned?"":" locked");
    const top=document.createElement("div"); top.className="character-top";
    const rarity=document.createElement("span"); rarity.className="rarity"+(character.rarity==="Efsanevi"||character.rarity==="Legendary"?" legendary":""); rarity.textContent=character.rarity.toUpperCase();
    const status=document.createElement("span"); status.textContent=owned?"OWNED":"LOCKED"; top.append(rarity,status);
    const art=document.createElement("div"); art.className="character-art";
    const mini=document.createElement("div"); mini.className="fighter-preview"; mini.innerHTML=fighterSvg(character,profile.ownedSkins.includes(profile.selectedSkin)?profile.selectedSkin:"classic"); art.append(mini);
    const name=document.createElement("h3"); name.textContent=character.name;
    const desc=document.createElement("p"); desc.textContent=character.role+" · "+character.description;
    const stats=document.createElement("div"); stats.className="character-card-stats"; stats.textContent="HP "+character.hp+"  ·  ATK "+character.damage;
    const select=document.createElement("button"); select.type="button"; select.textContent=owned?(profile.selected===character.id?"SELECTED":"SELECT"):(character.id==="wisp"?"VOID CRATE ONLY":character.unlockTrophies+" TROPHIES");
    select.disabled=!owned;
    select.addEventListener("click",()=>{
      if(!owned)return;
      profile.selected=character.id; saveProfile(); renderCharacters(); playSound("select");
    });
    card.append(top,art,name,desc,stats,select); grid.append(card);
  });

  const detail=$("character-detail");
  if(!detail)return;
  const selected=CHARACTERS.find(character=>character.id===profile.selected&&profile.unlocked.includes(character.id))||CHARACTERS[0];
  const kicker=document.createElement("p"); kicker.className="eyebrow"; kicker.textContent="SELECTED MACHINE-BEAST";
  const visual=document.createElement("div"); visual.className="character-detail-art";
  visual.style.setProperty("--hero-color",selected.color);
  visual.innerHTML=fighterSvg(selected,profile.selectedSkin);
  const title=document.createElement("h2"); title.textContent=selected.name;
  const role=document.createElement("p"); role.className="character-detail-role"; role.textContent=selected.role+" · "+selected.rarity;
  const description=document.createElement("p"); description.className="character-detail-description"; description.textContent=selected.description;
  const stats=document.createElement("div"); stats.className="character-detail-stats";
  [["HP",selected.hp],["ATTACK",selected.damage],["SPEED",selected.speed.toFixed(2)]].forEach(([label,value])=>{
    const item=document.createElement("div"); item.className="character-stat";
    const valueNode=document.createElement("strong"); valueNode.textContent=String(value);
    const labelNode=document.createElement("small"); labelNode.textContent=label;
    item.append(valueNode,labelNode); stats.append(item);
  });
  const skillHeading=document.createElement("p"); skillHeading.className="character-detail-heading"; skillHeading.textContent="SIGNATURE ABILITIES";
  const skills=document.createElement("div"); skills.className="character-detail-skills";
  selected.skills.forEach((skill,index)=>{
    const item=document.createElement("div"); item.className="character-detail-skill";
    const icon=document.createElement("b"); icon.textContent=skill.icon;
    const info=document.createElement("span");
    const name=document.createElement("strong"); name.textContent=(index+1)+". "+skill.name;
    const detailLine=document.createElement("small"); detailLine.textContent="DMG "+skill.damage+" · "+skill.cooldown+"s cooldown";
    info.append(name,detailLine); item.append(icon,info); skills.append(item);
  });
  const fight=document.createElement("button"); fight.type="button"; fight.className="primary-btn character-detail-fight"; fight.textContent="FIGHT WITH THIS HERO";
  fight.addEventListener("click",()=>{startArena("solo");playSound("select");});
  detail.replaceChildren(kicker,visual,title,role,description,stats,skillHeading,skills,fight);
  renderHomeHero();
}
function renderPass() {
  const grid=$("pass-rewards");
  if(!grid)return;
  grid.replaceChildren();
  PASS_REWARDS.forEach((reward,index)=>{
    const claimed=profile.passClaimed.includes(index);
    const ready=profile.passXp>=reward.xp;
    const card=document.createElement("div");
    card.className="pass-reward"+(claimed?" claimed":ready?"":" locked");
    const icon=document.createElement("span"); icon.className="reward-icon"; icon.textContent=reward.icon;
    const label=document.createElement("small"); label.textContent=reward.xp+" XP";
    const name=document.createElement("b"); name.textContent=claimed?"CLAIMED":reward.name;
    const button=document.createElement("button"); button.className="copy-btn"; button.textContent=claimed?"✓":ready?"CLAIM":"LOCKED"; button.disabled=!ready||claimed;
    button.addEventListener("click",()=>{
      if(!ready||claimed)return;
      profile.passClaimed.push(index);
      if(reward.coins)profile.coins+=reward.coins;
      if(reward.crate)profile.crates[reward.crate]=(profile.crates[reward.crate]||0)+1;
      saveProfile(); renderPass(); renderCrates(); playSound("reward");
    });
    card.append(icon,label,name,button); grid.append(card);
  });
}
function renderTrophies() {
  $("trophy-total").textContent=profile.trophies;
  const track=$("trophy-track"); track.replaceChildren();
  TROPHY_STEPS.forEach((step,index)=>{
    const claimed=profile.trophyClaims.includes(index);
    const eligible=profile.trophies>=step.at;
    const row=document.createElement("div"); row.className="trophy-step"+(claimed?" claimed":"");
    const icon=document.createElement("div"); icon.className="trophy-icon"; icon.textContent=index===4?"⬢":"♜";
    const info=document.createElement("div");
    const name=document.createElement("b"); name.textContent=step.title;
    const detail=document.createElement("small"); detail.textContent=step.at+" TROPHIES · "+step.reward;
    info.append(name,detail);
    const button=document.createElement("button"); button.className="secondary-btn"; button.textContent=claimed?"CLAIMED":eligible?"CLAIM":"LOCKED"; button.disabled=!eligible||claimed; button.style.minHeight="34px"; button.style.padding="0 12px";
    button.addEventListener("click",()=>{
      if(!eligible||claimed)return;
      profile.trophyClaims.push(index);
      if(step.character)grantCharacter(step.character);
      if(step.crate)profile.crates[step.crate]=(profile.crates[step.crate]||0)+1;
      saveProfile(); renderTrophies(); renderCharacters(); renderCrates(); playSound("reward");
    });
    row.append(icon,info,button);track.append(row);
  });
}
function renderCrates() {
  $("crate-inventory").textContent=Object.values(profile.crates).reduce((a,b)=>a+(Number(b)||0),0)+" CRATES";
  const grid=$("crate-grid");grid.replaceChildren();
  CRATE_TYPES.forEach((type)=>{
    const count=profile.crates[type.id]||0;
    const card=document.createElement("article");card.className="crate-card";
    const visual=document.createElement("div");visual.className="crate-visual";
    const cube=document.createElement("div");cube.className="crate-cube";cube.style.setProperty("--crate",type.color);
    const symbol=document.createElement("span");symbol.textContent=type.icon;cube.append(symbol);visual.append(cube);
    const name=document.createElement("h3");name.textContent=type.name;
    const desc=document.createElement("p");desc.textContent=type.description;
    const open=document.createElement("button");open.textContent="OPEN · "+count;open.disabled=count<=0;
    open.addEventListener("click",()=>openCrate(type.id));
    card.append(visual,name,desc,open);grid.append(card);
  });
}
function openCrate(crateId) {
  if((profile.crates[crateId]||0)<=0){$("crate-result").textContent=t("crate_empty");return;}
  profile.crates[crateId]-=1;
  let pool=[];
  if(crateId==="scrap")pool=CHARACTERS.filter(c=>c.rarity==="Ender"&&c.id!=="wisp");
  if(crateId==="relic")pool=CHARACTERS.filter(c=>c.rarity==="Ender"||c.rarity==="Süper Ender");
  if(crateId==="cursed")pool=CHARACTERS.filter(c=>c.rarity==="Süper Ender"||c.rarity==="Efsanevi"||c.rarity==="Legendary");
  if(crateId==="void")pool=CHARACTERS.filter(c=>c.rarity==="Efsanevi"||c.rarity==="Legendary");
  const chance=Math.random();
  let reward=null;
  if(crateId==="scrap"&&chance<.54)reward=pool.filter(c=>!profile.unlocked.includes(c.id))[0];
  else if(crateId==="relic"&&chance<.78)reward=pool.filter(c=>!profile.unlocked.includes(c.id))[Math.floor(Math.random()*Math.max(1,pool.filter(c=>!profile.unlocked.includes(c.id)).length))];
  else if(crateId==="cursed"&&chance<.88)reward=pool.filter(c=>!profile.unlocked.includes(c.id))[Math.floor(Math.random()*Math.max(1,pool.filter(c=>!profile.unlocked.includes(c.id)).length))];
  else if(crateId==="void"&&chance<.95)reward=pool.filter(c=>!profile.unlocked.includes(c.id))[Math.floor(Math.random()*Math.max(1,pool.filter(c=>!profile.unlocked.includes(c.id)).length))];
  if(reward){
    grantCharacter(reward.id);
    $("crate-result").textContent="UNLOCKED: "+reward.name+" · "+reward.rarity;
  }else{
    const shards=crateId==="void"?300:crateId==="cursed"?180:crateId==="relic"?100:45;
    profile.coins+=shards;
    $("crate-result").textContent=t("crate_duplicate")+" +"+shards+" shards.";
  }
  saveProfile();renderCharacters();renderCrates();playSound("crate");
}
function claimTrophiesAfterMatch(won) {
  profile.trophies=Math.max(0,profile.trophies+(won?20:-4));
  profile.matches+=1;
  TROPHY_STEPS.forEach((step,index)=>{
    if(profile.trophies>=step.at&&!profile.trophyClaims.includes(index)){
      // Milestone rewards are claimed manually from the Trophy Road.
    }
  });
}

function ensureAudio() {
  if(!settings.sound&&!settings.music)return null;
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return null;
  if(!state.audio)state.audio=new AC();
  if(state.audio.state==="suspended")state.audio.resume().catch(()=>{});
  return state.audio;
}
function playSound(kind,character=selectedCharacter()) {
  if(!settings.sound)return;
  const audio=ensureAudio();if(!audio)return;
  const tones={hit:[105,.14,"sawtooth"],swing:[210,.1,"triangle"],skill:[260,.22,"triangle"],super:[72,.55,"sawtooth"],hazard:[90,.24,"square"],guard:[180,.1,"square"],heal:[560,.32,"sine"],reward:[720,.4,"triangle"],level:[440,.5,"sine"],select:[330,.08,"triangle"],crate:[180,.38,"sawtooth"]};
  const cfg=tones[kind]||tones.hit;
  const osc=audio.createOscillator(),gain=audio.createGain(),filter=audio.createBiquadFilter();
  const pitch=kind==="hit"||kind==="swing"?Math.max(.7,(character.voicePitch||110)/110):1;
  osc.type=cfg[2];filter.type="lowpass";filter.frequency.value=kind==="super"?520:1800;
  osc.frequency.setValueAtTime(cfg[0]*pitch,audio.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(42,cfg[0]*pitch*.42),audio.currentTime+cfg[1]);
  gain.gain.setValueAtTime(.0001,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.075,audio.currentTime+.012);gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+cfg[1]);
  osc.connect(filter);filter.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+cfg[1]+.025);
}
function playVoice(kind,character) {
  if(!settings.sound)return;
  const audio=ensureAudio();if(!audio)return;
  const now=audio.currentTime,duration=kind==="super"?2:.28,base=character?.voicePitch||110;
  const osc=audio.createOscillator(),sub=audio.createOscillator(),filter=audio.createBiquadFilter(),gain=audio.createGain();
  osc.type="sawtooth";sub.type="triangle";filter.type="lowpass";filter.frequency.setValueAtTime(kind==="super"?760:1250,now);
  const start=kind==="super"?base*.58:base*1.18;
  osc.frequency.setValueAtTime(start,now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(45,base*(kind==="super"?1.35:.72)),now+duration*.48);
  osc.frequency.exponentialRampToValueAtTime(Math.max(42,base*.62),now+duration);
  sub.frequency.setValueAtTime(start*.5,now);sub.frequency.exponentialRampToValueAtTime(Math.max(35,base*.32),now+duration);
  gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(kind==="super"?.12:.065,now+.11);
  if(kind==="super"){gain.gain.setValueAtTime(.09,now+1.35);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);}
  else gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  osc.connect(filter);sub.connect(filter);filter.connect(gain);gain.connect(audio.destination);
  osc.start(now);sub.start(now);osc.stop(now+duration+.03);sub.stop(now+duration+.03);
  if(kind==="super"){
    const length=Math.floor(audio.sampleRate*duration),buffer=audio.createBuffer(1,length,audio.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);
    const noise=audio.createBufferSource(),noiseFilter=audio.createBiquadFilter(),noiseGain=audio.createGain();
    noise.buffer=buffer;noiseFilter.type="lowpass";noiseFilter.frequency.value=560;
    noiseGain.gain.setValueAtTime(.0001,now);noiseGain.gain.linearRampToValueAtTime(.025,now+.15);noiseGain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    noise.connect(noiseFilter);noiseFilter.connect(noiseGain);noiseGain.connect(audio.destination);noise.start(now);noise.stop(now+duration);
  }
}
function playHurtVoice(player) {
  if(!player)return;
  const now=performance.now(),last=state.voiceCooldowns[player.id]||0;
  if(now-last<650)return;
  state.voiceCooldowns[player.id]=now;
  playVoice("hurt",getCharacter(player.characterId));
}
function setAmbient(enabled) {
  if(!enabled){
    if(state.ambient){try{state.ambient.gain.gain.setTargetAtTime(.0001,state.audio.currentTime,.15);state.ambient.osc.stop(state.audio.currentTime+.5);}catch{}state.ambient=null;}
    return;
  }
  const audio=ensureAudio();if(!audio||state.ambient)return;
  const osc=audio.createOscillator();const gain=audio.createGain();
  osc.type="sine";osc.frequency.value=48;gain.gain.value=.018;osc.connect(gain);gain.connect(audio.destination);osc.start();state.ambient={osc,gain};
}
function applySettingsFromUI() {
  settings.language=$("language-select").value;
  settings.graphics=$("graphics-select").value;
  settings.effects=$("effects-select").value;
  settings.sound=$("sound-toggle").checked;
  settings.music=$("music-toggle").checked;
  settings.shake=$("shake-toggle").checked;
  saveSettings();configureCanvasQuality();setAmbient(settings.music);
  $("settings-status").textContent="Settings saved.";
}
function addVfx(x,y,color,type,damage=0) {
  const touch=window.matchMedia?.("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
  const count=settings.effects==="low"?2:settings.effects==="high"?(touch?10:20):(touch?5:9);
  const limit=settings.graphics==="low"?54:settings.graphics==="medium"?95:150;
  if(state.vfx.length>limit)state.vfx.splice(0,state.vfx.length-limit);
  state.vfx.push({x,y,color,type,life:0,maxLife:type==="skill4"?.95:type==="heavy"?.8:.55,damage});
  if(settings.effects!=="low"){
    for(let i=0;i<count;i++){
      const angle=Math.random()*Math.PI*2;
      const speed=55+Math.random()*190;
      state.vfx.push({particle:true,x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:0,maxLife:.25+Math.random()*.32,color,size:2+Math.random()*4});
    }
  }
  if(damage>0)state.floatingTexts.push({x,y:y-28,text:"-"+Math.round(damage),life:0,maxLife:.7,color:"#fff1ca"});
  if(settings.shake)state.cameraShake=Math.max(state.cameraShake,Math.min(15,3+damage*.08));
}
function screenPoint(player, cameraX=0) {
  const depth=Number(player.z)||0;
  const scale=.86+(depth+.85)*.085;
  return {x:480+(player.x-cameraX)*78,y:398+depth*27-(Number(player.y)||0)*74,scale};
}
function addAttackTravel(attacker,target,action,damage=0,color=null) {
  if(!attacker||!target)return;
  const from=screenPoint(attacker,state.cameraX||0),to=screenPoint(target,state.cameraX||0);
  const palette=paletteFor(getCharacter(attacker.characterId),attacker.id==="you"||attacker.id===state.socket?.id?profile.selectedSkin:"classic");
  const tint=color||palette.accent;
  const startX=from.x+(attacker.facing||1)*27*from.scale;
  const startY=from.y-98*from.scale;
  state.vfx.push({travel:true,x:startX,y:startY,endX:to.x,endY:to.y-78*to.scale,color:tint,action,damage,life:0,maxLife:action==="skill4"?.62:action==="basic"?.22:.38});
  if(state.vfx.length>150)state.vfx.splice(0,state.vfx.length-150);
}
function onCombatFx(event) {
  const players=getRenderedPlayers();
  const target=players.find(p=>p.id===event.targetId);
  const attacker=players.find(p=>p.id===event.attackerId);
  if(!target)return;
  const point=screenPoint(target,state.cameraX||0);
  const color=event.action==="heal"?"#8ce3a8":event.action==="shield"?"#9adbe8":event.action==="basic"?"#ffd3a0":event.action==="skill1"?"#7be5f2":event.action==="skill2"?"#ffc07a":event.action==="skill3"?"#c9a1ff":"#f49c86";
  if(attacker&&event.action!=="shield"&&event.action!=="heal")addAttackTravel(attacker,target,event.action,event.damage||0);
  addVfx(point.x,point.y-52,color,event.action,event.damage>0?event.damage:0);
  if(event.damage>0){playSound("hit",getCharacter(target.characterId));playHurtVoice(target);}
  else if(event.action==="heal")playSound("heal");
  if(attacker)state.animations[attacker.id]={kind:event.action,until:performance.now()+(event.action==="skill4"?900:420)};
  if(event.damage>0)state.animations[target.id]={kind:"hit",until:performance.now()+250};
  if(event.damage>0&&settings.shake)state.cameraShake=Math.max(state.cameraShake,Math.min(18,4+event.damage*.12));
}

function makeFighter(id,character,x,z,name) {
  return {id,name,characterId:character.id,x,z,y:0,vy:0,hp:character.hp,maxHp:character.hp,cooldowns:[0,0,0,0],healCharges:2,attackCd:0,healCd:0,shieldUntil:0,slowUntil:0,guard:false,facing:x<0?1:-1,attackAnim:0,hitFlash:0,knockback:0,moving:false,superCharge:null,aiTimer:1.1};
}
function startArena(mode) {
  state.mode=mode;state.resultShown=false;state.vfx.length=0;state.floatingTexts.length=0;state.cameraShake=0;state.currentMap=MAPS.find(map=>map.id===profile.selectedMap)||MAPS[0];state.onlineSuperCharge=null;state.lastRender=0;state.renderPositions=Object.create(null);
  $("match-overlay").classList.add("hidden");
  $("arena-mode").textContent=mode==="solo"?"TEK OYUNCULU":"ÇEVRİMİÇİ DÜELLO";
  $("arena-map-label").textContent=state.currentMap.name+(profile.funMode?" · EĞLENCE MODU":"");
  $("arena-room").textContent="";
  $("arena-hint").textContent="A/D move · W/S depth · SPACE jump · J attack · Q/E/R/F skills · C guard · V heal";
  updateSkillButtons();
  showScreen("arena-screen");
  if(mode==="solo"){
    state.localGame={players:[makeFighter("you",selectedCharacter(),-2.25,0,profile.name),makeFighter("bot",getCharacter("pyro"),2.25,0.1,"ARENA SENTINEL")],remaining:MATCH_SECONDS,end:false,elapsed:0,hazards:profile.funMode?createFunHazards():[]};
    updateHud();
  }else{
    state.localGame=null;
  }
}
function updateSkillButtons() {
  const char=selectedCharacter();
  char.skills.forEach((skill,index)=>{
    $("skill-icon-"+index).textContent=skill.icon;
    $("skill-name-"+index).textContent=skill.name.toUpperCase().slice(0,13);
  });
  $("power-label").textContent=char.name+" · "+char.role+" · 4 SIGNATURE SKILLS";
}
function getRenderedPlayers() {
  if(state.mode==="solo")return state.localGame?.players||[];
  return state.onlineRoom?.players||[];
}
function updateHud() {
  const players=getRenderedPlayers();
  if(players.length<2)return;
  const mine=state.mode==="solo"?players[0]:players.find(p=>p.id===state.socket?.id);
  const rival=state.mode==="solo"?players[1]:players.find(p=>p.id!==state.socket?.id);
  if(!mine||!rival)return;
  const char=getCharacter(mine.characterId);
  const enemy=getCharacter(rival.characterId);
  $("player-label").textContent=profile.name.toUpperCase()+" · "+char.name;
  $("enemy-label").textContent=(rival.name||"RIVAL").toUpperCase()+" · "+enemy.name;
  $("player-portrait").textContent="";
  $("player-portrait").style.setProperty("--portrait-color",char.color);
  $("player-portrait").dataset.shape=char.shape;
  $("enemy-portrait").textContent="";
  $("enemy-portrait").style.setProperty("--portrait-color",enemy.color);
  $("enemy-portrait").dataset.shape=enemy.shape;
  $("player-health").style.width=Math.max(0,mine.hp/mine.maxHp*100)+"%";
  $("enemy-health").style.width=Math.max(0,rival.hp/rival.maxHp*100)+"%";
  $("player-hp-label").textContent=Math.ceil(mine.hp).toLocaleString()+" / "+mine.maxHp.toLocaleString();
  $("enemy-hp-label").textContent=Math.ceil(rival.hp).toLocaleString()+" / "+rival.maxHp.toLocaleString();
  const remaining=state.mode==="solo"?state.localGame?.remaining:state.onlineRoom?.remaining;
  if(Number.isFinite(remaining))$("match-time").textContent=formatTime(remaining);
  const cooldowns=mine.cooldowns||[0,0,0,0];
  cooldowns.forEach((value,index)=>{const node=$("cooldown-"+index);node.style.transform="scaleY("+Math.min(1,Math.max(0,value/(char.skills[index].cooldown||1)))+")";});
  $("heal-count").textContent=mine.healCharges??2;
}
function formatTime(seconds) {
  const value=Math.max(0,Math.ceil(seconds));
  return String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
}
function applySoloDamage(attacker,target,damage,action) {
  if(damage<=0||target.hp<=0)return;
  let actual=damage;
  if(target.shieldUntil>performance.now())actual*=.35;
  if(target.guard)actual*=.42;
  target.hp=Math.max(0,target.hp-actual);
  target.hitFlash=.22;
  target.knockback=Math.sign(target.x-attacker.x||attacker.facing)*Math.min(1.45,.35+actual/95);
  const palette=paletteFor(getCharacter(attacker.characterId),attacker.id==="you"?profile.selectedSkin:"classic");
  addAttackTravel(attacker,target,action,actual,palette.accent);
  const point=screenPoint(target,state.cameraX||0);
  addVfx(point.x,point.y-58,palette.accent,action,actual);
  if(action==="skill4"){
    addVfx(point.x,point.y-64,palette.color,"skill4",actual);
    if(settings.shake)state.cameraShake=Math.max(state.cameraShake,17);
  }
  playSound("hit",getCharacter(target.characterId));playHurtVoice(target);
}
function soloSkill(attacker,target,slot,charged=false) {
  const character=getCharacter(attacker.characterId);
  const skill=character.skills[slot];
  if(!skill||attacker.cooldowns[slot]>0)return;
  if(slot===3&&!charged){
    if(!attacker.superCharge){
      attacker.superCharge={slot,elapsed:0,duration:2};
      state.animations[attacker.id]={kind:"charge",until:performance.now()+2100};
      playVoice("super",character);playSound("super",character);
    }
    return;
  }
  attacker.superCharge=null;
  attacker.cooldowns[slot]=skill.cooldown;
  attacker.attackAnim=slot===3?.88:.46;
  state.animations[attacker.id]={kind:"skill"+(slot+1),until:performance.now()+(slot===3?1000:500)};
  if(skill.effect==="shield") {
    attacker.shieldUntil=performance.now()+2600;
    const p=screenPoint(attacker,state.cameraX||0);addVfx(p.x,p.y-70,character.accent,"shield",0);
    playSound("guard",character);return;
  }
  if(skill.flight){attacker.vy=Math.max(attacker.vy,7.4);attacker.y=Math.max(attacker.y,.1);}
  if(skill.effect==="dash")attacker.x=Math.max(-4.4,Math.min(4.4,attacker.x+attacker.facing*.78));
  const close=Math.abs(attacker.x-target.x)<=skill.range&&Math.abs(attacker.z-target.z)<=1.15&&Math.abs(attacker.y-target.y)<1.8;
  if(close){
    applySoloDamage(attacker,target,skill.damage,"skill"+(slot+1));
    if(skill.effect==="snare")target.slowUntil=performance.now()+2200;
    if(["wave","quake","dash"].includes(skill.effect)){
      target.x=Math.max(-4.4,Math.min(4.4,target.x+Math.sign(target.x-attacker.x||attacker.facing)*.62));
      target.vy=Math.max(target.vy,slot===3?2.8:1.4);
    }
  }else{
    const a=screenPoint(attacker,state.cameraX||0),b=screenPoint(target,state.cameraX||0);
    state.vfx.push({travel:true,x:a.x+attacker.facing*28,y:a.y-96,endX:b.x,endY:b.y-72,color:character.accent,action:"skill"+(slot+1),life:0,maxLife:slot===3?.62:.38});
    const p=screenPoint(attacker,state.cameraX||0);addVfx(p.x+attacker.facing*48,p.y-40,character.accent,skill.effect,0);
  }
  playSound(slot===3?"super":"skill",character);
}
function advanceSuperCharge(player,target,dt) {
  if(!player.superCharge)return;
  player.superCharge.elapsed+=dt;
  player.attackAnim=.12;
  state.animations[player.id]={kind:"charge",until:performance.now()+100};
  if(player.superCharge.elapsed>=player.superCharge.duration){
    const slot=player.superCharge.slot;player.superCharge=null;soloSkill(player,target,slot,true);
  }
}
function soloBasic(attacker,target) {
  if(attacker.attackCd>0)return;
  attacker.attackCd=.48;
  attacker.attackAnim=.28;
  state.animations[attacker.id]={kind:"basic",until:performance.now()+300};
  playSound("swing",getCharacter(attacker.characterId));
  const close=Math.abs(attacker.x-target.x)<1.6&&Math.abs(attacker.z-target.z)<1.05&&Math.abs(attacker.y-target.y)<1.4;
  if(close)applySoloDamage(attacker,target,getCharacter(attacker.characterId).damage,"basic");
}
function doHeal(player) {
  if(player.healCharges<=0||player.healCd>0)return;
  const healed=Math.min(220,player.maxHp-player.hp);
  if(healed<=0)return;
  player.healCharges-=1;player.healCd=35;
  player.hp+=healed;
  const p=screenPoint(player,state.cameraX||0);addVfx(p.x,p.y-58,"#8ce3a8","heal",-healed);playSound("heal");
}
function movementInput() {
  let x=(state.keys.has("d")||state.keys.has("arrowright")?1:0)-(state.keys.has("a")||state.keys.has("arrowleft")?1:0);
  let z=(state.keys.has("s")||state.keys.has("arrowdown")?1:0)-(state.keys.has("w")||state.keys.has("arrowup")?1:0);
  x+=state.stick.x;z+=state.stick.z;
  const length=Math.hypot(x,z)||1;
  return {x:Math.max(-1,Math.min(1,x/length)),z:Math.max(-1,Math.min(1,z/length))};
}
function updateFighterPhysics(player,dt,move) {
  const character=getCharacter(player.characterId);
  const slow=player.slowUntil>performance.now()?.55:1;
  const speed=character.speed||3.2;
  player.moving=Math.hypot(move.x,move.z)>.08;
  player.x=Math.max(-4.4,Math.min(4.4,player.x+move.x*speed*dt*slow));
  player.z=Math.max(-.85,Math.min(.85,player.z+move.z*speed*dt*.48));
  if(Math.abs(move.x)>.05)player.facing=Math.sign(move.x);
  player.y=Math.max(0,player.y+player.vy*dt);
  player.vy=player.y<=0?0:player.vy-15.5*dt;
  player.knockback*=Math.max(0,1-dt*5);
  player.x=Math.max(-4.4,Math.min(4.4,player.x+player.knockback*dt));
  player.attackCd=Math.max(0,player.attackCd-dt);
  player.healCd=Math.max(0,player.healCd-dt);
  player.cooldowns=player.cooldowns.map(value=>Math.max(0,value-dt));
  player.attackAnim=Math.max(0,player.attackAnim-dt);
  player.hitFlash=Math.max(0,player.hitFlash-dt);
}
function createFunHazards() {
  const hazards=[];
  const kinds=["spike","pulse","orb","saw"];
  for(let i=0;i<5;i++){
    let x=(Math.random()*6.6)-3.3;
    if(Math.abs(x)<1.05)x+=x<0?-1.25:1.25;
    hazards.push({x,z:(Math.random()-.5)*1.2,type:kinds[i%kinds.length],radius:.62,damage:34,nextHit:Object.create(null),phase:Math.random()*6});
  }
  return hazards;
}
function updateFunHazards(players) {
  const game=state.localGame;if(!profile.funMode||!game?.hazards?.length)return;
  const now=performance.now();
  game.hazards.forEach(hazard=>{
    players.forEach(player=>{
      if(player.hp<=0)return;
      const touching=Math.abs(player.x-hazard.x)<hazard.radius&&Math.abs(player.z-hazard.z)<.42;
      if(!touching||now<(hazard.nextHit[player.id]||0))return;
      hazard.nextHit[player.id]=now+1350;
      player.hp=Math.max(0,player.hp-hazard.damage);player.hitFlash=.25;
      player.knockback+=Math.sign(player.x-hazard.x||1)*.72;
      const p=screenPoint(player,state.cameraX||0);
      addVfx(p.x,p.y-55,state.currentMap.hazard,"hazard",hazard.damage);
      playSound("hazard",getCharacter(player.characterId));playHurtVoice(player);
    });
  });
}
function updateSolo(dt) {
  const game=state.localGame;if(!game||game.end)return;
  if(performance.now()<state.hitStopUntil)return;
  game.elapsed+=dt;game.remaining=Math.max(0,game.remaining-dt);
  const player=game.players[0],bot=game.players[1];
  const move=movementInput();
  updateFighterPhysics(player,dt,move);
  player.guard=state.held.has("guard")||state.keys.has("c");
  if(state.pendingJump&&player.y<=.001)player.vy=6.4;
  if(state.held.has("attack")||state.keys.has("j"))soloBasic(player,bot);
  if(state.pendingSkill>=0)soloSkill(player,bot,state.pendingSkill);
  if(state.pendingHeal)doHeal(player);
  state.pendingSkill=-1;state.pendingHeal=false;state.pendingJump=false;
  advanceSuperCharge(player,bot,dt);

  const dx=player.x-bot.x,dz=player.z-bot.z,absX=Math.abs(dx),absZ=Math.abs(dz);
  let botX=0;
  if(absX>1.62)botX=Math.sign(dx);
  else if(absX<1.08)botX=-Math.sign(dx||1)*.7;
  const botZ=Math.max(-.72,Math.min(.72,dz*1.15));
  updateFighterPhysics(bot,dt,{x:botX,z:botZ});
  if(absX>.08)bot.facing=Math.sign(dx);
  player.facing=player.x<bot.x?1:-1;
  if(Math.abs(player.x-bot.x)<1.02&&Math.abs(player.z-bot.z)<.78){
    bot.x=Math.max(-4.4,Math.min(4.4,bot.x-Math.sign(dx||1)*(.98-Math.abs(player.x-bot.x))*.75));
  }
  const distance=Math.hypot(player.x-bot.x,(player.z-bot.z)*.8);
  bot.guard=distance<1.75&&player.attackCd>.2&&Math.random()<.055;
  if(distance<1.68&&absZ<1.0&&Math.abs(player.y-bot.y)<1.4)soloBasic(bot,player);
  bot.aiTimer=Math.max(0,bot.aiTimer-dt);
  if(bot.aiTimer<=0){
    bot.aiTimer=1.25+Math.random()*1.2;
    const ready=bot.cooldowns.map((value,index)=>({value,index,skill:getCharacter(bot.characterId).skills[index]})).filter(item=>item.value<=0&&item.skill.damage>0&&distance<=item.skill.range+1.0);
    if(ready.length&&Math.random()<.72){
      const pick=ready[Math.floor(Math.random()*ready.length)];
      soloSkill(bot,player,pick.index);
    }
  }
  advanceSuperCharge(bot,player,dt);
  updateFunHazards(game.players);
  if(bot.hp<=0){game.end=true;finishMatch(true,"knockout");}
  else if(player.hp<=0){game.end=true;finishMatch(false,"knockout");}
  else if(game.remaining<=0){game.end=true;finishMatch(player.hp>=bot.hp,"time");}
  updateHud();
}
function finishMatch(won,reason) {
  if(state.resultShown)return;
  state.resultShown=true;
  if(won===null){
    profile.matches+=1;
    addProgress(60,10,1);
  }else if(won){
    profile.wins+=1;claimTrophiesAfterMatch(true);addProgress(110,25,3);
  }else{
    profile.losses+=1;claimTrophiesAfterMatch(false);addProgress(45,0,1);profile.xp=Math.max(0,profile.xp-10);
  }
  if(won&&profile.wins%3===0)profile.crates.relic=(profile.crates.relic||0)+1;
  saveProfile();renderTrophies();renderCrates();renderPass();
  $("result-kicker").textContent=reason==="time"?t("time_up"):"MATCH COMPLETE";
  $("match-result").textContent=won===null?t("draw"):won?t("victory"):t("defeat");
  $("match-detail").textContent=won===null?"Beraberlik: 60 XP, 10 altın ve 1 elmas.":won?"110 XP, 25 altın, 3 elmas ve kupa kazandın.":"45 XP ve 1 elmas kazandın.";
  $("match-overlay").classList.remove("hidden");
  if(won)playSound("reward");
}
function connectSocket() {
  if(!state.socket) {
    state.socket = window.io
      ? window.io({reconnection:true,timeout:8000})
      : new BrowserRoomSocket();
    state.socket.on("connect",()=>{$("online-status").textContent=t("connected");});
    state.socket.on("connect_error",()=>{$("online-status").textContent=t("not_connected");});
    state.socket.on("room:created",({code})=>{
      state.roomCode=code;$("created-code").textContent=code;$("room-code-box").classList.remove("hidden");$("online-status").textContent=t("room_created");
    });
    state.socket.on("room:joined",({code})=>{state.roomCode=code;$("online-status").textContent=t("waiting");});
    state.socket.on("match:start",()=>{if(state.screen!=="arena-screen")startArena("online");});
    state.socket.on("room:state",(room)=>{
      state.onlineRoom=room;
      (room.players||[]).forEach((player)=>{player.guard=player.guarding===true;player.shieldUntil=player.shield?performance.now()+130:0;});
      if(room.status==="playing"&&(state.screen!=="arena-screen"||state.mode!=="online"))startArena("online");
      if(room.status==="waiting"&&state.screen!=="arena-screen")$("online-status").textContent=t("waiting");
      updateHud();
    });
    state.socket.on("combat:fx",onCombatFx);
    state.socket.on("room:error",({message})=>{$("online-status").textContent=message||"Room error";if(state.screen==="arena-screen")showScreen("online-screen");});
    state.socket.on("match:end",(data)=>{
      const won=data.winnerId===null?null:data.winnerId===state.socket.id;
      finishMatch(won,data.reason||"knockout");
    });
    state.socket.on("disconnect",()=>{$("online-status").textContent="Connection lost. Reconnecting…";});
  }
  return state.socket;
}
function createRoom() {
  const socket=connectSocket();if(!socket)return;
  $("room-code-box").classList.add("hidden");
  $("online-status").textContent="Creating room…";
  socket.emit("room:create",{name:profile.name,characterId:profile.selected});
}
function joinRoom() {
  const socket=connectSocket();if(!socket)return;
  const code=$("room-code").value.replace(/\D/g,"");
  if(!/^\d{6}$/.test(code)){$("online-status").textContent=t("invalid_code");return;}
  $("online-status").textContent="Joining room…";
  socket.emit("room:join",{code,name:profile.name,characterId:profile.selected});
}
function sendOnlineInput(now) {
  if(!state.socket?.connected||state.onlineRoom?.status!=="playing")return;
  if(now-state.lastNetworkSend<66)return;
  state.lastNetworkSend=now;
  const move=movementInput();
  if(state.pendingSkill===3&&!state.onlineSuperCharge){
    state.onlineSuperCharge={started:now,elapsed:0};
    playVoice("super",selectedCharacter());playSound("super",selectedCharacter());
  }
  let skillToSend=state.pendingSkill;
  if(state.onlineSuperCharge){
    state.onlineSuperCharge.elapsed=(now-state.onlineSuperCharge.started)/1000;
    if(state.onlineSuperCharge.elapsed>=2){skillToSend=3;state.onlineSuperCharge=null;}
    else skillToSend=-1;
  }
  state.socket.emit("game:input",{
    x:move.x,z:move.z,jump:state.pendingJump,
    attack:state.held.has("attack")||state.keys.has("j"),
    skill:skillToSend,guard:state.held.has("guard")||state.keys.has("c"),
    heal:state.pendingHeal
  });
  state.pendingJump=false;state.pendingSkill=-1;state.pendingHeal=false;
}
function leaveArena() {
  state.keys.clear();state.held.clear();state.stick={x:0,z:0};state.pendingSkill=-1;state.pendingHeal=false;state.pendingJump=false;
  if(state.socket&&state.mode==="online")state.socket.emit("room:leave");
  state.onlineRoom=null;state.roomCode="";state.localGame=null;state.onlineSuperCharge=null;state.currentMap=MAPS.find(map=>map.id===profile.selectedMap)||MAPS[0];
  showScreen("menu-screen");
}
function updateSkillHud() {
  const players=getRenderedPlayers();
  const player=state.mode==="solo"?players[0]:players.find(p=>p.id===state.socket?.id);
  if(!player)return;
  const character=getCharacter(player.characterId);
  const cooldowns=player.cooldowns||[0,0,0,0];
  cooldowns.forEach((value,index)=>{
    const node=$("cooldown-"+index),label=$("cooldown-label-"+index);
    const skill=character.skills[index];
    node.style.transform="scaleY("+Math.max(0,Math.min(1,value/(skill.cooldown||1)))+")";
    label.textContent=value>.05?value.toFixed(1)+"s":"";
  });
  const basic=state.mode==="solo"?(player.attackCd||0):(player.attackCooldown||state.onlineAttackCd||0);
  $("basic-cooldown-label").textContent=basic>.05?basic.toFixed(1)+"s":"";
  $("heal-count").textContent=player.healCharges??2;
}

function polygon(points,fill,stroke=null,width=2) {
  ctx.beginPath();points.forEach((point,index)=>index?ctx.lineTo(point[0],point[1]):ctx.moveTo(point[0],point[1]));
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function line(points,color,width=2,blur=0) {
  ctx.beginPath();points.forEach((point,index)=>index?ctx.lineTo(point[0],point[1]):ctx.moveTo(point[0],point[1]));
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";ctx.lineJoin="round";ctx.shadowColor=color;ctx.shadowBlur=blur;ctx.stroke();ctx.shadowBlur=0;
}
function drawBackground(now) {
  const w=canvas.width,h=canvas.height;
  const bg=ctx.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,"#05040a");bg.addColorStop(.55,"#100b16");bg.addColorStop(1,"#1e1119");
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const moon=ctx.createRadialGradient(485,105,8,485,105,185);
  moon.addColorStop(0,"#9a5a7544");moon.addColorStop(.48,"#4d294522");moon.addColorStop(1,"#07060b00");
  ctx.fillStyle=moon;ctx.fillRect(260,0,450,275);
  // Ruined hall and slow parallax silhouettes.
  for(let i=0;i<10;i++){
    const x=i*112-18;
    ctx.fillStyle=i%2?"#100d16":"#0a0910";
    ctx.fillRect(x,95+(i%3)*17,35,250);
    polygon([[x-9,105+(i%3)*17],[x+17,64+(i%3)*17],[x+45,105+(i%3)*17]],"#201722","#4b3048",2);
    ctx.fillStyle="#050409";ctx.fillRect(x-7,335,50,15);
  }
  // Hanging chains.
  ctx.strokeStyle="#51414f";ctx.lineWidth=3;
  for(let i=0;i<9;i++){
    const x=34+i*116+Math.sin(now*.0004+i)*5;
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+Math.sin(now*.001+i)*8,45+(i%4)*20);ctx.stroke();
    ctx.strokeStyle="#786072";ctx.lineWidth=1.5;ctx.strokeRect(x-3,55+(i%4)*20,6,9);ctx.strokeStyle="#51414f";ctx.lineWidth=3;
  }
  // Cursed stained-glass shapes, deliberately abstract.
  for(let i=0;i<5;i++){
    const x=130+i*175;
    polygon([[x,84],[x+22,52],[x+45,84],[x+45,190],[x,190]],"#28192a88","#613c5b66",2);
    line([[x+22,61],[x+22,178]],"#925b8055",1);
  }
  // Torchlight.
  for(const x of [95,865]){
    const y=248+Math.sin(now*.008+x)*4;
    const glow=ctx.createRadialGradient(x,y,2,x,y,72);glow.addColorStop(0,"#e56c4655");glow.addColorStop(1,"#c3314500");
    ctx.fillStyle=glow;ctx.fillRect(x-75,y-75,150,150);
    polygon([[x-8,y+17],[x-5,y-7],[x,y-35],[x+7,y-4],[x+6,y+17]],"#c96849","#f6b274",1);
    ctx.fillStyle="#ffe3ad";ctx.beginPath();ctx.ellipse(x,y-6,3,11,0,0,Math.PI*2);ctx.fill();
  }
  // Atmospheric fog bands.
  const hazeCount=settings.graphics==="low"?2:5;
  for(let i=0;i<hazeCount;i++){
    const x=((now/(40+i*9)+i*230)%(w+260))-130;
    const fog=ctx.createRadialGradient(x,340+i*25,5,x,340+i*25,150);
    fog.addColorStop(0,i%2?"#9b4c691c":"#7960a01b");fog.addColorStop(1,"#120c1800");
    ctx.fillStyle=fog;ctx.fillRect(x-155,260+i*25,310,150);
  }
  // Ring mat with deep perspective.
  polygon([[115,267],[845,267],[930,448],[30,448]],"#0a080e","#77536b",5);
  polygon([[150,282],[810,282],[883,429],[77,429]],"#1d1722","#a06a79",2);
  polygon([[178,295],[782,295],[850,411],[110,411]],"#181923","#534054",2);
  const floor=ctx.createLinearGradient(0,292,0,445);floor.addColorStop(0,"#26202b");floor.addColorStop(1,"#131018");
  polygon([[194,303],[766,303],[824,401],[136,401]],floor,"#665063",2);
  ctx.save();ctx.globalAlpha=.35;
  for(let i=0;i<7;i++){
    const y=316+i*13;
    line([[185-i*7,y],[775+i*7,y]],i%2?"#71536b":"#433749",1);
  }
  ctx.restore();
  // Rotating runic emblem on the floor.
  ctx.save();ctx.translate(480,352);ctx.rotate(-now*.0001);
  ctx.strokeStyle="#b65d8249";ctx.lineWidth=2.5;
  ctx.beginPath();ctx.ellipse(0,0,73,25,0,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.ellipse(0,0,50,17,0,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);line([[0,-30],[0,-64],[7,-53]],"#c46b8b55",2);}
  polygon([[0,-29],[11,-7],[29,0],[8,8],[0,29],[-9,8],[-29,0],[-8,-8]],"#7c315922","#c06d8750",2);
  ctx.restore();
  // Background ring ropes.
  for(let i=0;i<3;i++){
    const y=264+i*30;
    line([[145,y],[815,y]],"#08070c",10,0);
    line([[145,y],[815,y]],i===1?"#a35c70":"#704357",5,7);
  }
  // Foreground ropes use perspective; the lower one is drawn after fighters.
  for(let i=0;i<3;i++){
    const y=428-i*28;
    line([[55+i*12,y],[905-i*12,y]],"#09070d",9,0);
    line([[55+i*12,y],[905-i*12,y]],i===1?"#914a65":"#60374e",4,4);
  }
  // Iron ring posts.
  for(const [x,y] of [[145,267],[815,267],[42,448],[918,448]]){
    const metal=ctx.createLinearGradient(x-10,y,x+10,y);
    metal.addColorStop(0,"#09080e");metal.addColorStop(.5,"#75606d");metal.addColorStop(1,"#0b0910");
    ctx.fillStyle=metal;ctx.fillRect(x-9,y-102,18,117);
    ctx.strokeStyle="#a77a87";ctx.lineWidth=2;ctx.strokeRect(x-9,y-102,18,117);
    ctx.fillStyle="#543143";ctx.fillRect(x-14,y-105,28,9);
  }
  // Vignette.
  const vignette=ctx.createRadialGradient(480,325,120,480,325,570);
  vignette.addColorStop(0,"#00000000");vignette.addColorStop(.7,"#02010738");vignette.addColorStop(1,"#000006e8");
  ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
}
function drawSegment(x1,y1,x2,y2,width,color,highlight) {
  line([[x1,y1],[x2,y2]],"#090a10",width+5);
  line([[x1,y1],[x2,y2]],color,width,0);
  if(highlight)line([[x1-width*.16,y1-1],[x2-width*.16,y2-1]],highlight,Math.max(1,width*.14),0);
  ctx.fillStyle="#50515e";ctx.beginPath();ctx.arc(x2,y2,width*.43,0,Math.PI*2);ctx.fill();
}
function drawArenaMap(now) {
  const map=state.currentMap||MAPS[0];
  const sky=ctx.createLinearGradient(0,0,0,540);
  sky.addColorStop(0,map.sky);sky.addColorStop(.52,"#11182a");sky.addColorStop(1,"#080c16");
  ctx.fillStyle=sky;ctx.fillRect(0,0,960,540);
  const glow=ctx.createRadialGradient(480,170,8,480,170,330);
  glow.addColorStop(0,map.glow+"88");glow.addColorStop(.55,map.glow+"24");glow.addColorStop(1,"#00000000");
  ctx.fillStyle=glow;ctx.fillRect(110,0,740,420);
  for(let i=0;i<32;i++){
    const x=(i*137+Math.sin(now*.0004+i)*15)%960,y=(i*71)%250;
    ctx.fillStyle=map.accent;ctx.globalAlpha=.12+((i%4)*.045);
    ctx.fillRect(x,y,2,2);
  }
  ctx.globalAlpha=1;
  // Layered arena silhouettes change with the selected map.
  for(let i=0;i<9;i++){
    const x=i*122-22,shift=(i%2)*24;
    ctx.fillStyle=i%2?"#0a1120":"#0d1422";
    ctx.beginPath();ctx.moveTo(x,300);ctx.lineTo(x+7,150+shift);ctx.lineTo(x+30,108+shift);ctx.lineTo(x+54,150+shift);ctx.lineTo(x+62,300);ctx.closePath();ctx.fill();
    ctx.strokeStyle=map.accent;ctx.globalAlpha=.16;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(x+30,145+shift);ctx.lineTo(x+30,260);ctx.stroke();ctx.globalAlpha=1;
  }
  if(map.id==="reef"){
    for(let i=0;i<7;i++){const x=70+i*135;ctx.strokeStyle="#6bd9e4";ctx.globalAlpha=.19;ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(x,280);ctx.quadraticCurveTo(x-35,180,x+14,95);ctx.stroke();ctx.globalAlpha=1;}
  }else if(map.id==="ember"){
    for(let i=0;i<8;i++){const x=40+i*125;ctx.fillStyle="#8f402a";ctx.beginPath();ctx.moveTo(x,292);ctx.lineTo(x+16,180+(i%3)*22);ctx.lineTo(x+48,292);ctx.fill();ctx.fillStyle="#ff9b56";ctx.globalAlpha=.25;ctx.fillRect(x+20,210,5,55);ctx.globalAlpha=1;}
  }else if(map.id==="neon"){
    for(let i=0;i<9;i++){const x=20+i*116;ctx.strokeStyle=map.accent;ctx.globalAlpha=.22;ctx.lineWidth=3;ctx.strokeRect(x,94+(i%2)*28,75,142);ctx.globalAlpha=1;}
  }else if(map.id==="grove"){
    for(let i=0;i<8;i++){const x=45+i*126;ctx.fillStyle="#173c32";ctx.fillRect(x,105,10,190);ctx.fillStyle="#327250";ctx.beginPath();ctx.arc(x+5,110,31,0,Math.PI*2);ctx.arc(x-17,137,23,0,Math.PI*2);ctx.arc(x+26,139,25,0,Math.PI*2);ctx.fill();}
  }else{
    for(let i=0;i<10;i++){const x=30+i*102;ctx.fillStyle="#294663";ctx.globalAlpha=.56;ctx.beginPath();ctx.moveTo(x,295);ctx.lineTo(x+14,135+(i%3)*20);ctx.lineTo(x+31,295);ctx.closePath();ctx.fill();ctx.globalAlpha=1;}
  }
  // Platform, rails and depth lanes.
  polygon([[90,275],[870,275],[945,455],[15,455]],"#07101b","#38536c",5);
  polygon([[126,291],[834,291],[895,431],[65,431]],map.floor,"#7195a8",2);
  const floor=ctx.createLinearGradient(0,300,0,435);floor.addColorStop(0,map.floor);floor.addColorStop(1,"#101725");
  polygon([[168,302],[792,302],[852,413],[108,413]],floor,map.accent,2);
  ctx.save();ctx.globalAlpha=.25;
  for(let i=0;i<8;i++){const y=310+i*14;line([[160-i*7,y],[800+i*7,y]],map.accent,1);}
  ctx.restore();
  ctx.save();ctx.translate(480,356);ctx.rotate(-now*.00016);ctx.strokeStyle=map.accent;ctx.globalAlpha=.42;ctx.lineWidth=2;
  ctx.beginPath();ctx.ellipse(0,0,90,28,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(0,0,55,17,0,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);line([[0,-30],[0,-71],[8,-56]],map.accent,2,5);}
  ctx.restore();
  for(let i=0;i<3;i++){const y=273+i*29;line([[110,y],[850,y]],"#07101a",9);line([[110,y],[850,y]],map.accent,3,5);}
  for(const x of [74,886]){const post=ctx.createLinearGradient(x-10,0,x+10,0);post.addColorStop(0,"#101722");post.addColorStop(.5,"#91a9b8");post.addColorStop(1,"#111722");ctx.fillStyle=post;ctx.fillRect(x-8,210,16,245);ctx.strokeStyle=map.accent;ctx.globalAlpha=.45;ctx.strokeRect(x-8,210,16,245);ctx.globalAlpha=1;}
  const vignette=ctx.createRadialGradient(480,330,140,480,330,580);vignette.addColorStop(0,"#00000000");vignette.addColorStop(1,"#000009bb");ctx.fillStyle=vignette;ctx.fillRect(0,0,960,540);
}
function drawFunHazards() {
  const hazards=state.localGame?.hazards||[];
  hazards.forEach((hazard,index)=>{
    const p=screenPoint({x:hazard.x,z:hazard.z,y:0},state.cameraX||0),pulse=1+Math.sin(performance.now()*.006+hazard.phase)*.08;
    const color=state.currentMap?.hazard||"#ff8c70";
    ctx.save();ctx.translate(p.x,p.y-6);ctx.scale(p.scale,p.scale);
    ctx.globalAlpha=.3;ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,0,37*pulse,13*pulse,0,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=.95;ctx.strokeStyle=color;ctx.lineWidth=3;ctx.shadowColor=color;ctx.shadowBlur=settings.graphics==="low"?0:13;
    ctx.beginPath();ctx.ellipse(0,0,28*pulse,9*pulse,0,0,Math.PI*2);ctx.stroke();
    ctx.shadowBlur=0;ctx.fillStyle=color;
    if(hazard.type==="spike"||hazard.type==="saw"){
      for(let k=0;k<5;k++){const x=-20+k*10;ctx.beginPath();ctx.moveTo(x-5,2);ctx.lineTo(x, hazard.type==="saw"?-15:-22);ctx.lineTo(x+5,2);ctx.closePath();ctx.fill();}
    }else{
      ctx.beginPath();ctx.arc(0,-6,9*pulse,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#fff";ctx.globalAlpha=.6;ctx.beginPath();ctx.arc(0,-6,15*pulse,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  });
}
function drawBeast(player,now) {
  const character=getCharacter(player.characterId);
  const isLocal=player.id==="you"||player.id===state.socket?.id;
  const palette=paletteFor(character,isLocal?profile.selectedSkin:"classic");
  const color=palette.color,accent=palette.accent;
  const point=screenPoint(player,state.cameraX||0),scale=point.scale;
  const previous=state.renderPositions[player.id];
  const dx=previous?player.x-previous.x:0,dz=previous?player.z-previous.z:0;
  const motion=Math.min(1,Math.hypot(dx,dz)*23);
  state.renderPositions[player.id]={x:player.x,z:player.z};
  const anim=state.animations[player.id];
  const kind=anim&&anim.until>now?anim.kind:"idle";
  const duration=kind==="skill4"?1:kind==="basic"?.3:.48;
  const progress=anim&&anim.until>now?Math.max(0,Math.min(1,1-(anim.until-now)/(duration*1000))):0;
  const punch=Math.sin(progress*Math.PI);
  const step=Math.sin(now*.014+(player.x*2))*motion;
  const breath=Math.sin(now*.003+(character.voicePitch||100)*.04);
  const charging=!!player.superCharge||(isLocal&&!!state.onlineSuperCharge);
  const charge=player.superCharge?Math.min(1,player.superCharge.elapsed/2):isLocal&&state.onlineSuperCharge?Math.min(1,state.onlineSuperCharge.elapsed/2):0;
  const facing=player.facing||1;
  const hit=kind==="hit"||(player.hitFlash||0)>0;
  let lean=kind==="basic"?-.08*punch:kind==="skill2"?-.28*punch:kind==="skill4"?.12*punch:hit?.18:0;
  const bob=(player.y||0)*-74+breath*1.4+Math.abs(step)*1.1;
  ctx.save();ctx.translate(point.x,point.y+bob);ctx.scale(scale*facing,scale);ctx.rotate(lean);
  // Soft shadow and colored aura keep the figure readable on every arena.
  ctx.fillStyle="#00000099";ctx.beginPath();ctx.ellipse(0,5,31+motion*7,8,0,0,Math.PI*2);ctx.fill();
  const aura=ctx.createRadialGradient(0,-87,3,0,-87,77);aura.addColorStop(0,color+"55");aura.addColorStop(1,"#00000000");
  ctx.fillStyle=aura;ctx.beginPath();ctx.ellipse(0,-87,72,95,0,0,Math.PI*2);ctx.fill();
  if(charging){
    ctx.save();ctx.globalAlpha=.35+charge*.4;ctx.strokeStyle=accent;ctx.lineWidth=3+charge*4;ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:18;
    ctx.beginPath();ctx.ellipse(0,-88,43+charge*29,66+charge*24,0,-Math.PI*.8,Math.PI*1.2);ctx.stroke();ctx.restore();
  }
  // Distinctive back details and cloth/energy ribbons for each fighter.
  if(character.shape==="abyss"){
    line([[-8,-96],[-36,-81+Math.sin(now*.006)*5],[-60,-57],[-78,-64]],"#152c3e",10);
    line([[-8,-96],[-36,-81+Math.sin(now*.006)*5],[-60,-57],[-78,-64]],accent,4,3);
  }else if(character.shape==="bastion"){
    polygon([[-18,-109],[-44,-123],[-42,-89],[-22,-72]],"#34334d",accent,2);
  }else if(character.shape==="cinder"){
    line([[-12,-95],[-44,-77],[-54,-52]],"#552b2b",12);
    line([[-12,-95],[-44,-77],[-54,-52]],accent,4,6);
  }else if(character.shape==="thorn"){
    line([[-10,-93],[-35,-82],[-52,-61],[-65,-72]],"#294c3a",9);
    line([[-10,-93],[-35,-82],[-52,-61],[-65,-72]],accent,3,5);
    for(let i=0;i<3;i++)polygon([[-32-i*8,-78+i*7],[-45-i*8,-94+i*7],[-39-i*8,-70+i*7]],"#365e43",accent,1);
  }else if(character.shape==="mantis"){
    polygon([[-16,-105],[-43,-132],[-49,-113],[-24,-83]],"#4d4b38",accent,2);
    polygon([[8,-103],[31,-134],[42,-127],[21,-89]],"#4d4b38",accent,2);
  }else{
    for(let i=0;i<3;i++){ctx.save();ctx.translate(-33-i*13,-76+i*17);ctx.rotate(-.5);ctx.strokeStyle=accent;ctx.globalAlpha=.7;ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,7,12,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  }
  // Legs: smooth articulated joints, slight idle sway, and a wider super stance.
  const stance=charging?8:0;
  for(const side of [-1,1]){
    const swing=step*(side===1?1:-1)*13;
    const hipX=side*7,hipY=-65;
    const kneeX=side*(11+stance)+swing*.45,kneeY=-34+Math.abs(swing)*.12;
    const footX=side*(16+stance)+swing,footY=0-Math.max(0,swing)*.18;
    drawSegment(hipX,hipY,kneeX,kneeY,10,"#101722",color);
    drawSegment(kneeX,kneeY,footX,footY,7.5,color,accent);
    line([[footX-7,footY],[footX+8,footY-1]],accent,4,1);
    ctx.fillStyle=accent;ctx.beginPath();ctx.arc(kneeX,kneeY,3.2,0,Math.PI*2);ctx.fill();
  }
  // Main torso: a narrow, shaded silhouette with a bright core.
  const torso=ctx.createLinearGradient(-13,-116,15,-52);
  torso.addColorStop(0,accent);torso.addColorStop(.28,color);torso.addColorStop(1,"#111827");
  line([[0,-118],[0,-68]],"#101722",18);
  line([[0,-118],[0,-68]],torso,11);
  polygon([[-10,-105],[0,-112],[10,-105],[8,-78],[0,-70],[-8,-78]],color,accent,1.5);
  ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:9;ctx.fillStyle=accent;
  ctx.beginPath();ctx.arc(0,-91,4.5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
  // Arm poses are deliberately different for punches, slashes, dashes and charged supers.
  let leadElbowX=23,leadElbowY=-89,leadHandX=30,leadHandY=-68;
  let rearElbowX=-24,rearElbowY=-89,rearHandX=-30,rearHandY=-68;
  if(kind==="basic"){leadElbowX=25+30*punch;leadElbowY=-94-6*punch;leadHandX=31+48*punch;leadHandY=-78-9*punch;}
  else if(kind==="skill1"){leadElbowX=25+20*punch;leadElbowY=-103-8*punch;leadHandX=37+43*punch;leadHandY=-120+18*punch;}
  else if(kind==="skill2"){leadElbowX=32+25*punch;leadElbowY=-74;leadHandX=53+37*punch;leadHandY=-60;}
  else if(kind==="skill3"){leadElbowX=34;leadElbowY=-125-12*punch;leadHandX=52;leadHandY=-151-12*punch;rearElbowX=-34;rearElbowY=-125-12*punch;rearHandX=-52;rearHandY=-151-12*punch;}
  else if(kind==="skill4"||charging){leadElbowX=34+charge*10;leadElbowY=-123-charge*18;leadHandX=48+charge*18;leadHandY=-145-charge*25;rearElbowX=-34-charge*10;rearElbowY=-123-charge*18;rearHandX=-48-charge*18;rearHandY=-145-charge*25;}
  else if(kind==="hit"){leadElbowX=13;leadElbowY=-82;leadHandX=19;leadHandY=-57;rearElbowX=-31;rearElbowY=-96;rearHandX=-38;rearHandY=-76;}
  const arm=(sx,sy,ex,ey,hx,hy,main)=>{
    drawSegment(sx,sy,ex,ey,8.5,"#101722",color);drawSegment(ex,ey,hx,hy,6.5,color,accent);
    ctx.fillStyle=accent;ctx.beginPath();ctx.arc(ex,ey,3.4,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=main?"#f4fbff":accent;ctx.shadowColor=accent;ctx.shadowBlur=main?9:3;ctx.beginPath();ctx.arc(hx,hy,main?7:5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
  };
  arm(13,-107,leadElbowX,leadElbowY,leadHandX,leadHandY,true);
  arm(-13,-107,rearElbowX,rearElbowY,rearHandX,rearHandY,false);
  // Character-specific weapon silhouettes sit on the leading forearm.
  if(character.shape==="bastion"){
    polygon([[leadHandX-7,leadHandY-11],[leadHandX+15,leadHandY-14],[leadHandX+22,leadHandY+8],[leadHandX+3,leadHandY+18],[leadHandX-10,leadHandY+7]],"#45435d",accent,2);
  }else if(character.shape==="cinder"){
    polygon([[leadHandX-2,leadHandY-13],[leadHandX+15,leadHandY-32],[leadHandX+22,leadHandY-6],[leadHandX+6,leadHandY+6]],"#a94a35","#ffcf8a",2);
  }else if(character.shape==="mantis"){
    line([[leadHandX,leadHandY-5],[leadHandX+13,leadHandY-32],[leadHandX+30,leadHandY-43]],accent,6,5);
  }else if(character.shape==="thorn"){
    line([[leadHandX,leadHandY],[leadHandX+20,leadHandY-14],[leadHandX+31,leadHandY-30]],accent,5,4);
  }
  // Head is a clean, featureless round helmet: absolutely no eyes or mouth.
  const head=ctx.createLinearGradient(-15,-158,15,-122);head.addColorStop(0,accent);head.addColorStop(.36,color);head.addColorStop(1,"#111827");
  ctx.fillStyle="#101722";ctx.beginPath();ctx.arc(0,-139,17,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=head;ctx.beginPath();ctx.arc(0,-140,13.5,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=accent;ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(0,-140,14,Math.PI*1.05,Math.PI*1.95);ctx.stroke();
  if(character.shape==="abyss")polygon([[-10,-151],[-3,-173],[4,-151]],color,accent,2);
  else if(character.shape==="bastion")polygon([[-13,-148],[0,-166],[13,-148],[7,-153],[-7,-153]],"#57536e",accent,2);
  else if(character.shape==="cinder"){polygon([[-10,-149],[-17,-169],[-2,-153]],"#b74d37","#ffd28b",2);polygon([[5,-151],[17,-170],[11,-146]],"#b74d37","#ffd28b",2);}
  else if(character.shape==="thorn"){for(let i=-1;i<=1;i++)polygon([[i*7,-151],[i*9,-169],[i*15,-150]],"#41694b",accent,2);}
  else if(character.shape==="mantis"){polygon([[-12,-148],[-20,-170],[-3,-154]],"#72613b",accent,2);polygon([[8,-149],[20,-170],[13,-148]],"#72613b",accent,2);}
  else{ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-140,21,-.8,1.8);ctx.stroke();}
  // Soft outer rim and active guard/shield.
  if(player.shieldUntil>performance.now()){
    ctx.strokeStyle="#b9f7ff";ctx.lineWidth=3.5;ctx.shadowColor="#8de6f2";ctx.shadowBlur=13;ctx.beginPath();ctx.ellipse(0,-87,52,75,0,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
  }
  if(player.guard){ctx.strokeStyle="#b9f7ff";ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,-88,48,-1.15,1.15);ctx.stroke();}
  if(charging){
    ctx.save();ctx.globalAlpha=.45+charge*.45;ctx.strokeStyle=accent;ctx.lineWidth=2+charge*3;ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:16;
    ctx.beginPath();ctx.arc(0,-93,31+charge*28,-Math.PI*.8,Math.PI*1.2);ctx.stroke();ctx.restore();
    for(let i=0;i<4;i++){const a=now*.004+i*Math.PI/2;ctx.fillStyle=accent;ctx.globalAlpha=.45+charge*.5;ctx.beginPath();ctx.arc(Math.cos(a)* (22+charge*20),-92+Math.sin(a)*(37+charge*17),2+charge*2,0,Math.PI*2);ctx.fill();}
    ctx.globalAlpha=1;
  }
  if(hit){ctx.fillStyle="#fff";ctx.globalAlpha=.26;ctx.beginPath();ctx.ellipse(0,-87,27,73,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
  ctx.restore();
  ctx.textAlign="center";ctx.font="900 11px Arial";ctx.fillStyle="#eef8ff";ctx.shadowColor="#000";ctx.shadowBlur=5;
  ctx.fillText(player.name,point.x,point.y-177*scale);ctx.shadowBlur=0;
}

function drawVfx(dt) {
  for(let i=state.vfx.length-1;i>=0;i--){
    const fx=state.vfx[i];fx.life+=dt;
    const progress=fx.life/fx.maxLife;
    if(progress>=1){state.vfx.splice(i,1);continue;}
    ctx.save();ctx.globalAlpha=1-progress;
    if(fx.travel){
      const eased=progress*progress*(3-2*progress);
      const x=fx.x+(fx.endX-fx.x)*eased,y=fx.y+(fx.endY-fx.y)*eased-Math.sin(progress*Math.PI)*24;
      ctx.lineCap="round";ctx.strokeStyle=fx.color;ctx.shadowColor=fx.color;ctx.shadowBlur=settings.graphics==="low"?0:18;
      ctx.globalAlpha=(1-progress)*.88;ctx.lineWidth=fx.action==="skill4"?12:fx.action==="basic"?6:8;
      ctx.beginPath();ctx.moveTo(fx.x,fx.y);ctx.quadraticCurveTo((fx.x+x)/2,(fx.y+y)/2-18,x,y);ctx.stroke();
      ctx.fillStyle="#fff";ctx.globalAlpha=1-progress;ctx.beginPath();ctx.arc(x,y,fx.action==="skill4"?9:5,0,Math.PI*2);ctx.fill();
      if(fx.action==="skill4"){
        ctx.strokeStyle=fx.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,15+progress*8,0,Math.PI*2);ctx.stroke();
      }
      ctx.shadowBlur=0;
    }else if(fx.particle){
      fx.x+=fx.vx*dt;fx.y+=fx.vy*dt;fx.vy+=160*dt;
      ctx.fillStyle=fx.color;ctx.shadowColor=fx.color;ctx.shadowBlur=8;
      ctx.beginPath();ctx.arc(fx.x,fx.y,fx.size*(1-progress*.5),0,Math.PI*2);ctx.fill();
    }else if(fx.type==="heal"){
      ctx.strokeStyle=fx.color;ctx.lineWidth=5;ctx.shadowColor=fx.color;ctx.shadowBlur=15;
      ctx.beginPath();ctx.arc(fx.x,fx.y,18+progress*65,0,Math.PI*2);ctx.stroke();
      line([[fx.x-15,fx.y],[fx.x+15,fx.y]],fx.color,4,8);line([[fx.x,fx.y-15],[fx.x,fx.y+15]],fx.color,4,8);
    }else if(fx.type==="shield"){
      ctx.strokeStyle=fx.color;ctx.lineWidth=5;ctx.beginPath();ctx.arc(fx.x,fx.y,28+progress*34,Math.PI,Math.PI*2);ctx.stroke();
      polygon([[fx.x,fx.y-40],[fx.x+22,fx.y-8],[fx.x+12,fx.y+23],[fx.x,fx.y+32],[fx.x-12,fx.y+23],[fx.x-22,fx.y-8]],"#9adbe822",fx.color,2);
    }else{
      const radius=12+progress*58;
      ctx.strokeStyle=fx.color;ctx.lineWidth=Math.max(1,6*(1-progress));ctx.shadowColor=fx.color;ctx.shadowBlur=18;
      ctx.beginPath();ctx.ellipse(fx.x,fx.y,radius,radius*.44,0,0,Math.PI*2);ctx.stroke();
      if(!fx.type.includes("swing")){
        ctx.beginPath();ctx.arc(fx.x,fx.y,radius*.66,progress*Math.PI,Math.PI*1.8+progress*Math.PI);ctx.stroke();
      }
      if(fx.type.startsWith("skill")){
        ctx.lineWidth=Math.max(1,3*(1-progress));
        for(let ray=0;ray<8;ray++){
          const angle=ray*Math.PI/4+progress*.35;
          ctx.beginPath();
          ctx.moveTo(fx.x+Math.cos(angle)*radius*.28,fx.y+Math.sin(angle)*radius*.28);
          ctx.lineTo(fx.x+Math.cos(angle)*radius*1.12,fx.y+Math.sin(angle)*radius*1.12);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  for(let i=state.floatingTexts.length-1;i>=0;i--){
    const text=state.floatingTexts[i];text.life+=dt;
    if(text.life>=text.maxLife){state.floatingTexts.splice(i,1);continue;}
    ctx.save();ctx.globalAlpha=1-text.life/text.maxLife;ctx.font="900 20px Arial";ctx.textAlign="center";ctx.lineWidth=4;ctx.strokeStyle="#130d18";ctx.strokeText(text.text,text.x,text.y-text.life*38);ctx.fillStyle=text.color;ctx.fillText(text.text,text.x,text.y-text.life*38);ctx.restore();
  }
}
function renderGame(dt) {
  const players=getRenderedPlayers();
  const centre=players.length===2?(players[0].x+players[1].x)/2:0;
  state.cameraX+=(centre-state.cameraX)*.08;
  let shakeX=0,shakeY=0;
  if(settings.shake&&state.cameraShake>.1){
    shakeX=(Math.random()-.5)*state.cameraShake;shakeY=(Math.random()-.5)*state.cameraShake;
    state.cameraShake=Math.max(0,state.cameraShake-dt*28);
  }else state.cameraShake=0;
  ctx.save();ctx.translate(shakeX,shakeY);
  drawArenaMap(performance.now());
  drawFunHazards();
  [...players].sort((a,b)=>(a.z||0)-(b.z||0)).forEach(player=>drawBeast(player,performance.now()));
  drawVfx(dt);
  if(state.mode==="online"&&state.onlineRoom?.status==="waiting"){
    ctx.fillStyle="#08070cd9";ctx.fillRect(240,205,480,105);ctx.textAlign="center";ctx.fillStyle="#f3e3ea";ctx.font="900 22px Arial";ctx.fillText(t("waiting"),480,252);
    ctx.fillStyle="#e9bd87";ctx.font="900 16px Arial";ctx.fillText("ROOM "+state.roomCode,480,281);
  }
  ctx.restore();
}
function frame(timestamp) {
  const dt=Math.min(.045,Math.max(0,(timestamp-state.lastFrame)/1000));
  state.lastFrame=timestamp;
  if(state.screen==="arena-screen"){
    if(state.mode==="solo")updateSolo(dt);
    else sendOnlineInput(timestamp);
    state.onlineAttackCd=Math.max(0,state.onlineAttackCd-dt);
    updateSkillHud();
    const touch=window.matchMedia?.("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
    const interval=settings.graphics==="low"||touch&&((navigator.hardwareConcurrency||4)<=4)?1000/30:settings.graphics==="medium"&&touch?1000/40:1000/60;
    if(!state.lastRender||timestamp-state.lastRender>=interval){
      const renderDt=state.lastRender?Math.min(.06,(timestamp-state.lastRender)/1000):dt;
      renderGame(renderDt);state.lastRender=timestamp;
    }
    if(state.mode==="online"&&state.onlineRoom?.remaining!==undefined)$("match-time").textContent=formatTime(state.onlineRoom.remaining);
  }
  requestAnimationFrame(frame);
}

function setHeld(name,value) {
  if(value)state.held.add(name);else state.held.delete(name);
}
function handleKeyDown(event) {
  if(["INPUT","TEXTAREA","SELECT"].includes(document.activeElement?.tagName))return;
  const key=event.key.toLowerCase();
  if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(key))event.preventDefault();
  if(event.repeat)return;
  state.keys.add(key);
  if(key===" "||key==="w"&&event.code==="Space")state.pendingJump=true;
  if(key==="q")state.pendingSkill=0;
  if(key==="e")state.pendingSkill=1;
  if(key==="r")state.pendingSkill=2;
  if(key==="f")state.pendingSkill=3;
  if(key==="v")state.pendingHeal=true;
  if(key==="escape"&&state.screen==="arena-screen")leaveArena();
}
function handleKeyUp(event) {
  const key=event.key.toLowerCase();
  state.keys.delete(key);
}
function bindActions() {
  document.querySelectorAll("[data-action]").forEach((button)=>{
    const action=button.dataset.action;
    button.addEventListener("pointerdown",(event)=>{
      event.preventDefault();button.classList.add("pressed");
      if(action==="attack")setHeld("attack",true);
      else if(action==="guard")setHeld("guard",true);
      else if(action==="jump")state.pendingJump=true;
      else if(action==="heal")state.pendingHeal=true;
      else if(action.startsWith("skill-"))state.pendingSkill=Number(action.slice(6));
      button.setPointerCapture?.(event.pointerId);
    });
    const release=(event)=>{event.preventDefault();button.classList.remove("pressed");if(action==="attack")setHeld("attack",false);if(action==="guard")setHeld("guard",false);};
    button.addEventListener("pointerup",release);
    button.addEventListener("pointercancel",release);
    button.addEventListener("lostpointercapture",()=>{if(action==="attack"||action==="guard")setHeld(action==="attack"?"attack":"guard",false);button.classList.remove("pressed");});
  });
  const joy=$("joystick"),knob=$("joystick-knob");
  const updateStick=(event)=>{
    const rect=joy.getBoundingClientRect();const cx=rect.left+rect.width/2;const cy=rect.top+rect.height/2;
    let dx=(event.clientX-cx)/(rect.width*.34);let dy=(event.clientY-cy)/(rect.height*.34);
    const length=Math.hypot(dx,dy);if(length>1){dx/=length;dy/=length;}
    state.stick={x:dx,z:dy};
    knob.style.transform="translate("+dx*22+"px,"+dy*22+"px)";
  };
  joy.addEventListener("pointerdown",(event)=>{event.preventDefault();state.joystickPointer=event.pointerId;joy.setPointerCapture(event.pointerId);updateStick(event);});
  joy.addEventListener("pointermove",(event)=>{if(state.joystickPointer===event.pointerId)updateStick(event);});
  const reset=()=>{state.joystickPointer=null;state.stick={x:0,z:0};knob.style.transform="translate(0,0)";};
  joy.addEventListener("pointerup",reset);joy.addEventListener("pointercancel",reset);joy.addEventListener("lostpointercapture",reset);
}
function bindInterface() {
  $("splash-enter").addEventListener("click",enterGame);
  $("solo-btn").addEventListener("click",()=>{startArena("solo");playSound("select");});
  $("online-btn").addEventListener("click",()=>{connectSocket();showScreen("online-screen");playSound("select");});
  $("create-room-btn").addEventListener("click",createRoom);
  $("join-room-btn").addEventListener("click",joinRoom);
  $("leave-arena-btn").addEventListener("click",leaveArena);
  $("result-menu-btn").addEventListener("click",leaveArena);
  $("profile-button").addEventListener("click",()=>showScreen("profile-screen"));
  $("save-profile").addEventListener("click",()=>{
    const name=$("account-name").value.replace(/[<>\u0000-\u001f]/g,"").trim().replace(/\s+/g," ").slice(0,16);
    if(name)profile.name=name;
    $("player-name").value=profile.name;
    saveProfile();$("profile-status").textContent=t("profile_saved");playSound("select");
  });
  $("avatar-picker").querySelectorAll("[data-avatar]").forEach((button)=>{
    button.addEventListener("click",()=>{
      profile.avatar=button.dataset.avatar;
      $("avatar-picker").querySelectorAll("button").forEach(node=>node.classList.toggle("selected",node===button));
      $("profile-avatar").textContent=profile.avatar;
    });
  });
  document.querySelectorAll("[data-screen]").forEach((button)=>button.addEventListener("click",()=>showScreen(button.dataset.screen)));
  $("copy-code-btn").addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText(state.roomCode);$("copy-code-btn").textContent="COPIED";}
    catch{$("copy-code-btn").textContent=state.roomCode;}
  });
  ["language-select","graphics-select","effects-select","sound-toggle","music-toggle","shake-toggle"].forEach(id=>$(id).addEventListener("change",applySettingsFromUI));
  $("fun-mode-toggle").addEventListener("change",()=>{profile.funMode=$("fun-mode-toggle").checked;saveProfile();$("fun-mode-status").textContent=profile.funMode?"AÇIK":"KAPALI";playSound("select");});
  $("fullscreen-btn").addEventListener("click",async()=>{
    try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen();}
    catch{$("settings-status").textContent="Fullscreen is not available in this browser.";}
  });
  bindActions();
  window.addEventListener("keydown",handleKeyDown);
  window.addEventListener("keyup",handleKeyUp);
  window.addEventListener("blur",()=>{state.keys.clear();state.held.clear();state.stick={x:0,z:0};});
}
function initialize() {
  $("player-name").value=profile.name;
  configureCanvasQuality();
  $("account-name").value=profile.name;
  $("language-select").value=settings.language;
  $("graphics-select").value=settings.graphics;
  $("effects-select").value=settings.effects;
  $("sound-toggle").checked=settings.sound;
  $("music-toggle").checked=settings.music;
  $("shake-toggle").checked=settings.shake;
  $("avatar-picker").querySelectorAll("button").forEach(button=>button.classList.toggle("selected",button.dataset.avatar===profile.avatar));
  applyLanguage();saveSettings();updateProfileUI();
  bindInterface();connectSocket();initSplash();
  renderCharacters();renderPass();renderTrophies();renderCrates();renderMaps();renderShop();
  requestAnimationFrame(frame);
}
initialize();
