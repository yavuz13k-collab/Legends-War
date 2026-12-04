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

function getPeriodKeys(){const d=new Date(),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")],monday=new Date(d.getFullYear(),d.getMonth(),d.getDate());monday.setDate(monday.getDate()-((monday.getDay()+6)%7));return {day:date.join("-"),week:monday.getFullYear()+"-"+String(monday.getMonth()+1).padStart(2,"0")+"-"+String(monday.getDate()).padStart(2,"0"),season:date[0]+"-"+date[1]};}
function ensureProgressState(){const k=getPeriodKeys();if(!profile.seasonId)profile.seasonId=k.season;else if(profile.seasonId!==k.season){profile.seasonId=k.season;profile.passXp=0;profile.passClaimed=[];}if(!profile.dailyMissions||profile.dailyMissions.date!==k.day)profile.dailyMissions={date:k.day,progress:{},claimed:[]};if(!profile.weeklyMissions||profile.weeklyMissions.week!==k.week)profile.weeklyMissions={week:k.week,progress:{},claimed:[]};for(const b of [profile.dailyMissions,profile.weeklyMissions]){if(!b.progress||typeof b.progress!=="object"||Array.isArray(b.progress))b.progress={};if(!Array.isArray(b.claimed))b.claimed=[];}}
const DAILY_MISSIONS=[{id:"daily-play",type:"matches",title:"Arenaya çık",desc:"3 maçı tamamla",goal:3,coins:70,xp:45},{id:"daily-win",type:"wins",title:"Zafer kazan",desc:"1 maç kazan",goal:1,coins:90,xp:60},{id:"daily-super",type:"supers",title:"Gücünü göster",desc:"3 süper güç kullan",goal:3,coins:65,xp:50}];
const WEEKLY_MISSIONS=[{id:"weekly-play",type:"matches",title:"Arena müdavimi",desc:"12 maçı tamamla",goal:12,coins:220,xp:180},{id:"weekly-win",type:"wins",title:"Şampiyon ruhu",desc:"6 maç kazan",goal:6,coins:260,xp:220},{id:"weekly-super",type:"supers",title:"Süper ustası",desc:"15 süper güç kullan",goal:15,coins:200,xp:170}];
function recordMissionProgress(type,amount=1){ensureProgressState();for(const [b,defs] of [[profile.dailyMissions,DAILY_MISSIONS],[profile.weeklyMissions,WEEKLY_MISSIONS]])for(const m of defs)if(m.type===type)b.progress[m.id]=Math.min(m.goal,(Number(b.progress[m.id])||0)+amount);}
function claimMission(cadence,id){ensureProgressState();const daily=cadence==="daily",b=daily?profile.dailyMissions:profile.weeklyMissions,m=(daily?DAILY_MISSIONS:WEEKLY_MISSIONS).find(x=>x.id===id);if(!m||b.claimed.includes(id)||(Number(b.progress[id])||0)<m.goal)return null;b.claimed.push(id);return m;}
function masteryStats(id){const xp=Math.max(0,Math.min(900,Math.floor(Number(profile.characterMastery?.[id])||0)));return {xp,level:Math.min(10,1+Math.floor(xp/100)),progress:xp>=900?100:xp%100};}
function addMastery(id,won){profile.characterMastery??={};profile.masteryRewards??={};const before=masteryStats(id);profile.characterMastery[id]=Math.min(900,before.xp+(won?35:15));const after=masteryStats(id),previous=Math.max(1,Math.min(10,Number(profile.masteryRewards[id])||1)),from=Math.max(before.level,previous),levels=Math.max(0,after.level-from);profile.coins+=15*levels;let crates=0;for(let n=from+1;n<=after.level;n++)if(n%5===0)crates++;profile.crates.scrap=(profile.crates.scrap||0)+crates;profile.masteryRewards[id]=Math.max(previous,after.level);return {before,after,levels};}
function renderMissions(){ensureProgressState();const draw=(id,defs,b,cadence)=>{const host=$(id);if(!host)return;host.replaceChildren();for(const m of defs){const value=Math.min(m.goal,Number(b.progress[m.id])||0),claimed=b.claimed.includes(m.id),card=document.createElement("article");card.className="lw-mission-card";const copy=document.createElement("div");copy.className="lw-mission-copy";const title=document.createElement("b");title.textContent=m.title;const desc=document.createElement("small");desc.textContent=m.desc;copy.append(title,desc);const track=document.createElement("div");track.className="lw-mission-progress";const fill=document.createElement("i");fill.style.width=(value/m.goal*100)+"%";track.append(fill);const meta=document.createElement("div");meta.className="lw-mission-meta";meta.textContent=value+" / "+m.goal+" · "+m.coins+" ALTIN · "+m.xp+" XP";const button=document.createElement("button");button.className=claimed?"secondary-btn":"primary-btn";button.textContent=claimed?"ALINDI":value>=m.goal?"ÖDÜLÜ AL":"DEVAM";button.disabled=claimed||value<m.goal;button.addEventListener("click",()=>{const reward=claimMission(cadence,m.id);if(!reward)return;addProgress(reward.xp,reward.coins,0);saveProfile();renderMissions();});card.append(copy,track,meta,button);host.append(card);}};draw("event-daily-list",DAILY_MISSIONS,profile.dailyMissions,"daily");draw("event-weekly-list",WEEKLY_MISSIONS,profile.weeklyMissions,"weekly");const k=getPeriodKeys();$("event-season-title").textContent="ABYSS SEZONU · "+new Date().toLocaleDateString("tr-TR",{month:"long",year:"numeric"}).toLocaleUpperCase("tr-TR");$("event-season-date").textContent="Aylık sezon · "+k.season;$("event-season-xp").textContent=(profile.passXp||0)+" XP";$("event-challenge-btn").textContent=profile.challengeRewardDate===k.day?"TEKRAR OYNA":"SINAVA GİR →";}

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
    countryCode:"TR",
    unlocked,ownedSkins,characterSkins,characterTrophies,
    trophies:Object.values(characterTrophies).reduce((sum,n)=>sum+n,0),
    selected:unlocked.includes(selectedId)?selectedId:"mizu",
    selectedSkin:SKINS.some(skin=>skin.id===value.selectedSkin&&ownedSkins.includes(skin.id))?value.selectedSkin:"classic",
    selectedMap:MAPS.some(map=>map.id===value.selectedMap)?value.selectedMap:"reef",
    crates,coins:count(value.coins),gems:count(value.gems),funMode:value.funMode===true,
    characterMastery:Object.fromEntries(CHARACTERS.map(c=>[c.id,count(value.characterMastery?.[c.id])])),masteryRewards:Object.fromEntries(CHARACTERS.map(c=>[c.id,count(value.masteryRewards?.[c.id])])),seasonId:typeof value.seasonId==="string"?value.seasonId:"",dailyMissions:value.dailyMissions&&typeof value.dailyMissions==="object"?value.dailyMissions:null,weeklyMissions:value.weeklyMissions&&typeof value.weeklyMissions==="object"?value.weeklyMissions:null,challengeRewardDate:typeof value.challengeRewardDate==="string"?value.challengeRewardDate:""
  };
}
const profile=loadProfile();
const settings=normalizeSettings(loadJson(SETTINGS_KEY,{}));

const state={
  profile,settings,screen:"menu-screen",keys:new Set(),held:new Set(),stick:{x:0,z:0},pendingSkill:-1,pendingHeal:false,pendingJump:false,
  socket:null,roomCode:"",onlineRoom:null,mode:"solo",localGame:null,resultShown:false,lastFrame:performance.now(),socialHeartbeat:null,profileReady:false,
  cameraShake:0,hitStopUntil:0,vfx:[],floatingTexts:[],animations:Object.create(null),comboIndex:Object.create(null),audio:null,ambient:null,lastNetworkSend:0,matchIntroUntil:0,
  joystickPointer:null,buttonPointers:new Map(),renderPositions:Object.create(null),currentMap:MAPS[0],lastRender:0,onlineAttackCd:0,onlineSuperCharge:null,voiceCooldowns:Object.create(null),voiceLineTimes:Object.create(null),superOwnerId:null,pendingSkinId:null,rebindAction:null,emoteBubbles:[],cinematicEndAt:0,cinematicCount:0
};


class BrowserRoomSocket {
  constructor() {
    this.id = null;
    this.connected = false;
    this.handlers = new Map();
    this.pending = [];
    // Retry transient mobile-network drops with a capped backoff.
    this.retryDelay = 1000;
    this.retryTimer = null;
    this.closedByUser = false;
    const serverOrigin = window.LEGEND_WARS_SERVER_URL || window.location.href;
    const endpoint = new URL("/ws", serverOrigin);
    endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
    this.endpoint = endpoint.href;
    this.open();
  }

  open() {
    if (this.closedByUser) return;
    try {
      this.ws = new WebSocket(this.endpoint);
      this.ws.addEventListener("open", () => {
        this.connected = true;
        this.retryDelay = 1000;
        for (const packet of this.pending.splice(0)) {
          if (this.ws.readyState === WebSocket.OPEN) this.ws.send(packet);
        }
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
        this.id = null;
        this.dispatch("disconnect", "Connection closed");
        if (!this.closedByUser && !this.retryTimer) {
          const delay = this.retryDelay;
          this.retryDelay = Math.min(15000, this.retryDelay * 1.7);
          this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            this.open();
          }, delay);
        }
      });
    } catch (error) {
      this.dispatch("connect_error", error);
      if (!this.closedByUser && !this.retryTimer) {
        const delay = this.retryDelay;
        this.retryDelay = Math.min(15000, this.retryDelay * 1.7);
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          this.open();
        }, delay);
      }
    }
  }

  on(event, callback) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event).add(callback);
    return this;
  }

  once(event, callback) {
    const wrapped = (data) => {
      this.handlers.get(event)?.delete(wrapped);
      callback(data);
    };
    return this.on(event, wrapped);
  }

  dispatch(event, data) {
    for (const callback of this.handlers.get(event) || []) {
      try { callback(data); } catch (error) { console.error(error); }
    }
  }

  emit(event, data = {}) {
    const packet = JSON.stringify({ event, data });
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(packet);
    } else if (this.pending.length < 30) {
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
  const cores=navigator.hardwareConcurrency||4;
  const lowPower=cores<=4||(Number(navigator.deviceMemory)>0&&Number(navigator.deviceMemory)<=4);
  const compact=touch&&(cores<=6||Math.min(innerWidth,innerHeight)<430);
  const quality=settings.graphics==="low"?.68:settings.graphics==="medium"?(lowPower?.84:.94):(lowPower?.92:1.12);
  const resolutionScale={"960x540":1,"1280x720":1280/960,"1366x768":1366/960};
  const requested=settings.renderResolution==="auto"?(compact?.86:touch?1:lowPower?.86:Math.min(1.2,Math.max(1,window.devicePixelRatio||1))):(resolutionScale[settings.renderResolution]||1);
  const smoothFactor=settings.performanceMode?.9:1;
  const scale=Math.max(.55,Math.min(1.25,quality*requested*smoothFactor));
  const width=Math.round(GAME_CONFIG.canvasWidth*scale),height=Math.round(GAME_CONFIG.canvasHeight*scale);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  ctx.setTransform(scale,0,0,scale,0,0);
  state.renderPositions=Object.create(null);
}
function saveSettings() {
  try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));}catch(error){console.warn("Settings could not be saved on this device.",error);}
  document.body.classList.toggle("quality-low",settings.graphics==="low");
  document.body.classList.toggle("quality-high",settings.graphics==="high");
  document.body.classList.toggle("effects-low",settings.effects==="low");
  document.body.classList.toggle("effects-high",settings.effects==="high");
  document.body.classList.toggle("smooth-mode",settings.performanceMode);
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
  if($("home-xp-fill"))$("home-xp-fill").style.width=Math.min(100,profile.xp/needed*100)+"%";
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
  const {color,accent}=paletteFor(character,skinId);
  const profiles={
    abyss:'<path d="M88 96 L64 75 L80 111 L62 124 L100 119 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/><path d="M109 111 Q82 150 61 188" fill="none" stroke="'+accent+'" stroke-width="8" stroke-linecap="round"/><path d="M61 188 L48 174 L68 180 Z" fill="'+accent+'"/>',
    bastion:'<path d="M92 96 L63 88 L58 120 L91 130 Z" fill="#526177" stroke="'+accent+'" stroke-width="4"/><path d="M112 111 L143 99 L155 126 L127 143 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="4"/>',
    cinder:'<path d="M111 50 L96 14 L121 37 L132 5 L143 41 L164 22 L151 58 Z" fill="'+accent+'" stroke="'+color+'" stroke-width="3"/><path d="M107 114 L74 94 L83 135 L111 141 Z" fill="#55292a" stroke="'+accent+'" stroke-width="3"/>',
    thorn:'<path d="M105 108 L78 76 L83 116 L58 132 L103 132 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/><path d="M115 108 L145 82 L140 126 L165 138 L123 139 Z" fill="#284d37" stroke="'+accent+'" stroke-width="3"/><path d="M85 154 Q60 183 49 205" fill="none" stroke="'+accent+'" stroke-width="5"/>',
    mantis:'<path d="M105 105 L70 58 L87 112 L58 138 L106 132 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/><path d="M123 106 L155 57 L145 119 L179 139 L130 137 Z" fill="'+accent+'" stroke="'+color+'" stroke-width="3"/>',
    specter:'<path d="M106 100 Q69 71 59 91 Q83 115 58 145 L108 137 Z" fill="#26243a" stroke="'+accent+'" stroke-width="3"/><path d="M123 110 Q154 91 172 108 Q153 134 183 154 L130 143 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/><path d="M108 156 Q75 184 89 214" fill="none" stroke="'+accent+'" stroke-width="7"/>'
  };
  const crest=profiles[character.shape]||"";
  return '<svg class="fighter-svg fighter-svg-side" viewBox="0 0 220 250" role="img" aria-label="'+character.name+' yan profilden zırhlı savaşçı">'+
    '<ellipse class="lw-puppet-shadow" cx="112" cy="235" rx="58" ry="10" fill="#000" opacity=".48"/>'+
    '<g class="lw-puppet-leg lw-puppet-leg-back">'+
      '<path d="M101 161 L83 192 L63 220 L78 229 L100 211 L121 184" fill="none" stroke="#111923" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="M101 161 L83 192 L63 220 L78 229 L100 211 L121 184" fill="none" stroke="'+color+'" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="M67 221 L54 228 L77 234 L88 225" fill="#101a24" stroke="'+accent+'" stroke-width="3"/>'+
    '</g>'+
    '<g class="lw-puppet-leg lw-puppet-leg-front">'+
      '<path d="M117 161 L132 191 L158 207 L176 209 L182 195 L157 185 L145 156" fill="none" stroke="#111923" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="M117 161 L132 191 L158 207 L176 209" fill="none" stroke="'+color+'" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="M168 207 L183 204 L193 214 L177 218" fill="#101a24" stroke="'+accent+'" stroke-width="3"/>'+
    '</g>'+
    '<g class="lw-puppet-arm lw-puppet-arm-back">'+
      '<path d="M126 103 L149 82 L160 67" fill="none" stroke="#111923" stroke-width="12" stroke-linecap="round"/>'+
      '<path d="M126 103 L149 82 L160 67" fill="none" stroke="'+color+'" stroke-width="7" stroke-linecap="round"/>'+
      '<path d="M154 67 L166 58 L179 65 L177 78 L164 83 L153 77 Z" fill="#172330" stroke="'+accent+'" stroke-width="3"/>'+
      '<path d="M166 64 L175 65" stroke="'+accent+'" stroke-width="3" stroke-linecap="round"/>'+
    '</g>'+
    '<g class="lw-puppet-torso">'+
      '<path d="M96 93 L125 91 L146 119 L136 174 L105 182 L82 153 L82 119 Z" fill="#111923" stroke="'+accent+'" stroke-width="4"/>'+
      '<path d="M101 101 L128 101 L138 124 L128 156 L101 163 L90 139 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="2.5"/>'+
      '<path d="M107 113 L132 119 L125 143 L103 139 Z" fill="#0c1720" stroke="'+accent+'" stroke-width="2"/>'+
      '<path d="M95 98 L76 91 L65 111 L89 128 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/>'+
      '<path d="M126 100 L150 86 L164 105 L143 125 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/>'+
      '<path d="M102 127 L89 143 L97 154 L110 143 M134 128 L147 144 L140 156 L128 145" fill="none" stroke="'+accent+'" stroke-width="3"/>'+
    '</g>'+
    '<g class="lw-puppet-arm lw-puppet-arm-front">'+
      '<path d="M89 101 L68 81 L51 87 L60 105 L83 119" fill="none" stroke="#111923" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="M89 101 L68 81 L51 87 L60 105 L83 119" fill="none" stroke="'+color+'" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="M48 79 L37 72 L25 80 L29 93 L43 98 L54 90 Z" fill="#172330" stroke="'+accent+'" stroke-width="3"/>'+
      '<path d="M32 79 L42 78 M31 86 L43 85 M35 92 L45 91" stroke="'+accent+'" stroke-width="2" stroke-linecap="round"/>'+
    '</g>'+
    '<g class="lw-puppet-head">'+
      '<path d="M123 59 Q139 42 160 51 L176 65 L171 86 L151 98 L129 88 L120 72 Z" fill="#111923" stroke="'+accent+'" stroke-width="4"/>'+
      '<path d="M143 54 Q164 47 178 66 L191 72 L176 81 L154 76 Z" fill="'+color+'" stroke="'+accent+'" stroke-width="2.5"/>'+
      '<path d="M166 66 L177 65" stroke="'+accent+'" stroke-width="4" stroke-linecap="round"/>'+
      '<path d="M160 74 L171 74" stroke="#05090e" stroke-width="4" stroke-linecap="round"/>'+
    '</g>'+
    '<g class="lw-puppet-crest">'+
      '<path d="M124 58 L109 40 L129 47 L140 24 L147 51" fill="'+color+'" stroke="'+accent+'" stroke-width="3"/>'+
      crest+
    '</g>'+
  '</svg>';
}
function renderHomeHero() {
  const character=selectedCharacter();
  const visual=$("home-hero-visual");
  if(!visual)return;
  setSafeSvg(visual,fighterSvg(character,characterSkin(character.id)));
  // The menu fighter is a layered SVG puppet: animate separate limbs and armor plates.
  const fighter=visual.querySelector("svg");
  if(fighter){
    fighter.classList.add("lw-home-fighter","lw-shape-"+(character.shape||"abyss"));
  }
  const nameNode=$("home-character-name");
  if(nameNode)nameNode.textContent=character.name||"SAVAŞÇI";
  const roleNode=$("home-character-role");
  if(roleNode)roleNode.textContent=character.role||"ARENA SAVAŞÇISI";
  const rarityNode=$("home-character-rarity");
  if(rarityNode)rarityNode.textContent=String(character.rarity||"ENDer").toLocaleUpperCase("tr-TR");
  const trophyNode=$("home-selected-trophies");
  if(trophyNode)trophyNode.textContent=String(profile.characterTrophies?.[character.id]||0);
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
function ensureSocialIdentity(){
  if(!/^[a-f0-9]{64}$/i.test(String(profile.socialToken||""))){
    const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);
    profile.socialToken=[...bytes].map(v=>v.toString(16).padStart(2,"0")).join("");
    saveProfile();
  }
  return profile.socialToken;
}
function registerSocialProfile(){
  const socket=state.socket;
  if(!socket?.connected)return;
  socket.emit("profile:register",{token:ensureSocialIdentity(),name:profile.name,avatar:profile.avatar});
}
function renderSocialRows(hostId,items,type){
  const host=$(hostId);if(!host)return;host.replaceChildren();
  if(!items?.length){const empty=document.createElement("p");empty.className="social-empty";empty.textContent="Henüz oyuncu yok.";host.append(empty);return;}
  for(const player of items){
    const row=document.createElement("div");row.className="social-row";
    const avatar=document.createElement("span");avatar.className="social-avatar";avatar.textContent=player.avatar||"⚔";
    const copy=document.createElement("span");copy.className="social-copy";
    const name=document.createElement("b");name.textContent=player.name;
    const status=document.createElement("small");status.textContent=type==="friend"?(player.online?"● Çevrimiçi":"○ Çevrimdışı"):type==="outgoing"?"İstek gönderildi":"Arkadaşlık isteği";
    copy.append(name,status);row.append(avatar,copy);
    const actions=document.createElement("span");actions.className="social-actions";
    const add=(label,action,extra={})=>{const button=document.createElement("button");button.type="button";button.className="secondary-btn";button.textContent=label;button.dataset.socialAction=action;button.dataset.userId=player.id;Object.entries(extra).forEach(([key,value])=>button.dataset[key]=String(value));actions.append(button);};
    if(type==="incoming"){add("KABUL","respond",{accept:"true"});add("REDDET","respond",{accept:"false"});}
    if(type==="search")add("EKLE","+");
    if(type==="friend"){add("KALDIR","remove");if(player.online)add("DAVET ET","invite");add("ENGELLE","block");}
    if(type==="outgoing")add("İPTAL","remove");
    row.append(actions);host.append(row);
  }
}
function renderFriends(data){
  const friends=data?.friends||[],incoming=data?.incoming||[],outgoing=data?.outgoing||[];
  renderSocialRows("friends-list",friends,"friend");
  renderSocialRows("friends-incoming",incoming,"incoming");
  renderSocialRows("friends-outgoing",outgoing,"outgoing");
  $("friends-count").textContent=String(friends.length);
  $("friends-incoming-count").textContent=String(incoming.length);
}
function requestFriendsList(){if(state.socket?.connected)state.socket.emit("friends:list",{});}
function requestMyClan(){if(state.socket?.connected)state.socket.emit("clans:get",{});}
function renderMyClan(data){
 const host=$("clan-self"),members=$("clan-members");if(!host)return;host.replaceChildren();members?.replaceChildren();
 const clan=data?.clan;if(!clan){const empty=document.createElement("p");empty.className="muted";empty.textContent="Henüz bir klanın yok. Yeni klan kur veya açık bir klana katıl.";host.append(empty);return;}
 const badge=document.createElement("div");badge.className="lw-clan-badge";const icon=document.createElement("span");icon.textContent="🛡";icon.style.fontSize="28px";
 const copy=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("small");title.textContent="["+clan.tag+"] "+clan.name;detail.textContent=(clan.memberCount||0)+"/25 ÜYE · "+(clan.trophies||0)+" KUPA";copy.append(title,detail);badge.append(icon,copy);
 const leave=document.createElement("button");leave.type="button";leave.className="secondary-btn";leave.textContent="KLANDAN AYRIL";leave.dataset.clanAction="leave";host.append(badge,leave);
 (data.members||[]).forEach(member=>{const item=document.createElement("span");item.className="lw-clan-member";item.textContent=(member.role==="leader"?"👑 ":"")+member.name+" · "+(member.trophies||0)+" kupa";members?.append(item);});
}
function renderClanRows(clans){
 const host=$("clan-search-results");if(!host)return;host.replaceChildren();if(!clans?.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="Uygun açık klan bulunamadı.";host.append(empty);return;}
 clans.forEach(clan=>{const row=document.createElement("div");row.className="lw-clan-row";const copy=document.createElement("div"),title=document.createElement("b"),meta=document.createElement("small");title.textContent="["+clan.tag+"] "+clan.name;meta.textContent=(clan.memberCount||0)+"/25 üye · "+(clan.trophies||0)+" kupa";copy.append(title,meta);const join=document.createElement("button");join.type="button";join.className="primary-btn";join.textContent="KATIL";join.dataset.clanAction="join";join.dataset.clanId=clan.id;join.disabled=(clan.memberCount||0)>=25;row.append(copy,join);host.append(row);});
}
function searchClans(){
 const query=sanitizeName($("clan-search-input")?.value||"").slice(0,16);if(query.length<2){$("clans-status").textContent="En az 2 harf yaz.";return;}
 const socket=connectSocket();if(!socket){$("clans-status").textContent="Çevrimiçi sunucuya bağlanılamadı.";return;}afterProfileReady(socket,()=>{socket.emit("clans:search",{query});$("clans-status").textContent="Klanlar aranıyor…";});
}
function createClan(){
 const name=sanitizeName($("clan-name")?.value||"").slice(0,16),tag=String($("clan-tag")?.value||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4);
 if(name.length<3||tag.length<2){$("clans-status").textContent="Klan adı en az 3, etiket 2-4 karakter olmalı.";return;}
 const socket=connectSocket();if(!socket){$("clans-status").textContent="Çevrimiçi sunucuya bağlanılamadı.";return;}afterProfileReady(socket,()=>socket.emit("clans:create",{name,tag}));
}
function handleClanAction(event){const button=event.target.closest("[data-clan-action]");if(!button)return;if(button.dataset.clanAction==="join")state.socket?.emit("clans:join",{clanId:button.dataset.clanId});else state.socket?.emit("clans:leave",{});}

function loadLeaderboard(scope="country"){
  const host=$("leaderboard-list");
  if(host){host.replaceChildren();const loading=document.createElement("p");loading.className="muted";loading.textContent="Sıralama yükleniyor…";host.append(loading);}
  const socket=connectSocket();
  const request=()=>{registerSocialProfile();socket.once("profile:ready",()=>socket.emit("leaderboard:get",{scope}));};
  if(socket.connected)request();else socket.once("connect",request);
}
function searchFriends(){
  const query=sanitizeName($("friend-name").value).slice(0,16);
  if(query.length<3){$("friends-status").textContent="En az 3 harf yaz.";return;}
  const socket=connectSocket();
  if(!socket.connected){
    $("friends-status").textContent="Sunucuya bağlanılıyor…";
    socket.once("connect",()=>{
      if(state.screen!=="friends-screen")return;
      socket.emit("friends:search",{query});
      $("friends-status").textContent="Oyuncular aranıyor…";
    });
    return;
  }
  socket.emit("friends:search",{query});
  $("friends-status").textContent="Oyuncular aranıyor…";
}
function handleSocialAction(event){
  const button=event.target.closest("[data-social-action]");if(!button)return;
  const action=button.dataset.socialAction,userId=button.dataset.userId;
  if(action==="+")state.socket?.emit("friends:request",{userId});
  else if(action==="respond")state.socket?.emit("friends:respond",{userId,accept:button.dataset.accept==="true"});
  else if(action==="invite"){if(!/^\\d{6}$/.test(state.roomCode||"")){$("friends-status").textContent="Davet için önce özel oda kur.";return;}state.socket?.emit("friends:invite",{userId,code:state.roomCode});}
  else state.socket?.emit(action==="block"?"friends:block":"friends:remove",{userId});
}
function setShopTab(tab){
  const valid=["daily","crates","skins"].includes(tab)?tab:"daily";
  document.querySelectorAll("[data-shop-tab]").forEach(button=>button.classList.toggle("active",button.dataset.shopTab===valid));
  ["daily","crates","skins"].forEach(name=>$("lw-shop-"+name)?.classList.toggle("hidden",name!==valid));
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
  if(id==="friends-screen"){connectSocket();registerSocialProfile();requestFriendsList();}
  if(id==="events-screen"){ensureProgressState();renderMissions();}
  if(id==="clans-screen"){connectSocket();registerSocialProfile();requestMyClan();}
  if(id==="leaderboard-screen"){connectSocket();loadLeaderboard(document.querySelector("[data-board].active")?.dataset.board||"country");}
}
function initSplash() {
  const splash=$("splash-screen");
  const intro=$("splash-intro");
  const content=document.querySelector(".splash-content");
  const progressBar=$("load-progress");
  const progressLabel=$("load-label");
  const enterButton=$("splash-enter");
  const appRoot=$("app-root");
  if(!splash||!appRoot){
    console.error("Legend Wars boot screen is missing.");
    appRoot?.classList.remove("hidden");
    return;
  }
  if(!content||!progressBar||!progressLabel){
    console.error("Splash loading controls are incomplete; opening the main menu.");
    void enterGame();
    return;
  }

  let ready=false;
  let loadingStarted=false;
  const makeReady=()=>{
    if(ready)return;
    ready=true;
    content.classList.remove("hidden");
    if(intro)intro.classList.add("hidden");
    progressBar.style.width="100%";
    progressLabel.textContent="ARENA HAZIR";
    if(enterButton){
      enterButton.disabled=true;
      enterButton.classList.add("hidden");
    }
    // Loading is complete: enter the game automatically without a tap.
    void enterGame();
  };
  const safeTimer=(callback,delay)=>{
    return window.setTimeout(()=>{
      try{callback();}
      catch(error){
        console.error("Splash screen error:",error);
        makeReady();
      }
    },delay);
  };
  const startLoading=()=>{
    if(ready||loadingStarted)return;
    loadingStarted=true;
    if(intro)intro.classList.add("hidden");
    content.classList.remove("hidden");
    progressBar.style.width="0%";
    if(enterButton){
      enterButton.classList.add("hidden");
      enterButton.disabled=true;
    }
    progressLabel.textContent="Oyun hazırlanıyor · 0%";
    const checkpoints=[12,25,39,54,70,86,89,100];
    let index=0;
    const advance=()=>{
      if(ready)return;
      const value=checkpoints[index]??100;
      index+=1;
      progressBar.style.width=value+"%";
      progressLabel.textContent=value+"%";
      if(value>=100){makeReady();return;}
      safeTimer(advance,value===89?2000:170);
    };
    safeTimer(advance,100);
  };

  progressBar.style.width="0%";
  if(enterButton){
    enterButton.disabled=true;
    enterButton.classList.add("hidden");
    enterButton.setAttribute("aria-hidden","true");
  }
  content.classList.add("hidden");
  if(intro){
    intro.classList.remove("hidden","is-leaving","is-visible");
    intro.classList.add("is-visible");
    safeTimer(()=>{
      intro.classList.remove("is-visible");
      intro.classList.add("is-leaving");
      safeTimer(startLoading,420);
    },1700);
  }else startLoading();

  // Never leave the player on the intro/progress screen if a WebView timer stalls.
  safeTimer(()=>{
    if(ready)return;
    console.warn("Splash watchdog recovered the loading screen.");
    startLoading();
    safeTimer(makeReady,1600);
  },5200);
}

async function enterGame() {
  const splash=$("splash-screen");
  const appRoot=$("app-root");
  if(!appRoot){
    console.error("Main game container is missing.");
    return;
  }
  splash?.classList.add("hidden");
  appRoot.classList.remove("hidden");
  const safe=(label,action)=>{
    try{return action();}
    catch(error){console.error("Game startup step failed:",label,error);return undefined;}
  };
  try{
    const nativeApp=!!(window.Capacitor?.isNativePlatform?.()||window.Capacitor?.getPlatform?.()==="android");
    document.body.classList.toggle("capacitor-native",nativeApp);
    try{if(screen.orientation?.lock)await screen.orientation.lock("landscape");}catch(error){console.info("Landscape lock is controlled by the device.",error);}
    try{if(!nativeApp&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();}catch{}
    safe("show main menu",()=>showScreen("menu-screen"));
    safe("language",applyLanguage);
    safe("settings",saveSettings);
    safe("ambient audio",()=>setAmbient(settings.music));
    safe("profile display",updateProfileUI);
    if(!profile.onboardingComplete)safe("profile setup",showProfileSetup);
    safe("canvas quality",configureCanvasQuality);
    safe("characters",renderCharacters);
    safe("pass",renderPass);
    safe("trophies",renderTrophies);
    safe("crates",renderCrates);
    safe("maps",renderMaps);
    safe("shop",renderShop);
    safe("player name",()=>{$("player-name").value=profile.name;$("account-name").value=profile.name;});
    safe("settings controls",()=>{
      $("language-select").value=settings.language;
      $("graphics-select").value=settings.graphics;
      $("render-resolution-select").value=settings.renderResolution;
      $("performance-toggle").checked=settings.performanceMode;
      $("effects-select").value=settings.effects;
      $("sound-toggle").checked=settings.sound;
      $("music-toggle").checked=settings.music;
      $("shake-toggle").checked=settings.shake;
    });
  }catch(error){
    console.error("Legend Wars could not finish startup:",error);
    safe("recover main menu",()=>showScreen("menu-screen"));
    $("profile-setup")?.classList.add("hidden");
  }finally{
    splash?.classList.add("hidden");
    appRoot.classList.remove("hidden");
  }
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
    button.type="button";button.className="map-card map-"+map.id+(profile.selectedMap===map.id?" selected":"");
    button.style.setProperty("--map-sky",map.sky);button.style.setProperty("--map-accent",map.accent);
    const preview=document.createElement("span");preview.className="map-preview";preview.setAttribute("aria-hidden","true");
    const icon=document.createElement("span");icon.className="map-card-icon";icon.textContent=icons[map.id]||"✦";
    const name=document.createElement("b");name.textContent=map.name;
    const subtitle=document.createElement("small");subtitle.textContent=map.subtitle;
    const status=document.createElement("em");status.textContent=profile.selectedMap===map.id?"SEÇİLİ":"ARENAYI SEÇ";
    button.append(preview,icon,name,subtitle,status);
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
  const giftReady=profile.dailyGiftDate!==new Date().toLocaleDateString("en-CA");
  const giftButton=$("shop-daily-gift-button");if(giftButton){giftButton.disabled=!giftReady;giftButton.textContent=giftReady?"HEDİYEYİ AL":"BUGÜN ALINDI";}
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
    const mastery=masteryStats(character.id),masteryBlock=document.createElement("div");masteryBlock.className="mastery-block";const masteryHead=document.createElement("div");masteryHead.className="mastery-head";const masteryTitle=document.createElement("span");masteryTitle.textContent="USTALIK";const masteryLevel=document.createElement("strong");masteryLevel.textContent="SEV "+mastery.level+"/10";masteryHead.append(masteryTitle,masteryLevel);const masteryTrack=document.createElement("div");masteryTrack.className="mastery-track";const masteryFill=document.createElement("i");masteryFill.style.width=mastery.progress+"%";masteryTrack.append(masteryFill);const masteryText=document.createElement("small");masteryText.textContent=mastery.xp+" / 900 USTALIK XP";masteryBlock.append(masteryHead,masteryTrack,masteryText);
    const select=document.createElement("button"); select.type="button"; select.textContent=owned?(profile.selected===character.id?"SELECTED":"SELECT"):(character.id==="wisp"?"VOID CRATE ONLY":character.unlockTrophies+" TROPHIES");
    select.disabled=!owned;
    select.addEventListener("click",()=>{
      if(!owned)return;
      profile.selected=character.id; saveProfile(); renderCharacters(); playSound("select");
    });
    card.append(top,trophyLabel,art,name,desc,stats,masteryBlock,select); grid.append(card);
  });

  const detail=$("character-detail");
  if(!detail)return;
  const selected=CHARACTERS.find(character=>character.id===profile.selected&&profile.unlocked.includes(character.id))||CHARACTERS[0];
  const kicker=document.createElement("p"); kicker.className="eyebrow"; kicker.textContent="SELECTED MACHINE-BEAST";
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
  const detailMastery=masteryStats(selected.id),detailBlock=document.createElement("div");detailBlock.className="mastery-block";const detailHead=document.createElement("div");detailHead.className="mastery-head";const detailLabel=document.createElement("span");detailLabel.textContent="SAVAŞÇI USTALIĞI";const detailLevel=document.createElement("strong");detailLevel.textContent="SEV "+detailMastery.level+"/10";detailHead.append(detailLabel,detailLevel);const detailTrack=document.createElement("div");detailTrack.className="mastery-track";const detailFill=document.createElement("i");detailFill.style.width=detailMastery.progress+"%";detailTrack.append(detailFill);const detailXp=document.createElement("small");detailXp.textContent=detailMastery.xp+" / 900 XP · Seviye ödülleri altın ve kasa";detailBlock.append(detailHead,detailTrack,detailXp);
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
  detail.replaceChildren(kicker,visual,title,role,description,stats,detailBlock,skillHeading,skills,fight);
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
let setupAvatar="";
function showProfileSetup(){
  const modal=$("profile-setup");if(!modal)return;
  $("setup-name").value=profile.name==="RiftRunner"?"":profile.name;
  setupAvatar="";
  $("setup-avatar-picker").querySelectorAll("[data-avatar]").forEach(button=>button.classList.remove("selected"));
  modal.classList.remove("hidden");
}
function finishProfileSetup(){
  // A blank name must never trap the player behind the onboarding dialog.
  const name=sanitizeName($("setup-name").value).slice(0,16);
  if(!name||!setupAvatar){$("setup-status")&&($("setup-status").textContent="Geçerli, küfür içermeyen bir ad ve profil simgesi seçmelisin.");return;}
  profile.name=name;profile.avatar=setupAvatar;profile.onboardingComplete=true;
  saveProfile();$("player-name").value=name;$("account-name").value=name;
  registerSocialProfile();
  $("profile-setup").classList.add("hidden");playSound("reward");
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
  if($("daily-gift-status"))$("daily-gift-status").textContent="Bugünkü rastgele hediyen: "+gift.label;
  if($("shop-status"))$("shop-status").textContent="Günlük ödül alındı: "+gift.label+" · Altın: "+profile.coins+" · Elmas: "+profile.gems;
  playSound("reward");
}
function claimTrophiesAfterMatch(won) {
  const characterId=profile.selected;
  const current=Math.max(0,Number(profile.characterTrophies[characterId])||0);
  profile.characterTrophies[characterId]=Math.max(0,current+(won?30:-3));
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
  const now=audio.currentTime;
  const pitch=Math.max(.78,Math.min(1.3,(character?.voicePitch||110)/110));
  const presets={
    hit:{start:260,end:118,duration:.16,volume:.15,wave:"triangle"},
    swing:{start:520,end:210,duration:.12,volume:.085,wave:"sawtooth"},
    kick:{start:310,end:95,duration:.2,volume:.13,wave:"triangle"},
    skill:{start:520,end:980,duration:.28,volume:.12,wave:"sawtooth"},
    super:{start:760,end:1420,duration:.72,volume:.19,wave:"sawtooth"},
    hazard:{start:145,end:55,duration:.28,volume:.12,wave:"square"},
    guard:{start:520,end:240,duration:.2,volume:.11,wave:"sine"},
    heal:{start:460,end:920,duration:.38,volume:.10,wave:"sine"},
    reward:{start:640,end:1120,duration:.42,volume:.11,wave:"triangle"},
    level:{start:440,end:880,duration:.5,volume:.12,wave:"sine"},
    select:{start:420,end:330,duration:.08,volume:.045,wave:"sine"},
    crate:{start:170,end:520,duration:.4,volume:.13,wave:"triangle"}
  };
  const p=presets[kind]||presets.hit,duration=p.duration;
  const osc=audio.createOscillator(),gain=audio.createGain(),filter=audio.createBiquadFilter();
  osc.type=p.wave;filter.type="lowpass";filter.frequency.setValueAtTime(kind==="super"?2600:1900,now);
  osc.frequency.setValueAtTime(p.start*pitch,now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(45,p.end*pitch),now+duration);
  gain.gain.setValueAtTime(.0001,now);
  gain.gain.exponentialRampToValueAtTime(p.volume,now+.018);
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  osc.connect(filter);filter.connect(gain);gain.connect(audio.destination);
  osc.start(now);osc.stop(now+duration+.03);
  if(kind==="super"||kind==="skill"||kind==="hit"){
    const sub=audio.createOscillator(),subGain=audio.createGain();
    sub.type="sine";sub.frequency.setValueAtTime(kind==="super"?310:kind==="skill"?240:125,now);
    sub.frequency.exponentialRampToValueAtTime(kind==="super"?175:kind==="skill"?105:65,now+duration*.72);
    subGain.gain.setValueAtTime(.0001,now);subGain.gain.linearRampToValueAtTime(kind==="super"?.075:kind==="skill"?.055:.05,now+.025);
    subGain.gain.exponentialRampToValueAtTime(.0001,now+duration*.82);
    sub.connect(subGain);subGain.connect(audio.destination);sub.start(now);sub.stop(now+duration);
  }
  if(kind==="super"||kind==="skill"){
    const length=Math.max(1,Math.floor(audio.sampleRate*(kind==="super"?.48:.22)));
    const buffer=audio.createBuffer(1,length,audio.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);
    const noise=audio.createBufferSource(),noiseFilter=audio.createBiquadFilter(),noiseGain=audio.createGain();
    noise.buffer=buffer;noiseFilter.type="highpass";noiseFilter.frequency.setValueAtTime(kind==="super"?1050:780,now);
    noiseFilter.frequency.exponentialRampToValueAtTime(kind==="super"?520:360,now+(kind==="super"?.48:.22));noiseFilter.Q.value=.45;
    noiseGain.gain.setValueAtTime(.0001,now);noiseGain.gain.linearRampToValueAtTime(kind==="super"?.12:.065,now+.025);
    noiseGain.gain.exponentialRampToValueAtTime(.0001,now+(kind==="super"?.48:.22));
    noise.connect(noiseFilter);noiseFilter.connect(noiseGain);noiseGain.connect(audio.destination);noise.start(now);
  }
}
function playVoice(kind,character) { playSound(kind==="super"?"super":"skill",character); }
function speakCombatLine(character,playerId,kind="battle") {
  if(!settings.sound||!("speechSynthesis" in window)||typeof SpeechSynthesisUtterance==="undefined")return;
  const now=performance.now(),key=String(playerId||character?.id||"fighter");
  if(now-(state.voiceLineTimes[key]||0)<2300||window.speechSynthesis.speaking)return;
  state.voiceLineTimes[key]=now;
  const choices=Array.isArray(character?.voiceLines)?character.voiceLines:[];
  const phrase=kind==="super"?(character?.superShout||"YAAH!"):kind==="hurt"?"Ah!":(choices[Math.floor(Math.random()*choices.length)]||"Haydi!");
  const utterance=new SpeechSynthesisUtterance(phrase);
  utterance.lang="tr-TR";
  const voices=window.speechSynthesis.getVoices?.()||[];
  const turkish=voices.find(voice=>/^tr/i.test(voice.lang));
  if(turkish)utterance.voice=turkish;
  utterance.pitch=Math.max(.65,Math.min(1.65,(character?.voicePitch||110)/110));
  utterance.rate=kind==="super"?1.22:1.13;
  utterance.volume=.58;
  try{window.speechSynthesis.speak(utterance);}catch{}
}
function playAnimeShout(character,playerId) { speakCombatLine(character,playerId,"super"); }
function playHurtVoice(player) { speakCombatLine(getCharacter(player.characterId),player.id,"hurt"); }
function playBattleLine(character,playerId) { speakCombatLine(character,playerId,"battle"); }
function setAmbient(enabled) {
  if(!enabled){
    if(state.ambient){try{window.clearInterval(state.ambient.timer);state.ambient.gain.gain.setTargetAtTime(.0001,state.audio.currentTime,.15);for(const osc of state.ambient.oscs||[state.ambient.osc])osc.stop(state.audio.currentTime+.5);}catch{}state.ambient=null;}
    return;
  }
  const audio=ensureAudio();if(!audio||state.ambient)return;
  const master=audio.createGain(),filter=audio.createBiquadFilter();
  master.gain.value=.012;filter.type="lowpass";filter.frequency.value=720;
  filter.connect(master);master.connect(audio.destination);
  const notes=[55,82.41,110,164.81];
  const oscs=notes.map((frequency,index)=>{
    const osc=audio.createOscillator(),gain=audio.createGain();
    osc.type=index===3?"triangle":"sine";osc.frequency.value=frequency;gain.gain.value=index===3?.12:.22;
    osc.connect(gain);gain.connect(filter);osc.start();return osc;
  });
  const lead=audio.createOscillator(),leadGain=audio.createGain();
  lead.type="sine";lead.frequency.value=220;leadGain.gain.value=.0001;lead.connect(leadGain);leadGain.connect(filter);lead.start();
  const melody=[220,246.94,196,164.81,220,293.66,246.94,196];let note=0;
  const timer=window.setInterval(()=>{
    if(!state.ambient)return;
    const time=audio.currentTime;lead.frequency.setTargetAtTime(melody[note++%melody.length],time,.08);
    leadGain.gain.setTargetAtTime(.045,time,.12);leadGain.gain.setTargetAtTime(.0001,time+.48,.18);
  },650);
  state.ambient={osc:oscs[0],oscs:[...oscs,lead],gain:master,timer};
}
function applySettingsFromUI() {
  settings.language=normalizeSettings({...settings,language:$("language-select").value}).language;
  settings.graphics=$("graphics-select").value;
  settings.renderResolution=$("render-resolution-select").value;
  settings.performanceMode=$("performance-toggle").checked;
  settings.effects=$("effects-select").value;
  settings.sound=$("sound-toggle").checked;
  settings.music=$("music-toggle").checked;
  settings.shake=$("shake-toggle").checked;
  saveSettings();configureCanvasQuality();setAmbient(settings.music);
  $("settings-status").textContent=t("settings_saved");
}
function addVfx(x,y,color,type,damage=0) {
  const touch=window.matchMedia?.("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
  const count=settings.performanceMode?(touch?2:4):settings.effects==="low"?4:settings.effects==="high"?(touch?10:24):(touch?8:16);
  const limit=settings.performanceMode?48:settings.graphics==="low"?72:settings.graphics==="medium"?120:180;
  const ultimate=type==="skill4";
  state.vfx.push({x,y,color,type,life:0,maxLife:ultimate?1.42:type==="slam"?1.08:type.startsWith("skill")?1.02:type==="heavy"?.9:.68,damage});
  if(settings.effects!=="low"||settings.performanceMode){
    for(let i=0;i<Math.min(ultimate?12:count, count*(ultimate&&!settings.performanceMode?1.35:1));i++){
      const angle=Math.random()*Math.PI*2;
      const speed=(ultimate?125:85)+Math.random()*(ultimate?310:225);
      state.vfx.push({particle:true,x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:0,maxLife:.34+Math.random()*.52,color,size:(ultimate?3:2)+Math.random()*(ultimate?5:4)});
    }
  }
  if(state.vfx.length>limit)state.vfx.splice(0,state.vfx.length-limit);
  if(damage>0)state.floatingTexts.push({x,y:y-28,text:"-"+Math.round(damage),life:0,maxLife:.7,color:"#fff1ca"});
  if(settings.shake)state.cameraShake=Math.max(state.cameraShake,Math.min(27,6+damage*.12));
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
  if(attacker&&event.damage>0&&(!state.bestPlay||event.damage>state.bestPlay.damage)){const labels={skill4:"SÜPER GÜÇ",basic:"NORMAL SALDIRI",slam:"YERE VURUŞ",skill0:"ÖZEL GÜÇ 1",skill1:"ÖZEL GÜÇ 2",skill2:"ÖZEL GÜÇ 3"};state.bestPlay={damage:Math.round(Number(event.damage)||0),attacker:getCharacter(attacker.characterId).name,action:labels[event.action]||String(event.action||"HAMLE").toLocaleUpperCase("tr-TR")};}
  if(attacker&&event.action==="skill4"&&(state.mode==="solo"?attacker.id==="you":attacker.id===state.socket?.id))recordMissionProgress("supers",1);
  const point=screenPoint(target,state.cameraX||0);
  const color=event.action==="heal"?"#8ce3a8":event.action==="shield"?"#9adbe8":event.action==="basic"?"#ffd3a0":event.action==="skill1"?"#7be5f2":event.action==="skill2"?"#ffc07a":event.action==="skill3"?"#c9a1ff":event.action==="skill4"?"#4bdcff":"#f49c86";
  if(event.action==="slam"){
    if(attacker){
      if(Number.isFinite(event.attackerSlamCharges))attacker.slamCharges=event.attackerSlamCharges;
      else attacker.slamCharges=Math.max(0,(attacker.slamCharges??2)-1);
      state.animations[attacker.id]={kind:"slam",until:performance.now()+620};
    }
    target.knockedDownUntil=performance.now()+2100;target.headWobbleUntil=performance.now()+1500;target.stunnedUntil=target.knockedDownUntil;
    state.animations[target.id]={kind:"down",until:target.knockedDownUntil};
    const slamNow=performance.now();
    state.slowMotionUntil=slamNow+850;state.cinematicEndAt=slamNow+1450;state.cinematicTargetId=attacker?.id||target.id;
    state.cameraShake=Math.max(state.cameraShake,25);state.hitStopUntil=Math.max(state.hitStopUntil,slamNow+75);
    const slamPoint=attacker?screenPoint(attacker,state.cameraX||0):point;
    addVfx(slamPoint.x,slamPoint.y-4,"#53eaff","slam",0);
  }
  if(attacker&&event.action!=="shield"&&event.action!=="heal"&&event.action!=="slam")addAttackTravel(attacker,target,event.action,event.damage||0);
  if(event.action!=="slam")addVfx(point.x,point.y-52,color,event.action,event.damage>0?event.damage:0);
  if(event.damage>0){
    target.damageWear=Math.min(1,(target.damageWear||0)+event.damage/Math.max(1,target.maxHp)*1.15);
    target.hitFlash=.32;
    playSound("hit",getCharacter(target.characterId));playHurtVoice(target);
  }
  else if(event.action==="heal")playSound("heal");
  if(attacker){
    if(event.action==="basic"||event.action==="swing"){
      const sequence=["jab","frontKick","spinKick","runPunch"];
      const index=state.comboIndex[attacker.id]||0;
      state.animations[attacker.id]={kind:sequence[index%sequence.length],until:performance.now()+([360,590,720,500][index%sequence.length])};
      state.comboIndex[attacker.id]=(index+1)%sequence.length;
    }else state.animations[attacker.id]={kind:event.action,until:performance.now()+(event.action==="skill4"?900:420)};
  }
  if(event.damage>0)state.animations[target.id]={kind:"hit",until:performance.now()+(event.damage>=95?650:280)};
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
function startArena(mode,challenge=false) {
  state.mode=mode;state.challengeMode=challenge===true;state.matchCharacterId=profile.selected;state.bestPlay=null;state.resultShown=false;state.matchIntroUntil=0;state.vfx.length=0;state.floatingTexts.length=0;state.cameraShake=0;state.currentMap=MAPS.find(map=>map.id===profile.selectedMap)||MAPS[0];state.onlineSuperCharge=null;state.superOwnerId=null;state.emoteBubbles.length=0;state.lastRender=0;state.renderPositions=Object.create(null);state.pendingJump=false;state.stick={x:0,z:0};state.cinematicTargetId=null;state.cinematicEndAt=0;state.slowMotionUntil=0;state.cinematicCount=0;
  $("match-overlay").classList.add("hidden");$("match-intro").classList.add("hidden");
  $("result-restart-btn")?.classList.add("hidden");
  $("arena-mode").textContent=state.challengeMode?"GÜNLÜK ARENA SINAVI":mode==="solo"?"TEK OYUNCULU":"ÇEVRİMİÇİ DÜELLO";
  $("arena-map-label").textContent=state.currentMap.name+(state.challengeMode?" · ARENA SINAVI":profile.funMode?" · EĞLENCE MODU":"");
  $("arena-room").textContent="";
  $("arena-hint").textContent="A/D hareket · W/S derinlik · SPACE: zıpla, havadayken tekrar bas: YER YUMRUĞU (2 hak) · J saldırı · Q/E/R/F güçler · C korun · V iyileş";
  updateSkillButtons();showScreen("arena-screen");
  if(mode==="solo"){
    const botCharacter=selectBotCharacter(CHARACTERS,profile.selected,profile.trophies,profile.level);
    const botNames=["Gece Avcısı","Kızıl Pençe","Demir Hayalet","Fırtına Lordu","Kül Savaşçısı","Kristal Muhafız","Gölge Ninja","Alev Kapanı","Son Muhafız","Mor Kasırga","Çelik Diş","Buz Yırtıcı"];
    const botName=botNames[Math.floor(Math.random()*botNames.length)];
    const bot=createFighter("bot",botCharacter,2.7,0.1,botName);
    const trophyFactor=Math.min(1,profile.trophies/2600);
    bot.powerScale=(.78+trophyFactor*.28+Math.min(.1,profile.level*.004))*(state.challengeMode?1.18:1);
    bot.aiRank=Math.min(1,.25+trophyFactor*.65+profile.level*.006+(state.challengeMode?.12:0));
    bot.maxHp=Math.round(bot.maxHp*(.94+trophyFactor*.12)*(state.challengeMode?1.18:1));bot.hp=bot.maxHp;
    state.cinematicCount=0;state.cinematicEndAt=0;state.cinematicTargetId=null;state.slowMotionUntil=0;state.localGame={players:[createFighter("you",selectedCharacter(),-2.7,0,profile.name),bot],remaining:MATCH_SECONDS,end:false,elapsed:0,hazards:profile.funMode?createFunHazards():[]};
    updateHud();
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
  if(Number.isFinite(remaining)){const clock=formatTime(remaining);$("match-time").textContent=clock;const centreClock=document.querySelector("#arena-screen .versus");if(centreClock)centreClock.textContent=clock;}
  const cooldowns=mine.cooldowns||[0,0,0,0];
  cooldowns.forEach((value,index)=>{const node=$("cooldown-"+index);node.style.transform="scaleY("+Math.min(1,Math.max(0,value/(char.skills[index].cooldown||1)))+")";});
  $("heal-count").textContent=mine.healCharges??3;
  const slamLabel=$("slam-charge-count");if(slamLabel)slamLabel.textContent=(mine.slamCharges??2)+" SLAMS";
}
function formatTime(seconds) {
  const value=Math.max(0,Math.ceil(seconds));
  return String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
}
function applySoloDamage(attacker,target,damage,action) {
  if(damage<=0||target.hp<=0||performance.now()<(target.knockedDownUntil||0))return;
  let actual=damage;
  if(target.shieldUntil>performance.now()&&action!=="skill4")actual*=.22;
  if(target.guard&&action!=="skill4")actual*=.42;
  const actionLabel=action==="slam"?"YERE VURUŞ":action==="skill4"?"SÜPER GÜÇ":action==="basic"||action==="swing"?"NORMAL SALDIRI":String(action||"HAMLE").toLocaleUpperCase("tr-TR");
  if(!state.bestPlay||actual>state.bestPlay.damage)state.bestPlay={damage:Math.round(actual),attacker:getCharacter(attacker.characterId).name,action:actionLabel,at:Date.now()};
  target.hp=Math.max(0,target.hp-actual);
  target.damageWear=Math.min(1,(target.damageWear||0)+actual/Math.max(1,target.maxHp)*1.15);
  target.hitFlash=.32;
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
function performGroundSlam(attacker,target) {
  const now=performance.now();
  if(!attacker||attacker.slamCharges<=0||attacker.y<0.12||now<(attacker.knockedDownUntil||0))return false;
  attacker.slamCharges-=1;attacker.y=0;attacker.vy=0;attacker.moving=false;
  attacker.attackCd=Math.max(attacker.attackCd||0,1.1);
  attacker.slamWindupUntil=0;state.slowMotionUntil=now+1450;state.cinematicEndAt=now+2300;state.cinematicTargetId=target.id;
  state.animations[attacker.id]={kind:"slam",until:now+1800};
  const point=screenPoint(attacker,state.cameraX||0);
  addVfx(point.x,point.y-4,paletteFor(getCharacter(attacker.characterId),attacker.id==="you"?characterSkin(attacker.characterId):"classic").accent,"slam",0);
  state.cameraShake=Math.max(state.cameraShake,34);state.hitStopUntil=Math.max(state.hitStopUntil,now+110);
  playSound("hit",getCharacter(attacker.characterId));
  if(target.hp>0&&now>=(target.knockedDownUntil||0)){
    applySoloDamage(attacker,target,95*(attacker.powerScale||1),"slam");
    target.knockedDownUntil=now+2100;target.headWobbleUntil=now+1600;target.stunnedUntil=target.knockedDownUntil;
    target.vy=0;target.y=0;target.knockback=(Math.sign(target.x-attacker.x||attacker.facing))*5.5;
    state.cinematicTargetId=target.id;state.cinematicEndAt=now+2300;
    state.animations[target.id]={kind:"down",until:target.knockedDownUntil};
  }
  return true;
}
function soloSkill(attacker,target,slot,charged=false) {
  const character=getCharacter(attacker.characterId);
  const skill=character.skills[slot];
  if(!skill||attacker.guard||performance.now()<(attacker.shieldUntil||0)||attacker.cooldowns[slot]>0||performance.now()<(attacker.stunnedUntil||0))return;
  if(slot===3&&!charged){
    if(state.superOwnerId&&state.superOwnerId!==attacker.id)return;
    if(!attacker.superCharge){
      state.superOwnerId=attacker.id;
      attacker.superCharge={slot,elapsed:0,duration:2};
      state.animations[attacker.id]={kind:"charge",until:performance.now()+2100};
      playAnimeShout(character,attacker.id);playSound("super",character);
    }
    return;
  }
  if(slot===3&&state.superOwnerId&&state.superOwnerId!==attacker.id)return;
  if(slot===3)state.superOwnerId=null;
  attacker.superCharge=null;
  attacker.cooldowns[slot]=skill.cooldown;
  if(slot===3&&state.cinematicCount<3){state.cinematicCount++;state.slowMotionUntil=performance.now()+950;}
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
    const p=screenPoint(attacker,state.cameraX||0);addVfx(p.x+attacker.facing*48,p.y-40,character.accent,"skill"+(slot+1),0);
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
  const now=performance.now();
  if(attacker.guard||now<(attacker.shieldUntil||0)||attacker.attackCd>0||now<(attacker.stunnedUntil||0)||now<(attacker.knockedDownUntil||0)||now<(target.knockedDownUntil||0))return;
  attacker.attackCd=.56;
  attacker.attackAnim=.42;
  const character=getCharacter(attacker.characterId);
  const sequence=character.basicMoves||["jab","frontKick","spinKick","runPunch"];
  const combo=(attacker.attackComboIndex||0)%sequence.length;
  const kind=sequence[combo];
  attacker.attackComboIndex=(combo+1)%sequence.length;
  const moveTimes={jab:360,frontKick:590,spinKick:720,runPunch:500,waterWhip:620,wavePunch:540,hammer:760,stonePunch:650,claw:420,flameRush:560,rootSwipe:590,thornPunch:660,airSlash:480,windKick:620,phaseStrike:500,ghostClaw:610};
  state.animations[attacker.id]={kind,until:performance.now()+(moveTimes[kind]||520)};
  playSound(["jab","phaseStrike"].includes(kind)?"swing":"kick",character);
  if(kind==="runPunch"&&!attacker.moving)attacker.x=Math.max(-4.4,Math.min(4.4,attacker.x+(attacker.facing||1)*.16));
  const range=getCharacter(attacker.characterId).basicRange||1.6;
  const close=Math.abs(attacker.x-target.x)<range&&Math.abs(attacker.z-target.z)<1.05&&Math.abs(attacker.y-target.y)<1.4;
  if(close){
    applySoloDamage(attacker,target,getCharacter(attacker.characterId).damage*(attacker.powerScale||1),"basic");
    if(Math.abs(attacker.x-target.x)>1.75){
      const point=screenPoint(target,state.cameraX||0);
      addVfx(point.x,point.y-68,getCharacter(attacker.characterId).accent,"basic-range",0);
    }
  }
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
function updateSolo(dt) {
  const game=state.localGame;if(!game||game.end)return;
  if(performance.now()<state.hitStopUntil)return;
  if(performance.now()<(state.slowMotionUntil||0))dt*=.28;
  game.elapsed+=dt;game.remaining=Math.max(0,game.remaining-dt);
  const player=game.players[0],bot=game.players[1];
  const move=readMovementInput(state);
  moveFighter(player,dt,move,getCharacter);
  player.guard=state.held.has("guard")||state.keys.has(settings.bindings.guard);
  // Hold the fighter in the air during the slam wind-up so gravity cannot cancel it.
  if(player.slamWindupUntil){player.y=Math.max(player.y,.24);player.vy=0;}
  if(state.pendingJump){
    const now=performance.now();
    if(player.y<=.001&&now>=(player.knockedDownUntil||0)){player.vy=7.6;player.y=.01;state.animations[player.id]={kind:"jump",until:now+360};}
    else if(player.y>.06&&!player.slamWindupUntil&&player.slamCharges>0){player.slamWindupUntil=now+360;player.y=Math.max(player.y,.24);player.vy=0;state.animations[player.id]={kind:"slamWindup",until:player.slamWindupUntil};}
  }
  if(player.slamWindupUntil&&performance.now()>=player.slamWindupUntil){player.slamWindupUntil=0;performGroundSlam(player,bot);}
  if(state.held.has("attack")||state.keys.has(settings.bindings.attack))soloBasic(player,bot);
  if(state.pendingSkill>=0)soloSkill(player,bot,state.pendingSkill);
  if(state.pendingHeal)doHeal(player);
  state.pendingSkill=-1;state.pendingHeal=false;state.pendingJump=false;
  advanceSuperCharge(player,bot,dt);

  updateEnemyAI({
    player,bot,dt,state,getCharacter,
    moveFighter:(fighter,delta,vector)=>moveFighter(fighter,delta,vector,getCharacter),
    doBasic:soloBasic,doSkill:soloSkill,doHeal,doSlam:performGroundSlam,advanceSuperCharge
  });
  updateFunHazards(game.players);
  if(bot.hp<=0){game.end=true;finishMatch(true,"knockout");}
  else if(player.hp<=0){game.end=true;finishMatch(false,"knockout");}
  else if(game.remaining<=0){game.end=true;finishMatch(player.hp>=bot.hp,"time");}
  updateHud();
}
function finishMatch(won,reason) {
  if(state.resultShown)return;state.resultShown=true;profile.matches=(profile.matches||0)+1;
  if(won===null)addProgress(60,10,1);
  else if(won){profile.wins=(profile.wins||0)+1;claimTrophiesAfterMatch(true);addProgress(state.challengeMode?160:110,state.challengeMode?40:25,3);}
  else{profile.losses=(profile.losses||0)+1;claimTrophiesAfterMatch(false);addProgress(45,0,1);profile.xp=Math.max(0,profile.xp-10);}
  recordMissionProgress("matches",1);if(won)recordMissionProgress("wins",1);
  if(won&&profile.wins%3===0)profile.crates.relic=(profile.crates.relic||0)+1;
  const mastery=addMastery(state.matchCharacterId||profile.selected,won===true);
  if(state.challengeMode&&won&&profile.challengeRewardDate!==getPeriodKeys().day){profile.challengeRewardDate=getPeriodKeys().day;addProgress(60,20,0);}
  saveProfile();renderTrophies();renderCrates();renderPass();renderMissions();renderCharacters();
  $("result-kicker").textContent=state.challengeMode?"GÜNLÜK SINAV TAMAMLANDI":reason==="time"?t("time_up"):"MATCH COMPLETE";
  $("match-result").textContent=won===null?t("draw"):won?t("victory"):t("defeat");
  $("match-detail").textContent=won===null?"Beraberlik ödülleri kazandın.":won?"Zafer ödülleri ve savaşçı ustalığı kazandın.":"45 XP, 1 elmas ve savaşçı ustalığı kazandın.";
  const highlight=$("match-highlight");
  if(highlight){
    const hasRecord=!!state.bestPlay;
    highlight.classList.toggle("has-record",hasRecord);
    highlight.textContent=hasRecord
      ?"✦ EFSANE ANI · EN GÜÇLÜ HAMLE: "+state.bestPlay.attacker+" · "+state.bestPlay.action+" · "+state.bestPlay.damage+" HASAR"
      :"EFSANE ANI · Bu maçta kaydedilmiş bir isabet bulunamadı.";
  }
  if(mastery.levels>0&&$("event-status"))$("event-status").textContent="Savaşçı ustalığı "+mastery.after.level+". seviyeye yükseldi!";
  $("match-overlay").classList.remove("hidden");$("result-restart-btn")?.classList.toggle("hidden",state.mode!=="solo");if(won)playSound("reward");
}
function connectSocket() {
  const nativeApp=!!(window.Capacitor?.isNativePlatform?.()||window.Capacitor?.getPlatform?.()==="android");
  const configuredServer=String(window.LEGEND_WARS_SERVER_URL||"").trim();
  if(nativeApp&&!configuredServer){
    const status=$("online-status");
    if(status)status.textContent="Çevrimiçi sunucu adresi ayarlanmamış. Tek oyunculu mod kullanılabilir.";
    return null;
  }
  if(!state.socket) {
    state.socket = window.io
      ? window.io({reconnection:true,timeout:8000})
      : new BrowserRoomSocket();
    state.socket.on("connect",()=>{state.profileReady=false;$("online-status").textContent=t("connected");registerSocialProfile();if(state.socialHeartbeat)clearInterval(state.socialHeartbeat);state.socialHeartbeat=setInterval(()=>{if(state.socket?.connected)state.socket.emit("profile:heartbeat",{});},30000);});
    state.socket.on("profile:ready",({userId})=>{state.profileReady=!!userId;if(userId){profile.socialId=userId;saveProfile();}$("friends-status").textContent="Oyuncu profili sunucuya bağlandı.";requestFriendsList();});
    state.socket.on("friends:list:result",renderFriends);
    state.socket.on("leaderboard:result",(result)=>{const {scope,players,disclaimer}=result;const host=$("leaderboard-list");if(!host)return;host.replaceChildren();if(!players?.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="Henüz sıralamada oyuncu yok. İlk oyuncu sen ol!";host.append(empty);}else players.forEach((player,index)=>{const row=document.createElement("div");row.className="leaderboard-row";const rank=document.createElement("b");rank.textContent="#"+(index+1);const avatar=document.createElement("span");avatar.textContent=player.avatar||"⚔";const name=document.createElement("strong");name.textContent=player.name;const score=document.createElement("b");score.textContent=Number(player.trophies||0).toLocaleString("tr-TR")+" 🏆";row.append(rank,avatar,name,score);host.append(row);});$("leaderboard-message").textContent=(scope==="world"?"Dünya sıralaması":"Türkiye sıralaması")+" · "+(players?.length||0)+" oyuncu · Günde 3 kez yenilenir"+(result.updatedAt?" · Son güncelleme: "+new Date(result.updatedAt).toLocaleString("tr-TR"):"")+(result.refreshAt?" · Sonraki: "+new Date(result.refreshAt).toLocaleString("tr-TR"):"")+". "+disclaimer;});
    state.socket.on("friends:search:results",({players})=>{renderSocialRows("friends-search-results",players,"search");$("friends-status").textContent=(players?.length||0)+" oyuncu bulundu.";});
    state.socket.on("friends:updated",({message})=>{$("friends-status").textContent=message||"Arkadaş listen güncellendi.";requestFriendsList();});
    state.socket.on("friends:invite:sent",({message})=>{$("friends-status").textContent=message||"Davet gönderildi.";});
    state.socket.on("friends:invite:received",({fromName,code})=>{if(!/^\\d{6}$/.test(String(code||"")))return;if(window.confirm((fromName||"Arkadaşın")+" seni özel odaya davet ediyor. Katılmak ister misin?")){$("room-code").value=code;showScreen("online-screen");joinRoom();}});
    state.socket.on("clans:mine",renderMyClan);
    state.socket.on("clans:search:results",({clans})=>renderClanRows(clans));
    state.socket.on("clans:updated",({message})=>{$("clans-status").textContent=message||"Klan bilgisi güncellendi.";requestMyClan();});
    state.socket.on("clans:error",({message})=>{$("clans-status").textContent=message||"Klan işlemi tamamlanamadı.";});
    state.socket.on("social:error",({message})=>{$("friends-status").textContent=message||"Sosyal özellik hatası.";});
    state.socket.on("connect_error",()=>{$("online-status").textContent=t("not_connected");});
    state.socket.on("room:created",({code})=>{
      state.roomCode=code;$("created-code").textContent=code;$("room-code-box").classList.remove("hidden");$("online-status").textContent=t("room_created");
    });
    state.socket.on("room:joined",({code})=>{state.roomCode=code;$("online-status").textContent=t("waiting");});
    state.socket.on("match:start",()=>{state.onlineMatchStarting=true;});
    state.socket.on("room:state",(room)=>{
      state.onlineRoom=room;
      (room.players||[]).forEach((player)=>{player.guard=player.guarding===true;player.shieldUntil=player.shield?performance.now()+130:0;player.knockedDownUntil=performance.now()+(player.downRemaining||0);player.headWobbleUntil=performance.now()+(player.headWobbleRemaining||0);});
      if(room.status==="playing"&&(state.screen!=="arena-screen"||state.mode!=="online"))startArena("online");
      if(room.status==="waiting"&&state.screen!=="arena-screen")$("online-status").textContent=t("waiting");
      updateHud();
    });
    state.socket.on("combat:fx",onCombatFx);
    state.socket.on("game:emote",({playerId,emoji})=>{
      if(!["😎","😂","👏","⚡","🔥","😈","💪"].includes(emoji))return;
      state.emoteBubbles.push({id:playerId,emoji,life:0,maxLife:1.8});
    });
    state.socket.on("room:error",({message})=>{$("online-status").textContent=message||"Room error";if(state.screen==="arena-screen")showScreen("online-screen");});
    state.socket.on("match:end",(data)=>{
      const won=data.winnerId===null?null:data.winnerId===state.socket.id;
      finishMatch(won,data.reason||"knockout");
    });
    state.socket.on("disconnect",()=>{state.profileReady=false;$("online-status").textContent="Connection lost. Reconnecting…";});
  }
  return state.socket;
}
function afterProfileReady(socket,callback) {
  const run=()=>{
    if(state.profileReady){callback();return;}
    socket.once("profile:ready",()=>{if(state.profileReady)callback();});
  };
  if(socket.connected)run();
  else socket.once("connect",run);
}
function quickMatch(){
  const socket=connectSocket();if(!socket)return;
  $("online-status").textContent="Oyuncu profili hazırlanıyor…";
  $("room-code-box").classList.add("hidden");
  afterProfileReady(socket,()=>{
    $("online-status").textContent="Rakip aranıyor…";
    socket.emit("match:quick",{name:profile.name,characterId:profile.selected});
  });
}
function createRoom() {
  const socket=connectSocket();if(!socket)return;
  $("room-code-box").classList.add("hidden");
  $("online-status").textContent="Oyuncu profili hazırlanıyor…";
  afterProfileReady(socket,()=>{
    $("online-status").textContent="Oda oluşturuluyor…";
    socket.emit("room:create",{name:profile.name,characterId:profile.selected});
  });
}
function joinRoom() {
  const socket=connectSocket();if(!socket)return;
  const code=$("room-code").value.replace(/\D/g,"");
  if(!/^\d{6}$/.test(code)){$("online-status").textContent=t("invalid_code");return;}
  $("online-status").textContent="Oyuncu profili hazırlanıyor…";
  afterProfileReady(socket,()=>{
    $("online-status").textContent="Odaya katılınıyor…";
    socket.emit("room:join",{code,name:profile.name,characterId:profile.selected});
  });
}
function sendOnlineInput(now) {
  if(!state.socket?.connected||state.onlineRoom?.status!=="playing")return;
  if(now-state.lastNetworkSend<GAME_CONFIG.onlineInputIntervalMs)return;
  state.lastNetworkSend=now;
  const move=readMovementInput(state);
  const guarding=state.held.has("guard")||state.keys.has(settings.bindings.guard);
  if(state.pendingSkill===3&&!state.onlineSuperCharge&&!guarding){
    state.onlineSuperCharge={started:now,elapsed:0};
    playAnimeShout(selectedCharacter(),state.socket?.id||"you");playSound("super",selectedCharacter());
  }
  let skillToSend=state.pendingSkill;
  if(state.onlineSuperCharge){
    state.onlineSuperCharge.elapsed=(now-state.onlineSuperCharge.started)/1000;
    if(state.onlineSuperCharge.elapsed>=2){skillToSend=3;state.onlineSuperCharge=null;}
    else skillToSend=-1;
  }
  state.socket.emit("game:input",{
    x:move.x,z:move.z,jump:state.pendingJump,
    attack:!guarding&&(state.held.has("attack")||state.keys.has(settings.bindings.attack)),
    skill:guarding?-1:skillToSend,guard:guarding,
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
  const plate=(points)=>polygon(points,"#182536",accent,2);
  // Mechanical half: a visible shoulder shell, segmented forearm and lit joint.
  plate([[7,-108],[24,-119],[39,-107],[34,-91],[14,-92]]);
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(27,-104,4,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(14,-101);ctx.lineTo(32,-111);ctx.stroke();
  // Beast half varies by species; the human-like stick silhouette remains readable.
  if(character.shape==="abyss"){
    polygon([[-10,-108],[-33,-129],[-30,-103],[-45,-92],[-18,-91]],color,accent,2);
    ctx.strokeStyle=accent;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-2,-60);ctx.quadraticCurveTo(-30,-28,-43,-5);ctx.stroke();
    polygon([[-43,-5],[-58,-18],[-38,-17]],accent,null,0);
  }else if(character.shape==="bastion"){
    polygon([[-10,-109],[-36,-116],[-43,-96],[-25,-84],[-8,-92]],"#5e6778",accent,3);
    ctx.strokeStyle="#b7c6d8";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(18,-60);ctx.lineTo(29,-35);ctx.lineTo(20,-17);ctx.stroke();
  }else if(character.shape==="cinder"){
    polygon([[-7,-116],[-22,-142],[-18,-111],[-36,-101],[-13,-99]],accent,color,2);
    polygon([[7,-87],[25,-92],[31,-78],[12,-73]],"#344052",accent,2);
    ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-4,-58);ctx.quadraticCurveTo(-30,-35,-37,-6);ctx.stroke();
  }else if(character.shape==="thorn"){
    polygon([[-9,-109],[-29,-129],[-26,-105],[-42,-92],[-15,-91]],color,accent,2);
    for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-5+i*4,-75+i*10);ctx.lineTo(-20+i*4,-88+i*10);ctx.lineTo(-11+i*4,-67+i*10);ctx.fillStyle=accent;ctx.fill();}
  }else if(character.shape==="mantis"){
    polygon([[-8,-112],[-30,-139],[-20,-105],[-47,-91],[-17,-89]],"#1a2634",accent,2);
    polygon([[6,-104],[38,-124],[28,-92],[11,-88]],color,accent,2);
    ctx.strokeStyle=accent;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-1,-62);ctx.lineTo(-24,-36);ctx.lineTo(-35,-15);ctx.stroke();
  }else{
    ctx.globalAlpha=.72;polygon([[-12,-112],[-37,-130],[-27,-96],[-44,-80],[-12,-90]],"#25253a",accent,2);
    ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,-60);ctx.quadraticCurveTo(34,-37,24,-7);ctx.stroke();
    ctx.globalAlpha=1;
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
function drawSpeciesArmor(character,color,accent,now,breath=0) {
  ctx.save();
  ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:7;
  if(character.shape==="abyss"){
    polygon([[-12,-91],[-27,-81],[-19,-67],[-5,-73]],"#16465a",accent,2);
    polygon([[12,-91],[27,-81],[19,-67],[5,-73]],"#16465a",accent,2);
    polygon([[-4,-70],[-16,-48],[0,-54],[16,-48],[4,-70]],"#17627a",accent,2);
    for(let i=0;i<3;i++){ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-9-i*2,-95+i*7);ctx.lineTo(-20-i*3,-92+i*8);ctx.stroke();}
  }else if(character.shape==="bastion"){
    polygon([[-18,-103],[-35,-110],[-43,-96],[-31,-78],[-13,-84]],"#606b82",accent,2.5);
    polygon([[18,-103],[35,-110],[43,-96],[31,-78],[13,-84]],"#606b82",accent,2.5);
    polygon([[-15,-92],[0,-101],[15,-92],[13,-67],[0,-61],[-13,-67]],"#343e57","#e5e5ff",2);
    ctx.fillStyle=accent;ctx.fillRect(-3,-88,6,18);
  }else if(character.shape==="cinder"){
    polygon([[-12,-110],[-30,-139],[-25,-105],[-12,-96]],"#7e302b",accent,2);
    polygon([[10,-109],[31,-133],[25,-99],[12,-94]],"#7e302b",accent,2);
    polygon([[-15,-93],[-2,-103],[17,-91],[11,-65],[-10,-67]],"#632c32",accent,2);
    ctx.strokeStyle="#ffb05f";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-13,-78);ctx.lineTo(-2,-87);ctx.lineTo(7,-76);ctx.lineTo(15,-86);ctx.stroke();
  }else if(character.shape==="thorn"){
    polygon([[-13,-99],[-33,-116],[-31,-89],[-18,-76],[0,-81]],"#315d3e",accent,2);
    polygon([[13,-99],[33,-116],[31,-89],[18,-76],[0,-81]],"#315d3e",accent,2);
    for(let i=0;i<5;i++){const x=-18+i*9;polygon([[x,-94],[x-5,-110-(i%2)*8],[x+4,-99]],"#79a94f",accent,1);}
    ctx.strokeStyle="#9de18a";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-13,-65);ctx.quadraticCurveTo(0,-80,13,-65);ctx.stroke();
  }else if(character.shape==="mantis"){
    polygon([[-8,-96],[-40,-123],[-32,-88],[-10,-74]],"#a08a3d",accent,2);
    polygon([[8,-96],[40,-123],[32,-88],[10,-74]],"#a08a3d",accent,2);
    polygon([[-12,-83],[0,-96],[12,-83],[6,-61],[-6,-61]],"#76652f",accent,2);
    line([[-10,-98],[-30,-117],[-44,-121]],accent,3,6);
    line([[10,-98],[30,-117],[44,-121]],accent,3,6);
  }else{
    ctx.globalAlpha=.82;
    polygon([[-14,-99],[-34,-113],[-30,-78],[-13,-62],[0,-74]],"#443a73",accent,2);
    polygon([[14,-99],[34,-113],[30,-78],[13,-62],[0,-74]],"#443a73",accent,2);
    for(let i=0;i<3;i++){const a=now*.001+i*Math.PI*2/3;ctx.fillStyle=accent;ctx.beginPath();ctx.arc(Math.cos(a)*34,-91+Math.sin(a)*20,3,0,Math.PI*2);ctx.fill();}
  }
  ctx.restore();
}
function drawSpeciesHead(character,color,accent,now) {
  ctx.save();ctx.translate(0,-132);ctx.shadowColor=accent;ctx.shadowBlur=settings.performanceMode||settings.graphics==="low"?0:8;
  if(character.shape==="abyss"){
    polygon([[-13,-8],[-17,-25],[-5,-17],[0,-28],[7,-17],[17,-24],[13,-5],[8,9],[-8,9]],"#12506a",accent,2);
    polygon([[-7,5],[0,13],[7,5]],"#0b273a",accent,1);
  }else if(character.shape==="bastion"){
    polygon([[-15,-12],[-18,-19],[18,-19],[15,11],[0,17],[-15,11]],"#68748a",accent,3);
    polygon([[-8,-3],[0,-8],[8,-3],[6,7],[-6,7]],"#242d43","#e8e7ff",1.5);
  }else if(character.shape==="cinder"){
    polygon([[-13,-8],[-22,-30],[-6,-20],[0,-34],[7,-19],[22,-29],[13,-5],[7,10],[-7,10]],"#9c3e32",accent,2);
    ctx.strokeStyle="#ffb45e";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-9,9);ctx.lineTo(0,13);ctx.lineTo(9,9);ctx.stroke();
  }else if(character.shape==="thorn"){
    polygon([[-14,-8],[-23,-22],[-9,-17],[0,-29],[9,-17],[23,-22],[14,-5],[9,12],[-9,12]],"#3c7049",accent,2);
    for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(i*9,-14);ctx.lineTo(i*11,-26);ctx.lineTo(i*5,-19);ctx.fillStyle=accent;ctx.fill();}
  }else if(character.shape==="mantis"){
    polygon([[-11,-8],[-28,-21],[-8,-18],[0,-32],[8,-18],[28,-21],[11,-8],[7,12],[-7,12]],"#76632f",accent,2);
    line([[-5,-15],[-13,-32],[-22,-39]],accent,2,5);line([[5,-15],[13,-32],[22,-39]],accent,2,5);
  }else{
    polygon([[-14,-10],[-23,-22],[-7,-19],[0,-31],[7,-19],[23,-22],[14,-10],[8,13],[-8,13]],"#51427d",accent,2);
    ctx.globalAlpha=.75;ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,19,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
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
    case "specter": ctx.fillStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:11;ctx.beginPath();ctx.ellipse(-6,0,2.5,7,-.12,0,Math.PI*2);ctx.ellipse(6,0,2.5,7,.12,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle=accent;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(-4,7);ctx.quadraticCurveTo(0,11,4,7);ctx.stroke();break;
  }
  ctx.restore();
}

function drawStickman(player,now,dt=1/60) {
  const character=getCharacter(player.characterId);
  const isLocal=player.id==="you"||player.id===state.socket?.id;
  const {color,accent}=paletteFor(character,isLocal?characterSkin(character.id):"classic");
  const frameDt=Math.max(1/120,Math.min(.06,dt||1/60));
  const previous=state.renderPositions[player.id];
  const blend=1-Math.exp(-frameDt*22);
  const renderState=previous||{x:player.x,z:player.z,y:player.y||0,sourceX:player.x,sourceZ:player.z,motion:0};
  const dx=player.x-(renderState.sourceX??player.x),dz=player.z-(renderState.sourceZ??player.z);
  const targetMotion=Math.min(1,Math.hypot(dx,dz)/frameDt/5.2);
  renderState.x+=(player.x-renderState.x)*blend;
  renderState.z+=(player.z-renderState.z)*blend;
  renderState.y+=((player.y||0)-renderState.y)*(1-Math.exp(-frameDt*25));
  renderState.motion+=(targetMotion-renderState.motion)*(1-Math.exp(-frameDt*12));
  renderState.sourceX=player.x;renderState.sourceZ=player.z;
  state.renderPositions[player.id]=renderState;
  const renderPlayer={...player,x:renderState.x,z:renderState.z,y:renderState.y};
  const point=screenPoint(renderPlayer,state.cameraX||0),scale=point.scale;
  const motion=renderState.motion;
  const anim=state.animations[player.id];
  const kind=anim&&anim.until>now?anim.kind:"idle";
  // Her saldırı tetiklemesinde 50 prosedürel poz varyantından biri seçilir.
  if(anim&&!Number.isInteger(anim.variant))anim.variant=Math.floor(Math.random()*50);
  const variant=anim?.variant??0;
  const seed=(variant+1)*12.9898+(player.characterId?.length||3)*78.233;
  const wave=Math.sin(seed)*.5+.5, reach=.82+wave*.36, twist=Math.sin(seed*.73)*.12;
  const durations={jab:.34,frontKick:.58,spinKick:.72,runPunch:.48,waterWhip:.62,wavePunch:.54,hammer:.76,stonePunch:.65,claw:.42,flameRush:.56,rootSwipe:.59,thornPunch:.66,airSlash:.48,windKick:.62,phaseStrike:.5,ghostClaw:.61,skill1:.48,skill2:.55,skill3:.55,skill4:1,charge:2,hit:.4,slam:.9,slamWindup:.9,down:1.45};
  const duration=durations[kind]||.5;
  const rawProgress=anim&&anim.until>now?Math.max(0,Math.min(1,1-(anim.until-now)/(duration*1000))):0;
  const progress=rawProgress*rawProgress*(3-2*rawProgress);
  const pulse=Math.sin(progress*Math.PI);
  const breath=Math.sin(now*.003+(character.voicePitch||100)*.04);
  const idleCycle=Math.sin(now*.0028+(character.voicePitch||90)*.03);
  const shoulderRoll=Math.sin(now*.004+player.x)*(.8+motion*2.4);
  const airborne=Math.max(0,Math.min(1,(player.y||0)*.55));
  const charging=!!player.superCharge||(player.id==="you"||player.id===state.socket?.id)&&!!state.onlineSuperCharge;
  const charge=player.superCharge?Math.min(1,player.superCharge.elapsed/2):player.id===state.socket?.id&&state.onlineSuperCharge?Math.min(1,state.onlineSuperCharge.elapsed/2):0;
  const facing=player.facing||1;
  const hit=kind==="hit"||(player.hitFlash||0)>0;
  const stunned=performance.now()<(player.stunnedUntil||0);
  const running=motion>.12||kind==="runPunch";
  const run=Math.sin(now*.018+player.x*2)*Math.max(.22,motion);
  const down=now<(player.knockedDownUntil||0);
  const wear=Math.max(0,Math.min(1,player.damageWear||0));
  const headWobble=now<(player.headWobbleUntil||0)?Math.sin(now*.025)*.24:0;
  const bob=(player.y||0)*-74+(down?8:Math.sin(now*.004+(character.voicePitch||90)*.02)*1.7)+Math.abs(run)*2.3+(character.flight?Math.sin(now*.004+(player.flightPhase||0))*4:0)+airborne*2;
  const kick=["frontKick","spinKick","windKick","airSlash"].includes(kind);
  const spin=kind==="spinKick"?pulse:0;
  const lean=down?0:stunned?.5:kind==="runPunch"?-.22*pulse:kind==="frontKick"?-.08*pulse:kind==="spinKick"?-.18*pulse:kind==="jab"?-.1*pulse:kind==="slam"?-.12*pulse:kind==="slamWindup"?.28*pulse:hit?.18+shoulderRoll*.004:(character.flight?player.flightTilt||0:0)+idleCycle*.012+shoulderRoll*.006+twist*pulse;
  ctx.save();
  ctx.translate(point.x,point.y+bob);
  ctx.scale(scale*facing,scale);
  ctx.rotate(down?Math.PI/2+Math.sin(now*.018)*.045:lean+(kind==="spinKick"?Math.sin(progress*Math.PI)*.42:kind==="slam"?Math.sin(progress*Math.PI*2)*.3:0));
  const stroke=(points,width,fill=color)=>{
    line(points,"#071019",width+7,0);
    line(points,fill,width,settings.performanceMode||settings.graphics==="low"?0:3);
    line(points.map(([x,y])=>[x-1.2,y-1.2]),accent,Math.max(1.3,width*.16),settings.performanceMode||settings.graphics==="low"?0:4);
  };
  const fist=(x,y,r=9)=>{
    ctx.save();
    ctx.fillStyle="#0b121b";ctx.strokeStyle=accent;ctx.lineWidth=2.4;
    ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:6;
    ctx.beginPath();ctx.roundRect(x-r,y-r,r*2,r*2,4);ctx.fill();ctx.stroke();
    ctx.shadowBlur=0;ctx.fillStyle=color;
    for(let n=0;n<3;n++){ctx.beginPath();ctx.roundRect(x-r+2+n*4,y-r+2,3,5,1);ctx.fill();}
    ctx.beginPath();ctx.arc(x+3,y+3,3,0,Math.PI*2);ctx.fill();
    ctx.restore();
  };
  const plate=(points,fill=color)=>{
    polygon(points,fill,"#071019",5);
    const highlight=points.map(([x,y])=>[x-.8,y-.8]);
    line(highlight,accent,1.7,settings.graphics==="low"?0:4);
  };
  // Ground contact, depth shadow and moving energy wake.
  ctx.fillStyle="#00000099";ctx.beginPath();ctx.ellipse(0,4,25+motion*10,7,0,0,Math.PI*2);ctx.fill();
  if(settings.effects!=="low"&&(motion>.12||kind==="runPunch")){
    ctx.save();ctx.globalAlpha=.28+motion*.25;ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.shadowColor=accent;ctx.shadowBlur=9;
    for(let n=0;n<3;n++){ctx.beginPath();ctx.moveTo(-22-n*7,-15-n*14);ctx.lineTo(-43-n*9,-17-n*14+Math.sin(now*.02+n)*3);ctx.stroke();}
    ctx.restore();
  }
  if(charging||kind.startsWith("skill")){
    ctx.save();ctx.globalAlpha=charging?.28+charge*.35:.2;ctx.strokeStyle=accent;ctx.lineWidth=3+charge*2;ctx.shadowColor=accent;ctx.shadowBlur=settings.graphics==="low"?0:14;
    ctx.beginPath();ctx.ellipse(2,-82,36+charge*12,54+charge*12,0,-1.15,1.22);ctx.stroke();ctx.restore();
  }
  // Bent combat legs: back heel grounded, lead knee ready to spring.
  const legSwing=running?run*13:Math.sin(now*.003)*1.4;
  const slamKneel=kind==="slam"?Math.max(0,Math.min(1,(progress-.68)/.32)):0;
  if(slamKneel>.02){
    stroke([[-5,-57],[-20,-36],[-30,-5]],10,"#263543");
    stroke([[5,-57],[22,-35],[30,-5]],11,color);
    stroke([[-30,-5],[-14,-3],[0,-5]],9,"#192736");
  }else if(kind==="frontKick"){
    const k=pulse;
    stroke([[-5,-57],[-17,-31],[-24,0]],10,"#263543");
    stroke([[5,-57],[20+48*k,-48-22*k],[46+78*k,-60-28*k]],11,color);
    plate([[43+72*k,-67-28*k],[60+70*k,-72-26*k],[66+78*k,-61-27*k],[48+78*k,-52-24*k]],"#172635");
    fist(0,-132,8);
  }else if(kind==="spinKick"){
    stroke([[-5,-57],[-13,-30],[-23,0]],10,"#263543");
    stroke([[5,-57],[16+38*spin,-36-38*spin],[35+88*spin,-30-58*spin]],12,color);
    plate([[46+78*spin,-39-55*spin],[66+82*spin,-45-55*spin],[70+83*spin,-31-55*spin],[51+78*spin,-25-55*spin]],"#172635");
    stroke([[4,-57],[14,-28],[29,0]],8,"#334252");
  }else{
    stroke([[-5,-57],[-13-legSwing*.3,-31],[-19-legSwing,0]],10,"#263543");
    stroke([[5,-57],[17+legSwing*.28,-31+Math.abs(legSwing)*.1],[25+legSwing,0]],11,color);
    plate([[17+legSwing,-8],[34+legSwing,-9],[39+legSwing,-2],[23+legSwing,2]],"#101923");
  }
  // Shin guards, boots and segmented knee joints.
  plate([[-23-legSwing,-4],[-13-legSwing,-30],[-5-legSwing*.3,-25],[-14-legSwing,0]],"#192736");
  if(kind!=="frontKick"&&kind!=="spinKick")plate([[12+legSwing*.28,-29],[20+legSwing*.28,-35],[26+legSwing*.28,-17],[20+legSwing,1],[9+legSwing,0]],"#263a4a");
  // Torso leans forward; layered chest, ribs and waist create a solid side silhouette.
  stroke([[-13,-111],[10,-115],[24,-90],[17,-62],[-11,-59],[-23,-82],[-13,-111]],9,"#111c28");
  plate([[-13,-108],[9,-112],[22,-91],[14,-69],[-9,-66],[-20,-85]]);
  plate([[-6,-101],[13,-99],[17,-85],[-3,-79],[-13,-89]],"#101b27");
  plate([[7,-95],[21,-91],[14,-78],[1,-81]],"#263747");
  ctx.strokeStyle=accent;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(-7,-91);ctx.lineTo(8,-88);ctx.lineTo(15,-92);ctx.stroke();
  plate([[-11,-65],[13,-67],[18,-57],[4,-50],[-15,-54]],"#172430");
  // Shoulder shell and back spikes vary by fighter family.
  if(character.shape==="abyss"){
    plate([[-16,-110],[-34,-129],[-29,-101],[-13,-93]],"#15516a");
    stroke([[-13,-59],[-36,-35],[-50,-4]],5,accent);
  }else if(character.shape==="bastion"){
    plate([[-17,-111],[-39,-113],[-43,-91],[-18,-88]],"#606b82");
    plate([[8,-112],[27,-120],[36,-103],[19,-91]],"#737f96");
  }else if(character.shape==="cinder"){
    plate([[-15,-112],[-30,-143],[-23,-111],[-8,-99]],"#7d302d");
    plate([[9,-107],[27,-132],[26,-103],[13,-91]],"#8d4531");
  }else if(character.shape==="thorn"){
    plate([[-17,-109],[-37,-130],[-27,-100],[-12,-94]],"#315d3e");
    for(let n=0;n<3;n++)plate([[-16+n*8,-88],[-23+n*8,-105],[-8+n*8,-96]],"#679a4f");
  }else if(character.shape==="mantis"){
    plate([[-15,-108],[-41,-131],[-30,-99],[-12,-91]],"#796a37");
    plate([[9,-111],[37,-127],[29,-96],[14,-89]],"#958044");
  }else{
    ctx.save();ctx.globalAlpha=.76;plate([[-16,-109],[-40,-128],[-29,-96],[-12,-90]],"#352e55");ctx.restore();
    ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-5,-57);ctx.quadraticCurveTo(-37,-35,-28,-6);ctx.stroke();
  }
  // Larger, clearly separated side-profile helmet, jaw and single glowing eye.
  ctx.save();ctx.translate(20,-145);ctx.rotate(headWobble);ctx.translate(-20,145);
  ctx.fillStyle="#0b121b";ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.shadowColor=accent;ctx.shadowBlur=settings.performanceMode||settings.graphics==="low"?0:8;
  ctx.beginPath();ctx.moveTo(-10,-145);ctx.quadraticCurveTo(-5,-170,22,-171);ctx.quadraticCurveTo(45,-164,48,-145);ctx.lineTo(44,-132);ctx.lineTo(31,-120);ctx.lineTo(8,-120);ctx.lineTo(-8,-132);ctx.closePath();ctx.fill();ctx.stroke();ctx.shadowBlur=0;
  plate([[-6,-145],[-2,-164],[19,-174],[40,-161],[47,-145],[25,-151],[11,-146]],"#263746");
  // Forward brow, nose guard and a visible jaw line make the facing direction readable.
  plate([[20,-150],[41,-146],[53,-137],[42,-132],[24,-137]],"#314b59");
  ctx.strokeStyle=accent;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(18,-124);ctx.lineTo(36,-126);ctx.lineTo(43,-134);ctx.stroke();
  ctx.fillStyle="#050a10";ctx.beginPath();ctx.ellipse(30,-151,8,4,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=settings.performanceMode||settings.graphics==="low"?0:9;
  ctx.beginPath();ctx.ellipse(32,-151,5,2.2,0,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
  ctx.strokeStyle="#9ab0bb";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-5,-137);ctx.lineTo(-15,-128);ctx.lineTo(-6,-119);ctx.stroke();
  if(character.shape==="cinder"){plate([[-5,-139],[-18,-161],[-3,-153],[8,-166],[12,-146]],accent);}
  else if(character.shape==="mantis"){stroke([[2,-147],[-13,-164],[-22,-166]],4,accent);stroke([[9,-148],[-2,-166],[8,-177]],3,color);}
  else if(character.shape==="thorn"){plate([[-8,-138],[-24,-155],[-13,-151],[-4,-160],[4,-143]],color);}
  else if(character.shape==="specter"){ctx.globalAlpha=.6;ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.beginPath();ctx.arc(13,-135,24,-2.5,1.7);ctx.stroke();ctx.globalAlpha=1;}
  ctx.restore();
  // Combat guard stays active even at idle: two clenched fists near chin and throat.
  let leadElbow=[27+shoulderRoll,-112+idleCycle*1.6],leadHand=[29+shoulderRoll*1.4,-126+idleCycle*2.1],rearElbow=[-29-shoulderRoll,-109-idleCycle*1.4],rearHand=[-12-shoulderRoll*1.2,-134-idleCycle*1.8];
  if(running){leadElbow[0]+=run*1.1;leadElbow[1]-=Math.abs(run)*.42;leadHand[0]+=run*1.8;leadHand[1]-=Math.abs(run)*.7;rearElbow[0]-=run;rearElbow[1]+=Math.abs(run)*.35;rearHand[0]-=run*1.6;rearHand[1]+=Math.abs(run)*.6;}
  if(airborne>.05){leadElbow[1]-=airborne*7;leadHand[1]-=airborne*10;rearElbow[1]-=airborne*5;rearHand[1]-=airborne*8;}
  if(["jab","basic","skill1","phaseStrike","ghostClaw","claw","rootSwipe","waterWhip"].includes(kind)){
    leadElbow=[38+17*pulse*reach,-113-7*pulse];leadHand=[35+74*pulse*reach,-131-4*pulse];
    rearElbow=[-34-12*pulse,-111+5*pulse];rearHand=[-43-22*pulse,-126+14*pulse];
  }else if(["hammer","stonePunch","wavePunch","flameRush","thornPunch"].includes(kind)){
    leadElbow=[48+24*pulse*reach,-104-12*pulse];leadHand=[76+34*pulse*reach,-96-24*pulse];rearElbow=[-38-13*pulse,-100-8*pulse];rearHand=[-52-19*pulse,-124-12*pulse];
  }else if(kind==="airSlash"||kind==="windKick"){
    leadElbow=[44,-126-12*pulse];leadHand=[80+18*pulse,-151-14*pulse];rearElbow=[-38,-120];rearHand=[-57,-142];
  }else if(kind==="runPunch"){
    leadElbow=[34+18*pulse,-105];leadHand=[31+82*pulse,-127-8*pulse];
  }else if(kind==="spinKick"){
    leadElbow=[42,-112-9*pulse];leadHand=[56,-128-10*pulse];rearElbow=[-34,-96];rearHand=[-48,-79];
  }else if(kind==="skill2"){
    leadElbow=[42,-83];leadHand=[65,-70];
  }else if(kind==="skill3"||kind==="skill4"||charging){
    leadElbow=[35,-122-charge*15];leadHand=[23,-148-charge*14];rearElbow=[-32,-121];rearHand=[-26,-145];
  }else if(kind==="slam"){
    const windup=Math.max(0,1-Math.min(1,progress/.34));
    const strike=Math.max(0,Math.min(1,(progress-.28)/.42));
    const kneel=Math.max(0,Math.min(1,(progress-.72)/.28));
    leadElbow=[28+34*strike-20*windup,-105-12*windup+20*kneel];
    leadHand=[34+82*strike-26*windup,-112+58*strike+28*kneel];
    rearElbow=[-27-18*strike,-105-8*windup+18*kneel];
    rearHand=[-37-28*strike,-127+52*strike+25*kneel];
  }else if(hit){
    leadElbow=[36,-103];leadHand=[49,-122];rearElbow=[-25,-92];rearHand=[-45,-77];
  }
  // Her varyant iki kolu farklı açı ve mesafede oynatır; animasyonun tamamında rastgelelik sabit kalır.
  if(kind!=="slam"&&kind!=="down"){
    leadElbow[0]+=Math.sin(seed*.41)*5*pulse;leadElbow[1]+=Math.cos(seed*.53)*4*pulse;
    leadHand[0]+=Math.sin(seed*.67)*10*pulse;leadHand[1]+=Math.cos(seed*.79)*7*pulse;
    rearElbow[0]+=Math.cos(seed*.37)*7*pulse;rearElbow[1]+=Math.sin(seed*.61)*5*pulse;
    rearHand[0]+=Math.cos(seed*.83)*12*pulse;rearHand[1]+=Math.sin(seed*.91)*8*pulse;
  }
  stroke([[10,-103],leadElbow,leadHand],10,color);
  stroke([[-10,-103],rearElbow,rearHand],9,"#344757");
  plate([[leadElbow[0]-7,leadElbow[1]-5],[leadElbow[0]+7,leadElbow[1]-4],[leadElbow[0]+5,leadElbow[1]+6],[leadElbow[0]-6,leadElbow[1]+6]],"#243848");
  fist(leadHand[0],leadHand[1],10);fist(rearHand[0],rearHand[1],9);
  // Kicks leave a readable curved trail, never a static punch-only pose.
  if((kick||["waterWhip","wavePunch","flameRush","rootSwipe","thornPunch","airSlash","windKick","ghostClaw"].includes(kind))&&settings.effects!=="low"){
    ctx.save();ctx.globalAlpha=.2+.5*pulse;ctx.strokeStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=15;ctx.lineWidth=7;
    ctx.beginPath();ctx.ellipse(39,-65,kind==="hammer"||kind==="stonePunch"?48:60,kind==="windKick"?44:31,kind==="spinKick"?-.52:kind==="airSlash"?.55:-.12,Math.PI*1.12,Math.PI*1.9);ctx.stroke();ctx.restore();
  }
  if(charging){
    ctx.save();ctx.globalAlpha=.4+charge*.4;ctx.strokeStyle=accent;ctx.lineWidth=2+charge*2;ctx.shadowColor=accent;ctx.shadowBlur=16;
    ctx.beginPath();ctx.arc(3,-90,31+charge*22,now*.002,now*.002+Math.PI*1.35);ctx.stroke();ctx.restore();
  }
  if(player.guard||player.shieldUntil>performance.now()){
    ctx.strokeStyle="#b9f7ff";ctx.lineWidth=3;ctx.shadowColor="#8de6f2";ctx.shadowBlur=settings.graphics==="low"?0:10;
    ctx.beginPath();ctx.arc(17,-96,44,-1.35,1.05);ctx.stroke();ctx.shadowBlur=0;
  }
  if(hit){ctx.fillStyle="#fff";ctx.globalAlpha=.25;ctx.beginPath();ctx.arc(17,-88,26,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
  if(wear>.04){
    ctx.save();ctx.globalAlpha=.28+wear*.58;ctx.strokeStyle=wear>.62?"#f4d5c7":"#d8e0e4";ctx.lineWidth=1.5+wear;
    for(let n=0;n<Math.ceil(wear*6);n++){const sx=-12+(n*13)%28,sy=-105+(n*17)%43;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx+5+(n%2)*3,sy+7);ctx.lineTo(sx+2,sy+12);ctx.stroke();}
    ctx.globalAlpha=.16+wear*.3;ctx.fillStyle="#111820";ctx.beginPath();ctx.ellipse(2,-88,19+wear*5,24+wear*4,.08,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  ctx.restore();
  ctx.textAlign="center";ctx.font="900 11px Arial";ctx.fillStyle="#f6fbff";ctx.shadowColor="#000";ctx.shadowBlur=5;
  ctx.fillText(player.name,point.x,point.y-161*scale);ctx.shadowBlur=0;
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
      ctx.lineCap="round";ctx.strokeStyle=fx.action==="skill4"?"#159cff":fx.color;ctx.shadowColor=fx.action==="skill4"?"#25baff":fx.color;ctx.shadowBlur=settings.performanceMode||settings.graphics==="low"?0:fx.action==="skill4"?38:24;
      ctx.globalAlpha=(1-progress)*.88;
      ctx.lineWidth=fx.action==="skill4"?58:fx.action?.startsWith("skill")?20:fx.action==="basic"?9:12;
      ctx.beginPath();ctx.moveTo(fx.x,fx.y);ctx.quadraticCurveTo((fx.x+x)/2,(fx.y+y)/2-24,x,y);ctx.stroke();
      if(fx.action==="skill4"){
        ctx.strokeStyle="#6eeaff";ctx.shadowColor="#43dfff";ctx.shadowBlur=settings.performanceMode||settings.graphics==="low"?0:22;ctx.globalAlpha=(1-progress)*.95;ctx.lineWidth=25;
        ctx.beginPath();ctx.moveTo(fx.x,fx.y);ctx.quadraticCurveTo((fx.x+x)/2,(fx.y+y)/2-24,x,y);ctx.stroke();
      }
      ctx.strokeStyle="#ffffff";ctx.shadowBlur=0;ctx.globalAlpha=(1-progress)*.92;ctx.lineWidth=fx.action==="skill4"?9:3.5;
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
    }else if(fx.type==="slam"){
      const radius=18+progress*172;
      ctx.save();ctx.globalAlpha=(1-progress)*.95;ctx.lineCap="round";ctx.strokeStyle="#35dfff";ctx.shadowColor="#22cfff";ctx.shadowBlur=settings.graphics==="low"?0:26;
      ctx.lineWidth=13*(1-progress*.7);ctx.beginPath();ctx.ellipse(fx.x,fx.y,radius,radius*.38,0,0,Math.PI*2);ctx.stroke();
      ctx.strokeStyle="#e8ffff";ctx.lineWidth=3.5*(1-progress);ctx.beginPath();ctx.ellipse(fx.x,fx.y,radius*.72,radius*.28,0,0,Math.PI*2);ctx.stroke();
      const rays=settings.effects==="low"?12:28;
      for(let n=0;n<rays;n++){const angle=n*Math.PI*2/rays-progress*.3;const inner=radius*.2,outer=radius*(.78+.2*Math.sin(n*2.4));ctx.strokeStyle=n%2?"#55dfff":"#f2ffff";ctx.lineWidth=(n%3===0?6:3)*(1-progress);ctx.beginPath();ctx.moveTo(fx.x+Math.cos(angle)*inner,fx.y+Math.sin(angle)*inner*.42);ctx.lineTo(fx.x+Math.cos(angle)*outer,fx.y+Math.sin(angle)*outer*.42-18);ctx.stroke();}
      ctx.fillStyle="#dfffff";ctx.globalAlpha=(1-progress)*.65;ctx.beginPath();ctx.arc(fx.x,fx.y,12+progress*28,0,Math.PI*2);ctx.fill();ctx.restore();
    }else if(fx.type==="heal"){
      ctx.strokeStyle=fx.color;ctx.lineWidth=5;ctx.shadowColor=fx.color;ctx.shadowBlur=15;
      ctx.beginPath();ctx.arc(fx.x,fx.y,18+progress*65,0,Math.PI*2);ctx.stroke();
      line([[fx.x-15,fx.y],[fx.x+15,fx.y]],fx.color,4,8);line([[fx.x,fx.y-15],[fx.x,fx.y+15]],fx.color,4,8);
    }else if(fx.type==="shield"){
      ctx.strokeStyle=fx.color;ctx.lineWidth=5;ctx.beginPath();ctx.arc(fx.x,fx.y,28+progress*34,Math.PI,Math.PI*2);ctx.stroke();
      polygon([[fx.x,fx.y-40],[fx.x+22,fx.y-8],[fx.x+12,fx.y+23],[fx.x,fx.y+32],[fx.x-12,fx.y+23],[fx.x-22,fx.y-8]],"#9adbe822",fx.color,2);
    }else if(fx.type==="skill1"){
      // Fast crescent slash: visible at a glance without a particle storm.
      ctx.save();ctx.translate(fx.x,fx.y);ctx.rotate(-.55+progress*.9);
      ctx.strokeStyle=fx.color;ctx.lineCap="round";ctx.lineWidth=8*(1-progress);ctx.shadowColor=fx.color;ctx.shadowBlur=settings.performanceMode?0:12;
      ctx.beginPath();ctx.ellipse(0,0,24+progress*44,10+progress*18,-.22,-.95,1.15);ctx.stroke();
      ctx.strokeStyle="#fff";ctx.lineWidth=2.5*(1-progress);ctx.shadowBlur=0;
      ctx.beginPath();ctx.ellipse(0,0,18+progress*36,5+progress*10,-.22,-.9,1.1);ctx.stroke();
      ctx.restore();
    }else if(fx.type==="skill2"){
      // Double dash streak with a small impact ring for the second quick power.
      ctx.save();ctx.translate(fx.x,fx.y);ctx.strokeStyle=fx.color;ctx.lineCap="round";ctx.shadowColor=fx.color;ctx.shadowBlur=settings.performanceMode?0:10;
      for(let n=0;n<3;n++){
        ctx.globalAlpha=(1-progress)*(.85-n*.18);ctx.lineWidth=(7-n*1.7)*(1-progress*.4);
        ctx.beginPath();ctx.moveTo(-36-n*11,8+n*8);ctx.quadraticCurveTo(2, -18+n*4, 38+n*8, -4+n*8);ctx.stroke();
      }
      ctx.globalAlpha=(1-progress)*.9;ctx.shadowBlur=0;ctx.strokeStyle="#fff";ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(28,-4,7+progress*16,0,Math.PI*2);ctx.stroke();ctx.restore();
    }else{
      const isSkill=fx.type.startsWith("skill");
      const radius=12+progress*(fx.type==="skill4"?188:isSkill?128:76);
      ctx.strokeStyle=fx.color;
      ctx.lineWidth=Math.max(1,(fx.type==="skill4"?15:9)*(1-progress));
      ctx.shadowColor=fx.color;ctx.shadowBlur=settings.performanceMode||settings.graphics==="low"?0:22;
      ctx.beginPath();ctx.ellipse(fx.x,fx.y,radius,radius*.5,0,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.ellipse(fx.x,fx.y,radius*.62,radius*.31,0,0,Math.PI*2);ctx.stroke();
      if(!fx.type.includes("swing")){
        ctx.beginPath();ctx.arc(fx.x,fx.y,radius*.72,progress*Math.PI,Math.PI*1.8+progress*Math.PI);ctx.stroke();
      }
      if(fx.type==="basic-range"){
        ctx.save();ctx.globalAlpha=(1-progress)*.9;ctx.strokeStyle=fx.color;ctx.shadowColor=fx.color;ctx.shadowBlur=settings.graphics==="low"?0:17;ctx.lineWidth=5*(1-progress*.55);
        ctx.beginPath();ctx.moveTo(fx.x-46,fx.y+5);ctx.quadraticCurveTo(fx.x,fx.y-25,fx.x+46,fx.y+5);ctx.stroke();
        ctx.strokeStyle="#fff";ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(fx.x-34,fx.y+5);ctx.lineTo(fx.x+34,fx.y+5);ctx.stroke();
        ctx.restore();
      }
      if(isSkill){
        const ultimate=fx.type==="skill4";
        const rays=ultimate?(settings.effects==="low"?20:56):16;
        ctx.lineWidth=Math.max(1,(ultimate?6:4.2)*(1-progress));
        for(let ray=0;ray<rays;ray++){
          const angle=ray*Math.PI*2/rays+progress*.42;
          const inner=radius*(ultimate?.16:.3);
          const outer=radius*(ultimate?1.28:1.12);
          ctx.beginPath();
          ctx.moveTo(fx.x+Math.cos(angle)*inner,fx.y+Math.sin(angle)*inner);
          ctx.lineTo(fx.x+Math.cos(angle)*outer,fx.y+Math.sin(angle)*outer);
          ctx.stroke();
        }
        if(ultimate){
          // Bright anime-style impact core with layered cyan/white shock rings.
          const pulse=1+Math.sin(progress*Math.PI*8)*.055;
          ctx.save();ctx.translate(fx.x,fx.y);ctx.scale(pulse,1);
          ctx.globalAlpha=(1-progress)*.9;
          ctx.fillStyle="#38bfff";ctx.shadowColor="#18aaff";ctx.shadowBlur=settings.graphics==="low"?0:34;
          ctx.beginPath();ctx.arc(0,0,radius*.34,0,Math.PI*2);ctx.fill();
          ctx.fillStyle="#eaffff";ctx.shadowColor="#fff";ctx.shadowBlur=settings.graphics==="low"?0:26;
          ctx.beginPath();ctx.arc(0,0,radius*.17,0,Math.PI*2);ctx.fill();
          ctx.strokeStyle="#dffcff";ctx.lineWidth=5*(1-progress);ctx.shadowBlur=settings.graphics==="low"?0:25;
          for(let ring=0;ring<3;ring++){
            ctx.beginPath();ctx.ellipse(0,0,radius*(.42+ring*.19),radius*(.19+ring*.085),progress*1.8+ring*.7,0,Math.PI*2);ctx.stroke();
          }
          // Alternating long and short white-blue rays recreate the reference burst.
          ctx.lineCap="round";
          for(let ray=0;ray<16;ray++){
            const angle=ray*Math.PI/8+progress*.22;
            const inner=radius*.28,outer=radius*(ray%2===0?1.48:1.08);
            ctx.strokeStyle=ray%2===0?"#e9ffff":"#39baff";
            ctx.lineWidth=(ray%2===0?5:10)*(1-progress);
            ctx.beginPath();ctx.moveTo(Math.cos(angle)*inner,Math.sin(angle)*inner);
            ctx.lineTo(Math.cos(angle)*outer,Math.sin(angle)*outer);ctx.stroke();
          }
          // Stylized red electrical arcs remain lightweight and decorative.
          ctx.strokeStyle="#ff3e62";ctx.shadowColor="#ff173f";ctx.shadowBlur=settings.graphics==="low"?0:18;
          ctx.lineWidth=3.2*(1-progress);
          for(let bolt=0;bolt<4;bolt++){
            const angle=bolt*Math.PI/2+progress*2.4;
            const length=radius*(.85+bolt*.08);
            ctx.beginPath();ctx.moveTo(Math.cos(angle)*radius*.32,Math.sin(angle)*radius*.32);
            for(let part=1;part<=5;part++){
              const t=part/5,side=(part%2?1:-1)*radius*.045;
              ctx.lineTo(Math.cos(angle)*radius*(.32+t*.68)-Math.sin(angle)*side,
                Math.sin(angle)*radius*(.32+t*.68)+Math.cos(angle)*side);
            }
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.fillStyle="#fff";ctx.globalAlpha=(1-progress)*.72;
        ctx.beginPath();ctx.arc(fx.x,fx.y,Math.max(2,fx.type==="skill4"?30*(1-progress):18*(1-progress)),0,Math.PI*2);ctx.fill();
        if(fx.type==="skill4"){
          ctx.save();ctx.globalAlpha=(1-progress)*.82;ctx.translate(fx.x,fx.y);ctx.rotate(progress*.7);
          ctx.shadowColor="#55dfff";ctx.shadowBlur=settings.graphics==="low"?0:30;
          ctx.strokeStyle="#bdf8ff";ctx.lineWidth=5*(1-progress);
          ctx.beginPath();ctx.moveTo(0,-radius*1.2);ctx.lineTo(radius*.18,-radius*.18);ctx.lineTo(radius*1.2,0);ctx.lineTo(radius*.18,radius*.18);ctx.lineTo(0,radius*1.2);ctx.lineTo(-radius*.18,radius*.18);ctx.lineTo(-radius*1.2,0);ctx.lineTo(-radius*.18,-radius*.18);ctx.closePath();ctx.stroke();
          ctx.strokeStyle="#fff";ctx.lineWidth=2.2*(1-progress);ctx.beginPath();ctx.moveTo(-radius*.82,0);ctx.lineTo(radius*.82,0);ctx.moveTo(0,-radius*.82);ctx.lineTo(0,radius*.82);ctx.stroke();
          ctx.restore();
        }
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
  const players=getRenderedPlayers();
  const cinematicPlayer=players.find(player=>player.id===state.cinematicTargetId);
  const centre=cinematicPlayer?cinematicPlayer.x:(players.length===2?(players[0].x+players[1].x)/2:0);
  state.cameraX+=(centre-state.cameraX)*(1-Math.exp(-Math.max(1/120,dt)* (cinematicPlayer?15:8.5)));
  let shakeX=0,shakeY=0;
  if(settings.shake&&state.cameraShake>.1){
    shakeX=(Math.random()-.5)*state.cameraShake;shakeY=(Math.random()-.5)*state.cameraShake;
    state.cameraShake=Math.max(0,state.cameraShake-dt*28);
  }else state.cameraShake=0;
  ctx.save();
  const cinematic=!!cinematicPlayer&&performance.now()<(state.slowMotionUntil||0);
  if(!cinematic&&state.cinematicTargetId&&performance.now()>=(state.cinematicEndAt||state.slowMotionUntil||0))state.cinematicTargetId=null;
  if(cinematic){ctx.translate(480,350);ctx.scale(1.10,1.10);ctx.translate(-480,-350);}
  ctx.translate(shakeX,shakeY);
  drawArenaMap(performance.now());
  drawFunHazards();
  [...players].sort((a,b)=>(a.z||0)-(b.z||0)).forEach(player=>drawStickman(player,performance.now(),dt));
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
      if(state.mode==="solo")updateSolo(dt);
      else sendOnlineInput(timestamp);
    }
    state.onlineAttackCd=Math.max(0,state.onlineAttackCd-dt);
    updateSkillHud();
    const touch=window.matchMedia?.("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
    const cores=navigator.hardwareConcurrency||4;
    const compact=touch&&(cores<=4||Math.min(innerWidth,innerHeight)<430);
    const lowPower=cores<=4||(Number(navigator.deviceMemory)>0&&Number(navigator.deviceMemory)<=4);
    const targetFps=lowPower?30:settings.performanceMode?(touch?40:50):settings.graphics==="low"?(touch?30:45):compact?36:touch?45:60;
    const interval=1000/targetFps;
    if(!state.lastRender||timestamp-state.lastRender>=interval){
      const renderDt=state.lastRender?Math.min(.06,(timestamp-state.lastRender)/1000):dt;
      renderGame(renderDt);state.lastRender=timestamp;
    }
    if(state.mode==="online"&&state.onlineRoom?.remaining!==undefined){const clock=formatTime(state.onlineRoom.remaining);$("match-time").textContent=clock;const centreClock=document.querySelector("#arena-screen .versus");if(centreClock)centreClock.textContent=clock;}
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
  $("confirm-skin-equip")?.addEventListener("click",confirmSkinEquip);
  $("cancel-skin-equip")?.addEventListener("click",()=>{$("skin-equip-panel").classList.add("hidden");state.pendingSkinId=null;});
  $("daily-gift-button")?.addEventListener("click",claimDailyGift);
  $("shop-daily-gift-button")?.addEventListener("click",claimDailyGift);
  $("setup-avatar-picker")?.querySelectorAll("[data-avatar]").forEach(button=>button.addEventListener("click",()=>{setupAvatar=button.dataset.avatar;$("setup-avatar-picker").querySelectorAll("button").forEach(item=>item.classList.toggle("selected",item===button));}));
  $("setup-finish")?.addEventListener("click",finishProfileSetup);
  $("setup-google-btn")?.addEventListener("click",()=>{$("setup-google-note").textContent="Google ile giriş için oyunun yayıncı Google OAuth istemci kimliği ve güvenli sunucu ayarı gerekiyor. Bunlar henüz projeye eklenmedi; e-posta/şifre bilgisi istemiyoruz.";});
  $("crate-reveal-close")?.addEventListener("click",()=>{$("crate-reveal").classList.add("hidden");$("crate-reveal").classList.remove("revealing","revealed");});
  $("emote-toggle-btn")?.addEventListener("click",event=>{
    event.preventDefault();event.stopPropagation();
    const picker=$("emote-picker"),open=picker.classList.contains("hidden");
    picker.classList.toggle("hidden",!open);$("emote-toggle-btn").setAttribute("aria-expanded",String(open));
  });
  document.querySelectorAll(".emote-btn").forEach(button=>button.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();
    const player=state.mode==="solo"?state.localGame?.players?.[0]:state.onlineRoom?.players?.find(p=>p.id===state.socket?.id);
    if(player){
      if(state.mode==="online"&&state.socket?.connected)state.socket.emit("game:emote",{emoji:button.dataset.emote});
      state.emoteBubbles.push({id:player.id,x:player.x,z:player.z,emoji:button.dataset.emote,life:0,maxLife:1.8});
    }
    $("emote-picker")?.classList.add("hidden");$("emote-toggle-btn")?.setAttribute("aria-expanded","false");
  }));
  $("hamburger-btn")?.addEventListener("click",()=>{const menu=$("quick-menu");menu.classList.toggle("hidden");$("hamburger-btn").setAttribute("aria-expanded",String(!menu.classList.contains("hidden")));});
  $("lw-profile-open")?.addEventListener("click",()=>showScreen("profile-screen"));
  $("lw-shop-open")?.addEventListener("click",()=>{const modal=$("lw-shop-modal");modal?.classList.remove("hidden");setShopTab("daily");});
  $("lw-shop-close")?.addEventListener("click",()=>$("lw-shop-modal")?.classList.add("hidden"));
  $("lw-shop-modal")?.addEventListener("click",event=>{if(event.target===$("lw-shop-modal"))$("lw-shop-modal").classList.add("hidden");});
  document.querySelectorAll("[data-shop-tab]").forEach(button=>button.addEventListener("click",()=>setShopTab(button.dataset.shopTab)));
  $("lw-shop-daily-claim")?.addEventListener("click",()=>{claimDailyGift();$("lw-shop-daily-status").textContent=$("daily-gift-status")?.textContent||"Günlük ödül kontrol edildi.";});
  $("install-app-btn")?.addEventListener("click",async()=>{
    if(window.__legendWarsInstallPrompt){window.__legendWarsInstallPrompt.prompt();await window.__legendWarsInstallPrompt.userChoice;window.__legendWarsInstallPrompt=null;return;}
    const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
    if(isIOS)window.alert("iPhone'a eklemek için: Safari'de Paylaş → Ana Ekrana Ekle → Ekle.");
    else window.alert("Tarayıcı menüsünü açıp 'Uygulamayı yükle' veya 'Ana ekrana ekle' seçeneğine dokun.");
  });
  document.querySelectorAll("[data-board]").forEach(button=>button.addEventListener("click",()=>{
    document.querySelectorAll("[data-board]").forEach(item=>item.classList.toggle("active",item===button));
    loadLeaderboard(button.dataset.board);
  }));
  $("solo-btn").addEventListener("click",()=>{startArena("solo");playSound("select");});
  $("online-btn").addEventListener("click",()=>{connectSocket();showScreen("online-screen");playSound("select");});
  $("quick-match-btn")?.addEventListener("click",quickMatch);
  $("create-room-btn").addEventListener("click",createRoom);
  $("friend-search-btn")?.addEventListener("click",searchFriends);
  $("friends-create-room-btn")?.addEventListener("click",()=>{showScreen("online-screen");createRoom();});
  $("clan-create-btn")?.addEventListener("click",createClan);
  $("clan-search-btn")?.addEventListener("click",searchClans);
  $("clan-search-input")?.addEventListener("keydown",event=>{if(event.key==="Enter")searchClans();});
  $("clan-self")?.addEventListener("click",handleClanAction);
  $("clan-search-results")?.addEventListener("click",handleClanAction);
  $("event-challenge-btn")?.addEventListener("click",()=>{startArena("solo",true);playSound("select");});
  $("friend-name")?.addEventListener("keydown",event=>{if(event.key==="Enter")searchFriends();});
  ["friends-list","friends-incoming","friends-outgoing","friends-search-results"].forEach(id=>$(id)?.addEventListener("click",handleSocialAction));
  $("join-room-btn").addEventListener("click",joinRoom);
  $("leave-arena-btn").addEventListener("click",leaveArena);
  $("result-menu-btn").addEventListener("click",leaveArena);
  $("result-restart-btn")?.addEventListener("click",()=>{if(state.mode==="solo"){playSound("select");startArena("solo");}});
  $("profile-button").addEventListener("click",()=>showScreen("profile-screen"));
  $("save-profile").addEventListener("click",()=>{
    const name=sanitizeName($("account-name").value).slice(0,16);
    if(!name){$("profile-status").textContent="Geçerli ve küfür içermeyen bir oyuncu adı yaz.";return;}
    profile.name=name;
    $("player-name").value=profile.name;
    saveProfile();
    registerSocialProfile();
    $("profile-status").textContent=t("profile_saved");playSound("select");
  });
  $("avatar-picker").querySelectorAll("[data-avatar]").forEach((button)=>{
    button.addEventListener("click",()=>{
      profile.avatar=button.dataset.avatar;
      $("avatar-picker").querySelectorAll("button").forEach(node=>node.classList.toggle("selected",node===button));
      $("profile-avatar").textContent=profile.avatar;
    });
  });
  document.querySelectorAll("[data-screen]").forEach((button)=>button.addEventListener("click",()=>{showScreen(button.dataset.screen);$("quick-menu")?.classList.add("hidden");}));
  $("copy-code-btn").addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText(state.roomCode);$("copy-code-btn").textContent="COPIED";}
    catch{$("copy-code-btn").textContent=state.roomCode;}
  });
  ["language-select","graphics-select","render-resolution-select","performance-toggle","effects-select","sound-toggle","music-toggle","shake-toggle"].forEach(id=>$(id).addEventListener("change",applySettingsFromUI));
  $("fun-mode-toggle").addEventListener("change",()=>{profile.funMode=$("fun-mode-toggle").checked;saveProfile();$("fun-mode-status").textContent=profile.funMode?"AÇIK":"KAPALI";playSound("select");});
  $("fullscreen-btn").addEventListener("click",async()=>{
    try{
      if(!window.Capacitor?.isNativePlatform?.()&&!document.fullscreenElement)await document.documentElement.requestFullscreen?.({navigationUI:"hide"});
      if(screen.orientation?.lock)await screen.orientation.lock("landscape").catch(()=>{});
      $("settings-status").textContent="Tam ekran modu etkin. Çıkmak için ESC veya aynı tuşu kullan.";
    }catch{$("settings-status").textContent="Tarayıcı tam ekran izni vermedi; uygulamayı tam ekran modunda açmayı dene.";}
  });
  document.addEventListener("fullscreenchange",()=>document.body.classList.toggle("game-fullscreen",!!document.fullscreenElement));
  bindActions();
  window.addEventListener("keydown",handleKeyDown);
  window.addEventListener("keyup",handleKeyUp);
  window.addEventListener("blur",()=>{state.keys.clear();state.held.clear();state.stick={x:0,z:0};});
}
function initialize() {
  const safe=(label,action)=>{
    try{return action();}
    catch(error){console.error("Legend Wars initialization step failed:",label,error);return undefined;}
  };
  safe("splash button",()=>{
    $("splash-enter")?.addEventListener("click",()=>{void enterGame();});
  });
  // Start the splash clock before rendering cards or attempting any network work.
  safe("splash screen",initSplash);
  safe("interface bindings",bindInterface);
  safe("canvas quality",configureCanvasQuality);
  window.addEventListener("resize",()=>safe("canvas resize",configureCanvasQuality),{passive:true});
  safe("player name",()=>{$("player-name").value=profile.name;$("account-name").value=profile.name;});
  safe("settings controls",()=>{
    $("language-select").value=settings.language;
    $("graphics-select").value=settings.graphics;
    $("render-resolution-select").value=settings.renderResolution;
    $("performance-toggle").checked=settings.performanceMode;
    $("effects-select").value=settings.effects;
    $("sound-toggle").checked=settings.sound;
    $("music-toggle").checked=settings.music;
    $("shake-toggle").checked=settings.shake;
    $("avatar-picker").querySelectorAll("button").forEach(button=>button.classList.toggle("selected",button.dataset.avatar===profile.avatar));
  });
  safe("initial profile and settings",()=>{ensureProgressState();applyLanguage();saveSettings();updateProfileUI();renderMissions();});
  safe("characters",renderCharacters);
  safe("pass",renderPass);
  safe("trophies",renderTrophies);
  safe("crates",renderCrates);
  safe("maps",renderMaps);
  safe("shop",renderShop);
  safe("control bindings",renderControlBindings);
  safe("animation loop",()=>requestAnimationFrame(frame));
  // Network connection is intentionally lazy: the local solo game must not wait for it.
}
initialize();
