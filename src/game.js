import { CHARACTERS, MAPS, SKINS, MATCH_SECONDS, getCharacter, xpForLevel, sanitizeName } from "../shared.js";
import { PROFILE_KEY, SETTINGS_KEY, DEFAULT_BINDINGS, GAME_CONFIG, TEXT, createDefaultProfile, normalizeSettings } from "./config.js";
import { createFighter, readMovementInput, moveFighter } from "./player.js";
import { selectBotCharacter, updateEnemyAI } from "./enemy.js";
import { bindTouchControls, renderControlBindings as renderBindings, setSafeSvg } from "./ui.js";

const $ = (id) => document.getElementById(id);
const canvas = $("game-canvas");
const ctx = canvas.getContext("2d", { alpha: false });



function loadJson(key,fallback) {
  try { const value=JSON.parse(localStorage.getItem(key)||"null"); return value&&typeof value==="object"&&!Array.isArray(value)?value:fallback; }
  catch { return fallback; }
}
function loadProfile() {
  const fallback=createDefaultProfile();
  const value=loadJson(PROFILE_KEY,fallback);
  const isCharacter=id=>CHARACTERS.some(character=>character.id===id);
  const count=raw=>{
    const number=Number(raw);
    return Number.isFinite(number)?Math.max(0,Math.floor(number)):0;
  };
  const unlocked=Array.from(new Set(["mizu",...(Array.isArray(value.unlocked)?value.unlocked.filter(isCharacter):[])]));
  const ownedSkins=Array.from(new Set(["classic",...(Array.isArray(value.ownedSkins)?value.ownedSkins.filter(id=>SKINS.some(skin=>skin.id===id)):[])]));
  const selectedId=isCharacter(value.selected)?value.selected:"mizu";
  const rawTrophies=value.characterTrophies&&typeof value.characterTrophies==="object"&&!Array.isArray(value.characterTrophies)
    ?value.characterTrophies:{[selectedId]:count(value.trophies)};
  const characterTrophies=Object.fromEntries(CHARACTERS.map(character=>[character.id,count(rawTrophies[character.id])]));
  const characterSkins={};
  if(value.characterSkins&&typeof value.characterSkins==="object"&&!Array.isArray(value.characterSkins)){
    for(const character of CHARACTERS){
      const skin=value.characterSkins[character.id];
      if(ownedSkins.includes(skin))characterSkins[character.id]=skin;
    }
  }
  const crates={};
  for(const crateType of Object.keys(fallback.crates))crates[crateType]=count(value.crates?.[crateType]);
  return {
    ...fallback,...value,
    name:sanitizeName(value.name)||fallback.name,
    unlocked,ownedSkins,characterSkins,characterTrophies,
    trophies:Object.values(characterTrophies).reduce((sum,n)=>sum+n,0),
    selected:unlocked.includes(selectedId)?selectedId:"mizu",
    selectedSkin:SKINS.some(skin=>skin.id===value.selectedSkin&&ownedSkins.includes(skin.id))?value.selectedSkin:"classic",
    selectedMap:MAPS.some(map=>map.id===value.selectedMap)?value.selectedMap:"reef",
    crates,coins:count(value.coins),gems:count(value.gems),funMode:value.funMode===true
  };
}
const profile=loadProfile();
const settings=normalizeSettings(loadJson(SETTINGS_KEY,{}));

const state={
  profile,settings,screen:"menu-screen",keys:new Set(),held:new Set(),stick:{x:0,z:0},pendingSkill:-1,pendingHeal:false,pendingJump:false,
  socket:null,roomCode:"",onlineRoom:null,mode:"solo",localGame:null,resultShown:false,lastFrame:performance.now(),account:null,friendsData:null,groupData:null,
  cameraShake:0,hitStopUntil:0,vfx:[],floatingTexts:[],animations:Object.create(null),audio:null,ambient:null,lastNetworkSend:0,matchIntroUntil:0,
  joystickPointer:null,buttonPointers:new Map(),renderPositions:Object.create(null),currentMap:MAPS[0],lastRender:0,onlineAttackCd:0,onlineSuperCharge:null,voiceCooldowns:Object.create(null),voiceLineTimes:Object.create(null),superOwnerId:null,pendingSkinId:null,rebindAction:null,emoteBubbles:[]
};


class BrowserRoomSocket {
  constructor() {
    this.id = null;
    this.connected = false;
    this.handlers = new Map();
    this.pending = [];
    const serverOrigin = String(window.LEGEND_WARS_SERVER_URL || "").trim();
    const endpoint = new URL("/ws", serverOrigin || window.location.href);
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
  const language=TEXT[settings.language]?settings.language:"tr";
  settings.language=language;
  document.documentElement.lang=language;
  const selector=$("language-select");
  if(selector&&selector.value!==language)selector.value=language;
  document.querySelectorAll("[data-i18n]").forEach(node=>{
    const value=t(node.dataset.i18n);
    if(value)node.textContent=value;
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach(node=>{
    const value=t(node.dataset.i18nPlaceholder);
    if(value)node.setAttribute("placeholder",value);
  });
  document.title="Legend Wars";
}
function configureCanvasQuality() {
  const touch=window.matchMedia?.("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
  const compact=touch&&((navigator.hardwareConcurrency||4)<=4||Math.min(innerWidth,innerHeight)<430);
  const scale=settings.graphics==="low"?.68:compact?.76:settings.graphics==="medium"?.9:1;
  const width=Math.round(GAME_CONFIG.canvasWidth*scale),height=Math.round(GAME_CONFIG.canvasHeight*scale);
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
  const trophyReady=TROPHY_STEPS.some((step,index)=>profile.trophies>=step.at&&!profile.trophyClaims.includes(index));
  $("home-trophy-alert")?.classList.toggle("hidden",!trophyReady);
  $("top-trophy-alert")?.classList.toggle("hidden",!trophyReady);
  if($("account-status-name"))$("account-status-name").textContent=profile.name;
  $("pass-shortcut-alert")?.classList.toggle("hidden",!PASS_REWARDS.some((reward,index)=>profile.passXp>=reward.xp&&!profile.passClaimed.includes(index)));
  $("crate-shortcut-alert")?.classList.toggle("hidden",!Object.values(profile.crates).some(count=>count>0));
  const today=new Date().toLocaleDateString("en-CA");
  const giftReady=profile.dailyGiftDate!==today;
  $("daily-gift-button")?.classList.toggle("claimed",!giftReady);
  if($("daily-gift-button"))$("daily-gift-button").textContent=giftReady?"GÜNLÜK HEDİYEYİ AL":"BUGÜN ALINDI";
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
function characterSkin(characterId) {
  return profile.characterSkins?.[characterId] || (characterId===profile.selected?profile.selectedSkin:"classic");
}
function paletteFor(character,skinId=characterSkin(character.id)) {
  const skin=getSkin(skinId);
  return {color:skin.color||character.color,accent:skin.accent||character.accent};
}
function fighterSvg(character,skinId=characterSkin(character.id)) {
  const palette=paletteFor(character,skinId);
  const color=palette.color,accent=palette.accent;
  const antenna=character.id==="aydinlatici"
    ? '<path d="M78 42 Q61 6 44 15 M102 42 Q119 6 136 15" fill="none" stroke="'+accent+'" stroke-width="5" stroke-linecap="round"/><circle cx="44" cy="15" r="5" fill="'+accent+'"/><circle cx="136" cy="15" r="5" fill="'+accent+'"/>'
    : '<path d="M80 43 Q70 8 58 19 M100 43 Q110 8 122 19" fill="none" stroke="'+accent+'" stroke-width="4" stroke-linecap="round"/><circle cx="58" cy="19" r="4" fill="'+accent+'"/><circle cx="122" cy="19" r="4" fill="'+accent+'"/>';
  const accessory=character.id==="brik"
    ? '<path d="M65 37 L76 15 L90 28 L104 15 L115 37" fill="#ffd36d" stroke="#fff1ba" stroke-width="4"/><circle cx="90" cy="19" r="5" fill="#fff"/>'
    : character.id==="pyro"
    ? '<path d="M60 58 Q90 34 120 58" fill="none" stroke="#fff1bd" stroke-width="7"/><circle cx="90" cy="49" r="5" fill="#fff1bd"/>'
    : character.id==="aydinlatici"
    ? '<g transform="translate(120 104) rotate(-12)"><rect x="0" y="0" width="28" height="42" rx="6" fill="#293b52" stroke="#fff0a5" stroke-width="3"/><rect x="6" y="7" width="16" height="8" rx="2" fill="#83f2e5"/><path d="M10 0 L15 -12 L19 0" stroke="#fff0a5" stroke-width="2" fill="none"/><circle cx="14" cy="28" r="4" fill="#fff0a5"/></g>'
    : character.id==="moss"
    ? '<path d="M60 92 Q48 65 34 73 Q42 100 60 106 M120 92 Q132 65 146 73 Q138 100 120 106" fill="#7bcf70" stroke="#d7ffac" stroke-width="3"/>'
    : character.id==="wisp"
    ? '<path d="M58 91 Q90 54 122 91" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="5"/>'
    : '<path d="M60 84 Q90 68 120 84" fill="none" stroke="'+accent+'" stroke-opacity=".75" stroke-width="3"/>';
  const cheek=character.id==="brik"||character.id==="lokum"
    ? '<circle cx="68" cy="66" r="5" fill="#ff9bbf"/><circle cx="112" cy="66" r="5" fill="#ff9bbf"/>'
    : "";
  return '<svg class="fighter-svg roach-svg" viewBox="0 0 180 230" role="img" aria-label="'+character.name+' original cartoon cockroach fighter">'+
    '<ellipse cx="90" cy="211" rx="43" ry="8" fill="#000" opacity=".3"/>'+
    '<g fill="none" stroke="#171b28" stroke-width="9" stroke-linecap="round"><path d="M72 113 L49 139 L34 161 M108 113 L131 139 L146 161 M72 135 L47 167 L34 190 M108 135 L133 167 L146 190 M81 145 L70 181 L62 203 M99 145 L110 181 L118 203"/></g>'+
    '<g fill="none" stroke="'+color+'" stroke-width="5" stroke-linecap="round"><path d="M72 113 L49 139 L34 161 M108 113 L131 139 L146 161 M72 135 L47 167 L34 190 M108 135 L133 167 L146 190 M81 145 L70 181 L62 203 M99 145 L110 181 L118 203"/></g>'+
    '<path d="M56 90 Q90 62 124 90 L132 145 Q90 181 48 145 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="4"/>'+
    '<path d="M90 77 L90 157" stroke="'+accent+'" stroke-opacity=".8" stroke-width="3"/>'+
    '<path d="M57 106 Q90 83 123 106 L120 137 Q90 158 60 137 Z" fill="#162333" fill-opacity=".32" stroke="'+accent+'" stroke-width="2"/>'+
    '<path d="M64 110 Q90 94 116 110" fill="none" stroke="'+accent+'" stroke-width="3"/>'+
    '<path d="M73 48 Q90 33 107 48 L119 72 Q112 95 90 97 Q68 95 61 72 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="4"/>'+
    '<path d="M72 67 Q81 60 87 68 M93 68 Q99 60 108 67" stroke="#101824" stroke-width="8" stroke-linecap="round"/>'+
    '<path d="M75 68 Q81 65 85 69 M95 69 Q101 65 105 68" stroke="#fff8cd" stroke-width="3" stroke-linecap="round"/>'+
    '<path d="M82 82 Q90 88 98 82" fill="none" stroke="#4b2730" stroke-width="2.5" stroke-linecap="round"/>'+
    cheek+antenna+accessory+
    '<path d="M54 112 Q38 99 27 107 M126 112 Q142 99 153 107" stroke="'+accent+'" stroke-width="5" fill="none" stroke-linecap="round"/>'+
    '<circle cx="27" cy="107" r="4" fill="'+accent+'"/><circle cx="153" cy="107" r="4" fill="'+accent+'"/>'+
    '<path d="M54 153 Q90 178 126 153" fill="none" stroke="#161c29" stroke-width="5"/>'+
    '</svg>';
}
function renderHomeHero() {
  const character=selectedCharacter();
  const visual=$("home-hero-visual");
  if(!visual)return;
  setSafeSvg(visual,fighterSvg(character,characterSkin(character.id)));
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
  syncMenuMusic();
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
  const progressBar=$("load-progress");
  const progressLabel=$("load-label");
  const enterButton=$("splash-enter");
  if(!content||!progressBar||!progressLabel||!enterButton){
    console.error("Splash screen is missing required loading elements.");
    $("splash-screen")?.classList.add("hidden");
    $("app-root")?.classList.remove("hidden");
    return;
  }
  const startLoading=()=>{
    if(intro)intro.classList.add("hidden");
    content.classList.remove("hidden");
    progressBar.style.width="0%";
    enterButton.classList.add("hidden");
    const checkpoints=[8,17,26,35,44,53,62,71,80,89];
    let index=0;
    const advance=()=>{
      const value=checkpoints[index++];
      progressBar.style.width=value+"%";
      progressLabel.textContent="Oyun hazırlanıyor · "+value+"%";
      if(value===89){
        window.setTimeout(()=>{
          progressBar.style.width="100%";
          progressLabel.textContent="ARENA HAZIR";
          window.setTimeout(()=>enterGame(),260);
        },2000);
        return;
      }
      if(index<checkpoints.length)window.setTimeout(advance,115);
    };
    window.setTimeout(advance,120);
  };
  progressBar.style.width="0%";
  enterButton.classList.add("hidden");
  content.classList.add("hidden");
  if(!intro){startLoading();return;}
  intro.classList.remove("hidden","is-leaving","is-visible");
  intro.classList.add("is-visible");
  window.setTimeout(()=>{
    intro.classList.remove("is-visible");
    intro.classList.add("is-leaving");
    window.setTimeout(startLoading,520);
  },3000);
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
  syncMenuMusic();
}

const TROPHY_STEPS=[
  {at:250,title:"Diva Sahneye Çıkıyor",reward:"DİVA açılır",character:"brik"},
  {at:350,title:"Kıvılcım Yarışı",reward:"KIVILCIM açılır",character:"kivilcim"},
  {at:600,title:"Miva'nın Enerjisi",reward:"MİVA açılır",character:"pyro"},
  {at:800,title:"Minik Ama Cesur",reward:"MİNİK açılır",character:"minik"},
  {at:1000,title:"Muzo'nun Bahçesi",reward:"MUZO açılır",character:"moss"},
  {at:1250,title:"Paslı'nın Atölyesi",reward:"PASLI açılır",character:"pasli"},
  {at:1600,title:"Şakir Uçuşta",reward:"ŞAKİR açılır",character:"zeph"},
  {at:2000,title:"Kralın Taçı",reward:"KRA(L) BÖCEK açılır",character:"kral"},
  {at:2200,title:"Kasa Anahtarı",reward:"1 Efsanevi Kasa",crate:"void"}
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
function openSkinEquip(id) {
  const select=$("skin-equip-character");
  if(!select)return;
  state.pendingSkinId=id;
  select.replaceChildren();
  CHARACTERS.forEach(character=>{
    const option=document.createElement("option");option.value=character.id;
    option.textContent=character.name+(profile.unlocked.includes(character.id)?"":" · KİLİTLİ");select.append(option);
  });
  $("skin-equip-title").textContent=getSkin(id).name+" kostümünü hangi savaşçıya giydirmek istiyorsun?";
  $("skin-equip-panel").classList.remove("hidden");
}
function confirmSkinEquip() {
  const characterId=$("skin-equip-character").value;
  if(!state.pendingSkinId||!profile.unlocked.includes(characterId))return;
  profile.characterSkins[characterId]=state.pendingSkinId;
  if(characterId===profile.selected)profile.selectedSkin=state.pendingSkinId;
  saveProfile();$("skin-equip-panel").classList.add("hidden");state.pendingSkinId=null;
  renderShop();renderHomeHero();renderCharacters();playSound("reward");
}
function buySkin(id) {
  const skin=getSkin(id);
  if(!profile.ownedSkins.includes(id)){
    if(skin.costCoins>0&&profile.coins<skin.costCoins){$("shop-status").textContent="Yeterli altının yok. Maç kazanarak altın biriktir.";return;}
    if(skin.costGems>0&&profile.gems<skin.costGems){$("shop-status").textContent="Yeterli elmasın yok. Maçlardan elmas kazanabilirsin.";return;}
    profile.coins-=skin.costCoins;profile.gems-=skin.costGems;
    profile.ownedSkins.push(id);saveProfile();playSound("reward");
  }else playSound("select");
  renderShop();openSkinEquip(id);
}
function renderShop() {
  const grid=$("shop-grid");if(!grid)return;
  grid.replaceChildren();
  const activeSkin=characterSkin(profile.selected);
  SKINS.forEach(skin=>{
    const owned=profile.ownedSkins.includes(skin.id);
    const active=activeSkin===skin.id;
    const card=document.createElement("article");card.className="skin-card"+(active?" active":"");
    const swatch=document.createElement("div");swatch.className="skin-swatch";
    swatch.style.setProperty("--skin-color",skin.color||"#6bc7dc");swatch.style.setProperty("--skin-accent",skin.accent||"#c9f7ff");
    const previewCharacter=selectedCharacter();
    setSafeSvg(swatch,fighterSvg(previewCharacter,skin.id));
    const title=document.createElement("h3");title.textContent=skin.name;
    const description=document.createElement("p");
    description.textContent=owned?(active?"SEÇİLİ SAVAŞÇIDA":"Açıldı · Bir savaşçıya giydir"):(skin.costCoins?skin.costCoins+" ALTIN":skin.costGems+" ELMAS");
    const button=document.createElement("button");button.textContent=owned?(active?"SEÇİLİ":"KARAKTERE GİYDİR"):"SATIN AL";
    button.addEventListener("click",()=>buySkin(skin.id));
    card.append(swatch,title,description,button);grid.append(card);
  });
  $("shop-status").textContent="ALTIN: "+profile.coins+" · ELMAS: "+profile.gems+" · Seçili savaşçı: "+selectedCharacter().name;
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
    const trophyLabel=document.createElement("small"); trophyLabel.className="character-trophy-count"; trophyLabel.textContent="🏆 "+(profile.characterTrophies[character.id]||0)+" KUPA";
    const art=document.createElement("div"); art.className="character-art";
    const mini=document.createElement("div"); mini.className="fighter-preview"; setSafeSvg(mini,fighterSvg(character,characterSkin(character.id))); art.append(mini);
    const name=document.createElement("h3"); name.textContent=character.name;
    const desc=document.createElement("p"); desc.textContent=character.role+" · "+character.description;
    const stats=document.createElement("div"); stats.className="character-card-stats"; stats.textContent="HP "+character.hp+"  ·  ATK "+character.damage;
    const select=document.createElement("button"); select.type="button"; select.textContent=owned?(profile.selected===character.id?"SELECTED":"SELECT"):(character.unlockTrophies===null?"KASA ÖDÜLÜ":character.unlockTrophies+" KUPA");
    select.disabled=!owned;
    select.addEventListener("click",()=>{
      if(!owned)return;
      profile.selected=character.id; saveProfile(); renderCharacters(); playSound("select");
    });
    card.append(top,trophyLabel,art,name,desc,stats,select); grid.append(card);
  });

  const detail=$("character-detail");
  if(!detail)return;
  const selected=CHARACTERS.find(character=>character.id===profile.selected&&profile.unlocked.includes(character.id))||CHARACTERS[0];
  const kicker=document.createElement("p"); kicker.className="eyebrow"; kicker.textContent="SEÇİLİ BÖCEK";
  const visual=document.createElement("div"); visual.className="character-detail-art";
  visual.style.setProperty("--hero-color",selected.color);
  setSafeSvg(visual,fighterSvg(selected,characterSkin(selected.id)));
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
  const skillHeading=document.createElement("p"); skillHeading.className="character-detail-heading"; skillHeading.textContent="ÖZEL YETENEKLER";
  const skills=document.createElement("div"); skills.className="character-detail-skills";
  selected.skills.forEach((skill,index)=>{
    const item=document.createElement("div"); item.className="character-detail-skill";
    const icon=document.createElement("b"); icon.textContent=skill.icon;
    const info=document.createElement("span");
    const name=document.createElement("strong"); name.textContent=(index+1)+". "+skill.name;
    const detailLine=document.createElement("small"); detailLine.textContent="DMG "+skill.damage+" · "+skill.cooldown+"s cooldown";
    info.append(name,detailLine); item.append(icon,info); skills.append(item);
  });
  const fight=document.createElement("button"); fight.type="button"; fight.className="primary-btn character-detail-fight"; fight.textContent="BU BÖCEKLE OYNA";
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
  const stages=[
    {at:0,name:"DEMİR KIYISI",sub:"İlk adımlar",icon:"⚒"},
    {at:250,name:"KOR TAPINAĞI",sub:"Kıvılcımlar yükseliyor",icon:"🔥"},
    {at:600,name:"KÖK BAHÇESİ",sub:"Eski güç uyanıyor",icon:"🌿"},
    {at:1000,name:"GÖK KAPISI",sub:"Bulutların ötesi",icon:"☁"},
    {at:1600,name:"YILDIZ UÇURUMU",sub:"Efsane sınırı",icon:"✦"},
    {at:2200,name:"BOŞLUK TAHTI",sub:"En yüksek aşama",icon:"⬢"}
  ];
  const stage=stages.filter(item=>profile.trophies>=item.at).slice(-1)[0]||stages[0];
  const banner=$("trophy-stage-banner");
  if(banner){banner.dataset.stage=String(stages.indexOf(stage));$("trophy-stage-icon").textContent=stage.icon;$("trophy-stage-name").textContent=stage.name;$("trophy-stage-sub").textContent=stage.sub;}
  TROPHY_STEPS.forEach((step,index)=>{
    const claimed=profile.trophyClaims.includes(index);
    const eligible=profile.trophies>=step.at;
    const row=document.createElement("div"); row.className="trophy-step"+(claimed?" claimed":"")+(eligible&&!claimed?" reward-ready":"");
    const icon=document.createElement("div"); icon.className="trophy-icon"; icon.textContent=index===4?"⬢":"♜";
    const info=document.createElement("div");
    const name=document.createElement("b"); name.textContent=step.title;
    if(eligible&&!claimed){const alert=document.createElement("span");alert.className="reward-alert inline-reward-alert";alert.textContent="!";name.append(alert);}
    const detail=document.createElement("small"); detail.textContent=step.at+" KUPA · "+step.reward;
    info.append(name,detail);
    const button=document.createElement("button"); button.className="secondary-btn"; button.textContent=claimed?"ALINDI":eligible?"ÖDÜLÜ AL":"KİLİTLİ"; button.disabled=!eligible||claimed; button.style.minHeight="34px"; button.style.padding="0 12px";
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
  const available=pool.filter(c=>!profile.unlocked.includes(c.id));
  let reward=null;
  if(crateId==="scrap"&&chance<.54)reward=available[0]||null;
  else if(crateId==="relic"&&chance<.78&&available.length)reward=available[Math.floor(Math.random()*available.length)];
  else if(crateId==="cursed"&&chance<.88&&available.length)reward=available[Math.floor(Math.random()*available.length)];
  else if(crateId==="void"&&chance<.95&&available.length)reward=available[Math.floor(Math.random()*available.length)];
  const reveal=$("crate-reveal");
  reveal.classList.remove("rarity-end","rarity-super","rarity-legendary","rarity-coins");
  if(reward){
    const rarityClass=reward.rarity==="Efsanevi"||reward.rarity==="Legendary"?"rarity-legendary":reward.rarity==="Süper Ender"?"rarity-super":"rarity-end";
    reveal.classList.add(rarityClass);
  }else reveal.classList.add("rarity-coins");
  const revealVisual=$("crate-reveal-visual");
  revealVisual.className="crate-reveal-visual silhouette";
  setSafeSvg(revealVisual,reward?fighterSvg(reward,"classic"):"🪙");
  $("crate-reveal-name").textContent="???";
  $("crate-reveal-detail").textContent="KASA AÇILIYOR...";
  reveal.classList.remove("hidden","revealed");
  reveal.classList.add("revealing");
  if(reward){
    grantCharacter(reward.id);
    $("crate-result").textContent="YENİ SAVAŞÇI: "+reward.name+" · "+reward.rarity;
    $("crate-reveal-name").textContent=reward.name;
    $("crate-reveal-detail").textContent=reward.role+" · "+reward.rarity+" savaşçısı açıldı!";
    $("crate-reveal-visual").style.setProperty("--reveal-color",reward.color);
    window.setTimeout(()=>{reveal.classList.remove("revealing");reveal.classList.add("revealed");$("crate-reveal-visual").classList.remove("silhouette");playSound("reward",reward);playBattleLine(reward,"crate-"+reward.id,true);},1700);
  }else{
    const shards=crateId==="void"?300:crateId==="cursed"?180:crateId==="relic"?100:45;
    profile.coins+=shards;
    $("crate-result").textContent=t("crate_duplicate")+" +"+shards+" altın.";
    $("crate-reveal-name").textContent="ALTIN +"+shards;
    $("crate-reveal-detail").textContent="Bu kasadan tekrar savaşçı çıkmadı.";
    $("crate-reveal-visual").style.setProperty("--reveal-color","#e7b84f");
    window.setTimeout(()=>{reveal.classList.remove("revealing");reveal.classList.add("revealed");$("crate-reveal-visual").classList.remove("silhouette");},1700);
  }
  saveProfile();renderCharacters();renderCrates();playSound("crate");
}
function claimDailyGift() {
  const today=new Date().toLocaleDateString("en-CA");
  if(profile.dailyGiftDate===today)return;
  const gifts=[
    {type:"coins",amount:60,label:"60 ALTIN"},{type:"coins",amount:90,label:"90 ALTIN"},
    {type:"gems",amount:5,label:"5 ELMAS"},{type:"crate",amount:1,label:"1 SCRAP KASASI"}
  ];
  const gift=gifts[Math.floor(Math.random()*gifts.length)];
  if(gift.type==="coins")profile.coins+=gift.amount;
  if(gift.type==="gems")profile.gems+=gift.amount;
  if(gift.type==="crate")profile.crates.scrap=(profile.crates.scrap||0)+gift.amount;
  profile.dailyGiftDate=today;saveProfile();renderCrates();
  $("daily-gift-status").textContent="Bugünkü rastgele hediyen: "+gift.label;
  playSound("reward");
}
function claimTrophiesAfterMatch(won) {
  const characterId=profile.selected;
  const current=Math.max(0,Number(profile.characterTrophies[characterId])||0);
  profile.characterTrophies[characterId]=Math.max(0,current+(won?20:-4));
  profile.trophies=Object.values(profile.characterTrophies).reduce((sum,n)=>sum+n,0);
  profile.matches+=1;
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
  const now=audio.currentTime,duration=kind==="super"?2.25:.34,base=character?.voicePitch||110;
  const osc=audio.createOscillator(),sub=audio.createOscillator(),vibrato=audio.createOscillator(),vibratoGain=audio.createGain();
  const filter=audio.createBiquadFilter(),gain=audio.createGain();
  osc.type="sawtooth";sub.type="triangle";filter.type="lowpass";
  filter.frequency.setValueAtTime(kind==="super"?1050:1500,now);
  const start=kind==="super"?base*.72:base*1.25;
  osc.frequency.setValueAtTime(start,now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(54,base*(kind==="super"?1.72:.82)),now+duration*.38);
  osc.frequency.exponentialRampToValueAtTime(Math.max(46,base*.7),now+duration);
  sub.frequency.setValueAtTime(start*.5,now);
  sub.frequency.exponentialRampToValueAtTime(Math.max(38,base*.38),now+duration);
  vibrato.type="sine";vibrato.frequency.value=kind==="super"?7.5:5.2;vibratoGain.gain.value=kind==="super"?7:3.2;
  vibrato.connect(vibratoGain);vibratoGain.connect(osc.frequency);
  gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(kind==="super"?.105:.06,now+.09);
  gain.gain.setValueAtTime(kind==="super"?.085:.045,now+duration*.62);
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  osc.connect(filter);sub.connect(filter);filter.connect(gain);gain.connect(audio.destination);
  osc.start(now);sub.start(now);vibrato.start(now);
  osc.stop(now+duration+.03);sub.stop(now+duration+.03);vibrato.stop(now+duration+.03);
}
function playAnimeShout(character,playerId="you") {
  if(!settings.sound||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;
  const now=performance.now(),last=state.voiceLineTimes[playerId]||0;
  if(now-last<1400)return;
  state.voiceLineTimes[playerId]=now;
  try{
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(character?.superShout||"YAAAA!");
    const voices=window.speechSynthesis.getVoices();
    const voice=voices.find(item=>/^tr(?:-|_)/i.test(item.lang))||voices.find(item=>item.lang?.toLowerCase().startsWith("tr"));
    if(voice)utterance.voice=voice;
    utterance.lang="tr-TR";
    utterance.rate=.72+Math.max(0,Math.min(1,(character?.voicePitch||110)-80))/360;
    utterance.pitch=Math.max(.72,Math.min(1.42,(character?.voicePitch||110)/112));
    utterance.volume=.94;
    window.speechSynthesis.speak(utterance);
  }catch(error){console.warn("Anime-style shout unavailable",error);}
}
function playHurtVoice(player) {
  if(!player)return;
  const now=performance.now(),last=state.voiceCooldowns[player.id]||0;
  if(now-last<650)return;
  state.voiceCooldowns[player.id]=now;
  playVoice("hurt",getCharacter(player.characterId));
}
function playBattleLine(character,playerId="you",force=false) {
  if(!settings.sound||!character?.voiceLines?.length||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;
  const now=performance.now(),last=state.voiceLineTimes?.[playerId]||0;
  if(!force&&now-last<9500)return;
  state.voiceLineTimes=state.voiceLineTimes||Object.create(null);
  state.voiceLineTimes[playerId]=now;
  if(!force&&Math.random()>.24)return;
  const line=character.voiceLines[Math.floor(Math.random()*character.voiceLines.length)];
  try{
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(line);
    const voices=window.speechSynthesis.getVoices();
    const voice=voices.find(item=>/^tr(?:-|_)/i.test(item.lang))||voices.find(item=>item.lang?.toLowerCase().startsWith("tr"));
    if(voice)utterance.voice=voice;
    utterance.lang="tr-TR";
    utterance.rate=Math.max(.78,Math.min(1.16,.9+(character.voicePitch-110)/420));
    utterance.pitch=Math.max(.72,Math.min(1.42,character.voicePitch/112));
    utterance.volume=.84;
    window.speechSynthesis.speak(utterance);
  }catch(error){console.warn("Character voice playback unavailable",error);}
}

const MENU_MUSIC_DB="legend-wars-audio-v1";
let menuMusicUrl="";
function openMusicDatabase(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(MENU_MUSIC_DB,1);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("tracks"))db.createObjectStore("tracks");};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error("Müzik deposu açılamadı."));
  });
}
async function storeMenuMusic(blob,name){
  const db=await openMusicDatabase();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("tracks","readwrite");tx.objectStore("tracks").put({blob,name,updatedAt:Date.now()},"menu");
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("Müzik kaydedilemedi."));
  });
  db.close();
}
async function readMenuMusic(){
  const db=await openMusicDatabase();
  const value=await new Promise((resolve,reject)=>{
    const tx=db.transaction("tracks","readonly"),request=tx.objectStore("tracks").get("menu");
    request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);
  });
  db.close();return value;
}
async function clearMenuMusic(){
  const db=await openMusicDatabase();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("tracks","readwrite");tx.objectStore("tracks").delete("menu");
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
  });db.close();
  const audio=$("menu-music-playback");audio.pause();audio.removeAttribute("src");audio.load();
  if(menuMusicUrl)URL.revokeObjectURL(menuMusicUrl);menuMusicUrl="";
  $("menu-music-status").textContent="Menü müziği kaldırıldı.";
}
function pauseMenuMusic(){
  const audio=$("menu-music-playback");if(audio&&!audio.paused)audio.pause();
}
function syncMenuMusic(){
  const audio=$("menu-music-playback");if(!audio)return;
  const splash=$("splash-screen");
  const splashReady=!splash||splash.classList.contains("hidden");
  const shouldPlay=settings.music&&state.screen==="menu-screen"&&splashReady&&Boolean(audio.src);
  if(!shouldPlay){pauseMenuMusic();return;}
  if(audio.paused)audio.play().catch(()=>{$("menu-music-status")&&($("menu-music-status").textContent="Müzik için ana menüde bir kez dokun.");});
}
async function loadSavedMenuMusic(){
  try{
    const saved=await readMenuMusic();
    if(!saved?.blob)return;
    const audio=$("menu-music-playback");
    if(menuMusicUrl)URL.revokeObjectURL(menuMusicUrl);
    menuMusicUrl=URL.createObjectURL(saved.blob);audio.src=menuMusicUrl;
    $("menu-music-status").textContent="Yüklü: "+(saved.name||"Menü müziği")+" · Yalnızca ana menüde çalar.";
    syncMenuMusic();
  }catch(error){console.warn("Menü müziği yüklenemedi",error);}
}
function bindMenuMusicUpload(){
  $("menu-music-file")?.addEventListener("change",async event=>{
    const file=event.target.files?.[0];if(!file)return;
    if(!file.type.startsWith("audio/")){$("menu-music-status").textContent="Bir ses dosyası seç.";return;}
    if(file.size>15*1024*1024){$("menu-music-status").textContent="Dosya 15 MB'dan küçük olmalı.";event.target.value="";return;}
    try{
      await storeMenuMusic(file,file.name);
      const audio=$("menu-music-playback");
      if(menuMusicUrl)URL.revokeObjectURL(menuMusicUrl);
      menuMusicUrl=URL.createObjectURL(file);audio.src=menuMusicUrl;
      settings.music=true;$("music-toggle").checked=true;saveSettings();
      $("menu-music-status").textContent="Yüklendi: "+file.name+" · Sadece ana menüde çalar.";
      syncMenuMusic();
    }catch(error){$("menu-music-status").textContent="Müzik kaydedilemedi: "+error.message;}
  });
  $("remove-menu-music")?.addEventListener("click",()=>clearMenuMusic().catch(error=>{$("menu-music-status").textContent=error.message;}));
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
  settings.language=normalizeSettings({...settings,language:$("language-select").value}).language;
  settings.graphics=$("graphics-select").value;
  settings.effects=$("effects-select").value;
  settings.sound=$("sound-toggle").checked;
  settings.music=$("music-toggle").checked;
  settings.shake=$("shake-toggle").checked;
  saveSettings();configureCanvasQuality();syncMenuMusic();
  $("settings-status").textContent=t("settings_saved");
}
function addVfx(x,y,color,type,damage=0) {
  const touch=window.matchMedia?.("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
  const count=settings.effects==="low"?0:settings.effects==="high"?(touch?18:32):(touch?10:18);
  const limit=settings.graphics==="low"?70:settings.graphics==="medium"?145:220;
  state.vfx.push({x,y,color,type,life:0,maxLife:type==="skill4"?1.05:type.startsWith("skill")?.82:type==="heavy"?.8:.58,damage});
  if(settings.effects!=="low"){
    for(let i=0;i<count;i++){
      const angle=Math.random()*Math.PI*2;
      const speed=75+Math.random()*205;
      state.vfx.push({particle:true,x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:0,maxLife:.28+Math.random()*.38,color,size:2+Math.random()*4});
    }
  }
  if(state.vfx.length>limit)state.vfx.splice(0,state.vfx.length-limit);
  if(damage>0)state.floatingTexts.push({x,y:y-28,text:"-"+Math.round(damage),life:0,maxLife:.7,color:"#fff1ca"});
  if(settings.shake)state.cameraShake=Math.max(state.cameraShake,Math.min(20,4+damage*.09));
}
function screenPoint(player, cameraX=0) {
  const depth=Number(player.z)||0;
  const scale=.86+(depth+.85)*.085;
  return {x:480+(player.x-cameraX)*78,y:398+depth*27-(Number(player.y)||0)*74,scale};
}
function addAttackTravel(attacker,target,action,damage=0,color=null) {
  if(!attacker||!target)return;
  const from=screenPoint(attacker,state.cameraX||0),to=screenPoint(target,state.cameraX||0);
  const palette=paletteFor(getCharacter(attacker.characterId),attacker.id==="you"||attacker.id===state.socket?.id?characterSkin(attacker.characterId):"classic");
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
  if(event.damage>0)state.animations[target.id]={kind:"hit",until:performance.now()+(event.damage>=95?650:280)};
  if(event.damage>0&&settings.shake)state.cameraShake=Math.max(state.cameraShake,Math.min(18,4+event.damage*.12));
}

function showMatchIntro() {
  const players=getRenderedPlayers();
  if(players.length<2)return false;
  const mine=state.mode==="solo"?players[0]:(players.find(player=>player.id===state.socket?.id)||players[0]);
  const rival=players.find(player=>player!==mine)||players[1];
  const mineCharacter=getCharacter(mine.characterId),rivalCharacter=getCharacter(rival.characterId);
  $("match-intro-player-tag").textContent=t("match_you");
  $("match-intro-opponent-tag").textContent=t("match_opponent");
  $("match-intro-player-name").textContent=mine.name||profile.name;
  $("match-intro-opponent-name").textContent=rival.name||"ARENA RAKİBİ";
  $("match-intro-player-character").textContent=mineCharacter.name+" · "+mineCharacter.role;
  $("match-intro-opponent-character").textContent=rivalCharacter.name+" · "+rivalCharacter.role;
  setSafeSvg($("match-intro-player-art"),fighterSvg(mineCharacter,mine.id==="you"||mine.id===state.socket?.id?characterSkin(mineCharacter.id):"classic"));
  setSafeSvg($("match-intro-opponent-art"),fighterSvg(rivalCharacter,"classic"));
  $("match-intro-kicker").textContent=t("match_found");
  const intro=$("match-intro");intro.classList.remove("hidden","is-visible");void intro.offsetWidth;intro.classList.add("is-visible");
  state.matchIntroUntil=performance.now()+2700;
  window.setTimeout(()=>{if(state.screen==="arena-screen")intro.classList.add("hidden");},2700);
  return true;
}
function startArena(mode) {
  pauseMenuMusic();
  state.mode=mode;state.resultShown=false;state.matchIntroUntil=0;state.vfx.length=0;state.floatingTexts.length=0;state.cameraShake=0;
  state.currentMap=MAPS.find(map=>map.id===profile.selectedMap)||MAPS[0];state.onlineSuperCharge=null;state.superOwnerId=null;
  state.emoteBubbles.length=0;state.lastRender=0;state.renderPositions=Object.create(null);
  $("match-overlay").classList.add("hidden");$("match-intro").classList.add("hidden");$("result-restart-btn")?.classList.add("hidden");
  $("arena-mode").textContent=mode==="solo"?"10 BÖCEKLİ HAYATTA KALMA":"ÇEVRİMİÇİ ARENA";
  $("arena-map-label").textContent=state.currentMap.name+" · 10 SAVAŞÇI";
  $("arena-room").textContent="";
  $("arena-hint").textContent="SOL JOYSTICK: HAREKET · SAĞ: SALDIRI · SÜPER";
  $("match-time").textContent="";updateSkillButtons();showScreen("arena-screen");
  if(mode==="solo"){
    const mapW=1800,mapH=1800,obstacles=[];
    const add=(x,y,w,h,type="wall")=>obstacles.push({x,y,w,h,type,hp:type==="crate"?3:999});
    for(let i=0;i<16;i++){const x=170+(i%4)*480,y=170+Math.floor(i/4)*480;if(Math.abs(x-900)<240&&Math.abs(y-900)<240)continue;add(x,y,95+(i%3)*22,75+(i%2)*25,i%4===0?"crate":"wall");}
    for(const [x,y,w,h] of [[360,470,210,130],[1230,470,210,130],[360,1200,210,130],[1230,1200,210,130],[790,360,220,120],[790,1320,220,120]])add(x,y,w,h,"bush");
    for(const [x,y] of [[550,900],[1250,900],[900,550],[900,1250],[430,430],[1370,1370]])add(x,y,55,55,"crate");
    const spawn=i=>{const t=i/10*4,side=Math.floor(t),f=t-side;if(side===0)return{x:120+f*(mapW-240),y:120};if(side===1)return{x:mapW-120,y:120+f*(mapH-240)};if(side===2)return{x:mapW-120-f*(mapW-240),y:mapH-120};return{x:120,y:mapH-120-f*(mapH-240)};};
    const names=["Sen","Diva","Miva","Muzo","Şakir","Gölge","Aydınlatıcı","Kıvılcım","Minik","Paslı"];
    const players=Array.from({length:10},(_,i)=>{const p=spawn(i),character=i===0?selectedCharacter():selectBotCharacter(CHARACTERS,profile.selected,profile.trophies,profile.level);const f=createFighter(i===0?"you":"bot-"+i,character,p.x/110-10,p.y/110-6,names[i]);f.worldX=p.x;f.worldY=p.y;f.hp=character.hp;f.maxHp=character.hp;f.alive=true;f.kills=0;f.bot=i!==0;f.aiThink=Math.random()*.7;f.angle=Math.random()*Math.PI*2;f.super=0;f.attackCd=.2+Math.random();return f;});
    state.localGame={battleRoyale:true,mapW,mapH,players,obstacles,projectiles:[],end:false,elapsed:0,alive:10,kills:0,zone:{x:mapW/2,y:mapH/2,half:mapW/2,initial:mapW/2,started:false,startAt:60,duration:90},lastHud:0,lightbursts:[]};
    state.cameraX=0;state.cameraY=0;updateBattleRoyaleHud();
  }else state.localGame=null;
  showMatchIntro();playSound("select");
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
  const mine=state.mode==="solo"?players[0]:players.find(p=>p.id===state.socket?.id);
  if(!mine)return;
  const rivals=state.mode==="solo"
    ?(players[1]?[players[1]]:[])
    :players.filter(p=>p.id!==mine.id&&p.hp>0);
  const rival=rivals.sort((a,b)=>
    Math.hypot(mine.x-a.x,(mine.z-a.z)*1.6)-Math.hypot(mine.x-b.x,(mine.z-b.z)*1.6)
  )[0]||null;
  const char=getCharacter(mine.characterId);
  const enemy=rival?getCharacter(rival.characterId):char;
  const alive=state.mode==="online"
    ?players.filter(player=>player.hp>0).length
    :players.filter(player=>player.hp>0).length;
  $("player-label").textContent=profile.name.toUpperCase()+" · "+char.name;
  $("enemy-label").textContent=state.mode==="online"
    ?"KALAN: "+alive+" / "+(state.onlineRoom?.maxPlayers||10)
    :(rival?(rival.name||"RAKİP").toUpperCase()+" · "+enemy.name:"RAKİP");
  $("player-portrait").textContent="";
  $("player-portrait").style.setProperty("--portrait-color",char.color);
  $("player-portrait").dataset.shape=char.shape;
  $("enemy-portrait").textContent="";
  $("enemy-portrait").style.setProperty("--portrait-color",enemy.color);
  $("enemy-portrait").dataset.shape=enemy.shape;
  $("player-health").style.width=Math.max(0,mine.hp/mine.maxHp*100)+"%";
  $("enemy-health").style.width=(state.mode==="online"
    ?alive/Math.max(2,state.onlineRoom?.maxPlayers||10)*100
    :rival?Math.max(0,rival.hp/rival.maxHp*100):0)+"%";
  $("player-hp-label").textContent=Math.ceil(mine.hp).toLocaleString()+" / "+mine.maxHp.toLocaleString();
  $("enemy-hp-label").textContent=state.mode==="online"
    ?(players.length+" / "+(state.onlineRoom?.maxPlayers||10)+" OYUNCU")
    :rival?Math.ceil(rival.hp).toLocaleString()+" / "+rival.maxHp.toLocaleString():"";
  if($("match-time"))$("match-time").textContent="";
  const cooldowns=mine.cooldowns||[0,0,0,0];
  cooldowns.forEach((value,index)=>{
    const node=$("cooldown-"+index);
    node.style.transform="scaleY("+Math.min(1,Math.max(0,value/(char.skills[index].cooldown||1)))+")";
  });
  $("heal-count").textContent=mine.healCharges??3;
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
  const away=Math.sign(target.x-attacker.x||attacker.facing);
  const heavy=action==="skill4"||actual>=100;
  target.knockback=away*(heavy?14:Math.max(target.knockback,3.1+actual*.04));
  if(heavy){
    target.stunnedUntil=performance.now()+Math.max(330,Math.min(820,300+actual*2.5));
    target.vy=Math.max(target.vy,3.2);
    state.animations[target.id]={kind:"hit",until:target.stunnedUntil};
  }
  const palette=paletteFor(getCharacter(attacker.characterId),attacker.id==="you"?characterSkin(attacker.characterId):"classic");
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
  if(!skill||attacker.cooldowns[slot]>0||performance.now()<(attacker.stunnedUntil||0))return;
  if(slot===3&&!charged){
    if(state.superOwnerId&&state.superOwnerId!==attacker.id)return;
    if(!attacker.superCharge){
      state.superOwnerId=attacker.id;
      attacker.superCharge={slot,elapsed:0,duration:2};
      state.animations[attacker.id]={kind:"charge",until:performance.now()+2100};
      playVoice("super",character);playAnimeShout(character,attacker.id);playSound("super",character);
    }
    return;
  }
  if(slot===3&&state.superOwnerId&&state.superOwnerId!==attacker.id)return;
  if(slot===3)state.superOwnerId=null;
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
    applySoloDamage(attacker,target,skill.damage*(attacker.powerScale||1),"skill"+(slot+1));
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
  if(Math.random()<.45)playBattleLine(character,attacker.id);
  playSound(slot===3?"super":"skill",character);
}
function advanceSuperCharge(player,target,dt) {
  if(!player.superCharge)return;
  player.superCharge.elapsed+=dt;
  player.attackAnim=.12;
  state.animations[player.id]={kind:"charge",until:performance.now()+100};
  if(performance.now()<(player.stunnedUntil||0)){player.superCharge=null;if(state.superOwnerId===player.id)state.superOwnerId=null;return;}
  if(player.superCharge.elapsed>=player.superCharge.duration){
    const slot=player.superCharge.slot;player.superCharge=null;soloSkill(player,target,slot,true);
  }
}
function soloBasic(attacker,target) {
  if(attacker.attackCd>0||performance.now()<(attacker.stunnedUntil||0))return;
  attacker.attackCd=.48;
  attacker.attackAnim=.28;
  state.animations[attacker.id]={kind:"basic",until:performance.now()+300};
  playSound("swing",getCharacter(attacker.characterId));
  playBattleLine(getCharacter(attacker.characterId),attacker.id);
  const close=Math.abs(attacker.x-target.x)<1.6&&Math.abs(attacker.z-target.z)<1.05&&Math.abs(attacker.y-target.y)<1.4;
  if(close)applySoloDamage(attacker,target,getCharacter(attacker.characterId).damage*(attacker.powerScale||1),"basic");
}
function doHeal(player) {
  if(player.healCharges<=0||player.healCd>0||performance.now()<(player.stunnedUntil||0))return;
  const healed=Math.min(220*(player.healFactor||1),player.maxHp-player.hp);
  if(healed<=0)return;
  player.healCharges-=1;player.healCd=35;
  player.hp+=healed;
  const p=screenPoint(player,state.cameraX||0);addVfx(p.x,p.y-58,"#8ce3a8","heal",-healed);playSound("heal");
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
function updateBattleRoyaleHud(){
  const game=state.localGame;if(!game?.battleRoyale)return;
  const alive=game.players.filter(p=>p.alive&&p.hp>0).length;
  $("player-label").textContent="HAYATTA KALAN";
  $("enemy-label").textContent=alive+" / 10";
  $("player-hp-label").textContent="SENİN CANIN "+Math.ceil(game.players[0].hp)+" / "+game.players[0].maxHp;
  $("enemy-hp-label").textContent="ELENEN "+(10-alive);
  $("player-health").style.width=Math.max(0,game.players[0].hp/game.players[0].maxHp*100)+"%";
  $("enemy-health").style.width=(alive/10*100)+"%";
  $("match-time").textContent="";
  $("arena-mode").textContent="HAYATTA KALMA · "+alive+" / 10";
  $("arena-room").textContent="ELEME: "+game.kills;
  $("power-label").textContent="SÜPER "+Math.floor(game.players[0].super||0)+"% · KUTULARI KIR, GÜÇLEN";
  let board=document.getElementById("br-player-list");
  if(!board){board=document.createElement("div");board.id="br-player-list";board.className="br-player-list";document.querySelector(".canvas-wrap").appendChild(board);}
  board.replaceChildren();
  game.players.forEach((p,i)=>{
    const row=document.createElement("div");
    row.className=(p.alive?"alive":"out")+(i===0?" me":"");
    const rank=document.createElement("b");rank.textContent=(i+1)+".";
    const name=document.createElement("span");name.textContent=p.name;
    const status=document.createElement("i");status.textContent=p.alive?String(Math.ceil(p.hp)):"ELENDİ";
    row.append(rank,name,status);board.append(row);
  });
}
function brDistance(a,b){return Math.hypot(a.worldX-b.worldX,a.worldY-b.worldY);}
function brShoot(game,attacker,target,superShot=false){
  if(!target||!target.alive||!attacker.alive)return;
  const dx=target.worldX-attacker.worldX,dy=target.worldY-attacker.worldY,len=Math.hypot(dx,dy)||1;
  const character=getCharacter(attacker.characterId),baseAngle=Math.atan2(dy,dx);
  if(superShot){
    for(let i=0;i<3;i++){
      const angle=baseAngle+(i-1)*.13;
      game.projectiles.push({
        x:attacker.worldX,y:attacker.worldY,
        vx:Math.cos(angle)*650,vy:Math.sin(angle)*650,
        owner:attacker.id,damage:Math.round(character.damage*1.9),
        life:1.6,r:14,color:character.accent,super:true,kind:"prism"
      });
    }
  }else{
    game.projectiles.push({
      x:attacker.worldX,y:attacker.worldY,
      vx:dx/len*520,vy:dy/len*520,
      owner:attacker.id,damage:character.damage,
      life:1.5,r:8,color:character.accent,super:false,kind:"orb"
    });
  }
  attacker.angle=baseAngle;
}
function updateBattleRoyale(dt){
  const g=state.localGame;if(!g?.battleRoyale||g.end)return;
  g.elapsed+=dt;
  const me=g.players[0];if(!me.alive)return;
  const input=readMovementInput(state),speed=(getCharacter(me.characterId).speed||3.4)*115;
  me.worldX=Math.max(55,Math.min(g.mapW-55,me.worldX+input.x*speed*dt));
  me.worldY=Math.max(55,Math.min(g.mapH-55,me.worldY+input.z*speed*dt));
  me.angle=Math.atan2(input.z,input.x);
  for(const o of g.obstacles){
    if(o.type==="bush")continue;
    const cx=Math.max(o.x,Math.min(me.worldX,o.x+o.w)),cy=Math.max(o.y,Math.min(me.worldY,o.y+o.h));
    const dx=me.worldX-cx,dy=me.worldY-cy;
    if(dx*dx+dy*dy<32*32){me.worldX-=input.x*speed*dt;me.worldY-=input.z*speed*dt;}
  }
  if(me.attackCd>0)me.attackCd-=dt;
  if((state.held.has("attack")||state.keys.has(settings.bindings.attack))&&me.attackCd<=0){
    const target=g.players.filter(p=>p!==me&&p.alive).sort((a,b)=>brDistance(me,a)-brDistance(me,b))[0];
    if(target&&brDistance(me,target)<570){brShoot(g,me,target,false);me.attackCd=.42;}
  }
  if(state.pendingSkill===3||state.held.has("skill-3")){
    if((me.super||0)>=100){
      const targets=g.players.filter(p=>p!==me&&p.alive).sort((a,b)=>brDistance(me,a)-brDistance(me,b)).slice(0,3);
      targets.forEach(t=>brShoot(g,me,t,true));me.super=0;
    }
  }
  state.pendingSkill=-1;state.pendingHeal=false;state.pendingJump=false;
  for(const bot of g.players.slice(1)){
    if(!bot.alive)continue;
    bot.aiThink-=dt;bot.attackCd-=dt;
    const target=g.players.filter(p=>p.alive&&p!==bot).sort((a,b)=>brDistance(bot,a)-brDistance(bot,b))[0];
    if(!target)continue;
    const dx=target.worldX-bot.worldX,dy=target.worldY-bot.worldY,d=Math.hypot(dx,dy)||1;
    if(bot.aiThink<=0){bot.aiThink=.35+Math.random()*.45;bot.angle=Math.atan2(dy,dx);bot.aiMove=Math.random()<.22?-1:1;}
    const pace=(getCharacter(bot.characterId).speed||3.2)*82;
    const factor=d>280?1:d<160?-.65:.15;
    bot.worldX=Math.max(45,Math.min(g.mapW-45,bot.worldX+dx/d*pace*dt*factor));
    bot.worldY=Math.max(45,Math.min(g.mapH-45,bot.worldY+dy/d*pace*dt*factor));
    if(bot.attackCd<=0&&d<510){brShoot(g,bot,target,false);bot.attackCd=1.1+Math.random()*.8;}
    if(Math.random()<dt*.025)bot.super=Math.min(100,(bot.super||0)+2);
  }
  for(const shot of g.projectiles){
    shot.life-=dt;
    shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;
    const hitRadius=shot.r||8;
    const victim=g.players.find(p=>p.alive&&p.id!==shot.owner&&Math.hypot(p.worldX-shot.x,p.worldY-shot.y)<(hitRadius+19));
    if(victim){
      victim.hp=Math.max(0,victim.hp-shot.damage);
      const owner=g.players.find(p=>p.id===shot.owner);
      if(owner?.id==="you")me.super=Math.min(100,(me.super||0)+(shot.super?0:18));
      if(victim.hp<=0){victim.alive=false;if(owner){owner.kills=(owner.kills||0)+1;if(owner.id==="you")g.kills++;}}
      shot.life=0;
    }
    const crate=g.obstacles.find(o=>o.type==="crate"&&shot.x>o.x-8&&shot.x<o.x+o.w+8&&shot.y>o.y-8&&shot.y<o.y+o.h+8);
    if(crate){crate.hp--;shot.life=0;if(crate.hp<=0){crate.type="broken";me.super=Math.min(100,(me.super||0)+12);me.hp=Math.min(me.maxHp,me.hp+75);}}
  }
  g.projectiles=g.projectiles.filter(p=>p.life>0&&p.x>0&&p.y>0&&p.x<g.mapW&&p.y<g.mapH);
  if(!g.zone.started&&g.elapsed>=g.zone.startAt)g.zone.started=true;
  if(g.zone.started){
    const progress=Math.min(1,(g.elapsed-g.zone.startAt)/g.zone.duration);g.zone.half=g.zone.initial*(1-progress);
    for(const p of g.players){
      if(!p.alive)continue;const z=g.zone.half;
      if(p.worldX<g.zone.x-z||p.worldX>g.zone.x+z||p.worldY<g.zone.y-z||p.worldY>g.zone.y+z){
        p.hp=Math.max(0,p.hp-32*dt);if(p.hp<=0)p.alive=false;
      }
    }
  }
  g.alive=g.players.filter(p=>p.alive).length;
  if(me.hp<=0||!me.alive){g.end=true;finishBattleRoyale(false);}
  else if(g.alive<=1){g.end=true;finishBattleRoyale(true);}
  if(performance.now()-g.lastHud>160){updateBattleRoyaleHud();g.lastHud=performance.now();}
}
function finishBattleRoyale(won){
  if(state.resultShown)return;state.resultShown=true;
  const g=state.localGame,rank=g.players.filter(p=>p.alive).length?g.players.filter(p=>p.alive).length+1:10;
  if(won){profile.wins++;profile.crates.relic=(profile.crates.relic||0)+1;addProgress(120,30,5);}
  else{profile.losses++;addProgress(Math.max(25,90-rank*6),Math.max(0,12-rank),rank<=4?2:0);}
  profile.matches++;saveProfile();renderTrophies();renderCrates();renderPass();
  $("result-kicker").textContent="10 BÖCEKLİ HAYATTA KALMA";
  $("match-result").textContent=won?"ZAFER":"ELENDİN";
  $("match-detail").textContent="Sıralama: "+rank+". · Eleme: "+g.kills+" · "+(won?"120 XP ve ödül kazandın.":"Maç ödüllerin hesabına eklendi.");
  $("match-overlay").classList.remove("hidden");$("result-restart-btn")?.classList.remove("hidden");
}
function drawBattleRoyale(now){
  const g=state.localGame;if(!g?.battleRoyale)return;
  const me=g.players[0],cw=960,ch=540,scale=Math.min(cw/900,ch/620);
  const camX=Math.max(0,Math.min(g.mapW-cw/scale,me.worldX-cw/scale/2));
  const camY=Math.max(0,Math.min(g.mapH-ch/scale,me.worldY-ch/scale/2));
  state.cameraX=camX/110;state.cameraY=camY/110;
  ctx.fillStyle="#172b35";ctx.fillRect(0,0,cw,ch);ctx.save();ctx.scale(scale,scale);ctx.translate(-camX,-camY);
  for(let y=Math.floor(camY/110)*110;y<camY+ch/scale+110;y+=110)for(let x=Math.floor(camX/110)*110;x<camX+cw/scale+110;x+=110){
    ctx.fillStyle=((x/110+y/110)%2===0)?"#31594a":"#2d5145";ctx.fillRect(x,y,110,110);
    ctx.strokeStyle="#8bbd8750";ctx.lineWidth=2;ctx.strokeRect(x+3,y+3,104,104);
  }
  ctx.strokeStyle="#c2b47a55";ctx.lineWidth=34;ctx.beginPath();ctx.moveTo(100,g.mapH/2);ctx.lineTo(g.mapW-100,g.mapH/2);ctx.moveTo(g.mapW/2,100);ctx.lineTo(g.mapW/2,g.mapH-100);ctx.stroke();
  if(g.zone.started){const z=g.zone.half;ctx.fillStyle="#bd4c8b30";ctx.fillRect(0,0,g.mapW,g.mapH);ctx.clearRect(g.zone.x-z,g.zone.y-z,z*2,z*2);ctx.strokeStyle="#ef78bd";ctx.lineWidth=9;ctx.strokeRect(g.zone.x-z,g.zone.y-z,z*2,z*2);}
  for(const o of g.obstacles){
    if(o.x<camX-160||o.y<camY-160||o.x>camX+cw/scale+160||o.y>camY+ch/scale+160||o.type==="broken")continue;
    if(o.type==="bush"){
      ctx.fillStyle="#267a43";ctx.beginPath();ctx.roundRect(o.x,o.y,o.w,o.h,24);ctx.fill();
      for(let i=0;i<9;i++){ctx.fillStyle="#48a85c";ctx.beginPath();ctx.arc(o.x+10+(i*37)%Math.max(20,o.w-15),o.y+15+(i*23)%Math.max(20,o.h-20),17,0,Math.PI*2);ctx.fill();}
    }else{
      ctx.fillStyle=o.type==="crate"?"#a66a3b":"#687b87";ctx.fillRect(o.x,o.y,o.w,o.h);
      ctx.strokeStyle=o.type==="crate"?"#e3b76a":"#a8c1c9";ctx.lineWidth=5;ctx.strokeRect(o.x+3,o.y+3,o.w-6,o.h-6);
      if(o.type==="crate"){ctx.beginPath();ctx.moveTo(o.x+8,o.y+8);ctx.lineTo(o.x+o.w-8,o.y+o.h-8);ctx.moveTo(o.x+o.w-8,o.y+8);ctx.lineTo(o.x+8,o.y+o.h-8);ctx.stroke();}
    }
  }
  for(const shot of g.projectiles){
    ctx.save();ctx.translate(shot.x,shot.y);
    const pulse=1+Math.sin(now*.025+shot.x*.01)*.16;
    ctx.globalAlpha=.9;ctx.fillStyle=shot.color;ctx.shadowColor=shot.color;ctx.shadowBlur=18;
    ctx.beginPath();ctx.arc(0,0,(shot.r||8)*pulse,0,Math.PI*2);ctx.fill();
    ctx.shadowBlur=0;ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.globalAlpha=.8;
    ctx.beginPath();ctx.arc(0,0,(shot.r||8)*pulse+5,now*.006,now*.006+Math.PI*1.5);ctx.stroke();
    ctx.restore();
  }
  for(const p of g.players){
    if(!p.alive)continue;
    ctx.save();ctx.translate(p.worldX,p.worldY);ctx.rotate(p.angle||0);
    ctx.fillStyle="#07131c88";ctx.beginPath();ctx.ellipse(0,17,25,11,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=getCharacter(p.characterId).color;
    if(p.characterId==="aydinlatici"){
      const glow=ctx.createRadialGradient(0,-4,3,0,-4,38);glow.addColorStop(0,"#fffbd0");glow.addColorStop(.4,"#ffe875");glow.addColorStop(1,"#e6bd4500");
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,-2,38,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#e6bd45";ctx.beginPath();ctx.ellipse(0,0,25,19,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#fff4b0";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-10,-13);ctx.quadraticCurveTo(-22,-39,-29,-25);ctx.moveTo(10,-13);ctx.quadraticCurveTo(22,-39,29,-25);ctx.stroke();
      ctx.fillStyle="#fff";ctx.fillRect(-13,-5,7,5);ctx.fillRect(6,-5,7,5);
    }else{
      ctx.beginPath();ctx.arc(0,0,p.id==="you"?24:20,0,Math.PI*2);ctx.fill();
    }
    ctx.strokeStyle=p.id==="you"?"#ffe26b":"#e8f2e9";ctx.lineWidth=p.id==="you"?6:3;ctx.stroke();
    ctx.fillStyle="#101a25";ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#fff";ctx.font="bold 14px Arial";ctx.textAlign="center";ctx.fillText(p.name,0,-34);
    ctx.fillStyle="#10131a";ctx.fillRect(-23,-29,46,6);ctx.fillStyle="#69e28b";ctx.fillRect(-23,-29,46*Math.max(0,p.hp/p.maxHp),6);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle="#0b1728d9";ctx.fillRect(820,14,126,86);ctx.strokeStyle="#d8e7d5";ctx.strokeRect(820,14,126,86);
  for(const p of g.players){if(!p.alive)continue;ctx.fillStyle=p.id==="you"?"#ffe16a":"#ff7676";ctx.beginPath();ctx.arc(820+p.worldX/g.mapW*126,14+p.worldY/g.mapH*86,3.5,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle="#fff";ctx.font="bold 12px Arial";ctx.textAlign="left";ctx.fillText("HARİTA",825,115);
  ctx.fillStyle="#fff";ctx.font="bold 18px Arial";ctx.fillText("KALAN: "+g.alive+"/10",18,30);
  if(!g.zone.started){ctx.font="bold 13px Arial";ctx.fillText("GAZIN GELMESİNE: "+Math.ceil(g.zone.startAt-g.elapsed)+" sn",18,52);}
  else{ctx.font="bold 13px Arial";ctx.fillText("GÜVENLİ ALAN DARALIYOR",18,52);}
  if(performance.now()<state.matchIntroUntil){
    ctx.fillStyle="#07131dcc";ctx.fillRect(285,205,390,110);ctx.textAlign="center";ctx.fillStyle="#ffe16b";ctx.font="900 29px Arial";ctx.fillText("10 SAVAŞÇI",480,250);ctx.fillStyle="#fff";ctx.font="bold 16px Arial";ctx.fillText("SON HAYATTA KALAN KAZANIR",480,283);
  }
}

function updateSolo(dt) {
  const game=state.localGame;if(!game||game.end)return;
  if(performance.now()<state.hitStopUntil)return;
  game.elapsed+=dt;game.remaining=Math.max(0,game.remaining-dt);
  const player=game.players[0],bot=game.players[1];
  const move=readMovementInput(state);
  moveFighter(player,dt,move,getCharacter);
  player.guard=state.held.has("guard")||state.keys.has(settings.bindings.guard);
  if(state.pendingJump&&player.y<=.001)player.vy=6.4;
  if(state.held.has("attack")||state.keys.has(settings.bindings.attack))soloBasic(player,bot);
  if(state.pendingSkill>=0)soloSkill(player,bot,state.pendingSkill);
  if(state.pendingHeal)doHeal(player);
  state.pendingSkill=-1;state.pendingHeal=false;state.pendingJump=false;
  advanceSuperCharge(player,bot,dt);

  updateEnemyAI({
    player,bot,dt,state,getCharacter,
    moveFighter:(fighter,delta,vector)=>moveFighter(fighter,delta,vector,getCharacter),
    doBasic:soloBasic,doSkill:soloSkill,doHeal,advanceSuperCharge
  });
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
  $("result-restart-btn")?.classList.toggle("hidden",state.mode!=="solo");
  if(won)playSound("reward");
}

function currentAuthToken(){
  try{return localStorage.getItem("legend-wars-auth-token")||"";}catch{return "";}
}
function emitSocial(event,data={}){
  const socket=connectSocket();
  if(!socket)return false;
  if(socket.connected){socket.emit(event,data);return true;}
  if(socket instanceof BrowserRoomSocket){socket.emit(event,data);return true;}
  $("account-status").textContent="Sunucuya bağlanılıyor. Tekrar dene.";
  return false;
}
function showAccountStatus(message){
  const node=$("account-status");if(node)node.textContent=message;
}
function renderAccount(account){
  state.account=account||null;
  const label=account?account.displayName+" (@"+account.username+")":"Misafir";
  if($("account-status-name"))$("account-status-name").textContent=label;
  $("account-logout-btn")?.classList.toggle("hidden",!account);
  if(account){
    try{if(account.authToken)localStorage.setItem("legend-wars-auth-token",account.authToken);}catch{}
    if(account.displayName&&profile.name!==account.displayName){profile.name=account.displayName;saveProfile();$("player-name").value=profile.name;}
    showAccountStatus("Giriş yapıldı: "+account.username);
    if(state.socket?.connected||state.socket instanceof BrowserRoomSocket){
      state.socket.emit("friends:list");
      state.socket.emit("group:state");
    }
    $("account-password")&&($("account-password").value="");
    const inviteHost=$("group-invite-list");
    if(inviteHost){
      inviteHost.replaceChildren();
      (account.invites||[]).forEach(invite=>{
        const button=document.createElement("button");button.className="primary-btn";
        button.textContent="DAVETİ KABUL ET · "+invite.name;
        button.addEventListener("click",()=>emitSocial("group:accept",{code:invite.code}));
        inviteHost.append(button);
      });
    }
  }else{
    try{localStorage.removeItem("legend-wars-auth-token");}catch{}
    showAccountStatus("Oturum kapalı.");
  }
}
function renderFriends(data){
  state.friendsData=data||{friends:[],incoming:[]};
  const friends=$("friend-list"),requests=$("friend-request-list");
  if(!friends||!requests)return;
  friends.replaceChildren();requests.replaceChildren();
  for(const friend of data.friends||[]){
    const row=document.createElement("div");row.className="social-row";
    const label=document.createElement("span");label.textContent=friend.displayName+" (@"+friend.username+")";
    const invite=document.createElement("button");invite.className="secondary-btn";invite.textContent="TAKIMA DAVET";invite.addEventListener("click",()=>emitSocial("group:invite",{username:friend.username}));
    const remove=document.createElement("button");remove.className="copy-btn";remove.textContent="SİL";remove.addEventListener("click",()=>emitSocial("friends:remove",{username:friend.username}));
    row.append(label,invite,remove);friends.append(row);
  }
  if(!friends.childElementCount){const empty=document.createElement("p");empty.className="muted";empty.textContent="Henüz arkadaşın yok.";friends.append(empty);}
  for(const request of data.incoming||[]){
    const row=document.createElement("div");row.className="social-row";
    const label=document.createElement("span");label.textContent=request.displayName+" (@"+request.username+")";
    const accept=document.createElement("button");accept.className="primary-btn";accept.textContent="KABUL ET";accept.addEventListener("click",()=>emitSocial("friends:accept",{username:request.username}));
    row.append(label,accept);requests.append(row);
  }
  if(!requests.childElementCount){const empty=document.createElement("p");empty.className="muted";empty.textContent="Bekleyen istek yok.";requests.append(empty);}
}
function renderGroup(group){
  state.groupData=group||null;
  $("group-panel")?.classList.toggle("hidden",!group);
  if(!group)return;
  $("group-name-label").textContent=group.name;
  $("group-code-label").textContent=group.code;
  $("group-rename").value=group.name;
  const list=$("group-member-list");list.replaceChildren();
  for(const member of group.members||[]){
    const row=document.createElement("div");row.className="social-row";
    const label=document.createElement("span");label.textContent=(member.online?"● ":"○ ")+member.displayName+" (@"+member.username+")"+(member.isOwner?" · KURUCU":"");
    row.append(label);list.append(row);
  }
}
function resumeAccount(){
  const token=currentAuthToken();
  if(token)state.socket?.emit("account:resume",{token});
}
function doAccountAction(kind){
  const username=$("account-username").value.trim().toLowerCase();
  const password=$("account-password").value;
  const displayName=profile.name;
  emitSocial(kind==="register"?"account:register":"account:login",{username,password,displayName});
}

function connectSocket() {
  if(!state.socket) {
    state.socket = window.io
      ? window.io({reconnection:true,timeout:8000})
      : new BrowserRoomSocket();
    state.socket.on("connect",()=>{$("online-status").textContent=t("connected");resumeAccount();});
    state.socket.on("connect_error",()=>{$("online-status").textContent=t("not_connected");});
    state.socket.on("room:created",({code})=>{
      state.roomCode=code;
      $("created-code").textContent=code;
      $("room-code-box").classList.remove("hidden");
      $("start-room-btn")?.classList.add("hidden");
      $("online-status").textContent=t("room_created");
    });
    state.socket.on("room:joined",({code})=>{
      state.roomCode=code;
      $("online-status").textContent=t("waiting");
    });
    state.socket.on("match:start",()=>{state.onlineMatchStarting=true;});
    state.socket.on("room:state",(room)=>{
      state.onlineRoom=room;
      (room.players||[]).forEach((player)=>{
        player.guard=player.guarding===true;
        player.shieldUntil=player.shield?performance.now()+130:0;
      });
      const count=(room.players||[]).length;
      const roster=$("online-room-roster");
      if(roster){
        roster.replaceChildren();
        (room.players||[]).forEach((player,index)=>{
          const row=document.createElement("div");row.className="social-row";
          const name=document.createElement("span");name.textContent=(index+1)+". "+player.name+" · "+getCharacter(player.characterId).name;
          const marker=document.createElement("b");marker.textContent=player.id===room.hostId?"KURUCU":"OYUNCU";
          row.append(name,marker);roster.append(row);
        });
      }
      const isHost=room.hostId===state.socket?.id;
      const canStart=room.status==="waiting"&&isHost&&count>=2;
      $("start-room-btn")?.classList.toggle("hidden",!canStart);
      if($("start-room-btn"))$("start-room-btn").textContent="MAÇI BAŞLAT · "+count+"/10";
      if(room.status==="waiting"&&state.screen!=="arena-screen"){
        $("online-status").textContent="ODADA "+count+"/10 OYUNCU · "+(isHost?"En az 2 kişi olunca maçı başlatabilirsin.":"Oda kurucusunun maçı başlatması bekleniyor.");
      }
      if(room.status==="playing"&&(state.screen!=="arena-screen"||state.mode!=="online"))startArena("online");
      updateHud();
    });
    state.socket.on("combat:fx",onCombatFx);
    state.socket.on("game:emote",({playerId,emoji})=>{
      if(!["😎","😂","👏","⚡","🔥","😈","💪"].includes(emoji))return;
      state.emoteBubbles.push({id:playerId,emoji,life:0,maxLife:1.8});
    });
    state.socket.on("room:error",({message})=>{
      $("online-status").textContent=message||"Room error";
      if(state.screen==="arena-screen")showScreen("online-screen");
    });
    state.socket.on("match:end",(data)=>{
      const won=data.winnerId===null?null:data.winnerId===state.socket.id;
      finishMatch(won,data.reason||"last-player");
    });
    state.socket.on("account:ready",(account)=>renderAccount(account));
    state.socket.on("account:error",({message})=>{
      const value=message||"Hesap hatası.";showAccountStatus(value);
      if($("friends-status")&&state.screen==="friends-screen")$("friends-status").textContent=value;
      if($("group-status")&&state.screen==="group-screen")$("group-status").textContent=value;
    });
    state.socket.on("account:logged-out",()=>renderAccount(null));
    state.socket.on("friends:state",(data)=>renderFriends(data));
    state.socket.on("friends:error",({message})=>{$("friends-status").textContent=message||"Arkadaş işlemi başarısız.";});
    state.socket.on("friends:request",({username,displayName})=>{$("friends-status").textContent=(displayName||username)+" sana arkadaşlık isteği gönderdi.";state.socket.emit("friends:list");});
    state.socket.on("group:state",(group)=>renderGroup(group));
    state.socket.on("group:error",({message})=>{$("group-status").textContent=message||"Takım işlemi başarısız.";});
    state.socket.on("group:invite",({code,name,from})=>{
      $("group-status").textContent=(from||"Bir arkadaşın")+" seni "+(name||"bir takıma")+" davet etti. Kod: "+code;
      const accept=document.createElement("button");accept.className="primary-btn";accept.textContent="DAVETİ KABUL ET";
      accept.addEventListener("click",()=>state.socket.emit("group:accept",{code}));
      $("group-invite-list").replaceChildren(accept);
    });
    state.socket.on("group:invite-sent",({username})=>{$("group-status").textContent=username+" oyuncusuna takım daveti gönderildi.";});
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
function startRoom() {
  const socket=connectSocket();
  if(!socket?.connected)return;
  $("online-status").textContent="Maç başlatılıyor…";
  socket.emit("room:start",{});
}
function sendOnlineInput(now) {
  if(!state.socket?.connected||state.onlineRoom?.status!=="playing")return;
  if(now-state.lastNetworkSend<GAME_CONFIG.onlineInputIntervalMs)return;
  state.lastNetworkSend=now;
  const move=readMovementInput(state);
  if(state.pendingSkill===3&&!state.onlineSuperCharge){
    state.onlineSuperCharge={started:now,elapsed:0};
    playVoice("super",selectedCharacter());playAnimeShout(selectedCharacter(),state.socket?.id||"you");playSound("super",selectedCharacter());
  }
  let skillToSend=state.pendingSkill;
  if(state.onlineSuperCharge){
    state.onlineSuperCharge.elapsed=(now-state.onlineSuperCharge.started)/1000;
    if(state.onlineSuperCharge.elapsed>=2){skillToSend=3;state.onlineSuperCharge=null;}
    else skillToSend=-1;
  }
  state.socket.emit("game:input",{
    x:move.x,z:move.z,jump:state.pendingJump,
    attack:state.held.has("attack")||state.keys.has(settings.bindings.attack),
    skill:skillToSend,guard:state.held.has("guard")||state.keys.has(settings.bindings.guard),
    heal:state.pendingHeal
  });
  state.pendingJump=false;state.pendingSkill=-1;state.pendingHeal=false;
}
function leaveArena() {
  state.keys.clear();state.held.clear();state.stick={x:0,z:0};state.pendingSkill=-1;state.pendingHeal=false;state.pendingJump=false;
  if(state.socket&&state.mode==="online")state.socket.emit("room:leave");
  state.onlineRoom=null;state.roomCode="";state.localGame=null;state.onlineSuperCharge=null;state.matchIntroUntil=0;
  $("match-intro")?.classList.add("hidden");$("emote-picker")?.classList.add("hidden");
  state.currentMap=MAPS.find(map=>map.id===profile.selectedMap)||MAPS[0];
  showScreen("menu-screen");
  syncMenuMusic();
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
  $("heal-count").textContent=player.healCharges??3;
}

function drawOpenPalm(x,y,side,color) {
  ctx.save();ctx.strokeStyle=color;ctx.lineWidth=2.1;ctx.lineCap="round";ctx.shadowColor=color;ctx.shadowBlur=settings.graphics==="low"?0:5;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+side*4,y-8);ctx.lineTo(x+side*7,y-17);
  ctx.moveTo(x+side*2,y-7);ctx.lineTo(x+side*1,y-19);
  ctx.moveTo(x-side*1,y-7);ctx.lineTo(x-side*4,y-17);
  ctx.moveTo(x-side*4,y-3);ctx.lineTo(x-side*9,y-12);ctx.stroke();ctx.restore();
}
function drawHybridDetails(character,color,accent) {
  ctx.save();
  // Cockroach shell, wing plates, antennae and six-legged silhouette.
  ctx.fillStyle=color;ctx.strokeStyle=accent;ctx.lineWidth=2.4;
  ctx.beginPath();ctx.ellipse(0,-82,20,31,-.08,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle="#ffffff22";ctx.beginPath();ctx.ellipse(-6,-91,6,15,-.3,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=accent;ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(0,-108);ctx.lineTo(0,-57);ctx.stroke();
  for(const side of [-1,1]){
    ctx.strokeStyle="#111827";ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(side*7,-101);ctx.lineTo(side*22,-88);ctx.lineTo(side*31,-71);ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(side*7,-101);ctx.lineTo(side*22,-88);ctx.lineTo(side*31,-71);ctx.stroke();
    ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(side*31,-71);ctx.lineTo(side*42,-66);ctx.stroke();
  }
  ctx.strokeStyle=accent;ctx.lineWidth=3;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(-5,-139);ctx.quadraticCurveTo(-17,-158,-23,-150);ctx.moveTo(5,-139);ctx.quadraticCurveTo(17,-158,23,-150);ctx.stroke();
  if(character.id==="brik"||character.id==="lokum"){
    ctx.fillStyle=character.id==="brik"?"#ffe19a":"#ffd5e1";
    ctx.beginPath();ctx.arc(0,-151,6,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-151,9,0,Math.PI*2);ctx.stroke();
  }
  if(character.id==="aydinlatici"){
    ctx.save();ctx.translate(28,-105);ctx.rotate(-.18);
    ctx.fillStyle="#26384d";ctx.strokeStyle="#fff0a5";ctx.lineWidth=2.5;
    ctx.beginPath();ctx.roundRect(-8,-15,16,30,4);ctx.fill();ctx.stroke();
    ctx.fillStyle="#8ff7e1";ctx.fillRect(-5,-10,10,6);
    ctx.fillStyle="#fff0a5";ctx.beginPath();ctx.arc(0,6,3,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#fff0a5";ctx.beginPath();ctx.moveTo(-2,-15);ctx.lineTo(2,-22);ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
function drawEmoteBubbles() {
  for(let i=state.emoteBubbles.length-1;i>=0;i--){
    const bubble=state.emoteBubbles[i];bubble.life+=1/60;
    if(bubble.life>=bubble.maxLife){state.emoteBubbles.splice(i,1);continue;}
    const player=getRenderedPlayers().find(item=>item.id===bubble.id);
    const point=screenPoint(player||bubble,state.cameraX||0);
    ctx.save();ctx.globalAlpha=Math.min(1,(bubble.maxLife-bubble.life)*2);ctx.fillStyle="#f7faff";ctx.strokeStyle="#5b728d";ctx.lineWidth=2;
    ctx.beginPath();ctx.roundRect(point.x-21,point.y-190-bubble.life*8,42,35,12);ctx.fill();ctx.stroke();
    ctx.font="22px Arial";ctx.textAlign="center";ctx.fillStyle="#101827";ctx.fillText(bubble.emoji,point.x,point.y-165-bubble.life*8);ctx.restore();
  }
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
  // Original bright environments for each cockroach arena.
  if(map.id==="reef"){
    // Kitchen shelves, jars and a giant plate.
    for(let i=0;i<6;i++){
      const x=44+i*165;
      ctx.fillStyle=i%2?"#76553f":"#9b6b45";ctx.fillRect(x,112,96,13);
      ctx.fillStyle="#ffd78a";ctx.fillRect(x+12,71,22,41);
      ctx.fillStyle="#65c8c4";ctx.fillRect(x+42,79,28,33);
      ctx.fillStyle="#f9a65e";ctx.beginPath();ctx.arc(x+23,71,11,Math.PI,0);ctx.fill();
      ctx.fillStyle="#c9f2e4";ctx.fillRect(x+48,85,16,4);
    }
    ctx.fillStyle="#d8d5c1";ctx.beginPath();ctx.ellipse(480,250,225,48,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#fff0c6";ctx.lineWidth=7;ctx.stroke();
  }else if(map.id==="ember"){
    // Balcony railing, flower pots and warm sunset lamps.
    ctx.strokeStyle="#d0a27a";ctx.lineWidth=13;ctx.beginPath();ctx.moveTo(22,240);ctx.lineTo(938,240);ctx.stroke();
    for(let i=0;i<7;i++){
      const x=70+i*135;
      ctx.fillStyle="#b66d4b";ctx.fillRect(x,181,40,48);
      ctx.fillStyle=i%2?"#77cf75":"#e5a9b7";ctx.beginPath();ctx.arc(x+20,165,21,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#88d989";ctx.beginPath();ctx.ellipse(x+7,148,12,22,-.5,0,Math.PI*2);ctx.ellipse(x+32,146,12,22,.5,0,Math.PI*2);ctx.fill();
    }
  }else if(map.id==="neon"){
    // Colorful night-market awnings and glowing signboards.
    for(let i=0;i<8;i++){
      const x=15+i*122,y=76+(i%2)*24;
      ctx.fillStyle=i%2?"#e77bb2":"#70dcd3";ctx.fillRect(x,y,82,54);
      ctx.fillStyle="#fff0b5";ctx.fillRect(x+7,y+12,68,5);
      ctx.fillStyle="#151b3d";ctx.fillRect(x+9,y+26,64,22);
      ctx.fillStyle=map.accent;ctx.fillRect(x+17,y+32,48,4);
    }
  }else if(map.id==="grove"){
    // Garden leaves and soft stepping stones.
    for(let i=0;i<11;i++){
      const x=24+i*92,y=155+(i%3)*18;
      ctx.fillStyle=i%2?"#4a9a67":"#78b96b";
      ctx.beginPath();ctx.ellipse(x,y,20,37,(i%2?-.5:.5),0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#d8f2a8";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y+26);ctx.lineTo(x+2,y-20);ctx.stroke();
    }
  }else{
    // Toy workshop shelves, colorful blocks and soft glowing crystals.
    for(let i=0;i<9;i++){
      const x=28+i*110,y=135+(i%2)*28;
      ctx.fillStyle=["#f3a85e","#71d2c7","#8c9fea","#ef8db7"][i%4];
      ctx.fillRect(x,y,54,56);
      ctx.strokeStyle="#fff1c4";ctx.lineWidth=3;ctx.strokeRect(x,y,54,56);
      ctx.fillStyle="#fff9de";ctx.beginPath();ctx.arc(x+27,y+28,8,0,Math.PI*2);ctx.fill();
    }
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
function drawCharacterFace(character,color,accent,now) {
  ctx.save();ctx.translate(0,-132);ctx.lineCap="round";ctx.lineJoin="round";
  const eye=(x,y,angle=0,width=5)=>{
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.fillStyle="#050910";ctx.beginPath();ctx.ellipse(0,0,width,3.2,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:9;
    ctx.beginPath();ctx.ellipse(0,0,width*.66,1.55,0,0,Math.PI*2);ctx.fill();ctx.restore();
  };
  switch(character.shape){
    case "abyss": eye(-6,-1,-.18,5);eye(6,-1,.18,5);ctx.strokeStyle=accent;ctx.lineWidth=2.1;ctx.beginPath();ctx.moveTo(-7,6);ctx.lineTo(-3,8);ctx.lineTo(0,6);ctx.lineTo(3,8);ctx.lineTo(7,5);ctx.stroke();break;
    case "bastion": ctx.fillStyle="#060b14";ctx.fillRect(-12,-5,24,9);ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.strokeRect(-12,-5,24,9);eye(-6,-1,0,3.5);eye(6,-1,0,3.5);ctx.strokeStyle="#e0e6f4";ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(-5,7);ctx.lineTo(5,7);ctx.stroke();break;
    case "cinder": eye(-6,-1,-.38,5);eye(6,-1,.38,5);ctx.strokeStyle=accent;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-8,6);ctx.lineTo(-4,9);ctx.lineTo(0,5);ctx.lineTo(4,9);ctx.lineTo(8,5);ctx.stroke();ctx.beginPath();ctx.moveTo(-9,-7);ctx.lineTo(-6,-11);ctx.lineTo(-3,-7);ctx.moveTo(3,-7);ctx.lineTo(6,-11);ctx.lineTo(9,-7);ctx.stroke();break;
    case "thorn": eye(-6,-1,-.28,4.5);eye(6,-1,.28,4.5);ctx.strokeStyle=accent;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(-7,6);ctx.lineTo(-4,8);ctx.lineTo(-1,6);ctx.lineTo(2,8);ctx.lineTo(6,5);ctx.stroke();ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(0,-12);ctx.stroke();break;
    case "mantis": eye(-6,-1,-.15,4.2);eye(6,-1,.15,4.2);ctx.fillStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=8;ctx.beginPath();ctx.arc(0,-8,2.1,0,Math.PI*2);ctx.fill();ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-5,6);ctx.lineTo(0,9);ctx.lineTo(5,6);ctx.stroke();break;
    case "beetle": eye(-6,-1,-.2,5);eye(6,-1,.2,5);ctx.strokeStyle=accent;ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(-5,7);ctx.quadraticCurveTo(0,11,5,7);ctx.stroke();break;
    case "specter": ctx.fillStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:11;ctx.beginPath();ctx.ellipse(-6,0,2.5,7,-.12,0,Math.PI*2);ctx.ellipse(6,0,2.5,7,.12,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle=accent;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(-4,7);ctx.quadraticCurveTo(0,11,4,7);ctx.stroke();break;
    default: eye(-6,-1,0,5);eye(6,-1,0,5);ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-5,7);ctx.quadraticCurveTo(0,10,5,7);ctx.stroke();break;
  }
  ctx.restore();
}

function drawStickman(player,now) {
  const character=getCharacter(player.characterId);
  const isLocal=player.id==="you"||player.id===state.socket?.id;
  const palette=paletteFor(character,isLocal?characterSkin(character.id):"classic");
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
  const step=Math.sin(now*.014+player.x*2)*motion;
  const breath=Math.sin(now*.003+(character.voicePitch||100)*.04);
  const charging=!!player.superCharge||(isLocal&&!!state.onlineSuperCharge);
  const charge=player.superCharge?Math.min(1,player.superCharge.elapsed/2):isLocal&&state.onlineSuperCharge?Math.min(1,state.onlineSuperCharge.elapsed/2):0;
  const facing=player.facing||1;
  const hit=kind==="hit"||(player.hitFlash||0)>0;
  const stunned=performance.now()<(player.stunnedUntil||0);
  const lean=stunned?.62:kind==="basic"?-.12*punch:kind==="skill2"?-.18*punch:hit?.22:(character.flight?player.flightTilt||0:0);
  const bob=(player.y||0)*-74+breath*1.4+Math.abs(step)*1.2+(character.flight?Math.sin(now*.004+(player.flightPhase||0))*5:0);

  ctx.save();
  ctx.translate(point.x,point.y+bob);
  ctx.scale(scale*facing,scale);
  ctx.rotate(lean);

  // Ground shadow and a compact charge aura leave the thin silhouette readable.
  ctx.fillStyle="#00000088";
  ctx.beginPath();ctx.ellipse(0,4,22+motion*6,6,0,0,Math.PI*2);ctx.fill();
  if(motion>.16&&settings.effects!=="low"){
    ctx.save();ctx.globalAlpha=.18+motion*.2;ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:7;
    for(let trail=0;trail<3;trail++){const y=-35-trail*13;ctx.beginPath();ctx.moveTo(-facing*(20+trail*5),y);ctx.lineTo(-facing*(35+trail*8),y+Math.sin(now*.02+trail)*3);ctx.stroke();}
    ctx.restore();
  }
  if(charging||kind.startsWith("skill")){
    const intensity=charging?(.25+charge*.28):.22;
    ctx.save();ctx.globalAlpha=intensity;
    ctx.strokeStyle=accent;ctx.lineWidth=2.5+charge*2;
    ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:12;
    ctx.beginPath();ctx.ellipse(0,-82,29+charge*13,57+charge*14,0,-Math.PI*.78,Math.PI*1.22);ctx.stroke();
    ctx.restore();
  }

  const limb=(points,width=6)=>{
    line(points,"#08101a",width+4,0);
    line(points,color,width,settings.graphics==="low"?0:2);
  };
  const joint=(x,y)=>{
    ctx.fillStyle="#0b1220";ctx.beginPath();ctx.arc(x,y,4.2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=accent;ctx.beginPath();ctx.arc(x,y,2.2,0,Math.PI*2);ctx.fill();
  };

  // Legs bend at the knee and swing independently while the figure runs.
  const stride=step*17;
  const leftKnee=-10-stride*.35,leftFoot=-17-stride;
  const rightKnee=10+stride*.35,rightFoot=17+stride;
  limb([[-4,-57],[leftKnee,-30+Math.abs(stride)*.12],[leftFoot,0]],6.5);
  limb([[4,-57],[rightKnee,-30+Math.abs(stride)*.12],[rightFoot,0]],6.5);
  limb([[leftFoot-7,0],[leftFoot+7,-1]],4);
  limb([[rightFoot-7,0],[rightFoot+7,-1]],4);
  joint(leftKnee,-30+Math.abs(stride)*.12);
  joint(rightKnee,-30+Math.abs(stride)*.12);

  // A thin stick-fighter frame with asymmetrical machine plating and beast traits.
  limb([[0,-111+breath*.6],[0,-57]],7.5);
  limb([[-8,-104],[8,-104]],4.5);
  drawHybridDetails(character,color,accent);

  let leadElbowX=34,leadElbowY=-112,leadHandX=46,leadHandY=-105;
  let rearElbowX=-34,rearElbowY=-112,rearHandX=-46,rearHandY=-105;
  if(kind==="basic"){
    leadElbowX=24+15*punch;leadElbowY=-95;
    leadHandX=34+48*punch;leadHandY=-91-3*punch;
  }else if(kind==="skill1"){
    leadElbowX=28;leadElbowY=-112-9*punch;
    leadHandX=19+15*punch;leadHandY=-142-8*punch;
  }else if(kind==="skill2"){
    leadElbowX=34+13*punch;leadElbowY=-76;
    leadHandX=55+23*punch;leadHandY=-55;
  }else if(kind==="skill3"){
    leadElbowX=28;leadElbowY=-122-8*punch;leadHandX=39;leadHandY=-145-12*punch;
    rearElbowX=-28;rearElbowY=-122-8*punch;rearHandX=-39;rearHandY=-145-12*punch;
  }else if(kind==="skill4"||charging){
    leadElbowX=31+charge*7;leadElbowY=-120-charge*12;
    leadHandX=46+charge*12;leadHandY=-145-charge*19;
    rearElbowX=-31-charge*7;rearElbowY=-120-charge*12;
    rearHandX=-46-charge*12;rearHandY=-145-charge*19;
  }else if(hit){
    leadElbowX=34;leadElbowY=-103;leadHandX=54;leadHandY=-124;
    rearElbowX=-34;rearElbowY=-76;rearHandX=-54;rearHandY=-56;
  }

  limb([[8,-103],[leadElbowX,leadElbowY],[leadHandX,leadHandY]],6.5);
  limb([[-8,-103],[rearElbowX,rearElbowY],[rearHandX,rearHandY]],6.5);
  joint(leadElbowX,leadElbowY);joint(rearElbowX,rearElbowY);
  ctx.fillStyle=accent;
  ctx.beginPath();ctx.arc(leadHandX,leadHandY,4.2,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(rearHandX,rearHandY,3.5,0,Math.PI*2);ctx.fill();
  // Open, slightly bent fingers stay raised as if energy is ready to fire.
  drawOpenPalm(leadHandX,leadHandY,1,accent);
  drawOpenPalm(rearHandX,rearHandY,-1,accent);

  // Each fighter keeps only a small wrist mark as a color cue, not bulky armor.
  ctx.strokeStyle=accent;ctx.lineWidth=3;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(leadHandX-4,leadHandY-5);ctx.lineTo(leadHandX+4,leadHandY-5);ctx.stroke();

  // Unique creature mask with expressive eyes and a different silhouette per fighter.
  ctx.fillStyle="#0b1220";
  ctx.beginPath();ctx.arc(0,-132,14.5,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=accent;ctx.lineWidth=3;
  ctx.beginPath();ctx.arc(0,-132,14.5,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle="#ffffff55";ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(-3,-136,7,-2.5,-1.2);ctx.stroke();
  drawCharacterFace(character,color,accent,now);

  if(player.guard||player.shieldUntil>performance.now()){
    ctx.strokeStyle="#b9f7ff";ctx.lineWidth=3;
    ctx.shadowColor="#8de6f2";ctx.shadowBlur=settings.graphics==="low"?0:9;
    ctx.beginPath();ctx.arc(0,-82,40,-1.12,1.12);ctx.stroke();ctx.shadowBlur=0;
  }
  if(charging){
    ctx.save();ctx.globalAlpha=.5+charge*.35;ctx.strokeStyle=accent;ctx.lineWidth=2+charge*2;
    ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:13;
    ctx.beginPath();ctx.arc(0,-85,24+charge*19,now*.001,-Math.PI*.65+now*.001);ctx.stroke();
    for(let i=0;i<4;i++){
      const a=now*.004+i*Math.PI/2;
      ctx.fillStyle=accent;
      ctx.beginPath();ctx.arc(Math.cos(a)*(22+charge*16),-85+Math.sin(a)*(34+charge*12),2+charge,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  if(hit){
    ctx.fillStyle="#fff";ctx.globalAlpha=.2;
    ctx.beginPath();ctx.arc(0,-83,24,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
  }
  ctx.restore();

  ctx.textAlign="center";ctx.font="900 11px Arial";ctx.fillStyle="#eef8ff";
  ctx.shadowColor="#000";ctx.shadowBlur=4;
  ctx.fillText(player.name,point.x,point.y-158*scale);
  ctx.shadowBlur=0;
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
      ctx.lineCap="round";ctx.strokeStyle=fx.color;ctx.shadowColor=fx.color;ctx.shadowBlur=settings.graphics==="low"?0:24;
      ctx.globalAlpha=(1-progress)*.9;
      ctx.lineWidth=fx.action==="skill4"?18:fx.action?.startsWith("skill")?12:fx.action==="basic"?7:9;
      ctx.beginPath();ctx.moveTo(fx.x,fx.y);ctx.quadraticCurveTo((fx.x+x)/2,(fx.y+y)/2-24,x,y);ctx.stroke();
      ctx.strokeStyle="#ffffff";ctx.shadowBlur=0;ctx.globalAlpha=(1-progress)*.76;ctx.lineWidth=fx.action==="skill4"?5:2.5;
      ctx.beginPath();ctx.moveTo(fx.x,fx.y);ctx.quadraticCurveTo((fx.x+x)/2,(fx.y+y)/2-24,x,y);ctx.stroke();
      ctx.fillStyle=fx.color;ctx.globalAlpha=(1-progress)*.95;ctx.beginPath();ctx.ellipse(x,y,fx.action==="skill4"?18:11,fx.action==="skill4"?13:8,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#ffffff";ctx.lineWidth=2;ctx.globalAlpha=1-progress;ctx.beginPath();ctx.ellipse(x,y,fx.action==="skill4"?18:11,fx.action==="skill4"?13:8,0,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle="#fff";ctx.globalAlpha=1-progress;ctx.beginPath();ctx.arc(x,y,fx.action==="skill4"?8:5,0,Math.PI*2);ctx.fill();
      if(fx.action==="skill4"){
        ctx.strokeStyle=fx.color;ctx.lineWidth=4;ctx.shadowColor=fx.color;ctx.shadowBlur=15;
        ctx.beginPath();ctx.arc(x,y,18+progress*13,0,Math.PI*2);ctx.stroke();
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
      const isSkill=fx.type.startsWith("skill");
      const radius=12+progress*(fx.type==="skill4"?112:isSkill?88:62);
      ctx.strokeStyle=fx.color;
      ctx.lineWidth=Math.max(1,(fx.type==="skill4"?10:7)*(1-progress));
      ctx.shadowColor=fx.color;ctx.shadowBlur=settings.graphics==="low"?0:22;
      ctx.beginPath();ctx.ellipse(fx.x,fx.y,radius,radius*.5,0,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.ellipse(fx.x,fx.y,radius*.62,radius*.31,0,0,Math.PI*2);ctx.stroke();
      if(!fx.type.includes("swing")){
        ctx.beginPath();ctx.arc(fx.x,fx.y,radius*.72,progress*Math.PI,Math.PI*1.8+progress*Math.PI);ctx.stroke();
      }
      if(isSkill){
        const rays=fx.type==="skill4"?18:12;
        ctx.lineWidth=Math.max(1,(fx.type==="skill4"?4.2:3.2)*(1-progress));
        for(let ray=0;ray<rays;ray++){
          const angle=ray*Math.PI*2/rays+progress*.42;
          const inner=radius*(fx.type==="skill4"?.22:.3);
          const outer=radius*(fx.type==="skill4"?1.22:1.12);
          ctx.beginPath();
          ctx.moveTo(fx.x+Math.cos(angle)*inner,fx.y+Math.sin(angle)*inner);
          ctx.lineTo(fx.x+Math.cos(angle)*outer,fx.y+Math.sin(angle)*outer);
          ctx.stroke();
        }
        ctx.fillStyle="#fff";ctx.globalAlpha=(1-progress)*.48;
        ctx.beginPath();ctx.arc(fx.x,fx.y,Math.max(2,18*(1-progress)),0,Math.PI*2);ctx.fill();
      }
      ctx.shadowBlur=0;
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
  if(state.mode==="solo"&&state.localGame?.battleRoyale){drawBattleRoyale(performance.now());drawVfx(dt);return;}
  const players=getRenderedPlayers();
  const local=state.mode==="solo"?players[0]:players.find(player=>player.id===state.socket?.id);
  const centre=state.mode==="solo"?(players.length===2?(players[0].x+players[1].x)/2:0):(local?.x||0);
  state.cameraX+=(centre-state.cameraX)*.08;
  let shakeX=0,shakeY=0;
  if(settings.shake&&state.cameraShake>.1){
    shakeX=(Math.random()-.5)*state.cameraShake;shakeY=(Math.random()-.5)*state.cameraShake;
    state.cameraShake=Math.max(0,state.cameraShake-dt*28);
  }else state.cameraShake=0;
  ctx.save();ctx.translate(shakeX,shakeY);
  drawArenaMap(performance.now());
  drawFunHazards();
  [...players].sort((a,b)=>(a.z||0)-(b.z||0)).forEach(player=>drawStickman(player,performance.now()));
  drawEmoteBubbles();
  drawVfx(dt);
  if(state.mode==="online"&&state.onlineRoom?.status==="waiting"){
    ctx.fillStyle="#08070cd9";ctx.fillRect(240,205,480,105);ctx.textAlign="center";ctx.fillStyle="#f3e3ea";ctx.font="900 22px Arial";ctx.fillText(t("waiting"),480,252);
    ctx.fillStyle="#e9bd87";ctx.font="900 16px Arial";ctx.fillText("ROOM "+state.roomCode,480,281);
  }
  ctx.restore();
}
function frame(timestamp) {
  const dt=Math.min(GAME_CONFIG.maxFrameDeltaSeconds,Math.max(0,(timestamp-state.lastFrame)/1000));
  state.lastFrame=timestamp;
  if(state.screen==="arena-screen"){
    if(timestamp>=state.matchIntroUntil){
      if(state.mode==="solo"&&state.localGame?.battleRoyale)updateBattleRoyale(dt);else if(state.mode==="solo")updateSolo(dt);
      else sendOnlineInput(timestamp);
    }
    state.onlineAttackCd=Math.max(0,state.onlineAttackCd-dt);
    updateSkillHud();
    const touch=window.matchMedia?.("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
    const interval=settings.graphics==="low"||touch&&((navigator.hardwareConcurrency||4)<=4)?1000/GAME_CONFIG.touchFrameRate:settings.graphics==="medium"&&touch?1000/GAME_CONFIG.mediumTouchFrameRate:1000/GAME_CONFIG.desktopFrameRate;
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
  if(state.rebindAction){
    event.preventDefault();event.stopPropagation();
    const key=event.key===" "?" ":event.key.toLowerCase();
    if(key.length===1||key===" "){
      const reserved="wasd";
      const duplicate=Object.entries(settings.bindings).find(([id,value])=>id!==state.rebindAction&&value===key);
      if(duplicate||reserved.includes(key)){
        $("settings-status").textContent="Bu tuş başka bir kontrol için ayrılmış.";
        state.rebindAction=null;renderControlBindings();return;
      }
      settings.bindings[state.rebindAction]=key;state.rebindAction=null;saveSettings();renderControlBindings();
      $("settings-status").textContent="Kontroller kaydedildi.";
    }
    return;
  }
  if(["INPUT","TEXTAREA","SELECT"].includes(document.activeElement?.tagName))return;
  const key=event.key.toLowerCase();
  if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(key))event.preventDefault();
  if(event.repeat)return;
  state.keys.add(key);
  const binding=settings.bindings;
  if(key===binding.jump)state.pendingJump=true;
  if(key===binding.skill0)state.pendingSkill=0;
  if(key===binding.skill1)state.pendingSkill=1;
  if(key===binding.skill2)state.pendingSkill=2;
  if(key===binding.skill3)state.pendingSkill=3;
  if(key===binding.heal)state.pendingHeal=true;
  if(key==="escape"&&state.screen==="arena-screen")leaveArena();
}
function handleKeyUp(event) {
  const key=event.key.toLowerCase();
  state.keys.delete(key);
}
function bindActions() {
  bindTouchControls({state,root:document,setHeld});
}
function renderControlBindings() {
  renderBindings({
    host:$("control-bindings"),
    settings,
    defaultBindings:DEFAULT_BINDINGS,
    onRebind:(id,button)=>{state.rebindAction=id;button.textContent="TUŞA BAS...";}
  });
}
function bindInterface() {
  $("splash-enter").addEventListener("click",enterGame);
  $("confirm-skin-equip")?.addEventListener("click",confirmSkinEquip);
  $("cancel-skin-equip")?.addEventListener("click",()=>{$("skin-equip-panel").classList.add("hidden");state.pendingSkinId=null;});
  $("daily-gift-button")?.addEventListener("click",claimDailyGift);
  $("crate-reveal-close")?.addEventListener("click",()=>{$("crate-reveal").classList.add("hidden");$("crate-reveal").classList.remove("revealing","revealed");});
  $("emote-toggle-btn")?.addEventListener("click",()=>{
    const picker=$("emote-picker"),open=picker.classList.toggle("hidden")===false;
    $("emote-toggle-btn").setAttribute("aria-expanded",String(open));
  });
  document.querySelectorAll(".emote-btn").forEach(button=>button.addEventListener("click",()=>{
    const player=state.mode==="solo"?state.localGame?.players?.[0]:state.onlineRoom?.players?.find(p=>p.id===state.socket?.id);
    if(player){
      if(state.mode==="online"&&state.socket?.connected)state.socket.emit("game:emote",{emoji:button.dataset.emote});
      state.emoteBubbles.push({id:player.id,x:player.x,z:player.z,emoji:button.dataset.emote,life:0,maxLife:1.8});
    }
    $("emote-picker")?.classList.add("hidden");$("emote-toggle-btn")?.setAttribute("aria-expanded","false");
  }));
  $("hamburger-btn")?.addEventListener("click",()=>$("quick-menu").classList.toggle("hidden"));
  document.querySelectorAll("[data-board]").forEach(button=>button.addEventListener("click",()=>{
    document.querySelectorAll("[data-board]").forEach(item=>item.classList.toggle("active",item===button));
    $("leaderboard-message").textContent=button.dataset.board==="country"
      ?"Ülke sıralaması çevrimiçi oyuncu hesapları ve sunucu veritabanı bağlandığında burada gösterilecek."
      :"Dünya sıralaması çevrimiçi oyuncu hesapları ve sunucu veritabanı bağlandığında burada gösterilecek.";
  }));
  $("solo-btn").addEventListener("click",()=>{startArena("solo");playSound("select");});
  $("online-btn").addEventListener("click",()=>{connectSocket();showScreen("online-screen");playSound("select");});
  $("create-room-btn").addEventListener("click",createRoom);
  $("join-room-btn").addEventListener("click",joinRoom);
  $("start-room-btn")?.addEventListener("click",startRoom);
  $("leave-arena-btn").addEventListener("click",leaveArena);
  $("result-menu-btn").addEventListener("click",leaveArena);
  $("result-restart-btn")?.addEventListener("click",()=>{if(state.mode==="solo"){playSound("select");startArena("solo");}});
  $("profile-button").addEventListener("click",()=>showScreen("profile-screen"));
  $("save-profile").addEventListener("click",()=>{
    const name=sanitizeName($("account-name").value).slice(0,16);
    if(name)profile.name=name;
    $("player-name").value=profile.name;
    saveProfile();$("profile-status").textContent=t("profile_saved");playSound("select");
    if(state.account)emitSocial("account:update",{displayName:profile.name,avatar:profile.avatar});
  });
  $("avatar-picker").querySelectorAll("[data-avatar]").forEach((button)=>{
    button.addEventListener("click",()=>{
      profile.avatar=button.dataset.avatar;
      $("avatar-picker").querySelectorAll("button").forEach(node=>node.classList.toggle("selected",node===button));
      $("profile-avatar").textContent=profile.avatar;
    });
  });
  document.querySelectorAll("[data-screen]").forEach((button)=>button.addEventListener("click",()=>{showScreen(button.dataset.screen);$("quick-menu")?.classList.add("hidden");}));
  $("account-register-btn")?.addEventListener("click",()=>doAccountAction("register"));
  $("account-login-btn")?.addEventListener("click",()=>doAccountAction("login"));
  $("account-logout-btn")?.addEventListener("click",()=>emitSocial("account:logout"));
  $("friend-add-btn")?.addEventListener("click",()=>{
    const username=$("friend-name").value.trim().toLowerCase();
    if(!username){$("friends-status").textContent="Oyuncu kullanıcı adını yaz.";return;}
    emitSocial("friends:add",{username});
  });
  $("group-create-btn")?.addEventListener("click",()=>emitSocial("group:create",{name:$("group-name").value.trim()}));
  $("group-join-btn")?.addEventListener("click",()=>emitSocial("group:join",{code:$("group-code").value.trim()}));
  $("group-leave-btn")?.addEventListener("click",()=>emitSocial("group:leave"));
  $("group-rename-btn")?.addEventListener("click",()=>emitSocial("group:rename",{name:$("group-rename").value.trim()}));
  $("group-copy-btn")?.addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText($("group-code-label").textContent);$("group-copy-btn").textContent="KOPYALANDI";}
    catch{$("group-copy-btn").textContent=$("group-code-label").textContent;}
  });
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
  bindMenuMusicUpload();
  window.addEventListener("keydown",handleKeyDown);
  window.addEventListener("keyup",handleKeyUp);
  window.addEventListener("blur",()=>{state.keys.clear();state.held.clear();state.stick={x:0,z:0};});
}
function initialize() {
  $("player-name").value=profile.name;
  configureCanvasQuality();
  window.addEventListener("resize",configureCanvasQuality,{passive:true});
  $("account-name").value=profile.name;
  $("language-select").value=settings.language;
  $("graphics-select").value=settings.graphics;
  $("effects-select").value=settings.effects;
  $("sound-toggle").checked=settings.sound;
  $("music-toggle").checked=settings.music;
  $("shake-toggle").checked=settings.shake;
  $("avatar-picker").querySelectorAll("button").forEach(button=>button.classList.toggle("selected",button.dataset.avatar===profile.avatar));
  applyLanguage();saveSettings();updateProfileUI();
  bindInterface();
  renderCharacters();renderPass();renderTrophies();renderCrates();renderMaps();renderShop();renderControlBindings();
  requestAnimationFrame(frame);
  connectSocket();
  loadSavedMenuMusic();
  initSplash();
}
initialize();
